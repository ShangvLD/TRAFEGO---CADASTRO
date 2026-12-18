/* ============================================================================
   Pesquisa motorista — validade da pesquisa de cada motorista nas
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

   O vínculo (agregado, terceiro, frota) ainda não é registrado no sistema:
   todo motorista cai em "Sem vínculo" até ele existir — ninguém some da tela.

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

  /* ---- Vínculo do motorista (recorte da tela: muda os cards E a lista) ---- */
  const VINCULOS = [
    { id: 'agregado', rotulo: 'Agregado' },
    { id: 'terceiro', rotulo: 'Terceiro' },
    { id: 'frota', rotulo: 'Frota' },
    { id: 'sem', rotulo: 'Sem vínculo' },
  ];
  const vinculoDe = (m) => m.vinculo || 'sem';
  const V_POR_ID = Object.fromEntries(VINCULOS.map((v) => [v.id, v]));
  let vinculo = C.PREF.ler('pesq-vinculo', 'todos');
  if (vinculo !== 'todos' && !V_POR_ID[vinculo]) vinculo = 'todos';

  /* ---- Estado da tela ------------------------------------------------------ */
  let MOTORISTAS = null;      // null = carregando
  let ativa = false;          // a consulta à BRK está ligada neste ambiente?
  let erroCarga = null;
  let filtro = null;          // id de situação, ou null = todas
  let busca = '';
  let ocupado = null;         // chave do motorista que está sendo atualizado
  const minhasAtualizacoes = []; // instantes (ms) das minhas atualizações, para o teto

  /* ---- Quem tem dado -------------------------------------------------------- */
  const temDado = (g) => g.integracao === 'pronta';
  /** A resposta guardada de um motorista numa gerenciadora, ou null se não há integração. */
  const registro = (m, g) => (temDado(g) && g.id === 'brasilrisk' ? m.brk : null);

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
  function horasDesde(carimbo) {
    if (!carimbo) return null;
    const d = window.comoData ? window.comoData(carimbo) : new Date(String(carimbo).replace(' ', 'T') + 'Z');
    return d && !isNaN(d) ? Math.max(0, (Date.now() - d.getTime()) / 3600000) : null;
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
  const chipSit = (id, curto) => {
    const s = SIT_POR_ID[id];
    return `<span class="chip chip--${s.chip}" title="${esc(s.ajuda)}">${ic(s.ic)}${esc(curto ? s.curto : s.rotulo)}</span>`;
  };
  const rotuloIntegracao = (g) => (temDado(g) ? '' : g.integracao === 'teste' ? 'em teste' : 'sem integração');
  const cpfDe = (m) => m.cpf || m.brk.cpf_mascarado || '—';

  /* ======================================================================== */
  /* Desenho                                                                   */
  /* ======================================================================== */
  function desenhar(el) {
    const todas = gerId === 'todas';
    const g = todas ? null : G_POR_ID[gerId];
    const nomeVisao = todas ? 'nas gerenciadoras' : 'na ' + g.nome;
    const semDadoNaVisao = todas ? !GERENCIADORAS.some(temDado) : !temDado(g);
    const cadastro = MOTORISTAS || [];

    const cab = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Pesquisa motorista</h2>
          <p class="mudo">Validade da pesquisa de cada motorista ${esc(nomeVisao)}</p></div>
        <div class="pcab__acoes">
          <label class="pb-ger"><span>Gerenciadora</span>
            <select id="pb-ger" class="pb-sel">
              <option value="todas" ${todas ? 'selected' : ''}>Todas</option>
              ${GERENCIADORAS.map((x) => `<option value="${x.id}" ${x.id === gerId ? 'selected' : ''}>${esc(x.nome)}${rotuloIntegracao(x) ? ' (' + rotuloIntegracao(x) + ')' : ''}</option>`).join('')}
            </select></label>
          <label class="pb-ger"><span>Vínculo</span>
            <select id="pb-vinc" class="pb-sel">
              <option value="todos" ${vinculo === 'todos' ? 'selected' : ''}>Todos (${cadastro.length})</option>
              ${VINCULOS.map((v) => {
                const n = cadastro.filter((m) => vinculoDe(m) === v.id).length;
                return `<option value="${v.id}" ${vinculo === v.id ? 'selected' : ''} ${n || vinculo === v.id ? '' : 'disabled'}>${esc(v.rotulo)} (${n})</option>`;
              }).join('')}
            </select></label>
          <button class="btn" id="pb-exportar" ${semDadoNaVisao || !cadastro.length ? 'disabled' : ''}>${ic('download')}Exportar</button>
        </div></div></section>`;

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

    const base = vinculo === 'todos' ? cadastro : cadastro.filter((m) => vinculoDe(m) === vinculo);
    const nomeVinc = vinculo === 'todos' ? '' : V_POR_ID[vinculo].rotulo.toLowerCase();
    const comVinc = vinculo === 'sem' ? 'sem vínculo' : 'com vínculo ' + nomeVinc;
    const conta = Object.fromEntries(SIT.map((s) => [s.id, 0]));
    base.forEach((m) => { conta[situacaoNaVisao(m)] += 1; });
    const total = base.length;
    const b = busca.trim().toUpperCase();
    const bDig = b.replace(/\D/g, '');
    const lista = base
      .filter((m) => !filtro || situacaoNaVisao(m) === filtro)
      .filter((m) => !b || m.nome.toUpperCase().includes(b) || (bDig && String(m.cpf || '').replace(/\D/g, '').includes(bDig)))
      .sort((a, x) => gravidade(situacaoNaVisao(a)) - gravidade(situacaoNaVisao(x))
        || validadeNaVisao(a) - validadeNaVisao(x) || a.nome.localeCompare(x.nome, 'pt-BR'));
    const precisaAcao = conta.pendencia + conta.vencida + conta.sem_pesquisa;
    const geral = todas ? ' Em "Todas", vale a situação mais grave entre as gerenciadoras com integração.' : '';

    el.innerHTML = cab + (semDadoNaVisao ? C.estado('vazio',
      g.integracao === 'teste' ? 'Integração com a ' + g.nome + ' em teste' : 'Ainda não há integração com a ' + g.nome,
      (g.txt || 'Por enquanto não dá para consultar a pesquisa dos motoristas nesta gerenciadora.')
        + ' Sem integração não há dado: nenhum número é mostrado.') : `

      ${!ativa ? `<div class="alerta alerta--warn">${ic('warning')}<span>
        <strong>A consulta às gerenciadoras está desligada neste ambiente.</strong>
        A lista mostra a última consulta guardada de cada motorista. O botão Atualizar volta quando a integração for ligada.</span></div>` : ''}

      ${todas ? `<div class="alerta alerta--info">${ic('info')}<span>
        Só a <b>BrasilRisk</b> tem integração hoje. As colunas das outras gerenciadoras mostram "—" até a integração existir.</span></div>` : ''}

      ${total ? '' : cadastro.length ? C.estado('filtro', 'Nenhum motorista ' + comVinc,
        'Escolha outro vínculo no topo.') : C.estado('vazio', 'Nenhum motorista no cadastro',
        'Quando houver condutores cadastrados, a situação da pesquisa de cada um aparece aqui.')}

      <div class="grade-kpis grade-kpis--4">
        ${kpi('Motoristas', total, nomeVinc ? comVinc : 'no cadastro', null,
          (nomeVinc ? 'Condutores ' + comVinc + '.' : 'Todos os condutores do cadastro.') + ' É a soma das 7 situações.' + geral)}
        ${kpi('Precisam de ação', total ? precisaAcao : null, 'pendência, vencida ou sem pesquisa', precisaAcao ? 'err' : null,
          'Soma de Pendência na gerenciadora, Vencida e Sem pesquisa válida.' + geral)}
        ${kpi('Vencem em ' + AVISO_DIAS + ' dias', total ? conta.vence_em_breve : null, 'aprovadas, perto de vencer', conta.vence_em_breve ? 'warn' : null,
          'Pesquisa aprovada com validade entre hoje e ' + AVISO_DIAS + ' dias.' + geral)}
        ${kpi('Sem consulta', total ? conta.sem_dado : null, todas ? 'sem resposta em nenhuma gerenciadora' : 'nunca consultados na ' + g.nome, null,
          (todas ? 'Motoristas sem resposta conclusiva em nenhuma gerenciadora com integração.'
            : 'Motoristas sem nenhuma resposta conclusiva da ' + g.nome + '.') + ' Não contam como aprovados nem reprovados.')}
      </div>

      ${total ? `<section class="cartao cartao--tabela">
        <div class="ferramentas" style="padding:12px 14px">
          <div class="busca"><label class="sr" for="pb-busca">Buscar motorista</label>${ic('search')}
            <input id="pb-busca" type="search" placeholder="Nome ou dígitos do CPF" value="${esc(busca)}" autocomplete="off"></div>
          <label class="sr" for="pb-sit">Situação${todas ? ' (a mais grave entre as gerenciadoras)' : ''}</label>
          <select id="pb-sit" class="pb-sel">
            <option value="">${todas ? 'Todas as situações gerais' : 'Todas as situações'} (${total})</option>
            ${SIT.map((x) => `<option value="${x.id}" ${filtro === x.id ? 'selected' : ''} ${conta[x.id] ? '' : 'disabled'}>${esc(x.rotulo)} (${conta[x.id]})</option>`).join('')}
          </select>
          <span class="direita mudo num" style="font-size:.88rem" aria-live="polite">${lista.length} de ${total}</span>
        </div>
        ${lista.length ? (todas ? tabelaTodas(lista) : tabelaUma(lista, g))
          : C.estado('filtro', 'Nenhum motorista com esse filtro', 'Escolha outra situação ou mude a busca.')}
      </section>
      <p class="nota">${ic('info')} A lista mostra a última resposta guardada de cada motorista e não consulta nenhuma gerenciadora ao abrir.
        ${todas ? 'Para atualizar, escolha a gerenciadora no seletor ou abra o motorista.'
          : 'Só o botão <b>Atualizar</b> consulta a ' + esc(g.nome) + ','} Há um limite de ${TETO_POR_MIN} atualizações por minuto por pessoa.
        O vínculo (agregado, terceiro, frota) ainda não é registrado no sistema: até lá, todos aparecem como "Sem vínculo".</p>` : ''}`);

    ligar(el);
  }

  function kpi(rotulo, valor, apoio, tom, info) {
    return P.kpi({ rotulo, valor, apoio, tom, info });
  }

  /* ---- Uma gerenciadora: situação, validade, consulta e Atualizar --------- */
  function tabelaUma(lista, g) {
    return `<div class="grade-caixa"><table class="grade pb-grade">
      <thead><tr><th><span>Motorista</span></th><th><span>Situação</span></th>
        <th><span>Validade</span></th><th class="grade-esconde-movel"><span>Última consulta</span></th>
        <th class="dir"><span>Ação</span></th></tr></thead>
      <tbody>${lista.map((m) => linhaUma(m, g)).join('')}</tbody></table></div>`;
  }
  function celNome(m, extra) {
    return `<td class="c-nome${extra || ''}"><span class="principal-txt">${esc(m.nome)}</span><span class="sub"><span class="num">CPF ${esc(cpfDe(m))}</span> · ${esc(V_POR_ID[vinculoDe(m)].rotulo)}</span></td>`;
  }
  function linhaUma(m, g) {
    const r = registro(m, g);
    const v = textoValidade(r);
    return `<tr tabindex="0" data-abrir="${m.id}" aria-label="Abrir ${esc(m.nome)}">
      ${celNome(m)}
      <td>${chipSit(situacaoDe(r))}</td>
      <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
      <td class="nw mudo grade-esconde-movel">${esc(textoConsulta(r))}</td>
      <td class="dir nw">${botaoAtualizar(m, g)}</td>
    </tr>`;
  }
  function botaoAtualizar(m, g) {
    const r = registro(m, g);
    const chave = m.id + ':' + g.id;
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
        <tr><th rowspan="2" class="pb-fixa"><span>Motorista</span></th>
          ${GERENCIADORAS.map((g) => `<th colspan="2" class="pb-ger-th" style="--pg:${g.cor}"><span><i class="pb-pino" aria-hidden="true"></i>${esc(g.nome)}
            ${rotuloIntegracao(g) ? `<small class="pb-semint">${esc(rotuloIntegracao(g))}</small>` : ''}</span></th>`).join('')}</tr>
        <tr>${GERENCIADORAS.map((g) => `<th class="pb-ini pb-sub" style="--pg:${g.cor}"><span>Situação</span></th><th class="pb-sub" style="--pg:${g.cor}"><span>Validade</span></th>`).join('')}</tr>
      </thead>
      <tbody>${lista.map((m) => `<tr tabindex="0" data-abrir="${m.id}" aria-label="Abrir ${esc(m.nome)}">
        ${celNome(m, ' pb-fixa')}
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
    const sg = $('#pb-ger', el);
    if (sg) sg.addEventListener('change', () => {
      gerId = sg.value; C.PREF.gravar('pesq-gerenciadora', gerId); filtro = null; busca = ''; desenhar(el);
    });
    const sv = $('#pb-vinc', el);
    if (sv) sv.addEventListener('change', () => {
      vinculo = sv.value; C.PREF.gravar('pesq-vinculo', vinculo); filtro = null; desenhar(el);
    });
    const tentar = $('#pb-tentar', el);
    if (tentar) tentar.addEventListener('click', () => carregar(el));
    const ex = $('#pb-exportar', el);
    if (ex) ex.addEventListener('click', () => exportar());
    const fs = $('#pb-sit', el);
    if (fs) fs.addEventListener('change', () => { filtro = fs.value || null; desenhar(el); });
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
      const ab = () => detalhe(Number(tr.dataset.abrir), el);
      tr.addEventListener('click', ab);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) ab(); });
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
    return (j.itens || []).map((it) => ({
      id: it.condutor_id,
      nome: it.nome || 'Sem nome',
      cpf: it.cpf || null,
      vinculo: null, // ainda não existe no sistema
      brk: it,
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
    const [idTxt, gid] = chave.split(':');
    const m = (MOTORISTAS || []).find((x) => x.id === Number(idTxt));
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
      const r = await fetch('/api/pesquisa-brk/' + encodeURIComponent(m.id) + '/consultar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forcar: true }),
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
    if (aberta) { C.fecharCamada(); detalhe(Number(aberta.dataset.pbDetalhe), el); }
  }

  /* ---- Detalhe em janela: uma linha por gerenciadora ----------------------- */
  const CODIGOS_BRK = { 1: 'Não existe ou vencida', 2: 'Pesquisa em andamento', 3: 'Problema no cadastro',
    4: 'Problema no SIPA', 5: 'Apto', 7: 'Sem viagens (PGR)' };
  function detalhe(id, el) {
    const m = (MOTORISTAS || []).find((x) => x.id === id);
    if (!m) return;
    const gs = gerId === 'todas' ? GERENCIADORAS : [G_POR_ID[gerId]];
    const mensagens = gs.map((g) => ({ g, r: registro(m, g) })).filter((x) => x.r && x.r.mensagem);
    C.modal({
      titulo: m.nome,
      sub: 'CPF ' + esc(cpfDe(m)) + ' · ' + esc(V_POR_ID[vinculoDe(m)].rotulo),
      larga: gs.length > 1,
      corpo: `<div data-pb-detalhe="${m.id}">
        ${!ativa ? `<div class="alerta alerta--warn" style="margin-bottom:10px">${ic('warning')}<span>
          A consulta às gerenciadoras está desligada neste ambiente: o Atualizar fica travado.</span></div>` : ''}
        ${mensagens.map((x) => `<div class="alerta alerta--err" style="margin-bottom:10px">${ic('warning')}<span>
          <strong>O que a ${esc(x.g.nome)} disse</strong>${esc(x.r.mensagem)}</span></div>`).join('')}
        <div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Gerenciadora</span></th><th><span>Situação</span></th><th><span>Validade</span></th>
            <th><span>Nº da pesquisa</span></th><th><span>Última consulta</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${gs.map((g) => {
            const r = registro(m, g);
            if (!r) {
              return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td colspan="4" class="mudo">${esc(rotuloIntegracao(g) === 'em teste'
                ? 'Integração em teste: ainda sem dado' : 'Sem integração: não há dado')}</td><td class="dir">—</td></tr>`;
            }
            const v = textoValidade(r);
            const n = r.codigo_retorno != null ? Number(r.codigo_retorno) : null;
            const cod = g.id === 'brasilrisk' && n != null ? 'resposta ' + n + ' (' + (CODIGOS_BRK[n] || 'outra') + ')' : '';
            return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td>${chipSit(situacaoDe(r))}</td>
              <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
              <td class="nw"><span class="num">${r.codigo_pesquisa ? esc(r.codigo_pesquisa) : '—'}</span>${cod ? `<span class="sub">${esc(cod)}</span>` : ''}</td>
              <td class="nw mudo">${esc(textoConsulta(r))}${r.consultado_por ? `<span class="sub">por ${esc(r.consultado_por)}</span>` : ''}</td>
              <td class="dir nw">${botaoAtualizar(m, g)}</td></tr>`;
          }).join('')}</tbody></table></div></div>`,
      pe: '<button class="btn" data-fechar>Fechar</button>',
      aoAbrir: (jan) => {
        $$('[data-atualizar]', jan).forEach((b2) => b2.addEventListener('click', (e) => {
          e.stopPropagation(); atualizar(b2.dataset.atualizar, el);
        }));
      },
    });
  }

  /* ---- Exportar: a lista da tela (com os filtros), em .xlsx ---------------- */
  function exportar() {
    try {
      if (!window.gerarXlsx || !window.baixarBlob) throw new Error('gerador de planilha indisponível');
      const todas = gerId === 'todas';
      const gs = todas ? GERENCIADORAS : [G_POR_ID[gerId]];
      const base = (MOTORISTAS || []).filter((m) => vinculo === 'todos' || vinculoDe(m) === vinculo)
        .filter((m) => !filtro || situacaoNaVisao(m) === filtro);
      const b = busca.trim().toUpperCase(), bDig = b.replace(/\D/g, '');
      const lista = base.filter((m) => !b || m.nome.toUpperCase().includes(b) || (bDig && String(m.cpf || '').replace(/\D/g, '').includes(bDig)))
        .sort((a, x) => gravidade(situacaoNaVisao(a)) - gravidade(situacaoNaVisao(x)) || validadeNaVisao(a) - validadeNaVisao(x));
      const cab = [{ titulo: 'Motorista', largura: 34 }, { titulo: 'CPF', largura: 16 }, { titulo: 'Vínculo', largura: 13 }];
      if (todas) cab.push({ titulo: 'Situação geral', largura: 24 });
      gs.forEach((g) => {
        cab.push({ titulo: g.nome + ' · situação', largura: 24 }, { titulo: g.nome + ' · validade', largura: 14 });
        if (!todas) cab.push({ titulo: 'Última consulta', largura: 18 }, { titulo: 'Nº da pesquisa', largura: 16 });
      });
      const linhas = lista.map((m) => {
        const l = [m.nome, cpfDe(m), V_POR_ID[vinculoDe(m)].rotulo];
        if (todas) l.push(SIT_POR_ID[situacaoNaVisao(m)].rotulo);
        gs.forEach((g) => {
          const r = registro(m, g);
          l.push(r ? SIT_POR_ID[situacaoDe(r)].rotulo : rotuloIntegracao(g), r ? textoValidade(r).data : '—');
          if (!todas) l.push(textoConsulta(r), r && r.codigo_pesquisa ? r.codigo_pesquisa : '—');
        });
        return l;
      });
      const h = new Date(), p = (n) => String(n).padStart(2, '0');
      const blob = window.gerarXlsx(cab, linhas, 'Pesquisa motorista');
      window.baixarBlob(blob, `pesquisa-motorista_${todas ? 'todas' : gerId}_${p(h.getDate())}-${p(h.getMonth() + 1)}-${h.getFullYear()}.xlsx`);
      C.toast('Planilha gerada com ' + linhas.length + ' motorista(s).', 'download');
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
