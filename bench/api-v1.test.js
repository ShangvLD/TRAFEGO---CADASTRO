/* ============================================================================
   Prova da API /api/v1 — motoristas, veículos e parceiros

     node bench/api-v1.test.js      (ou npm run testar-api-v1)

   SEM BANCO E SEM REDE. O `db` é de mentira: devolve linhas combinadas aqui e
   GUARDA o SQL recebido, que é como se confere a lista de permissão (nenhuma
   coluna fora da lista é sequer pedida ao banco) e a paginação.

   O segredo do hash é o SEGREDO_DE_TESTE publicado na spec, sobre CPF e CNPJ
   FICTÍCIOS. Nada aqui toca produção, nem precisa do segredo real.

   A ordenação de verdade — `COLLATE "C"` na placa e `codigo::bigint` no
   parceiro — é a única coisa que um db de mentira não prova. Ela tem prova
   própria, contra Postgres descartável:
     scripts/propostas/testar-api-v1-sql.js
   ========================================================================== */

'use strict';

const express = require('express');
const api = require('../src/api-v1');
const { cpfHash, SEGREDO_DE_TESTE } = require('../src/cpf-hash');

let passou = 0;
let falhou = 0;
function conferir(nome, condicao, detalhe) {
  if (condicao) { passou += 1; console.log('  PASS  ' + nome); }
  else { falhou += 1; console.log('  FAIL  ' + nome + (detalhe ? '\n        ' + detalhe : '')); }
}

/* --- dados FICTÍCIOS ------------------------------------------------------
   CPF com DV válido (os de exemplo do projeto), placas inventadas, CNPJ
   inventado. Nenhum pertence a pessoa ou empresa real. */
const MOTORISTAS = [
  { cpf: '52998224725', wr_id: 10, classificacao: '13 - MOTORISTA TERCEIRO', situacao: 'ATIVO',
    categoria: 'AE', vencto_cnh: '2027-06-01', dias_ferias: null, data_ref_ferias: null,
    dias_folga: null, data_ref_folga: null,
    nome: 'NAO DEVE SAIR', telefone: '47999999999' },
];

const VEICULOS = [
  { placa: 'AAA0A01', codigo_veiculo: '101', tipo_veiculo: 'CAVALO MECANICO', classe_veiculo: null,
    marca: 'MARCA EXEMPLO', modelo: 'MODELO EXEMPLO', ano_fabricacao: 2019, ano_modelo: 2020,
    classificacao: 'CAVALO MECANICO - TERCEIRO', proprietario: 'TRANSPORTES EXEMPLO LTDA',
    situacao: 'Ativa', frota: '1 - CAVALO MECÂNICO', renavam: '00000000001', chassi: 'CHASSIEXEMPLO1',
    rntrc: '11111111', licenca_antt: '22222222', tipo_rastreador: 'NAO POSSUI', rastreador: null,
    tag_pedagio: 'NAO', valor_fipe: '0,00', alienado: 'NAO', cronotacografo: null,
    status_viagens: 'COM VIAGEM ULTIMOS 365 DIAS', tec_redundante: 'NAO DEVE SAIR' },
  { placa: 'BBB0B02', codigo_veiculo: '102', tipo_veiculo: 'SEMI-REBOQUE', classe_veiculo: null,
    marca: null, modelo: null, ano_fabricacao: 2015, ano_modelo: 2015,
    classificacao: 'SEMI-REBOQUE - PROPRIO', proprietario: 'PROPRIO',
    situacao: 'Ativa', frota: '6 - SEMI-REBOQUE | BAU', renavam: null, chassi: 'CHASSIEXEMPLO2',
    rntrc: null, licenca_antt: null, tipo_rastreador: 'NAO POSSUI', rastreador: null,
    tag_pedagio: 'NAO', valor_fipe: '0,00', alienado: 'NAO', cronotacografo: null,
    status_viagens: 'SEM VIAGEM ULTIMOS 365 DIAS', tec_redundante: 'NAO DEVE SAIR' },
];

const PARCEIROS = [
  { codigo: '7', razao_social: 'TRANSPORTES EXEMPLO LTDA', fantasia: 'EXEMPLO',
    classificacao: 'CARRETEIRO', documento: '11.222.333/0001-81', municipio: 'JOINVILLE',
    estado: 'SC', cep: '89200000', latitude: '-26,30', longitude: '-48,84', situacao: 'Ativo',
    telefone: '4733333333', endereco: 'NAO DEVE SAIR', bairro: 'NAO DEVE SAIR' },
  { codigo: '42', razao_social: 'CARRETEIRO AUTONOMO EXEMPLO', fantasia: null,
    classificacao: 'CARRETEIRO', documento: '529.982.247-25', municipio: 'ITAJAI',
    estado: 'SC', cep: '88300000', latitude: null, longitude: null, situacao: 'Ativo',
    telefone: null, endereco: null, bairro: null },
];

/* --- db de mentira: guarda o SQL e devolve o que a tabela pedir ----------- */
function dbFalso(linhasPorTabela) {
  const sqls = [];
  return {
    sqls,
    prepare(sql) {
      sqls.push(sql.replace(/\s+/g, ' ').trim());
      return {
        async all(...args) {
          const alvo = Object.keys(linhasPorTabela).find((t) => sql.includes(t));
          const linhas = (linhasPorTabela[alvo] || []).slice();
          const limit = args[args.length - 1];
          return linhas.slice(0, limit);
        },
        async get() {
          if (/max\(atualizado_em\)/.test(sql)) return { m: '2026-12-29 11:31:20' };
          return null;
        },
        async run() { /* trilha de acesso */ },
      };
    },
  };
}

const CLIENTE = { id: 1, nome: 'Painel JOMED (teste)', escopos: ['motoristas', 'veiculos', 'parceiros'], ativo: true };
const CHAVE = 'chave-de-bancada-que-nao-vale-em-lugar-nenhum';

function subir(db, cliente = CLIENTE) {
  const app = express();
  const acessos = [];
  app.use('/api/v1', api.criarRotas({
    db,
    env: {},
    segredo: SEGREDO_DE_TESTE,
    agora: () => new Date('2026-12-29T14:00:00Z'),
    buscarCliente: async (h) => (h === api.hashChave(CHAVE) ? cliente : null),
    registrarAcesso: async (ac) => { acessos.push(ac); },
  }));
  return new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r({ s, acessos, base: `http://127.0.0.1:${s.address().port}/api/v1` }));
  });
}

const comChave = (url, chave = CHAVE) => fetch(url, { headers: { Authorization: `Bearer ${chave}` } });

/* ========================================================================= */
async function main() {
  console.log('\nAPI /api/v1 — prova sem banco e sem rede');

  /* ===== A. normalização e derivações puras ===== */
  console.log('\nA — as regras que os dois lados precisam calcular igual');

  conferir('A1 placa normaliza para MAIÚSCULA, só A-Z0-9, sem hífen',
    api.normalizarPlacaApi('ufc-0a19') === 'UFC0A19' &&
    api.normalizarPlacaApi(' ufc 0a19 ') === 'UFC0A19' &&
    api.normalizarPlacaApi('UFC0A19') === 'UFC0A19',
    [api.normalizarPlacaApi('ufc-0a19'), api.normalizarPlacaApi(' ufc 0a19 ')].join(' | '));
  conferir('A2 placa vazia vira null, não string vazia',
    api.normalizarPlacaApi('') === null && api.normalizarPlacaApi(null) === null);

  const v = api.mapearVeiculo;
  conferir('A3 vínculo do veículo: PROPRIO e FROTA são frota (não "outro")',
    v({ classificacao: 'SEMI-REBOQUE - PROPRIO' }).vinculo === 'frota' &&
    v({ classificacao: 'TRUCK - FROTA' }).vinculo === 'frota');
  conferir('A4 vínculo do veículo: COMODATO é categoria à parte',
    v({ classificacao: 'CAVALO MECANICO - COMODATO' }).vinculo === 'comodato');
  conferir('A5 vínculo do veículo: terceiro e agregado',
    v({ classificacao: 'CAVALO MECANICO - TERCEIRO' }).vinculo === 'terceiro' &&
    v({ classificacao: 'CAVALO MECANICO - AGREGADO' }).vinculo === 'agregado');
  conferir('A6 classificação vazia vira null — "não classificado" não é um vínculo',
    v({ classificacao: '' }).vinculo === null && v({ classificacao: null }).vinculo === null);
  conferir('A7 a classificação CRUA viaja junto, para o outro lado poder conferir',
    v({ classificacao: 'CAVALO MECANICO - COMODATO' }).classificacao === 'CAVALO MECANICO - COMODATO');

  /* ===== B. o documento do parceiro ===== */
  console.log('\nB — documento do parceiro: CNPJ em claro, CPF em hash');

  const doc = (x) => api.documentoDoParceiro(x, SEGREDO_DE_TESTE);
  const cnpj = doc('11.222.333/0001-81');
  conferir('B1 CNPJ sai em claro, só dígitos, e sem hash',
    cnpj.documento_tipo === 'cnpj' && cnpj.documento === '11222333000181' && cnpj.documento_hash === null,
    JSON.stringify(cnpj));
  const pf = doc('529.982.247-25');
  conferir('B2 CPF NUNCA sai em claro: só o hash, no campo próprio',
    pf.documento_tipo === 'cpf' && pf.documento === null &&
    pf.documento_hash === cpfHash('52998224725', SEGREDO_DE_TESTE),
    JSON.stringify({ tipo: pf.documento_tipo, claro: pf.documento }));
  conferir('B3 o hash do parceiro é o MESMO HMAC do cpf_hash (os dois lados casam)',
    pf.documento_hash === cpfHash('52998224725', SEGREDO_DE_TESTE) && /^[0-9a-f]{64}$/.test(pf.documento_hash));
  const vazio = doc('');
  conferir('B4 sem documento: tipo null e nenhum valor (43% dos parceiros)',
    vazio.documento_tipo === null && vazio.documento === null && vazio.documento_hash === null,
    JSON.stringify(vazio));
  const sujo = doc('123');
  conferir('B5 documento que não é CPF nem CNPJ não vira nada — não se chuta o tipo',
    sujo.documento_tipo === null && sujo.documento === null && sujo.documento_hash === null,
    JSON.stringify(sujo));

  /* ===== C. lista de permissão ===== */
  console.log('\nC — lista de permissão: o que NÃO pode sair');

  const db = dbFalso({ motoristas_wr: MOTORISTAS, veiculos_wr: VEICULOS, parceiros_wr: PARCEIROS });
  const app = await subir(db);

  const rv = await (await comChave(app.base + '/veiculos')).json();
  const rp = await (await comChave(app.base + '/parceiros')).json();
  const rm = await (await comChave(app.base + '/motoristas')).json();

  const CAMPOS_VEICULO = [
    'placa', 'codigo_veiculo', 'tipo_veiculo', 'classe_veiculo', 'marca', 'modelo',
    'ano_fabricacao', 'ano_modelo', 'classificacao', 'vinculo', 'proprietario', 'situacao',
    'frota', 'renavam', 'chassi', 'rntrc', 'licenca_antt', 'tipo_rastreador', 'rastreador',
    'tag_pedagio', 'valor_fipe', 'alienado', 'cronotacografo', 'status_viagens',
  ];
  const CAMPOS_PARCEIRO = [
    'codigo', 'razao_social', 'fantasia', 'classificacao', 'documento_tipo', 'documento',
    'documento_hash', 'municipio', 'estado', 'cep', 'latitude', 'longitude', 'situacao',
  ];
  const mesmoConjunto = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

  conferir('C1 o veículo sai com exatamente os campos combinados, nem mais nem menos',
    mesmoConjunto(Object.keys(rv.dados[0]), CAMPOS_VEICULO),
    'a mais: ' + Object.keys(rv.dados[0]).filter((k) => !CAMPOS_VEICULO.includes(k)).join(',') +
    ' | a menos: ' + CAMPOS_VEICULO.filter((k) => !Object.keys(rv.dados[0]).includes(k)).join(','));
  conferir('C2 o parceiro sai com exatamente os campos combinados',
    mesmoConjunto(Object.keys(rp.dados[0]), CAMPOS_PARCEIRO),
    'a mais: ' + Object.keys(rp.dados[0]).filter((k) => !CAMPOS_PARCEIRO.includes(k)).join(',') +
    ' | a menos: ' + CAMPOS_PARCEIRO.filter((k) => !Object.keys(rp.dados[0]).includes(k)).join(','));

  const corpoTodo = JSON.stringify({ rv, rp, rm });
  conferir('C3 telefone, endereço e bairro do parceiro não aparecem em lugar nenhum',
    !corpoTodo.includes('4733333333') && !corpoTodo.includes('NAO DEVE SAIR'),
    'vazou algo que foi semeado como proibido');
  conferir('C4 nenhum CPF em claro na resposta inteira',
    !corpoTodo.includes('52998224725') && !corpoTodo.includes('529.982.247-25'));
  conferir('C5 o motorista continua saindo só com cpf_hash',
    rm.dados[0].cpf_hash === cpfHash('52998224725', SEGREDO_DE_TESTE) && rm.dados[0].cpf === undefined);

  const sqlVeiculos = db.sqls.find((q) => q.includes('veiculos_wr') && q.includes('SELECT placa'));
  conferir('C6 as colunas cortadas nem são PEDIDAS ao banco (seguradora, ruído, banco_alienado…)',
    !/seguradora|corretora|cobertura|vencimento_seguro|ruido|opacidade_gas|cidade_registro|estado_registro|tec_redundante/.test(sqlVeiculos),
    sqlVeiculos);
  conferir('C8 status_viagens sai (separa a frota viva do cadastro morto)',
    rv.dados[0].status_viagens === 'COM VIAGEM ULTIMOS 365 DIAS' &&
    rv.dados[1].status_viagens === 'SEM VIAGEM ULTIMOS 365 DIAS',
    JSON.stringify(rv.dados.map((d) => d.status_viagens)));
  const sqlParceiros = db.sqls.find((q) => q.includes('parceiros_wr') && q.includes('SELECT codigo'));
  conferir('C7 idem no parceiro (telefone, endereço, grupo, seguro)',
    !/telefone|endereco|numero|complemento|bairro|cod_grupo|descricao_grupo|cod_seg|descricao_seguro/.test(sqlParceiros),
    sqlParceiros);

  /* ===== D. envelope e frescor ===== */
  console.log('\nD — mesmo envelope das três rotas');

  for (const [nome, r] of [['veiculos', rv], ['parceiros', rp], ['motoristas', rm]]) {
    conferir(`D${nome === 'veiculos' ? 1 : nome === 'parceiros' ? 2 : 3} ${nome}: dados, proximo_cursor, gerado_em e frescor completo`,
      Array.isArray(r.dados) && 'proximo_cursor' in r && typeof r.gerado_em === 'string' &&
      r.frescor && 'atualizado_em' in r.frescor && 'frescor_ok' in r.frescor &&
      typeof r.frescor.frescor_limite_horas === 'number',
      JSON.stringify(r.frescor));
  }
  conferir('D4 carimbo recente: frescor_ok verdadeiro e a data do carimbo no corpo',
    rv.frescor.frescor_ok === true && rv.frescor.atualizado_em === '2026-12-29 11:31:20',
    JSON.stringify(rv.frescor));

  // Espelho sem carimbo nenhum: não se afirma frescor por falta de prova.
  const semCarimbo = await subir({
    prepare() {
      return {
        async all() { return []; },
        async get() { return { m: null }; },
        async run() {},
      };
    },
  });
  const rSem = await (await comChave(semCarimbo.base + '/veiculos')).json();
  conferir('D5 sem carimbo, frescor_ok é FALSE e atualizado_em é null — nunca "fresco por omissão"',
    rSem.frescor.atualizado_em === null && rSem.frescor.frescor_ok === false,
    JSON.stringify(rSem.frescor));
  semCarimbo.s.close();

  /* ===== E. paginação ===== */
  console.log('\nE — paginação por cursor');

  conferir('E1 cursor de placa é normalizado como o recurso',
    api.lerCursorPlaca('aaa-0a01').cursor === 'AAA0A01');
  conferir('E2 cursor de placa vazio = começo da varredura',
    api.lerCursorPlaca(undefined).cursor === null && api.lerCursorPlaca('').cursor === null);
  conferir('E3 cursor de código do parceiro só aceita inteiro',
    api.lerCursorCodigo('42').cursor === '42' && !!api.lerCursorCodigo('abc').erro);

  const umSo = await comChave(app.base + '/veiculos?limit=1');
  const j1 = await umSo.json();
  conferir('E4 limit=1 devolve 1 linha e o cursor da última',
    j1.dados.length === 1 && j1.proximo_cursor === 'AAA0A01', JSON.stringify({ n: j1.dados.length, c: j1.proximo_cursor }));
  const fim = await (await comChave(app.base + '/veiculos?limit=50')).json();
  conferir('E5 cabendo tudo na página, proximo_cursor é null (fim da varredura)',
    fim.proximo_cursor === null, JSON.stringify(fim.proximo_cursor));
  conferir('E6 limit inválido é 400 com erro nomeado',
    (await (await comChave(app.base + '/veiculos?limit=abc')).json()).erro === 'limit_invalido');
  conferir('E7 cursor inválido é 400 com erro nomeado',
    (await (await comChave(app.base + '/parceiros?cursor=abc')).json()).erro === 'cursor_invalido');

  /* ===== F. chave e escopo ===== */
  console.log('\nF — chave, escopo e trilha');

  conferir('F1 sem Authorization: 401 sem_chave',
    (await (await fetch(app.base + '/veiculos')).json()).erro === 'sem_chave');
  conferir('F2 chave errada: 401 chave_invalida',
    (await (await comChave(app.base + '/veiculos', 'errada')).json()).erro === 'chave_invalida');
  conferir('F3 a resposta nunca é guardada em cache',
    (await comChave(app.base + '/veiculos')).headers.get('cache-control') === 'no-store');
  app.s.close();

  const soMotoristas = await subir(dbFalso({ veiculos_wr: VEICULOS, parceiros_wr: PARCEIROS }),
    { id: 2, nome: 'Chave estreita', escopos: ['motoristas'], ativo: true });
  conferir('F4 chave sem o escopo da rota: 403 sem_escopo',
    (await (await comChave(soMotoristas.base + '/veiculos')).json()).erro === 'sem_escopo');
  conferir('F5 e o mesmo vale para parceiros',
    (await (await comChave(soMotoristas.base + '/parceiros')).json()).erro === 'sem_escopo');
  soMotoristas.s.close();

  const comTrilha = await subir(dbFalso({ veiculos_wr: VEICULOS }));
  await comChave(comTrilha.base + '/veiculos?limit=1');
  const t = comTrilha.acessos[0];
  conferir('F6 a trilha registra rota, cliente e quantas linhas — e nenhum dado do veículo',
    t && t.rota === '/api/v1/veiculos' && t.cliente_id === 1 && t.linhas === 1 &&
    !JSON.stringify(t).includes('AAA0A01'),
    JSON.stringify(t));
  comTrilha.s.close();

  /* ===== fim ===== */
  console.log(`\n${passou} PASS / ${falhou} FAIL`);
  process.exit(falhou ? 1 : 0);
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
