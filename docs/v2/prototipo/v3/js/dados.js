/* ============================================================================
   DADOS FICTÍCIOS DE EXEMPLO — único arquivo de dados do protótipo.

   Nada aqui veio do banco. Nomes inventados, placas inventadas (todas começam
   com "EX"), CPFs e documentos já MASCARADOS na origem (não existe CPF inteiro
   neste arquivo). Datas relativas a um "hoje" fixo, para os estados ficarem
   estáveis em qualquer dia em que o protótipo for aberto.
   ========================================================================== */

window.DADOS = (function () {
  const HOJE = new Date('2026-12-08T10:30:00');
  const min = (m) => new Date(HOJE.getTime() - m * 60000).toISOString();
  const hora = (h) => min(h * 60);
  const dia = (d) => min(d * 1440);
  const data = (deslocDias) => {
    const d = new Date(HOJE.getTime() + deslocDias * 86400000);
    return d.toISOString().slice(0, 10);
  };

  // ---- Situações: as MESMAS do src/fluxo.js (a regra não muda) ----------
  const SITUACOES = {
    em_analise:        { rotulo: 'Em análise',        tom: 'info', etapa: 0 },
    aguardando_rdo:    { rotulo: 'Aguardando RDO',    tom: 'warn', etapa: 1 },
    reprovado_rdo:     { rotulo: 'Reprovado no RDO',  tom: 'err',  etapa: 1, fim: true },
    em_andamento:      { rotulo: 'Em andamento',      tom: 'info', etapa: 2 },
    pendente_shopee:   { rotulo: 'Pendente Shopee',   tom: 'warn', etapa: 2 },
    pendente_amazon:   { rotulo: 'Pendente Amazon',   tom: 'warn', etapa: 2 },
    aprovado:          { rotulo: 'Aprovado',          tom: 'ok',   etapa: 3, fim: true },
    reprovado:         { rotulo: 'Reprovado',         tom: 'err',  etapa: 3, fim: true },
    aprovado_em_parte: { rotulo: 'Aprovado em parte', tom: 'warn', etapa: 3, fim: true },
  };

  const TIPOS_PESQUISA = {
    completo: 'Completo', motorista: 'Motorista', veiculo: 'Veículo', carreta: 'Carreta', renovacao: 'Renovação',
  };

  // formularios / paineis: espelho de src/papeis.js ('*' = todos os módulos).
  // Quem só APROVA não preenche formulário, e é por isso que o Responsável não
  // vê o grupo "Formulários": a regra é a de hoje, não uma escolha do desenho.
  const USUARIOS = {
    admin: { nome: 'Ana Admin (exemplo)', papel: 'admin', rotulo: 'Administrador', formularios: '*', paineis: '*' },
    responsavel: { nome: 'Rafael Analista (exemplo)', papel: 'responsavel', rotulo: 'Responsável', formularios: [], paineis: '*' },
    responsavel_terceiro: { nome: 'Marina Analista (exemplo)', papel: 'responsavel_terceiro', rotulo: 'Responsável Terceiro', formularios: [], paineis: ['terceiro'] },
    solicitante: { nome: 'Carla Operações (exemplo)', papel: 'solicitante', rotulo: 'Solicitante', formularios: ['terceiro'], paineis: [] },
  };

  // Documento: estado = recebido | pendente | vencido | divergente
  const doc = (codigo, rotulo, estado, extra) => Object.assign({ codigo, rotulo, estado }, extra || {});

  const SOLICITACOES = [
    {
      id: 'T-1051', modulo: 'terceiro', origem: 'forms', tipoPesquisa: 'completo', novo: true,
      chegouEm: min(12), prioridade: 'normal', placas: 2,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Bruno Tavares Lemos', cpf: '•••.418.237-••', cpfChave: '418237', cnhCat: 'E', cnhValidade: data(410) },
      veiculo: { placa: 'EXA1B23', tipo: 'Cavalo' }, carreta: { placa: 'EXC4D56' },
      proprietario: { nome: 'Transportes Ipê Exemplo Ltda', doc: '••.512.880/0001-••', tipo: 'PJ' },
      clientes: ['MERCADO LIVRE', 'SHOPEE'], decisoes: {}, rdo: null, assumido: null,
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(410), arquivo: 'cnh-bruno.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(220), arquivo: 'crlv-exa1b23.pdf' }),
        doc('CRLV_CARRETA', 'CRLV da carreta', 'recebido', { validade: data(190), arquivo: 'crlv-exc4d56.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'residencia.pdf' }),
        doc('ANTT', 'ANTT', 'recebido', { validade: data(300), arquivo: 'antt.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(500), arquivo: 'cert-ds.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [{ em: min(12), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário' }],
    },
    {
      id: 'T-1050', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'completo', novo: true,
      chegouEm: min(34), prioridade: 'alta', placas: 1,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Marcelo Quintino Aragão', cpf: '•••.903.114-••', cpfChave: '903114', cnhCat: 'E', cnhValidade: data(700) },
      veiculo: { placa: 'EXB7F12', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Logística Serra Azul Exemplo', doc: '••.077.431/0001-••', tipo: 'PJ' },
      clientes: ['AMAZON'], decisoes: {}, rdo: null, assumido: null,
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(700), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(120), arquivo: 'crlv.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'residencia.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(90), arquivo: 'cert.pdf' }),
      ],
      blacklist: { bloqueado: true, comparou: true, motivo: 'Proprietário na Blacklist Jomed desde 14/03/2026 (exemplo): pendência contratual.' },
      historico: [
        { em: min(34), por: 'Diego Tráfego (exemplo)', acao: 'Solicitação enviada pelo Portal' },
        { em: min(34), por: 'Sistema', acao: 'Blacklist: documento do proprietário encontrado na lista' },
      ],
    },
    {
      id: 'T-1049', modulo: 'terceiro', origem: 'forms', tipoPesquisa: 'motorista',
      chegouEm: hora(2.5), prioridade: 'normal', placas: 0,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Joana Prates Vilela', cpf: '•••.226.540-••', cpfChave: '226540', cnhCat: 'D', cnhValidade: data(-18) },
      veiculo: null, carreta: null,
      proprietario: { nome: 'Joana Prates Vilela', doc: '•••.226.540-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE'], decisoes: {}, rdo: null,
      assumido: { por: 'Rafael Analista (exemplo)', em: hora(1.2) },
      correcao: 'Reenvie a CNH (vencida) e o certificado de Direção Segura (faltando).',
      documentos: [
        doc('CNH', 'CNH do condutor', 'vencido', { validade: data(-18), arquivo: 'cnh-joana.jpg' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'residencia.jpg' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'pendente'),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: hora(2.5), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário' },
        { em: hora(1.2), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: hora(1), por: 'Rafael Analista (exemplo)', acao: 'Pediu correção: reenviar CNH (vencida) e certificado de Direção Segura' },
      ],
    },
    {
      id: 'T-1048', modulo: 'terceiro', origem: 'forms', tipoPesquisa: 'completo',
      chegouEm: hora(5), prioridade: 'media', placas: 2,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Ricardo Neves Bastos', cpf: '•••.771.302-••', cpfChave: '771302', cnhCat: 'E', cnhValidade: data(260) },
      veiculo: { placa: 'EXD3K88', tipo: 'Cavalo' }, carreta: { placa: 'EXE9L01' },
      proprietario: { nome: 'RNB Cargas Exemplo ME', doc: '••.640.219/0001-••', tipo: 'PJ' },
      clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'],
      decisoes: { 'MERCADO LIVRE': { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: hora(1) } },
      rdo: { aprovado: true, por: 'Rafael Analista (exemplo)', em: hora(2) },
      assumido: { por: 'Rafael Analista (exemplo)', em: hora(3) },
      divergencias: [
        { campo: 'CPF', formulario: '•••.771.302-••', documento: '•••.771.320-••', doc: 'CNH' },
      ],
      documentos: [
        doc('CNH', 'CNH do condutor', 'divergente', { validade: data(260), arquivo: 'cnh-ricardo.pdf', lido: { cpf: '•••.771.320-••', nome: 'Ricardo Neves Bastos' } }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(150), arquivo: 'crlv.pdf' }),
        doc('CRLV_CARRETA', 'CRLV da carreta', 'recebido', { validade: data(150), arquivo: 'crlv-c.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'residencia.pdf' }),
        doc('ANTT', 'ANTT', 'recebido', { validade: data(80), arquivo: 'antt.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(25), arquivo: 'cert.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: hora(5), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário' },
        { em: hora(3), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: hora(2), por: 'Rafael Analista (exemplo)', acao: 'RDO aprovado' },
        { em: hora(1), por: 'Rafael Analista (exemplo)', acao: 'MERCADO LIVRE: aprovado' },
      ],
    },
    {
      id: 'T-1047', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'veiculo',
      chegouEm: hora(6), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.exemplo@empresa-exemplo.com' },
      condutor: null,
      veiculo: { placa: 'EXF2M34', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Frota Rio Claro Exemplo', doc: '••.300.118/0001-••', tipo: 'PJ' },
      clientes: ['SHOPEE'], decisoes: {}, rdo: null, assumido: null,
      duplicidade: [{ id: 'T-1044', motivo: 'Placa EXF2M34 já está em outra solicitação em aberto (T-1044)' }],
      documentos: [
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(330), arquivo: 'crlv.pdf' }),
        doc('ANTT', 'ANTT', 'recebido', { validade: data(330), arquivo: 'antt.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [{ em: hora(6), por: 'Diego Tráfego (exemplo)', acao: 'Solicitação enviada pelo Portal' }],
    },
    {
      id: 'T-1046', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'completo',
      chegouEm: hora(20), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Felipe Antunes Rocha', cpf: '•••.058.663-••', cpfChave: '058663', cnhCat: 'E', cnhValidade: data(900) },
      veiculo: { placa: 'EXG5N67', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Felipe Antunes Rocha', doc: '•••.058.663-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE', 'SHOPEE'],
      decisoes: { 'MERCADO LIVRE': { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: hora(15) } },
      rdo: { aprovado: true, por: 'Rafael Analista (exemplo)', em: hora(17) },
      assumido: { por: 'Rafael Analista (exemplo)', em: hora(18) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(900), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(200), arquivo: 'crlv.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(400), arquivo: 'cert.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: hora(20), por: 'Pedro Planejamento (exemplo)', acao: 'Solicitação enviada pelo Portal' },
        { em: hora(18), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: hora(17), por: 'Rafael Analista (exemplo)', acao: 'RDO aprovado' },
        { em: hora(15), por: 'Rafael Analista (exemplo)', acao: 'MERCADO LIVRE: aprovado' },
        { em: hora(15), por: 'Sistema', acao: 'Aguardando retorno da SHOPEE (espera externa de até 24 h)' },
      ],
    },
    {
      id: 'T-1045', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'renovacao', alvoRenovacao: 'veiculo',
      chegouEm: hora(26), prioridade: 'media', placas: 1,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.exemplo@empresa-exemplo.com' },
      condutor: null,
      veiculo: { placa: 'EXH8P90', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Transportes Ipê Exemplo Ltda', doc: '••.512.880/0001-••', tipo: 'PJ' },
      clientes: ['AMAZON'], decisoes: {}, rdo: null, assumido: null,
      documentos: [
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(240), arquivo: 'crlv.pdf' }),
        doc('ANTT', 'ANTT', 'pendente'),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [{ em: hora(26), por: 'Carla Operações (exemplo)', acao: 'Renovação aberta a partir do Controle de pesquisa' }],
    },
    {
      id: 'A-0312', modulo: 'agregado', origem: 'portal', tipoPesquisa: 'completo', novo: true,
      chegouEm: min(48), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Lucas Agregado (exemplo)', email: 'lucas.exemplo@email-exemplo.com' },
      condutor: { nome: 'Lucas Ferraz Duarte', cpf: '•••.645.019-••', cpfChave: '645019', cnhCat: 'E', cnhValidade: data(520) },
      veiculo: { placa: 'EXJ1Q23', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Lucas Ferraz Duarte', doc: '•••.645.019-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE', 'AMAZON'], decisoes: {}, rdo: null, assumido: null,
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(520), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(160), arquivo: 'crlv.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'pendente'),
        doc('CERT_ACIDENTE_RODOVIA', 'Curso de Acidente em Rodovia', 'recebido', { validade: data(12), arquivo: 'cert-ar.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [{ em: min(48), por: 'Lucas Agregado (exemplo)', acao: 'Solicitação enviada pelo Portal' }],
    },
    {
      id: 'A-0311', modulo: 'agregado', origem: 'portal', tipoPesquisa: 'completo',
      chegouEm: dia(3), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Tiago Agregado (exemplo)', email: 'tiago.exemplo@email-exemplo.com' },
      condutor: { nome: 'Tiago Moura Saldanha', cpf: '•••.380.776-••', cpfChave: '380776', cnhCat: 'E', cnhValidade: data(1000) },
      veiculo: { placa: 'EXK4R56', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Tiago Moura Saldanha', doc: '•••.380.776-••', tipo: 'PF' },
      clientes: ['SHOPEE'], decisoes: { _unica: { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: dia(2) } },
      rdo: { aprovado: true, por: 'Rafael Analista (exemplo)', em: dia(2.2) },
      assumido: { por: 'Rafael Analista (exemplo)', em: dia(2.5) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(1000), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(280), arquivo: 'crlv.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(600), arquivo: 'c1.pdf' }),
        doc('CERT_ACIDENTE_RODOVIA', 'Curso de Acidente em Rodovia', 'recebido', { validade: data(600), arquivo: 'c2.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: dia(3), por: 'Tiago Agregado (exemplo)', acao: 'Solicitação enviada pelo Portal' },
        { em: dia(2.5), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: dia(2.2), por: 'Rafael Analista (exemplo)', acao: 'RDO aprovado' },
        { em: dia(2), por: 'Rafael Analista (exemplo)', acao: 'Cadastro aprovado' },
      ],
    },
    {
      id: 'C-0208', modulo: 'candidato', origem: 'portal', tipoPesquisa: 'motorista',
      chegouEm: hora(4), prioridade: 'normal', placas: 0,
      solicitante: { nome: 'Helena Candidata (exemplo)', email: 'helena.exemplo@email-exemplo.com' },
      condutor: { nome: 'Helena Barros Siqueira', cpf: '•••.512.904-••', cpfChave: '512904', cnhCat: 'E', cnhValidade: data(340) },
      veiculo: null, carreta: null, proprietario: null,
      clientes: ['MERCADO LIVRE'], decisoes: {}, rdo: null,
      assumido: { por: 'Marina Analista (exemplo)', em: hora(3) },
      documentos: [
        doc('CNH', 'CNH', 'recebido', { validade: data(340), arquivo: 'cnh.pdf' }),
        doc('MOPP', 'MOPP', 'recebido', { validade: data(9), arquivo: 'mopp.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('FOTO_CONDUTOR_CNH', 'Foto segurando a CNH', 'recebido', { arquivo: 'foto.jpg' }),
      ],
      blacklist: { bloqueado: false, comparou: false },
      historico: [
        { em: hora(4), por: 'Helena Candidata (exemplo)', acao: 'Inscrição enviada pelo Portal' },
        { em: hora(3), por: 'Marina Analista (exemplo)', acao: 'Assumiu o atendimento' },
      ],
    },
    {
      id: 'C-0207', modulo: 'candidato', origem: 'portal', tipoPesquisa: 'motorista',
      chegouEm: hora(27), prioridade: 'alta', placas: 0,
      solicitante: { nome: 'Otávio Candidato (exemplo)', email: 'otavio.exemplo@email-exemplo.com' },
      condutor: { nome: 'Otávio Lins Pacheco', cpf: '•••.903.114-••', cpfChave: '903114', cnhCat: 'E', cnhValidade: data(600) },
      veiculo: null, carreta: null, proprietario: null,
      clientes: ['SHOPEE', 'AMAZON'], decisoes: {}, rdo: null,
      assumido: { por: 'Rafael Analista (exemplo)', em: hora(25) },
      duplicidade: [{ id: 'T-1050', motivo: 'CPF igual ao do condutor da T-1050 (nomes diferentes: confira)' }],
      documentos: [
        doc('CNH', 'CNH', 'recebido', { validade: data(600), arquivo: 'cnh.pdf' }),
        doc('MOPP', 'MOPP', 'pendente'),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('FOTO_CONDUTOR_CNH', 'Foto segurando a CNH', 'recebido', { arquivo: 'foto.jpg' }),
      ],
      blacklist: { bloqueado: false, comparou: false },
      historico: [
        { em: hora(27), por: 'Otávio Candidato (exemplo)', acao: 'Inscrição enviada pelo Portal' },
        { em: hora(25), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
      ],
    },
    {
      id: 'A-0310', modulo: 'agregado', origem: 'portal', tipoPesquisa: 'renovacao', alvoRenovacao: 'motorista',
      chegouEm: hora(9), prioridade: 'normal', placas: 0,
      solicitante: { nome: 'Lucas Agregado (exemplo)', email: 'lucas.exemplo@email-exemplo.com' },
      condutor: { nome: 'Sérgio Paiva Nogueira', cpf: '•••.127.455-••', cpfChave: '127455', cnhCat: 'E', cnhValidade: data(380) },
      veiculo: null, carreta: null,
      proprietario: { nome: 'Sérgio Paiva Nogueira', doc: '•••.127.455-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE'], decisoes: {}, rdo: null,
      assumido: { por: 'Rafael Analista (exemplo)', em: hora(8) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(380), arquivo: 'cnh.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(5), arquivo: 'c.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: hora(9), por: 'Lucas Agregado (exemplo)', acao: 'Renovação de pesquisa do motorista' },
        { em: hora(8), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
      ],
    },
    {
      id: 'T-1044', modulo: 'terceiro', origem: 'forms', tipoPesquisa: 'completo',
      chegouEm: dia(3.2), prioridade: 'normal', placas: 2,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Wagner Lopes Teixeira', cpf: '•••.884.210-••', cpfChave: '884210', cnhCat: 'E', cnhValidade: data(450) },
      veiculo: { placa: 'EXF2M34', tipo: 'Cavalo' }, carreta: { placa: 'EXL6S78' },
      proprietario: { nome: 'Frota Rio Claro Exemplo', doc: '••.300.118/0001-••', tipo: 'PJ' },
      clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'],
      decisoes: {
        'MERCADO LIVRE': { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: dia(3) },
        SHOPEE: { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: dia(2.9) },
      },
      rdo: { aprovado: true, por: 'Rafael Analista (exemplo)', em: dia(3.1) },
      assumido: { por: 'Rafael Analista (exemplo)', em: dia(3.15) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(450), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(330), arquivo: 'crlv.pdf' }),
        doc('CRLV_CARRETA', 'CRLV da carreta', 'recebido', { validade: data(330), arquivo: 'crlv-c.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('ANTT', 'ANTT', 'recebido', { validade: data(330), arquivo: 'antt.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(300), arquivo: 'c.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: false },
      historico: [
        { em: dia(3.2), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário' },
        { em: dia(3.15), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: dia(3.1), por: 'Rafael Analista (exemplo)', acao: 'RDO aprovado' },
        { em: dia(3), por: 'Rafael Analista (exemplo)', acao: 'MERCADO LIVRE: aprovado' },
        { em: dia(2.9), por: 'Rafael Analista (exemplo)', acao: 'SHOPEE: aprovado' },
        { em: dia(2.9), por: 'Sistema', acao: 'Aguardando AMAZON. Sem movimento há 2 dias.' },
      ],
    },
    {
      id: 'T-1043', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'completo',
      chegouEm: dia(1.5), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Gustavo Reis Amaral', cpf: '•••.330.651-••', cpfChave: '330651', cnhCat: 'E', cnhValidade: data(800) },
      veiculo: { placa: 'EXM3T90', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Gustavo Reis Amaral', doc: '•••.330.651-••', tipo: 'PF' },
      clientes: ['SHOPEE', 'AMAZON'],
      decisoes: {
        SHOPEE: { status: 'reprovado', obs: 'CRLV com restrição de licenciamento (exemplo).', por: 'Marina Analista (exemplo)', em: dia(1) },
        AMAZON: { status: 'reprovado', obs: 'CRLV com restrição de licenciamento (exemplo).', por: 'Marina Analista (exemplo)', em: dia(1) },
      },
      rdo: { aprovado: true, por: 'Marina Analista (exemplo)', em: dia(1.2) },
      assumido: { por: 'Marina Analista (exemplo)', em: dia(1.3) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(800), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(40), arquivo: 'crlv.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(200), arquivo: 'c.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: false },
      historico: [
        { em: dia(1.5), por: 'Diego Tráfego (exemplo)', acao: 'Solicitação enviada pelo Portal' },
        { em: dia(1.3), por: 'Marina Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: dia(1.2), por: 'Marina Analista (exemplo)', acao: 'RDO aprovado' },
        { em: dia(1), por: 'Marina Analista (exemplo)', acao: 'SHOPEE e AMAZON: reprovado. Motivo: CRLV com restrição de licenciamento (exemplo).' },
      ],
    },
    {
      id: 'T-1042', modulo: 'terceiro', origem: 'forms', tipoPesquisa: 'motorista',
      chegouEm: dia(2), prioridade: 'normal', placas: 0,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Caio Mendonça Prado', cpf: '•••.402.198-••', cpfChave: '402198', cnhCat: 'E', cnhValidade: data(300) },
      veiculo: null, carreta: null,
      proprietario: { nome: 'Caio Mendonça Prado', doc: '•••.402.198-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE'], decisoes: {},
      rdo: { aprovado: false, por: 'Rafael Analista (exemplo)', em: dia(1.8), obs: 'Pendência criminal no resultado da pesquisa (exemplo).' },
      assumido: { por: 'Rafael Analista (exemplo)', em: dia(1.9) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(300), arquivo: 'cnh.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('RESULTADO_RDO', 'Resultado da pesquisa RDO', 'recebido', { arquivo: 'rdo.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: dia(2), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário' },
        { em: dia(1.9), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: dia(1.8), por: 'Rafael Analista (exemplo)', acao: 'RDO reprovado. Motivo: pendência criminal no resultado da pesquisa (exemplo). Comprovante anexado.' },
      ],
    },
    {
      id: 'T-1041', modulo: 'terceiro', origem: 'portal', tipoPesquisa: 'completo',
      chegouEm: dia(4), prioridade: 'normal', placas: 1,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.exemplo@empresa-exemplo.com' },
      condutor: { nome: 'Eduardo Pires Fontana', cpf: '•••.219.384-••', cpfChave: '219384', cnhCat: 'E', cnhValidade: data(1200) },
      veiculo: { placa: 'EXN6U12', tipo: 'Cavalo' }, carreta: null,
      proprietario: { nome: 'Eduardo Pires Fontana', doc: '•••.219.384-••', tipo: 'PF' },
      clientes: ['MERCADO LIVRE'],
      decisoes: { 'MERCADO LIVRE': { status: 'aprovado', por: 'Rafael Analista (exemplo)', em: dia(3.7) } },
      rdo: { aprovado: true, por: 'Rafael Analista (exemplo)', em: dia(3.8) },
      assumido: { por: 'Rafael Analista (exemplo)', em: dia(3.9) },
      documentos: [
        doc('CNH', 'CNH do condutor', 'recebido', { validade: data(1200), arquivo: 'cnh.pdf' }),
        doc('CRLV_CAVALO', 'CRLV do cavalo', 'recebido', { validade: data(250), arquivo: 'crlv.pdf' }),
        doc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'recebido', { arquivo: 'res.pdf' }),
        doc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'recebido', { validade: data(600), arquivo: 'c.pdf' }),
      ],
      blacklist: { bloqueado: false, comparou: true },
      historico: [
        { em: dia(4), por: 'Carla Operações (exemplo)', acao: 'Solicitação enviada pelo Portal' },
        { em: dia(3.9), por: 'Rafael Analista (exemplo)', acao: 'Assumiu o atendimento' },
        { em: dia(3.8), por: 'Rafael Analista (exemplo)', acao: 'RDO aprovado' },
        { em: dia(3.7), por: 'Rafael Analista (exemplo)', acao: 'MERCADO LIVRE: aprovado' },
      ],
    },
  ];

  // ---- Módulos (formulários) -----------------------------------------------
  // Espelho de src/modulos.js: cada módulo é um FORMULÁRIO com tabela, painel
  // de acompanhamento, fluxo e permissões próprios. O menu sai daqui, como
  // hoje: um item para preencher o formulário e um para o painel dele.
  // cfgDoc: espelho de cfg_documentos (código, rótulo, obrigatório, escopo e
  // "condicionado a"). É a construção de cada formulário, editável hoje em
  // /admin/formulario.
  const cfgDoc = (codigo, rotulo, escopo, obrigatorio, extra) => Object.assign({ codigo, rotulo, escopo, obrigatorio: obrigatorio !== false, temValidade: /CNH|CRLV|ANTT|CERT_|MOPP/.test(codigo) }, extra || {});
  const MODULOS = [
    { slug: 'terceiro', rotulo: 'Cadastro Terceiro', rotuloCurto: 'Terceiro', icone: 'local_shipping', iconePainel: 'monitoring',
      descricao: 'Cadastro de condutores, veículos e proprietários terceirizados.', view: 'views/cadastro.html', viewPainel: 'views/responsavel.html',
      decidePorCliente: true, temRdo: true, temTestePratico: false, apiPropria: true, dominioExigido: 'jomedlog.com.br',
      operacoes: 'Todas as operações ativas da configuração', tabela: 'solicitacoes',
      docs: [
        cfgDoc('CNH', 'CNH do condutor', 'motorista'),
        cfgDoc('CRLV_CAVALO', 'CRLV do cavalo', 'veiculo'),
        cfgDoc('CRLV_CARRETA', 'CRLV da carreta', 'carreta', true, { condicionadoA: 'placa_carreta' }),
        cfgDoc('ANTT', 'ANTT', 'veiculo'),
        cfgDoc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'motorista'),
        cfgDoc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'motorista'),
      ] },
    { slug: 'agregado', rotulo: 'Cadastro Agregado', rotuloCurto: 'Agregado', icone: 'groups', iconePainel: 'query_stats',
      descricao: 'Cadastro de agregados. Campos específicos a definir.', view: 'views/modulo-formulario.html', viewPainel: 'views/modulo-painel.html',
      decidePorCliente: false, temRdo: true, temTestePratico: false, apiPropria: false, dominioExigido: null,
      operacoes: 'Mercado Livre, Shopee e Amazon (ao menos um)', tabela: 'solicitacoes_agregado',
      docs: [
        cfgDoc('CNH', 'CNH do condutor', 'motorista'),
        cfgDoc('CRLV_CAVALO', 'CRLV do cavalo', 'veiculo'),
        cfgDoc('CRLV_CARRETA', 'CRLV da carreta', 'carreta', true, { condicionadoA: 'placa_carreta' }),
        cfgDoc('CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'motorista'),
        cfgDoc('CERT_ACIDENTE_RODOVIA', 'Curso de Acidente em Rodovia', 'motorista'),
        cfgDoc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência do motorista', 'motorista'),
      ] },
    { slug: 'candidato', rotulo: 'Cadastro Candidato', rotuloCurto: 'Candidato', icone: 'person', iconePainel: 'leaderboard',
      descricao: 'Candidatos interessados em trabalhar na empresa.', view: 'views/modulo-formulario.html', viewPainel: 'views/modulo-painel.html',
      decidePorCliente: false, temRdo: true, temTestePratico: true, apiPropria: false, dominioExigido: null,
      operacoes: 'Os mesmos clientes do terceiro, menos a JOMED', tabela: 'solicitacoes_candidato',
      docs: [
        cfgDoc('CNH', 'CNH', 'motorista'),
        cfgDoc('MOPP', 'MOPP', 'motorista'),
        cfgDoc('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'motorista'),
        cfgDoc('FOTO_CONDUTOR_CNH', 'Foto segurando a CNH', 'motorista'),
      ] },
  ];

  // ---- Controle de pesquisa: validade POR GERENCIADORA (GR) ----------------
  // Retorno da V1: a validade é da GR, não do cliente (Mercado Livre usa a
  // Brasil Risk). A renovação é feita DENTRO da GR; o sistema só lista as
  // datas e aponta o que vai vencer.
  //
  // Fontes: Frota e Agregado chegam por robôs (a ligar); Terceiro sai das
  // solicitações do Forms que já existem.
  //
  // A VALIDADE VEM DA API DE CADA GR (integração futura). Enquanto a API não
  // existe, a data NÃO é calculada por prazo: fica em branco, como "sem dado".
  // "api: false" = ainda não ligada. Quando ligar, basta virar true.
  const GERENCIADORAS = [
    { id: 'BRK', nome: 'Brasil Risk', sigla: 'BRK', clientes: ['MERCADO LIVRE', 'AMAZON'], confirmado: true, api: false },
    { id: 'OPENTECH', nome: 'OpenTech', sigla: 'OpenTech', clientes: ['SHOPEE'], confirmado: true, api: false },
  ];

  /* O casamento cliente → gerenciadora é CONFIGURAÇÃO, não código: no sistema
     ele moraria junto das operações (cfg_operacoes), na tela de configurar
     formulário. Aqui, a tela "Clientes e gerenciadoras" grava a escolha em
     localStorage e esta leitura a aplica — é o que torna o protótipo honesto
     quanto a quem manda nessa informação. */
  try {
    const salvo = JSON.parse(localStorage.getItem('cv2.clienteGr') || 'null');
    if (salvo && typeof salvo === 'object') {
      GERENCIADORAS.forEach((g) => { g.clientes = []; });
      Object.entries(salvo).forEach(([cliente, grId]) => {
        const g = GERENCIADORAS.find((x) => x.id === grId);
        if (g && !g.clientes.includes(cliente)) g.clientes.push(cliente);
      });
    }
  } catch (e) { /* configuração ilegível: fica o padrão acima */ }
  const VINCULOS = {
    frota: { rotulo: 'Frota', fonte: 'robo', fonteTxt: 'Robô novo (a ligar)', ajuda: 'Motoristas e veículos próprios. Dados virão de um robô novo.' },
    agregado: { rotulo: 'Agregado', fonte: 'robo', fonteTxt: 'Robô (a ligar)', ajuda: 'Dados virão por robô.' },
    terceiro: { rotulo: 'Terceiro', fonte: 'formulario', fonteTxt: 'Solicitações do Forms (já existem)', ajuda: 'Sai das solicitações que já chegaram pelo Forms. A data de validade, porém, é a que a GR informar pela API.' },
  };

  const ROBO = 'Robô (a ligar)';
  // Registro de uma GR: realizada há X dias, vence em Y dias.
  const reg = (realizadaDias, venceDias, fonte, por, extra) =>
    Object.assign({ realizada: data(-realizadaDias), validade: data(venceDias), fonte, por: por || (fonte === 'robo' ? ROBO : 'Rafael Analista (exemplo)'), em: dia(Math.min(realizadaDias, 1) || 0.3) }, extra || {});
  const C_ = (id, tipo, item, vinculo, clientes, gr, extra) => Object.assign({ id, tipo, item, vinculo, clientes, gr: gr || {} }, extra || {});

  const CONTROLE = [
    // ---- Motoristas: Frota (robô novo)
    C_('M01', 'motorista', 'Anderson Faria Leme', 'frota', ['MERCADO LIVRE', 'SHOPEE'], { BRK: reg(155, 210, 'robo'), OPENTECH: reg(347, 18, 'robo') }, { cpf: '•••.311.090-••' }),
    C_('M02', 'motorista', 'Cláudio Rebouças Lima', 'frota', ['MERCADO LIVRE'], { BRK: reg(371, -6, 'robo') }, { cpf: '•••.702.551-••' }),
    C_('M03', 'motorista', 'Denise Moura Castro', 'frota', ['MERCADO LIVRE', 'AMAZON'], { BRK: reg(65, 300, 'robo'), OPENTECH: reg(361, 4, 'robo') }, { cpf: '•••.180.336-••' }),
    C_('M04', 'motorista', 'Everton Pazini Rosa', 'frota', ['SHOPEE'], { OPENTECH: reg(320, 45, 'robo') }, { cpf: '•••.945.207-••' }),
    C_('M05', 'motorista', 'Fábio Quintela Dias', 'frota', ['MERCADO LIVRE'], { BRK: reg(354, 11, 'robo') }, { cpf: '•••.563.812-••' }),
    C_('M06', 'motorista', 'Gilberto Sá Monteiro', 'frota', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(215, 150, 'robo') }, { cpf: '•••.027.649-••' }),
    // ---- Motoristas: Agregado (robô)
    C_('M07', 'motorista', 'Lucas Ferraz Duarte', 'agregado', ['MERCADO LIVRE', 'AMAZON'], { BRK: reg(337, 28, 'robo'), OPENTECH: reg(165, 200, 'robo') }, { cpf: '•••.645.019-••' }),
    C_('M08', 'motorista', 'Tiago Moura Saldanha', 'agregado', ['SHOPEE'], {
      OPENTECH: reg(200, 165, 'manual', 'Rafael Analista (exemplo)', {
        conflito: true, lido: data(14),
        historico: [
          { em: dia(0.2), por: ROBO, fonte: 'robo', valor: 'Validade ' + data(14), acao: 'Leu valor DIFERENTE do gravado: aguardando confirmação' },
          { em: dia(200), por: 'Rafael Analista (exemplo)', fonte: 'manual', valor: 'Validade ' + data(165), acao: 'Lançou a validade após renovar na OpenTech' },
        ],
      }),
    }, { cpf: '•••.380.776-••' }),
    C_('M09', 'motorista', 'Sérgio Paiva Nogueira', 'agregado', ['MERCADO LIVRE'], { BRK: reg(360, 5, 'robo') }, { cpf: '•••.127.455-••' }),
    C_('M10', 'motorista', 'Márcia Teles Vidal', 'agregado', ['MERCADO LIVRE', 'SHOPEE'], { BRK: reg(385, -20, 'robo'), OPENTECH: reg(275, 90, 'robo') }, { cpf: '•••.834.172-••' }),
    // ---- Motoristas: Terceiro (Forms)
    C_('M11', 'motorista', 'Ricardo Neves Bastos', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(0.1, 365, 'formulario', 'Forms · T-1048') }, { cpf: '•••.771.302-••' }),
    C_('M12', 'motorista', 'Felipe Antunes Rocha', 'terceiro', ['MERCADO LIVRE', 'SHOPEE'], { BRK: reg(342, 23, 'formulario', 'Forms · T-0981'), OPENTECH: reg(342, 23, 'manual', 'Marina Analista (exemplo)') }, { cpf: '•••.058.663-••' }),
    C_('M13', 'motorista', 'Wagner Lopes Teixeira', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(3, 362, 'formulario', 'Forms · T-1044'), OPENTECH: reg(3, 362, 'formulario', 'Forms · T-1044') }, { cpf: '•••.884.210-••' }),
    C_('M14', 'motorista', 'Eduardo Pires Fontana', 'terceiro', ['MERCADO LIVRE'], { BRK: reg(4, 361, 'formulario', 'Forms · T-1041') }, { cpf: '•••.219.384-••' }),
    C_('M15', 'motorista', 'Gustavo Reis Amaral', 'terceiro', ['SHOPEE', 'AMAZON'], { OPENTECH: reg(375, -10, 'formulario', 'Forms · T-0902') }, { cpf: '•••.330.651-••' }),
    C_('M16', 'motorista', 'Joana Prates Vilela', 'terceiro', ['MERCADO LIVRE'], { BRK: reg(400, -35, 'formulario', 'Forms · T-0877') }, { cpf: '•••.226.540-••' }),
    C_('M17', 'motorista', 'Bruno Tavares Lemos', 'terceiro', ['MERCADO LIVRE', 'SHOPEE'], {}, { cpf: '•••.418.237-••' }),

    // ---- Veículos
    C_('V01', 'veiculo', 'EXF1R01', 'frota', ['MERCADO LIVRE'], { BRK: reg(265, 100, 'robo') }),
    C_('V02', 'veiculo', 'EXF1R02', 'frota', ['MERCADO LIVRE', 'SHOPEE'], { BRK: reg(356, 9, 'robo'), OPENTECH: reg(305, 60, 'robo') }),
    C_('V03', 'veiculo', 'EXF1R03', 'frota', ['AMAZON'], { OPENTECH: reg(368, -3, 'robo') }),
    C_('V04', 'veiculo', 'EXJ1Q23', 'agregado', ['MERCADO LIVRE', 'AMAZON'], { BRK: reg(215, 150, 'robo'), OPENTECH: reg(353, 12, 'robo') }),
    C_('V05', 'veiculo', 'EXK4R56', 'agregado', ['SHOPEE'], { OPENTECH: reg(338, 27, 'robo') }),
    C_('V06', 'veiculo', 'EXD3K88', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(0.1, 365, 'formulario', 'Forms · T-1048') }),
    C_('V07', 'veiculo', 'EXF2M34', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(355, 10, 'formulario', 'Forms · T-0965'), OPENTECH: reg(355, 10, 'formulario', 'Forms · T-0965') }),
    C_('V08', 'veiculo', 'EXH8P90', 'terceiro', ['AMAZON'], { OPENTECH: reg(380, -15, 'formulario', 'Forms · T-0890') }),
    C_('V09', 'veiculo', 'EXM3T90', 'terceiro', ['SHOPEE', 'AMAZON'], { OPENTECH: reg(420, -55, 'formulario', 'Forms · T-0851') }),
    C_('V10', 'veiculo', 'EXN6U12', 'terceiro', ['MERCADO LIVRE'], { BRK: reg(4, 361, 'formulario', 'Forms · T-1041') }),
    C_('V11', 'veiculo', 'EXA1B23', 'terceiro', ['MERCADO LIVRE', 'SHOPEE'], {}),

    // ---- Carretas
    C_('K01', 'carreta', 'EXF2C01', 'frota', ['MERCADO LIVRE'], { BRK: reg(165, 200, 'robo') }),
    C_('K02', 'carreta', 'EXF2C02', 'frota', ['SHOPEE'], { OPENTECH: reg(359, 6, 'robo') }),
    C_('K03', 'carreta', 'EXJ9C10', 'agregado', ['MERCADO LIVRE'], { BRK: reg(377, -12, 'robo') }),
    C_('K04', 'carreta', 'EXE9L01', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(0.1, 365, 'formulario', 'Forms · T-1048') }),
    C_('K05', 'carreta', 'EXL6S78', 'terceiro', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], { BRK: reg(359, 6, 'formulario', 'Forms · T-1044'), OPENTECH: reg(359, 6, 'formulario', 'Forms · T-1044') }),
    C_('K06', 'carreta', 'EXP2V45', 'terceiro', ['AMAZON'], { OPENTECH: reg(390, -25, 'formulario', 'Forms · T-0862') }),
    C_('K07', 'carreta', 'EXC4D56', 'terceiro', ['MERCADO LIVRE', 'SHOPEE'], {}),
  ];

  /** GRs exigidas para um item: as que atendem algum cliente dele. */
  const grsExigidas = (c) => GERENCIADORAS.filter((g) => g.clientes.some((cl) => c.clientes.includes(cl))).map((g) => g.id);

  /* Coerência: um item só pode ter registro das gerenciadoras que atendem os
     SEUS clientes. Sem esta passagem, mudar o casamento cliente↔GR (que é
     configurável) deixaria para trás registros órfãos — foi o que fez a janela
     mostrar "OpenTech" num cadastro que é só da Amazon. Registro órfão é
     reaproveitado por uma GR exigida que esteja sem dado; o que sobrar, cai. */
  CONTROLE.forEach((c) => {
    const exigidas = grsExigidas(c);
    const limpo = {};
    exigidas.forEach((g) => { if (c.gr[g]) limpo[g] = c.gr[g]; });
    const orfaos = Object.keys(c.gr).filter((g) => !exigidas.includes(g)).map((g) => c.gr[g]);
    exigidas.filter((g) => !limpo[g]).forEach((g) => { if (orfaos.length) limpo[g] = orfaos.shift(); });
    c.gr = limpo;
  });

  // Visão "plana" (item × GR) usada pela pré-análise e pelos contadores.
  const PESQUISAS = [];
  CONTROLE.forEach((c) => {
    const ids = new Set([...grsExigidas(c), ...Object.keys(c.gr)]);
    ids.forEach((g) => {
      const r = c.gr[g];
      PESQUISAS.push({ id: c.id + '-' + g, controle: c.id, tipo: c.tipo, item: c.item, vinculo: c.vinculo, gr: g, ultima: r ? r.realizada : null, validade: r ? r.validade : null, registro: r || null });
    });
  });

  // ---- Treinamentos -------------------------------------------------------
  // Catálogo: os CERT_* e o MOPP JÁ são tipos de documento (cfg_documentos).
  // Os itens marcados "novo" ainda não existem e seriam acrescentados.
  const CATALOGO = [
    { codigo: 'CERT_DIRECAO_SEGURA', nome: 'Direção Segura', validadeMeses: 24, obrigatorioPara: 'Terceiro (Mercado Livre, Shopee, Amazon) e Agregado', existe: true },
    { codigo: 'CERT_ACIDENTE_RODOVIA', nome: 'Acidente em Rodovia', validadeMeses: 24, obrigatorioPara: 'Agregado', existe: true },
    { codigo: 'MOPP', nome: 'MOPP (produtos perigosos)', validadeMeses: 60, obrigatorioPara: 'Candidato', existe: true },
    { codigo: 'CERT_INTEGRACAO', nome: 'Integração de segurança', validadeMeses: 12, obrigatorioPara: 'Internos (exemplo de item novo)', existe: false },
    { codigo: 'CERT_PRIMEIROS_SOCORROS', nome: 'Primeiros socorros', validadeMeses: 24, obrigatorioPara: 'Opcional', existe: false },
  ];

  const PESSOAS = [
    { id: 'p1', nome: 'Bruno Tavares Lemos', tipo: 'motorista', vinculo: 'Terceiro', exige: ['CERT_DIRECAO_SEGURA'] },
    { id: 'p2', nome: 'Ricardo Neves Bastos', tipo: 'motorista', vinculo: 'Terceiro', exige: ['CERT_DIRECAO_SEGURA'] },
    { id: 'p3', nome: 'Joana Prates Vilela', tipo: 'motorista', vinculo: 'Terceiro', exige: ['CERT_DIRECAO_SEGURA'] },
    { id: 'p4', nome: 'Lucas Ferraz Duarte', tipo: 'motorista', vinculo: 'Agregado', exige: ['CERT_DIRECAO_SEGURA', 'CERT_ACIDENTE_RODOVIA'] },
    { id: 'p5', nome: 'Tiago Moura Saldanha', tipo: 'motorista', vinculo: 'Agregado', exige: ['CERT_DIRECAO_SEGURA', 'CERT_ACIDENTE_RODOVIA'] },
    { id: 'p6', nome: 'Sérgio Paiva Nogueira', tipo: 'motorista', vinculo: 'Agregado', exige: ['CERT_DIRECAO_SEGURA', 'CERT_ACIDENTE_RODOVIA'] },
    { id: 'p7', nome: 'Helena Barros Siqueira', tipo: 'motorista', vinculo: 'Candidato', exige: ['MOPP'] },
    { id: 'p8', nome: 'Otávio Lins Pacheco', tipo: 'motorista', vinculo: 'Candidato', exige: ['MOPP'] },
    { id: 'p9', nome: 'Felipe Antunes Rocha', tipo: 'motorista', vinculo: 'Terceiro', exige: ['CERT_DIRECAO_SEGURA'] },
    { id: 'p10', nome: 'Wagner Lopes Teixeira', tipo: 'motorista', vinculo: 'Terceiro', exige: ['CERT_DIRECAO_SEGURA'] },
    { id: 'p11', nome: 'Marina Analista (exemplo)', tipo: 'interno', vinculo: 'Interno · Tráfego', exige: ['CERT_INTEGRACAO'] },
    { id: 'p12', nome: 'Rafael Analista (exemplo)', tipo: 'interno', vinculo: 'Interno · Tráfego', exige: ['CERT_INTEGRACAO'] },
    { id: 'p13', nome: 'Paula Monitoramento (exemplo)', tipo: 'interno', vinculo: 'Interno · Monitoramento', exige: ['CERT_INTEGRACAO'] },
  ];

  // realizado, validade, anexo, origem do registro
  const R = (pessoa, codigo, realizadoDias, validadeDias, extra) =>
    Object.assign({ pessoa, codigo, realizado: realizadoDias == null ? null : data(-realizadoDias), validade: validadeDias == null ? null : data(validadeDias), anexo: true, origem: 'documentos' }, extra || {});

  const CERTIFICADOS = [
    R('p1', 'CERT_DIRECAO_SEGURA', 230, 500),
    R('p2', 'CERT_DIRECAO_SEGURA', 705, 25),
    R('p4', 'CERT_ACIDENTE_RODOVIA', 718, 12),
    R('p5', 'CERT_DIRECAO_SEGURA', 130, 600),
    R('p5', 'CERT_ACIDENTE_RODOVIA', 130, 600),
    R('p6', 'CERT_DIRECAO_SEGURA', 725, 5),
    R('p6', 'CERT_ACIDENTE_RODOVIA', 400, 330),
    R('p7', 'MOPP', 1816, 9),
    R('p9', 'CERT_DIRECAO_SEGURA', 330, 400),
    R('p10', 'CERT_DIRECAO_SEGURA', 430, 300),
    R('p3', 'CERT_DIRECAO_SEGURA', 760, -30),
    R('p11', 'CERT_INTEGRACAO', 300, 65, { origem: 'manual' }),
    R('p12', 'CERT_INTEGRACAO', 380, -15, { origem: 'manual' }),
    R('p13', 'CERT_INTEGRACAO', 351, 14, { origem: 'importacao', anexo: false }),
    R('p12', 'CERT_PRIMEIROS_SOCORROS', 200, 530, { origem: 'manual' }),
  ];
  // Sem certificado: p4 (Direção Segura), p8 (MOPP) — calculado pela regra "exige".

  return { HOJE, SITUACOES, TIPOS_PESQUISA, USUARIOS, MODULOS, SOLICITACOES, PESQUISAS, GERENCIADORAS, VINCULOS, CONTROLE, grsExigidas, CATALOGO, PESSOAS, CERTIFICADOS, data, min };
})();
