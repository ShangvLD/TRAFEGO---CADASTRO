/* ============================================================================
   P5 — testes de comportamento em banco DESCARTÁVEL.

     P5.A  fontes: ausência tolerada, teto, mínimo de caracteres, papel do
           veículo, placa exata
     P5.B  proprietário pela placa: os quatro desfechos, mais frota própria e
           fonte ausente — e a recusa de escolher quando há ambiguidade
     P5.C  duplicidade e histórico: cadastro estruturado E Forms em texto
           livre; o que cada perfil pode ver
     P5.D  renovação: o espelho como segunda porta, que é o que destrava os
           828 cadastros sem renovação detectada
     P5.E  proposta 040: colunas de proveniência, CHECK e o DEFAULT honesto
     P5.F  rotas: freio por usuário, tipo inválido e log sem o termo digitado
     P5.G  anotações de decisão (duplicidade conferida, renovação recusada) e
           as medidas do P5.8 — inclusive o "sem dado não é zero"
     P5.I  situação nas gerenciadoras e código do Datapar no formulário

   NADA AQUI ABRE REDE. Os espelhos são criados e semeados aqui mesmo, com
   dados 100% fictícios: CPF de exemplo com DV válido, CNPJ inventado, placas
   que não existem. NUNCA RODA EM PRODUÇÃO: recusa DATABASE_URL não-local.

   Uso:
     DATABASE_URL=postgres://local:local@127.0.0.1:54329/p5_comp \
       node scripts/propostas/testar-p5-comportamento.js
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
const estados = require('../../src/estados');
const modFontes = require('../../src/memoria/fontes');
const modResumo = require('../../src/memoria/resumo');
const rotas = require('../../src/rotas-memoria');
const cadastros = require('../../src/cadastros');
const anotacoes = require('../../src/memoria/anotacoes');
const modMedidas = require('../../src/memoria/medidas');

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

/* ---------------------------------------------------------------------------
   Espelhos fictícios, com a MESMA forma das tabelas que os robôs criam.
   ------------------------------------------------------------------------- */
async function criarEspelhos() {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS motoristas_wr (
         cpf text PRIMARY KEY, wr_id integer, nome text, tipo text, situacao text, status_gr text,
         classificacao text, registrado text, centro_custo text, visto_em text)`
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS veiculos_wr (
         placa text PRIMARY KEY, codigo_veiculo text, tipo_veiculo text, marca text,
         modelo text, classificacao text, proprietario text, ano_fabricacao integer,
         ano_modelo integer, renavam text, chassi text, rntrc text, cidade_registro text,
         estado_registro text, situacao text, licenca_antt text, frota text,
         classe_veiculo text, visto_em text)`
    )
    .run();
  await db
    .prepare(
      // Mesma forma que o robô cria (06_parceiros_jomed/parceiro_supabase.py):
      // a coluna do documento se chama `documento` e guarda só dígitos.
      `CREATE TABLE IF NOT EXISTS parceiros_wr (
         codigo text PRIMARY KEY, razao_social text, fantasia text, classificacao text,
         documento text, municipio text, estado text, situacao text, visto_em text)`
    )
    .run();
}

async function semear() {
  const motoristas = [
    // cpf, wr_id (ID do Datapar), nome, tipo, situacao, registrado
    ['52998224725', 642, 'MOTORISTA EXEMPLO DA SILVA', 'AGREGADO', 'ATIVO', 'SIM'],
    ['11144477735', 68, 'OUTRO MOTORISTA EXEMPLO', 'TERCEIRO', 'ATIVO', 'NÃO'],
    ['12345678909', 70, 'MOTORISTA INATIVO EXEMPLO', 'TERCEIRO', 'INATIVO', 'NÃO'],
  ];
  for (const [cpf, wrId, nome, tipo, situacao, registrado] of motoristas) {
    await db
      .prepare(
        `INSERT INTO motoristas_wr (cpf, wr_id, nome, tipo, situacao, registrado, visto_em)
         VALUES (?, ?, ?, ?, ?, ?, '2026-12-22') ON CONFLICT (cpf) DO NOTHING`
      )
      .run(cpf, wrId, nome, tipo, situacao, registrado);
  }

  // 12 veículos do mesmo proprietário: é o que prova o teto de 10.
  for (let i = 1; i <= 12; i++) {
    const placa = `TST${String(i).padStart(2, '0')}A${i % 10}`.slice(0, 7);
    await db
      .prepare(
        `INSERT INTO veiculos_wr (placa, codigo_veiculo, tipo_veiculo, marca, modelo,
                                  proprietario, ano_fabricacao, situacao, frota, visto_em)
         VALUES (?, ?, '02 Eixos Tracionadores', 'MARCA', 'MODELO X',
                 'TRANSPORTES EXEMPLO LTDA', 2020, 'Ativa', '1 - CAVALO MECÂNICO', '2026-12-22')
         ON CONFLICT (placa) DO NOTHING`
      )
      .run(placa, `V${i}`);
  }

  const veiculos = [
    // placa,      codigo, tipo,            proprietário,                  situação
    ['CAV1A23', 'V101', '03 Eixos Tracionadores', 'TRANSPORTES EXEMPLO LTDA', 'Ativa', '1 - CAVALO MECÂNICO'],
    ['CAR1B45', 'V102', 'Semi-Reboque', 'TRANSPORTES EXEMPLO LTDA', 'Ativa', '6 - SEMI-REBOQUE | BAU'],
    ['PRP1C67', 'V103', '02 Eixos Tracionadores', 'PROPRIO', 'Ativa', '1 - CAVALO MECÂNICO'],
    ['SEM1D89', 'V104', 'Semi-Reboque', 'PARCEIRO SEM DOCUMENTO LTDA', 'Ativa', '6 - SEMI-REBOQUE | BAU'],
    ['AMB1E01', 'V105', 'Semi-Reboque', 'NOME REPETIDO TRANSPORTES', 'Ativa', '6 - SEMI-REBOQUE | BAU'],
    ['ORF1F23', 'V106', 'Outros', 'EMPRESA FORA DO CADASTRO LTDA', 'Inativa', '37 - TRUCK'],
    // Acento de propósito: prova a normalização dos dois lados.
    ['ACE1G45', 'V107', 'Semi-Reboque', 'TRANSPORTES AÇÃO E CIA LTDA', 'Ativa', '6 - SEMI-REBOQUE | BAU'],
    ['PFI1H67', 'V108', '02 Eixos Tracionadores', 'CARRETEIRO PESSOA FISICA EXEMPLO', 'Ativa', '1 - CAVALO MECÂNICO'],
    // Pontuação nas pontas dos dois lados: o caso que o btrim do SQL_NORM cobre.
    ['PON1I89', 'V109', 'Semi-Reboque', '  PONTUACAO NAS PONTAS LTDA.  ', 'Ativa', '6 - SEMI-REBOQUE | BAU'],
  ];
  for (const [placa, cod, tipo, prop, sit, frota] of veiculos) {
    await db
      .prepare(
        `INSERT INTO veiculos_wr (placa, codigo_veiculo, tipo_veiculo, marca, modelo,
                                  proprietario, ano_fabricacao, situacao, frota, visto_em)
         VALUES (?, ?, ?, 'MARCA', 'MODELO Y', ?, 2021, ?, ?, '2026-12-22')
         ON CONFLICT (placa) DO NOTHING`
      )
      .run(placa, cod, tipo, prop, sit, frota);
  }

  const parceiros = [
    ['P1', 'TRANSPORTES EXEMPLO LTDA', '11222333000181', 'FORNECEDOR/CARRETEIRO', 'Ativo'],
    ['P2', 'PARCEIRO SEM DOCUMENTO LTDA', '', 'CARRETEIRO', 'Ativo'],
    // Carreteiro pessoa física: com o filtro CARRETEIRO o documento pode ser CPF.
    ['P6', 'CARRETEIRO PESSOA FISICA EXEMPLO', '52998224725', 'CARRETEIRO', 'Ativo'],
    ['P7', '- PONTUACAO NAS PONTAS LTDA. -', '33444555000122', 'CARRETEIRO', 'Ativo'],
    ['P3', 'NOME REPETIDO TRANSPORTES', '11222333000181', 'CARRETEIRO', 'Ativo'],
    ['P4', 'NOME REPETIDO TRANSPORTES', '99888777000166', 'CARRETEIRO', 'Ativo'],
    ['P5', 'TRANSPORTES ACAO E CIA LTDA', '44555666000177', 'FORNECEDOR/CARRETEIRO', 'Ativo'],
  ];
  for (const [cod, razao, doc, cls, sit] of parceiros) {
    await db
      .prepare(
        `INSERT INTO parceiros_wr (codigo, razao_social, documento, classificacao, situacao, visto_em)
         VALUES (?, ?, ?, ?, ?, '2026-12-22') ON CONFLICT (codigo) DO NOTHING`
      )
      .run(cod, razao, doc || null, cls, sit);
  }
}

async function main() {
  await db.ensureReady();
  await criarEspelhos();
  await semear();

  const fontes = modFontes.criar({ db });
  const resumo = modResumo.criar({ db, estados });

  /* ===================== P5.A — fontes ===================== */
  console.log('\nP5.A — fontes');

  const curto = await fontes.buscarMotorista('mo');
  conferir(
    'P5.A termo curto não busca',
    curto.itens.length === 0 && curto.motivo === 'termo_curto',
    JSON.stringify(curto)
  );

  const porNome = await fontes.buscarMotorista('motorista exemplo');
  conferir('P5.A busca motorista por nome, sem acento e sem caixa', porNome.itens.length >= 1);

  const porCpf = await fontes.buscarMotorista('529.982.247-25');
  conferir(
    'P5.A CPF completo acha exatamente um',
    porCpf.itens.length === 1 && porCpf.itens[0].cpf === '52998224725',
    JSON.stringify(porCpf.itens.map((i) => i.cpf))
  );

  const ativoPrimeiro = await fontes.buscarMotorista('motorista');
  conferir(
    'P5.A ativo vem antes de inativo',
    ativoPrimeiro.itens.length > 1 &&
      String(ativoPrimeiro.itens[0].situacao).toUpperCase() === 'ATIVO',
    JSON.stringify(ativoPrimeiro.itens.map((i) => i.situacao))
  );

  const muitos = await fontes.buscarVeiculo('transportes exemplo');
  conferir(
    'P5.A teto de 10 resultados respeitado',
    muitos.itens.length === 10,
    `voltaram ${muitos.itens.length}`
  );

  const tetoForcado = await fontes.buscarVeiculo('transportes exemplo', { limite: 500 });
  conferir(
    'P5.A limite maior que o teto não aumenta o teto',
    tetoForcado.itens.length === 10,
    `voltaram ${tetoForcado.itens.length}`
  );

  const exata = await fontes.buscarVeiculo('cav1a23');
  conferir(
    'P5.A placa completa é busca exata',
    exata.exato === true && exata.itens.length === 1 && exata.itens[0].placa === 'CAV1A23'
  );

  const comHifen = await fontes.veiculoPorPlaca('cav-1a23');
  conferir('P5.A placa com hífen e minúscula normaliza', comHifen.achado === true);

  conferir(
    'P5.A papel do veículo: cavalo, carreta e outro',
    (await fontes.veiculoPorPlaca('CAV1A23')).veiculo.papel === 'cavalo' &&
      (await fontes.veiculoPorPlaca('CAR1B45')).veiculo.papel === 'carreta' &&
      (await fontes.veiculoPorPlaca('ORF1F23')).veiculo.papel === 'outro'
  );

  const naoExiste = await fontes.veiculoPorPlaca('ZZZ9Z99');
  conferir(
    'P5.A placa fora do espelho responde "não encontrado", não erro',
    naoExiste.achado === false && naoExiste.motivo === 'nao_encontrado'
  );

  const disp = await fontes.disponibilidade();
  conferir(
    'P5.A disponibilidade diz quantos e de quando',
    disp.veiculo.fonte === 'espelho' && disp.veiculo.linhas >= 21 && disp.veiculo.vistoEm === '2026-12-22',
    JSON.stringify(disp.veiculo)
  );

  /* ===================== P5.B — proprietário ===================== */
  console.log('\nP5.B — proprietário pela placa');

  const unico = await fontes.veiculoPorPlaca('CAV1A23');
  conferir(
    'P5.B desfecho único traz CNPJ, tipo e wrId',
    unico.veiculo.proprietario.desfecho === 'unico' &&
      unico.veiculo.proprietario.documento === '11222333000181' &&
      unico.veiculo.proprietario.tipo === 'PJ' &&
      unico.veiculo.proprietario.wrId === 'P1',
    JSON.stringify(unico.veiculo.proprietario)
  );

  const semDoc = await fontes.veiculoPorPlaca('SEM1D89');
  conferir(
    'P5.B parceiro sem CNPJ não inventa documento',
    semDoc.veiculo.proprietario.desfecho === 'sem_documento' &&
      semDoc.veiculo.proprietario.documento === null,
    JSON.stringify(semDoc.veiculo.proprietario)
  );

  const ambiguo = await fontes.veiculoPorPlaca('AMB1E01');
  conferir(
    'P5.B nome com dois CNPJ NÃO escolhe nenhum',
    ambiguo.veiculo.proprietario.desfecho === 'ambiguo' &&
      ambiguo.veiculo.proprietario.documento === null &&
      ambiguo.veiculo.proprietario.quantos === 2,
    JSON.stringify(ambiguo.veiculo.proprietario)
  );

  const orfao = await fontes.veiculoPorPlaca('ORF1F23');
  conferir(
    'P5.B proprietário fora do cadastro de parceiros é dito, não suposto',
    orfao.veiculo.proprietario.desfecho === 'nao_encontrado'
  );

  const propria = await fontes.veiculoPorPlaca('PRP1C67');
  conferir(
    'P5.B PROPRIO é frota própria, não busca fracassada',
    propria.veiculo.proprietario.desfecho === 'frota_propria',
    JSON.stringify(propria.veiculo.proprietario)
  );

  const acentuado = await fontes.veiculoPorPlaca('ACE1G45');
  conferir(
    'P5.B acento no nome não impede o casamento',
    acentuado.veiculo.proprietario.desfecho === 'unico' &&
      acentuado.veiculo.proprietario.documento === '44555666000177',
    JSON.stringify(acentuado.veiculo.proprietario)
  );

  const pessoaFisica = await fontes.veiculoPorPlaca('PFI1H67');
  conferir(
    'P5.B carreteiro pessoa física é reconhecido como PF, não como CNPJ curto',
    pessoaFisica.veiculo.proprietario.desfecho === 'unico' &&
      pessoaFisica.veiculo.proprietario.tipo === 'PF' &&
      pessoaFisica.veiculo.proprietario.documento === '52998224725',
    JSON.stringify(pessoaFisica.veiculo.proprietario)
  );

  const pontuado = await fontes.veiculoPorPlaca('PON1I89');
  conferir(
    'P5.B pontuação nas pontas do nome não impede o casamento',
    pontuado.veiculo.proprietario.desfecho === 'unico' &&
      pontuado.veiculo.proprietario.documento === '33444555000122',
    JSON.stringify(pontuado.veiculo.proprietario)
  );

  // Espelho de parceiros ausente: o veículo continua vindo, o documento não.
  await db.prepare('ALTER TABLE parceiros_wr RENAME TO parceiros_wr_guardado').run();
  fontes.esquecer();
  const semParceiros = await fontes.veiculoPorPlaca('CAV1A23');
  conferir(
    'P5.B sem o espelho de parceiros o veículo ainda vem, só sem documento',
    semParceiros.achado === true &&
      semParceiros.veiculo.proprietario.desfecho === 'fonte_ausente' &&
      semParceiros.veiculo.marcaModelo !== null,
    JSON.stringify(semParceiros.veiculo.proprietario)
  );
  await db.prepare('ALTER TABLE parceiros_wr_guardado RENAME TO parceiros_wr').run();
  fontes.esquecer();

  // Espelho de veículos ausente: digitação livre, sem erro.
  await db.prepare('ALTER TABLE veiculos_wr RENAME TO veiculos_wr_guardado').run();
  fontes.esquecer();
  const semEspelho = await fontes.buscarVeiculo('CAV1A23');
  const semEspelhoPlaca = await fontes.veiculoPorPlaca('CAV1A23');
  conferir(
    'P5.A/B espelho ausente responde "fonte indisponível", nunca estoura',
    semEspelho.fonte === 'ausente' &&
      semEspelho.itens.length === 0 &&
      semEspelhoPlaca.motivo === 'fonte_ausente'
  );
  await db.prepare('ALTER TABLE veiculos_wr_guardado RENAME TO veiculos_wr').run();
  fontes.esquecer();

  /* ===================== P5.C — duplicidade e histórico ===================== */
  console.log('\nP5.C — duplicidade e histórico');

  // Um cadastro estruturado em andamento, para o CPF de exemplo.
  const sol1 = await db
    .prepare(
      `INSERT INTO solicitacoes (solicitante_nome, solicitante_email, assunto, detalhes, status)
       VALUES ('Fulano Teste', 'fulano@exemplo.com', 'Cadastro terceiro', 'sem cpf aqui', 'pendente')
       RETURNING *`
    )
    .get();
  const cond = await db
    .prepare(
      `INSERT INTO condutores (cpf, nome) VALUES ('52998224725', 'MOTORISTA EXEMPLO DA SILVA')
       ON CONFLICT (cpf) DO UPDATE SET nome = EXCLUDED.nome RETURNING *`
    )
    .get();
  await db
    .prepare(
      `INSERT INTO solicitacao_cadastro (solicitacao_id, condutor_id, placa_cavalo)
       VALUES (?, ?, 'CAV1A23')`
    )
    .run(sol1.id, cond.id);

  // Uma do Forms, só texto livre, com o CPF pontuado — a grafia real.
  const sol2 = await db
    .prepare(
      `INSERT INTO solicitacoes (solicitante_nome, solicitante_email, assunto, detalhes, status, origem)
       VALUES ('Beltrano', 'beltrano@exemplo.com', 'Cadastro', 'CPF: 529.982.247-25 | Placa: CAV-1A23',
               'aprovado', 'forms')
       RETURNING *`
    )
    .get();

  const h = await resumo.historico({ cpf: '52998224725' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.C acha a solicitação estruturada em andamento',
    h.emAndamento.some((i) => i.id === sol1.id),
    JSON.stringify(h.emAndamento.map((i) => i.id))
  );
  conferir(
    'P5.C acha também a do Forms, pelo CPF pontuado no texto',
    h.anteriores.some((i) => i.id === sol2.id) || h.emAndamento.some((i) => i.id === sol2.id),
    JSON.stringify({ abertas: h.emAndamento.map((i) => i.id), antes: h.anteriores.map((i) => i.id) })
  );
  conferir('P5.C avisa quando há solicitação em andamento', !!h.aviso && h.precisaConfirmar === true);
  conferir(
    'P5.C avisa mas NÃO bloqueia',
    h.podeSeguir === true && h.travaDura === false,
    JSON.stringify({ podeSeguir: h.podeSeguir, travaDura: h.travaDura })
  );

  const porPlacaRes = await resumo.historico({ placa: 'cav-1a23' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.C a mesma busca funciona pela placa, com ou sem hífen',
    porPlacaRes.emAndamento.some((i) => i.id === sol1.id) &&
      (porPlacaRes.anteriores.some((i) => i.id === sol2.id) ||
        porPlacaRes.emAndamento.some((i) => i.id === sol2.id))
  );

  // Privacidade: reprovada, com observação.
  const sol3 = await db
    .prepare(
      `INSERT INTO solicitacoes (solicitante_nome, solicitante_email, assunto, detalhes, status, observacao)
       VALUES ('Ciclano', 'ciclano@exemplo.com', 'Cadastro', 'CPF: 111.444.777-35',
               'reprovado', 'motivo sigiloso de reprovação')
       RETURNING *`
    )
    .get();

  const comoAnalista = await resumo.historico({ cpf: '11144477735' }, { usuario: { papel: 'admin' } });
  const itemAnalista = comoAnalista.anteriores.find((i) => i.id === sol3.id);
  conferir(
    'P5.C quem analisa vê o motivo da reprovação',
    !!itemAnalista && itemAnalista.observacao === 'motivo sigiloso de reprovação',
    JSON.stringify(itemAnalista)
  );

  const comoSolicitante = await resumo.historico(
    { cpf: '11144477735' },
    { usuario: { papel: 'solicitante' } }
  );
  const itemSolicitante = comoSolicitante.anteriores.find((i) => i.id === sol3.id);
  const vazou = JSON.stringify(comoSolicitante).includes('motivo sigiloso');
  conferir(
    'P5.C quem só solicita NÃO vê o motivo da reprovação',
    !vazou && itemSolicitante && itemSolicitante.observacao === undefined,
    JSON.stringify(itemSolicitante)
  );
  conferir(
    'P5.C e recebe o encaminhamento no lugar',
    comoSolicitante.restrito === true && /fale com o Tráfego/i.test(comoSolicitante.nota || '')
  );
  conferir(
    'P5.C nem o nome de quem pediu vaza para o solicitante',
    comoSolicitante.anteriores.every((i) => i.solicitante === null)
  );

  const semChave = await resumo.historico({}, { usuario: { papel: 'admin' } });
  conferir('P5.C sem CPF nem placa, recusa em vez de varrer', semChave.ok === false);

  // Pesquisa anterior entra no resumo (é o gatilho da renovação).
  await db
    .prepare(
      `INSERT INTO pesquisa_brk (cpf, apto, data_pesquisa, data_validade)
       VALUES ('52998224725', true, '2026-06-01', '2027-06-01')
       ON CONFLICT (cpf) DO NOTHING`
    )
    .run();
  const comPesquisa = await resumo.historico({ cpf: '52998224725' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.C pesquisa anterior aparece com data e validade',
    comPesquisa.pesquisa &&
      comPesquisa.pesquisa.validade === '2027-06-01' &&
      comPesquisa.pesquisa.apto === true,
    JSON.stringify(comPesquisa.pesquisa)
  );

  /* ===================== P5.D — renovação pelo espelho ===================== */
  console.log('\nP5.D — renovação');

  // CPF que NÃO está em `condutores` mas está no espelho: antes do P5 isto era
  // "naoAchou", e era por isso que nenhuma renovação era detectada.
  const semCondutorLocal = await db
    .prepare('SELECT 1 AS t FROM condutores WHERE cpf = ?')
    .get('11144477735');
  const renov = await cadastros.acharParaRenovar('motorista', '111.444.777-35', { memoria: fontes });
  conferir(
    'P5.D motorista só do espelho agora é renovável',
    !semCondutorLocal && renov.ok === true && renov.origem === 'espelho',
    JSON.stringify({ local: !!semCondutorLocal, ok: renov.ok, origem: renov.origem })
  );
  conferir(
    'P5.D o resumo da renovação diz o que o espelho sabe',
    renov.ok && renov.resumo.some(([r]) => r === 'Condutor') && renov.resumo.some(([r]) => r === 'Vínculo'),
    JSON.stringify(renov.resumo)
  );
  conferir(
    'P5.D sem solicitação anterior, todo documento entra como faltando',
    renov.ok && renov.anexos.every((a) => a.situacao === 'faltando'),
    JSON.stringify((renov.anexos || []).map((a) => a.situacao))
  );

  const renovLocal = await cadastros.acharParaRenovar('motorista', '529.982.247-25', { memoria: fontes });
  conferir(
    'P5.D quando o condutor existe no portal, a origem continua sendo o cadastro',
    renovLocal.ok === true && renovLocal.origem === 'cadastro',
    JSON.stringify({ ok: renovLocal.ok, origem: renovLocal.origem })
  );

  const renovVeic = await cadastros.acharParaRenovar('veiculo', 'cav1a23', { memoria: fontes });
  conferir(
    'P5.D veículo só do espelho também é renovável, com proprietário no resumo',
    renovVeic.ok === true &&
      renovVeic.origem === 'espelho' &&
      renovVeic.resumo.some(([r]) => r === 'Proprietário'),
    JSON.stringify(renovVeic.resumo)
  );

  const renovNada = await cadastros.acharParaRenovar('veiculo', 'ZZZ9Z99', { memoria: fontes });
  conferir(
    'P5.D o que não existe em lugar nenhum continua "não achou"',
    renovNada.ok === false && renovNada.erro === 'naoAchou'
  );

  /* ===================== P5.E — proposta 040 ===================== */
  console.log('\nP5.E — proveniência (proposta 040)');

  const colunas = await db
    .prepare(
      `SELECT table_name, column_name, column_default
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND column_name IN ('wr_id', 'origem_valor')
          AND table_name IN ('condutores', 'veiculos', 'proprietarios')`
    )
    .all();
  conferir(
    'P5.E as seis colunas existem nas três tabelas',
    colunas.length === 6,
    JSON.stringify(colunas.map((c) => `${c.table_name}.${c.column_name}`))
  );
  conferir(
    'P5.E o DEFAULT é "digitado": o que já existia não vira espelho',
    colunas
      .filter((c) => c.column_name === 'origem_valor')
      .every((c) => String(c.column_default || '').includes('digitado')),
    JSON.stringify(colunas.filter((c) => c.column_name === 'origem_valor').map((c) => c.column_default))
  );

  const antigo = await db.prepare('SELECT origem_valor FROM condutores WHERE cpf = ?').get('52998224725');
  conferir(
    'P5.E condutor gravado antes da proposta nasce como "digitado"',
    antigo && antigo.origem_valor === 'digitado',
    JSON.stringify(antigo)
  );

  let recusou = false;
  try {
    await db
      .prepare("INSERT INTO veiculos (placa, tipo, origem_valor) VALUES ('ERR1A11', 'cavalo', 'chutado')")
      .run();
  } catch (e) {
    recusou = true;
  }
  conferir('P5.E o banco recusa origem_valor fora das duas opções', recusou);

  await db
    .prepare(
      "INSERT INTO veiculos (placa, tipo, wr_id, origem_valor) VALUES ('CAV1A23', 'cavalo', 'V101', 'espelho') ON CONFLICT (placa) DO NOTHING"
    )
    .run();
  const vindoDoEspelho = await db.prepare('SELECT wr_id, origem_valor FROM veiculos WHERE placa = ?').get('CAV1A23');
  conferir(
    'P5.E veículo vindo da lista guarda wr_id e origem "espelho"',
    vindoDoEspelho && vindoDoEspelho.wr_id === 'V101' && vindoDoEspelho.origem_valor === 'espelho',
    JSON.stringify(vindoDoEspelho)
  );

  const proveniencia = require('../../src/memoria/proveniencia');

  const condProv = await db
    .prepare(
      `INSERT INTO condutores (cpf, nome) VALUES ('11144477735', 'OUTRO MOTORISTA EXEMPLO')
       ON CONFLICT (cpf) DO UPDATE SET nome = EXCLUDED.nome RETURNING id`
    )
    .get();
  const marcou = await proveniencia.marcar(
    { condutorId: condProv.id },
    { condutor: { wrId: '11144477735', origem: 'espelho' } },
    { db }
  );
  const condDepois = await db.prepare('SELECT wr_id, origem_valor FROM condutores WHERE id = ?').get(condProv.id);
  conferir(
    'P5.E a proveniência do condutor é gravada',
    marcou.gravou === true && condDepois.origem_valor === 'espelho' && condDepois.wr_id === '11144477735',
    JSON.stringify({ marcou, condDepois })
  );

  const chutada = await proveniencia.marcar(
    { condutorId: condProv.id },
    { condutor: { wrId: 'X', origem: 'inventado' } },
    { db }
  );
  const condChute = await db.prepare('SELECT origem_valor FROM condutores WHERE id = ?').get(condProv.id);
  conferir(
    'P5.E origem desconhecida cai para "digitado", não estoura',
    chutada.gravou === true && condChute.origem_valor === 'digitado',
    JSON.stringify(condChute)
  );

  // Sem a proposta 040, o cadastro não pode quebrar: a proveniência some em
  // silêncio e a gravação segue.
  await db.prepare('ALTER TABLE condutores DROP COLUMN origem_valor').run();
  proveniencia.esquecerAviso();
  let avisos = 0;
  const semColuna = await proveniencia.marcar(
    { condutorId: condProv.id },
    { condutor: { wrId: 'Y', origem: 'espelho' } },
    { db, registrar: () => (avisos += 1) }
  );
  conferir(
    'P5.E sem a proposta 040 a proveniência é pulada, com aviso, sem erro',
    semColuna.gravou === false && semColuna.motivo === 'proposta_040_ausente' && avisos === 1,
    JSON.stringify(semColuna)
  );
  await db
    .prepare("ALTER TABLE condutores ADD COLUMN origem_valor text NOT NULL DEFAULT 'digitado'")
    .run();

  /* ===================== P5.F — rotas ===================== */
  console.log('\nP5.F — rotas');

  const freio = rotas.criarFreio(3, 60000);
  const permitidas = [freio('u1'), freio('u1'), freio('u1'), freio('u1')];
  conferir(
    'P5.F o freio corta na quarta busca do mesmo usuário',
    permitidas.join(',') === 'true,true,true,false',
    permitidas.join(',')
  );
  conferir('P5.F o freio é por usuário, não global', freio('u2') === true);

  const registrado = [];
  const r = rotas.criarRotas({ fontes, resumo, registrar: (t) => registrado.push(t) });
  conferir('P5.F o roteador monta', typeof r === 'function' || typeof r.handle === 'function');

  // Simula a chamada que a tela faz, sem subir servidor.
  const chamar = async (caminho, corpo, usuario) => {
    const req = { session: { usuario: usuario || { id: 1, papel: 'admin' } }, body: corpo };
    let codigo = 200;
    let dados = null;
    const res = {
      set: () => res,
      status: (c) => {
        codigo = c;
        return res;
      },
      json: (d) => {
        dados = d;
      },
    };
    const camada = r.stack.find(
      (c) => c.route && c.route.path === caminho && c.route.methods.post
    );
    await new Promise((resolver, rejeitar) => {
      camada.route.stack[0].handle(req, res, (e) => (e ? rejeitar(e) : resolver()));
      const esperar = setInterval(() => {
        if (dados !== null) {
          clearInterval(esperar);
          resolver();
        }
      }, 5);
    });
    return { codigo, dados };
  };

  const tipoRuim = await chamar('/busca', { tipo: 'proprietario', termo: 'qualquer' });
  conferir(
    'P5.F busca de proprietário por nome não existe como entrada',
    tipoRuim.codigo === 422,
    JSON.stringify(tipoRuim)
  );

  registrado.length = 0;
  const buscaOk = await chamar('/busca', { tipo: 'motorista', termo: '529.982.247-25' });
  conferir('P5.F a busca pela rota devolve o motorista', buscaOk.dados && buscaOk.dados.itens.length === 1);
  conferir(
    'P5.F o log registra tipo e quantidade, NUNCA o termo digitado',
    registrado.length === 1 &&
      /tipo=motorista/.test(registrado[0]) &&
      /resultados=1/.test(registrado[0]) &&
      !/529/.test(registrado[0]),
    registrado[0]
  );

  registrado.length = 0;
  const histRota = await chamar('/historico', { cpf: '52998224725' });
  conferir('P5.F o histórico pela rota responde', histRota.dados && histRota.dados.ok === true);
  conferir(
    'P5.F nem o log do histórico carrega o CPF',
    registrado.length === 1 && !/529982/.test(registrado[0]),
    registrado[0]
  );

  /* ============ P5.G — anotações de decisão e medidas (P5.8) ============ */
  console.log('\nP5.G — anotações e medidas');

  // Oferta de renovação: pesquisa vigente e NADA em andamento.
  const resumoFuturo = modResumo.criar({ estados, agora: () => new Date('2026-07-01T12:00:00Z') });
  const resumoPassado = modResumo.criar({ estados, agora: () => new Date('2028-01-01T12:00:00Z') });

  await db
    .prepare(
      `INSERT INTO pesquisa_brk (cpf, apto, data_pesquisa, data_validade)
       VALUES ('11144477735', true, '2026-06-01', '2027-06-01')
       ON CONFLICT (cpf) DO NOTHING`
    )
    .run();
  const comRenov2 = await resumoFuturo.historico({ cpf: '11144477735' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.G pesquisa vigente e nada em andamento: a tela oferece renovação',
    comRenov2.renovacao && comRenov2.renovacao.cabe === true &&
      typeof comRenov2.renovacao.diasRestantes === 'number',
    JSON.stringify(comRenov2.renovacao)
  );
  conferir(
    'P5.G a oferta diz a validade em dd/mm/aaaa, não em ISO',
    comRenov2.renovacao && /01\/06\/2027/.test(comRenov2.renovacao.texto),
    comRenov2.renovacao && comRenov2.renovacao.texto
  );
  const venceu = await resumoPassado.historico({ cpf: '11144477735' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.G pesquisa vencida NÃO vira oferta de renovação',
    !venceu.renovacao && venceu.pesquisa.vigente === false,
    JSON.stringify({ renovacao: venceu.renovacao, vigente: venceu.pesquisa.vigente })
  );
  const comAberta = await resumoFuturo.historico({ cpf: '52998224725' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.G havendo solicitação em andamento, o aviso vem no lugar da oferta',
    !comAberta.renovacao && comAberta.precisaConfirmar === true
  );

  // Anotações: a decisão vira evento de histórico com de === para.
  const anot1 = await anotacoes.registrar(
    { modulo: 'terceiro', solicitacaoId: sol1.id, estado: 'enviada', quem: 'Fulano Teste' },
    {
      duplicidade: { confirmou: true, abertas: [sol1.id] },
      renovacao: { recusou: true, motivo: 'Mudou de empresa.', pesquisaAte: '2027-06-01' },
    }
  );
  conferir('P5.G as duas decisões viram anotação', anot1.gravou === true && anot1.quantas === 2,
    JSON.stringify(anot1));

  const evs = await db
    .prepare(`SELECT de, para, motivo, origem, chave FROM evento_solicitacao
               WHERE solicitacao_id = ? AND de = para ORDER BY chave`)
    .all(sol1.id);
  conferir('P5.G anotação é de === para, e não transição falsa',
    evs.length === 2 && evs.every((e) => e.de === e.para && e.origem === 'humano'),
    JSON.stringify(evs));
  conferir('P5.G a justificativa da recusa fica escrita no histórico',
    evs.some((e) => /Mudou de empresa/.test(e.motivo || '')),
    JSON.stringify(evs.map((e) => e.motivo)));

  const anot2 = await anotacoes.registrar(
    { modulo: 'terceiro', solicitacaoId: sol1.id, estado: 'enviada', quem: 'Fulano Teste' },
    { duplicidade: { confirmou: true, abertas: [sol1.id] } }
  );
  const depois = await db
    .prepare('SELECT COUNT(*)::int AS n FROM evento_solicitacao WHERE solicitacao_id = ? AND de = para')
    .get(sol1.id);
  conferir('P5.G anotar duas vezes não duplica a linha', depois.n === 2,
    JSON.stringify({ anot2, n: depois.n }));

  const semNada = await anotacoes.registrar(
    { modulo: 'terceiro', solicitacaoId: sol1.id, estado: 'enviada' },
    null
  );
  conferir('P5.G sem decisão nenhuma, nada é gravado', semNada.gravou === false);

  // Medidas (P5.8).
  const medidas = modMedidas.criar({ db });
  const m = await medidas.tudo(fontes);
  conferir('P5.G as medidas contam as anotações pelo tipo',
    m.decisoes.disponivel === true && m.decisoes.duplicidadeConfirmada >= 1 &&
      m.decisoes.renovacaoRecusada >= 1,
    JSON.stringify(m.decisoes));
  conferir('P5.G as medidas dizem de quando são os dados de cada fonte',
    m.frescor.disponivel === true && m.frescor.fontes && m.frescor.fontes.motorista,
    JSON.stringify(m.frescor));
  conferir('P5.G nenhuma medida devolve nome, CPF ou placa',
    !/529982|11144477|CAV1A23|EXEMPLO DA SILVA/.test(JSON.stringify(m)),
    JSON.stringify(m).slice(0, 300));

  const temOrigem = m.origemDosValores.disponivel === true;
  conferir(
    temOrigem
      ? 'P5.G com a proposta 040 aplicada, a origem dos valores é medida'
      : 'P5.G SEM a proposta 040, a origem não vira zero: vira "indisponível" com motivo',
    temOrigem
      ? typeof m.origemDosValores.total === 'number'
      : m.origemDosValores.disponivel === false && !!m.origemDosValores.motivo,
    JSON.stringify(m.origemDosValores)
  );

  // E o "sem dado não é zero" provado de verdade: sem a tabela, indisponível.
  await db.prepare('ALTER TABLE proprietarios RENAME TO proprietarios_guardado').run();
  const semTabela = await medidas.grafias();
  await db.prepare('ALTER TABLE proprietarios_guardado RENAME TO proprietarios').run();
  conferir('P5.G estrutura ausente devolve "indisponível", NUNCA 0',
    semTabela.disponivel === false && /não existe/i.test(semTabela.motivo),
    JSON.stringify(semTabela));

  /* ====== P5.I — situação nas GRs e Datapar no formulário (bloco novo) ====== */
  console.log('\nP5.I — situação nas gerenciadoras e código do Datapar');

  // Fonte: a MESMA pesquisa_brk que alimenta a tela Pesquisa GR. O que se
  // testa aqui é que o resumo devolve a situação já classificada, com rótulo,
  // e que "nunca consultado" não some nem vira "tudo certo".
  const grVigente = await resumoFuturo.historico({ cpf: '11144477735' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.I o resumo traz o bloco gr com a BrasilRisk e as gerenciadoras sem integração',
    !!grVigente.gr && grVigente.gr.comIntegracao.length === 1 &&
      grVigente.gr.comIntegracao[0].id === 'brasilrisk' &&
      grVigente.gr.semIntegracao.length === 5 &&
      grVigente.gr.semIntegracao.includes('Shopee GR'),
    JSON.stringify(grVigente.gr)
  );
  conferir(
    'P5.I apto e longe de vencer: situação "Válida", com a data e os dias restantes',
    grVigente.gr.comIntegracao[0].situacao.id === 'valida' &&
      grVigente.gr.comIntegracao[0].situacao.rotulo === 'Válida' &&
      grVigente.gr.comIntegracao[0].validade === '2027-06-01' &&
      grVigente.gr.comIntegracao[0].diasRestantes > 0,
    JSON.stringify(grVigente.gr.comIntegracao[0])
  );

  const grVencida = await resumoPassado.historico({ cpf: '11144477735' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.I passada a validade, a mesma linha vira "Vencida" — e não some da tela',
    grVencida.gr.comIntegracao[0].situacao.id === 'vencida' &&
      grVencida.gr.comIntegracao[0].diasRestantes < 0,
    JSON.stringify(grVencida.gr.comIntegracao[0])
  );

  // CPF fictício que nunca foi à BRK: sem dado é SEM DADO.
  const grSemConsulta = await resumoFuturo.historico({ cpf: '39053344705' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.I CPF nunca consultado: "Sem consulta" com rótulo do serviço, nunca ausência nem "válida"',
    grSemConsulta.gr.comIntegracao[0].situacao.id === 'sem_dado' &&
      grSemConsulta.gr.comIntegracao[0].situacao.rotulo === 'Sem consulta' &&
      grSemConsulta.gr.comIntegracao[0].validade === null,
    JSON.stringify(grSemConsulta.gr.comIntegracao[0])
  );

  const grPlaca = await resumoFuturo.historico({ placa: 'CAV1A23' }, { usuario: { papel: 'admin' } });
  conferir(
    'P5.I por placa não há situação de GR: o bloco vem null, e não um quadro vazio',
    grPlaca.gr === null,
    JSON.stringify({ gr: grPlaca.gr })
  );

  const grSolicitante = await resumoFuturo.historico(
    { cpf: '11144477735' },
    { usuario: { papel: 'solicitante' } }
  );
  conferir(
    'P5.I quem só preenche formulário também vê a situação na GR (é o dado que evita o retrabalho)',
    !!grSolicitante.gr && grSolicitante.gr.comIntegracao[0].situacao.id === 'valida',
    JSON.stringify({ restrito: grSolicitante.restrito, gr: !!grSolicitante.gr })
  );

  /* ============ P5.H — cadastro por CPF (ID do Datapar) ============ */
  console.log('\nP5.H — cadastro por CPF (formalização automática)');

  const casou = await fontes.cadastroPorCpf('529.982.247-25');
  conferir(
    'P5.H CPF que já tem cadastro devolve o wr_id (ID do Datapar)',
    casou.achado === true && casou.wrId === '642' && casou.situacao === 'ATIVO' && casou.registrado === 'SIM',
    JSON.stringify(casou)
  );

  const casouDigitos = await fontes.cadastroPorCpf('52998224725');
  conferir(
    'P5.H casa igual com ou sem pontuação no CPF',
    casouDigitos.achado === true && casouDigitos.wrId === '642',
    JSON.stringify(casouDigitos)
  );

  const semCadastro = await fontes.cadastroPorCpf('00000000000');
  conferir(
    'P5.H CPF sem cadastro responde achado=false, não erro',
    semCadastro.achado === false && semCadastro.motivo === 'nao_encontrado',
    JSON.stringify(semCadastro)
  );

  const cpfCurto = await fontes.cadastroPorCpf('529');
  conferir(
    'P5.H CPF incompleto nem consulta: achado=false, motivo cpf_invalido',
    cpfCurto.achado === false && cpfCurto.motivo === 'cpf_invalido',
    JSON.stringify(cpfCurto)
  );

  await db.prepare('ALTER TABLE motoristas_wr RENAME TO motoristas_wr_guardado').run();
  fontes.esquecer();
  const semFonte = await fontes.cadastroPorCpf('52998224725');
  conferir(
    'P5.H sem o espelho de motoristas, o casamento fica quieto (fonte ausente), não estoura',
    semFonte.achado === false && semFonte.motivo === 'fonte_ausente' && semFonte.fonte === 'ausente',
    JSON.stringify(semFonte)
  );
  await db.prepare('ALTER TABLE motoristas_wr_guardado RENAME TO motoristas_wr').run();
  fontes.esquecer();

  /* ============================ fim ============================ */
  console.log(`\n${passou} PASS / ${falhou} FAIL`);
  await db.fechar();
  process.exit(falhou ? 1 : 0);
}

main().catch(async (e) => {
  console.error('ERRO FATAL:', e);
  try {
    await db.fechar();
  } catch (_) {
    /* fechando mesmo assim */
  }
  process.exit(1);
});
