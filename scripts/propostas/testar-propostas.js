/* ============================================================================
   Aplica e verifica as propostas de `sql/propostas/` em um banco DESCARTÁVEL.

   O que faz, para cada arquivo NNN_*.sql, em ordem:
     1. aplica o FORWARD (tudo acima do marcador `-- @@ROLLBACK@@`);
     2. aplica o FORWARD DE NOVO — tem de passar sem erro (idempotência);
     3. no fim, aplica o ROLLBACK de todos, na ordem inversa, e confere que o
        schema voltou ao que era antes (mesma lista de tabelas e colunas).

   NUNCA RODA EM PRODUÇÃO. A primeira coisa que faz é recusar qualquer
   DATABASE_URL que não aponte para 127.0.0.1/localhost. Isto não é cerimônia:
   `db.js` roda DDL no boot e estas propostas mexem em tabelas vivas.

   Uso:
     DATABASE_URL=postgres://local:local@127.0.0.1:54329/p1_teste \
       node scripts/propostas/testar-propostas.js
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const PASTA = path.join(__dirname, '..', '..', 'sql', 'propostas');
const MARCADOR = '-- @@ROLLBACK@@';

function exigirBancoLocal(url) {
  if (!url) {
    console.error('Defina DATABASE_URL apontando para um banco descartável local.');
    process.exit(1);
  }
  let host;
  try {
    host = new URL(url).hostname;
  } catch (e) {
    console.error('DATABASE_URL inválida.');
    process.exit(1);
  }
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`RECUSADO: "${host}" não é local. Este script só roda em banco descartável.`);
    process.exit(1);
  }
}

/** Divide o arquivo em forward e rollback pelo marcador. */
function partes(sql) {
  const i = sql.indexOf(MARCADOR);
  if (i === -1) return { forward: sql, rollback: null };
  return { forward: sql.slice(0, i), rollback: sql.slice(i + MARCADOR.length) };
}

/** Retrato do schema: tabelas e colunas do `public`, para comparar antes/depois. */
async function retrato(cli) {
  const r = await cli.query(`
    SELECT table_name, column_name, data_type
      FROM information_schema.columns
     WHERE table_schema = 'public'
     ORDER BY table_name, column_name`);
  const idx = await cli.query(`
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname`);
  return JSON.stringify({
    colunas: r.rows.map((l) => `${l.table_name}.${l.column_name}:${l.data_type}`),
    indices: idx.rows.map((l) => l.indexname),
  });
}

async function main() {
  const url = process.env.DATABASE_URL;
  exigirBancoLocal(url);

  const cli = new Client({ connectionString: url, ssl: false });
  await cli.connect();

  const arquivos = fs
    .readdirSync(PASTA)
    .filter((f) => /^\d{3}_.*\.sql$/.test(f))
    .sort();

  if (!arquivos.length) {
    console.error('Nenhuma proposta NNN_*.sql encontrada.');
    process.exit(1);
  }

  const antes = await retrato(cli);
  let falhas = 0;
  const ok = (t) => console.log(`  PASS  ${t}`);
  const erro = (t, e) => {
    falhas += 1;
    console.log(`  FAIL  ${t}\n        ${String(e.message || e).split('\n')[0]}`);
  };

  console.log(`[propostas] banco descartável: ${new URL(url).pathname.slice(1)}`);
  console.log(`[propostas] ${arquivos.length} arquivo(s)\n`);

  // --- Forward, duas vezes cada ---
  for (const f of arquivos) {
    const { forward } = partes(fs.readFileSync(path.join(PASTA, f), 'utf8'));
    try {
      await cli.query(forward);
      ok(`${f} — forward`);
    } catch (e) {
      erro(`${f} — forward`, e);
      continue;
    }
    try {
      await cli.query(forward);
      ok(`${f} — forward 2ª vez (idempotente)`);
    } catch (e) {
      erro(`${f} — forward 2ª vez (idempotente)`, e);
    }
  }

  const depois = await retrato(cli);
  if (depois !== antes) ok('o schema MUDOU com as propostas (como esperado)');
  else erro('o schema mudou', new Error('nada mudou: as propostas não tiveram efeito'));

  // Com --so-forward o script PARA aqui, deixando as propostas aplicadas. É
  // assim que o banco de testes de comportamento é preparado.
  if (process.argv.includes('--so-forward')) {
    await cli.end();
    console.log(`\n[propostas] forward aplicado (sem rollback) — ${falhas === 0 ? 'TUDO OK' : falhas + ' FALHA(S)'}`);
    process.exit(falhas === 0 ? 0 : 1);
  }

  // --- Rollback, na ordem inversa ---
  console.log('');
  for (const f of [...arquivos].reverse()) {
    const { rollback } = partes(fs.readFileSync(path.join(PASTA, f), 'utf8'));
    if (!rollback) {
      erro(`${f} — rollback`, new Error('arquivo sem bloco @@ROLLBACK@@'));
      continue;
    }
    try {
      await cli.query(rollback);
      ok(`${f} — rollback`);
    } catch (e) {
      erro(`${f} — rollback`, e);
    }
  }

  const voltou = await retrato(cli);
  if (voltou === antes) ok('schema voltou EXATAMENTE ao estado inicial');
  else erro('schema voltou ao estado inicial', new Error('sobrou ou faltou objeto após o rollback'));

  await cli.end();
  console.log(`\n[propostas] ${falhas === 0 ? 'TUDO OK' : falhas + ' FALHA(S)'}`);
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
