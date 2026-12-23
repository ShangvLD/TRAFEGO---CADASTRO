/* ============================================================================
   Ciclo de vida da solicitação: estado explícito + histórico imutável (P2.B)

   REGRA QUE ORGANIZA ESTE ARQUIVO: isto NÃO é uma segunda verdade. A situação
   do cadastro continua vindo dos mesmos dados de sempre — RDO, decisões por
   cliente e formalização no Datapar. O que este módulo faz é DERIVAR o estado
   desses dados e, quando ele muda, gravar um evento. Assim o portal ganha o que
   não tinha (quando entrou em análise, quem moveu, por quê) sem passar a ter
   dois lugares dizendo coisas diferentes sobre o mesmo cadastro.

   Duas exceções, e só duas: `pendencia_documento` e `cancelada` não têm fonte
   no dado — existem porque uma pessoa disse. Esses dois são "grudentos": a
   derivação não os desfaz sozinha, só um desfecho real (rejeitada, aprovada
   para cadastro, formalizada) passa por cima.

   O histórico é append only de verdade: a proposta 011 põe um gatilho que
   recusa UPDATE e DELETE em `evento_solicitacao`. Histórico que pode ser
   reescrito não é histórico.

   Tolerante à proposta 011 não aplicada: sem a coluna/tabela, as funções
   desistem em silêncio (um aviso no log, uma vez) e o portal segue funcionando
   exatamente como antes.
   ========================================================================== */

const db = require('./db');

/** Ordem do ciclo, para a tela e para conferir avanço. */
const ESTADOS = [
  { id: 'enviada', rotulo: 'Enviada', ajuda: 'Chegou e está na fila.' },
  { id: 'em_analise', rotulo: 'Em análise', ajuda: 'Alguém do Tráfego está cuidando.' },
  { id: 'pendencia_documento', rotulo: 'Pendência de documento', ajuda: 'Falta documento do solicitante.' },
  { id: 'aprovada_para_cadastro', rotulo: 'Aprovada para cadastro', ajuda: 'Decidida; falta cadastrar no Datapar.' },
  { id: 'em_cadastro', rotulo: 'Em cadastro', ajuda: 'Sendo digitada no Datapar.' },
  { id: 'formalizada_no_datapar', rotulo: 'Formalizada no Datapar', ajuda: 'Concluída: existe no Datapar.' },
  { id: 'rejeitada', rotulo: 'Rejeitada', ajuda: 'Recusada. Não vai para o Datapar.' },
  { id: 'cancelada', rotulo: 'Cancelada', ajuda: 'Encerrada sem decisão.' },
];
const POR_ID = Object.fromEntries(ESTADOS.map((e) => [e.id, e]));

/**
 * Transições permitidas. Quem não está aqui não acontece — e tentar devolve
 * erro em vez de gravar um histórico que não faz sentido.
 */
const TRANSICOES = {
  enviada: ['em_analise', 'pendencia_documento', 'aprovada_para_cadastro', 'rejeitada', 'cancelada'],
  em_analise: ['pendencia_documento', 'aprovada_para_cadastro', 'rejeitada', 'cancelada'],
  pendencia_documento: ['em_analise', 'aprovada_para_cadastro', 'rejeitada', 'cancelada'],
  aprovada_para_cadastro: ['em_cadastro', 'formalizada_no_datapar', 'rejeitada', 'cancelada', 'pendencia_documento'],
  em_cadastro: ['formalizada_no_datapar', 'aprovada_para_cadastro', 'rejeitada', 'cancelada'],
  // Terminais. Voltar de formalizada só desfazendo a marcação (vira aprovada).
  formalizada_no_datapar: ['aprovada_para_cadastro'],
  rejeitada: ['em_analise'],
  cancelada: ['em_analise'],
};

/** Os dois que só existem por ato humano: a derivação não os desfaz sozinha. */
const MANUAIS = ['pendencia_documento', 'cancelada'];
/** Um desfecho real pode passar por cima de um estado manual. */
const DESFECHOS = ['rejeitada', 'aprovada_para_cadastro', 'formalizada_no_datapar'];

function podeIr(de, para) {
  if (!POR_ID[para]) return false;
  if (!de) return true;
  if (de === para) return false;
  return (TRANSICOES[de] || []).includes(para);
}

/** Erro de coluna/tabela ausente = proposta 011 ainda não aplicada. */
let avisou = false;
function semProposta011(e) {
  return e && (e.code === '42703' || e.code === '42P01');
}
function avisarUmaVez(e) {
  if (!avisou) {
    avisou = true;
    console.warn('[estados] proposta 011 não aplicada neste banco:', e.code || e.message);
  }
}

/**
 * Qual estado os DADOS dizem que este cadastro está. Devolve null quando não há
 * opinião forte o bastante para mexer num estado manual.
 *
 * @param row        linha de solicitacoes (precisa de status, datapar_situacao)
 * @param situacao   o que src/fluxo.js já calcula (rdo, decisões)
 * @param emAtendimento  alguém assumiu
 */
function derivar(row, { situacao, emAtendimento } = {}) {
  if (!row) return null;

  // 1. Formalizada: é o fim da linha, e tem prova (id do Datapar ou lote).
  if (row.datapar_situacao === 'no_datapar') return 'formalizada_no_datapar';

  // 2. Rejeitada: reprovada no RDO ou por todos os clientes.
  // ATENÇÃO ao `!= null`: sem ele, `Number(null) === 0` daria "reprovado no RDO"
  // para TODO cadastro que ainda não foi pesquisado — a maioria deles.
  const rdoReprovado = row.rdo_aprovado != null && Number(row.rdo_aprovado) === 0;
  const reprovada =
    row.status === 'reprovado' ||
    (situacao && situacao.situacao === 'reprovado') ||
    rdoReprovado;
  if (reprovada) return 'rejeitada';

  // 3. Decidida e fechada: falta só cadastrar no Datapar.
  // `status = 'aprovado'` entra aqui pelo mesmo motivo que `'reprovado'` entra
  // no item 2: é a decisão do cadastro inteiro, gravada por quem decidiu.
  // Ler um lado e ignorar o outro deixaria o cadastro aprovado parado em
  // "em análise" para sempre.
  const fechou =
    row.status === 'aprovado' ||
    !!(situacao && situacao.finalizado) ||
    !!row.finalizado_em;
  if (fechou) return 'aprovada_para_cadastro';

  // 4. Alguém está cuidando.
  if (emAtendimento) return 'em_analise';

  // 5. Nada aconteceu ainda. Opinião fraca: não desfaz estado manual.
  return 'enviada';
}

/**
 * Grava uma transição (e o evento). Devolve { ok, estado, evento } ou
 * { ok:false, erro } quando a transição não é permitida.
 *
 * @param chave  idempotência: a mesma chave não entra duas vezes.
 */
async function mover(modulo, id, para, { motivo, origem = 'humano', quem, chave, forcar = false } = {}) {
  if (!POR_ID[para]) return { ok: false, erro: `Estado desconhecido: "${para}".` };

  let atual = null;
  try {
    const row = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(id);
    if (!row) return { ok: false, erro: 'Solicitação não encontrada.' };
    atual = row.estado || 'enviada';
  } catch (e) {
    if (semProposta011(e)) {
      avisarUmaVez(e);
      return { ok: false, erro: 'Histórico de estados indisponível (proposta 011 não aplicada).' };
    }
    throw e;
  }

  if (atual === para) return { ok: true, estado: atual, semMudanca: true };
  if (!forcar && !podeIr(atual, para)) {
    return { ok: false, erro: `Não dá para ir de "${POR_ID[atual] ? POR_ID[atual].rotulo : atual}" para "${POR_ID[para].rotulo}".` };
  }

  try {
    await db.prepare('UPDATE solicitacoes SET estado = ? WHERE id = ?').run(para, id);
    await db
      .prepare(
        `INSERT INTO evento_solicitacao (modulo, solicitacao_id, de, para, motivo, origem, quem, chave)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (chave) WHERE chave IS NOT NULL DO NOTHING`
      )
      .run(modulo, id, atual, para, motivo || null, origem, quem || null, chave || null);
  } catch (e) {
    if (semProposta011(e)) {
      avisarUmaVez(e);
      return { ok: false, erro: 'Histórico de estados indisponível (proposta 011 não aplicada).' };
    }
    throw e;
  }

  return { ok: true, estado: para, de: atual };
}

/**
 * Põe o estado em dia com o que os dados dizem. Chamado depois de cada ação
 * (decisão, RDO, formalização, atendimento). Não faz nada quando já está certo.
 *
 * Respeita os estados manuais: só um desfecho passa por cima deles.
 */
async function sincronizar(modulo, id, row, ctx = {}) {
  const desejado = derivar(row, ctx);
  if (!desejado) return { ok: true, semMudanca: true };

  const atual = row && row.estado ? row.estado : null;
  if (atual === desejado) return { ok: true, estado: atual, semMudanca: true };
  if (atual && MANUAIS.includes(atual) && !DESFECHOS.includes(desejado)) {
    return { ok: true, estado: atual, semMudanca: true, respeitouManual: true };
  }

  const r = await mover(modulo, id, desejado, {
    origem: 'sistema',
    motivo: ctx.motivo || null,
    quem: ctx.quem || null,
    forcar: true, // a derivação reflete o dado; barrá-la deixaria estado e dado brigando
  });
  // Sem a proposta 011 isso falha em silêncio, de propósito: o portal funciona
  // igual, só não registra histórico.
  return r.ok ? r : { ok: true, estado: atual, indisponivel: true };
}

/** Histórico do cadastro, do mais novo para o mais antigo. */
async function historico(modulo, id, { limite = 50 } = {}) {
  try {
    return await db
      .prepare(
        `SELECT de, para, motivo, origem, quem, em
           FROM evento_solicitacao
          WHERE modulo = ? AND solicitacao_id = ?
          ORDER BY em DESC, id DESC
          LIMIT ?`
      )
      .all(modulo, id, limite);
  } catch (e) {
    if (semProposta011(e)) {
      avisarUmaVez(e);
      return [];
    }
    throw e;
  }
}

module.exports = {
  ESTADOS,
  POR_ID,
  TRANSICOES,
  MANUAIS,
  podeIr,
  derivar,
  mover,
  sincronizar,
  historico,
};
