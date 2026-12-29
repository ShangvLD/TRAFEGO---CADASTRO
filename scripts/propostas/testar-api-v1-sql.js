/* ============================================================================
   Prova do SQL da API /api/v1 em Postgres DESCARTÁVEL

     DATABASE_URL=postgres://local:local@127.0.0.1:54331/api_v1 \
       node scripts/propostas/testar-api-v1-sql.js

   POR QUE ESTE ARQUIVO EXISTE, separado de bench/api-v1.test.js
     Aquele prova o mapeamento, a lista de permissão e a chave, com um `db` de
     mentira — e por isso NÃO prova a única coisa que depende do Postgres de
     verdade: **a ordem da varredura**.

     São dois riscos reais, e nenhum deles aparece em teste de unidade:

       1. PLACA é texto. A ordenação padrão depende do locale do banco. Se o
          `>` do cursor e o `ORDER BY` discordarem, a varredura pula ou repete
          linha — e o consumidor, que apaga por ausência (tombstone), APAGA
          veículo que existe. Por isso `COLLATE "C"` nos dois.

       2. CÓDIGO de parceiro é texto, mas numérico (2 a 6 dígitos). Ordenado
          como texto, "10" vem antes de "2". Numa varredura por cursor isso
          não é cosmético: é parceiro que nunca chega do outro lado. Por isso
          `codigo::bigint`.

     A prova aqui é a mesma dos dois casos: varrer TUDO de página em página e
     exigir que o conjunto recebido seja exatamente o conjunto da tabela — sem
     falta e sem repetição.

   NUNCA RODA EM PRODUÇÃO: recusa DATABASE_URL que não seja local.
   As tabelas são criadas e semeadas aqui, com dados 100% FICTÍCIOS.
   ========================================================================== */

'use strict';

const url = process.env.DATABASE_URL || '';
let host = '';
try { host = new URL(url).hostname; } catch (_e) { /* tratado abaixo */ }
if (!url || !['127.0.0.1', 'localhost', '::1'].includes(host)) {
  console.error('Recusado: este teste cria e apaga tabelas. Aponte DATABASE_URL para um Postgres LOCAL descartável.');
  process.exit(2);
}

const express = require('express');
const db = require('../../src/db');
const api = require('../../src/api-v1');
const { SEGREDO_DE_TESTE } = require('../../src/cpf-hash');

let passou = 0;
let falhou = 0;
function conferir(nome, condicao, detalhe) {
  if (condicao) { passou += 1; console.log('  PASS  ' + nome); }
  else { falhou += 1; console.log('  FAIL  ' + nome + (detalhe ? '\n        ' + detalhe : '')); }
}

/* --- placas FICTÍCIAS escolhidas para brigar com a ordenação -------------
   Minúsculas não existem no espelho (conferido), mas dígito antes de letra e
   letra antes de dígito existem aos montes — e é aí que locale e byte
   discordam. */
const PLACAS = [
  'AAA0A01', 'AAA0A02', 'AAA1A01', 'AAB0A01', 'ABC1D23',
  'BBB0B02', 'ZZZ9Z99', 'A1A1A11', '1AAA111', 'MMM5M55',
];

/* --- códigos FICTÍCIOS de parceiro: a armadilha do texto numérico --------
   Como texto: '1' < '10' < '100' < '2' < '9'. Como número: 1 < 2 < 9 < 10 < 100. */
const CODIGOS = ['1', '2', '9', '10', '11', '42', '100', '101', '999', '1000'];

async function semear() {
  await db.prepare('DROP TABLE IF EXISTS public.veiculos_wr').run();
  await db.prepare('DROP TABLE IF EXISTS public.parceiros_wr').run();

  await db.prepare(`
    CREATE TABLE public.veiculos_wr (
      placa text PRIMARY KEY, codigo_veiculo text, tipo_veiculo text, classe_veiculo text,
      marca text, modelo text, ano_fabricacao integer, ano_modelo integer,
      classificacao text, proprietario text, situacao text, frota text,
      renavam text, chassi text, rntrc text, licenca_antt text,
      tipo_rastreador text, rastreador text, tag_pedagio text,
      valor_fipe text, alienado text, cronotacografo text, status_viagens text,
      atualizado_em text)`).run();

  await db.prepare(`
    CREATE TABLE public.parceiros_wr (
      codigo text PRIMARY KEY, razao_social text, fantasia text, classificacao text,
      documento text, municipio text, estado text, cep text,
      latitude text, longitude text, situacao text, atualizado_em text)`).run();

  for (let i = 0; i < PLACAS.length; i += 1) {
    await db.prepare(
      `INSERT INTO public.veiculos_wr (placa, codigo_veiculo, classificacao, situacao, atualizado_em)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(PLACAS[i], String(100 + i), 'CAVALO MECANICO - TERCEIRO', 'Ativa', '2026-12-29 11:31:20');
  }
  for (const c of CODIGOS) {
    await db.prepare(
      `INSERT INTO public.parceiros_wr (codigo, razao_social, documento, situacao, atualizado_em)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(c, 'PARCEIRO EXEMPLO ' + c, '11222333000181', 'Ativo', '2026-12-29 11:31:20');
  }
}

const CHAVE = 'chave-de-bancada-que-nao-vale-em-lugar-nenhum';

function subir() {
  const app = express();
  app.use('/api/v1', api.criarRotas({
    db,
    env: {},
    segredo: SEGREDO_DE_TESTE,
    agora: () => new Date('2026-12-29T14:00:00Z'),
    buscarCliente: async (h) => (h === api.hashChave(CHAVE)
      ? { id: 1, nome: 'bancada', escopos: ['*'], ativo: true } : null),
    registrarAcesso: async () => {},
  }));
  return new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r({ s, base: `http://127.0.0.1:${s.address().port}/api/v1` }));
  });
}

/** Varre a rota inteira de `limit` em `limit` e devolve os ids na ordem recebida. */
async function varrer(base, rota, campo, limit) {
  const ids = [];
  let cursor = null;
  let voltas = 0;
  do {
    const u = `${base}/${rota}?limit=${limit}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const r = await fetch(u, { headers: { Authorization: `Bearer ${CHAVE}` } });
    const j = await r.json();
    if (!Array.isArray(j.dados)) throw new Error('resposta sem dados: ' + JSON.stringify(j));
    j.dados.forEach((d) => ids.push(d[campo]));
    cursor = j.proximo_cursor;
    voltas += 1;
    if (voltas > 100) throw new Error('varredura não terminou: cursor não avança');
  } while (cursor);
  return ids;
}

async function main() {
  console.log('\nAPI /api/v1 — prova do SQL em Postgres descartável');
  await db.ensureReady();
  await semear();
  const app = await subir();

  /* ===== veículos: varredura por placa ===== */
  console.log('\nG — veículos: a varredura por placa não perde nem repete');

  for (const limit of [1, 3, 7, 500]) {
    const ids = await varrer(app.base, 'veiculos', 'placa', limit);
    const unicos = new Set(ids);
    conferir(`G limit=${limit}: as ${PLACAS.length} placas vêm, uma vez cada`,
      ids.length === PLACAS.length && unicos.size === PLACAS.length &&
      PLACAS.every((p) => unicos.has(p)),
      `recebidas ${ids.length}, únicas ${unicos.size}; faltando: ` +
      PLACAS.filter((p) => !unicos.has(p)).join(',') );
  }

  const ordem = await varrer(app.base, 'veiculos', 'placa', 3);
  const esperada = PLACAS.slice().sort(); // sort() do JS é por code unit = byte, como COLLATE "C"
  conferir('G ordem: a varredura sai em ordem de byte, igual ao COLLATE "C"',
    JSON.stringify(ordem) === JSON.stringify(esperada),
    'recebida ' + ordem.join(',') + '\n        esperada ' + esperada.join(','));

  /* ===== parceiros: varredura por código ===== */
  console.log('\nH — parceiros: código é texto, mas ordena como número');

  for (const limit of [1, 3, 4, 500]) {
    const ids = await varrer(app.base, 'parceiros', 'codigo', limit);
    const unicos = new Set(ids);
    conferir(`H limit=${limit}: os ${CODIGOS.length} códigos vêm, uma vez cada`,
      ids.length === CODIGOS.length && unicos.size === CODIGOS.length &&
      CODIGOS.every((c) => unicos.has(c)),
      `recebidos ${ids.length}, únicos ${unicos.size}; faltando: ` +
      CODIGOS.filter((c) => !unicos.has(c)).join(','));
  }

  const ordemP = await varrer(app.base, 'parceiros', 'codigo', 3);
  const esperadaP = CODIGOS.slice().sort((a, b) => Number(a) - Number(b));
  conferir('H ordem: 2 vem antes de 10 (ordem numérica), não depois (ordem de texto)',
    JSON.stringify(ordemP) === JSON.stringify(esperadaP),
    'recebida ' + ordemP.join(',') + '\n        esperada ' + esperadaP.join(','));
  conferir('H a ordem de TEXTO seria outra — a armadilha existe mesmo',
    JSON.stringify(CODIGOS.slice().sort()) !== JSON.stringify(esperadaP),
    'se estas fossem iguais, o teste não estaria provando nada');

  /* ===== o cursor devolvido é reusável tal como veio ===== */
  console.log('\nI — o cursor volta do jeito que o consumidor o devolve');

  const p1 = await (await fetch(`${app.base}/veiculos?limit=2`, { headers: { Authorization: `Bearer ${CHAVE}` } })).json();
  const p2 = await (await fetch(`${app.base}/veiculos?limit=2&cursor=${p1.proximo_cursor}`, { headers: { Authorization: `Bearer ${CHAVE}` } })).json();
  conferir('I a página seguinte começa DEPOIS do cursor, sem repetir a última linha',
    p2.dados.length === 2 && p2.dados.every((d) => d.placa > p1.proximo_cursor),
    JSON.stringify({ cursor: p1.proximo_cursor, seguintes: p2.dados.map((d) => d.placa) }));

  const comHifen = await (await fetch(`${app.base}/veiculos?limit=2&cursor=aaa-0a01`, { headers: { Authorization: `Bearer ${CHAVE}` } })).json();
  conferir('I cursor mandado com hífen e minúscula é normalizado e funciona igual',
    comHifen.dados.length === 2 && comHifen.dados[0].placa === 'AAA0A02',
    JSON.stringify(comHifen.dados.map((d) => d.placa)));

  app.s.close();
  console.log(`\n${passou} PASS / ${falhou} FAIL`);
  await db.fechar();
  process.exit(falhou ? 1 : 0);
}

main().catch(async (e) => {
  console.error('ERRO FATAL:', e);
  try { await db.fechar(); } catch (_e) { /* fechando mesmo assim */ }
  process.exit(1);
});
