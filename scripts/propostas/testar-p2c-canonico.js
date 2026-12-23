/* ============================================================================
   P2.C — fatia "Formulário Terceiro + canônico": a gravação do formulário
   nativo carimba `schema_version` (de canonico.VERSAO) na linha da solicitação,
   e o canonico.deLinha lê esse número de volta.

   Prova as DUAS metades da tolerância da proposta 010:
     1. SEM a coluna (010 não aplicada) -> o cadastro grava igual ao de antes,
        sem erro. É o que permite o código ir para produção antes do SQL.
     2. COM a coluna (010 aplicada) -> a linha nasce com schema_version =
        canonico.VERSAO, e deLinha devolve esse mesmo número.

   Dados 100% fictícios. NUNCA RODA EM PRODUÇÃO: recusa DATABASE_URL não-local.

   Uso:
     DATABASE_URL=postgres://.../banco_descartavel \
       node scripts/propostas/testar-p2c-canonico.js
   ========================================================================== */

const url = process.env.DATABASE_URL || '';
let host = '';
try {
  host = new URL(url).hostname;
} catch (e) {
  /* tratado abaixo */
}
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
  console.error(`RECUSADO: "${host || '(vazia)'}" não é um banco local descartável.`);
  process.exit(1);
}

const fs = require('fs');
const path = require('path');
const db = require('../../src/db');
const canonico = require('../../src/canonico');
const cadastros = require('../../src/cadastros');

let passou = 0;
let falhou = 0;
const ok = (t) => { passou += 1; console.log(`  PASS  ${t}`); };
const nok = (t, d) => { falhou += 1; console.log(`  FAIL  ${t}${d ? '\n        ' + d : ''}`); };
const conferir = (t, c, d) => (c ? ok(t) : nok(t, d));

// CPF fictício com dígito verificador válido (não é de ninguém real).
function respostaValidada(sufixo = '') {
  return {
    operacoes: ['SHOPEE'],
    condutor_nome: 'MOTORISTA EXEMPLO',
    condutor_cpf: '52998224725',
    condutor_email: null,
    condutor_telefone: null,
    cnh_numero: null,
    cnh_categoria: null,
    cnh_validade: null,
    proprietario_nome: null,
    proprietario_documento: null,
    proprietario_telefone: null,
    proprietario_pis: null,
    placa_cavalo: ('ABC1D2' + (sufixo || '3')).slice(0, 7),
    placa_carreta: null,
    tag: null,
    rastreador: null,
    rastreador_id: null,
    obs: null,
    prioridade: null,
  };
}

const SOLIC = { nome: 'Solicitante Exemplo', email: 'exemplo@exemplo.test' };

function forwardDe(arquivo) {
  const txt = fs.readFileSync(path.join(__dirname, '..', '..', 'sql', 'propostas', arquivo), 'utf8');
  return txt.split('-- @@ROLLBACK@@')[0];
}

async function main() {
  await db.ensureReady();
  cadastros.__resetSchemaVersionCache();

  // ---- 1. SEM a coluna: a proposta 010 ainda não foi aplicada --------------
  // Só dá para exercitar este caminho num schema limpo. Se a 010 já estiver
  // aplicada (ex.: a suíte rodou testar-propostas --so-forward antes), o caminho
  // tolerante não tem como ser testado aqui — e isso não é falha.
  const jaAplicada = await db
    .prepare(
      "SELECT 1 AS t FROM information_schema.columns " +
        "WHERE table_name='solicitacoes' AND column_name='schema_version'"
    )
    .get();

  let r1 = null;
  if (jaAplicada) {
    console.log('  SKIP  caminho sem a coluna (010 já aplicada neste banco)');
  } else {
    r1 = await cadastros.criar(respostaValidada('3'), SOLIC, {});
    conferir('cadastro grava SEM a coluna (tolerante), devolvendo id', !!(r1 && r1.id), JSON.stringify(r1));
  }

  // ---- 2. COM a coluna: aplica 010 e grava de novo -------------------------
  await db.pool.query(forwardDe('010_schema_version.sql'));
  cadastros.__resetSchemaVersionCache();

  const comColuna = await db
    .prepare(
      "SELECT 1 AS t FROM information_schema.columns " +
        "WHERE table_name='solicitacoes' AND column_name='schema_version'"
    )
    .get();
  conferir('010 aplicada (coluna schema_version existe)', !!comColuna);

  const r2 = await cadastros.criar(respostaValidada('4'), SOLIC, {});
  const linha = await db
    .prepare('SELECT id, schema_version, detalhes, origem, criado_em FROM solicitacoes WHERE id = ?')
    .get(r2.id);

  conferir(
    `linha nova carimbada com schema_version = canonico.VERSAO (${canonico.VERSAO})`,
    linha && Number(linha.schema_version) === canonico.VERSAO,
    `gravado: ${linha && linha.schema_version}`
  );

  const canon = canonico.deLinha(linha, {}, { modulo: 'terceiro', vinculo: 'terceiro' });
  conferir(
    'canonico.deLinha lê o schema_version gravado de volta',
    canon.schema_version === canonico.VERSAO,
    `deLinha: ${canon.schema_version}`
  );

  // A linha anterior (gravada antes do 010) recebeu o DEFAULT do banco (1), não
  // o carimbo do módulo — é por isso que o carimbo explícito importa quando a
  // versão subir. Aqui VERSAO é 1, então os dois coincidem; o teste trava o
  // CAMINHO (a linha antiga existe e é legível), não o número.
  if (r1) {
    const antiga = await db
      .prepare('SELECT id, schema_version FROM solicitacoes WHERE id = ?')
      .get(r1.id);
    conferir(
      'linha gravada antes do 010 ganhou o DEFAULT do banco e segue legível',
      antiga && antiga.schema_version != null,
      `antiga: ${antiga && antiga.schema_version}`
    );
  }

  console.log(`\n  ${passou} PASS / ${falhou} FAIL`);
}

main()
  .then(() => db.fechar())
  .catch((e) => {
    console.error(e);
    return db.fechar();
  })
  .finally(() => {
    process.exitCode = falhou ? 1 : 0;
  });
