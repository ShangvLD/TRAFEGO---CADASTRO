/* ============================================================================
   P5.3 — Gravar de onde veio cada valor

   Quando o usuário ESCOLHE o motorista, o veículo ou o proprietário de uma
   lista do Datapar, o cadastro passa a saber duas coisas que antes se perdiam:
   o identificador do registro do outro lado (`wr_id`) e o fato de o valor ter
   vindo de lá (`origem_valor = 'espelho'`). Quando digita, fica 'digitado' —
   que é o DEFAULT, e é a verdade de tudo que já está gravado.

   POR QUE FORA DA TRANSAÇÃO DO CADASTRO, E EM SILÊNCIO QUANDO FALHA

   As colunas vêm da proposta 040, que ainda não foi aplicada em produção. Se
   esta gravação estivesse dentro dos INSERTs de `cadastros.criar`, o cadastro
   inteiro quebraria em produção até a proposta subir. Proveniência é
   informação SOBRE o cadastro, não o cadastro: ela pode faltar sem que
   ninguém perca uma solicitação. Então ela é um passo à parte, e um erro de
   "coluna não existe" (42703) é engolido de propósito — com aviso no log uma
   única vez, para ninguém achar que está medindo o que não está.

   Nenhum outro erro é engolido.
   ========================================================================== */

'use strict';

const CODIGO_COLUNA_AUSENTE = '42703';
const CODIGO_TABELA_AUSENTE = '42P01';

let jaAvisou = false;

function semColuna(err) {
  return err && (err.code === CODIGO_COLUNA_AUSENTE || err.code === CODIGO_TABELA_AUSENTE);
}

function avisarUmaVez(registrar) {
  if (jaAvisou) return;
  jaAvisou = true;
  registrar(
    '[memoria] proveniência não gravada: as colunas wr_id/origem_valor ainda não ' +
      'existem (proposta 040 não aplicada). O cadastro segue normalmente.'
  );
}

/** Só estes dois valores existem. Qualquer outra coisa é tratada como
    digitado: na dúvida sobre a origem, a resposta honesta é "foi digitado". */
function origemValida(v) {
  return v === 'espelho' ? 'espelho' : 'digitado';
}

/**
 * @param {object} alvos    { condutorId, proprietarioId, placas: {cavalo, carreta} }
 * @param {object} marcas   o que o formulário informou:
 *   { condutor: {wrId, origem}, proprietario: {...}, cavalo: {...}, carreta: {...} }
 */
async function marcar(alvos, marcas, opcoes) {
  const { db = require('../db'), registrar = console.warn } = opcoes || {};
  if (!marcas || typeof marcas !== 'object') return { gravou: false, motivo: 'sem_marcas' };

  const passos = [];

  if (alvos.condutorId && marcas.condutor) {
    passos.push([
      'UPDATE condutores SET wr_id = ?, origem_valor = ? WHERE id = ?',
      [marcas.condutor.wrId || null, origemValida(marcas.condutor.origem), alvos.condutorId],
    ]);
  }
  if (alvos.proprietarioId && marcas.proprietario) {
    passos.push([
      'UPDATE proprietarios SET wr_id = ?, origem_valor = ? WHERE id = ?',
      [marcas.proprietario.wrId || null, origemValida(marcas.proprietario.origem), alvos.proprietarioId],
    ]);
  }
  for (const papel of ['cavalo', 'carreta']) {
    const placa = alvos.placas && alvos.placas[papel];
    if (!placa || !marcas[papel]) continue;
    passos.push([
      'UPDATE veiculos SET wr_id = ?, origem_valor = ? WHERE placa = ?',
      [marcas[papel].wrId || null, origemValida(marcas[papel].origem), placa],
    ]);
  }

  if (!passos.length) return { gravou: false, motivo: 'nada_a_marcar' };

  let gravados = 0;
  for (const [sql, args] of passos) {
    try {
      await db.prepare(sql).run(...args);
      gravados += 1;
    } catch (err) {
      if (semColuna(err)) {
        avisarUmaVez(registrar);
        return { gravou: false, motivo: 'proposta_040_ausente' };
      }
      throw err;
    }
  }
  return { gravou: true, quantos: gravados };
}

/** Só para o teste: devolve o aviso ao estado inicial. */
function esquecerAviso() {
  jaAvisou = false;
}

module.exports = { marcar, origemValida, esquecerAviso };
