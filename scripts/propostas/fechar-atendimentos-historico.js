/* ============================================================================
   P1.4 — Fechar em lote os atendimentos abertos do histórico.

   Hoje 100% dos atendimentos têm `saiu_em` nulo (nunca fecham). Daqui pra
   frente o fechamento é automático na decisão/finalização (código). Este script
   trata o PASSIVO: para cada atendimento ABERTO cuja solicitação JÁ teve
   desfecho, grava `saiu_em` = finalizado_em (ou, na falta, revisado_em).

   Atendimentos de solicitações ainda pendentes (sem desfecho) NÃO são tocados.

   Uso:
     node scripts/propostas/fechar-atendimentos-historico.js          # simulação
     node scripts/propostas/fechar-atendimentos-historico.js --real   # aplica

   Simulação só faz SELECT e imprime o antes/depois. Nada de dado pessoal no
   relatório (só contagens e ids). Idempotente: rodar de novo não refecha nada.
   ========================================================================== */
const db = require('../../src/db');

const REAL = process.argv.includes('--real');

// Casa só pelo id da solicitação do módulo "terceiro" (a tabela solicitacoes).
// "Com desfecho" = status aprovado/reprovado OU finalizado_em preenchido (parcial).
const SELECT_ALVO = `
  SELECT a.id AS atendimento_id, a.solicitacao_id,
         COALESCE(s.finalizado_em, s.revisado_em) AS quando
    FROM atendimentos a
    JOIN solicitacoes s ON s.id = a.solicitacao_id
   WHERE a.modulo = 'terceiro'
     AND a.saiu_em IS NULL
     AND (s.status IN ('aprovado','reprovado') OR s.finalizado_em IS NOT NULL)
     AND COALESCE(s.finalizado_em, s.revisado_em) IS NOT NULL`;

async function main() {
  const totalAbertos = (await db.prepare(
    `SELECT count(*)::int n FROM atendimentos WHERE modulo='terceiro' AND saiu_em IS NULL`
  ).get()).n;
  const alvo = await db.prepare(SELECT_ALVO).all();

  console.log(`[fechar-atendimentos] modo: ${REAL ? 'REAL' : 'SIMULAÇÃO'}`);
  console.log(`  atendimentos abertos (terceiro): ${totalAbertos}`);
  console.log(`  com solicitação já com desfecho (fecháveis): ${alvo.length}`);
  console.log(`  ficam abertos (solicitação ainda sem desfecho): ${totalAbertos - alvo.length}`);

  if (!REAL) {
    console.log('  (simulação — nada gravado; rode com --real para aplicar)');
    return;
  }

  let fechados = 0;
  for (const r of alvo) {
    const info = await db.prepare(
      `UPDATE atendimentos SET saiu_em = ?, atualizado_em = ?
        WHERE id = ? AND saiu_em IS NULL`
    ).run(r.quando, r.quando, r.atendimento_id);
    fechados += info.changes || 0;
  }
  const restam = (await db.prepare(
    `SELECT count(*)::int n FROM atendimentos WHERE modulo='terceiro' AND saiu_em IS NULL`
  ).get()).n;
  console.log(`  FECHADOS: ${fechados}`);
  console.log(`  abertos restantes: ${restam}`);
}

main().then(() => db.fechar()).catch((e) => { console.error(e.message); db.fechar(); process.exitCode = 1; });
