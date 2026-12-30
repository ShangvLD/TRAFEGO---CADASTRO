/* ============================================================================
   Pesquisa GR (antes "Pesquisa motorista") — validade da pesquisa de cada motorista nas
   GERENCIADORAS DE RISCO. Tela real do desenho aprovado no protótipo
   (docs/v2/visual-geral/prototipo/v1/js/pg-pesquisa-motorista.js).

   O que muda do protótipo é só a ORIGEM DO DADO:
     - os motoristas vêm de GET /api/pesquisa-brk (todo condutor cadastrado,
       com a última resposta GUARDADA da BrasilRisk). Abrir a tela não consulta
       nenhuma gerenciadora;
     - "Atualizar" chama POST /api/pesquisa-brk/:condutorId/consultar, que passa
       por todas as travas de src/pesquisa-brk.js (cache, intervalo de 5 min por
       motorista, freio de ritmo no banco, BR_ATIVA desligada por padrão);
     - o seletor "Simular" do protótipo não existe aqui.

   Regras que a tela mantém (as mesmas do protótipo e do serviço):
     - cada motorista cai em UMA das 7 situações, então a soma fecha no total;
     - "Sem consulta" é sem dado: aparece como "—", nunca como zero ou válido;
     - só a BrasilRisk tem integração. Nas outras gerenciadoras não há dado: a
       tela diz "sem integração" e mostra "—" (nenhum número inventado);
     - em "Todas", a situação geral do motorista é a MAIS GRAVE entre as
       gerenciadoras com integração;
     - teto de 5 atualizações por minuto por pessoa (decisão de 18/12/2026),
       contado nesta tela;
     - quem vê: administrador e quem acompanha painel (a rota confere).

   Abas Motoristas / Cavalos / Carretas (pedido de 18/12/2026): a pesquisa na
   gerenciadora não é só do motorista. Cavalos e carretas vêm das solicitações
   do Forms (placa, proprietário, motoristas e conjunto) e, sem integração de
   placa em gerenciadora nenhuma, mostram "—" na situação. A janela do
   motorista lista os cavalos e as carretas dele e a quem cada um pertence.

   Origem (pedido de 18/12/2026): a lista junta, por CPF, o cadastro de
   condutores, as solicitações do Forms e o Datapar (robô do WR, tabela
   motoristas_wr). Cada motorista mostra de onde veio, e o filtro Origem separa.
   O vínculo vem da classificação do Datapar (só ativos); quem não
   está no Datapar cai em "Sem vínculo" — ninguém some da tela.

   CPF: aparece INTEIRO (decisão de 18/12/2026: o time copia para as
   gerenciadoras). A tela age pelo id do condutor; o CPF não vai para a URL.
   ========================================================================== */
(function () {
  'use strict';

  const C = window.CVG;
  const P = window.PECAS;
  const { $, $$, esc } = C;
  const ic = (n, c) => window.ic(n, c);

  const AVISO_DIAS = 30;     // "vence em breve": faltam 30 dias ou menos (src/pesquisa-brk.js)
  const TETO_POR_MIN = 5;    // por pessoa (decisão de 18/12/2026)
  const COOLDOWN_MIN = 5;    // o servidor não reconsulta o mesmo motorista antes disso (confirmado em 18/12/2026)

  /* ---- Gerenciadoras de risco ----------------------------------------------
     integracao: 'pronta' | 'teste' | 'nao'. Só 'pronta' tem dado de verdade.
     cor: só IDENTIFICA a gerenciadora (cabeçalho e filete). Não é cor de
     status: a situação continua nos chips, com rótulo. Mesma lista do
     protótipo (docs/v2/.../js/dados.js).                                   */
  const GERENCIADORAS = [
    { id: 'opentech', nome: 'Opentech', curto: 'OT', cor: '#E8710A', integracao: 'teste',
      txt: 'A integração está em teste: o acesso ao serviço da Opentech ainda está bloqueado e aguardamos a liberação deles.' },
    { id: 'brasilrisk', nome: 'BrasilRisk', curto: 'BRK', cor: '#6B7280', integracao: 'pronta' },
    { id: 'apisul', nome: 'Apisul', curto: 'AP', cor: '#1D6FD8', integracao: 'nao' },
    { id: 'otnet', nome: 'Otnet', curto: 'ON', cor: '#0F9D7A', integracao: 'nao' },
    { id: 'opentech_azul', nome: 'Opentech Azul', curto: 'OA', cor: '#7C4DDB', integracao: 'nao' },
    { id: 'shopee_gr', nome: 'Shopee GR', curto: 'SGR', cor: '#DC2626', integracao: 'nao' },
  ];
  const G_POR_ID = Object.fromEntries(GERENCIADORAS.map((g) => [g.id, g]));
  let gerId = C.PREF.ler('pesq-gerenciadora', 'todas');
  if (gerId !== 'todas' && !G_POR_ID[gerId]) gerId = 'todas';

  /* ---- As 7 situações, na ordem de gravidade (ids = os do serviço) -------- */
  const SIT = [
    { id: 'pendencia', rotulo: 'Pendência na gerenciadora', curto: 'Pendência', chip: 'err', ic: 'block',
      ajuda: 'A gerenciadora apontou problema no cadastro do motorista. Precisa de ação antes de viajar.' },
    { id: 'vencida', rotulo: 'Vencida', curto: 'Vencida', chip: 'err', ic: 'error',
      ajuda: 'A pesquisa foi aprovada, mas a data de validade já passou.' },
    { id: 'sem_pesquisa', rotulo: 'Sem pesquisa válida', curto: 'Sem pesquisa', chip: 'err', ic: 'cancel',
      ajuda: 'A gerenciadora respondeu que não existe pesquisa para este motorista, ou que ela está vencida.' },
    { id: 'vence_em_breve', rotulo: 'Vence em breve', curto: 'Vence em breve', chip: 'warn', ic: 'schedule',
      ajuda: 'Aprovada, mas faltam ' + AVISO_DIAS + ' dias ou menos para vencer.' },
    { id: 'em_andamento', rotulo: 'Em andamento', curto: 'Em andamento', chip: 'info', ic: 'hourglass',
      ajuda: 'A gerenciadora ainda está pesquisando.' },
    { id: 'valida', rotulo: 'Válida', curto: 'Válida', chip: 'ok', ic: 'check_circle',
      ajuda: 'Aprovada e faltam mais de ' + AVISO_DIAS + ' dias para vencer.' },
    { id: 'sem_dado', rotulo: 'Sem consulta', curto: 'Sem consulta', chip: 'neu', ic: 'help',
      ajuda: 'Ninguém consultou este motorista na gerenciadora ainda. Não é aprovado nem reprovado: é sem dado.' },
  ];
  const SIT_POR_ID = Object.fromEntries(SIT.map((s) => [s.id, s]));
  const gravidade = (id) => { const i = SIT.findIndex((s) => s.id === id); return i < 0 ? SIT.length - 1 : i; };

  /* ---- O veredito: quatro palavras, e todo motorista está em uma ---------
     Decisão do Victor em 21/12/2026: a tela inteira fala Aprovado, Em
     análise, Renovação e Pendência. Cada uma das 7 situações do serviço cai
     em exatamente um veredito, então os quatro somam o total — ninguém fica
     de fora e nada é contado duas vezes.

       Aprovado    válida ................... aprovada e com prazo de sobra
       Em análise  em andamento ............. a gerenciadora ainda está pesquisando
       Renovação   vence em breve, vencida .. já teve aprovação; o problema é o prazo
       Pendência   pendência na gerenciadora,
                   sem pesquisa, sem consulta

     "Pendência" aqui quer dizer PENDENTE, não reprovado. A BrasilRisk não
     devolve a palavra "reprovado": ela responde apto, em andamento, ou algo
     conclusivo que não aprova. E quem nunca foi consultado entra no grupo
     porque falta consultar, não porque alguém o recusou — o (i) de cada
     filtro diz isso na tela, para o número não ser lido como acusação.    */
  const VEREDITOS = [
    /* Pendência conta só frota e agregado (decisão do Victor, 21/12/2026):
       é por esses que a Jomed responde, e era o número que estava inflado —
       5 mil terceiros sem consulta não são trabalho da Torre. O terceiro
       continua na lista e no seu próprio veredito; o que muda é que ele não
       entra NESTE número. Por isso os quatro cards deixam de somar o total:
       o card diz "frota e agregado" embaixo, para ninguém somar errado.   */
    { id: 'pendencia', rotulo: 'Pendência', chip: 'err', ic: 'block',
      sits: ['pendencia', 'sem_pesquisa', 'sem_dado'], so: ['frota', 'agregado'], apoio: 'frota e agregado',
      ajuda: 'Pendente: a gerenciadora apontou problema no cadastro, respondeu que não há pesquisa, ou o motorista nunca foi consultado. Não quer dizer reprovado — quer dizer que falta resolver. Conta só frota e agregado, que é por quem a Jomed responde; o terceiro aparece na lista, mas fora deste número.' },
    { id: 'renovacao', rotulo: 'Renovação', chip: 'warn', ic: 'schedule',
      sits: ['vencida', 'vence_em_breve'], apoio: 'vencidas ou vencendo em ' + AVISO_DIAS + ' dias',
      ajuda: 'Já teve aprovação, mas o prazo é o problema: a validade já passou, ou faltam ' + AVISO_DIAS + ' dias ou menos para vencer.' },
    { id: 'analise', rotulo: 'Em análise', chip: 'info', ic: 'hourglass',
      sits: ['em_andamento'], apoio: 'na mão da gerenciadora',
      ajuda: 'A gerenciadora recebeu e ainda está pesquisando.' },
    { id: 'aprovado', rotulo: 'Aprovado', chip: 'ok', ic: 'check_circle',
      sits: ['valida'], apoio: 'aprovadas e dentro do prazo',
      ajuda: 'A gerenciadora aprovou e a pesquisa está dentro da validade, com mais de ' + AVISO_DIAS + ' dias pela frente.' },
  ];
  const VER_POR_ID = Object.fromEntries(VEREDITOS.map((v) => [v.id, v]));
  const VER_DA_SIT = {};
  VEREDITOS.forEach((v) => v.sits.forEach((id) => { VER_DA_SIT[id] = v.id; }));
  /** O veredito de um motorista na visão atual (sempre um dos quatro). */
  const vereditoNaVisao = (m) => VER_DA_SIT[situacaoNaVisao(m)];
  /** As situações que o filtro atual aceita, ou null quando não há filtro. */
  const sitsDoFiltro = () => (VER_POR_ID[filtro] ? VER_POR_ID[filtro].sits : null);
  const casaFiltro = (m) => {
    const v = VER_POR_ID[filtro];
    if (!v) return true;
    return v.sits.includes(situacaoNaVisao(m)) && (!v.so || v.so.includes(vinculoDe(m)));
  };
  const rotuloDoFiltro = () => (VER_POR_ID[filtro] ? VER_POR_ID[filtro].rotulo : '');
  /** Quantos motoristas em cada veredito, respeitando o recorte de cada um. */
  function contaVer(lista) {
    const c = Object.fromEntries(VEREDITOS.map((v) => [v.id, 0]));
    lista.forEach((m) => {
      const v = VER_POR_ID[vereditoNaVisao(m)];
      if (!v.so || v.so.includes(vinculoDe(m))) c[v.id] += 1;
    });
    return c;
  }

  /* ---- Vínculo do motorista (recorte da tela: muda os cards E a lista) ---- */
  const VINCULOS = [
    { id: 'agregado', rotulo: 'Agregado' },
    { id: 'terceiro', rotulo: 'Terceiro' },
    { id: 'comodato', rotulo: 'Comodato' }, // veículo de terceiro cedido em comodato, operado pela Jomed (não é frota)
    { id: 'frota', rotulo: 'Frota' },
    { id: 'candidato', rotulo: 'Candidato' }, // "12 - MOTORISTA CANDIDATO EM AVALIAÇÃO" no Datapar
    { id: 'sem', rotulo: 'Sem vínculo' },
  ];
  const vinculoDe = (m) => m.vinculo || 'sem';
  const V_POR_ID = Object.fromEntries(VINCULOS.map((v) => [v.id, v]));
  let vinculo = C.PREF.ler('pesq-vinculo', 'todos');
  if (vinculo !== 'todos' && !V_POR_ID[vinculo]) vinculo = 'todos';

  /* ---- De onde o motorista veio --------------------------------------------
     O servidor junta, por CPF: o cadastro de condutores, as solicitações do
     Forms e o Datapar (robô do WR). Categorias que não se sobrepõem, para a
     soma fechar no total: quem veio dos dois, só do Forms, só do Datapar, ou
     só está no cadastro do portal.                                          */
  const ORIGENS = [
    { id: 'forms_datapar', rotulo: 'Forms e Datapar', curto: 'Forms + Datapar' },
    { id: 'forms', rotulo: 'Só Forms', curto: 'Forms' },
    { id: 'datapar', rotulo: 'Só Datapar', curto: 'Datapar' },
    { id: 'cadastro', rotulo: 'Só cadastro do portal', curto: 'Cadastro' },
  ];
  const O_POR_ID = Object.fromEntries(ORIGENS.map((o) => [o.id, o]));
  function origemDe(m) {
    const o = m.origens || [];
    const f = o.includes('forms'), d = o.includes('datapar');
    return f && d ? 'forms_datapar' : f ? 'forms' : d ? 'datapar' : 'cadastro';
  }
  /* ---- Recortes vindos do WR (robô do Datapar) ----------------------------
     O robô já gravava estes campos por CPF; até 21/12/2026 a tela não os lia.
     São os recortes que o Tráfego pediu: de onde o motorista é, que CNH tem,
     como está classificado e se é registrado. Valor vazio = "todos".
     A origem (Forms/Datapar) continua aparecendo na linha da lista e na
     exportação; o que saiu foi o filtro por origem, que ninguém usava.       */
  const CAMPOS_WR = [
    { id: 'uf', rotulo: 'UF', ajuda: 'Estado do endereço do motorista no WR.' },
    { id: 'categoria', rotulo: 'Categoria da CNH', ajuda: 'Categoria da habilitação no WR.' },
    { id: 'registrado', rotulo: 'Registrado', ajuda: 'Se o WR marca o motorista como registrado.' },
    { id: 'municipio', rotulo: 'Município', largo: true, ajuda: 'Cidade do endereço do motorista no WR.' },
    { id: 'classificacao', rotulo: 'Classificação', largo: true, multi: true, ajuda: 'A classificação crua do WR, com o código. Marque quantas quiser.' },
  ];
  // Os mesmos filtros, mas para veículo: leem o objeto m.wr (coluna Frota, idade,
  // rastreador e a classificação crua do WR). Vínculo continua num campo próprio.
  const CAMPOS_VEIC = [
    { id: 'classificacao', rotulo: 'Classificação', largo: true, multi: true, ajuda: 'A classificação crua do WR, com o código (ex.: "CAVALO MECANICO - PROPRIO"). Marque quantas quiser.' },
    { id: 'tipo', rotulo: 'Frota', largo: true, ajuda: 'O tipo do veículo, da coluna Frota do WR (cavalo mecânico, cavalo trucado, semi-reboque...).' },
    { id: 'idade', rotulo: 'Idade', ajuda: 'Faixa de idade pelo ano de fabricação do WR.' },
    { id: 'rastreador', rotulo: 'Tipo de rastreador', multi: true, ajuda: 'O rastreador do veículo no WR (Sascar, Ônix, Omnilink...). Marque quantos quiser.' },
  ];
  const camposDoAlvo = () => (ehMotorista() ? CAMPOS_WR : CAMPOS_VEIC);
  // Em quase todo campo só uma opção por vez faz sentido (o motorista só tem
  // uma UF, uma categoria...). Classificação é a exceção: o time pediu para
  // comparar grupos ("agregado" + "terceiro" ao mesmo tempo), por isso só ela
  // guarda uma lista em vez de um valor só.
  const wrF = {};             // { uf: 'SP', classificacao: ['15 - ...', '13 - ...'], ... } — só o que está filtrado
  // No motorista os campos vêm de m.datapar; no veículo, de m.wr.
  const wrDe = (m, c) => { const o = ehMotorista() ? m.datapar : m.wr; return (o && o[c]) ? String(o[c]).trim() : ''; };
  const casaWR = (m) => camposDoAlvo().every((c) => {
    const f = wrF[c.id];
    if (!f || (c.multi && !f.length)) return true;
    const v = wrDe(m, c.id);
    return c.multi ? f.includes(v) : v === f;
  });
  /** Os valores que existem hoje num campo do WR, com quantos motoristas em cada. */
  function valoresWR(lista, c) {
    const conta = {};
    lista.forEach((m) => { const v = wrDe(m, c); if (v) conta[v] = (conta[v] || 0) + 1; });
    return Object.keys(conta).sort((a, b) => a.localeCompare(b, 'pt-BR')).map((v) => ({ v, n: conta[v] }));
  }
  const chaveDoCpf = (cpf) => 'm:' + String(cpf || '').replace(/\D/g, '');

  /* ---- O que se pesquisa: motorista, cavalo ou carreta (abas no topo) ------
     Só o motorista tem pesquisa integrada (BrasilRisk). Cavalos e carretas vêm
     das solicitações do Forms (placa + proprietário + motoristas que vieram
     com ela) e mostram "—" em toda gerenciadora até existir integração de
     placa: sem dado não vira número.                                         */
  const ALVOS = [
    { id: 'motorista', rotulo: 'Motoristas', um: 'motorista', ic: 'person' },
    { id: 'cavalo', rotulo: 'Cavalos', um: 'cavalo', ic: 'local_shipping' },
    { id: 'carreta', rotulo: 'Carretas', um: 'carreta', ic: 'rv_hookup' },
  ];
  const A_POR_ID = Object.fromEntries(ALVOS.map((a) => [a.id, a]));
  let alvo = C.PREF.ler('pesq-alvo', 'motorista');
  if (!A_POR_ID[alvo]) alvo = 'motorista';
  const ehMotorista = () => alvo === 'motorista';

  /* ---- Estado da tela ------------------------------------------------------ */
  let VEICULOS = { cavalo: [], carreta: [] }; // do Forms, via GET /api/pesquisa-brk
  let temBrkVeic = false;     // há pesquisa de placa da BrasilRisk guardada? (liga a coluna no veículo)
  let MOTORISTAS = null;      // null = carregando
  let ativa = false;          // a consulta à BRK está ligada neste ambiente?
  // Quando os dados da tela foram atualizados pela última vez. Vem do servidor
  // junto da lista (nenhuma chamada a mais): { pesquisa, datapar, agora }.
  let atualizacao = null;
  let relogio = null;         // só reescreve a legenda; não recarrega nada
  let erroCarga = null;
  let filtro = null;          // id de situação, ou null = todas
  let busca = '';
  let proprietarioF = '';     // filtro "Proprietário" da aba lateral (trecho do nome)
  let ocupado = null;         // chave do motorista que está sendo atualizado
  let ordColuna = null;       // coluna escolhida na grade ('nome' ou 'proprietario'), ou null = ordem padrão
  let ordCresc = true;        // alfabética (A→Z) ou invertida (Z→A)
  // Com o Datapar a lista passa de 7 mil motoristas: a tabela desenha em
  // páginas de PASSO linhas ("Mostrar mais"). Mudou filtro, aba ou busca: volta ao início.
  const PASSO = 200;
  let limite = PASSO;
  let assinatura = '';
  const minhasAtualizacoes = []; // instantes (ms) das minhas atualizações, para o teto

  /* ---- Quem tem dado -------------------------------------------------------- */
  /** A gerenciadora tem dado para o que está na tela? Placa: nenhuma, por enquanto.
      OpenTech está "em teste" mas já tem cache real por CPF: entra para os motoristas. */
  const temDado = (g) => (g.id === 'opentech') // motorista por CPF E veículo por placa
    ? true
    // BrasilRisk: motorista sempre; veículo só quando já há pesquisa de placa guardada.
    : (g.id === 'brasilrisk' && g.integracao === 'pronta') ? (ehMotorista() || temBrkVeic)
    : (g.integracao === 'pronta' && ehMotorista());
  /** A resposta guardada de um motorista numa gerenciadora, ou null se não há dado.
      BrasilRisk e OpenTech leem o próprio registro por CPF; as demais ainda não têm. */
  const registro = (m, g) => {
    if (g.id === 'brasilrisk' && g.integracao === 'pronta') return m.brk || null;
    if (g.id === 'opentech') return m.opentech || null; // só motorista; veículo é null
    return null;
  };
  /** Os itens da aba atual (motoristas, cavalos ou carretas), sem filtro. */
  const itensDoAlvo = () => (ehMotorista() ? MOTORISTAS || [] : VEICULOS[alvo] || []);

  /** Situação numa gerenciadora: a do serviço (o mesmo critério para todo mundo). */
  const situacaoDe = (r) => (r && SIT_POR_ID[r.situacao] ? r.situacao : 'sem_dado');
  /** Situação na visão atual: numa gerenciadora, ou a mais grave entre as que têm dado. */
  function situacaoNaVisao(m) {
    if (gerId !== 'todas') return situacaoDe(registro(m, G_POR_ID[gerId]));
    const sits = GERENCIADORAS.filter(temDado).map((g) => situacaoDe(registro(m, g)));
    return sits.reduce((pior, s) => (gravidade(s) < gravidade(pior) ? s : pior), 'sem_dado');
  }

  /* ---- Datas ---------------------------------------------------------------- */
  const DIA = 86400000;
  /** 'AAAA-MM-DD' -> Date local à meia-noite (null se ilegível). */
  function dataDe(txt) {
    const m = String(txt || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function hojeMeiaNoite() { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), h.getDate()); }
  /** Dias até vencer: o do serviço quando ele mandou; senão, pela data. */
  function diasParaVencer(r) {
    if (!r) return null;
    if (typeof r.vence_em_dias === 'number') return r.vence_em_dias;
    const d = dataDe(r.data_validade);
    return d ? Math.round((d - hojeMeiaNoite()) / DIA) : null;
  }
  /** Validade usada para ordenar: a mais próxima de vencer entre as que têm dado. */
  function validadeNaVisao(m) {
    const gs = gerId === 'todas' ? GERENCIADORAS.filter(temDado) : [G_POR_ID[gerId]];
    const vs = gs.map((g) => diasParaVencer(registro(m, g))).filter((v) => v != null);
    return vs.length ? Math.min(...vs) : 9999;
  }
  function textoValidade(r) {
    if (!r) return { data: '—', apoio: 'sem integração' };
    const d = dataDe(r.data_validade);
    if (!d) return { data: '—', apoio: situacaoDe(r) === 'sem_dado' ? 'sem dado' : 'não se aplica' };
    const v = diasParaVencer(r);
    return {
      data: d.toLocaleDateString('pt-BR'),
      apoio: v == null ? '' : v < 0 ? 'venceu há ' + (-v) + (v === -1 ? ' dia' : ' dias')
        : v === 0 ? 'vence hoje' : 'faltam ' + v + (v === 1 ? ' dia' : ' dias'),
    };
  }
  /** Horas desde a última consulta (null = nunca). O banco grava em UTC; comoData converte. */
  /* O banco grava a pesquisa como texto UTC sem fuso ("AAAA-MM-DD HH:MM:SS"),
     mas o carimbo do robô do WR vem com fuso ("...-03"). Marcar o primeiro
     como Z e deixar o segundo em paz é o que faz as duas datas baterem. */
  function emData(carimbo) {
    if (!carimbo) return null;
    if (carimbo instanceof Date) return carimbo;
    const t = String(carimbo).trim();
    const comFuso = /(Z|[+-]\d{2}:?\d{2})$/.test(t);
    const d = window.comoData && !comFuso ? window.comoData(t)
      : new Date(t.replace(' ', 'T') + (comFuso ? '' : 'Z'));
    return d && !isNaN(d) ? d : null;
  }
  function horasDesde(carimbo) {
    const d = emData(carimbo);
    return d ? Math.max(0, (Date.now() - d.getTime()) / 3600000) : null;
  }
  /** "há 30 minutos", "há 3 h", "há 2 dias" — a partir de um carimbo do servidor. */
  function haQuantoTempo(carimbo) {
    const h = horasDesde(carimbo);
    if (h == null) return null;
    const min = Math.round(h * 60);
    if (min < 1) return 'agora mesmo';
    if (min < 60) return 'há ' + min + (min === 1 ? ' minuto' : ' minutos');
    if (h < 24) { const n = Math.round(h); return 'há ' + n + (n === 1 ? ' hora' : ' horas'); }
    const d = Math.round(h / 24);
    return 'há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  /** Data e hora por extenso (horário de Brasília), para o título da legenda. */
  function dataHora(carimbo) {
    const d = emData(carimbo);
    return d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '';
  }
  /* ---- Legenda de frescor, ao lado do botão Filtros -----------------------
     Duas datas, cada uma respondendo por si: a resposta mais nova guardada da
     gerenciadora e a última passada do robô do WR.

     A "próxima atualização" só vira promessa quando o servidor manda de
     quantos em quantos minutos a carga roda (cadencia_min). Sem isso, a
     legenda diz que não há horário definido em vez de inventar um — quem
     acompanha uma solicitação precisa saber se vale esperar.

     "em até N min", e não um relógio: a carga roda de N em N minutos, então
     o pior caso é N. Dizer "às 14:35" seria prometer um minuto exato que
     depende de a fila ter trabalho e de a gerenciadora responder.         */
  const cadencia = () => (atualizacao && atualizacao.cadencia_min) || null;
  function textoProxima() {
    const n = cadencia();
    return n ? 'próxima em até ' + n + ' min' : 'próxima atualização: sem horário definido';
  }
  /* A data de "Atualizado há" depende da aba: no motorista vale a resposta mais
     nova das gerenciadoras que têm dado de motorista (BrasilRisk + OpenTech); no
     veículo, das que têm dado de placa (OpenTech hoje; BrasilRisk quando entrar). */
  function frescorDoAlvo() {
    const u = (atualizacao && atualizacao.ultimas) || {};
    const ids = ehMotorista() ? ['brasilrisk', 'opentech'] : ['opentech'];
    return ids.map((id) => u[id]).filter(Boolean).sort().pop() || atualizacao.pesquisa || null;
  }
  function legendaFrescor() {
    if (!atualizacao) return '';
    const fresco = frescorDoAlvo();
    const quando = haQuantoTempo(fresco);
    const texto = (quando ? 'Atualizado ' + quando : 'Sem atualização registrada') + ' · ' + textoProxima();
    const n = cadencia();
    const ajuda = (quando
      ? 'Resposta mais recente guardada da gerenciadora: ' + dataHora(fresco) + '.'
      : 'Nenhuma resposta de gerenciadora guardada ainda.')
      + (atualizacao.datapar ? ' Cadastro do Datapar (robô do WR): ' + dataHora(atualizacao.datapar) + '.' : '')
      + (n ? ' A carga roda de ' + n + ' em ' + n + ' minutos e atende primeiro os motoristas das solicitações novas, depois as pesquisas vencidas ou perto de vencer.'
           : ' A carga da BrasilRisk é rodada manualmente: ainda não há horário definido para a próxima.')
      + (ativa ? '' : ' Neste ambiente a consulta às gerenciadoras está desligada: a tela mostra a última consulta guardada de cada motorista.');
    return `<button type="button" class="btn pb-frescor" id="pb-frescor" aria-haspopup="dialog"
      title="${esc(ajuda)} — clique para ver a última atualização de cada gerenciadora">${ic('schedule')}<span class="pb-frescor-txt">${esc(texto)}</span></button>`;
  }
  /* Janelinha do botão de frescor: a ÚLTIMA atualização de CADA GERENCIADORA
     (quando ela respondeu por último), não motorista a motorista. Vem de
     atualizacao.ultimas (máximo de consultado_em por gerenciadora), por id. */
  function abrirRecentes() {
    const u = (atualizacao && atualizacao.ultimas) || {};
    const linhas = GERENCIADORAS.map((g) => {
      const integrada = g.integracao === 'pronta' || g.id === 'opentech';
      const ts = u[g.id] || null;
      let quando = '', cls = 'mudo', titulo = '';
      if (!integrada) quando = 'sem integração';
      else if (ts) { quando = haQuantoTempo(ts); cls = ''; titulo = 'Última resposta guardada: ' + dataHora(ts); }
      else quando = 'sem registro';
      return `<tr>
        <td class="nw"><i class="pb-pino" style="--pg:${g.cor}" aria-hidden="true"></i> <b>${esc(g.nome)}</b></td>
        <td class="nw ${cls}"${titulo ? ` title="${esc(titulo)}"` : ''}>${esc(quando)}</td>
      </tr>`;
    }).join('');
    const corpo = `<div class="grade-caixa" style="min-height:0;max-height:60vh">
        <table class="grade"><thead><tr><th><span>Gerenciadora</span></th><th><span>Última atualização</span></th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
      <p class="mudo" style="margin-top:8px">Quando cada gerenciadora respondeu pela última vez (resposta mais recente guardada).</p>`;
    C.modal({ titulo: 'Última atualização por gerenciadora', sub: '', corpo,
      pe: '<button class="btn" data-fechar>Fechar</button>' });
  }
  function textoConsulta(r) {
    if (!r) return 'sem integração';
    const h = horasDesde(r.consultado_em);
    if (h == null) return 'nunca consultado';
    if (h < 1) return 'há instantes';
    if (h < 24) return 'há ' + Math.round(h) + ' h';
    const d = Math.round(h / 24);
    return 'há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  /* O chip da lista mostra o veredito; o detalhe do serviço (vencida, sem
     pesquisa, nunca consultado...) continua, no título, para quem precisa
     saber de onde o veredito veio. */
  const chipSit = (id) => {
    const d = SIT_POR_ID[id];
    const v = VER_POR_ID[VER_DA_SIT[id]];
    return `<span class="chip chip--${v.chip}" title="${esc(v.rotulo + ': ' + v.ajuda + ' Resposta da gerenciadora: ' + d.rotulo.toLowerCase() + '.')}">${ic(v.ic)}${esc(v.rotulo)}</span>`;
  };
  const rotuloIntegracao = (g) => (temDado(g) ? ''
    : ehMotorista() && g.integracao === 'teste' ? 'em teste' : 'sem integração');
  const cpfDe = (m) => m.cpf || m.brk.cpf_mascarado || '—';

  /* ======================================================================== */
  /* Desenho                                                                   */
  /* ======================================================================== */
  /* ---- Proprietário que acompanhou o motorista no Forms ------------------ */
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const propDe = (m) => (m.proprietario ? m.proprietario.toLocaleUpperCase('pt-BR') : '');
  const casaProprietario = (m) => !proprietarioF || semAcento(m.proprietario).includes(semAcento(proprietarioF));
  /** O recorte da tela (muda os cards E a lista): vínculo + proprietário + os
      campos do WR (motorista ou veículo). O vínculo vale para os dois. */
  const noRecorte = (m) => (vinculo === 'todos' || vinculoDe(m) === vinculo)
    && casaWR(m) && casaProprietario(m);

  /** Busca: nome ou CPF no motorista; placa, proprietário ou motorista no veículo. */
  function casaBusca(m, b, bDig) {
    if (!b) return true;
    if (ehMotorista()) return m.nome.toUpperCase().includes(b) || (bDig && String(m.cpf || '').replace(/\D/g, '').includes(bDig));
    const bPlaca = b.replace(/[^A-Z0-9]/g, '');
    return (bPlaca && m.placa.replace(/[^A-Z0-9]/g, '').includes(bPlaca))
      || semAcento(m.proprietario).includes(semAcento(b))
      || m.motoristas.some((x) => semAcento(x.nome).includes(semAcento(b)) || (bDig.length >= 3 && String(x.cpf || '').replace(/\D/g, '').includes(bDig)));
  }
  /** Ordem da lista: por padrão, mais grave primeiro (no veículo, depois a solicitação
      mais nova); clicar em "Motorista"/"Proprietário" na grade troca para alfabética. */
  function ordem(a, x) {
    if (ordColuna === 'nome') {
      const c = (ehMotorista() ? a.nome : a.placa).localeCompare(ehMotorista() ? x.nome : x.placa, 'pt-BR', { numeric: true });
      return ordCresc ? c : -c;
    }
    if (ordColuna === 'proprietario') {
      const c = propDe(a).localeCompare(propDe(x), 'pt-BR');
      return ordCresc ? c : -c;
    }
    return gravidade(situacaoNaVisao(a)) - gravidade(situacaoNaVisao(x))
      || validadeNaVisao(a) - validadeNaVisao(x)
      || (ehMotorista() ? a.nome.localeCompare(x.nome, 'pt-BR') : a.pos - x.pos);
  }

  /** Filtros ativos, na ordem em que aparecem como etiqueta (cada um com ×). */
  function ativosPM() {
    const l = [];
    if (gerId !== 'todas') l.push({ k: 'ger', t: 'Gerenciadora: ' + G_POR_ID[gerId].nome });
    if (vinculo !== 'todos') l.push({ k: 'vinc', t: 'Vínculo: ' + V_POR_ID[vinculo].rotulo });
    camposDoAlvo().forEach((c) => {
      if (!wrF[c.id] || (c.multi && !wrF[c.id].length)) return;
      const valor = c.multi
        ? (wrF[c.id].length === 1 ? wrF[c.id][0] : wrF[c.id].length + ' selecionadas')
        : wrF[c.id];
      l.push({ k: 'wr:' + c.id, t: c.rotulo + ': ' + valor });
    });
    if (proprietarioF) l.push({ k: 'prop', t: 'Proprietário: ' + proprietarioF });
    if (filtro) l.push({ k: 'sit', t: rotuloDoFiltro() });
    return l;
  }

  function desenhar(el) {
    const todas = gerId === 'todas';
    const g = todas ? null : G_POR_ID[gerId];
    const A = A_POR_ID[alvo];
    const mot = ehMotorista();
    // Mostra os cards de situação (Pendência/Renovação/Em análise/Aprovado)
    // sempre que a visão tem dado — motorista, e agora o veículo pela OpenTech.
    const mostrarVered = mot || GERENCIADORAS.some(temDado);
    const nomeVisao = todas ? 'nas gerenciadoras' : 'na ' + g.nome;
    // Só no motorista uma gerenciadora sem integração vira tela vazia; no
    // veículo a lista aparece (placa e dono) e a situação fica "—".
    const semDadoNaVisao = mot && (todas ? !GERENCIADORAS.some(temDado) : !temDado(g));
    const cadastro = itensDoAlvo();
    const carregado = MOTORISTAS !== null;
    const conta0 = { motorista: (MOTORISTAS || []).length, cavalo: VEICULOS.cavalo.length, carreta: VEICULOS.carreta.length };

    const cab = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Pesquisa GR</h2>
          <p class="mudo">Validade da pesquisa de cada ${esc(A.um)} ${esc(nomeVisao)}</p></div>
        <div class="pcab__acoes">
          ${legendaFrescor()}
          <button class="btn" id="pb-filtros" aria-haspopup="dialog">${ic('filter_list')}Filtros${ativosPM().length
            ? `<span class="selo num">${ativosPM().length}</span>` : ''}</button>
          <button class="btn" id="pb-exportar" ${semDadoNaVisao || !cadastro.length ? 'disabled' : ''}>${ic('download')}Exportar</button>
        </div></div>
        <div class="abas pb-alvos" role="tablist" aria-label="O que pesquisar">
          ${ALVOS.map((a) => `<button role="tab" id="pb-aba-${a.id}" data-alvo="${a.id}" aria-selected="${a.id === alvo}"
            tabindex="${a.id === alvo ? 0 : -1}">${ic(a.ic)}${esc(a.rotulo)}${carregado ? `<span class="cont num">${conta0[a.id]}</span>` : ''}</button>`).join('')}
        </div>
        ${ativosPM().length ? `<div class="pcab__chips">
          ${ativosPM().map((a) => `<button class="chipf chipf--on" data-tirar="${a.k}" aria-label="Tirar o filtro ${esc(a.t)}">${esc(a.t)}${ic('close')}</button>`).join('')}
          <button class="btn btn--fantasma btn--pequeno" id="pb-limpar">Limpar filtros</button></div>` : ''}
      </section>`;

    if (MOTORISTAS === null && !erroCarga) {
      el.innerHTML = cab + C.esqueleto(6);
      ligar(el);
      return;
    }
    if (erroCarga) {
      el.innerHTML = cab + C.estado('erro', 'Não deu para carregar a lista',
        erroCarga + ' Nada foi perdido: tente de novo em alguns segundos.',
        '<button class="btn btn--pri" id="pb-tentar">' + ic('refresh') + 'Tentar de novo</button>');
      ligar(el);
      return;
    }

    const base = cadastro.filter(noRecorte);
    const nomeVinc = !mot || vinculo === 'todos' ? '' : V_POR_ID[vinculo].rotulo.toLowerCase();
    const comVinc = vinculo === 'sem' ? 'sem vínculo' : 'com vínculo ' + nomeVinc;
    const conta = Object.fromEntries(SIT.map((s) => [s.id, 0]));
    base.forEach((m) => { conta[situacaoNaVisao(m)] += 1; });
    const total = base.length;
    const b = busca.trim().toUpperCase();
    const bDig = b.replace(/\D/g, '');
    const lista = base
      .filter(casaFiltro)
      .filter((m) => casaBusca(m, b, bDig))
      .sort(ordem);
    const sig = [alvo, gerId, vinculo, JSON.stringify(wrF), proprietarioF, filtro, busca, ordColuna, ordCresc].join('|');
    if (sig !== assinatura) { assinatura = sig; limite = PASSO; }
    const visiveis = lista.slice(0, limite);
    const resta = lista.length - visiveis.length;
    const cVer = contaVer(base);
    const geral = todas ? ' Em "Todas", vale a situação mais grave entre as gerenciadoras com integração.' : '';
    const oVeic = alvo === 'cavalo' ? 'o cavalo' : 'a carreta';

    el.innerHTML = cab + (semDadoNaVisao ? C.estado('vazio',
      g.integracao === 'teste' ? 'Integração com a ' + g.nome + ' em teste' : 'Ainda não há integração com a ' + g.nome,
      (g.txt || 'Por enquanto não dá para consultar a pesquisa dos motoristas nesta gerenciadora.')
        + ' Sem integração não há dado: nenhum número é mostrado.') : `



      ${total ? '' : cadastro.length ? C.estado('filtro', 'Nenhum resultado com esses filtros',
        'Mude ou limpe os filtros (botão Filtros, no topo).') : mot ? C.estado('vazio', 'Nenhum motorista no cadastro',
        'Quando houver condutores cadastrados, a situação da pesquisa de cada um aparece aqui.')
        : C.estado('vazio', alvo === 'cavalo' ? 'Nenhum cavalo na frota ativa' : 'Nenhuma carreta na frota ativa',
          'Quando o robô de veículos trouxer a placa (frota ativa do Datapar), ' + oVeic + ' aparece aqui.')}

      <div class="grade-kpis grade-kpis--4">${mostrarVered ? VEREDITOS.map((v) => kpiFiltro(v.id,
        kpi(v.rotulo, total ? cVer[v.id] : null, v.apoio, cVer[v.id] ? v.chip : null,
          v.ajuda + ' Clique para ver só esses na lista.' + geral))).join('') : kpisVeiculo(base, A)}
      </div>

      ${total ? `<section class="cartao cartao--tabela">
        <div class="ferramentas" style="padding:12px 14px">
          <div class="busca"><label class="sr" for="pb-busca">Buscar ${esc(A.um)}</label>${ic('search')}
            <input id="pb-busca" type="search" placeholder="${mot ? 'Nome ou dígitos do CPF' : 'Placa, proprietário ou motorista'}" value="${esc(busca)}" autocomplete="off"></div>
          <label class="sr" for="pb-sit">Situação${todas ? ' (a mais grave entre as gerenciadoras)' : ''}</label>
          <select id="pb-sit" class="pb-sel">
            <option value="">Todas as situações (${total})</option>
            ${VEREDITOS.map((v) => `<option value="${v.id}" ${filtro === v.id ? 'selected' : ''} ${cVer[v.id] || filtro === v.id ? '' : 'disabled'}>${esc(v.rotulo)} (${cVer[v.id]})</option>`).join('')}
          </select>
          <span class="direita mudo num" style="font-size:.88rem" aria-live="polite">${lista.length} de ${total}</span>
        </div>
        ${lista.length ? (todas ? tabelaTodas(visiveis) : tabelaUma(visiveis, g)) + (resta ? `<div class="pb-mais">
            <span class="mudo num">Mostrando ${visiveis.length} de ${lista.length}</span>
            <button class="btn" id="pb-mais">${ic('expand_more')}Mostrar mais ${Math.min(PASSO, resta)}</button></div>` : '')
          : C.estado('filtro', 'Nenhum resultado com esse filtro', 'Escolha outra situação ou mude a busca.')}
      </section>
      <p class="nota">${ic('info')} ${mot ? `A lista mostra a última resposta guardada de cada motorista e não consulta nenhuma gerenciadora ao abrir.
        ${todas ? 'Para atualizar, escolha a gerenciadora em Filtros ou abra o motorista.'
          : 'Só o botão <b>Atualizar</b> consulta a ' + esc(g.nome) + ','} Há um limite de ${TETO_POR_MIN} atualizações por minuto por pessoa.
        O vínculo (agregado, terceiro, frota, candidato) vem da classificação no Datapar (só ativos): quem não está no Datapar aparece como "Sem vínculo".`
        : `A frota vem do Datapar (robô de veículos, só os ativos); a situação e a validade, da Opentech por placa.
        O proprietário e os motoristas que vieram com ${alvo === 'cavalo' ? 'o cavalo' : 'a carreta'} vêm do Forms. Abra a linha para ver os motoristas e o conjunto.`}</p>` : ''}`);

    ligar(el);
  }

  /** Cards do cavalo/da carreta: o que as solicitações do Forms respondem hoje. */
  function kpisVeiculo(base, A) {
    const total = base.length;
    const donos = new Set(base.map(propDe).filter(Boolean)).size;
    const semDono = base.filter((v) => !v.proprietario).length;
    const emConjunto = base.filter((v) => v.pares.length).length;
    const comOutro = alvo === 'cavalo' ? 'uma carreta' : 'um cavalo';
    return `
      ${kpi(A.rotulo, total, proprietarioF ? 'com os filtros' : 'nas solicitações do Forms', null,
        'Placas diferentes que vieram no campo "Placa ' + (alvo === 'cavalo' ? 'Cavalo' : 'Carreta') + '" do Forms.')}
      ${kpi('Proprietários', total ? donos : null, semDono ? semDono + ' sem proprietário informado' : 'todos com proprietário', null,
        'Quantos proprietários diferentes. Vale o proprietário da solicitação mais recente de cada placa.')}
      ${kpi('Em conjunto', total ? emConjunto : null, 'vieram com ' + comOutro, null,
        'Placas que vieram na mesma solicitação que ' + comOutro + '.')}
      ${kpi('Sem consulta', total || null, 'pesquisa de placa sem integração', null,
        'Nenhuma gerenciadora tem a pesquisa de placa integrada ainda. Não conta como aprovado nem reprovado.')}`;
  }

  function kpi(rotulo, valor, apoio, tom, info) {
    return P.kpi({ rotulo, valor, apoio, tom, info });
  }

  /** Card que filtra a lista ao clicar. `id` vazio = tirar o filtro.
      Fica como role="button" com tabindex para funcionar no teclado também:
      quem navega por Tab chega nele e Enter/Espaço aplicam o filtro. */
  function kpiFiltro(id, html) {
    // O card "Motoristas" (id vazio) nunca fica marcado: ele é o "sem filtro",
    // e um selo "filtrando" permanente ali só confundiria.
    const ligado = !!id && filtro === id;
    return `<div class="kpi-clic${ligado ? ' kpi-clic--on' : ''}" role="button" tabindex="0"
      data-kpi="${id}" aria-pressed="${ligado}"
      title="${id ? (ligado ? 'Clique para tirar este filtro' : 'Clique para filtrar a lista') : 'Clique para mostrar todos'}">${html}</div>`;
  }

  /* ---- Uma gerenciadora: situação, validade, consulta e Atualizar --------- */
  function tabelaUma(lista, g) {
    return `<div class="grade-caixa"><table class="grade pb-grade">
      <thead><tr>${thOrd('nome', rotuloColuna())}${thOrd('proprietario', 'Proprietário')}<th><span>Situação</span></th>
        <th><span>Validade</span></th><th class="grade-esconde-movel"><span>Última consulta</span></th>
        <th class="dir"><span>Ação</span></th></tr></thead>
      <tbody>${lista.map((m) => linhaUma(m, g)).join('')}</tbody></table></div>`;
  }
  /** Título da primeira coluna: Motorista, Cavalo ou Carreta. */
  const rotuloColuna = () => ({ motorista: 'Motorista', cavalo: 'Cavalo', carreta: 'Carreta' })[alvo];
  /** Cabeçalho clicável (ordem alfabética, A→Z ou Z→A) para "Motorista"/"Proprietário". */
  function thOrd(id, rotulo, attrs) {
    const on = ordColuna === id;
    return `<th ${attrs || ''} ${on ? `aria-sort="${ordCresc ? 'ascending' : 'descending'}"` : ''}>
      <button data-ord="${id}">${esc(rotulo)}${ic(on ? (ordCresc ? 'arrow_up' : 'arrow_down') : 'swap_vert', 'ord')}</button></th>`;
  }
  function celNome(m, extra) {
    if (!ehMotorista()) return celPlaca(m, extra);
    const o = O_POR_ID[origemDe(m)];
    return `<td class="c-nome${extra || ''}"><span class="principal-txt">${esc(m.nome)}</span><span class="sub"><span class="num">CPF ${esc(cpfDe(m))}</span> · ${esc(V_POR_ID[vinculoDe(m)].rotulo)}
      · <span class="pb-origem pb-origem--${o.id}" title="De onde veio: ${esc(o.rotulo)}">${esc(o.curto)}</span></span></td>`;
  }
  /** Cavalo/carreta: a placa e o motorista da solicitação mais recente (+ quantos outros). */
  function celPlaca(v, extra) {
    // Subtítulo: vínculo (da Classificação do WR) · tipo (da coluna Frota do WR).
    const sub = [V_POR_ID[v.vinculo || 'sem'].rotulo, v.tipo_veiculo].filter(Boolean).join(' · ');
    return `<td class="c-nome${extra || ''}"><span class="principal-txt num pb-placa">${esc(v.placa)}</span><span class="sub">${esc(sub)}</span></td>`;
  }
  /** Proprietário que acompanhou o motorista no Forms (o da solicitação mais nova). */
  function celProp(m, extra) {
    const p = propDe(m);
    return `<td class="pb-prop${extra || ''}">${p ? esc(p) : '<span class="mudo" title="Nenhuma solicitação com proprietário preenchido">—</span>'}</td>`;
  }
  function linhaUma(m, g) {
    const r = registro(m, g);
    const v = textoValidade(r);
    // Motorista: chip quando há resposta guardada. Veículo: chip quando a
    // gerenciadora é integrada para placa (OpenTech) — "sem dado" se ainda não
    // foi coletado, nunca "—" (que seria "sem integração").
    const temSit = ehMotorista() ? !!r : temDado(g);
    return `<tr tabindex="0" data-abrir="${esc(m.chave)}" aria-label="Abrir ${esc(m.nome)}">
      ${celNome(m)}
      ${celProp(m)}
      <td>${temSit ? chipSit(situacaoDe(r)) : '<span class="mudo" title="Sem integração com a ' + esc(g.nome) + '">—</span>'}</td>
      <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
      <td class="nw mudo grade-esconde-movel">${esc(textoConsulta(r))}</td>
      <td class="dir nw">${botaoAtualizar(m, g)}</td>
    </tr>`;
  }
  function botaoAtualizar(m, g) {
    // Veículo não tem consulta manual por placa: a pesquisa de placa é atualizada
    // só pela coleta automática. A ação fica "—" (igual para OpenTech e BrasilRisk).
    if (!ehMotorista()) return '<span class="mudo" title="A pesquisa de placa é atualizada automaticamente, sem consulta manual">—</span>';
    if (!m.brk) return '<span class="mudo" title="A pesquisa de placa ainda não está integrada">—</span>';
    const r = registro(m, g);
    const chave = m.chave + '|' + g.id;
    const h = r ? horasDesde(r.consultado_em) : null;
    const recente = h != null && h < COOLDOWN_MIN / 60;
    const libera = recente ? horaLiberada(r.consultado_em) : '';
    const rot = ocupado === chave ? 'Consultando…' : recente ? 'Atualizado' : 'Atualizar';
    return `<button class="btn btn--pequeno" data-atualizar="${chave}"
      ${!ativa || ocupado || recente || !r ? 'disabled' : ''}
      title="${!r ? 'Sem integração com a ' + esc(g.nome) : !ativa ? 'Integração desligada neste ambiente'
        : recente ? 'Consultado há menos de ' + COOLDOWN_MIN + ' minutos. Pode atualizar de novo às ' + libera : 'Consultar este motorista na ' + esc(g.nome) + ' agora'}">
      ${ic(ocupado === chave ? 'sync' : 'refresh')}${rot}</button>`;
  }

  /** Hora (HH:MM, horário de Brasília) em que o motorista pode ser atualizado de novo. */
  function horaLiberada(consultadoEm) {
    const d = window.comoData ? window.comoData(consultadoEm) : new Date(consultadoEm);
    if (!d || isNaN(d)) return '';
    return new Date(d.getTime() + COOLDOWN_MIN * 60000)
      .toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }

  /* ---- Todas: duas colunas (Situação, Validade) por gerenciadora ---------- */
  function tabelaTodas(lista) {
    return `<div class="grade-caixa"><table class="grade pb-grade pb-grade--todas">
      <thead>
        <tr>${thOrd('nome', rotuloColuna(), 'rowspan="2" class="pb-fixa"')}${thOrd('proprietario', 'Proprietário', 'rowspan="2" class="pb-prop"')}
          ${GERENCIADORAS.map((g) => `<th colspan="2" class="pb-ger-th" style="--pg:${g.cor}"><span><i class="pb-pino" aria-hidden="true"></i>${esc(g.nome)}
            ${rotuloIntegracao(g) ? `<small class="pb-semint">${esc(rotuloIntegracao(g))}</small>` : ''}</span></th>`).join('')}</tr>
        <tr>${GERENCIADORAS.map((g) => `<th class="pb-ini pb-sub" style="--pg:${g.cor}"><span>Situação</span></th><th class="pb-sub" style="--pg:${g.cor}"><span>Validade</span></th>`).join('')}</tr>
      </thead>
      <tbody>${lista.map((m) => `<tr tabindex="0" data-abrir="${esc(m.chave)}" aria-label="Abrir ${esc(m.nome)}">
        ${celNome(m, ' pb-fixa')}
        ${celProp(m)}
        ${GERENCIADORAS.map((g) => {
          const r = registro(m, g);
          if (!r) return `<td class="pb-ini mudo" style="--pg:${g.cor}">—</td><td class="mudo">—</td>`;
          const v = textoValidade(r);
          return `<td class="pb-ini nw" style="--pg:${g.cor}">${chipSit(situacaoDe(r), true)}</td>
            <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>`;
        }).join('')}
      </tr>`).join('')}</tbody></table></div>`;
  }

  function ligar(el) {
    const bf = $('#pb-filtros', el);
    if (bf) bf.addEventListener('click', () => abrirFiltros(el));
    const bfr = $('#pb-frescor', el);
    if (bfr) bfr.addEventListener('click', () => abrirRecentes());
    // A legenda envelhece sozinha, sem recarregar a tela nem chamar a API.
    if (relogio) clearInterval(relogio);
    relogio = setInterval(() => {
      const f = $('#pb-frescor', el);
      if (!f || !f.isConnected) { clearInterval(relogio); relogio = null; return; }
      const alvo = $('.pb-frescor-txt', f) || f;
      const q = haQuantoTempo(frescorDoAlvo());
      if (q) alvo.textContent = 'Atualizado ' + q + ' · ' + textoProxima();
    }, 60000);
    $$('[data-tirar]', el).forEach((b2) => b2.addEventListener('click', () => {
      tirarFiltro(b2.dataset.tirar); desenhar(el);
      const f = $('#pb-filtros', el); if (f) f.focus();
    }));
    const bl = $('#pb-limpar', el);
    if (bl) bl.addEventListener('click', () => {
      ['ger', 'vinc', 'prop', 'sit'].concat(camposDoAlvo().map((c) => 'wr:' + c.id)).forEach(tirarFiltro); desenhar(el);
      const f = $('#pb-filtros', el); if (f) f.focus();
    });
    const mais = $('#pb-mais', el);
    if (mais) mais.addEventListener('click', () => {
      const y = window.scrollY; limite += PASSO; desenhar(el); window.scrollTo(0, y);
      const n = $('#pb-mais', el); if (n) n.focus();
    });
    const tentar = $('#pb-tentar', el);
    if (tentar) tentar.addEventListener('click', () => carregar(el));
    const ex = $('#pb-exportar', el);
    if (ex) ex.addEventListener('click', () => exportar());
    const fs = $('#pb-sit', el);
    if (fs) fs.addEventListener('change', () => { filtro = fs.value || null; desenhar(el); });
    $$('[data-ord]', el).forEach((b) => b.addEventListener('click', () => {
      if (ordColuna === b.dataset.ord) ordCresc = !ordCresc;
      else { ordColuna = b.dataset.ord; ordCresc = true; }
      desenhar(el);
    }));
    // Cards: clicar aplica (ou tira) o filtro daquele recorte.
    $$('[data-kpi]', el).forEach((c) => {
      const aplicar = () => {
        const id = c.dataset.kpi;
        filtro = !id || filtro === id ? null : id;
        desenhar(el);
        const volta = $(`[data-kpi="${id}"]`, el); if (volta) volta.focus();
      };
      c.addEventListener('click', aplicar);
      c.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aplicar(); }
      });
    });
    const bb = $('#pb-busca', el);
    let t;
    if (bb) bb.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        busca = bb.value; desenhar(el);
        const n = $('#pb-busca', el); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      }, 250);
    });
    $$('[data-atualizar]', el).forEach((b2) => b2.addEventListener('click', (e) => {
      e.stopPropagation(); atualizar(b2.dataset.atualizar, el);
    }));
    $$('[data-abrir]', el).forEach((tr) => {
      const ab = () => detalhe(tr.dataset.abrir, el);
      tr.addEventListener('click', ab);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) ab(); });
    });
    // Abas Motoristas / Cavalos / Carretas: clique, e setas no teclado (padrão de tablist).
    const abas = $$('[data-alvo]', el);
    abas.forEach((b2, i) => {
      b2.addEventListener('click', () => trocarAlvo(b2.dataset.alvo, el));
      b2.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        trocarAlvo(abas[(i + d + abas.length) % abas.length].dataset.alvo, el);
      });
    });
  }

  function trocarAlvo(novo, el) {
    if (!A_POR_ID[novo]) return;
    if (novo !== alvo) {
      alvo = novo; C.PREF.gravar('pesq-alvo', alvo); filtro = null; busca = '';
      // Os campos do WR são outros entre motorista e veículo: zera o estado.
      Object.keys(wrF).forEach((k) => delete wrF[k]);
      desenhar(el);
    }
    const a = $('#pb-aba-' + alvo, el); if (a) a.focus();
  }

  /* ---- Aba lateral de filtros (a mesma peça do Acompanhamento) ----------- */
  function trocarGerenciadora(novo) {
    if (novo === gerId) return;
    gerId = novo; C.PREF.gravar('pesq-gerenciadora', gerId); filtro = null; busca = '';
  }
  function tirarFiltro(k) {
    if (k === 'ger') trocarGerenciadora('todas');
    if (k === 'vinc') { vinculo = 'todos'; C.PREF.gravar('pesq-vinculo', vinculo); filtro = null; }
    if (k.indexOf('wr:') === 0) { delete wrF[k.slice(3)]; filtro = null; }
    if (k === 'prop') { proprietarioF = ''; filtro = null; }
    if (k === 'sit') filtro = null;
  }
  function abrirFiltros(el) {
    const cadastro = itensDoAlvo();
    const mot = ehMotorista();
    // Quantos itens cada proprietário tem: a busca mostra o número ao lado do
    // nome, para quem procura saber o tamanho do que vai filtrar.
    const porDono = {};
    cadastro.forEach((m) => { const d = propDe(m); if (d) porDono[d] = (porDono[d] || 0) + 1; });
    const donos = Object.keys(porDono).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    // As contas da gaveta seguem o recorte da tela (vínculo, campos do WR,
    // proprietário), as mesmas dos cards — senão o número aqui dentro
    // contradiria o número lá fora.
    const noRec = cadastro.filter(noRecorte);
    const cVerF = contaVer(noRec);

    /* A explicação de cada campo fica no (i), não em parágrafo: a gaveta tem
       oito filtros e virava uma parede de texto. O conteúdo continua ali. */
    const campoF = (rot, dentro, ajuda, largo) => `<label class="campo gf__campo${largo ? ' gf__campo--largo' : ''}">
      <span>${esc(rot)}${ajuda ? C.info(ajuda) : ''}</span>${dentro}</label>`;
    const secao = (icone, titulo, dentro) => `<section class="gf__sec">
      <header class="gf__cab">${ic(icone)}<h3>${esc(titulo)}</h3></header>
      <div class="gf__grade">${dentro}</div></section>`;

    const ajudaSit = 'Cada ' + A_POR_ID[alvo].um + ' está em um dos quatro, e os quatro somam o total. '
      + VEREDITOS.map((v) => v.rotulo + ': ' + v.ajuda).join(' ');
    const selGer = `<select id="pf-ger">
      <option value="todas" ${gerId === 'todas' ? 'selected' : ''}>Todas</option>
      ${GERENCIADORAS.map((x) => `<option value="${x.id}" ${x.id === gerId ? 'selected' : ''}>${esc(x.nome)}${rotuloIntegracao(x) ? ' (' + esc(rotuloIntegracao(x)) + ')' : ''}</option>`).join('')}
    </select>`;
    const selSit = `<select id="pf-sit">
      <option value="">Todas (${noRec.length})</option>
      ${VEREDITOS.map((v) => `<option value="${v.id}" ${filtro === v.id ? 'selected' : ''} ${cVerF[v.id] || filtro === v.id ? '' : 'disabled'}>${esc(v.rotulo)} (${cVerF[v.id]})</option>`).join('')}
    </select>`;
    const selVinc = `<select id="pf-vinc">
      <option value="todos" ${vinculo === 'todos' ? 'selected' : ''}>Todos (${cadastro.length})</option>
      ${VINCULOS.map((v) => {
        const n = cadastro.filter((m) => vinculoDe(m) === v.id).length;
        return `<option value="${v.id}" ${vinculo === v.id ? 'selected' : ''} ${n || vinculo === v.id ? '' : 'disabled'}>${esc(v.rotulo)} (${n})</option>`;
      }).join('')}
    </select>`;
    const camposWR = camposDoAlvo().map((c) => {
      const vals = valoresWR(cadastro, c.id);
      // Campo que o WR não preencheu em ninguém não vira caixa vazia na tela.
      if (!vals.length) return '';
      // Classificação marca quantas o time quiser (um botão que abre a lista
      // com checkbox); os outros campos continuam um select de valor único,
      // que é o que faz sentido pra UF, categoria etc.
      if (c.multi) {
        const sel = new Set([].concat(wrF[c.id] || []));
        const rot = !sel.size ? 'Todos' : sel.size === 1 ? [...sel][0] : sel.size + ' selecionadas';
        return campoF(c.rotulo, `<div class="gf__multi" id="pf-wr-${c.id}">
          <button type="button" class="gf__multi-bot" aria-haspopup="listbox" aria-expanded="false" aria-controls="pf-wr-${c.id}-ops">
            <span data-rot>${esc(rot)}</span>${ic('expand_more')}
          </button>
          <ul class="gf__ops gf__ops--check" id="pf-wr-${c.id}-ops" role="listbox" aria-multiselectable="true" hidden>
            ${vals.map((x) => `<li role="option"><label><input type="checkbox" value="${esc(x.v)}" ${sel.has(x.v) ? 'checked' : ''}>
              <span>${esc(x.v)}</span><span class="n">${x.n}</span></label></li>`).join('')}
          </ul>
        </div>`, c.ajuda + ' Quem não está no WR não entra nesta conta.', c.largo);
      }
      // O "Todos" vai sem número de propósito: estas contas são só de quem
      // está no WR, e um total maior ao lado delas pareceria erro.
      return campoF(c.rotulo, `<select id="pf-wr-${c.id}">
        <option value="">Todos</option>
        ${vals.map((x) => `<option value="${esc(x.v)}" ${wrF[c.id] === x.v ? 'selected' : ''}>${esc(x.v)} (${x.n})</option>`).join('')}
      </select>`, c.ajuda + ' Quem não está no WR não entra nesta conta.', c.largo);
    }).join('');
    const buscaProp = `<div class="gf__busca">
      <input type="search" id="pf-prop" role="combobox" aria-expanded="false" aria-controls="pf-prop-ops"
        aria-autocomplete="list" value="${esc(proprietarioF)}" placeholder="Digite para procurar" autocomplete="off">
      <button type="button" class="gf__abre" id="pf-prop-abre" aria-label="Ver a lista de proprietários">${ic('expand_more')}</button>
      <ul class="gf__ops" id="pf-prop-ops" role="listbox" aria-label="Proprietários" hidden></ul>
    </div>`;

    C.gaveta({
      titulo: 'Filtros',
      sub: 'Vazio significa "todos". Os filtros mudam os cards e a lista.',
      corpo: `<div class="gf">
        ${secao('verified_user', 'Pesquisa',
          campoF('Gerenciadora', selGer, '"Todas" mostra uma coluna por gerenciadora. A BrasilRisk cobre motorista; a Opentech, motorista (por CPF) e veículo (por placa).', true)
          + campoF('Situação', selSit, ajudaSit, true))}
        ${mot ? secao('person', 'Motorista',
          campoF('Vínculo', selVinc, 'Vem da classificação do motorista no Datapar (só os ativos).') + camposWR)
          : secao('local_shipping', 'Veículo',
          campoF('Vínculo', selVinc, 'O vínculo do veículo, da coluna Classificação do WR: Frota (próprio = Jomed), Agregado ou Terceiro.') + camposWR)}
        ${secao('business', 'Proprietário',
          campoF(mot ? 'Nome do proprietário' : 'Proprietário da placa', buscaProp, null, true))}
      </div>`,
      pe: `<button class="btn" data-acao="limpar">Limpar tudo</button><button class="btn btn--pri" data-acao="aplicar">Aplicar</button>`,
      aoAbrir: (g) => {
        const voltar = () => { const f = $('#pb-filtros', el); if (f) f.focus(); };
        $('[data-acao=limpar]', g).addEventListener('click', () => {
          ['ger', 'vinc', 'prop', 'sit'].concat(camposDoAlvo().map((c) => 'wr:' + c.id)).forEach(tirarFiltro);
          C.fecharCamada(); desenhar(el); voltar();
        });
        $('[data-acao=aplicar]', g).addEventListener('click', () => {
          trocarGerenciadora($('#pf-ger', g).value);
          camposDoAlvo().forEach((c) => {
            if (c.multi) {
              const ops = $('#pf-wr-' + c.id + '-ops', g);
              if (!ops) return;
              const novo = [...ops.querySelectorAll('input:checked')].map((i) => i.value);
              const velho = wrF[c.id] || [];
              if (novo.length === velho.length && novo.every((v) => velho.includes(v))) return;
              if (novo.length) wrF[c.id] = novo; else delete wrF[c.id];
              filtro = null;
              return;
            }
            const campoWR = $('#pf-wr-' + c.id, g);
            if (!campoWR) return;
            const novo = campoWR.value;
            if (novo === (wrF[c.id] || '')) return;
            if (novo) wrF[c.id] = novo; else delete wrF[c.id];
            filtro = null;
          });
          const v = $('#pf-vinc', g) ? $('#pf-vinc', g).value : vinculo;
          if (v !== vinculo) { vinculo = v; C.PREF.gravar('pesq-vinculo', vinculo); filtro = null; }
          const p = $('#pf-prop', g).value.trim();
          if (p !== proprietarioF) { proprietarioF = p; filtro = null; }
          // Por último: trocar vínculo, campo do WR ou proprietário zera a
          // situação, então ler este campo depois é o que faz valer os dois
          // de uma vez ("Frota + Pendência").
          if ($('#pf-sit', g)) filtro = $('#pf-sit', g).value || null;
          C.fecharCamada(); desenhar(el); voltar();
        });

        /* ---- Classificação (e qualquer outro campo do WR marcado "multi"):
           botão que abre uma lista de checkbox, no lugar do select de valor
           único. O rótulo do botão acompanha o que está marcado.           */
        camposDoAlvo().filter((c) => c.multi).forEach((c) => {
          const wrap = $('#pf-wr-' + c.id, g);
          if (!wrap) return;
          const bot = $('.gf__multi-bot', wrap);
          const ops = $('#pf-wr-' + c.id + '-ops', g);
          const rot = $('[data-rot]', bot);
          const fecharMulti = () => { ops.hidden = true; bot.setAttribute('aria-expanded', 'false'); };
          bot.addEventListener('click', () => {
            if (!ops.hidden) { fecharMulti(); return; }
            ops.hidden = false; bot.setAttribute('aria-expanded', 'true');
          });
          ops.addEventListener('change', () => {
            const marcados = [...ops.querySelectorAll('input:checked')];
            rot.textContent = !marcados.length ? 'Todos'
              : marcados.length === 1 ? marcados[0].value
              : marcados.length + ' selecionadas';
          });
          g.addEventListener('click', (e) => { if (!e.target.closest('#pf-wr-' + c.id)) fecharMulti(); });
        });

        /* ---- Busca de proprietário: lista rolável que filtra ao digitar ----
           São centenas de nomes; uma lista fixa não se procura e o datalist
           do navegador não deixa ver quantos motoristas cada um tem.       */
        const cx = $('#pf-prop', g);
        const ops = $('#pf-prop-ops', g);
        let marcado = -1;
        function pintar() {
          const t = cx.value.trim();
          const achados = donos.filter((d) => !t || semAcento(d).includes(semAcento(t)));
          const mostra = achados.slice(0, 200);
          marcado = -1;
          ops.innerHTML = mostra.length
            ? mostra.map((d) => `<li role="option" aria-selected="false" data-dono="${esc(d)}">${esc(d)}<span class="n">${porDono[d]}</span></li>`).join('')
              + (achados.length > mostra.length ? `<li class="gf__vazio">e mais ${achados.length - mostra.length}: escreva um pedaço do nome</li>` : '')
            : '<li class="gf__vazio">Nenhum proprietário com esse nome</li>';
          ops.hidden = false;
          cx.setAttribute('aria-expanded', 'true');
        }
        const fechar = () => { ops.hidden = true; cx.setAttribute('aria-expanded', 'false'); };
        const marcar = (n) => {
          const its = [...ops.querySelectorAll('li[data-dono]')];
          if (!its.length) return;
          marcado = (n + its.length) % its.length;
          its.forEach((x, i) => x.setAttribute('aria-selected', i === marcado ? 'true' : 'false'));
          if (its[marcado].scrollIntoView) its[marcado].scrollIntoView({ block: 'nearest' });
        };
        if (cx) {
          cx.addEventListener('input', pintar);
          cx.addEventListener('focus', pintar);
          $('#pf-prop-abre', g).addEventListener('click', () => { if (ops.hidden) { cx.focus(); pintar(); } else fechar(); });
          ops.addEventListener('mousedown', (e) => {
            const li = e.target.closest('li[data-dono]');
            if (!li) return;
            e.preventDefault();          // não tira o foco do campo
            cx.value = li.dataset.dono; fechar();
          });
          cx.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (ops.hidden) pintar(); marcar(marcado + 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(marcado - 1); }
            else if (e.key === 'Escape' && !ops.hidden) { e.preventDefault(); fechar(); }
            else if (e.key === 'Enter') {
              e.preventDefault();
              const its = [...ops.querySelectorAll('li[data-dono]')];
              if (!ops.hidden && marcado >= 0 && its[marcado]) { cx.value = its[marcado].dataset.dono; fechar(); }
              else $('[data-acao=aplicar]', g).click();
            }
          });
          g.addEventListener('click', (e) => { if (!e.target.closest('.gf__busca')) fechar(); });
        }
      },
    });
  }

  /* ======================================================================== */
  /* Dados                                                                     */
  /* ======================================================================== */
  async function buscarLista() {
    const r = await fetch('/api/pesquisa-brk', { headers: { Accept: 'application/json' } });
    if (r.status === 401) { window.location.href = '/login'; return new Promise(() => {}); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.erro || 'O servidor não respondeu.');
    ativa = !!j.ativa;
    atualizacao = j.atualizacao || null;
    // Cavalos e carretas: a ordem do servidor já é "solicitação mais nova primeiro" (pos guarda isso).
    const vs = j.veiculos || {};
    VEICULOS = {};
    ['cavalo', 'carreta'].forEach((tipo) => {
      VEICULOS[tipo] = (vs[tipo] || []).map((v, pos) => ({
        chave: tipo + ':' + String(v.placa).replace(/[^A-Z0-9]/gi, ''), tipo, pos,
        nome: v.placa, placa: v.placa,
        proprietario: v.proprietario || null,
        motoristas: v.motoristas || [], pares: v.pares || [],
        solicitacoes: v.solicitacoes || 0, ultima: v.ultima_solicitacao || null,
        // vínculo (frota/agregado/terceiro), tipo (coluna Frota do WR) e as pesquisas
        // de VEÍCULO (OpenTech e BrasilRisk, por placa).
        vinculo: v.vinculo || null, tipo_veiculo: v.tipo_veiculo || null,
        wr: v.wr || null,               // classificação crua, tipo, idade e rastreador do WR (viram filtro)
        brk: v.brk || null, opentech: v.opentech || null,
      }));
    });
    // A coluna BrasilRisk do veículo só "acende" quando já há pesquisa de placa
    // guardada (a coleta começa desligada): sem nenhuma, segue mostrando "—".
    temBrkVeic = ['cavalo', 'carreta'].some((tp) => (VEICULOS[tp] || []).some((v) => v.brk));
    // A chave do motorista é o CPF (só dígitos): nem todo motorista está em
    // condutores (quem veio do Forms ou do Datapar não tem id). Fica no DOM, nunca na URL.
    return (j.itens || []).map((it) => ({
      chave: chaveDoCpf(it.cpf),
      id: it.condutor_id || null,
      cavalos: it.cavalos || [],
      carretas: it.carretas || [],
      nome: it.nome || 'Sem nome',
      cpf: it.cpf || null,
      proprietario: it.proprietario || null, // do Forms: a solicitação mais nova com proprietário
      vinculo: it.vinculo || null,           // da classificação no Datapar
      origens: it.origens || [],
      forms: it.forms || null,
      datapar: it.datapar || null,
      brk: it,
      opentech: it.opentech || null,
    }));
  }

  async function carregar(el) {
    erroCarga = null;
    MOTORISTAS = null;
    desenhar(el);
    try {
      MOTORISTAS = await buscarLista();
    } catch (e) {
      erroCarga = e.message || 'O servidor não respondeu.';
    }
    desenhar(el);
  }

  /* ---- "Atualizar": uma consulta, com todas as travas do serviço ---------- */
  const MENSAGEM_POR_STATUS = {
    422: 'O CPF deste motorista no cadastro é inválido. Corrija o cadastro para consultar.',
    404: 'Este motorista não está mais no cadastro.',
    503: 'A consulta à gerenciadora está desligada neste ambiente.',
    429: 'Muitas consultas seguidas: a gerenciadora pede um intervalo. Tente de novo em instantes.',
    502: 'A gerenciadora não respondeu. A tela continua com a última consulta guardada.',
  };
  async function atualizar(chave, el) {
    const [chaveM, gid] = chave.split('|');
    const m = (MOTORISTAS || []).find((x) => x.chave === chaveM);
    const g = G_POR_ID[gid];
    if (!m || !g || !registro(m, g) || !ativa) return;
    const agora = Date.now();
    while (minhasAtualizacoes.length && agora - minhasAtualizacoes[0] > 60000) minhasAtualizacoes.shift();
    if (minhasAtualizacoes.length >= TETO_POR_MIN) {
      const espera = Math.ceil((60000 - (agora - minhasAtualizacoes[0])) / 1000);
      C.toast('Você já fez ' + TETO_POR_MIN + ' atualizações neste minuto. Tente de novo em ' + espera + ' s.', 'hourglass');
      return;
    }
    minhasAtualizacoes.push(agora);
    ocupado = chave; redesenhar(el);
    let msg, icone;
    try {
      // No cadastro de condutores: pelo id. Veio do Forms/Datapar: CPF no corpo (nunca na URL).
      const r = await fetch(m.id ? '/api/pesquisa-brk/' + encodeURIComponent(m.id) + '/consultar' : '/api/pesquisa-brk/consultar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(m.id ? { forcar: true } : { forcar: true, cpf: m.cpf }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.origem === 'brk') {
        msg = 'Consulta feita na ' + g.nome + ': ' + SIT_POR_ID[situacaoDe(j)].rotulo + '.'; icone = 'check';
      } else if (j.ok) {
        msg = j.aviso || 'Mostrando o resultado guardado.'; icone = j.origem === 'cache-antigo' ? 'warning' : 'info';
      } else {
        msg = MENSAGEM_POR_STATUS[r.status] || j.erro || 'Não foi possível consultar agora.'; icone = 'error';
      }
    } catch (e) {
      msg = 'Sem conexão com o servidor. Nada foi alterado.'; icone = 'error';
    }
    try { MOTORISTAS = await buscarLista(); } catch (e) { /* mantém a lista que já está na tela */ }
    ocupado = null;
    redesenhar(el);
    C.toast(msg, icone);
  }

  /** Redesenha a página e, se a janela de detalhe estiver aberta, ela também. */
  function redesenhar(el) {
    desenhar(el);
    const aberta = document.querySelector('[data-pb-detalhe]');
    if (aberta) { C.fecharCamada(); detalhe(aberta.dataset.pbDetalhe, el); }
  }

  /** Motorista ('m:<id>') ou veículo ('cavalo:<placa>' / 'carreta:<placa>'), sem filtro nenhum. */
  function acharItem(chave) {
    const tipo = String(chave).split(':')[0];
    const lista = tipo === 'm' ? MOTORISTAS || [] : VEICULOS[tipo] || [];
    return lista.find((x) => x.chave === chave) || null;
  }
  const chaveDaPlaca = (tipo, placa) => tipo + ':' + String(placa).replace(/[^A-Z0-9]/gi, '');
  const donoDaPlaca = (tipo, placa) => { const v = acharItem(chaveDaPlaca(tipo, placa)); return v ? v.proprietario : null; };
  const dataCurta = (txt) => { const d = dataDe(txt); return d ? d.toLocaleDateString('pt-BR') : null; };
  const txtDono = (p) => (p ? esc(p.toLocaleUpperCase('pt-BR')) : '<span class="mudo">Não informado no Forms</span>');
  const botaoIr = (chave, rot) => (acharItem(chave)
    ? `<button class="btn btn--pequeno" data-ir="${esc(chave)}" aria-label="Abrir ${esc(rot)}">${ic('open_in_new')}Abrir</button>` : '<span class="mudo">—</span>');

  /* ---- Detalhe em janela ----------------------------------------------------
     Motorista: os cards do cadastro (como a janela da solicitação), a pesquisa
     na BrasilRisk, uma linha por gerenciadora e os cavalos e carretas dele, com
     a quem cada um pertence. Cavalo/carreta: a quem pertence, os motoristas
     que vieram com a placa e o conjunto (cavalo <-> carreta).               */
  const CODIGOS_BRK = { 1: 'Não existe ou vencida', 2: 'Pesquisa em andamento', 3: 'Problema no cadastro',
    4: 'Problema no SIPA', 5: 'Apto', 7: 'Sem viagens (PGR)' };
  function detalhe(chave, el) {
    const item = acharItem(chave);
    if (!item) return;
    const ligarJanela = (jan) => {
      $$('[data-atualizar]', jan).forEach((b2) => b2.addEventListener('click', (e) => {
        e.stopPropagation(); atualizar(b2.dataset.atualizar, el);
      }));
      // "Abrir" dentro da janela: troca para o motorista / a placa ligada.
      $$('[data-ir]', jan).forEach((b2) => b2.addEventListener('click', () => {
        const destino = b2.dataset.ir; C.fecharCamada(); detalhe(destino, el);
      }));
    };
    // Discrimina pela chave (m: = motorista; cavalo:/carreta: = placa). Antes isto
    // olhava item.brk, mas agora o veículo também carrega brk (pesquisa da placa).
    if (/^(cavalo|carreta):/.test(item.chave)) detalheVeiculo(item, ligarJanela);
    else detalheMotorista(item, ligarJanela);
  }

  /* ---- Cards do cadastro (a solicitação mais nova do Forms) ------------------
     Mesma dinâmica da janela da solicitação: Condutor (com a foto segurando a
     CNH), Cavalo, Carreta, Proprietário e Cursos, com os anexos de cada parte.
     Busca uma vez por motorista na visita: reabrir a janela ou "Atualizar" não
     busca de novo. O CPF vai no corpo, nunca na URL.                          */
  // Os links dos arquivos do portal são assinados e expiram em 30 min: a ficha
  // guardada vale 20 min e depois é buscada de novo.
  const FICHA_VALE_MS = 20 * 60000;
  const FICHAS = new Map();          // cpf (dígitos) -> { ficha, em } (ficha null = nunca veio pelo Forms)
  const FICHAS_A_CAMINHO = new Map();
  const digitos = (t) => String(t || '').replace(/\D/g, '');
  function carregarFicha(m) {
    const k = digitos(m.cpf);
    const guardada = fichaGuardada(m);
    if (guardada) return Promise.resolve(guardada);
    if (FICHAS_A_CAMINHO.has(k)) return FICHAS_A_CAMINHO.get(k);
    const p = fetch('/api/pesquisa-brk/ficha', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cpf: k }),
    }).then(async (r) => {
      if (r.status === 401) { window.location.href = '/login'; return { erro: true }; }
      const j = await r.json().catch(() => ({}));
      const res = j.ok ? { ficha: j.ficha || null, em: Date.now() } : { erro: true };
      if (!res.erro) FICHAS.set(k, res);
      return res;
    }).catch(() => ({ erro: true })).finally(() => FICHAS_A_CAMINHO.delete(k));
    FICHAS_A_CAMINHO.set(k, p);
    return p;
  }

  function fichaGuardada(m) {
    const e = FICHAS.get(digitos(m.cpf));
    return e && Date.now() - e.em < FICHA_VALE_MS ? e : undefined;
  }
  /** Arquivos da solicitação: os do portal (formulário nativo) e os do Forms. */
  function docsDaFicha(f) {
    const F = window.FichasCadastro;
    return (f.documentos || []).concat(F.anexosDoForms(f.anexos));
  }

  function blocoCadastro(m, est) {
    const F = window.FichasCadastro;
    if (!F) return '';
    if (!est) return `<p class="det-vazio">${ic('hourglass')} Carregando o cadastro…</p>`;
    const f = est.ficha;
    if (f) {
      const fx = F.fichas(F.campos(f.detalhes), docsDaFicha(f), {});
      const outras = fx.outros.length
        ? `<h4 class="bloco-tit">${ic('description')}Outras respostas</h4><dl class="ac-campos">${fx.outros.map(([rot, val]) =>
          `<div class="ac-campo"><dt>${esc(rot)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>` : '';
      const dia = dataCurta(String(f.criado_em || '').slice(0, 10));
      return fx.html + outras + `<p class="nota">${ic('info')} Da solicitação${dia ? ' de ' + esc(dia) : ''}${f.solicitacoes > 1
        ? ', a mais recente de ' + f.solicitacoes : ''}.</p>`;
    }
    // Não veio pelo Forms (Datapar ou cadastro do portal): os cards com o que a lista sabe.
    const campos = [['CONDUTOR', m.nome], ['CPF', m.cpf]];
    if (m.cavalos[0]) campos.push(['PLACA CAVALO', m.cavalos[0].placa]);
    if (m.carretas[0]) campos.push(['PLACA CARRETA', m.carretas[0].placa]);
    if (m.proprietario) campos.push(['PROPRIETÁRIO', m.proprietario]);
    const fx = F.fichas(campos.filter((c) => c[1]), [], {});
    return fx.html + `<p class="nota">${ic('info')} ${est.erro
      ? 'Não foi possível carregar o cadastro do Forms agora: os cards mostram o que a lista já tem.'
      : 'Este motorista não veio pelo Forms: os cards mostram o que o Datapar e o cadastro do portal informam.'}</p>`;
  }

  function blocoDocs(est) {
    const F = window.FichasCadastro;
    if (!F || !est || !est.ficha) return '';
    const docs = docsDaFicha(est.ficha);
    return `<h4 class="bloco-tit">${ic('folder')}Documentos (${docs.length})</h4>` + (docs.length
      ? `<div class="ac-docs">${docs.map(F.docCard).join('')}</div>`
      : '<p class="det-vazio">Nenhum documento anexado nesta solicitação.</p>');
  }

  /* ---- A pesquisa na BrasilRisk, no formato do bloco do RDO ------------------
     Verde válida, amarelo vence em breve, vermelho quando pede ação; a mensagem
     da BRK, quando e por quem foi consultada, e o Atualizar.                   */
  const TOM_ALERTA = { ok: 'ok', warn: 'warn', err: 'err', info: 'info', neu: 'info' };
  const quemConsultou = (p) => (/^carga-/.test(String(p || '')) ? 'carga inicial' : p);
  function blocoBrk(m) {
    const g = G_POR_ID.brasilrisk;
    const r = registro(m, g);
    const sit = situacaoDe(r);
    const s = SIT_POR_ID[sit];
    const v = textoValidade(r);
    const temData = !!(r && dataDe(r.data_validade));
    const titulo = sit === 'sem_dado' ? 'Ainda sem consulta na BrasilRisk'
      : s.rotulo + (temData ? ' até ' + v.data : '');
    const detalhes = sit === 'sem_dado' ? [s.ajuda] : [
      [r.mensagem ? 'BrasilRisk: ' + r.mensagem : null, temData && v.apoio ? v.apoio : null].filter(Boolean).join(' · '),
      ['Consultada ' + textoConsulta(r),
        r.consultado_por ? 'por ' + quemConsultou(r.consultado_por) : null,
        r.codigo_pesquisa ? 'pesquisa nº ' + r.codigo_pesquisa : null].filter(Boolean).join(' · '),
    ].filter(Boolean);
    return `<h4 class="bloco-tit">${ic('travel_explore')}Pesquisa BrasilRisk</h4>
      <div class="alerta alerta--${TOM_ALERTA[s.chip] || 'info'} pb-brk">${ic(s.ic)}<div class="pb-brk__txt">
        <strong>${esc(titulo)}</strong>${detalhes.map((t) => `<span>${esc(t)}</span>`).join('')}
        <div class="pb-brk__acoes">${botaoAtualizar(m, g)}</div></div></div>`;
  }

  function detalheMotorista(m, ligarJanela) {
    const gs = gerId === 'todas' ? GERENCIADORAS : [G_POR_ID[gerId]];
    const placas = [...m.cavalos.map((v) => ({ tipo: 'cavalo', ...v })), ...m.carretas.map((v) => ({ tipo: 'carreta', ...v }))];
    const est = fichaGuardada(m);
    C.modal({
      titulo: m.nome,
      sub: 'CPF ' + esc(cpfDe(m)) + ' · ' + esc(V_POR_ID[vinculoDe(m)].rotulo)
        + (propDe(m) ? ' · Proprietário: ' + esc(propDe(m)) : ''),
      larga: true,
      corpo: `<div data-pb-detalhe="${esc(m.chave)}">
        ${!ativa ? `<div class="alerta alerta--warn" style="margin-bottom:10px">${ic('warning')}<span>
          A consulta às gerenciadoras está desligada neste ambiente: o Atualizar fica travado.</span></div>` : ''}
        <div data-pb-cadastro>${blocoCadastro(m, est)}</div>

        ${blocoBrk(m)}

        <h4 class="bloco-tit">${ic('verified_user')}Gerenciadoras</h4>
        <div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Gerenciadora</span></th><th><span>Situação</span></th><th><span>Validade</span></th>
            <th><span>Nº da pesquisa</span></th><th><span>Última consulta</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${gs.map((g) => {
            const r = registro(m, g);
            if (!r) {
              return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td colspan="4" class="mudo">${esc(g.integracao === 'teste'
                ? 'Integração em teste: ainda sem dado' : 'Sem integração: não há dado')}</td><td class="dir">—</td></tr>`;
            }
            const v = textoValidade(r);
            const n = r.codigo_retorno != null ? Number(r.codigo_retorno) : null;
            const cod = g.id === 'brasilrisk' && n != null ? 'resposta ' + n + ' (' + (CODIGOS_BRK[n] || 'outra') + ')' : '';
            return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td>${chipSit(situacaoDe(r))}</td>
              <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
              <td class="nw"><span class="num">${r.codigo_pesquisa ? esc(r.codigo_pesquisa) : '—'}</span>${cod ? `<span class="sub">${esc(cod)}</span>` : ''}</td>
              <td class="nw mudo">${esc(textoConsulta(r))}${r.consultado_por ? `<span class="sub">por ${esc(quemConsultou(r.consultado_por))}</span>` : ''}</td>
              <td class="dir nw">${botaoAtualizar(m, g)}</td></tr>`;
          }).join('')}</tbody></table></div>

        <h4 class="bloco-tit">${ic('hub')}De onde veio</h4>
        ${blocoOrigem(m)}

        <h4 class="bloco-tit">${ic('local_shipping')}Cavalos e carretas</h4>
        ${placas.length ? `<div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Tipo</span></th><th><span>Placa</span></th><th><span>A quem pertence</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${placas.map((v, i) => {
            const primeiro = placas.findIndex((x) => x.tipo === v.tipo) === i;
            return `<tr><td class="nw">${esc(v.tipo === 'cavalo' ? 'Cavalo' : 'Carreta')}${primeiro && placas.filter((x) => x.tipo === v.tipo).length > 1
              ? '<span class="sub">o mais recente</span>' : ''}</td>
              <td class="nw"><span class="num pb-placa">${esc(v.placa)}</span></td>
              <td class="pb-prop">${txtDono(v.proprietario)}</td>
              <td class="dir nw">${botaoIr(chaveDaPlaca(v.tipo, v.placa), v.placa)}</td></tr>`;
          }).join('')}</tbody></table></div>
          <p class="mudo pb-det-nota">Placas das solicitações do Forms deste motorista, da mais recente para a mais antiga. O dono é o da solicitação mais recente de cada placa.</p>`
          : '<p class="mudo">Nenhuma placa de cavalo ou carreta nas solicitações do Forms deste motorista.</p>'}

        <div data-pb-docs>${blocoDocs(est)}</div>
      </div>`,
      pe: '<button class="btn" data-fechar>Fechar</button>',
      aoAbrir: (jan) => {
        ligarJanela(jan);
        if (est) return;
        carregarFicha(m).then((res) => {
          const box = document.querySelector('[data-pb-detalhe="' + String(m.chave).replace(/"/g, '') + '"]');
          if (!box) return; // a janela foi fechada ou trocou de motorista
          box.querySelector('[data-pb-cadastro]').innerHTML = blocoCadastro(m, res);
          box.querySelector('[data-pb-docs]').innerHTML = blocoDocs(res);
        });
      },
    });
  }

  /** Forms, Datapar e cadastro do portal: o que cada origem sabe deste motorista. */
  function blocoOrigem(m) {
    const f = m.forms, d = m.datapar;
    const naoTem = (t) => `<span class="mudo">${t}</span>`;
    return `<dl class="pb-ficha pb-ficha--origem">
      <div><dt>Forms</dt><dd>${f ? esc(f.solicitacoes + (f.solicitacoes === 1 ? ' solicitação' : ' solicitações'))
        + (dataCurta(f.ultima) ? `<span class="sub">a mais recente em ${esc(dataCurta(f.ultima))}</span>` : '') : naoTem('Nunca veio pelo Forms')}</dd></div>
      <div><dt>Datapar</dt><dd>${d ? esc(d.classificacao || d.tipo || 'Sem classificação') + (d.situacao ? ' · ' + esc(d.situacao) : '')
        + (d.status_gr ? `<span class="sub">Status GR no Datapar: ${esc(d.status_gr)}</span>` : '')
        + (dataCurta(d.visto_em) ? `<span class="sub">no último export de ${esc(dataCurta(d.visto_em))}</span>` : '') : naoTem('Não está no Datapar')}</dd></div>
      <div><dt>Cadastro do portal</dt><dd>${m.id ? 'Sim' : naoTem('Não (só Forms/Datapar)')}</dd></div>
    </dl>`;
  }

  function detalheVeiculo(v, ligarJanela) {
    const cav = v.tipo === 'cavalo';
    const outro = cav ? 'carreta' : 'cavalo';
    const ultima = dataCurta(v.ultima);
    C.modal({
      titulo: v.placa,
      sub: (cav ? 'Cavalo' : 'Carreta') + (propDe(v) ? ' · Proprietário: ' + esc(propDe(v)) : ''),
      larga: true,
      corpo: `<div data-pb-detalhe="${esc(v.chave)}">
        <div class="alerta alerta--info" style="margin-bottom:10px">${ic('info')}<span>
          A pesquisa de placa ainda não está integrada em nenhuma gerenciadora: não há situação nem validade para mostrar.</span></div>

        <h3 class="pb-det-tit" style="margin-top:4px">A quem pertence</h3>
        <dl class="pb-ficha">
          <div><dt>Proprietário</dt><dd>${txtDono(v.proprietario)}</dd></div>
          <div><dt>Solicitações com esta placa</dt><dd class="num">${v.solicitacoes}</dd></div>
          <div><dt>Solicitação mais recente</dt><dd class="num">${ultima ? esc(ultima) : '—'}</dd></div>
        </dl>

        <h3 class="pb-det-tit">Motoristas que vieram com ${cav ? 'este cavalo' : 'esta carreta'}</h3>
        ${v.motoristas.length ? `<div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Motorista</span></th><th><span>CPF</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${v.motoristas.map((m, i) => `<tr>
            <td>${esc(m.nome || 'Sem nome no Forms')}${i === 0 && v.motoristas.length > 1 ? '<span class="sub">o mais recente</span>' : ''}</td>
            <td class="nw num">${esc(m.cpf || '—')}</td>
            <td class="dir nw">${acharItem(chaveDoCpf(m.cpf)) ? botaoIr(chaveDoCpf(m.cpf), m.nome || 'motorista')
              : '<span class="mudo" title="CPF inválido: não entra na lista de motoristas">—</span>'}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="mudo">Nenhuma solicitação com esta placa trouxe o CPF do motorista.</p>'}

        <h3 class="pb-det-tit">${cav ? 'Carretas' : 'Cavalos'} do conjunto</h3>
        ${v.pares.length ? `<div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Placa</span></th><th><span>A quem pertence</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${v.pares.map((p) => `<tr><td class="nw"><span class="num pb-placa">${esc(p)}</span></td>
            <td class="pb-prop">${txtDono(donoDaPlaca(outro, p))}</td>
            <td class="dir nw">${botaoIr(chaveDaPlaca(outro, p), p)}</td></tr>`).join('')}</tbody></table></div>`
          : `<p class="mudo">Nenhuma solicitação trouxe ${cav ? 'carreta com este cavalo' : 'cavalo com esta carreta'}.</p>`}
      </div>`,
      pe: '<button class="btn" data-fechar>Fechar</button>',
      aoAbrir: ligarJanela,
    });
  }

  /* ---- Exportar: a lista da tela (com os filtros), em .xlsx ---------------- */
  function exportar() {
    try {
      if (!window.gerarXlsx || !window.baixarBlob) throw new Error('gerador de planilha indisponível');
      const todas = gerId === 'todas';
      const mot = ehMotorista();
      const gs = todas ? GERENCIADORAS : [G_POR_ID[gerId]];
      const b = busca.trim().toUpperCase(), bDig = b.replace(/\D/g, '');
      const lista = itensDoAlvo().filter(noRecorte)
        .filter(casaFiltro)
        .filter((m) => casaBusca(m, b, bDig))
        .sort(ordem);
      const juntarPlacas = (l) => l.map((v) => v.placa).join(', ') || '—';
      let cab, linhas;
      if (mot) {
        cab = [{ titulo: 'Motorista', largura: 34 }, { titulo: 'CPF', largura: 16 }, { titulo: 'Proprietário', largura: 30 },
          { titulo: 'Vínculo', largura: 13 }, { titulo: 'Origem', largura: 18 }, { titulo: 'Classificação no Datapar', largura: 30 },
          { titulo: 'Situação no Datapar', largura: 16 }, { titulo: 'Cavalos', largura: 18 }, { titulo: 'Carretas', largura: 18 }];
        if (todas) cab.push({ titulo: 'Situação geral', largura: 24 });
        gs.forEach((g) => {
          cab.push({ titulo: g.nome + ' · situação', largura: 24 }, { titulo: g.nome + ' · validade', largura: 14 });
          if (!todas) cab.push({ titulo: 'Última consulta', largura: 18 }, { titulo: 'Nº da pesquisa', largura: 16 });
        });
        linhas = lista.map((m) => {
          const l = [m.nome, cpfDe(m), propDe(m) || '—', V_POR_ID[vinculoDe(m)].rotulo, O_POR_ID[origemDe(m)].rotulo,
            (m.datapar && (m.datapar.classificacao || m.datapar.tipo)) || '—', (m.datapar && m.datapar.situacao) || '—', juntarPlacas(m.cavalos), juntarPlacas(m.carretas)];
          if (todas) l.push(SIT_POR_ID[situacaoNaVisao(m)].rotulo);
          gs.forEach((g) => {
            const r = registro(m, g);
            l.push(r ? SIT_POR_ID[situacaoDe(r)].rotulo : rotuloIntegracao(g), r ? textoValidade(r).data : '—');
            if (!todas) l.push(textoConsulta(r), r && r.codigo_pesquisa ? r.codigo_pesquisa : '—');
          });
          return l;
        });
      } else {
        const cav = alvo === 'cavalo';
        cab = [{ titulo: 'Placa', largura: 12 }, { titulo: 'Tipo', largura: 10 }, { titulo: 'Proprietário', largura: 32 },
          { titulo: 'Motoristas', largura: 40 }, { titulo: cav ? 'Carretas do conjunto' : 'Cavalos do conjunto', largura: 22 },
          { titulo: 'Solicitações', largura: 12 }, { titulo: 'Solicitação mais recente', largura: 16 }, { titulo: 'Pesquisa', largura: 26 }];
        linhas = lista.map((v) => [v.placa, cav ? 'Cavalo' : 'Carreta', propDe(v) || '—',
          v.motoristas.map((m) => (m.nome || 'Sem nome') + (m.cpf ? ' (' + m.cpf + ')' : '')).join('; ') || '—',
          v.pares.join(', ') || '—', v.solicitacoes, dataCurta(v.ultima) || '—', 'Sem integração de placa']);
      }
      const h = new Date(), p = (n) => String(n).padStart(2, '0');
      const blob = window.gerarXlsx(cab, linhas, 'Pesquisa GR');
      window.baixarBlob(blob, `pesquisa-gr_${alvo}_${todas ? 'todas' : gerId}_${p(h.getDate())}-${p(h.getMonth() + 1)}-${h.getFullYear()}.xlsx`);
      C.toast('Planilha gerada com ' + linhas.length + ' ' + (mot ? 'motorista(s)' : alvo === 'cavalo' ? 'cavalo(s)' : 'carreta(s)') + '.', 'download');
    } catch (e) {
      C.toast('Não foi possível gerar a planilha: ' + e.message, 'error');
    }
  }

  /* ======================================================================== */
  /* Início                                                                    */
  /* ======================================================================== */
  function iniciar() {
    const raiz = document.getElementById('av-pagina');
    if (!raiz) return;
    const dens = C.PREF.ler('densidade', null);
    if (dens) document.documentElement.dataset.densidade = dens;
    carregar(raiz);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
