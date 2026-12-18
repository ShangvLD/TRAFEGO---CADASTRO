/* ============================================================================
   Rotas do acompanhamento de pesquisa (BrasilRisk)

   Montado em /api/pesquisa-brk, DEPOIS de exigirLogin (ver server.js).

     GET  /api/pesquisa-brk                     a lista. Lê SÓ o cache: abrir a
                                                tela nunca chama a BRK.
     POST /api/pesquisa-brk/consultar            corpo { "cpf", "forcar" }: motorista que
                                                veio do Forms/Datapar (fora de
                                                condutores). Só CPF da lista.
     POST /api/pesquisa-brk/ficha                corpo { "cpf" }: a solicitação mais
                                                nova do Forms (respostas e anexos)
                                                para os cards da janela. Só lê.
     POST /api/pesquisa-brk/:condutorId/consultar
                                                UMA consulta, com todas as
                                                travas do serviço. Corpo opcional:
                                                { "forcar": true } = "Atualizar".

   O CPF nunca vai na URL: a tela age pelo id do condutor e, para quem não está
   em condutores, manda o CPF no corpo (a lista da tela já mostra o CPF inteiro).

   Fica num roteador próprio, e não inline no server.js, para poder ser provado
   com um serviço de mentira, sem banco e sem BRK. server.js só monta.
   ========================================================================== */

'use strict';

const express = require('express');
const papeis = require('./papeis');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Quem pode ver e consultar: admin, ou quem acompanha algum painel.
 *
 * É A MESMA regra da Blacklist Jomed e dos Relatórios (ver exigirBlacklist no
 * server.js), pelo mesmo motivo: é ferramenta de quem ANALISA cadastro. Quem só
 * preenche formulário não tem o que fazer aqui. Nenhuma regra existente muda;
 * isto só aplica a mesma a uma rota nova.
 */
function exigirPesquisaBrk(req, res, next) {
  const u = req.session && req.session.usuario;
  if (!u) return res.status(401).json({ ok: false, erro: 'Não autenticado.' });
  if (papeis.ehAdmin(u.papel) || papeis.paineisDoPapel(u.papel).length) return next();
  return res.status(403).json({ ok: false, erro: 'Sem permissão para ver o acompanhamento de pesquisa.' });
}

// Por que a consulta não aconteceu → status HTTP. Quando HAVIA cache, o serviço
// devolve ok:true com aviso (200): a tela mostra o que tem e explica.
const STATUS_POR_MOTIVO = {
  cpf_invalido: 422,   // o CPF guardado no cadastro não passa na validação
  nao_encontrado: 404,
  desligada: 503,      // BR_ATIVA != true neste ambiente
  ritmo: 429,          // o freio contra bloqueio pela BRK
  rede: 502,
  inconclusiva: 502,
};

function criarRotas({ servico } = {}) {
  const sv = servico || require('./pesquisa-brk').criar();
  const r = express.Router();

  r.use(exigirPesquisaBrk);

  r.get('/', wrap(async (req, res) => {
    const lista = await sv.listar();
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, ...lista });
  }));

  // Motorista fora de condutores (veio do Forms ou do Datapar). O CPF vai no
  // CORPO, nunca na URL; o serviço só aceita CPF que está na lista da tela.
  r.post('/consultar', wrap(async (req, res) => {
    const cpf = String((req.body && req.body.cpf) || '').replace(/\D/g, '');
    if (cpf.length !== 11) return res.status(400).json({ ok: false, erro: 'CPF inválido.' });
    const forcar = !!req.body && req.body.forcar === true;
    const resultado = await sv.consultarDaLista(cpf, { forcar, por: req.session.usuario.email || 'sistema' });
    res.set('Cache-Control', 'no-store');
    if (resultado.ok) return res.json(resultado);
    return res.status(STATUS_POR_MOTIVO[resultado.motivo] || 502).json(resultado);
  }));

  // Os cards da janela de detalhe: a solicitação mais nova do Forms deste CPF.
  // Não chama gerenciadora nenhuma; só lê o banco.
  r.post('/ficha', wrap(async (req, res) => {
    const cpf = String((req.body && req.body.cpf) || '').replace(/\D/g, '');
    if (cpf.length !== 11) return res.status(400).json({ ok: false, erro: 'CPF inválido.' });
    const u = req.session.usuario;
    const resultado = await sv.fichaDoForms(cpf, {
      podeModulo: (slug) => papeis.ehAdmin(u.papel) || papeis.podePainel(u.papel, slug),
    });
    res.set('Cache-Control', 'no-store');
    if (resultado.ok) return res.json(resultado);
    return res.status(STATUS_POR_MOTIVO[resultado.motivo] || 500).json(resultado);
  }));

  r.post('/:condutorId/consultar', wrap(async (req, res) => {
    if (!/^\d{1,9}$/.test(req.params.condutorId)) {
      return res.status(400).json({ ok: false, erro: 'Condutor inválido.' });
    }
    const forcar = !!req.body && req.body.forcar === true; // só "true" literal: nada de truthy acidental
    const resultado = await sv.consultarPorCondutor(Number(req.params.condutorId), {
      forcar,
      por: req.session.usuario.email || 'sistema',
    });

    res.set('Cache-Control', 'no-store');
    if (resultado.ok) return res.json(resultado);
    return res.status(STATUS_POR_MOTIVO[resultado.motivo] || 502).json(resultado);
  }));

  return r;
}

module.exports = { criarRotas, exigirPesquisaBrk, STATUS_POR_MOTIVO };
