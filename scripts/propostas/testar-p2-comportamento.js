/* ============================================================================
   P2 — testes de comportamento em banco DESCARTÁVEL.

     P2.A  modelo canônico: normalização, versão, validação, leitura do gravado
     P2.B  máquina de estados: transições, derivação, eventos imutáveis,
           idempotência e os estados manuais que a derivação não desfaz
     P2.C  integração: cada ação move o estado e deixa evento

   Dados 100% fictícios. NUNCA RODA EM PRODUÇÃO: recusa DATABASE_URL não-local.

   Uso:
     DATABASE_URL=postgres://local:local@127.0.0.1:54329/p2_comp \
       node scripts/propostas/testar-p2-comportamento.js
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

const db = require('../../src/db');
const canonico = require('../../src/canonico');
const estados = require('../../src/estados');
const solicitacoes = require('../../src/solicitacoes');
const atendimentos = require('../../src/atendimentos');

let passou = 0;
let falhou = 0;
const ok = (t) => {
  passou += 1;
  console.log(`  PASS  ${t}`);
};
const nok = (t, d) => {
  falhou += 1;
  console.log(`  FAIL  ${t}${d ? '\n        ' + d : ''}`);
};
const conferir = (t, c, d) => (c ? ok(t) : nok(t, d));

const USUARIO = { id: 9101, nome: 'Fulano de Teste (exemplo)', email: 'fulano.teste@exemplo.test' };

function resposta(sufixo = '') {
  return {
    solicitante_nome: 'Solicitante Exemplo',
    solicitante_email: 'exemplo' + sufixo + '@exemplo.test',
    assunto: 'SHOPEE',
    detalhes: 'CONDUTOR: MOTORISTA EXEMPLO | CPF: 529.982.247-25 | PLACA CAVALO: ABC1D23' + sufixo,
    anexos: [],
  };
}

async function main() {
  await db.ensureReady();
  try {
    const ja = await db.prepare('SELECT id FROM usuarios WHERE email = ?').get(USUARIO.email);
    if (ja) {
      USUARIO.id = ja.id;
    } else {
      await db
        .prepare(
          `INSERT INTO usuarios (id, nome, email, senha_hash, papel)
           VALUES (?, ?, ?, 'x', 'responsavel')`
        )
        .run(USUARIO.id, USUARIO.nome, USUARIO.email);
    }
  } catch (e) {
    /* os testes de atendimento revelam, se for o caso */
  }

  console.log('[P2] banco descartável:', new URL(url).pathname.slice(1), '\n');

  /* =================== P2.A — modelo canônico =================== */
  const p = canonico.montar(
    {
      condutor_nome: '  joão   da silva ',
      condutor_cpf: '529.982.247-25',
      condutor_telefone: '(47) 98869-7821',
      cnh_validade: '31/12/2027',
      placa_cavalo: 'abc-1d23',
      placa_carreta: 'xyz1234',
      proprietario_nome: 'transportes exemplo ltda',
      proprietario_documento: '11.222.333/0001-81',
    },
    { modulo: 'terceiro', vinculo: 'terceiro' }
  );

  conferir('P2.A nome vira maiúsculas e perde espaço dobrado', p.condutor.nome === 'JOÃO DA SILVA');
  conferir('P2.A CPF fica só com dígitos', p.condutor.cpf === '52998224725');
  conferir('P2.A placa fica maiúscula e sem hífen', p.veiculos[0].placa === 'ABC1D23');
  conferir('P2.A data vira ISO', p.condutor.cnh_validade === '2027-12-31');
  conferir('P2.A cavalo + carreta = conjunto', p.tipo === 'conjunto');
  conferir('P2.A sem veículo = cadastro de condutor', canonico.montar({ condutor_nome: 'A B' }).tipo === 'condutor');
  conferir('P2.A toda gravação sai carimbada com a versão', p.schema_version === canonico.VERSAO);
  conferir(
    'P2.A proprietário nasce "digitado" enquanto não há espelho (P5)',
    p.proprietario.origem_valor === 'digitado'
  );
  conferir(
    'P2.A proprietário escolhido da lista fica marcado como "espelho"',
    canonico.montar({ proprietario_nome: 'X', proprietario_origem: 'espelho' }).proprietario.origem_valor === 'espelho'
  );

  const vazio = canonico.validar(canonico.montar({}), { exigir: ['condutor_nome', 'condutor_cpf'] });
  conferir('P2.A o que é exigido e falta vira erro por campo', !vazio.ok && !!vazio.erros.condutor_cpf && !!vazio.erros.condutor_nome);
  const soFormato = canonico.validar(canonico.montar({ condutor_cpf: '111.111.111-11' }));
  conferir('P2.A CPF inválido é recusado mesmo sem ser obrigatório', !soFormato.ok && !!soFormato.erros.condutor_cpf);
  const bom = canonico.validar(p, { exigir: ['condutor_nome', 'condutor_cpf'] });
  conferir('P2.A cadastro bem preenchido passa', bom.ok, JSON.stringify(bom.erros));
  const chassiRuim = canonico.validar(canonico.montar({ placa_cavalo: 'ABC1D23', chassi_cavalo: '9BWZZZ377VT00425O' }));
  conferir('P2.A chassi com a letra O é recusado', !chassiRuim.ok && !!chassiRuim.erros.chassi_cavalo);

  const lido = canonico.deLinha(
    { id: 7, schema_version: 1, origem: 'forms', criado_em: '2026-12-01' },
    { CONDUTOR: 'MOTORISTA EXEMPLO', CPF: '529.982.247-25', 'PLACA CAVALO': 'ABC1D23' },
    { modulo: 'terceiro', vinculo: 'terceiro' }
  );
  conferir('P2.A resposta já gravada é lida na mesma forma', lido.condutor.cpf === '52998224725' && lido.veiculos[0].placa === 'ABC1D23');
  const semVersao = canonico.deLinha({ id: 8 }, {}, { modulo: 'terceiro' });
  conferir('P2.A resposta antiga sem versão NÃO ganha a versão de hoje', semVersao.schema_version === null);

  /* =================== P2.B — máquina de estados =================== */
  conferir('P2.B enviada pode ir para em análise', estados.podeIr('enviada', 'em_analise'));
  conferir('P2.B enviada NÃO pula direto para formalizada', !estados.podeIr('enviada', 'formalizada_no_datapar'));
  conferir('P2.B rejeitada não vira formalizada', !estados.podeIr('rejeitada', 'formalizada_no_datapar'));
  conferir('P2.B estado desconhecido é recusado', !estados.podeIr('enviada', 'inventado'));
  conferir('P2.B ficar no mesmo estado não é transição', !estados.podeIr('em_analise', 'em_analise'));

  conferir(
    'P2.B derivar: formalizada no Datapar vence tudo',
    estados.derivar({ datapar_situacao: 'no_datapar', status: 'pendente' }) === 'formalizada_no_datapar'
  );
  conferir('P2.B derivar: reprovada vira rejeitada', estados.derivar({ status: 'reprovado' }) === 'rejeitada');
  conferir(
    'P2.B derivar: cadastro fechado vira aprovada para cadastro',
    estados.derivar({ status: 'pendente' }, { situacao: { finalizado: true } }) === 'aprovada_para_cadastro'
  );
  conferir(
    'P2.B derivar: alguém atendendo = em análise',
    estados.derivar({ status: 'pendente' }, { emAtendimento: true }) === 'em_analise'
  );
  conferir('P2.B derivar: nada aconteceu = enviada', estados.derivar({ status: 'pendente' }) === 'enviada');
  conferir(
    'P2.B derivar: RDO ainda sem resposta NÃO é reprovação',
    estados.derivar({ status: 'pendente', rdo_aprovado: null }) === 'enviada'
  );
  conferir(
    'P2.B derivar: reprovado no RDO vira rejeitada',
    estados.derivar({ status: 'pendente', rdo_aprovado: 0 }) === 'rejeitada'
  );

  /* ---- eventos no banco ---- */
  const a = await solicitacoes.registrarDoForms(resposta('a'));
  const id = a.solicitacao.id;

  const linha0 = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(id);
  conferir('P2.B solicitação nasce "enviada" (decisão b)', linha0.estado === 'enviada');

  const mov = await estados.mover('terceiro', id, 'em_analise', { quem: USUARIO.nome, motivo: 'teste' });
  conferir('P2.B mover grava o estado novo', mov.ok && mov.estado === 'em_analise');
  const ev = await estados.historico('terceiro', id);
  conferir('P2.B mover deixa evento com de/para/quem', ev.length === 1 && ev[0].de === 'enviada' && ev[0].para === 'em_analise' && ev[0].quem === USUARIO.nome);

  const proibido = await estados.mover('terceiro', id, 'formalizada_no_datapar', { quem: USUARIO.nome });
  conferir('P2.B transição proibida é recusada e NÃO grava', !proibido.ok && (await estados.historico('terceiro', id)).length === 1);

  await estados.mover('terceiro', id, 'pendencia_documento', { quem: USUARIO.nome, chave: `teste-${id}-pend` });
  await estados.mover('terceiro', id, 'em_analise', { quem: USUARIO.nome });
  await estados.mover('terceiro', id, 'pendencia_documento', { quem: USUARIO.nome, chave: `teste-${id}-pend` });
  const comChave = await db
    .prepare("SELECT count(*)::int AS n FROM evento_solicitacao WHERE chave = ?")
    .get(`teste-${id}-pend`);
  conferir('P2.B mesma chave não duplica o evento (idempotência)', comChave.n === 1);

  let bloqueouUpdate = false;
  try {
    await db.prepare('UPDATE evento_solicitacao SET motivo = ? WHERE solicitacao_id = ?').run('reescrito', id);
  } catch (e) {
    bloqueouUpdate = true;
  }
  conferir('P2.B histórico recusa UPDATE (append only de verdade)', bloqueouUpdate);

  let bloqueouDelete = false;
  try {
    await db.prepare('DELETE FROM evento_solicitacao WHERE solicitacao_id = ?').run(id);
  } catch (e) {
    bloqueouDelete = true;
  }
  conferir('P2.B histórico recusa DELETE', bloqueouDelete);

  // Estado manual não é desfeito por derivação fraca.
  const atualPend = await db.prepare('SELECT * FROM solicitacoes WHERE id = ?').get(id);
  const r1 = await estados.sincronizar('terceiro', id, { ...atualPend, estado: 'pendencia_documento' }, {});
  conferir('P2.B derivação fraca NÃO desfaz "pendência de documento"', r1.respeitouManual === true);

  const r2 = await estados.sincronizar(
    'terceiro',
    id,
    { ...atualPend, estado: 'pendencia_documento', status: 'reprovado' },
    {}
  );
  conferir('P2.B mas um desfecho real passa por cima do estado manual', r2.ok && r2.estado === 'rejeitada');

  const hist = await estados.historico('terceiro', id);
  conferir('P2.B histórico vem do mais novo para o mais antigo', hist.length >= 2 && hist[0].para === 'rejeitada');

  /* =================== P2.C — integração com as ações =================== */
  const b = await solicitacoes.registrarDoForms(resposta('b'));
  const idb = b.solicitacao.id;

  await atendimentos.entrar({ modulo: 'terceiro', solicitacaoId: idb, usuario: USUARIO, papel: 'responsavel' });
  await solicitacoes.porEmDia(idb, { quem: USUARIO.nome, motivo: 'atendimento assumido' });
  const estadoB1 = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(idb);
  conferir('P2.C assumir o atendimento move para "em análise"', estadoB1.estado === 'em_analise');

  await solicitacoes.registrarDecisao(idb, { status: 'aprovado', revisadoPor: USUARIO.nome });
  const estadoB2 = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(idb);
  conferir('P2.C decidir move para "aprovada para cadastro"', estadoB2.estado === 'aprovada_para_cadastro');

  await solicitacoes.registrarFormalizacao(idb, { dataparId: 'DTP-0007', por: USUARIO.nome });
  const estadoB3 = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(idb);
  conferir('P2.C formalizar move para "formalizada no Datapar"', estadoB3.estado === 'formalizada_no_datapar');

  await solicitacoes.desfazerFormalizacao(idb, { por: USUARIO.nome });
  const estadoB4 = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(idb);
  conferir('P2.C desfazer a formalização volta para "aprovada para cadastro"', estadoB4.estado === 'aprovada_para_cadastro');

  const histB = await estados.historico('terceiro', idb);
  conferir('P2.C o caminho inteiro ficou registrado', histB.length >= 4, `eventos: ${histB.length}`);
  conferir(
    'P2.C evento de ação do sistema não inventa autor humano',
    histB.every((e) => e.origem === 'sistema' || !!e.quem)
  );

  const c = await solicitacoes.registrarDoForms(resposta('c'));
  await db.prepare("UPDATE solicitacoes SET status = 'reprovado' WHERE id = ?").run(c.solicitacao.id);
  await solicitacoes.porEmDia(c.solicitacao.id, { quem: USUARIO.nome });
  const estadoC = await db.prepare('SELECT estado FROM solicitacoes WHERE id = ?').get(c.solicitacao.id);
  conferir('P2.C reprovada vira "rejeitada"', estadoC.estado === 'rejeitada');

  await db.fechar();
  console.log(`\n[P2] ${passou} PASS / ${falhou} FAIL`);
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
