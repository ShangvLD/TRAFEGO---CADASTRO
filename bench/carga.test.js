/* ============================================================================
   Prova da carga automática da pesquisa BrasilRisk

     node bench/carga.test.js

   SEM BANCO E SEM REDE. O serviço é criado com repositório e transporte de
   mentira (`criar({ repo, transporte, env, agora })`), então nada aqui toca
   Postgres, nada sai para a BrasilRisk e nada depende de variável de
   ambiente da máquina. Pode rodar em qualquer lugar, inclusive com o portal
   de produção no ar.

   OS CPFs SÃO FICTÍCIOS, com dígito verificador válido (são os CPFs de
   exemplo que o projeto inteiro usa). Nenhum pertence a pessoa alguma.

   O que se prova aqui, em 31 verificações:

     A. os dois desligamentos (sem BR_CARGA_MIN, sem BR_ATIVA)
     B. a ordem da fila e o tamanho da leva
     C. a rodada que para no teto e continua de onde parou
     D. cache não gasta vaga; falha de rede não derruba a rodada
     E. a rota: sem segredo, segredo errado, Bearer, x-carga-secret, e o
        corpo com CPF que é ignorado

   Definição e os números: docs/portal-cadastro/CARGA-PESQUISA-BRK.md
   ========================================================================== */

'use strict';

const { criar } = require('../src/pesquisa-brk');
const { criarRotas } = require('../src/rotas-carga-pesquisa');
const { segredoConfere } = require('../src/segredo');

let passou = 0;
let falhou = 0;
function conferir(nome, condicao, detalhe) {
  if (condicao) {
    passou += 1;
    console.log('  PASS  ' + nome);
  } else {
    falhou += 1;
    console.log('  FAIL  ' + nome + (detalhe ? '\n        ' + detalhe : ''));
  }
}

/* --- CPFs fictícios, DV válido ------------------------------------------- */
const CPF = {
  novo: '52998224725',      // solicitação do Forms, sem pesquisa nenhuma
  vencida: '11144477735',   // pesquisa vencida
  andamento: '39053344705', // a BRK ainda está pesquisando
  semNada: '12345678909',   // nunca consultado, sem Forms
  valido: '04252011870',    // apto e longe de vencer: não entra na fila
};

const AGORA = new Date('2026-12-24T12:00:00Z');
const dia = (d) => d.toISOString().slice(0, 10);
const utc = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const maisDias = (n) => new Date(AGORA.getTime() + n * 86400000);

/* --- Repositório de mentira ---------------------------------------------- */
function repoFalso() {
  const guardado = new Map();
  const chamadas = [];

  // Quem já tem resposta guardada. Quem não está aqui nunca foi consultado.
  guardado.set(CPF.vencida, {
    cpf: CPF.vencida, apto: true, codigo_retorno: '5',
    data_pesquisa: '2025-06-01', data_validade: dia(maisDias(-10)),
    consultado_em: utc(new Date(AGORA.getTime() - 40 * 86400000)),
  });
  guardado.set(CPF.andamento, {
    cpf: CPF.andamento, apto: null, codigo_retorno: '2',
    data_pesquisa: null, data_validade: null,
    consultado_em: utc(new Date(AGORA.getTime() - 10 * 3600000)), // 10 h: passou das 6 h
  });
  guardado.set(CPF.valido, {
    cpf: CPF.valido, apto: true, codigo_retorno: '5',
    data_pesquisa: '2026-06-01', data_validade: dia(maisDias(300)),
    consultado_em: utc(new Date(AGORA.getTime() - 5 * 86400000)),
  });

  return {
    chamadas,
    guardado,
    async condutores() {
      return [
        { condutor_id: 1, cpf: CPF.vencida, nome: 'MOTORISTA EXEMPLO UM', ...guardado.get(CPF.vencida) },
        { condutor_id: 2, cpf: CPF.andamento, nome: 'MOTORISTA EXEMPLO DOIS', ...guardado.get(CPF.andamento) },
        { condutor_id: 3, cpf: CPF.valido, nome: 'MOTORISTA EXEMPLO TRES', ...guardado.get(CPF.valido) },
        { condutor_id: 4, cpf: CPF.semNada, nome: 'MOTORISTA EXEMPLO QUATRO', consultado_em: null },
      ];
    },
    // O CPF.novo entra pelo Forms, e só por lá: é o caso "solicitação nova".
    async respostasDoForms() {
      return [{
        tabela: 'solicitacoes', id: 1, criado_em: utc(AGORA),
        detalhes: 'CONDUTOR: MOTORISTA EXEMPLO CINCO | CPF: ' + CPF.novo + ' | PROPRIETARIO: TRANSPORTES EXEMPLO LTDA',
      }];
    },
    async obter(cpf) {
      return guardado.get(cpf) || null;
    },
    // O repositório real lê o cache inteiro para montar a lista (é como o
    // motorista que não está em `condutores` recebe a resposta guardada).
    // Sem isso a bancada mentiria: quem acabou de ser gravado continuaria
    // aparecendo como "sem pesquisa" na rodada seguinte.
    async pesquisasBrk() {
      return [...guardado.values()];
    },
    async salvar(cpf, d, por, em) {
      guardado.set(cpf, {
        cpf, apto: d.apto, codigo_retorno: d.codigo_retorno,
        data_pesquisa: d.data_pesquisa || null, data_validade: d.data_validade || null,
        consultado_em: em, consultado_por: por,
      });
    },
    async abrirChamada(em, por) {
      chamadas.push({ em, por, resultado: null });
      return chamadas.length;
    },
    async fecharChamada(id, resultado) {
      if (chamadas[id - 1]) chamadas[id - 1].resultado = resultado;
    },
    async chamadasDesde() {
      return { n: 0, ultima: null }; // o freio de ritmo nunca morde nesta bancada
    },
  };
}

/* --- Transporte de mentira: devolve um XML conclusivo de "apto" ---------- */
function transporteApto(registro) {
  return async ({ corpo }) => {
    const cpf = /<cpf>(\d+)<\/cpf>/.exec(corpo)[1];
    if (registro) registro.push(cpf);
    return {
      texto:
        '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
        '<soap:Body><ConsultarMotoristaResponse><ConsultarMotoristaResult>' +
        '<CodigoRetorno>5</CodigoRetorno><Mensagem>APTO</Mensagem>' +
        '<DataPesquisa>2026-12-24</DataPesquisa><DataValidade>2027-12-24</DataValidade>' +
        '</ConsultarMotoristaResult></ConsultarMotoristaResponse></soap:Body></soap:Envelope>',
    };
  };
}

const ENV_LIGADA = {
  BR_CARGA_MIN: '20',
  BR_ATIVA: 'true',
  BR_LOGIN: 'usuario-de-mentira',
  BR_SENHA: 'senha-de-mentira',
  BR_CARGA_PASSO_MS: '0',   // a bancada não dorme: o ritmo real está no código
  BR_CARGA_TEMPO_MS: '45000',
};

/* ========================================================================= */
async function main() {
  console.log('\nCarga automática da pesquisa BRK — prova sem banco e sem rede');

  /* ===== A. os dois desligamentos ===== */
  console.log('\nA — desligada por padrão');

  const semCadencia = criar({
    repo: repoFalso(), transporte: transporteApto(), agora: () => AGORA,
    env: { BR_ATIVA: 'true', BR_LOGIN: 'x', BR_SENHA: 'y' }, // falta BR_CARGA_MIN
  });
  const rA1 = await semCadencia.carga();
  conferir('A1 sem BR_CARGA_MIN a carga não roda e diz o motivo',
    rA1.ok === false && rA1.motivo === 'sem_cadencia', JSON.stringify(rA1));
  conferir('A2 e não faz chamada nenhuma', rA1.chamadas === 0, JSON.stringify(rA1));

  const chamouBrk = [];
  const desligada = criar({
    repo: repoFalso(), transporte: transporteApto(chamouBrk), agora: () => AGORA,
    env: { BR_CARGA_MIN: '20' }, // falta BR_ATIVA/BR_LOGIN/BR_SENHA
  });
  const rA3 = await desligada.carga();
  conferir('A3 sem BR_ATIVA a carga não roda e diz o motivo',
    rA3.ok === false && rA3.motivo === 'desligada', JSON.stringify(rA3));
  conferir('A4 e NENHUMA chamada sai para a gerenciadora', chamouBrk.length === 0,
    JSON.stringify(chamouBrk));

  /* ===== B. a fila e o tamanho da leva ===== */
  console.log('\nB — a ordem da fila e o tamanho da leva');

  const ordem = [];
  const svB = criar({
    repo: repoFalso(), transporte: transporteApto(ordem), agora: () => AGORA, env: ENV_LIGADA,
  });
  const rB = await svB.carga();
  conferir('B1 a rodada acontece quando as duas variáveis estão postas', rB.ok === true,
    JSON.stringify(rB));
  conferir('B2 quem está válido e longe de vencer NÃO é consultado',
    !ordem.includes(CPF.valido), JSON.stringify(ordem));
  conferir('B3 primeiro da fila é a solicitação nova sem pesquisa nenhuma',
    ordem[0] === CPF.novo, JSON.stringify(ordem));
  conferir('B4 a vencida vem antes do "em andamento"',
    ordem.indexOf(CPF.vencida) >= 0 && ordem.indexOf(CPF.vencida) < ordem.indexOf(CPF.andamento),
    JSON.stringify(ordem));
  conferir('B5 quem nunca teve resposta fecha a fila, não a abre',
    ordem.indexOf(CPF.semNada) === ordem.length - 1, JSON.stringify(ordem));
  conferir('B6 a faixa de cada chamada é contada',
    rB.por_faixa.solicitacao_nova === 1 && rB.por_faixa.renovacao === 1 &&
    rB.por_faixa.em_andamento === 1 && rB.por_faixa.sem_consulta === 1,
    JSON.stringify(rB.por_faixa));
  conferir('B7 as quatro respostas foram gravadas, sem falha',
    rB.chamadas === 4 && rB.gravadas === 4 && rB.falhas === 0, JSON.stringify(rB));
  conferir('B8 ninguém é consultado duas vezes na mesma rodada',
    new Set(ordem).size === ordem.length, JSON.stringify(ordem));

  const repoB = repoFalso();
  const svB2 = criar({ repo: repoB, transporte: transporteApto(), agora: () => AGORA, env: ENV_LIGADA });
  await svB2.carga();
  conferir('B9 toda chamada é registrada e fechada como ok (nada fica aberto)',
    repoB.chamadas.length === 4 && repoB.chamadas.every((c) => c.resultado === 'ok'),
    JSON.stringify(repoB.chamadas.map((c) => c.resultado)));

  const lote2 = [];
  const svLote = criar({
    repo: repoFalso(), transporte: transporteApto(lote2), agora: () => AGORA,
    env: { ...ENV_LIGADA, BR_CARGA_LOTE: '2' },
  });
  const rLote = await svLote.carga();
  conferir('B10 a leva respeita BR_CARGA_LOTE', rLote.chamadas === 2 && lote2.length === 2,
    JSON.stringify(rLote));
  conferir('B11 e a fila inteira continua sendo relatada, não só o que coube',
    rLote.fila === 4, JSON.stringify(rLote));

  /* ===== C. o teto de tempo e a continuação ===== */
  console.log('\nC — a rodada para no teto e a próxima continua');

  const tempo = [];
  const svTempo = criar({
    repo: repoFalso(), transporte: transporteApto(tempo), agora: () => AGORA,
    env: { ...ENV_LIGADA, BR_CARGA_TEMPO_MS: '-1' }, // o teto já estourou antes de começar
  });
  const rTempo = await svTempo.carga();
  conferir('C1 estourado o teto de tempo, a rodada termina sem chamar ninguém',
    rTempo.ok === true && rTempo.chamadas === 0 && tempo.length === 0, JSON.stringify(rTempo));
  conferir('C2 e ainda assim relata a fila que ficou para a próxima',
    rTempo.fila === 4, JSON.stringify(rTempo));

  // Continuar de onde parou: o MESMO repositório, duas rodadas de 2.
  const voltaC = [];
  const svC = criar({
    repo: repoFalso(), transporte: transporteApto(voltaC), agora: () => AGORA,
    env: { ...ENV_LIGADA, BR_CARGA_LOTE: '2' },
  });
  const c1 = await svC.carga();
  const primeiros = voltaC.slice();
  const c2 = await svC.carga();
  const segundos = voltaC.slice(primeiros.length);
  conferir('C3 a segunda rodada continua de onde a primeira parou, sem repetir ninguém',
    c1.chamadas === 2 && c2.chamadas === 2 &&
      segundos.every((cpf) => !primeiros.includes(cpf)),
    JSON.stringify({ primeiros, segundos }));
  conferir('C4 e a fila encolhe de uma rodada para a outra',
    c2.fila < c1.fila, JSON.stringify({ fila1: c1.fila, fila2: c2.fila }));
  const c3 = await svC.carga();
  conferir('C5 esgotada a fila, a rodada seguinte não chama mais ninguém',
    c3.ok === true && c3.chamadas === 0, JSON.stringify(c3));

  /* ===== D. cache e falha de rede ===== */
  console.log('\nD — cache não gasta vaga; falha de rede não derruba a rodada');

  /* O "em andamento" entra na fila pela SITUAÇÃO, mas quem decide se vale
     reperguntar é `precisaConsultar`. Esticando a trava de 6 h para 24 h, ele
     continua na fila e mesmo assim volta do cache — é essa a prova de que
     estar na fila não é o mesmo que gastar uma chamada. */
  const vagaD = [];
  const svCache = criar({
    repo: repoFalso(), transporte: transporteApto(vagaD), agora: () => AGORA,
    env: { ...ENV_LIGADA, BR_REVERIFICAR_ANDAMENTO_H: '24' },
  });
  const rCache = await svCache.carga();
  conferir('D1 quem respondeu há pouco está na fila, volta do cache e NÃO gasta chamada',
    rCache.cache === 1 && !vagaD.includes(CPF.andamento) && rCache.chamadas === 3,
    JSON.stringify({ cache: rCache.cache, chamadas: rCache.chamadas, chamados: vagaD }));

  const caiuNoPrimeiro = [];
  const svRede = criar({
    repo: repoFalso(), agora: () => AGORA, env: ENV_LIGADA,
    transporte: async ({ corpo }) => {
      const cpf = /<cpf>(\d+)<\/cpf>/.exec(corpo)[1];
      caiuNoPrimeiro.push(cpf);
      if (caiuNoPrimeiro.length === 1) throw new Error('rede fora');
      return transporteApto()({ corpo });
    },
  });
  const rRede = await svRede.carga();
  conferir('D2 a primeira falha de rede não interrompe a rodada',
    rRede.ok === true && rRede.chamadas === 4, JSON.stringify(rRede));
  conferir('D3 a falha é contada como falha, não como gravada',
    rRede.falhas === 1 && rRede.gravadas === 3, JSON.stringify(rRede));

  const respostaVaga = criar({
    repo: repoFalso(), agora: () => AGORA, env: ENV_LIGADA,
    transporte: async () => ({ texto: '<html>erro do servidor</html>' }),
  });
  const rVaga = await respostaVaga.carga();
  conferir('D4 resposta inconclusiva não vira pesquisa gravada',
    rVaga.ok === true && rVaga.gravadas === 0 && rVaga.falhas === 4, JSON.stringify(rVaga));

  /* ===== E. a rota ===== */
  console.log('\nE — a rota /api/carga-pesquisa');

  const express = require('express');
  const servicoDeMentira = {
    rodadas: 0,
    async carga() { this.rodadas += 1; return { ok: true, chamadas: 0, fila: 0, por_faixa: {}, ms: 1 }; },
  };

  function subir(env) {
    const app = express();
    app.use(express.json());
    app.use('/api/carga-pesquisa', criarRotas({ servico: servicoDeMentira, env, segredoConfere }));
    return new Promise((r) => {
      const s = app.listen(0, '127.0.0.1', () => r({ s, porta: s.address().port }));
    });
  }

  const SEGREDO = 'segredo-de-bancada-que-nao-vale-em-lugar-nenhum';

  const semSegredo = await subir({});
  const e1 = await fetch(`http://127.0.0.1:${semSegredo.porta}/api/carga-pesquisa`);
  const e1c = await e1.json();
  conferir('E1 sem CRON_SECRET no ambiente a rota responde 503 e não roda nada',
    e1.status === 503 && e1c.motivo === 'sem_segredo' && servicoDeMentira.rodadas === 0,
    JSON.stringify({ status: e1.status, corpo: e1c }));
  semSegredo.s.close();

  const comSegredo = await subir({ CRON_SECRET: SEGREDO });
  const base = `http://127.0.0.1:${comSegredo.porta}/api/carga-pesquisa`;

  const e2 = await fetch(base);
  conferir('E2 com segredo configurado, quem não apresenta nenhum leva 401',
    e2.status === 401 && servicoDeMentira.rodadas === 0, 'status ' + e2.status);

  const e3 = await fetch(base, { headers: { Authorization: 'Bearer segredo-errado' } });
  conferir('E3 segredo errado leva 401 e a rodada não acontece',
    e3.status === 401 && servicoDeMentira.rodadas === 0, 'status ' + e3.status);

  const e4 = await fetch(base, { headers: { Authorization: `Bearer ${SEGREDO}` } });
  conferir('E4 Bearer correto (o cabeçalho que o agendador manda) roda',
    e4.status === 200 && servicoDeMentira.rodadas === 1, 'status ' + e4.status);

  const e5 = await fetch(base, { method: 'POST', headers: { 'x-carga-secret': SEGREDO } });
  conferir('E5 x-carga-secret também vale, e POST também',
    e5.status === 200 && servicoDeMentira.rodadas === 2, 'status ' + e5.status);

  const e6 = await fetch(base, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SEGREDO}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cpf: CPF.novo, limite: 9999 }),
  });
  const e6c = await e6.json();
  conferir('E6 corpo com CPF e limite é IGNORADO: ninguém pede consulta de um CPF por aqui',
    e6.status === 200 && e6c.chamadas === 0 && servicoDeMentira.rodadas === 3,
    JSON.stringify(e6c));

  const e7 = await fetch(base, { headers: { Authorization: `Bearer ${SEGREDO}` } });
  conferir('E7 a resposta nunca é guardada em cache (Cache-Control: no-store)',
    e7.headers.get('cache-control') === 'no-store', e7.headers.get('cache-control'));

  comSegredo.s.close();

  /* ============================== fim ============================== */
  console.log(`\n${passou} PASS / ${falhou} FAIL`);
  process.exit(falhou ? 1 : 0);
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
