/* ============================================================================
   P1 — testes de comportamento em banco DESCARTÁVEL.

   Exercita o que o pacote P1 mudou no código, com dados 100% FICTÍCIOS:
     P1.0  nenhuma view do `public` fica exposta a anon/authenticated
     P1.1  deduplicação do webhook (com e sem origem_id)
     P1.2  log de erro sem o corpo cru; URL assinada de listagem em 600 s
     P1.3  intenção de upload gravada antes do envio e apagada ao registrar
     P1.4  atendimento encerra sozinho no desfecho, nos três caminhos
     P1.5  invariante parcial: status 'pendente' COM finalizado_em (legítimo)
     P1.6  formalização no Datapar: marcar, recusar reprovada, desfazer

   NUNCA RODA EM PRODUÇÃO: recusa qualquer DATABASE_URL não-local.

   Uso (com o schema já criado pelo db.js e as propostas aplicadas):
     DATABASE_URL=postgres://local:local@127.0.0.1:54329/p1_comp \
       node scripts/propostas/testar-p1-comportamento.js
   ========================================================================== */

const fs = require('fs');
const path = require('path');

const url = process.env.DATABASE_URL || '';
let host = '';
try {
  host = new URL(url).hostname;
} catch (e) {
  /* cai no teste abaixo */
}
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
  console.error(`RECUSADO: "${host || '(vazia)'}" não é um banco local descartável.`);
  process.exit(1);
}

const db = require('../../src/db');
const solicitacoes = require('../../src/solicitacoes');
const atendimentos = require('../../src/atendimentos');
const documentos = require('../../src/documentos');
const armazenamento = require('../../src/storage');

let passou = 0;
let falhou = 0;
function ok(t) {
  passou += 1;
  console.log(`  PASS  ${t}`);
}
function nok(t, detalhe) {
  falhou += 1;
  console.log(`  FAIL  ${t}${detalhe ? '\n        ' + detalhe : ''}`);
}
function conferir(t, condicao, detalhe) {
  if (condicao) ok(t);
  else nok(t, detalhe);
}

/** Usuário fictício, só para assinar atendimento. */
const USUARIO = { id: 9001, nome: 'Fulano de Teste (exemplo)', email: 'fulano.teste@exemplo.test' };

/** Resposta fictícia do Forms. Sem dado de pessoa real. */
function respostaFicticia(sufixo = '') {
  return {
    solicitante_nome: 'Solicitante Exemplo',
    solicitante_email: 'exemplo' + sufixo + '@exemplo.test',
    assunto: 'SHOPEE',
    detalhes: 'CONDUTOR: MOTORISTA EXEMPLO | CPF: 529.982.247-25 | PLACA CAVALO: ABC1D23' + sufixo,
    anexos: [],
  };
}

async function criarUsuario() {
  // Atendimento tem FK para usuarios em alguns schemas; cria se a tabela existir.
  try {
    await db
      .prepare(
        `INSERT INTO usuarios (id, nome, email, senha_hash, papel)
         VALUES (?, ?, ?, 'x', 'responsavel')
         ON CONFLICT (id) DO NOTHING`
      )
      .run(USUARIO.id, USUARIO.nome, 'fulano.teste@exemplo.test');
  } catch (e) {
    /* schema sem a coluna/tabela esperada: os testes de atendimento revelam */
  }
}

async function main() {
  await db.ensureReady();
  await criarUsuario();

  console.log('[P1] banco descartável:', new URL(url).pathname.slice(1), '\n');

  /* ---------------- P1.0 — nenhuma view exposta ---------------- */
  const expostas = await db
    .prepare(
      `SELECT table_name FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND grantee IN ('anon','authenticated')`
    )
    .all();
  conferir(
    'P1.0 nenhuma tabela/view do public com grant para anon/authenticated',
    expostas.length === 0,
    expostas.length ? expostas.map((l) => l.table_name).join(', ') : ''
  );

  const definers = await db
    .prepare(
      `SELECT c.relname FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'v'
          AND NOT COALESCE((SELECT option_value::boolean FROM pg_options_to_table(c.reloptions)
                             WHERE option_name = 'security_invoker'), false)`
    )
    .all();
  conferir(
    'P1.0 todas as views do public são security_invoker',
    definers.length === 0,
    definers.length ? definers.map((l) => l.relname).join(', ') : ''
  );

  /* ---------------- P1.1 — deduplicação ---------------- */
  const a1 = await solicitacoes.registrarDoForms(respostaFicticia('a'));
  const a2 = await solicitacoes.registrarDoForms(respostaFicticia('a'));
  conferir('P1.1 primeira resposta entra', a1.duplicada === false && a1.solicitacao.id > 0);
  conferir('P1.1 reenvio idêntico é barrado pela chave', a2.duplicada === true);
  conferir('P1.1 reenvio não cria linha nova', a1.solicitacao.id === a2.solicitacao.id);

  const b1 = await solicitacoes.registrarDoForms(respostaFicticia('b'));
  conferir('P1.1 resposta diferente entra normalmente', b1.duplicada === false && b1.solicitacao.id !== a1.solicitacao.id);

  const c1 = await solicitacoes.registrarDoForms({ ...respostaFicticia('c'), origem_id: 'forms-xyz-1' });
  const c2 = await solicitacoes.registrarDoForms({ ...respostaFicticia('c-outro'), origem_id: 'forms-xyz-1' });
  conferir('P1.1 origem_id duplicado é barrado mesmo com conteúdo diferente', c2.duplicada === true && c1.solicitacao.id === c2.solicitacao.id);

  const comChave = await db
    .prepare('SELECT count(*)::int AS n FROM solicitacoes WHERE chave_dedup IS NOT NULL')
    .get();
  conferir('P1.1 chave_dedup é gravada nas entradas do webhook', comChave.n >= 3);

  /* ---------------- P1.2 — log e URL assinada ---------------- */
  const fonteServer = fs.readFileSync(path.join(__dirname, '..', '..', 'server.js'), 'utf8');
  conferir('P1.2 server.js não loga mais o corpo cru (raw_amostra)', !/raw_amostra:/.test(fonteServer));
  const fonteDocs = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'documentos.js'), 'utf8');
  conferir('P1.2 URL assinada de listagem cai para 600 s', /segundos = 600/.test(fonteDocs));

  /* ---------------- P1.3 — intenção de upload ---------------- */
  const alvo = a1.solicitacao.id;
  // Caminho montado pelas MESMAS funcoes do portal: registrar() confere o
  // formato e a quem a pasta pertence; caminho inventado e recusado.
  const pastaAlvo = armazenamento.pastaDaSolicitacao('terceiro', alvo, { nome: 'Motorista Exemplo', cpf: '52998224725' });
  const caminho = armazenamento.caminhoDoArquivo(pastaAlvo, 'CNH', 'cnh.pdf', 0);
  const marcou = await documentos.marcarPendente({
    caminho,
    modulo: 'terceiro',
    solicitacaoId: alvo,
    tipo: 'CNH',
    contentType: 'application/pdf',
    tamanho: 1234,
    provedor: 'local',
    bucket: null,
    criadoPor: USUARIO.id,
  });
  const pend1 = await db.prepare('SELECT count(*)::int AS n FROM upload_pendente WHERE caminho = ?').get(caminho);
  conferir('P1.3 intenção de upload é gravada antes do envio', marcou === true && pend1.n === 1);

  // Mesma intenção duas vezes (o usuário tentou de novo): continua 1 linha.
  await documentos.marcarPendente({
    caminho, modulo: 'terceiro', solicitacaoId: alvo, tipo: 'CNH',
    contentType: 'application/pdf', tamanho: 1234, provedor: 'local', bucket: null, criadoPor: USUARIO.id,
  });
  const pend2 = await db.prepare('SELECT count(*)::int AS n FROM upload_pendente WHERE caminho = ?').get(caminho);
  conferir('P1.3 repetir a intenção não duplica a linha', pend2.n === 1);

  await documentos.registrar({
    modulo: 'terceiro',
    solicitacaoId: alvo,
    tipo: 'CNH',
    caminho,
    nomeOriginal: 'cnh.pdf',
    contentType: 'application/pdf',
    tamanho: 1234,
    provedor: 'local',
    criadoPor: null,
  });
  const pend3 = await db.prepare('SELECT count(*)::int AS n FROM upload_pendente WHERE caminho = ?').get(caminho);
  conferir('P1.3 registrar o documento apaga a intenção', pend3.n === 0);

  const orfao = armazenamento.caminhoDoArquivo(pastaAlvo, 'CRLV_CAVALO', 'crlv.pdf', 0);
  await documentos.marcarPendente({
    caminho: orfao, modulo: 'terceiro', solicitacaoId: alvo, tipo: 'CRLV_CAVALO',
    contentType: 'application/pdf', tamanho: 999, provedor: 'local', bucket: null, criadoPor: USUARIO.id,
  });
  const sobrou = await db
    .prepare(
      `SELECT count(*)::int AS n FROM upload_pendente p
        WHERE NOT EXISTS (SELECT 1 FROM documentos d WHERE d.caminho = p.caminho)`
    )
    .get();
  conferir('P1.3 upload que não fechou fica rastreável (1 pendente sem documento)', sobrou.n === 1);

  /* ---------------- P1.4 — atendimento encerra no desfecho ---------------- */
  const entrou = await atendimentos.entrar({
    modulo: 'terceiro',
    solicitacaoId: b1.solicitacao.id,
    usuario: USUARIO,
    papel: 'responsavel',
  });
  conferir('P1.4 atendimento aberto para o teste', entrou.ok === true);

  await solicitacoes.registrarDecisao(b1.solicitacao.id, {
    status: 'aprovado',
    observacao: null,
    revisadoPor: USUARIO.nome,
  });
  const fechado = await db
    .prepare('SELECT count(*)::int AS n FROM atendimentos WHERE modulo = ? AND solicitacao_id = ? AND saiu_em IS NULL')
    .get('terceiro', b1.solicitacao.id);
  conferir('P1.4 decidir (aprovado) encerra os atendimentos abertos', fechado.n === 0);

  // Idempotência: decidir de novo não quebra nem reabre.
  await solicitacoes.registrarDecisao(b1.solicitacao.id, { status: 'aprovado', revisadoPor: USUARIO.nome });
  const fechado2 = await db
    .prepare('SELECT count(*)::int AS n FROM atendimentos WHERE modulo = ? AND solicitacao_id = ? AND saiu_em IS NULL')
    .get('terceiro', b1.solicitacao.id);
  conferir('P1.4 encerrar de novo é inofensivo', fechado2.n === 0);

  // Voltar para pendente NÃO reabre o atendimento (quem for atender entra outra vez).
  await solicitacoes.registrarDecisao(b1.solicitacao.id, { status: 'pendente', revisadoPor: USUARIO.nome });
  const aposVoltar = await db
    .prepare('SELECT count(*)::int AS n FROM atendimentos WHERE modulo = ? AND solicitacao_id = ? AND saiu_em IS NULL')
    .get('terceiro', b1.solicitacao.id);
  conferir('P1.4 voltar a pendente não reabre atendimento', aposVoltar.n === 0);

  // Solicitação ainda sem desfecho continua com o atendimento aberto.
  await atendimentos.entrar({ modulo: 'terceiro', solicitacaoId: c1.solicitacao.id, usuario: USUARIO, papel: 'responsavel' });
  const abertoAinda = await db
    .prepare('SELECT count(*)::int AS n FROM atendimentos WHERE modulo = ? AND solicitacao_id = ? AND saiu_em IS NULL')
    .get('terceiro', c1.solicitacao.id);
  conferir('P1.4 cadastro sem desfecho mantém o atendimento aberto', abertoAinda.n === 1);

  /* ---------------- P1.5 — invariante do "parcial" ---------------- */
  // Dois clientes, um aprovado e um reprovado: status fica 'pendente' (CHECK)
  // mas finalizado_em é preenchido, porque o cadastro FECHOU. É legítimo.
  const parcial = await solicitacoes.registrarDoForms({
    ...respostaFicticia('p'),
    assunto: 'SHOPEE|AMAZON',   // o separador de clientes e a barra vertical
  });
  await db.prepare("UPDATE solicitacoes SET rdo_aprovado = 1 WHERE id = ?").run(parcial.solicitacao.id);
  // Decidir por cliente exige alguem no atendimento (regra do fluxo).
  await atendimentos.entrar({
    modulo: 'terceiro', solicitacaoId: parcial.solicitacao.id, usuario: USUARIO, papel: 'responsavel',
  });
  await solicitacoes.registrarDecisaoCliente(parcial.solicitacao.id, {
    cliente: 'SHOPEE', status: 'aprovado', revisadoPor: USUARIO.nome,
  });
  await solicitacoes.registrarDecisaoCliente(parcial.solicitacao.id, {
    cliente: 'AMAZON', status: 'reprovado', observacao: 'motivo de exemplo', revisadoPor: USUARIO.nome,
  });
  const linhaParcial = await db
    .prepare('SELECT status, finalizado_em FROM solicitacoes WHERE id = ?')
    .get(parcial.solicitacao.id);
  conferir(
    "P1.5 parcial fica status='pendente' COM finalizado_em (não é incoerência)",
    linhaParcial.status === 'pendente' && !!linhaParcial.finalizado_em,
    `status=${linhaParcial.status} finalizado_em=${linhaParcial.finalizado_em}`
  );

  /* ---------------- P1.6 — formalização no Datapar ---------------- */
  const paraFormalizar = c1.solicitacao.id;
  const semId = await solicitacoes.registrarFormalizacao(paraFormalizar, { dataparId: '  ', por: USUARIO.nome });
  conferir('P1.6 sem ID do Datapar a marcação é recusada', !!(semId && semId.erro));

  const marcada = await solicitacoes.registrarFormalizacao(paraFormalizar, { dataparId: 'DTP-0001', por: USUARIO.nome });
  conferir(
    'P1.6 marcar grava no_datapar + id + data + origem manual',
    marcada && marcada.datapar_situacao === 'no_datapar' && marcada.datapar_id === 'DTP-0001' &&
      !!marcada.formalizado_em && marcada.datapar_origem === 'manual'
  );

  const desfeita = await solicitacoes.desfazerFormalizacao(paraFormalizar, { por: USUARIO.nome });
  conferir(
    'P1.6 desfazer volta para nao_no_datapar e limpa o id',
    desfeita && desfeita.datapar_situacao === 'nao_no_datapar' && !desfeita.datapar_id && !desfeita.formalizado_em
  );

  // Reprovada nunca formaliza.
  const reprovada = await solicitacoes.registrarDoForms(respostaFicticia('r'));
  await db.prepare("UPDATE solicitacoes SET status = 'reprovado' WHERE id = ?").run(reprovada.solicitacao.id);
  const tentou = await solicitacoes.registrarFormalizacao(reprovada.solicitacao.id, { dataparId: 'DTP-0002', por: USUARIO.nome });
  conferir('P1.6 cadastro reprovado não pode ser formalizado', !!(tentou && tentou.erro));

  // Os três grupos cobrem tudo: nenhuma linha fica sem datapar_situacao.
  const semGrupo = await db
    .prepare('SELECT count(*)::int AS n FROM solicitacoes WHERE datapar_situacao IS NULL')
    .get();
  const total = await db.prepare('SELECT count(*)::int AS n FROM solicitacoes').get();
  conferir(
    'P1.6 os três grupos somam o total (ninguém fica sem situação)',
    semGrupo.n === 0,
    `${semGrupo.n} de ${total.n} sem datapar_situacao`
  );

  await db.fechar();
  console.log(`\n[P1] ${passou} PASS / ${falhou} FAIL`);
  process.exit(falhou === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  try {
    await db.fechar();
  } catch (x) {
    /* já fechado */
  }
  process.exit(1);
});
