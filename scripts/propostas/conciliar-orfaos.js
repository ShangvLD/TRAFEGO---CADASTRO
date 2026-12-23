/* ============================================================================
   P1.3 — Conciliação de documentos x objetos do Storage.

   Confronta os objetos do bucket `cadastros` (storage.objects) com os registros
   de `documentos.caminho`, nas duas direções:
     - objeto SEM registro  (órfão: hoje 12, todos sob a pasta antiga CADASTROS/)
     - registro SEM objeto  (hoje 0)

   SOMENTE LEITURA. Relatório sem dado pessoal: o caminho do objeto embute nome e
   CPF (convenção antiga), então aqui só saem id, tamanho, data, extensão e a
   pasta-raiz — nunca o caminho completo.

   Desde a proposta 005 existe `upload_pendente`: a INTENÇÃO de upload, gravada
   antes de o navegador enviar o arquivo. Com ela um órfão deixa de ser mudo —
   sabemos de qual solicitação, de que tipo e de quem era. Então há dois grupos:

     (A) órfão COM intenção  -> adotável: dá para criar o registro que faltou
     (B) órfão SEM intenção  -> os 12 legados; só relatório. Adotar seria
                                inventar a qual cadastro o arquivo pertence, e
                                o formato antigo nem permite conferir isso.

   Modo padrão: SIMULAÇÃO (não grava nada). Com --real, adota o grupo (A) e
   limpa intenções velhas que nunca viraram arquivo. O grupo (B) continua
   saindo só como relatório, para a reorganização do Storage (item h da
   Entrevista: caminho sem CPF + mover existentes).

   Uso: node scripts/propostas/conciliar-orfaos.js [--real] [--dias-intencao 7]
   ========================================================================== */
const db = require('../../src/db');
const documentos = require('../../src/documentos');

const REAL = process.argv.includes('--real');
const DIAS = (() => {
  const i = process.argv.indexOf('--dias-intencao');
  const v = i > -1 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(v) && v > 0 ? v : 7;
})();

async function main() {
  const resumo = await db.prepare(`
    WITH obj AS (SELECT id, name FROM storage.objects WHERE bucket_id='cadastros'),
         doc AS (SELECT caminho FROM documentos WHERE caminho IS NOT NULL)
    SELECT
      (SELECT count(*)::int FROM obj) AS objetos,
      (SELECT count(*)::int FROM obj o WHERE NOT EXISTS (SELECT 1 FROM doc d WHERE d.caminho=o.name)) AS orfaos,
      (SELECT count(*)::int FROM doc d WHERE NOT EXISTS (SELECT 1 FROM obj o WHERE o.name=d.caminho)) AS registros_sem_objeto
  `).get();

  console.log(`[conciliar-orfaos] ${REAL ? 'MODO REAL (vai gravar)' : 'SIMULAÇÃO (não grava nada)'}`);
  console.log(`  objetos no bucket cadastros:      ${resumo.objetos}`);
  console.log(`  órfãos (objeto sem registro):     ${resumo.orfaos}`);
  console.log(`  registros sem objeto:             ${resumo.registros_sem_objeto}`);

  const orfaos = await db.prepare(`
    WITH obj AS (
      SELECT id, name, (metadata->>'size')::bigint AS size, created_at,
             split_part(name,'/',1) AS pasta,
             lower(reverse(split_part(reverse(name),'.',1))) AS ext
        FROM storage.objects WHERE bucket_id='cadastros'
    ), doc AS (SELECT caminho FROM documentos WHERE caminho IS NOT NULL)
    SELECT o.id, o.size, left(o.created_at::text,10) AS dt, o.pasta, o.ext
      FROM obj o WHERE NOT EXISTS (SELECT 1 FROM doc d WHERE d.caminho=o.name)
     ORDER BY o.created_at
  `).all();

  if (orfaos.length) {
    console.log('\n  Órfãos (metadado seguro, sem caminho/nome/CPF):');
    for (const o of orfaos) {
      console.log(`    id=${o.id}  pasta=${o.pasta}  ${o.ext}  ${o.size}B  ${o.dt}`);
    }
  }

  /* ---- (A) Órfãos COM intenção de upload: adotáveis ---- */
  let adotaveis = [];
  try {
    adotaveis = await db.prepare(`
      SELECT p.caminho, p.modulo, p.solicitacao_id, p.tipo, p.content_type, p.tamanho,
             p.provedor, p.bucket, p.criado_por
        FROM upload_pendente p
        JOIN storage.objects o ON o.bucket_id = 'cadastros' AND o.name = p.caminho
       WHERE NOT EXISTS (SELECT 1 FROM documentos d WHERE d.caminho = p.caminho)
       ORDER BY p.criado_em
    `).all();
  } catch (e) {
    console.log('\n  (upload_pendente não existe neste banco: proposta 005 ainda não aplicada)');
  }

  console.log(`\n  Órfãos ADOTÁVEIS (têm intenção registrada): ${adotaveis.length}`);
  for (const a of adotaveis) {
    // Sem caminho no log: ele carrega nome e CPF no formato antigo.
    console.log(`    solicitacao=${a.modulo}#${a.solicitacao_id}  tipo=${a.tipo}  ${a.tamanho || '?'}B`);
  }

  if (REAL && adotaveis.length) {
    let feitos = 0;
    for (const a of adotaveis) {
      try {
        await documentos.registrar({
          modulo: a.modulo,
          solicitacaoId: a.solicitacao_id,
          tipo: a.tipo,
          caminho: a.caminho,
          nomeOriginal: null,
          contentType: a.content_type,
          tamanho: a.tamanho,
          provedor: a.provedor,
          bucket: a.bucket,
          criadoPor: a.criado_por,
        });
        feitos += 1;
      } catch (e) {
        console.log(`    FALHOU adotar solicitacao=${a.modulo}#${a.solicitacao_id}: ${e.message}`);
      }
    }
    console.log(`  adotados: ${feitos}/${adotaveis.length}`);
  } else if (adotaveis.length) {
    console.log('  (simulação: nada gravado — rode com --real para adotar)');
  }

  /* ---- Intenções velhas que nunca viraram arquivo ---- */
  let velhas = { n: 0 };
  try {
    velhas = await db.prepare(`
      SELECT count(*)::int AS n FROM upload_pendente p
       WHERE p.criado_em < now() - ($1 || ' days')::interval
         AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='cadastros' AND o.name = p.caminho)
    `).get(String(DIAS));
  } catch (e) {
    /* sem a tabela, nada a fazer */
  }
  console.log(`\n  Intenções com mais de ${DIAS} dia(s) e sem arquivo no bucket: ${velhas.n}`);
  if (REAL && velhas.n) {
    const r = await db.prepare(`
      DELETE FROM upload_pendente p
       WHERE p.criado_em < now() - ($1 || ' days')::interval
         AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='cadastros' AND o.name = p.caminho)
    `).run(String(DIAS));
    console.log(`  limpas: ${r.changes}`);
  } else if (velhas.n) {
    console.log('  (simulação: nada apagado — rode com --real para limpar)');
  }
}

main().then(() => db.fechar()).catch((e) => { console.error(e.message); db.fechar(); process.exitCode = 1; });
