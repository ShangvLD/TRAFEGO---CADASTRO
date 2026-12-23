/* ============================================================================
   P5.4 / P5.5 — Anotações no histórico do cadastro

   Duas coisas que o usuário decide na hora de enviar e que hoje se perdiam:

     1. ele viu que já existe solicitação em andamento e **confirmou** abrir
        outra mesmo assim;
     2. o sistema **propôs renovação** (há pesquisa anterior válida) e ele
        **recusou**, dizendo por quê.

   As duas viram linha no `evento_solicitacao` do P2. Sem isso, a pergunta
   "por que abriram dois cadastros para a mesma placa na mesma semana?" não
   tem resposta — e é uma pergunta que vai ser feita.

   POR QUE DE = PARA

   `evento_solicitacao` foi feito para transições de estado. Estas não são
   transições: são ANOTAÇÕES sobre a solicitação, que nasce e continua no
   mesmo estado. Em vez de inventar uma tabela nova para duas linhas, usamos a
   que já existe, com `de` igual a `para` — e a tela mostra isso como nota, não
   como seta (ver `cicloDeVida` em public/v2/janela-solicitacao.js).

   Tolerante à proposta 011 ausente, pela mesma razão da proveniência: anotação
   que falta não pode custar um cadastro.
   ========================================================================== */

'use strict';

const TIPOS = {
  duplicidade: 'duplicidade_confirmada',
  renovacaoRecusada: 'renovacao_recusada',
};

/** Limite do texto livre que o usuário escreve. Justificativa é uma frase,
    não um anexo — e o histórico é lido por gente. */
const MAX_MOTIVO = 300;

function semProposta011(err) {
  return err && (err.code === '42P01' || err.code === '42703');
}

let jaAvisou = false;
function avisarUmaVez(registrar) {
  if (jaAvisou) return;
  jaAvisou = true;
  registrar(
    '[memoria] anotação não gravada: `evento_solicitacao` ainda não existe ' +
      '(proposta 011 não aplicada). O cadastro segue normalmente.'
  );
}

function limpar(texto) {
  return String(texto == null ? '' : texto)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MOTIVO);
}

/**
 * Grava as anotações de uma solicitação recém-criada.
 *
 * @param {{modulo:string, solicitacaoId:number, estado:string, quem:string}} alvo
 * @param {{duplicidade?:{confirmou:boolean, abertas?:number[]},
 *          renovacao?:{recusou:boolean, motivo?:string, pesquisaAte?:string}}} decisoes
 */
async function registrar(alvo, decisoes, opcoes) {
  const { db = require('../db'), avisar = console.warn } = opcoes || {};
  if (!decisoes || !alvo || !alvo.solicitacaoId) return { gravou: false, motivo: 'sem_decisoes' };

  const estado = alvo.estado || 'enviada';
  const modulo = alvo.modulo || 'terceiro';
  const linhas = [];

  const dup = decisoes.duplicidade;
  if (dup && dup.confirmou) {
    const quais = Array.isArray(dup.abertas) ? dup.abertas.filter((n) => Number.isFinite(Number(n))) : [];
    linhas.push({
      tipo: TIPOS.duplicidade,
      motivo:
        'Confirmou abrir mesmo havendo solicitação em andamento' +
        (quais.length ? ` (nº ${quais.join(', nº ')})` : '') +
        '.',
    });
  }

  const ren = decisoes.renovacao;
  if (ren && ren.recusou) {
    const porque = limpar(ren.motivo);
    linhas.push({
      tipo: TIPOS.renovacaoRecusada,
      // SEM JUSTIFICATIVA A ANOTAÇÃO AINDA VALE. O fato de ter recusado é o
      // que importa; a frase é o detalhe. Exigir texto aqui só ensinaria a
      // digitar ponto final.
      motivo:
        'Recusou a renovação proposta' +
        (ren.pesquisaAte ? ` (pesquisa válida até ${limpar(ren.pesquisaAte)})` : '') +
        (porque ? `: ${porque}` : '.'),
    });
  }

  if (!linhas.length) return { gravou: false, motivo: 'nada_a_anotar' };

  let gravadas = 0;
  for (const linha of linhas) {
    try {
      await db
        .prepare(
          `INSERT INTO evento_solicitacao (modulo, solicitacao_id, de, para, motivo, origem, quem, chave)
           VALUES (?, ?, ?, ?, ?, 'humano', ?, ?)
           ON CONFLICT (chave) WHERE chave IS NOT NULL DO NOTHING`
        )
        .run(
          modulo,
          alvo.solicitacaoId,
          estado,
          estado,
          linha.motivo,
          alvo.quem || null,
          // Uma anotação de cada tipo por solicitação: dois cliques não viram
          // duas linhas.
          `${modulo}:${alvo.solicitacaoId}:${linha.tipo}`
        );
      gravadas += 1;
    } catch (err) {
      if (semProposta011(err)) {
        avisarUmaVez(avisar);
        return { gravou: false, motivo: 'proposta_011_ausente' };
      }
      throw err;
    }
  }
  return { gravou: true, quantas: gravadas };
}

/** Só para o teste. */
function esquecerAviso() {
  jaAvisou = false;
}

module.exports = { registrar, TIPOS, MAX_MOTIVO, limpar, esquecerAviso };
