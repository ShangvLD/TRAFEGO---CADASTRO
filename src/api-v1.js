/* ============================================================================
   API /api/v1 — leitura do Cadastro para o Painel JOMED (Bloco A)

   Somente leitura. Uma rota por ora: GET /api/v1/motoristas, sobre a tabela
   public.motoristas_wr (espelho do Datapar, alimentado pelo robô WR, diário).

   PRINCÍPIOS (ver docs/integracoes/API-V1-SPEC.md e ETAPA2-PLANO-V1.md)
     - Chave de ligação = CPF; no fio vai só cpf_hash. CPF nunca sai.
     - Lista de permissão de campos: só sai o que está em MAPA_MOTORISTA.
       nome, telefone, celular, observacao e afins NUNCA saem.
     - Paginação por cursor = wr_id (inteiro, estável, único). Snapshot: o
       consumidor percorre tudo, faz upsert por wr_id e apaga o wr_id ausente
       (tombstone por ausência).
     - Autenticação: Authorization: Bearer <chave>. Guardamos só o hash da
       chave (sha256 hex) em api_cadastro.api_clientes; a chave vive no cliente.

   DESLIGADA POR PADRÃO: o server.js só monta este router quando
   API_V1_ATIVA === 'true'. Enquanto a flag está desligada, nada vai ao ar —
   deploy do Bloco A não liga consumo real (que é Bloco B: F-mínimo aplicado,
   chave emitida, hardening).

   TUDO INJETÁVEL: db, env, buscarCliente, registrarAcesso e segredo entram por
   parâmetro para prova local sem banco e sem o segredo de produção.
   ========================================================================== */

'use strict';

const express = require('express');
const crypto = require('crypto');
const { cpfHash, exigirSegredoProducao } = require('./cpf-hash');
// Reaproveita a parte estável da regra de vínculo da tela do portal
// (frota/agregado/terceiro/candidato) sem reimplementá-la. classificacao crua vem
// com código e ruído ("13 - MOTORISTA TERCEIRO", "50 - MANOBRISTA").
const { vinculoDoDatapar } = require('./pesquisa-brk');

/**
 * Vínculo PARA A API. Diverge de vinculoDoDatapar de propósito (decisão do Victor,
 * 23/12): na tela de pesquisa um desligado é tratado como terceiro; na API, não —
 * a grade do Painel filtra por Frota/Agregado/Terceiro e um desligado no balde de
 * terceiro seria erro silencioso (254 motoristas). E "não classificado" (vazio) é
 * diferente de "classificado como algo que não é motorista de carga".
 *   frota|agregado|terceiro|candidato : mesma regra da tela (vinculoDoDatapar)
 *   desligado : "34 - MOTORISTA DESLIGADO" — NUNCA terceiro aqui
 *   outro     : classificado, mas não é vínculo de carga (ajudante, manobrista, PX,
 *               master drive, comercial, "não utilizar"…)
 *   null      : SÓ quando classificacao está vazia no Datapar
 * Não altere vinculoDoDatapar — ela serve a outra tela e mantém o comportamento dela.
 */
function vinculoParaApi(classificacao) {
  const t = String(classificacao || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  if (!t) return null;                    // vazio = não classificado
  if (/DESLIG/.test(t)) return 'desligado'; // divergência explícita da tela
  return vinculoDoDatapar(t) || 'outro';  // null da base = classificado, mas não-carga
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const LIMIT_PADRAO = 100;
const LIMIT_MAX = 500;
const FRESCOR_HORAS_PADRAO = 48;

/**
 * Situação da CNH derivada de vencto_cnh (ISO aaaa-mm-dd no espelho).
 *   sem_data | vencido | a_vencer_30 (0..29 dias) | vigente (>=30 dias)
 */
function situacaoCnh(vencto, hoje = new Date()) {
  const txt = String(vencto == null ? '' : vencto);
  if (!/^\d{4}-\d{2}-\d{2}/.test(txt)) return 'sem_data';
  const d = Date.parse(txt.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d)) return 'sem_data';
  const hoje0 = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate());
  const dias = Math.floor((d - hoje0) / 86400000);
  if (dias < 0) return 'vencido';
  if (dias < 30) return 'a_vencer_30';
  return 'vigente';
}

/**
 * Lista de permissão: linha do espelho -> linha da API.
 * O CPF entra só para virar cpf_hash e é descartado em seguida.
 */
function mapearMotorista(row, segredo, hoje) {
  return {
    cpf_hash: cpfHash(row.cpf, segredo), // null se CPF não tem 11 dígitos
    wr_id: row.wr_id,
    vinculo: vinculoParaApi(row.classificacao), // frota|agregado|terceiro|candidato|desligado|outro|null
    classificacao: row.classificacao || null, // texto cru do Datapar (fidelidade/debug)
    situacao: row.situacao || null,
    categoria: row.categoria || null,
    cnh_situacao: situacaoCnh(row.vencto_cnh, hoje),
    cnh_vencimento: /^\d{4}-\d{2}-\d{2}/.test(String(row.vencto_cnh || ''))
      ? String(row.vencto_cnh).slice(0, 10)
      : null,
    dias_ferias: row.dias_ferias == null ? null : Number(row.dias_ferias),
    data_ref_ferias: row.data_ref_ferias || null,
    dias_folga: row.dias_folga == null ? null : Number(row.dias_folga),
    data_ref_folga: row.data_ref_folga || null,
  };
}

/** Converte ?limit= em inteiro válido, ou devolve {erro} para o 400. */
function lerLimit(valor) {
  if (valor === undefined) return { limit: LIMIT_PADRAO };
  if (!/^\d+$/.test(String(valor))) return { erro: 'limit deve ser inteiro positivo' };
  const n = Number(valor);
  if (n < 1) return { erro: 'limit deve ser >= 1' };
  return { limit: Math.min(n, LIMIT_MAX) };
}

/** Converte ?cursor= (wr_id) em inteiro, ou {erro}. Ausente = início. */
function lerCursor(valor) {
  if (valor === undefined || valor === '') return { cursor: null };
  if (!/^\d+$/.test(String(valor))) return { erro: 'cursor deve ser um wr_id inteiro' };
  return { cursor: Number(valor) };
}

/** hash da chave de API apresentada (sha256 hex) — é o que casa com chave_hash. */
function hashChave(chave) {
  return crypto.createHash('sha256').update(String(chave), 'utf8').digest('hex');
}

/**
 * @param db              módulo de banco (prepare().all/get). Padrão: ./db
 * @param env             process.env por padrão
 * @param segredo         segredo do cpf_hash. Padrão: exigirSegredoProducao(env)
 *                        (produção). Passe SEGREDO_DE_TESTE em prova local.
 * @param buscarCliente   async (chaveHashHex) -> {id,nome,escopos[],ativo} | null
 * @param registrarAcesso async ({cliente_id,rota,filtros,linhas,http_status}) -> void
 * @param agora           () -> Date (injetável para teste determinístico)
 */
function criarRotas(opts = {}) {
  const db = opts.db || require('./db');
  const env = opts.env || process.env;
  const segredo = opts.segredo || exigirSegredoProducao(env);
  const agora = opts.agora || (() => new Date());
  const frescorHoras = Number(env.API_V1_FRESCOR_HORAS) > 0
    ? Number(env.API_V1_FRESCOR_HORAS)
    : FRESCOR_HORAS_PADRAO;

  // Busca de cliente por hash da chave. Padrão: tabela do F-mínimo.
  const buscarCliente = opts.buscarCliente || (async (chaveHashHex) => {
    const row = await db
      .prepare(
        `SELECT id, nome, escopos, ativo
           FROM api_cadastro.api_clientes
          WHERE chave_hash = ? AND ativo = true`,
      )
      .get(chaveHashHex);
    if (!row) return null;
    const escopos = Array.isArray(row.escopos)
      ? row.escopos
      : (typeof row.escopos === 'string' ? JSON.parse(row.escopos || '[]') : (row.escopos || []));
    return { id: row.id, nome: row.nome, escopos, ativo: row.ativo };
  });

  // Log de acesso, best-effort: nunca derruba a resposta.
  const registrarAcesso = opts.registrarAcesso || (async (ac) => {
    try {
      await db
        .prepare(
          `INSERT INTO api_cadastro.api_acessos (cliente_id, rota, filtros, linhas, http_status)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(ac.cliente_id, ac.rota, JSON.stringify(ac.filtros || {}), ac.linhas, ac.http_status);
    } catch (_e) {
      /* trilha é best-effort; a resposta já saiu */
    }
  });

  const r = express.Router();

  // ---- Middleware de chave -------------------------------------------------
  const exigirChave = (escopoNecessario) =>
    wrap(async (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      const cabecalho = String(req.get('authorization') || '');
      const bearer = /^Bearer\s+(.+)$/i.exec(cabecalho);
      if (!bearer) {
        return res.status(401).json({ erro: 'sem_chave', mensagem: 'Falta Authorization: Bearer <chave>.' });
      }
      const cliente = await buscarCliente(hashChave(bearer[1].trim()));
      if (!cliente) {
        return res.status(401).json({ erro: 'chave_invalida', mensagem: 'Chave inválida ou inativa.' });
      }
      const escopos = cliente.escopos || [];
      if (!escopos.includes('*') && !escopos.includes(escopoNecessario)) {
        return res.status(403).json({ erro: 'sem_escopo', mensagem: `Chave sem escopo para ${escopoNecessario}.` });
      }
      req.cliente = cliente;
      next();
    });

  // ---- GET /api/v1/motoristas ---------------------------------------------
  r.get('/motoristas', exigirChave('motoristas'), wrap(async (req, res) => {
    const l = lerLimit(req.query.limit);
    if (l.erro) return res.status(400).json({ erro: 'limit_invalido', mensagem: l.erro });
    const c = lerCursor(req.query.cursor);
    if (c.erro) return res.status(400).json({ erro: 'cursor_invalido', mensagem: c.erro });

    // Snapshot: percorre por wr_id crescente. Sem filtro de situacao (decisão do
    // Victor, 23/12): o Painel recebe situacao e filtra na tela.
    const linhas = await db
      .prepare(
        `SELECT cpf, wr_id, classificacao, situacao, categoria, vencto_cnh,
                dias_ferias, data_ref_ferias, dias_folga, data_ref_folga
           FROM public.motoristas_wr
          WHERE (? IS NULL OR wr_id > ?)
          ORDER BY wr_id
          LIMIT ?`,
      )
      .all(c.cursor, c.cursor, l.limit + 1);

    const temMais = linhas.length > l.limit;
    const pagina = temMais ? linhas.slice(0, l.limit) : linhas;
    const hoje = agora();
    const dados = pagina.map((row) => mapearMotorista(row, segredo, hoje));
    const proximo_cursor = temMais ? pagina[pagina.length - 1].wr_id : null;

    // Frescor: atualizado_em é carimbo de lote (robô reescreve tudo junto), então
    // vale o MAX como "atualizado em" do conjunto.
    let atualizado_em = null;
    try {
      const f = await db.prepare(`SELECT max(atualizado_em) AS m FROM public.motoristas_wr`).get();
      atualizado_em = f && f.m ? String(f.m) : null;
    } catch (_e) { /* frescor é informativo */ }
    const frescor_ok = atualizado_em
      ? (hoje.getTime() - Date.parse(atualizado_em.replace(' ', 'T') + 'Z')) <= frescorHoras * 3600000
      : false;

    const corpo = {
      dados,
      proximo_cursor,
      gerado_em: hoje.toISOString(),
      frescor: { atualizado_em, frescor_ok, frescor_limite_horas: frescorHoras },
    };

    await registrarAcesso({
      cliente_id: req.cliente.id,
      rota: '/api/v1/motoristas',
      filtros: { cursor: c.cursor, limit: l.limit },
      linhas: dados.length,
      http_status: 200,
    });

    return res.json(corpo);
  }));

  return r;
}

/**
 * Portão de ir-ao-ar. O server.js chama isto (uma linha). A rota SÓ é registrada
 * quando API_V1_ATIVA === 'true'; ausente ou qualquer outro valor = nada montado
 * (Bloco B liga). Devolve true se montou. Testável sem subir o app.
 */
function montarSeAtiva(app, env = process.env) {
  if (env.API_V1_ATIVA !== 'true') return false;
  app.use('/api/v1', criarRotas({ env }));
  return true;
}

module.exports = {
  criarRotas, montarSeAtiva, vinculoParaApi, situacaoCnh, mapearMotorista,
  lerLimit, lerCursor, hashChave,
};
