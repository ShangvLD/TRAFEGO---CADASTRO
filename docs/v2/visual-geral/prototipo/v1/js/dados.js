/* ============================================================================
   DADOS 100% FICTÍCIOS — protótipo da evolução visual do Cadastro.

   Nada aqui veio do banco. Nomes, CPFs, placas e empresas são inventados e
   marcados como exemplo; os CPFs saem sempre mascarados ("***.456.789-**").
   Nenhuma tela do protótipo grava nada em lugar nenhum.

   As solicitações são geradas por um sorteio com SEMENTE FIXA: a mesma lista
   em todo carregamento, em qualquer máquina, para a captura de tela e a
   conferência de número baterem sempre.

   Casos de borda cobertos de propósito (o briefing pede):
     - período sem nenhuma solicitação  -> atalho "Hoje" cai em dia vazio
     - uma solicitação só               -> filtro Candidato + "Reprovado no RDO"
     - tempo estourado                  -> #4471 e #4402
     - pendente externo                 -> Shopee e Amazon
     - aprovado em parte                -> #4455
   ========================================================================== */

(function () {
  // Relógio do protótipo: fixo, para "há 3 h" não mudar a cada abertura.
  const HOJE = new Date('2026-12-08T15:40:00');

  /* ---- Situações: as NOVE de src/fluxo.js, com rótulo e tom ---------------
     "tom" é o papel da cor, não a cor: espera=warn, andamento=info,
     externo=roxo, aprovado=ok, reprovado=err, meio-termo=parcial.           */
  const SITUACOES = {
    em_analise:        { rotulo: 'Em análise',        tom: 'espera',     fim: false, ajuda: 'Enviado. Ninguém assumiu ainda.' },
    aguardando_rdo:    { rotulo: 'Aguardando RDO',    tom: 'espera',     fim: false, ajuda: 'Faça a pesquisa no RDO antes de acionar as gerenciadoras.' },
    em_andamento:      { rotulo: 'Em andamento',      tom: 'andamento',  fim: false, ajuda: 'Alguém assumiu e está conduzindo o cadastro.' },
    pendente_shopee:   { rotulo: 'Pendente Shopee',   tom: 'externo',    fim: false, ajuda: 'Aguardando a Shopee. Sem cadastro prévio, o retorno pode levar até 24 h.' },
    pendente_amazon:   { rotulo: 'Pendente Amazon',   tom: 'externo',    fim: false, ajuda: 'Aguardando retorno da Amazon.' },
    aprovado:          { rotulo: 'Aprovado',          tom: 'aprovado',   fim: true,  ajuda: 'Aprovado em todos os clientes.' },
    aprovado_em_parte: { rotulo: 'Aprovado em parte', tom: 'meio-termo', fim: true,  ajuda: 'Aprovado em alguns clientes e reprovado em outros.' },
    reprovado:         { rotulo: 'Reprovado',         tom: 'reprovado',  fim: true,  ajuda: 'Reprovado em todos os clientes.' },
    reprovado_rdo:     { rotulo: 'Reprovado no RDO',  tom: 'reprovado',  fim: true,  ajuda: 'Reprovado na pesquisa interna. Não segue para as gerenciadoras.' },
  };

  /* ---- Agrupamento para a BARRA DE SITUAÇÕES ------------------------------
     Shopee e Amazon viram uma faixa só ("Esperando cliente externo"), com o
     detalhe ao passar o mouse: na barra, duas fatias de 2% não se enxergam.  */
  const FAIXAS = [
    { id: 'em_analise',        rotulo: 'Em análise',               tom: 'espera',     situacoes: ['em_analise'] },
    { id: 'aguardando_rdo',    rotulo: 'Aguardando RDO',           tom: 'espera2',    situacoes: ['aguardando_rdo'] },
    { id: 'em_andamento',      rotulo: 'Em andamento',             tom: 'andamento',  situacoes: ['em_andamento'] },
    { id: 'externo',           rotulo: 'Esperando cliente externo',tom: 'externo',    situacoes: ['pendente_shopee', 'pendente_amazon'] },
    { id: 'aprovado',          rotulo: 'Aprovado',                 tom: 'aprovado',   situacoes: ['aprovado'] },
    { id: 'aprovado_em_parte', rotulo: 'Aprovado em parte',        tom: 'meio-termo', situacoes: ['aprovado_em_parte'] },
    { id: 'reprovado',         rotulo: 'Reprovado',                tom: 'reprovado',  situacoes: ['reprovado', 'reprovado_rdo'] },
  ];

  const MODULOS = [
    { slug: 'terceiro',  rotulo: 'Cadastro Terceiro',  curto: 'Terceiro',  icone: 'local_shipping', decisao: 'cliente' },
    { slug: 'agregado',  rotulo: 'Cadastro Agregado',  curto: 'Agregado',  icone: 'rv_hookup',      decisao: 'unica' },
    { slug: 'candidato', rotulo: 'Cadastro Candidato', curto: 'Candidato', icone: 'badge',          decisao: 'unica' },
  ];

  const CLIENTES = ['MERCADO LIVRE', 'SHOPEE', 'AMAZON', 'SAMSUNG', 'KENVUE'];

  const PRIORIDADES = [
    { id: 'alta',   rotulo: 'Urgente',        ordem: 1, tom: 'err' },
    { id: 'media',  rotulo: 'Importante',     ordem: 2, tom: 'warn' },
    { id: 'baixa',  rotulo: 'Pode aguardar',  ordem: 3, tom: 'neu' },
  ];

  const TIPOS_PESQUISA = {
    completo: 'Completa', motorista: 'Só motorista', veiculo: 'Só veículo',
    carreta: 'Só carreta', renovacao: 'Renovação',
  };

  /* ---- Pessoas de exemplo ------------------------------------------------- */
  const RESPONSAVEIS = [
    'Ana Paula Moreira (exemplo)', 'Carlos Edu Ramos (exemplo)',
    'Juliana Beltrão (exemplo)', 'Marcos Vinícius Sá (exemplo)',
  ];
  const SOLICITANTES = [
    { nome: 'Rita Nogueira (exemplo)',  email: 'rita.exemplo@fornecedor.test' },
    { nome: 'Dênis Albuquerque (ex.)',  email: 'denis.exemplo@fornecedor.test' },
    { nome: 'Heloísa Prado (exemplo)',  email: 'heloisa.exemplo@fornecedor.test' },
    { nome: 'Oswaldo Teixeira (ex.)',   email: 'oswaldo.exemplo@fornecedor.test' },
    { nome: 'Sueli Marinho (exemplo)',  email: 'sueli.exemplo@fornecedor.test' },
  ];
  const CONDUTORES = [
    'Adalberto Nunes', 'Benedita Fontes', 'Clóvis Maranhão', 'Dulcinéia Prates',
    'Edmar Vasconcelos', 'Fabiana Queiroz', 'Gilmar Pechincha', 'Hortência Lins',
    'Ivanildo Serpa', 'Jurema Bastos', 'Kleber Antunes', 'Lourival Pacheco',
    'Marlene Guedes', 'Nivaldo Brandão', 'Otacília Rezende', 'Paulino Tavares',
    'Quitéria Amaral', 'Rubens Capela', 'Sebastiana Horta', 'Teobaldo Ferraz',
  ];
  const PROPRIETARIOS = [
    'Transportes Beira-Rio Ltda (exemplo)', 'Logística Sete Quedas ME (exemplo)',
    'J. Pontes Transportes EIRELI (exemplo)', 'Rodocarga Vale Azul S/A (exemplo)',
    'Expresso Pedra Branca Ltda (exemplo)', 'Autônomo — exemplo',
  ];

  /* ---- Usuários do protótipo: espelho de src/papeis.js -------------------- */
  const USUARIOS = {
    admin:       { rotulo: 'Administrador', nome: 'Victor Diniz (exemplo)',  formularios: '*', paineis: '*', admin: true },
    responsavel: { rotulo: 'Responsável',   nome: 'Ana Paula Moreira (ex.)', formularios: [],  paineis: '*', admin: false },
    terceiro:    { rotulo: 'Terceiro',      nome: 'Rita Nogueira (exemplo)', formularios: ['terceiro'], paineis: [], admin: false },
  };

  /* ===================== Sorteio com semente fixa ========================== */
  let semente = 20261208;
  function rnd() { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; }
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const entre = (a, b) => a + rnd() * (b - a);

  const mais = (d, minutos) => new Date(d.getTime() + minutos * 60000);
  const iso = (d) => d.toISOString();

  function placa() {
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const l = () => L[Math.floor(rnd() * L.length)];
    const n = () => Math.floor(rnd() * 10);
    return l() + l() + l() + n() + l() + n() + n();
  }
  /** CPF de exemplo, SEMPRE mascarado — nenhum número completo no protótipo. */
  function cpfMascarado() {
    const n = () => Math.floor(rnd() * 10);
    return '***.' + n() + n() + n() + '.' + n() + n() + n() + '-**';
  }

  /* ===================== Geração das solicitações ========================== */
  /*
     O desenho do sorteio segue a forma do trabalho real descrita no código:
     a maioria fecha, uma parte fica esperando, e o gargalo mais comum é o
     cliente externo. Os pesos estão aqui em cima para você poder discordar
     deles sem procurar no meio do arquivo.
  */
  const PESO = [
    ['aprovado', 34], ['aprovado_em_parte', 7], ['reprovado', 9], ['reprovado_rdo', 6],
    ['em_analise', 13], ['aguardando_rdo', 8], ['em_andamento', 10],
    ['pendente_shopee', 9], ['pendente_amazon', 4],
  ];
  // Só os FINAIS: nada fica aberto há 40 dias. Cadastro antigo em aberto existe,
  // mas é exceção — e, como exceção, ele é escrito à mão lá embaixo, não
  // sorteado. Sorteado, encheria a lista de "parado há um mês" e faria toda
  // barra de tempo estourar a meta, que é o oposto de um exemplo útil.
  const PESO_FECHADO = PESO.filter(([k]) => ['aprovado', 'aprovado_em_parte', 'reprovado', 'reprovado_rdo'].includes(k));

  function sorteiaSituacao(aberturaPermitida) {
    const tab = aberturaPermitida ? PESO : PESO_FECHADO;
    const total = tab.reduce((s, p) => s + p[1], 0);
    let r = rnd() * total;
    for (const [k, p] of tab) { r -= p; if (r <= 0) return k; }
    return 'aprovado';
  }

  let proximoId = 4301;

  function criar(alvo, diasAtras, forcar) {
    const o = forcar || {};
    const modulo = o.modulo || (rnd() < 0.62 ? 'terceiro' : rnd() < 0.6 ? 'agregado' : 'candidato');
    const mod = MODULOS.find((m) => m.slug === modulo);

    // Chegada: dia sorteado, em hora comercial (o sistema não tem calendário,
    // mas cadastro chegando às 3 da manhã seria um dado inventado estranho).
    const criadoEm = mais(HOJE, -(diasAtras * 24 * 60) + Math.round(entre(-5 * 60, 4 * 60)));

    const nClientes = modulo === 'terceiro' ? 1 + Math.floor(rnd() * 3) : 1;
    const clientes = [];
    while (clientes.length < nClientes) {
      const c = o.clientes ? o.clientes[clientes.length] : pick(CLIENTES);
      if (!c) break;
      if (!clientes.includes(c)) clientes.push(c);
    }
    if (o.clientes) clientes.splice(0, clientes.length, ...o.clientes);

    const placas = modulo === 'candidato' ? [] : (rnd() < 0.55 ? [placa(), placa()] : [placa()]);
    const previstoMin = 60 + 10 * placas.length;

    // Em aberto só nos últimos 8 dias: o que chegou antes disso já foi tratado.
    const sit = o.situacao || sorteiaSituacao(diasAtras <= 8);
    const s = {
      id: proximoId++,
      modulo,
      moduloRotulo: mod.curto,
      criadoEm: iso(criadoEm),
      condutor: o.condutor || pick(CONDUTORES) + ' (exemplo)',
      cpf: cpfMascarado(),
      proprietario: modulo === 'candidato' ? null : pick(PROPRIETARIOS),
      placas,
      clientes,
      solicitante: pick(SOLICITANTES),
      prioridade: o.prioridade || (rnd() < 0.14 ? PRIORIDADES[0] : rnd() < 0.4 ? PRIORIDADES[1] : PRIORIDADES[2]),
      tipoPesquisa: o.tipoPesquisa || (rnd() < 0.2 ? 'renovacao' : pick(['completo', 'completo', 'motorista', 'veiculo', 'carreta'])),
      documentos: 2 + Math.floor(rnd() * 6),
      previstoMin,
      responsavel: null,
      assumidoEm: null,
      rdoEm: null,
      rdoAprovado: null,
      finalizadoEm: null,
      decisoes: {},
      situacao: sit,
    };

    // ---- Carimbos coerentes com a situação, um a um ----
    // Três regimes, porque é assim que a espera se comporta: a maioria é
    // pegada em menos de uma hora, uma parte cai fora do expediente e espera
    // a manhã seguinte, e uma minoria fica esquecida.
    const r1 = rnd();
    const esperaAssumir = o.esperaAssumir != null ? o.esperaAssumir
      : Math.round(r1 < 0.64 ? entre(4, 48) : r1 < 0.9 ? entre(48, 220) : entre(220, 900));

    if (sit !== 'em_analise') {
      s.assumidoEm = iso(mais(criadoEm, esperaAssumir));
      s.responsavel = o.responsavel || pick(RESPONSAVEIS);
    }
    if (sit !== 'em_analise' && sit !== 'aguardando_rdo') {
      const tRdo = o.rdoMin != null ? o.rdoMin : Math.round(rnd() < 0.78 ? entre(6, 36) : entre(36, 150));
      s.rdoEm = iso(mais(new Date(s.assumidoEm), tRdo));
      s.rdoAprovado = sit !== 'reprovado_rdo';
    }
    if (sit === 'reprovado_rdo') {
      s.finalizadoEm = s.rdoEm;
      s.rdoObs = 'Restrição apontada na consulta interna (exemplo).';
    }
    if (['aprovado', 'reprovado', 'aprovado_em_parte'].includes(sit)) {
      // Gerenciadora que responde na hora x gerenciadora que responde amanhã:
      // é a cauda longa que a mediana esconde e a distribuição mostra.
      const tGr = o.grMin != null ? o.grMin : Math.round(rnd() < 0.72 ? entre(8, 40) : rnd() < 0.7 ? entre(40, 180) : entre(180, 1500));
      const fim = mais(new Date(s.rdoEm), tGr);
      s.finalizadoEm = iso(fim);
      clientes.forEach((c, i) => {
        const st = sit === 'aprovado' ? 'aprovado'
          : sit === 'reprovado' ? 'reprovado'
          : i === 0 ? 'aprovado' : 'reprovado';
        s.decisoes[c] = { status: st, em: iso(mais(fim, -Math.round(entre(0, 20)))) };
      });
    }
    if (sit === 'pendente_shopee' || sit === 'pendente_amazon') {
      const externo = sit === 'pendente_shopee' ? 'SHOPEE' : 'AMAZON';
      if (!clientes.includes(externo)) clientes.push(externo);
      // Todos decididos menos o externo: é o que faz a situação existir.
      clientes.filter((c) => c !== externo).forEach((c) => {
        s.decisoes[c] = { status: 'aprovado', em: iso(mais(new Date(s.rdoEm), 20)) };
      });
    }
    alvo.push(s);
    return s;
  }

  /* ---- A lista: 60 dias, com um buraco de propósito ----------------------- */
  const SOLICITACOES = [];
  for (let d = 60; d >= 0; d--) {
    // Fim de semana rende pouco; e o dia de HOJE fica VAZIO de propósito, para
    // o atalho "Hoje" mostrar o estado "período sem dados".
    if (d === 0) continue;
    const dia = new Date(HOJE.getTime() - d * 86400000).getDay();
    const n = dia === 0 ? 0 : dia === 6 ? Math.round(entre(0, 2)) : Math.round(entre(1, 5));
    for (let i = 0; i < n; i++) criar(SOLICITACOES, d);
  }

  /* ---- Casos de borda, escritos à mão ------------------------------------ */
  // Tempo estourado, ainda aberto, com responsável: a barra fica vermelha.
  criar(SOLICITACOES, 3, {
    situacao: 'em_andamento', modulo: 'terceiro', clientes: ['MERCADO LIVRE', 'SAMSUNG'],
    condutor: 'Zuleica Andrade (exemplo)', prioridade: PRIORIDADES[0],
    esperaAssumir: 40, rdoMin: 30, responsavel: RESPONSAVEIS[1],
  });
  // A exceção escrita à mão: um cadastro esquecido há três semanas. É ele que
  // justifica a lista "mais antigas paradas" existir.
  criar(SOLICITACOES, 22, {
    situacao: 'aguardando_rdo', modulo: 'agregado', clientes: ['AMAZON'],
    condutor: 'Valfredo Siqueira (exemplo)', prioridade: PRIORIDADES[1],
    esperaAssumir: 90, responsavel: RESPONSAVEIS[3],
  });
  // Esperando assumir há mais de dois dias: é o "mais antiga parada".
  criar(SOLICITACOES, 2, {
    situacao: 'em_analise', modulo: 'terceiro', clientes: ['SHOPEE'],
    condutor: 'Waldomiro Castelo (exemplo)', prioridade: PRIORIDADES[0],
  });
  // Aprovado em parte, para a faixa existir mesmo em recorte curto.
  criar(SOLICITACOES, 5, {
    situacao: 'aprovado_em_parte', modulo: 'terceiro',
    clientes: ['MERCADO LIVRE', 'AMAZON'], condutor: 'Yolanda Peçanha (exemplo)',
  });
  // Candidato reprovado no RDO: filtrar Candidato + esta situação dá UMA linha.
  criar(SOLICITACOES, 9, {
    situacao: 'reprovado_rdo', modulo: 'candidato', clientes: ['JOMED'],
    condutor: 'Xisto Belarmino (exemplo)',
  });

  SOLICITACOES.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  /* ---- Usuários da tela de Usuários (amostra do sistema de design) -------- */
  const LISTA_USUARIOS = [
    { nome: 'Ana Paula Moreira (exemplo)',  email: 'ana.exemplo@jomed.test',     papel: 'responsavel', ativo: true,  ultimo: '2026-12-08T14:02:00' },
    { nome: 'Carlos Edu Ramos (exemplo)',   email: 'carlos.exemplo@jomed.test',  papel: 'responsavel', ativo: true,  ultimo: '2026-12-08T09:18:00' },
    { nome: 'Juliana Beltrão (exemplo)',    email: 'juliana.exemplo@jomed.test', papel: 'responsavel_candidato', ativo: true, ultimo: '2026-12-05T17:44:00' },
    { nome: 'Marcos Vinícius Sá (exemplo)', email: 'marcos.exemplo@jomed.test',  papel: 'admin',       ativo: true,  ultimo: '2026-12-08T15:31:00' },
    { nome: 'Rita Nogueira (exemplo)',      email: 'rita.exemplo@fornecedor.test', papel: 'terceiro',  ativo: true,  ultimo: '2026-12-07T11:02:00' },
    { nome: 'Oswaldo Teixeira (exemplo)',   email: 'oswaldo.exemplo@fornecedor.test', papel: 'agregado', ativo: false, ultimo: '2026-09-30T08:12:00' },
  ];

  const PAPEIS_ROTULO = {
    admin: 'Administrador', responsavel: 'Responsável',
    responsavel_terceiro: 'Responsável — Terceiro', responsavel_agregado: 'Responsável — Agregado',
    responsavel_candidato: 'Responsável — Candidato',
    terceiro: 'Terceiro', agregado: 'Agregado', candidato: 'Candidato', solicitante: 'Solicitante (legado)',
  };

  /* ---- Seções e campos do formulário de exemplo (forma de src/campos.js) -- */
  const FORMULARIO = [
    { titulo: 'Quem está pedindo', icone: 'person', campos: [
      { rot: 'Prioridade', tipo: 'select', ops: PRIORIDADES.map((p) => p.rotulo), obrig: true, ajuda: 'Urgente é para o que para caminhão hoje.' },
      { rot: 'Tipo de pesquisa', tipo: 'select', ops: Object.values(TIPOS_PESQUISA), obrig: true },
      { rot: 'Clientes atendidos', tipo: 'chips', ops: CLIENTES, obrig: true, ajuda: 'Cada cliente vira uma decisão separada.' },
    ]},
    { titulo: 'Condutor', icone: 'badge', campos: [
      { rot: 'Nome completo', tipo: 'texto', obrig: true },
      { rot: 'CPF', tipo: 'cpf', obrig: true, ajuda: 'Conferido pelo dígito verificador no envio.' },
      { rot: 'Telefone', tipo: 'tel', obrig: true },
      { rot: 'Data de nascimento', tipo: 'data', obrig: false },
    ]},
    { titulo: 'Veículo', icone: 'local_shipping', campos: [
      { rot: 'Placa do cavalo', tipo: 'placa', obrig: true },
      { rot: 'Placa da carreta', tipo: 'placa', obrig: false },
      { rot: 'TAG de pedágio', tipo: 'texto', obrig: false, ajuda: 'Campo do formulário original — continua aqui.' },
    ]},
    { titulo: 'Proprietário', icone: 'business', campos: [
      { rot: 'Pessoa física ou jurídica', tipo: 'radio', ops: ['Pessoa física', 'Pessoa jurídica'], obrig: true },
      { rot: 'Nome ou razão social', tipo: 'texto', obrig: true },
      { rot: 'CPF ou CNPJ', tipo: 'cpf', obrig: true, ajuda: 'Comparado com a Blacklist Jomed no envio.' },
    ]},
    { titulo: 'Documentos', icone: 'folder', campos: [
      { rot: 'CNH do condutor', tipo: 'arquivo', obrig: true },
      { rot: 'CRLV do cavalo', tipo: 'arquivo', obrig: true },
      { rot: 'CRLV da carreta', tipo: 'arquivo', obrig: false },
      { rot: 'Comprovante de endereço', tipo: 'arquivo', obrig: false },
    ]},
  ];

  /* ---- Gerenciadoras de risco: um lugar só (Pesquisa motorista e Acompanhamento)
     A cor é de IDENTIFICAÇÃO, não de estado. */
  const GERENCIADORAS = [
    { id: 'opentech', nome: 'Opentech', curto: 'OT', cor: '#E8710A', integracao: 'teste',
      txt: 'A integração está em teste: o acesso ao serviço da Opentech ainda está bloqueado e aguardamos a liberação deles.' },
    { id: 'brasilrisk', nome: 'BrasilRisk', curto: 'BRK', cor: '#6B7280', integracao: 'pronta' },
    { id: 'apisul', nome: 'Apisul', curto: 'AP', cor: '#1D6FD8', integracao: 'nao' },
    { id: 'otnet', nome: 'Otnet', curto: 'ON', cor: '#0F9D7A', integracao: 'nao' },
    { id: 'opentech_azul', nome: 'Opentech Azul', curto: 'OA', cor: '#7C4DDB', integracao: 'nao' },
    { id: 'shopee_gr', nome: 'Shopee GR', curto: 'SGR', cor: '#DC2626', integracao: 'nao' },
  ];
  // Para qual gerenciadora cada cliente manda passar o cadastro.
  // EXEMPLO do protótipo, A CONFIRMAR com o Tráfego. Amazon → BrasilRisk
  // (IT-TRF-014), Shopee → Opentech (IT-TRF-015) e Samsung → Otnet (IT-TRF-023)
  // vêm das ITs; Mercado Livre e Kenvue estão aqui só para a tela ter exemplo.
  // No sistema real isso é configuração (por operação), não código.
  // Candidato: aprovado em todas (IT-TRF-032).
  const GR_DO_CLIENTE = {
    'MERCADO LIVRE': ['opentech_azul'],
    'SHOPEE': ['opentech'],
    'AMAZON': ['brasilrisk'],
    'SAMSUNG': ['otnet'],
    'KENVUE': ['apisul'],
    'JOMED': ['opentech', 'brasilrisk', 'apisul', 'otnet'],
  };

  window.DADOS = {
    GERENCIADORAS, GR_DO_CLIENTE,
    HOJE, SITUACOES, FAIXAS, MODULOS, CLIENTES, PRIORIDADES, TIPOS_PESQUISA,
    SOLICITACOES, USUARIOS, LISTA_USUARIOS, PAPEIS_ROTULO, FORMULARIO, RESPONSAVEIS,
  };
})();
