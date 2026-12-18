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

  const USUARIOS = {
    admin: { nome: 'Ana Admin (exemplo)', papel: 'admin', rotulo: 'Administrador' },
    responsavel: { nome: 'Rafael Analista (exemplo)', papel: 'responsavel', rotulo: 'Responsável' },
    solicitante: { nome: 'Carla Operações (exemplo)', papel: 'solicitante', rotulo: 'Solicitante' },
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

  // ---- Pesquisas (Controle de pesquisa) ----------------------------------
  // Suposição a validar (D2): validade padrão de 12 meses, configurável por
  // cliente. "Vence em breve" = 30 dias ou menos.
  const P = (id, tipo, item, extra) => Object.assign({ id, tipo, item }, extra);
  const orig = (fonte, por, emDias, valor, hist) => ({ fonte, por, em: dia(emDias), valorLido: valor, historico: hist || [] });

  const PESQUISAS = [
    P('P-01', 'motorista', 'Bruno Tavares Lemos', { cpf: '•••.418.237-••', cliente: null, ultima: null, validade: null, origem: null }),
    P('P-02', 'motorista', 'Ricardo Neves Bastos', { cpf: '•••.771.302-••', cliente: 'MERCADO LIVRE', ultima: data(-30), validade: data(335), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 0.1, 'Aprovado, válido até ' + data(335)) }),
    P('P-03', 'motorista', 'Felipe Antunes Rocha', { cpf: '•••.058.663-••', cliente: 'SHOPEE', ultima: data(-342), validade: data(23), resultado: 'aprovado', origem: orig('robo', 'Robô da gerenciadora (futuro)', 1, 'Validade ' + data(23), [
      { em: dia(1), por: 'Robô da gerenciadora (futuro)', fonte: 'robo', valor: 'Validade ' + data(23), acao: 'Confirmou o mesmo valor' },
      { em: dia(342), por: 'Marina Analista (exemplo)', fonte: 'manual', valor: 'Validade ' + data(23), acao: 'Lançou a pesquisa' },
    ]) }),
    P('P-04', 'motorista', 'Sérgio Paiva Nogueira', { cpf: '•••.127.455-••', cliente: 'MERCADO LIVRE', ultima: data(-360), validade: data(5), resultado: 'aprovado', emRenovacao: 'A-0310', origem: orig('formulario', 'Lucas Agregado (exemplo)', 0.4, 'Renovação solicitada') }),
    P('P-05', 'motorista', 'Joana Prates Vilela', { cpf: '•••.226.540-••', cliente: 'MERCADO LIVRE', ultima: data(-400), validade: data(-35), resultado: 'aprovado', origem: orig('manual', 'Marina Analista (exemplo)', 400, 'Validade ' + data(-35)) }),
    P('P-06', 'motorista', 'Wagner Lopes Teixeira', { cpf: '•••.884.210-••', cliente: 'AMAZON', ultima: data(-3), validade: data(362), resultado: 'aprovado', origem: orig('api', 'API da gerenciadora (futuro)', 3, 'Aprovado · ' + data(362)) }),
    P('P-07', 'motorista', 'Eduardo Pires Fontana', { cpf: '•••.219.384-••', cliente: 'MERCADO LIVRE', ultima: data(-4), validade: data(361), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 4, 'Validade ' + data(361)) }),
    P('P-08', 'motorista', 'Tiago Moura Saldanha', { cpf: '•••.380.776-••', cliente: 'SHOPEE', ultima: data(-200), validade: data(165), resultado: 'aprovado', conflito: true, origem: orig('robo', 'Robô da gerenciadora (futuro)', 0.2, 'Validade ' + data(14), [
      { em: dia(0.2), por: 'Robô da gerenciadora (futuro)', fonte: 'robo', valor: 'Validade ' + data(14), acao: 'Leu valor DIFERENTE do gravado: aguardando confirmação' },
      { em: dia(200), por: 'Rafael Analista (exemplo)', fonte: 'manual', valor: 'Validade ' + data(165), acao: 'Lançou a pesquisa' },
    ]) }),
    P('P-09', 'motorista', 'Caio Mendonça Prado', { cpf: '•••.402.198-••', cliente: 'MERCADO LIVRE', ultima: data(-2), validade: null, resultado: 'reprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 1.8, 'Reprovado no RDO') }),
    P('P-10', 'motorista', 'Helena Barros Siqueira', { cpf: '•••.512.904-••', cliente: null, ultima: null, validade: null, origem: null }),
    P('P-11', 'motorista', 'Gustavo Reis Amaral', { cpf: '•••.330.651-••', cliente: 'SHOPEE', ultima: data(-375), validade: data(-10), resultado: 'aprovado', origem: orig('manual', 'Marina Analista (exemplo)', 375, 'Validade ' + data(-10)) }),
    P('P-12', 'veiculo', 'EXA1B23', { cliente: null, ultima: null, validade: null, origem: null }),
    P('P-13', 'veiculo', 'EXD3K88', { cliente: 'MERCADO LIVRE', ultima: data(-30), validade: data(335), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 0.1, 'Validade ' + data(335)) }),
    P('P-14', 'veiculo', 'EXF2M34', { cliente: 'SHOPEE', ultima: data(-355), validade: data(10), resultado: 'aprovado', origem: orig('api', 'API da gerenciadora (futuro)', 0.5, 'Validade ' + data(10)) }),
    P('P-15', 'veiculo', 'EXH8P90', { cliente: 'AMAZON', ultima: data(-380), validade: data(-15), resultado: 'aprovado', emRenovacao: 'T-1045', origem: orig('formulario', 'Carla Operações (exemplo)', 1.1, 'Renovação solicitada') }),
    P('P-16', 'veiculo', 'EXG5N67', { cliente: 'MERCADO LIVRE', ultima: data(-20), validade: data(345), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 20, 'Validade ' + data(345)) }),
    P('P-17', 'veiculo', 'EXK4R56', { cliente: 'SHOPEE', ultima: data(-338), validade: data(27), resultado: 'aprovado', origem: orig('robo', 'Robô da gerenciadora (futuro)', 2, 'Validade ' + data(27)) }),
    P('P-18', 'veiculo', 'EXN6U12', { cliente: 'MERCADO LIVRE', ultima: data(-4), validade: data(361), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 4, 'Validade ' + data(361)) }),
    P('P-19', 'veiculo', 'EXM3T90', { cliente: 'AMAZON', ultima: data(-420), validade: data(-55), resultado: 'aprovado', origem: orig('manual', 'Marina Analista (exemplo)', 420, 'Validade ' + data(-55)) }),
    P('P-20', 'carreta', 'EXC4D56', { cliente: null, ultima: null, validade: null, origem: null }),
    P('P-21', 'carreta', 'EXE9L01', { cliente: 'MERCADO LIVRE', ultima: data(-30), validade: data(335), resultado: 'aprovado', origem: orig('manual', 'Rafael Analista (exemplo)', 0.1, 'Validade ' + data(335)) }),
    P('P-22', 'carreta', 'EXL6S78', { cliente: 'SHOPEE', ultima: data(-359), validade: data(6), resultado: 'aprovado', origem: orig('robo', 'Robô da gerenciadora (futuro)', 0.3, 'Validade ' + data(6)) }),
    P('P-23', 'carreta', 'EXP2V45', { cliente: 'AMAZON', ultima: data(-390), validade: data(-25), resultado: 'aprovado', origem: orig('manual', 'Marina Analista (exemplo)', 390, 'Validade ' + data(-25)) }),
    P('P-24', 'carreta', 'EXQ8W67', { cliente: 'MERCADO LIVRE', ultima: data(-100), validade: data(265), resultado: 'aprovado', origem: orig('api', 'API da gerenciadora (futuro)', 100, 'Validade ' + data(265)) }),
  ];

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

  return { HOJE, SITUACOES, TIPOS_PESQUISA, USUARIOS, SOLICITACOES, PESQUISAS, CATALOGO, PESSOAS, CERTIFICADOS, data, min };
})();
