/* ============================================================================
   P5.2 — Rotas da memória de cadastro

   Montado em /api/memoria, DEPOIS de exigirLogin (ver server.js).

     GET  /api/memoria/fontes      o que cada espelho tem e de quando é. Sem
                                   dado pessoal: só contagem e data.
     POST /api/memoria/busca       corpo { "tipo": "motorista"|"veiculo", "termo" }
     POST /api/memoria/veiculo     corpo { "placa" }: o caminho do P5.3 — a
                                   placa devolve o veículo E o proprietário.
     POST /api/memoria/historico   corpo { "cpf" } ou { "placa" }: duplicidade,
                                   histórico e pesquisa anterior.
     GET  /api/memoria/medidas     P5.8, SOMENTE ADMIN: as contagens que dizem
                                   se a memória está surtindo efeito.

   POR QUE POST, E NÃO GET COM ?termo=
   O plano previa `GET /api/memoria/busca?termo=…`. Não dá: o termo é, muitas
   vezes, o CPF inteiro, e a regra do projeto é que CPF não entra em URL —
   URL vai para log de acesso, histórico do navegador e Referer. É a mesma
   decisão já tomada nas rotas da pesquisa BRK. O corpo resolve sem custo.

   O TERMO NUNCA É REGISTRADO. O log diz tipo, quantidade e usuário. Quem
   precisa auditar uso consegue; quem lê log não descobre quem foi procurado.

   O FREIO É POR USUÁRIO E EM MEMÓRIA. Numa instância só, segura varredura por
   tentativa. Em várias instâncias (Vercel), cada uma tem o seu contador — o
   freio afrouxa na mesma proporção. Está dito aqui de propósito: quando o
   abuso virar preocupação real, o contador vai para o banco.
   ========================================================================== */

'use strict';

const express = require('express');
const papeis = require('./papeis');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Teto de buscas por usuário por minuto. Um humano digitando não chega perto;
    um script varrendo bate na hora. */
const BUSCAS_POR_MINUTO = 60;
const JANELA_MS = 60000;

function criarFreio(limite = BUSCAS_POR_MINUTO, janela = JANELA_MS) {
  const contagem = new Map(); // chave -> { n, desde }
  return function permitir(chave, agora = Date.now()) {
    const atual = contagem.get(chave);
    if (!atual || agora - atual.desde >= janela) {
      contagem.set(chave, { n: 1, desde: agora });
      return true;
    }
    if (atual.n >= limite) return false;
    atual.n += 1;
    return true;
  };
}

/**
 * Quem pode usar a memória: qualquer pessoa autenticada que preencha
 * formulário ou analise cadastro — a sugestão existe justamente para quem
 * digita. O que muda por perfil é o CONTEÚDO do histórico (ver resumo.js),
 * não o direito de buscar.
 */
function exigirMemoria(req, res, next) {
  const u = req.session && req.session.usuario;
  if (!u) return res.status(401).json({ ok: false, erro: 'Não autenticado.' });
  const podeAlgo =
    papeis.ehAdmin(u.papel) ||
    papeis.paineisDoPapel(u.papel).length > 0 ||
    papeis.formulariosDoPapel(u.papel).length > 0;
  if (podeAlgo) return next();
  return res.status(403).json({ ok: false, erro: 'Sem permissão para consultar a memória de cadastro.' });
}

function criarRotas(opcoes) {
  const { fontes, resumo, medidas, freio = criarFreio(), registrar = console.log } = opcoes || {};
  const fts = fontes || require('./memoria/fontes').criar();
  const rsm = resumo || require('./memoria/resumo').criar({ estados: require('./estados') });
  const mdd = medidas || require('./memoria/medidas').criar();

  const r = express.Router();
  r.use(exigirMemoria);

  function identidade(req) {
    const u = (req.session && req.session.usuario) || {};
    return String(u.id || u.email || 'anonimo');
  }

  function semFreio(req, res) {
    if (freio(identidade(req))) return false;
    res.status(429).json({ ok: false, erro: 'Muitas buscas seguidas. Espere um instante.' });
    return true;
  }

  /* --- o que cada fonte tem ---------------------------------------------- */
  r.get('/fontes', wrap(async (req, res) => {
    const d = await fts.disponibilidade();
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, fontes: d });
  }));

  /* --- busca -------------------------------------------------------------- */
  r.post('/busca', wrap(async (req, res) => {
    if (semFreio(req, res)) return;
    const tipo = String((req.body && req.body.tipo) || '').trim();
    const termo = (req.body && req.body.termo) || '';

    if (tipo !== 'motorista' && tipo !== 'veiculo') {
      return res.status(422).json({ ok: false, erro: 'Tipo de busca inválido.' });
    }

    const saida = await fts.buscar(tipo, termo);
    // LOG SEM O TERMO: tipo, quantos e quem. Nada do que foi digitado.
    registrar(`[memoria] busca tipo=${tipo} resultados=${saida.itens.length} usuario=${identidade(req)}`);

    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, ...saida });
  }));

  /* --- placa → veículo + proprietário (P5.3) ------------------------------ */
  r.post('/veiculo', wrap(async (req, res) => {
    if (semFreio(req, res)) return;
    const placa = (req.body && req.body.placa) || '';
    const saida = await fts.veiculoPorPlaca(placa);
    registrar(`[memoria] placa achado=${!!saida.achado} usuario=${identidade(req)}`);
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, ...saida });
  }));

  /* --- duplicidade e histórico (P5.4) ------------------------------------- */
  r.post('/historico', wrap(async (req, res) => {
    if (semFreio(req, res)) return;
    const corpo = req.body || {};
    const saida = await rsm.historico(
      { cpf: corpo.cpf, placa: corpo.placa },
      { usuario: req.session && req.session.usuario }
    );
    if (!saida.ok) return res.status(422).json(saida);

    registrar(
      `[memoria] historico chave=${saida.chave.tipo} abertas=${saida.emAndamento.length} ` +
        `anteriores=${saida.totalAnteriores} usuario=${identidade(req)}`
    );
    res.set('Cache-Control', 'no-store');
    res.json(saida);
  }));

  /* --- cadastro já existe no Datapar? casa por CPF (P5.9) -----------------
     Devolve o ID do motorista (wr_id) quando o CPF já está no espelho WR —
     prova de que o cadastro foi feito no Rodopar. CPF vai no CORPO, nunca na
     URL, pela mesma razão de /busca e /historico. Sem casamento, achado=false
     e a tela não mostra nada. */
  r.post('/cadastro', wrap(async (req, res) => {
    if (semFreio(req, res)) return;
    const cpf = (req.body && req.body.cpf) || '';
    const saida = await fts.cadastroPorCpf(cpf);
    registrar(`[memoria] cadastro achado=${!!saida.achado} usuario=${identidade(req)}`);
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, ...saida });
  }));

  /* --- medidas de sucesso (P5.8) — SOMENTE ADMIN -------------------------
     Não é um número de operação: é a prestação de contas do projeto. Fica
     com quem administra, como a configuração do formulário. */
  r.get('/medidas', wrap(async (req, res) => {
    const u = (req.session && req.session.usuario) || {};
    if (!papeis.ehAdmin(u.papel)) {
      return res.status(403).json({ ok: false, erro: 'Somente administrador.' });
    }
    const saida = await mdd.tudo(fts);
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, medidas: saida });
  }));

  return r;
}

module.exports = { criarRotas, criarFreio, exigirMemoria, BUSCAS_POR_MINUTO };
