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
const { vinculoDoDatapar, vinculoDoVeiculo } = require('./pesquisa-brk');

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

/* ===========================================================================
   VEÍCULOS — public.veiculos_wr (espelho do Datapar, painel ag/108)
   =========================================================================== */

/**
 * Placa normalizada para a ligação entre os dois lados: MAIÚSCULAS, só A-Z e
 * 0-9, sem hífen nem espaço. `UFC-0A19` -> `UFC0A19`.
 *
 * REGRA ESCRITA, NÃO VETOR (pedido do Victor, 29/12): placa não é dado
 * pessoal, não leva HMAC. O que precisa casar dos dois lados é a
 * normalização — divergência aqui dá não-casamento silencioso.
 *
 * Conferido em produção em 29/12/2026: as 17.944 placas do espelho JÁ estão
 * nesse formato (zero fora do padrão). A função é cinto de segurança para o
 * dia em que o robô mudar, não conserto de sujeira de hoje.
 */
function normalizarPlacaApi(placa) {
  const p = String(placa == null ? '' : placa).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return p || null;
}

/**
 * Lista de permissão do veículo: linha do espelho -> linha da API.
 *
 * VÍNCULO: usa `vinculoDoVeiculo`, NÃO o enum da rota de motoristas.
 * O pedido dizia "o mesmo enum derivado da rota de motoristas, com
 * `desligado` e `outro`" — não serve, e vale escrever por quê:
 *
 *   - a classificação do veículo é "TIPO - VÍNCULO" ("CAVALO MECANICO -
 *     TERCEIRO", "SEMI-REBOQUE - PROPRIO"), não a do motorista;
 *   - `desligado` não existe para veículo (existe `situacao` = Baixada);
 *   - passar a regra de motorista aqui jogaria 598 PRÓPRIOS, 116 LOCADOS e
 *     63 COMODATOS no balde `outro` — e `outro` no Painel quer dizer "não é
 *     veículo de carga". Erro silencioso, do tipo que o comentário da rota de
 *     motoristas já alerta.
 *
 * O enum é o MESMO que a tela Pesquisa GR usa desde 29/12/2026 (decisão do
 * Victor no mesmo dia): frota | agregado | terceiro | comodato | null.
 * Comodato fica à parte de propósito: é veículo de terceiro operado pela
 * Jomed — não é frota (não é da casa) nem se mistura com ela.
 */
function mapearVeiculo(row) {
  return {
    placa: normalizarPlacaApi(row.placa),
    codigo_veiculo: row.codigo_veiculo || null,
    tipo_veiculo: row.tipo_veiculo || null,
    classe_veiculo: row.classe_veiculo || null,
    marca: row.marca || null,
    modelo: row.modelo || null,
    ano_fabricacao: row.ano_fabricacao == null ? null : Number(row.ano_fabricacao),
    ano_modelo: row.ano_modelo == null ? null : Number(row.ano_modelo),
    classificacao: row.classificacao || null, // texto cru do Datapar (fidelidade/debug)
    vinculo: vinculoDoVeiculo(row.classificacao), // frota|agregado|terceiro|comodato|null
    proprietario: row.proprietario || null,
    situacao: row.situacao || null,
    frota: row.frota || null,
    renavam: row.renavam || null,
    chassi: row.chassi || null,
    rntrc: row.rntrc || null,
    licenca_antt: row.licenca_antt || null,
    tipo_rastreador: row.tipo_rastreador || null,
    rastreador: row.rastreador || null,
    tag_pedagio: row.tag_pedagio || null,
    valor_fipe: row.valor_fipe || null,
    alienado: row.alienado || null,
    cronotacografo: row.cronotacografo || null,
    /* Separa a frota VIVA do cadastro morto: 4.293 "COM VIAGEM ULTIMOS 365
       DIAS" contra 13.651 "SEM VIAGEM". Não estava na lista pedida nem na
       cortada — omissão, e das caras: é exatamente o corte que explica por
       que classificação (51%) e rastreador (44%) parecem fracos no total e
       estão em 100% de quem opera. 17.944/17.944 preenchidos. */
    status_viagens: row.status_viagens || null,
  };
}

/* ===========================================================================
   PARCEIROS — public.parceiros_wr (espelho do Datapar, painel ag/104)
   =========================================================================== */

/**
 * Documento do parceiro, em TRÊS campos em vez de um.
 *
 * O pedido diz: CNPJ em claro, e documento de 11 dígitos (pessoa física) sai
 * como hash, com o mesmo HMAC e o mesmo segredo do cpf_hash. Concordo com a
 * regra; discordo de espremer as duas coisas no mesmo campo. Um consumidor
 * que imprima `documento` numa tela mostraria 64 caracteres de hexadecimal no
 * lugar de um CNPJ, sem jeito de saber que não era para imprimir.
 *
 * Então:
 *   documento_tipo : 'cnpj' | 'cpf' | null
 *   documento      : só CNPJ, 14 dígitos, em claro. null quando é CPF.
 *   documento_hash : só CPF, HMAC-SHA256 igual ao cpf_hash. null quando é CNPJ.
 *
 * Medido em produção em 29/12/2026: 2.426 CNPJ, 1.853 sem documento,
 * ZERO CPF. O caminho do CPF não dispara hoje — e é exatamente por isso que
 * ele está no código e não na lembrança de alguém: no dia em que um autônomo
 * for cadastrado, dispara sozinho.
 *
 * Documento que não tem 11 nem 14 dígitos (sujeira) sai como tipo null e
 * NENHUM valor: não se publica dígito solto nem se chuta o que ele é.
 */
function documentoDoParceiro(documento, segredo) {
  const d = String(documento == null ? '' : documento).replace(/\D/g, '');
  if (d.length === 14) return { documento_tipo: 'cnpj', documento: d, documento_hash: null };
  if (d.length === 11) return { documento_tipo: 'cpf', documento: null, documento_hash: cpfHash(d, segredo) };
  return { documento_tipo: null, documento: null, documento_hash: null };
}

/** Lista de permissão do parceiro. Telefone, endereço, número, complemento e
    bairro NÃO entram: são contato e endereço completo, e não há tela que os
    use (pedido do Victor — não trafegar o que não vai ser usado). */
function mapearParceiro(row, segredo) {
  return Object.assign(
    {
      codigo: row.codigo == null ? null : String(row.codigo),
      razao_social: row.razao_social || null,
      fantasia: row.fantasia || null,
      classificacao: row.classificacao || null,
    },
    documentoDoParceiro(row.documento, segredo),
    {
      municipio: row.municipio || null,
      estado: row.estado || null,
      cep: row.cep || null,
      latitude: row.latitude || null,
      longitude: row.longitude || null,
      situacao: row.situacao || null,
    },
  );
}

/**
 * Cursor de PLACA. Texto, e por isso com duas exigências:
 *   - normalizado pela mesma regra do recurso (senão o cursor que o consumidor
 *     devolve não casa com o que foi mandado);
 *   - comparado byte a byte (COLLATE "C" na consulta), porque a ordenação
 *     padrão do Postgres depende de locale e um `>` que discorde do ORDER BY
 *     pula ou repete linha no meio da varredura.
 */
function lerCursorPlaca(valor) {
  if (valor === undefined || valor === '') return { cursor: null };
  const p = normalizarPlacaApi(valor);
  if (!p) return { erro: 'cursor deve ser uma placa' };
  return { cursor: p };
}

/**
 * Cursor de CÓDIGO de parceiro. O código é texto no espelho, mas é NUMÉRICO
 * (conferido: as 4.279 linhas são só dígitos, de 2 a 6 posições). Ordenar como
 * texto poria "10" antes de "2" — e numa varredura por cursor isso não é
 * cosmético: é parceiro que o consumidor nunca recebe. Por isso a consulta
 * ordena e compara por `codigo::bigint`.
 */
function lerCursorCodigo(valor) {
  if (valor === undefined || valor === '') return { cursor: null };
  if (!/^\d+$/.test(String(valor))) return { erro: 'cursor deve ser um codigo de parceiro (inteiro)' };
  return { cursor: String(valor) };
}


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
          WHERE (?::int IS NULL OR wr_id > ?)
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

  /* --- frescor, igual para as três rotas ---------------------------------
     `atualizado_em` é texto 'AAAA-MM-DD HH:MM:SS' nos três espelhos, lido
     como UTC (mesma convenção desde a rota de motoristas). Vale o MAX do
     conjunto: em parceiros o robô carimba o lote inteiro com a mesma hora;
     em veículos o carimbo é por linha, e aí o MAX é "quando o espelho mudou
     pela última vez". Nos dois casos responde à pergunta do consumidor —
     "isto aqui é de quando?". Sem carimbo nenhum, frescor_ok = false: nunca
     se afirma que está fresco por falta de prova. */
  async function frescorDe(tabela, hoje) {
    let atualizado_em = null;
    try {
      const f = await db.prepare(`SELECT max(atualizado_em) AS m FROM ${tabela}`).get();
      atualizado_em = f && f.m ? String(f.m) : null;
    } catch (_e) { /* frescor é informativo */ }
    const frescor_ok = atualizado_em
      ? (hoje.getTime() - Date.parse(atualizado_em.replace(' ', 'T') + 'Z')) <= frescorHoras * 3600000
      : false;
    return { atualizado_em, frescor_ok, frescor_limite_horas: frescorHoras };
  }

  // ---- GET /api/v1/veiculos ------------------------------------------------
  r.get('/veiculos', exigirChave('veiculos'), wrap(async (req, res) => {
    const l = lerLimit(req.query.limit);
    if (l.erro) return res.status(400).json({ erro: 'limit_invalido', mensagem: l.erro });
    const c = lerCursorPlaca(req.query.cursor);
    if (c.erro) return res.status(400).json({ erro: 'cursor_invalido', mensagem: c.erro });

    /* Snapshot por PLACA crescente. COLLATE "C" nos dois lados (no WHERE e no
       ORDER BY) para a comparação do cursor e a ordenação serem a MESMA coisa.
       Sem filtro de situação, pela mesma razão da rota de motoristas: a tela
       mostra histórico, e um veículo que rodou em março e hoje está inativo
       continua aparecendo. Quem recorta é o front. */
    const linhas = await db
      .prepare(
        `SELECT placa, codigo_veiculo, tipo_veiculo, classe_veiculo, marca, modelo,
                ano_fabricacao, ano_modelo, classificacao, proprietario, situacao, frota,
                renavam, chassi, rntrc, licenca_antt, tipo_rastreador, rastreador,
                tag_pedagio, valor_fipe, alienado, cronotacografo, status_viagens
           FROM public.veiculos_wr
          WHERE (?::text IS NULL OR placa COLLATE "C" > (?::text) COLLATE "C")
          ORDER BY placa COLLATE "C"
          LIMIT ?`,
      )
      .all(c.cursor, c.cursor, l.limit + 1);

    const temMais = linhas.length > l.limit;
    const pagina = temMais ? linhas.slice(0, l.limit) : linhas;
    const hoje = agora();
    const dados = pagina.map(mapearVeiculo);
    const proximo_cursor = temMais ? dados[dados.length - 1].placa : null;

    const corpo = {
      dados,
      proximo_cursor,
      gerado_em: hoje.toISOString(),
      frescor: await frescorDe('public.veiculos_wr', hoje),
    };

    await registrarAcesso({
      cliente_id: req.cliente.id,
      rota: '/api/v1/veiculos',
      filtros: { cursor: c.cursor, limit: l.limit },
      linhas: dados.length,
      http_status: 200,
    });

    return res.json(corpo);
  }));

  // ---- GET /api/v1/parceiros -----------------------------------------------
  r.get('/parceiros', exigirChave('parceiros'), wrap(async (req, res) => {
    const l = lerLimit(req.query.limit);
    if (l.erro) return res.status(400).json({ erro: 'limit_invalido', mensagem: l.erro });
    const c = lerCursorCodigo(req.query.cursor);
    if (c.erro) return res.status(400).json({ erro: 'cursor_invalido', mensagem: c.erro });

    /* Snapshot por CÓDIGO crescente, comparado como NÚMERO (ver lerCursorCodigo).
       Sem filtro de situação, mesma razão das outras duas. */
    const linhas = await db
      .prepare(
        `SELECT codigo, razao_social, fantasia, classificacao, documento,
                municipio, estado, cep, latitude, longitude, situacao
           FROM public.parceiros_wr
          WHERE (?::text IS NULL OR codigo::bigint > (?::text)::bigint)
          ORDER BY codigo::bigint
          LIMIT ?`,
      )
      .all(c.cursor, c.cursor, l.limit + 1);

    const temMais = linhas.length > l.limit;
    const pagina = temMais ? linhas.slice(0, l.limit) : linhas;
    const hoje = agora();
    const dados = pagina.map((row) => mapearParceiro(row, segredo));
    const proximo_cursor = temMais ? dados[dados.length - 1].codigo : null;

    const corpo = {
      dados,
      proximo_cursor,
      gerado_em: hoje.toISOString(),
      frescor: await frescorDe('public.parceiros_wr', hoje),
    };

    await registrarAcesso({
      cliente_id: req.cliente.id,
      rota: '/api/v1/parceiros',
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
  normalizarPlacaApi, mapearVeiculo, documentoDoParceiro, mapearParceiro,
  lerCursorPlaca, lerCursorCodigo,
};
