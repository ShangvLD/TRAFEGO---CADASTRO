/* ============================================================================
   P1.6 — Fecho em lote "formalizada no Datapar" (decisão (a), prova indireta).

   Casa o CPF extraído de `detalhes` (regex, nunca impresso) com `motoristas_wr`
   (carga WR/Datapar). Para as solicitações ELEGÍVEIS que casam, marca:
       datapar_situacao = 'no_datapar'
       formalizado_em   = agora
       datapar_origem   = 'lote-WR'   (prova indireta, sem id do Datapar)

   Elegível = status <> 'reprovado' (reprovadas não têm segmento de cadastro,
   ficam 'nao_aplicavel') e ainda não marcada como 'no_datapar'.

   Uso:
     node scripts/propostas/fechar-formalizadas-lote.js          # simulação
     node scripts/propostas/fechar-formalizadas-lote.js --real   # aplica

   Requer a proposta 003 aplicada (colunas datapar_*). Só contagens no relatório;
   nenhum CPF/nome é impresso. Idempotente.
   ========================================================================== */
const db = require('../../src/db');

const REAL = process.argv.includes('--real');

// CPF (11 dígitos) extraído do texto livre, normalizado para só dígitos.
const CPF_SQL = `regexp_replace(substring(detalhes from '[0-9]{3}\\.?[0-9]{3}\\.?[0-9]{3}-?[0-9]{2}'),'[^0-9]','','g')`;

const CTE_ELEGIVEIS = `
  WITH ext AS (
    SELECT id, status, datapar_situacao, ${CPF_SQL} AS cpf
      FROM solicitacoes
     WHERE status <> 'reprovado'
       AND (datapar_situacao IS DISTINCT FROM 'no_datapar')
  ),
  casa AS (
    SELECT e.id
      FROM ext e
     WHERE e.cpf IS NOT NULL AND length(e.cpf) = 11
       AND EXISTS (SELECT 1 FROM motoristas_wr m WHERE regexp_replace(m.cpf,'[^0-9]','','g') = e.cpf)
  )`;

async function main() {
  console.log(`[fechar-formalizadas-lote] modo: ${REAL ? 'REAL' : 'SIMULAÇÃO'}`);

  // A prova do casamento é a base WR. Sem ela não há o que conferir — e falhar
  // com "relation does not exist" não diz isso a quem roda. Em banco de teste
  // a tabela não existe, e isso é esperado, não erro.
  const temWR = await db
    .prepare(
      "SELECT 1 AS t FROM information_schema.tables WHERE table_schema='public' AND table_name='motoristas_wr'"
    )
    .get();
  if (!temWR) {
    console.log('  A tabela motoristas_wr não existe neste banco: nada a conciliar.');
    console.log('  (ela é alimentada pelo robô do WR, e só existe em produção)');
    return;
  }

  const resumo = await db.prepare(`
    ${CTE_ELEGIVEIS}
    SELECT
      (SELECT count(*)::int FROM solicitacoes WHERE status='reprovado') AS reprovadas_nao_aplicavel,
      (SELECT count(*)::int FROM solicitacoes WHERE status<>'reprovado') AS elegiveis,
      (SELECT count(*)::int FROM casa) AS casam_wr
  `).get();

  console.log(`  reprovadas (nao_aplicavel): ${resumo.reprovadas_nao_aplicavel}`);
  console.log(`  elegíveis (status <> reprovado): ${resumo.elegiveis}`);
  console.log(`  casam com motoristas_wr e seriam marcadas 'no_datapar': ${resumo.casam_wr}`);

  if (!REAL) {
    console.log('  (simulação — nada gravado; rode com --real para aplicar)');
    return;
  }

  const info = await db.prepare(`
    ${CTE_ELEGIVEIS}
    UPDATE solicitacoes s
       SET datapar_situacao = 'no_datapar',
           datapar_origem   = 'lote-WR',
           formalizado_em   = COALESCE(formalizado_em, ${db.AGORA_SQL})
      FROM casa c
     WHERE s.id = c.id
  `).run();

  console.log(`  MARCADAS 'no_datapar' (origem lote-WR): ${info.changes || 0}`);
}

main().then(() => db.fechar()).catch((e) => { console.error(e.message); db.fechar(); process.exitCode = 1; });
