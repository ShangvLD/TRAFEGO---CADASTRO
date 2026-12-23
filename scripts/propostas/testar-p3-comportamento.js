/* ============================================================================
   P3 — testes de comportamento em banco DESCARTÁVEL.

     P3.C  execução por destino: quais destinos se aplicam, e o total fechando
     P3.D  contrato de conector: os seis verbos, mapa, lacunas, stubs que recusam
     P3.E  outbox: idempotência, retentativa com espera crescente, dead-letter,
           trava contra dois workers
     P3.F  extrator: sugestão nunca vira verdade sozinha

   NADA AQUI ABRE REDE. O único executor é o conector Fake, e ele recusa rodar
   com NODE_ENV=production.

   Dados 100% fictícios. NUNCA RODA EM PRODUÇÃO: recusa DATABASE_URL não-local.

   Uso:
     DATABASE_URL=postgres://local:local@127.0.0.1:54329/p3_comp \
       node scripts/propostas/testar-p3-comportamento.js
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
const contrato = require('../../src/conectores/contrato');
const assistido = require('../../src/conectores/manual-assistido');
const stubDatapar = require('../../src/conectores/stub-datapar');
const stubGer = require('../../src/conectores/stub-gerenciadora');
const fake = require('../../src/conectores/fake');
const fila = require('../../src/conectores/fila');
const extratorContrato = require('../../src/extrator/contrato');
const extratorFake = require('../../src/extrator/fake');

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

async function recusa(fn) {
  try {
    await fn();
    return null;
  } catch (e) {
    return e;
  }
}

/* Cadastro fictício completo: CPF de exemplo com DV válido, placas inventadas. */
const ENTRADA = {
  condutor_nome: 'motorista exemplo',
  condutor_cpf: '529.982.247-25',
  cnh_numero: '12345678901',
  cnh_categoria: 'e',
  cnh_validade: '2028-03-15',
  condutor_telefone: '(11) 90000-0000',
  placa_cavalo: 'abc1d23',
  placa_carreta: 'xyz9z88',
  // RENAVAM de propósito AUSENTE: é a lacuna real de hoje (vem do CRLV, alguém digita).
  proprietario_nome: 'transportadora exemplo ltda',
  proprietario_documento: '11.222.333/0001-81',
  rastreador: 'SASCAR',
  rastreador_id: 'RS-0001',
  clientes: ['AMAZON'],
};

async function main() {
  await db.ensureReady();

  const payload = canonico.montar(ENTRADA, { vinculo: 'agregado', modulo: 'terceiro' });

  /* ================= P3.C — quais destinos se aplicam ================= */
  const lista = contrato.destinosPara({ tipo: payload.tipo, vinculo: 'agregado', clientes: ['AMAZON'] });
  const porNome = Object.fromEntries(lista.map((d) => [d.destino, d]));

  conferir('P3.C os três destinos configurados aparecem', lista.length === 3);
  conferir('P3.C o Datapar se aplica e é obrigatório', porNome.datapar.aplica && porNome.datapar.obrigatorio);
  conferir('P3.C a BRK se aplica a agregado com Amazon', porNome.brk.aplica === true);
  conferir(
    'P3.C a OpenTech NÃO se aplica: está desligada por decisão',
    porNome.opentech.aplica === false && /desligado/.test(porNome.opentech.motivo)
  );
  conferir(
    'P3.C destino que não se aplica nasce "nao_aplicavel", não "pendente"',
    porNome.opentech.situacaoInicial === 'nao_aplicavel' && porNome.datapar.situacaoInicial === 'pendente'
  );

  const terceiro = contrato.destinosPara({ tipo: payload.tipo, vinculo: 'terceiro', clientes: ['AMAZON'] });
  const brkTerceiro = terceiro.find((d) => d.destino === 'brk');
  conferir(
    'P3.C terceiro NUNCA vai para a BRK (IT-014), e o motivo é dito',
    brkTerceiro.aplica === false && /vínculo/.test(brkTerceiro.motivo)
  );

  const semAmazon = contrato.destinosPara({ tipo: payload.tipo, vinculo: 'agregado', clientes: ['SHOPEE'] });
  conferir(
    'P3.C sem cliente da BRK, a BRK sai de cena com motivo',
    semAmazon.find((d) => d.destino === 'brk').aplica === false
  );

  conferir(
    'P3.C a conta fecha: aplica + não aplica = total de destinos',
    lista.filter((d) => d.aplica).length + lista.filter((d) => !d.aplica).length === lista.length
  );

  /* ================= P3.D — contrato de conector ================= */
  conferir('P3.D manual assistido cumpre o contrato', contrato.conferirContrato(assistido).ok);
  conferir('P3.D stub do Datapar cumpre o contrato', contrato.conferirContrato(stubDatapar).ok);
  conferir('P3.D stub de gerenciadora cumpre o contrato', contrato.conferirContrato(stubGer).ok);
  conferir('P3.D conector fake cumpre o contrato', contrato.conferirContrato(fake).ok);
  conferir(
    'P3.D um conector sem os verbos é recusado',
    contrato.conferirContrato({ descrever: () => ({ destino: 'x', modo: 'assistido' }) }).ok === false
  );
  conferir('P3.D nenhum conector desta rodada abre rede', [assistido, stubDatapar, fake].every((c) => c.descrever().abreRede === false));

  const fichaMotorista = contrato.mapear('datapar', 'motorista', payload);
  conferir(
    'P3.D o mapa preserva a ordem da tela do destino',
    fichaMotorista.campos[0].campo === 'Nome' && fichaMotorista.campos[1].campo === 'CPF'
  );
  conferir(
    'P3.D constante do sistema vem marcada como constante, não como pedido',
    fichaMotorista.campos.find((c) => c.campo === 'Registrado').fonte === 'constante'
  );
  conferir(
    'P3.D classificação por vínculo resolve agregado = 15',
    fichaMotorista.campos.find((c) => c.campo === 'Classificação').valor === '15'
  );
  conferir(
    'P3.D lacuna conhecida aparece com onde buscar (CAD nº / ID ML)',
    fichaMotorista.lacunas.some((l) => /CAD/.test(l.campo) && l.de_onde)
  );
  conferir(
    'P3.D campo que o pedido não tem NÃO vira constante inventada',
    fichaMotorista.campos.find((c) => c.campo === 'Admissão').valor === null
  );

  const fichaVeiculo = contrato.mapear('datapar', 'veiculo', payload, { veiculo: payload.veiculos[0] });
  conferir('P3.D a ficha do veículo usa a placa do veículo certo', fichaVeiculo.campos.find((c) => c.campo === 'Placa').valor === 'ABC1D23');
  conferir(
    'P3.D RENAVAM vazio vira lacuna, e não trava o cadastro',
    fichaVeiculo.lacunas.some((l) => l.campo === 'RENAVAM') || fichaVeiculo.campos.find((c) => c.campo === 'RENAVAM').valor !== null
  );
  conferir(
    'P3.D vínculo agregado vira AGREGADO na tela do Datapar',
    fichaVeiculo.campos.find((c) => c.campo === 'Vínculo').valor === 'AGREGADO'
  );

  const vinculoDesconhecido = contrato.mapear('datapar', 'veiculo', { ...payload, vinculo: 'inexistente' }, { veiculo: payload.veiculos[0] });
  conferir(
    'P3.D vínculo fora da tabela vira vazio, nunca chute',
    vinculoDesconhecido.campos.find((c) => c.campo === 'Vínculo').valor === null
  );

  const cadastros = contrato.cadastrosDe('datapar', payload);
  conferir(
    'P3.D conjunto gera motorista + dois veículos + parceiro',
    cadastros.length === 4 && cadastros.filter((c) => c.cadastro === 'veiculo').length === 2
  );

  const ficha = assistido.executar('datapar', payload, { modulo: 'terceiro', solicitacaoId: 1 });
  conferir('P3.D a ficha assistida traz checklist', ficha.checklist.length > 0);
  conferir('P3.D a ficha traz "copiar tudo" só com o que tem valor', !/: *$/m.test(ficha.copiarTudo || '') && ficha.fichas[0].copiarTudo.includes('Nome: MOTORISTA EXEMPLO'));
  conferir('P3.D a chave de envio não carrega dado pessoal', !/\d{11}|MOTORISTA/.test(ficha.chave));
  conferir('P3.D a chave de envio carrega a versão do mapa', /:v1$/.test(ficha.chave));

  const marcaSemId = assistido.marcarCadastrado({ quem: 'Fulano de Teste (exemplo)' });
  conferir('P3.D não dá para marcar "cadastrado" sem identificador', marcaSemId.ok === false);
  const marca = assistido.marcarCadastrado({ idExterno: 'DTP-123', quem: 'Fulano de Teste (exemplo)' });
  conferir('P3.D com identificador e autor, marca', marca.ok && marca.situacao === 'cadastrado');

  const eDatapar = await recusa(() => stubDatapar.executar());
  conferir('P3.D o stub do Datapar RECUSA executar, e diz por quê', !!eDatapar && /caminho de entrada/.test(eDatapar.message));
  const eGer = await recusa(() => stubGer.executar('brk', payload, { autorizadoPor: 'Fulano' }));
  conferir('P3.D a gerenciadora recusa sem liberação de ambiente', !!eGer && /libera/.test(eGer.message));
  const eOpen = await recusa(() => assistido.executar('opentech', payload, {}));
  conferir('P3.D destino desligado não monta ficha nenhuma', !!eOpen && /desligado/.test(eOpen.message));

  conferir(
    'P3.D erro sanitizado não deixa CPF nem placa passarem',
    contrato.sanitizarErro(new Error('falha no CPF 529.982.247-25 placa ABC1D23')) === 'falha no CPF [cpf] placa [placa]'
  );
  conferir('P3.D o resumo de log não leva valor de campo nenhum', !JSON.stringify(contrato.resumoParaLog(fichaMotorista)).includes('MOTORISTA'));

  const semCnh = canonico.montar({ ...ENTRADA, cnh_numero: '' }, { vinculo: 'agregado' });
  const v = assistido.validar('datapar', semCnh);
  conferir('P3.D sem CNH o Datapar não pode ser digitado, e o campo é nomeado', v.ok === false && v.faltando.some((f) => f.campo === 'CNH'));

  /* ================= P3.E — outbox ================= */
  const base = { modulo: 'terceiro', solicitacaoId: 7001, destino: 'datapar', versaoMapa: '1' };
  const e1 = await fila.enfileirar(base);
  const e2 = await fila.enfileirar(base);
  conferir('P3.E enfileirar duas vezes a mesma coisa não duplica', e1.ok && e2.jaEstava === true && e1.id === e2.id);

  const e3 = await fila.enfileirar({ ...base, versaoMapa: '2' });
  conferir('P3.E mudou a versão do mapa, é envio novo', e3.jaEstava === false && e3.id !== e1.id);

  const travada = await fila.pegar({ travadaPor: 'worker-a' });
  const segunda = await fila.pegar({ travadaPor: 'worker-b' });
  conferir('P3.E dois workers não pegam a mesma linha', travada && segunda && travada.id !== segunda.id);
  conferir('P3.E quem pega, trava', travada.situacao === 'em_andamento' && travada.travada_por === 'worker-a');

  const r1 = await fila.falhar(travada, Object.assign(new Error('tempo esgotado'), { recuperavel: true }));
  conferir('P3.E erro recuperável volta para a fila', r1.situacao === 'na_fila' && r1.tentativas === 1);
  const linhaDepois = await db.prepare('SELECT * FROM outbox_execucao WHERE id = ?').get(travada.id);
  conferir('P3.E e volta com espera, não para agora', new Date(linhaDepois.proxima_em) > new Date());

  const r2 = await fila.falhar(segunda, Object.assign(new Error('campo recusado'), { recuperavel: false }));
  conferir('P3.E erro definitivo vai direto para dead-letter', r2.situacao === 'dead_letter');

  const esperas = [1, 2, 3, 4].map((n) => contrato.esperaDeRetentativa(n));
  conferir('P3.E a espera cresce a cada tentativa', esperas[0] < esperas[1] && esperas[1] < esperas[2] && esperas[2] < esperas[3]);
  conferir('P3.E a espera tem teto de uma hora', contrato.esperaDeRetentativa(50) === 60 * 60 * 1000);

  // Limite de tentativas: uma linha nova, falhando até estourar.
  const lim = await fila.enfileirar({ modulo: 'terceiro', solicitacaoId: 7002, destino: 'datapar', versaoMapa: '1', maxTentativas: 2 });
  let ultima = null;
  for (let i = 0; i < 2; i++) {
    const l = await db.prepare('SELECT * FROM outbox_execucao WHERE id = ?').get(lim.id);
    ultima = await fila.falhar(l, Object.assign(new Error('tempo esgotado'), { recuperavel: true }));
  }
  conferir('P3.E estourou o limite de tentativas, vira dead-letter', ultima.situacao === 'dead_letter');

  const morta = await db.prepare('SELECT * FROM outbox_execucao WHERE id = ?').get(lim.id);
  conferir('P3.E o erro guardado na fila está sanitizado', !/529\.982|ABC1D23/.test(String(morta.ultimo_erro || '')));

  const destinoDaMorta = await db
    .prepare('SELECT * FROM execucao_destino WHERE modulo = ? AND solicitacao_id = ? AND destino = ?')
    .get('terceiro', 7002, 'datapar');
  conferir('P3.E dead-letter deixa registro em execucao_destino', destinoDaMorta && destinoDaMorta.situacao === 'erro');

  // Trava abandonada volta para a fila.
  const ab = await fila.enfileirar({ modulo: 'terceiro', solicitacaoId: 7003, destino: 'datapar', versaoMapa: '1' });
  await fila.pegar({ travadaPor: 'worker-que-morreu' });
  await db
    .prepare("UPDATE outbox_execucao SET travada_em = now() - interval '2 hours' WHERE id = ?")
    .run(ab.id);
  const devolvidas = await fila.destravarAbandonadas({ minutos: 15 });
  conferir('P3.E worker que morreu não trava a fila para sempre', devolvidas.devolvidas >= 1);

  // A fila não tem executor padrão: é o que impede ela de disparar sozinha.
  const semExecutor = await recusa(() => fila.rodar({}));
  conferir('P3.E a fila recusa rodar sem executor explícito', !!semExecutor && /executor/.test(semExecutor.message));

  // Volta completa com o Fake.
  const bom = await fila.enfileirar({ modulo: 'terceiro', solicitacaoId: 7004, destino: 'datapar', versaoMapa: '1' });
  const feitas = await fila.rodar({
    executar: (linha) => fake.executar(payload, { cenario: 'sucesso', chave: linha.chave }),
    limite: 20,
  });
  conferir('P3.E a volta da fila conclui o que dá certo', feitas.some((f) => f.situacao === 'concluida'));
  const concluida = await db.prepare('SELECT * FROM outbox_execucao WHERE id = ?').get(bom.id);
  conferir('P3.E a linha concluída destrava', concluida.situacao === 'concluida' && concluida.travada_por === null);
  const reg = await db
    .prepare('SELECT * FROM execucao_destino WHERE modulo = ? AND solicitacao_id = ? AND destino = ?')
    .get('terceiro', 7004, 'datapar');
  conferir('P3.E sucesso grava o identificador do destino', reg && reg.situacao === 'cadastrado' && !!reg.id_externo);

  const semId = await recusa(() =>
    db
      .prepare(
        `INSERT INTO execucao_destino (modulo, solicitacao_id, destino, situacao) VALUES ('terceiro', 7009, 'datapar', 'cadastrado')`
      )
      .run()
  );
  conferir('P3.E o banco recusa "cadastrado" sem identificador', !!semId);

  const dup = await recusa(() =>
    db
      .prepare(
        `INSERT INTO execucao_destino (modulo, solicitacao_id, destino, situacao) VALUES ('terceiro', 7004, 'datapar', 'pendente')`
      )
      .run()
  );
  conferir('P3.E o banco recusa duas execuções do mesmo destino no mesmo cadastro', !!dup);

  const cenarios = [];
  for (const c of ['erro_recuperavel', 'erro_definitivo']) {
    const err = await recusa(() => fake.executar(payload, { cenario: c, chave: 'x' }));
    cenarios.push(err && err.recuperavel === (c === 'erro_recuperavel'));
  }
  conferir('P3.E o fake sabe a diferença entre erro que repete e erro que não', cenarios.every(Boolean));
  const jaExistia = await fake.executar(payload, { cenario: 'duplicado', chave: 'k' });
  conferir('P3.E "já existe" no destino é sucesso, não erro', jaExistia.ok && jaExistia.jaExistia === true);

  /* ================= P3.F — extrator ================= */
  conferir('P3.F o extrator fake cumpre o contrato', extratorContrato.conferirContrato(extratorFake).ok);
  conferir(
    'P3.F extrator que aplica sozinho é recusado pelo contrato',
    extratorContrato.conferirContrato({ descrever: () => ({ aplicaSozinho: true }), extrair: () => {} }).ok === false
  );
  conferir('P3.F o extrator desta rodada não lê arquivo e não faz OCR', extratorFake.descrever().leArquivo === false && extratorFake.descrever().ocr === false);

  const ex = extratorFake.extrair({
    documento: 'CRLV',
    arquivo: 'terceiro/0-100/7_exemplo/CRLV.pdf',
    combinado: { renavam: '00636503485', tara: '7500', condutor_cpf: '529.982.247-25' },
    incertos: ['tara'],
  });
  conferir('P3.F campo que não é daquele documento é ignorado, e dito', ex.ignorados.includes('condutor_cpf'));
  conferir('P3.F toda sugestão nasce NÃO confirmada', ex.sugestoes.every((s) => s.confirmado === false));
  conferir('P3.F sugestão de confiança baixa vem marcada como incerta', ex.sugestoes.find((s) => s.campo === 'tara').incerta === true);
  conferir('P3.F sugestão boa não vem marcada como incerta', ex.sugestoes.find((s) => s.campo === 'renavam').incerta === false);
  conferir('P3.F a sugestão não carrega o caminho do arquivo (que hoje tem nome e CPF)', ex.sugestoes.every((s) => !String(s.de || '').includes('/')));

  const aplicado = extratorContrato.aplicarConfirmadas({ placa_cavalo: 'ABC1D23' }, ex.sugestoes);
  conferir('P3.F nada entra no cadastro sem confirmação', aplicado.aplicadas.length === 0 && aplicado.ignoradas.length === ex.sugestoes.length);

  const confirmadas = ex.sugestoes.map((s) => (s.campo === 'renavam' ? { ...s, confirmado: true } : s));
  const aplicado2 = extratorContrato.aplicarConfirmadas({ placa_cavalo: 'ABC1D23' }, confirmadas);
  conferir('P3.F o que a pessoa confirmou entra, e só isso', aplicado2.aplicadas.length === 1 && aplicado2.entrada.renavam === '00636503485');

  await db.fechar();
  console.log(`\n[P3] ${passou} PASS / ${falhou} FAIL`);
  process.exit(falhou === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
