/* ============================================================================
   Fila de execução (outbox) — P3.E. NASCE DORMINDO.

   Nada chama este módulo ainda. Ele existe para que a proposta 021 possa ser
   TESTADA de verdade: idempotência, retentativa com espera crescente, limite,
   dead-letter e trava contra dois workers na mesma linha. Fila sem teste é
   promessa; o que se testa aqui é justamente o que dá errado.

   `rodar()` só aceita um executor passado por quem chama, e nesta rodada o
   único existente é o conector Fake. Não há executor padrão de propósito: um
   padrão é o que faz a fila disparar sozinha no dia em que alguém a ligar sem
   querer.

   Tolerante à proposta 021 não aplicada: sem a tabela, as funções avisam uma
   vez e desistem — o portal segue como hoje.

   LGPD: aqui não passa payload. Passa chave, destino e situação.
   ========================================================================== */

const db = require('../db');
const contrato = require('./contrato');

let avisou = false;
function semProposta021(e) {
  return e && (e.code === '42703' || e.code === '42P01');
}
function avisarUmaVez(e) {
  if (!avisou) {
    avisou = true;
    console.warn('[fila] proposta 021 não aplicada neste banco:', e.code || e.message);
  }
}

/**
 * Põe na fila. A mesma chave não entra duas vezes: mudou o mapa, é envio novo;
 * não mudou, é a mesma coisa de novo.
 *
 * Devolve { ok, id, jaEstava }.
 */
async function enfileirar({ modulo, solicitacaoId, destino, versaoMapa, maxTentativas = 5 }) {
  const chave = contrato.chaveDeEnvio({ modulo, solicitacaoId, destino, versaoMapa });
  try {
    const ja = await db.prepare('SELECT id FROM outbox_execucao WHERE chave = ?').get(chave);
    if (ja) return { ok: true, id: ja.id, chave, jaEstava: true };

    await db
      .prepare(
        `INSERT INTO outbox_execucao (modulo, solicitacao_id, destino, versao_mapa, chave, max_tentativas)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(modulo, solicitacaoId, destino, String(versaoMapa), chave, maxTentativas);
    const novo = await db.prepare('SELECT id FROM outbox_execucao WHERE chave = ?').get(chave);
    return { ok: true, id: novo && novo.id, chave, jaEstava: false };
  } catch (e) {
    // Corrida entre dois enfileiramentos: o índice único resolveu, e isso é
    // sucesso, não falha.
    if (e && e.code === '23505') {
      const ja = await db.prepare('SELECT id FROM outbox_execucao WHERE chave = ?').get(chave);
      return { ok: true, id: ja && ja.id, chave, jaEstava: true };
    }
    if (semProposta021(e)) {
      avisarUmaVez(e);
      return { ok: false, motivo: 'fila indisponível neste banco' };
    }
    throw e;
  }
}

/**
 * Pega uma linha para trabalhar e TRAVA. O UPDATE ... WHERE situacao='na_fila'
 * é a trava: dois workers tentando, só um muda a linha.
 *
 * @param travadaPor  quem pegou (nome do worker)
 */
async function pegar({ travadaPor = 'worker', agora = null } = {}) {
  try {
    // O "agora" é o do BANCO, não o do Node. Com os dois relógios diferentes
    // — e eles são diferentes — uma linha recém-enfileirada ficava invisível
    // por alguns milissegundos, e o worker voltava de mãos vazias sem motivo.
    const linha = await db
      .prepare(
        `UPDATE outbox_execucao
            SET situacao = 'em_andamento', travada_em = now(), travada_por = ?, atualizado_em = now()
          WHERE id = (
            SELECT id FROM outbox_execucao
             WHERE situacao = 'na_fila' AND proxima_em <= COALESCE(?::timestamptz, now())
             ORDER BY proxima_em, id
             LIMIT 1
          )
          RETURNING *`
      )
      .get(travadaPor, agora ? agora.toISOString() : null);
    return linha || null;
  } catch (e) {
    if (semProposta021(e)) {
      avisarUmaVez(e);
      return null;
    }
    throw e;
  }
}

/** Deu certo. Guarda o identificador do destino em `execucao_destino`, se houver. */
async function concluir(linha, { idExterno, quem } = {}) {
  await db
    .prepare(
      `UPDATE outbox_execucao
          SET situacao = 'concluida', travada_em = NULL, travada_por = NULL,
              ultimo_erro = NULL, atualizado_em = now()
        WHERE id = ?`
    )
    .run(linha.id);
  await registrarDestino(linha, { situacao: 'cadastrado', idExterno, quem });
  return { ok: true, situacao: 'concluida' };
}

/**
 * Deu errado. Erro definitivo vai direto para dead-letter — repetir o que não
 * tem conserto só enche a fila e esconde o que tem.
 */
async function falhar(linha, erro, { agora = new Date() } = {}) {
  const definitivo = erro && erro.recuperavel === false;
  const tentativas = Number(linha.tentativas || 0) + 1;
  const estourou = tentativas >= Number(linha.max_tentativas || 5);
  const situacao = definitivo || estourou ? 'dead_letter' : 'na_fila';
  const proxima = new Date(agora.getTime() + contrato.esperaDeRetentativa(tentativas));
  const msg = contrato.sanitizarErro(erro);

  await db
    .prepare(
      `UPDATE outbox_execucao
          SET situacao = ?, tentativas = ?, proxima_em = ?, ultimo_erro = ?,
              travada_em = NULL, travada_por = NULL, atualizado_em = now()
        WHERE id = ?`
    )
    .run(situacao, tentativas, proxima.toISOString(), msg, linha.id);

  if (situacao === 'dead_letter') {
    await registrarDestino(linha, { situacao: 'erro', erro: msg });
  }
  return { ok: false, situacao, tentativas, proxima_em: proxima.toISOString(), motivo: msg };
}

/** Linha travada há muito tempo é worker que morreu: volta para a fila. */
async function destravarAbandonadas({ minutos = 15, agora = new Date() } = {}) {
  const limite = new Date(agora.getTime() - minutos * 60 * 1000).toISOString();
  try {
    const r = await db
      .prepare(
        `UPDATE outbox_execucao
            SET situacao = 'na_fila', travada_em = NULL, travada_por = NULL, atualizado_em = now()
          WHERE situacao = 'em_andamento' AND travada_em IS NOT NULL AND travada_em < ?`
      )
      .run(limite);
    return { ok: true, devolvidas: (r && (r.changes ?? r.rowCount)) || 0 };
  } catch (e) {
    if (semProposta021(e)) {
      avisarUmaVez(e);
      return { ok: false, devolvidas: 0 };
    }
    throw e;
  }
}

/** Espelha o resultado em `execucao_destino` (proposta 020), se ela existir. */
async function registrarDestino(linha, { situacao, idExterno, quem, erro } = {}) {
  try {
    await db
      .prepare(
        `INSERT INTO execucao_destino (modulo, solicitacao_id, destino, situacao, id_externo, versao_mapa, quem, em, erro, tentativas)
         VALUES (?, ?, ?, ?, ?, ?, ?, now(), ?, ?)
         ON CONFLICT (modulo, solicitacao_id, destino) DO UPDATE
            SET situacao = EXCLUDED.situacao,
                id_externo = COALESCE(EXCLUDED.id_externo, execucao_destino.id_externo),
                versao_mapa = EXCLUDED.versao_mapa,
                quem = COALESCE(EXCLUDED.quem, execucao_destino.quem),
                em = EXCLUDED.em,
                erro = EXCLUDED.erro,
                tentativas = execucao_destino.tentativas + 1,
                atualizado_em = now()`
      )
      .run(
        linha.modulo,
        linha.solicitacao_id,
        linha.destino,
        situacao,
        idExterno || null,
        linha.versao_mapa,
        quem || null,
        erro || null,
        Number(linha.tentativas || 0)
      );
  } catch (e) {
    if (semProposta021(e)) {
      avisarUmaVez(e);
      return;
    }
    throw e;
  }
}

/**
 * Roda uma volta da fila com o executor que VOCÊ passar. Sem executor padrão.
 *
 * @param executar  async (linha) => { ok, id_externo }  — lança para falhar
 */
async function rodar({ executar, travadaPor = 'worker', limite = 10, agora = null } = {}) {
  if (typeof executar !== 'function') {
    throw new Error('a fila não tem executor padrão: passe um explicitamente');
  }
  const feitas = [];
  for (let i = 0; i < limite; i++) {
    const linha = await pegar({ travadaPor, agora });
    if (!linha) break;
    try {
      const r = await executar(linha);
      feitas.push(await concluir(linha, { idExterno: r && r.id_externo, quem: r && r.quem }));
    } catch (e) {
      feitas.push(await falhar(linha, e, agora ? { agora } : {}));
    }
  }
  return feitas;
}

module.exports = { enfileirar, pegar, concluir, falhar, destravarAbandonadas, rodar, registrarDestino };
