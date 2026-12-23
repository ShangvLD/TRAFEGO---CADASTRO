/* ============================================================================
   P5.4 / P5.6 — Resumo de duplicidade e histórico

   Antes de criar mais uma solicitação para o mesmo CPF ou a mesma placa, o
   servidor procura o que já existe e devolve um resumo. Três decisões moldam
   este arquivo:

   1. AVISA, NÃO BLOQUEIA. O portal ainda está sendo adotado; uma trava dura
      cedo demais vira motivo para voltar ao Forms. A trava existe pronta
      (`travaDura`), desligada, esperando a palavra do Tráfego.

   2. O FORMS CONTA. Metade do histórico está em `solicitacoes.detalhes`, texto
      livre, sem coluna de CPF. Ignorar isso faria o portal dizer "nenhuma
      solicitação anterior" para motorista que tem cinco. A busca cobre as
      grafias usadas na prática (com e sem pontuação).

   3. QUEM VÊ O QUÊ DEPENDE DO PERFIL (P5.6). Motivo de reprovação e blacklist
      NUNCA aparecem para quem só preenche formulário — para esses perfis o
      resumo diz "fale com o Tráfego". Não é cosmético: é a diferença entre
      avisar o cadastrador e avisar o candidato reprovado.
   ========================================================================== */

'use strict';

const { apenasDigitos, normalizarPlaca, formatarCpf } = require('../validacao');

/** Quantas solicitações encerradas o resumo mostra. Histórico inteiro não é
    resumo — e a tela tem link para a busca completa. */
const TETO_ANTERIORES = 5;

/** A trava dura do P5.4, desligada. Ligar aqui transforma o aviso em recusa.
    Fica como constante, e não como `if` espalhado, para ser um lugar só. */
const TRAVA_DURA = false;

/* ---------------------------------------------------------------------------
   Grafias que o mesmo documento assume no texto livre do Forms.
   ------------------------------------------------------------------------- */
function grafiasDeCpf(digitos) {
  if (!digitos || digitos.length !== 11) return [];
  const d = digitos;
  return [d, `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`];
}

function grafiasDePlaca(placa) {
  if (!placa || placa.length !== 7) return [];
  return [placa, `${placa.slice(0, 3)}-${placa.slice(3)}`];
}

/** Estados que significam "ainda em andamento". Qualquer coisa fora disto já
    teve desfecho e entra em `anteriores`. */
function emAberto(situacao, status) {
  if (status === 'aprovado' || status === 'reprovado') return false;
  const s = String(situacao || '').toLowerCase();
  if (!s) return true;
  return !/cancel|rejeit|conclu|formaliz|finaliz/.test(s);
}

function criar(opcoes) {
  const { db = require('../db'), estados = null } = opcoes || {};

  /** Quem analisa cadastro vê o resumo completo; quem só solicita, não. É a
      MESMA regra de acesso já usada na Blacklist, nos Relatórios e no
      acompanhamento de pesquisa. Nenhuma permissão nova é criada aqui. */
  function analisa(usuario) {
    if (!usuario) return false;
    const papeis = require('../papeis');
    return papeis.ehAdmin(usuario.papel) || papeis.paineisDoPapel(usuario.papel).length > 0;
  }

  async function porCpf(cpf) {
    const d = apenasDigitos(cpf);
    if (d.length !== 11) return [];
    const grafias = grafiasDeCpf(d);

    // Caminho 1: cadastro estruturado (condutor → solicitação).
    const estruturadas = await db
      .prepare(
        `SELECT s.id, s.criado_em, s.status, s.assunto, s.origem, s.solicitante_nome,
                s.observacao, s.revisado_em
           FROM solicitacoes s
           JOIN solicitacao_cadastro sc ON sc.solicitacao_id = s.id
           JOIN condutores c            ON c.id = sc.condutor_id
          WHERE c.cpf = ?
          ORDER BY s.id DESC
          LIMIT 50`
      )
      .all(d);

    // Caminho 2: Forms, texto livre. Duas grafias, sem regex no banco.
    const doForms = await db
      .prepare(
        `SELECT id, criado_em, status, assunto, origem, solicitante_nome,
                observacao, revisado_em
           FROM solicitacoes
          WHERE coalesce(detalhes, '') LIKE ? OR coalesce(detalhes, '') LIKE ?
          ORDER BY id DESC
          LIMIT 50`
      )
      .all(`%${grafias[0]}%`, `%${grafias[1]}%`);

    return juntar(estruturadas, doForms);
  }

  async function porPlaca(valor) {
    const placa = normalizarPlaca(valor);
    if (!placa || placa.length !== 7) return [];
    const grafias = grafiasDePlaca(placa);

    const estruturadas = await db
      .prepare(
        `SELECT s.id, s.criado_em, s.status, s.assunto, s.origem, s.solicitante_nome,
                s.observacao, s.revisado_em
           FROM solicitacoes s
           JOIN solicitacao_cadastro sc ON sc.solicitacao_id = s.id
          WHERE sc.placa_cavalo = ? OR sc.placa_carreta = ?
          ORDER BY s.id DESC
          LIMIT 50`
      )
      .all(placa, placa);

    const doForms = await db
      .prepare(
        `SELECT id, criado_em, status, assunto, origem, solicitante_nome,
                observacao, revisado_em
           FROM solicitacoes
          WHERE upper(coalesce(detalhes, '')) LIKE ? OR upper(coalesce(detalhes, '')) LIKE ?
          ORDER BY id DESC
          LIMIT 50`
      )
      .all(`%${grafias[0]}%`, `%${grafias[1]}%`);

    return juntar(estruturadas, doForms);
  }

  function juntar(a, b) {
    const porId = new Map();
    for (const linha of [...a, ...b]) porId.set(linha.id, linha);
    return [...porId.values()].sort((x, y) => y.id - x.id);
  }

  async function pesquisaDe(cpf) {
    const d = apenasDigitos(cpf);
    if (d.length !== 11) return null;
    try {
      const p = await db
        .prepare(
          `SELECT apto, data_pesquisa, data_validade, consultado_em
             FROM pesquisa_brk WHERE cpf = ?`
        )
        .get(d);
      if (!p) return null;
      return {
        apto: p.apto === null || p.apto === undefined ? null : !!p.apto,
        dataPesquisa: p.data_pesquisa || null,
        validade: p.data_validade || null,
        consultadoEm: p.consultado_em || null,
      };
    } catch (err) {
      // Tabela ausente num banco antigo não derruba o resumo.
      return null;
    }
  }

  /**
   * O resumo em si.
   *
   * @param {{cpf?:string, placa?:string}} chave  o que se está prestes a cadastrar
   * @param {{usuario?:object}} ctx
   */
  async function historico(chave, ctx) {
    const { cpf, placa } = chave || {};
    const usuario = (ctx || {}).usuario || null;
    const completo = analisa(usuario);

    const temCpf = apenasDigitos(cpf).length === 11;
    const temPlaca = normalizarPlaca(placa).length === 7;
    if (!temCpf && !temPlaca) {
      return { ok: false, erro: 'Informe um CPF ou uma placa completos.' };
    }

    const linhas = temCpf ? await porCpf(cpf) : await porPlaca(placa);

    const abertas = [];
    const anteriores = [];
    for (const l of linhas) {
      const situacao = estados && estados.derivar ? estados.derivar(l) : null;
      const item = {
        id: l.id,
        criadoEm: l.criado_em,
        origem: l.origem || 'nativo',
        assunto: l.assunto || null,
        situacao: situacao || l.status || null,
        solicitante: completo ? l.solicitante_nome || null : null,
      };
      if (emAberto(situacao, l.status)) abertas.push(item);
      else {
        // O MOTIVO DA REPROVAÇÃO SÓ PARA QUEM ANALISA (P5.6).
        if (completo && l.status === 'reprovado') item.observacao = l.observacao || null;
        item.decididoEm = l.revisado_em || null;
        anteriores.push(item);
      }
    }

    const pesquisa = temCpf ? await pesquisaDe(cpf) : null;

    const saida = {
      ok: true,
      chave: temCpf
        ? { tipo: 'cpf', valor: apenasDigitos(cpf), rotulo: formatarCpf(apenasDigitos(cpf)) }
        : { tipo: 'placa', valor: normalizarPlaca(placa), rotulo: normalizarPlaca(placa) },
      emAndamento: abertas,
      anteriores: anteriores.slice(0, TETO_ANTERIORES),
      totalAnteriores: anteriores.length,
      pesquisa,
      travaDura: TRAVA_DURA,
      // AVISA, NÃO BLOQUEIA: `podeSeguir` só vira false quando a trava dura for
      // ligada por decisão do Tráfego.
      podeSeguir: !(TRAVA_DURA && abertas.length > 0),
      precisaConfirmar: abertas.length > 0,
    };

    if (abertas.length > 0) {
      const n = abertas.length;
      saida.aviso =
        n === 1
          ? `Já existe uma solicitação em andamento para ${saida.chave.rotulo} (nº ${abertas[0].id}).`
          : `Já existem ${n} solicitações em andamento para ${saida.chave.rotulo}.`;
    }

    if (!completo) {
      // Para quem só preenche formulário: a existência do histórico, nada do
      // conteúdo do julgamento.
      saida.restrito = true;
      saida.nota = 'Para detalhes desta análise, fale com o Tráfego.';
    }

    return saida;
  }

  return { historico, porCpf, porPlaca, pesquisaDe, analisa, TETO_ANTERIORES, TRAVA_DURA };
}

module.exports = { criar, grafiasDeCpf, grafiasDePlaca, emAberto, TETO_ANTERIORES, TRAVA_DURA };
