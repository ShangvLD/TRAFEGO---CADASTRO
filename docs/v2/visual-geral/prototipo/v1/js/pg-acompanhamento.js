/* ============================================================================
   A PÁGINA ÚNICA "Acompanhamento" — Minhas solicitações + Relatórios.

   De cima para baixo, na ordem do que pede AÇÃO antes do que é estatística:
     [4.1] cabeçalho compacto: período, exportar, atualizar, filtros
     [4.2] quatro indicadores-chave com variação e minigráfico
     [4.3] barra única de situações (no lugar de 8 cartões), clicável
     [4.4] tempo em barras, por etapa, com a meta da previsão interna
     [4.5] mais antigas paradas
     [4.6] comparativos leves: cliente, responsável, formulário
     [4.7] a tabela

   ESCOPO: o seletor Minhas/Todas só aparece para quem já tem as duas coisas
   hoje (preenche formulário E acompanha painel) — na prática, o admin. Para os
   demais a página mostra o único escopo que o servidor já lhes dá. Nenhuma
   regra de permissão é alterada.
   ========================================================================== */

(function () {
  const C = window.CVG;
  const P = window.PECAS;
  const R = window.REGRAS;
  const D = window.DADOS;
  const { $, $$, esc, emTexto } = C;

  const ATALHOS = [
    { id: 'hoje', rotulo: 'Hoje', dias: 0 },
    { id: '7d', rotulo: '7 dias', dias: 7 },
    { id: '30d', rotulo: '30 dias', dias: 30 },
    { id: 'mes', rotulo: 'Mês', dias: null },
  ];

  /* Estado da tela. Vive só aqui: trocar de página o descarta. */
  let F;
  function zerar() {
    F = {
      atalho: '30d', de: null, ate: null,
      escopo: null, faixas: [], modulo: '', cliente: '', responsavel: '',
      motorista: '', placa: '', proprietario: '', prioridade: '',
      ordem: 'criadoEm', cresc: false, pagina: 1,
    };
  }
  zerar();

  const porPagina = 25;

  /* ---- Período -----------------------------------------------------------
     Os atalhos preenchem de/até; mexer nas datas vira "personalizado".       */
  function intervalo() {
    if (F.atalho === 'personalizado') return { de: F.de, ate: F.ate };
    const hoje = D.HOJE;
    if (F.atalho === 'mes') {
      const p = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
      return { de: C.diaIso(p), ate: C.diaIso(hoje) };
    }
    const a = ATALHOS.find((x) => x.id === F.atalho) || ATALHOS[2];
    const de = new Date(hoje.getTime() - a.dias * 86400000);
    return { de: C.diaIso(de), ate: C.diaIso(hoje) };
  }
  /** O período IMEDIATAMENTE anterior, de mesmo tamanho: a base da variação. */
  function intervaloAnterior() {
    const { de, ate } = intervalo();
    if (!de || !ate) return { de: null, ate: null };
    const d1 = new Date(de + 'T00:00:00'), d2 = new Date(ate + 'T00:00:00');
    const dur = d2 - d1 + 86400000;
    return { de: C.diaIso(new Date(d1 - dur)), ate: C.diaIso(new Date(d1 - 86400000)) };
  }

  /* ---- Rótulo do período e visibilidade dos gráficos --------------------- */
  function rotuloPeriodo() {
    if (F.atalho === 'personalizado') {
      const f = (d) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '…');
      return f(F.de) + ' – ' + f(F.ate);
    }
    const a = ATALHOS.find((x) => x.id === F.atalho);
    if (!a) return '30 dias';
    if (a.id === 'hoje') return 'Hoje';
    if (a.id === 'mes') return 'Este mês';
    return 'Últimos ' + a.rotulo;
  }
  const graficosOcultos = () => C.PREF.ler('acomp-graficos', 'mostra') === 'oculta';

  /* ---- Calendário de período (seletor único, no lugar dos chips) ---------
     Aplica o padrão do calendário anexado: navegação de mês, cabeçalho
     seg–dom, seleção de intervalo por "clique no início e no fim" e atalhos
     rápidos. Tematizado nos tokens claros do protótipo.                     */
  const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEM = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

  function abrirCalendario(ancora, app) {
    const aberto = document.querySelector('.calp');
    if (aberto) { aberto._fechar(); return; }

    const intv = intervalo();
    let selDe = intv.de ? new Date(intv.de + 'T00:00:00') : null;
    let selAte = intv.ate ? new Date(intv.ate + 'T00:00:00') : null;
    const ref = selAte || D.HOJE;
    let vis = new Date(ref.getFullYear(), ref.getMonth(), 1);

    const pop = document.createElement('div');
    pop.className = 'calp';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Período de carregamento');
    document.body.appendChild(pop);

    function fechar() {
      pop.remove();
      document.removeEventListener('click', fora, true);
      document.removeEventListener('keydown', tecla, true);
    }
    pop._fechar = fechar;
    function fora(e) { if (!pop.contains(e.target) && !ancora.contains(e.target)) fechar(); }
    function tecla(e) { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } }

    function aplicarRapido(id) { F.atalho = id; F.pagina = 1; fechar(); desenhar(app); }
    function aplicarRange() {
      if (!selDe) return;
      const a = selDe, b = selAte || selDe;
      F.atalho = 'personalizado';
      F.de = C.diaIso(a <= b ? a : b);
      F.ate = C.diaIso(a <= b ? b : a);
      F.pagina = 1; fechar(); desenhar(app);
    }

    function pintar() {
      const y = vis.getFullYear(), m = vis.getMonth();
      const nDias = new Date(y, m + 1, 0).getDate();
      const brancos = (new Date(y, m, 1).getDay() + 6) % 7;
      const hojeIso = C.diaIso(D.HOJE);
      const deIso = selDe && C.diaIso(selDe), ateIso = selAte && C.diaIso(selAte);

      let dias = '';
      for (let i = 0; i < brancos; i++) dias += '<span></span>';
      for (let d = 1; d <= nDias; d++) {
        const iso = C.diaIso(new Date(y, m, d));
        const cls = ['calp__d'];
        if (iso === deIso || iso === ateIso) cls.push('calp__d--sel');
        else if (deIso && ateIso && iso > deIso && iso < ateIso) cls.push('calp__d--range');
        if (iso === hojeIso) cls.push('calp__d--hoje');
        dias += `<button type="button" class="${cls.join(' ')}" data-d="${iso}">${d}</button>`;
      }

      pop.innerHTML = `
        <div class="calp__rapidos">
          ${ATALHOS.map((a) => `<button type="button" class="chipf" data-rapido="${a.id}" aria-pressed="${F.atalho === a.id}">${esc(a.rotulo)}</button>`).join('')}
        </div>
        <div class="calp__cab">
          <strong class="calp__mes">${MES_NOME[m]} ${y}</strong>
          <div class="calp__nav">
            <button type="button" class="btn btn--icone btn--fantasma" data-mes="-1" aria-label="Mês anterior">${ic('chevron_left')}</button>
            <button type="button" class="btn btn--icone btn--fantasma" data-mes="1" aria-label="Próximo mês">${ic('chevron_right')}</button>
          </div>
        </div>
        <div class="calp__sem">${SEM.map((s) => `<span>${s}</span>`).join('')}</div>
        <div class="calp__dias">${dias}</div>
        <p class="calp__dica">${selDe && !selAte ? 'Agora clique no fim do intervalo.' : 'Clique no início e no fim.'}</p>
        <div class="calp__pe">
          <button type="button" class="btn btn--fantasma btn--pequeno" data-cal-limpar>Limpar</button>
          <button type="button" class="btn btn--pri btn--pequeno" data-cal-aplicar ${selDe ? '' : 'disabled'}>Aplicar intervalo</button>
        </div>`;

      pop.querySelectorAll('[data-rapido]').forEach((b) => b.addEventListener('click', () => aplicarRapido(b.dataset.rapido)));
      pop.querySelectorAll('[data-mes]').forEach((b) => b.addEventListener('click', () => { vis = new Date(y, m + Number(b.dataset.mes), 1); pintar(); }));
      pop.querySelectorAll('.calp__d').forEach((b) => b.addEventListener('click', () => {
        const data = new Date(b.dataset.d + 'T00:00:00');
        if (!selDe || selAte) { selDe = data; selAte = null; }
        else if (data < selDe) { selAte = selDe; selDe = data; }
        else { selAte = data; }
        pintar();
      }));
      pop.querySelector('[data-cal-limpar]').addEventListener('click', () => { selDe = null; selAte = null; pintar(); });
      pop.querySelector('[data-cal-aplicar]').addEventListener('click', aplicarRange);
    }

    pintar();

    const r = ancora.getBoundingClientRect();
    pop.style.top = (r.bottom + window.scrollY + 6) + 'px';
    pop.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.innerWidth - pop.offsetWidth - 12)) + 'px';
    setTimeout(() => {
      document.addEventListener('click', fora, true);
      document.addEventListener('keydown', tecla, true);
    }, 0);
  }

  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

  /** O escopo que este papel pode ver — espelho de src/papeis.js. */
  function escoposDoPapel(papel) {
    const u = D.USUARIOS[papel];
    const temForm = u.formularios === '*' || (u.formularios || []).length;
    const temPainel = u.paineis === '*' || (u.paineis || []).length;
    const r = [];
    if (temPainel) r.push('todas');
    if (temForm) r.push('minhas');
    return r;
  }

  function base(papel) {
    const escopos = escoposDoPapel(papel);
    const escopo = F.escopo && escopos.includes(F.escopo) ? F.escopo : escopos[0];
    F.escopo = escopo;
    if (escopo === 'minhas') {
      // "Minhas" = as que ESTE e-mail enviou. No sistema real é a própria
      // rota /api/minhas-solicitacoes que recorta; aqui o recorte é o mesmo.
      const eu = D.USUARIOS[papel].nome;
      return D.SOLICITACOES.filter((s) => s.solicitante.nome === eu || papel === 'admin' && s.id % 7 === 0);
    }
    return D.SOLICITACOES;
  }

  /** Só o recorte de PERÍODO — a base das variações e do "nada no período". */
  function noPeriodo(lista, intv) {
    if (!intv.de && !intv.ate) return lista;
    return lista.filter((s) => {
      const d = C.diaIso(new Date(s.criadoEm));
      if (intv.de && d < intv.de) return false;
      if (intv.ate && d > intv.ate) return false;
      return true;
    });
  }

  /** Os demais filtros, inclusive os cliques na barra de situações. */
  function filtrar(lista) {
    const mot = semAcento(F.motorista), pla = semAcento(F.placa).replace(/[^A-Z0-9]/g, ''), pro = semAcento(F.proprietario);
    const faixasAtivas = F.faixas.length
      ? D.FAIXAS.filter((f) => F.faixas.includes(f.id)).flatMap((f) => f.situacoes) : null;
    return lista.filter((s) => {
      if (F.modulo && s.modulo !== F.modulo) return false;
      if (F.cliente && !s.clientes.includes(F.cliente)) return false;
      if (F.responsavel && s.responsavel !== F.responsavel) return false;
      if (F.prioridade && s.prioridade.id !== F.prioridade) return false;
      if (faixasAtivas && !faixasAtivas.includes(s.situacao)) return false;
      if (mot && !semAcento(s.condutor).includes(mot)) return false;
      if (pro && !semAcento(s.proprietario).includes(pro)) return false;
      if (pla && !s.placas.some((p) => semAcento(p).includes(pla))) return false;
      return true;
    });
  }

  /* ---- Chips de filtro ativo --------------------------------------------- */
  function ativos() {
    const l = [];
    const intv = intervalo();
    const at = ATALHOS.find((a) => a.id === F.atalho);
    l.push({ k: 'periodo', t: at ? at.rotulo : (intv.de || '…') + ' a ' + (intv.ate || '…'), fixo: true });
    F.faixas.forEach((id) => {
      const f = D.FAIXAS.find((x) => x.id === id);
      if (f) l.push({ k: 'faixa:' + id, t: f.rotulo });
    });
    if (F.modulo) l.push({ k: 'modulo', t: 'Formulário: ' + D.MODULOS.find((m) => m.slug === F.modulo).curto });
    if (F.cliente) l.push({ k: 'cliente', t: 'Cliente: ' + F.cliente });
    if (F.responsavel) l.push({ k: 'responsavel', t: 'Responsável: ' + F.responsavel });
    if (F.prioridade) l.push({ k: 'prioridade', t: 'Prioridade: ' + D.PRIORIDADES.find((p) => p.id === F.prioridade).rotulo });
    if (F.motorista) l.push({ k: 'motorista', t: 'Motorista: ' + F.motorista });
    if (F.placa) l.push({ k: 'placa', t: 'Placa: ' + F.placa });
    if (F.proprietario) l.push({ k: 'proprietario', t: 'Proprietário: ' + F.proprietario });
    return l;
  }

  /* ======================================================================== */
  /* Desenho                                                                   */
  /* ======================================================================== */
  function pagina(el, _args, app) {
    el.innerHTML = `<div id="ac-topo"></div><div id="ac-corpo"></div>`;
    desenhar(app);
  }

  function desenhar(app) {
    const intv = intervalo();
    const tudo = base(app.papel);
    const doPeriodo = noPeriodo(tudo, intv);
    const lista = filtrar(doPeriodo);
    const anterior = noPeriodo(tudo, intervaloAnterior());

    $('#ac-topo').innerHTML = cabecalho(app, lista.length, doPeriodo.length);
    $('#ac-corpo').innerHTML = doPeriodo.length
      ? corpo(lista, doPeriodo, anterior)
      : C.estado('vazio', 'Nenhuma solicitação neste período',
          'Entre ' + intv.de.split('-').reverse().join('/') + ' e ' + intv.ate.split('-').reverse().join('/') +
          ' não chegou nenhuma solicitação. Isso é um período vazio, não um erro — e nenhum indicador abaixo vira zero por causa disso.',
          `<button class="btn btn--pri" data-atalho="30d">Ver os últimos 30 dias</button>`);
    ligar(app);
  }

  /* ---- [4.1] Cabeçalho compacto ------------------------------------------ */
  function cabecalho(app, n, nPeriodo) {
    const escopos = escoposDoPapel(app.papel);
    const seletor = escopos.length > 1
      ? `<div class="seg" role="group" aria-label="Escopo">
          <button data-escopo="todas" aria-pressed="${F.escopo === 'todas'}">${ic('groups')}Todas</button>
          <button data-escopo="minhas" aria-pressed="${F.escopo === 'minhas'}">${ic('person')}Minhas</button>
        </div>` : '';
    const chips = ativos().map((a) => a.fixo
      ? `<span class="chipf" aria-disabled="true">${ic('calendar')}${esc(a.t)}</span>`
      : `<button class="chipf chipf--on" data-tirar="${esc(a.k)}">${esc(a.t)}${ic('close')}</button>`).join('');

    return `<section class="pcab">
      <div class="pcab__linha">
        <div class="pcab__tit">
          <h2>Acompanhamento ${C.etq('4.1')}</h2>
          <p class="mudo">${F.escopo === 'minhas' ? 'As solicitações que você enviou' : 'Todas as solicitações dos formulários que você acompanha'}
            · dados de ${D.HOJE.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
        ${seletor}
        <div class="pcab__per">
          <button class="btn" id="btn-periodo" aria-haspopup="dialog">${ic('calendar')}<span>${esc(rotuloPeriodo())}</span>${ic('arrow_down')}</button>
        </div>
        <div class="pcab__acoes">
          <button class="btn" id="btn-graficos" aria-pressed="${graficosOcultos()}">${ic('visibility')}${graficosOcultos() ? 'Mostrar gráficos' : 'Ocultar gráficos'}</button>
          <button class="btn" id="btn-filtros">${ic('filter_list')}Filtros${ativos().length > 1 ? `<span class="selo num">${ativos().length - 1}</span>` : ''}</button>
          <button class="btn" id="btn-atualizar">${ic('refresh')}Atualizar</button>
          <button class="btn btn--pri" id="btn-exportar">${ic('download')}Exportar para Excel</button>
        </div>
      </div>
      <div class="pcab__chips">${chips}
        ${ativos().length > 1 ? `<button class="btn btn--fantasma btn--pequeno" id="btn-limpar">Limpar filtros</button>` : ''}
        <span class="pcab__conta num">${n === nPeriodo ? n + ' solicitação(ões)' : n + ' de ' + nPeriodo}</span>
      </div>
    </section>`;
  }

  /* ---- O miolo ----------------------------------------------------------- */
  function corpo(lista, doPeriodo, anterior) {
    return [
      indicadores(lista, anterior),
      `<div class="graficos"${graficosOcultos() ? ' hidden' : ''}>`,
      situacoes(lista),
      tempos(lista),
      paradas(lista),
      comparativos(lista),
      `</div>`,
      tabela(lista),
    ].join('');
  }

  /* ---- [4.2] Os quatro indicadores-chave --------------------------------- */
  function serieDiaria(lista, campo) {
    const por = {};
    lista.forEach((s) => {
      const d = C.diaIso(new Date(s.criadoEm));
      por[d] = (por[d] || 0) + 1;
    });
    const dias = Object.keys(por).sort();
    return dias.map((d) => por[d]);
  }

  function indicadores(lista, anterior) {
    const fim = lista.filter((s) => C.finalizada(s));
    const fimAnt = anterior.filter((s) => C.finalizada(s));
    const decididas = fim.filter((s) => s.situacao !== 'reprovado_rdo');

    const aprov = fim.filter((s) => s.situacao === 'aprovado').length;
    const taxa = fim.length ? Math.round((aprov / fim.length) * 100) : null;
    const aprovAnt = fimAnt.filter((s) => s.situacao === 'aprovado').length;
    const taxaAnt = fimAnt.length ? Math.round((aprovAnt / fimAnt.length) * 100) : null;

    const totais = fim.map((s) => R.temposPorEtapa(s).total);
    const totaisAnt = fimAnt.map((s) => R.temposPorEtapa(s).total);
    const med = R.mediana(totais), medAnt = R.mediana(totaisAnt);
    const p90 = R.percentil(totais, 0.9);

    const esperando = lista.filter((s) => s.situacao === 'em_analise');
    const maisAntiga = esperando.slice().sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))[0];

    return `<section class="bloco-ind">
      <div class="grade-kpis">
        ${P.kpi({
          rotulo: 'Solicitações no período', etiqueta: '4.2', valor: lista.length,
          variacao: R.variacao(lista.length, anterior.length), subirEhBom: true,
          apoio: anterior.length ? 'antes: ' + anterior.length : 'sem período anterior para comparar',
          serie: serieDiaria(lista),
          info: 'Quantas chegaram no período, por criado_em, no fuso America/Sao_Paulo. Entra tudo o que foi enviado, inclusive o que ainda não foi assumido. A variação compara com o período anterior do MESMO tamanho.',
        })}
        ${P.kpi({
          rotulo: 'Taxa de aprovação', valor: taxa == null ? null : taxa + '%',
          variacao: R.variacao(taxa, taxaAnt), subirEhBom: true,
          apoio: taxa == null ? 'nenhuma fechou ainda' : aprov + ' de ' + fim.length + ' concluídas',
          tom: taxa != null && taxa < 50 ? 'warn' : null,
          info: 'Aprovadas ÷ concluídas. Entram só as que FECHARAM (aprovado, aprovado em parte, reprovado, reprovado no RDO). "Aprovado em parte" conta como não aprovada. O que ainda está em curso fica de fora — senão o número melhoraria sozinho a cada envio novo.',
        })}
        ${P.kpi({
          rotulo: 'Tempo até a decisão', valor: med == null ? null : emTexto(med),
          variacao: R.variacao(med, medAnt), subirEhBom: false,
          apoio: med == null ? 'nenhuma fechou no período' : 'P90: ' + emTexto(p90) + ' · ' + fim.length + ' concluídas',
          tom: med != null && med > 90 ? 'warn' : null,
          info: 'MEDIANA de criado_em até finalizado_em, só das concluídas, em minutos CORRIDOS (o sistema não tem calendário de expediente). Mediana e não média: um cadastro parado três dias não deve mover o número do dia a dia. O P90 ao lado é o que 9 em cada 10 não ultrapassaram.',
        })}
        ${P.kpi({
          rotulo: 'Esperando assumir agora', valor: esperando.length,
          tom: esperando.length ? 'warn' : null, subirEhBom: false,
          apoio: maisAntiga
            ? 'mais antiga: #' + maisAntiga.id + ', há ' + emTexto(C.abertaHa(maisAntiga))
            : 'nenhuma na fila',
          info: 'Quantas estão em "Em análise" NESTE INSTANTE — ninguém assumiu. Não é do período: é o estado agora, e por isso não tem variação. É o número que pede ação.',
        })}
      </div>
    </section>`;
  }

  /* ---- [4.3] Barra única de situações ------------------------------------ */
  function situacoes(lista) {
    const { conta, detalhe, total } = R.agruparSituacoes(lista, D.FAIXAS);
    const soma = Object.values(conta).reduce((a, b) => a + b, 0);
    return `<section class="cartao">
      <div class="cartao__cab">
        <h3>Situação das ${total} solicitações ${C.etq('4.3')}</h3>
        ${C.info('Cada solicitação aparece em exatamente uma faixa — a soma das faixas é igual ao total. Shopee e Amazon viram "Esperando cliente externo" porque, separadas, são duas fatias pequenas demais para enxergar; o detalhe está ao passar o mouse. Clique para filtrar; Shift ou Ctrl soma faixas.')}
        <div class="direita"><span class="mudo num">soma: ${soma} = total: ${total}</span></div>
      </div>
      ${P.barraSituacoes(D.FAIXAS, conta, detalhe, total, F.faixas)}
    </section>`;
  }

  /* ---- [4.4] Tempo em barras --------------------------------------------- */
  function tempos(lista) {
    const fim = lista.filter((s) => C.finalizada(s));
    const t = lista.map(R.temposPorEtapa);
    const tf = fim.map(R.temposPorEtapa);
    const metaMedia = R.media(lista.map((s) => s.previstoMin));

    const etapas = [
      { rot: 'Esperando ser assumida', v: t.map((x) => x.esperaAssumir), meta: 30,
        info: 'De criado_em até alguém assumir. HOJE o sistema só sabe quem está com o cadastro AGORA (atendimentos com saiu_em nulo): quem foi assumido e largado volta a contar como nunca assumido, e some desta média. O dado existe em atendimentos.entrou_em — expor na lista é mudança de backend, fora desta rodada. Meta de 30 min: proposta, a validar.' },
      { rot: 'Pesquisa RDO', v: t.map((x) => x.rdo), meta: 30,
        info: 'De assumir até responder o RDO. Meta de 30 min — a metade da base de 60 min da previsão interna, que é RDO (30) + gerenciadoras (30).' },
      { rot: 'Gerenciadoras', v: tf.map((x) => x.gerenciadoras), meta: 30,
        info: 'Do RDO até fechar. Só das concluídas. NÃO inclui espera de cliente externo como etapa própria: o sistema não carimba quando o cadastro entrou em "Pendente Shopee/Amazon", então esse tempo não é medível e não foi inventado.' },
      { rot: 'Decisão total', v: tf.map((x) => x.total), meta: metaMedia,
        info: 'De criado_em até finalizado_em, só das concluídas. A meta é a média da previsão interna das solicitações do período: 60 min + 10 min por placa.' },
    ];

    const distr = R.distribuir(tf.map((x) => x.total));
    const totalDistr = Object.values(distr).reduce((a, b) => a + b, 0);
    const TOM_FAIXA = { h1: 'aprovado', h4: 'andamento', h24: 'espera', mais: 'reprovado' };

    const prevReal = fim.map((s) => ({ prev: s.previstoMin, real: R.temposPorEtapa(s).total }))
      .filter((x) => x.real != null);
    const dentro = prevReal.filter((x) => x.real <= x.prev).length;

    return `<section class="g2">
      <div class="cartao">
        <div class="cartao__cab"><h3>Tempo por etapa ${C.etq('4.4')}</h3>
          <div class="direita mudo">mediana · <span class="bm__leg-meta"></span> meta · <span class="bm__leg-p90"></span> P90</div>
        </div>
        <div class="bm-lista">
          ${etapas.map((e) => P.barraMeta({
            rotulo: e.rot, valor: R.mediana(e.v), meta: e.meta,
            p90: R.percentil(e.v, 0.9), max: Math.max(...etapas.map((x) => R.mediana(x.v) || 0)), info: e.info,
          })).join('')}
        </div>
        <p class="nota">${dentro} de ${prevReal.length} concluídas ficaram dentro da previsão interna
          (${prevReal.length ? Math.round((dentro / prevReal.length) * 100) : 0}%).
          A previsão é 60 min + 10 min por placa; a espera de cliente externo (até 24 h) fica de fora dela, de propósito.</p>
      </div>
      <div class="cartao">
        <div class="cartao__cab"><h3>Quanto tempo levaram</h3>
          ${C.info('Distribuição do tempo total das concluídas. Mostra o que a mediana esconde: se há uma cauda longa.')}</div>
        ${P.empilhada(R.FAIXAS_TEMPO.map((f) => ({ rotulo: f.rotulo, n: distr[f.id], tom: TOM_FAIXA[f.id] })), totalDistr, 'Tempo total')}
        <ul class="legenda-lista">
          ${R.FAIXAS_TEMPO.map((f) => `<li><i class="bs__cor bs__cor--${TOM_FAIXA[f.id]}"></i>${esc(f.rotulo)}
            <b class="num">${distr[f.id]}</b>
            <span class="num mudo">${totalDistr ? Math.round((distr[f.id] / totalDistr) * 100) : 0}%</span></li>`).join('')}
        </ul>
      </div>
    </section>`;
  }

  /* ---- [4.5] Mais antigas paradas ---------------------------------------- */
  function paradas(lista) {
    const abertas = lista.filter((s) => !C.finalizada(s))
      .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)).slice(0, 6);
    if (!abertas.length) {
      return `<section class="cartao">
        <div class="cartao__cab"><h3>Mais antigas paradas ${C.etq('4.5')}</h3></div>
        ${C.estado('vazio', 'Nada parado', 'Todas as solicitações do período já foram concluídas.')}
      </section>`;
    }
    return `<section class="cartao">
      <div class="cartao__cab"><h3>Mais antigas paradas ${C.etq('4.5')}</h3>
        ${C.info('As seis abertas há mais tempo, por criado_em. A barra compara a idade com a previsão interna daquele cadastro. "Parada em" é a etapa atual, não a última concluída.')}
        <div class="direita"><button class="btn btn--fantasma btn--pequeno" data-ver-abertas>Ver todas as abertas</button></div>
      </div>
      <ul class="paradas">
        ${abertas.map((s) => {
          const idade = C.abertaHa(s);
          return `<li class="paradas__i" tabindex="0" data-abrir="${s.id}">
            <span class="paradas__id num">#${s.id}</span>
            <span class="paradas__nome">${esc(s.condutor)}<small>${esc(s.moduloRotulo)} · ${C.chipsCliente(s.clientes)}</small></span>
            <span class="paradas__sit">${C.chipSituacao(s)}<small>${s.responsavel ? 'com ' + esc(s.responsavel) : 'ninguém assumiu'}</small></span>
            <span class="paradas__barra">${P.barraIdade(idade, s.previstoMin)}</span>
            <span class="paradas__t num">${emTexto(idade)}<small>previsão ${emTexto(s.previstoMin)}</small></span>
          </li>`;
        }).join('')}
      </ul>
    </section>`;
  }

  /* ---- [4.6] Comparativos leves ------------------------------------------ */
  function comparativos(lista) {
    const segsDe = (sub) => {
      const ap = sub.filter((s) => s.situacao === 'aprovado').length;
      const re = sub.filter((s) => ['reprovado', 'reprovado_rdo'].includes(s.situacao)).length;
      const pa = sub.filter((s) => s.situacao === 'aprovado_em_parte').length;
      return [
        { rotulo: 'Aprovado', n: ap, tom: 'aprovado' },
        { rotulo: 'Em parte', n: pa, tom: 'meio-termo' },
        { rotulo: 'Reprovado', n: re, tom: 'reprovado' },
        { rotulo: 'Em aberto', n: sub.length - ap - re - pa, tom: 'andamento' },
      ];
    };

    const porCliente = D.CLIENTES.map((c) => {
      const sub = lista.filter((s) => s.clientes.includes(c));
      return { nome: c, html: C.chipCliente(c), total: sub.length, segmentos: segsDe(sub) };
    }).filter((x) => x.total).sort((a, b) => b.total - a.total);

    const porForm = D.MODULOS.map((m) => {
      const sub = lista.filter((s) => s.modulo === m.slug);
      return { nome: m.curto, total: sub.length, segmentos: segsDe(sub) };
    }).filter((x) => x.total).sort((a, b) => b.total - a.total);

    const porResp = D.RESPONSAVEIS.map((r) => {
      const sub = lista.filter((s) => s.responsavel === r);
      const abertas = sub.filter((s) => !C.finalizada(s)).length;
      const med = R.mediana(sub.filter((s) => C.finalizada(s)).map((s) => R.temposPorEtapa(s).total));
      return { nome: r.replace(' (exemplo)', ''), total: sub.length, valor: sub.length,
        rotuloValor: sub.length, apoio: abertas + ' em aberto · mediana ' + emTexto(med) };
    }).filter((x) => x.total).sort((a, b) => b.total - a.total);

    return `<section class="g3">
      <div class="cartao"><div class="cartao__cab"><h3>Por cliente ${C.etq('4.6')}</h3>
        ${C.info('Uma solicitação com três clientes conta nos três — por isso a soma desta lista é MAIOR que o total. É contagem por cliente, não divisão do total.')}</div>
        ${P.listaBarras(porCliente)}
        <p class="nota">Legenda: <i class="bs__cor bs__cor--aprovado"></i>aprovado
          <i class="bs__cor bs__cor--meio-termo"></i>em parte
          <i class="bs__cor bs__cor--reprovado"></i>reprovado
          <i class="bs__cor bs__cor--andamento"></i>em aberto</p>
      </div>
      <div class="cartao"><div class="cartao__cab"><h3>Por responsável</h3>
        ${C.info('Quem está com quantas, e a mediana de quanto levam as que essa pessoa concluiu. Carga atual, não produtividade: um cadastro difícil demora e isso não é demérito de ninguém.')}</div>
        ${P.listaBarras(porResp, { apoio: true })}
      </div>
      <div class="cartao"><div class="cartao__cab"><h3>Por formulário</h3>
        ${C.info('Terceiro, Agregado e Candidato. Aqui a soma FECHA com o total: cada solicitação vem de um formulário só.')}</div>
        ${P.listaBarras(porForm)}
      </div>
    </section>`;
  }

  /* ---- [4.7] A tabela ----------------------------------------------------- */
  const COLUNAS = [
    { id: 'criadoEm', rot: 'Enviado' },
    { id: 'modulo', rot: 'Formulário' },
    { id: 'condutor', rot: 'Motorista' },
    { id: 'clientes', rot: 'Clientes', semOrd: true },
    { id: 'prioridade', rot: 'Prioridade' },
    { id: 'responsavel', rot: 'Responsável' },
    { id: 'tempo', rot: 'Tempo', dir: true },
    { id: 'situacao', rot: 'Situação' },
  ];

  function ordenar(lista) {
    const k = F.ordem;
    const v = (s) => {
      if (k === 'tempo') return C.finalizada(s) ? R.temposPorEtapa(s).total : C.abertaHa(s);
      if (k === 'prioridade') return s.prioridade.ordem;
      if (k === 'clientes') return s.clientes.join();
      return s[k] == null ? '' : s[k];
    };
    return lista.slice().sort((a, b) => {
      const x = v(a), y = v(b);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return F.cresc ? r : -r;
    });
  }

  function tabela(lista) {
    const ord = ordenar(lista);
    const total = Math.max(1, Math.ceil(ord.length / porPagina));
    if (F.pagina > total) F.pagina = total;
    const pag = ord.slice((F.pagina - 1) * porPagina, F.pagina * porPagina);

    if (!lista.length) {
      return `<section class="cartao"><div class="cartao__cab"><h3>Solicitações ${C.etq('4.7')}</h3></div>
        ${C.estado('filtro', 'Nenhuma solicitação com estes filtros',
          'O período tem solicitações, mas nenhuma passa pelos filtros aplicados.',
          '<button class="btn btn--pri" id="btn-limpar2">Limpar filtros</button>')}</section>`;
    }

    return `<section class="cartao cartao--tabela">
      <div class="cartao__cab">
        <h3>Solicitações ${C.etq('4.7')}</h3>
        <div class="direita">
          <div class="busca"><label class="sr" for="b-tab">Buscar motorista</label>
            ${ic('search')}<input id="b-tab" type="search" placeholder="Motorista, placa ou proprietário" value="${esc(F.motorista)}"></div>
          <div class="seg" role="group" aria-label="Densidade">
            <button data-dens="confortavel" aria-pressed="${document.documentElement.dataset.densidade !== 'compacta'}">${ic('density_large')}Confortável</button>
            <button data-dens="compacta" aria-pressed="${document.documentElement.dataset.densidade === 'compacta'}">${ic('density')}Compacta</button>
          </div>
        </div>
      </div>
      <div class="grade-caixa">
        <table class="grade grade--cartoes">
          <thead><tr>${COLUNAS.map((c) => c.semOrd
            ? `<th class="${c.dir ? 'dir' : ''}"><span>${esc(c.rot)}</span></th>`
            : `<th class="${c.dir ? 'dir' : ''}" ${F.ordem === c.id ? `aria-sort="${F.cresc ? 'ascending' : 'descending'}"` : ''}>
                 <button data-ord="${c.id}">${esc(c.rot)}${ic(F.ordem === c.id ? (F.cresc ? 'arrow_up' : 'arrow_down') : 'swap_vert', 'ord')}</button></th>`).join('')}
          </tr></thead>
          <tbody>${pag.map(linha).join('')}</tbody>
        </table>
      </div>
      <div class="paginacao">
        <span class="mudo num">${(F.pagina - 1) * porPagina + 1}–${Math.min(F.pagina * porPagina, ord.length)} de ${ord.length}</span>
        <div class="paginacao__btn">
          <button class="btn btn--pequeno" data-pag="${F.pagina - 1}" ${F.pagina === 1 ? 'disabled' : ''}>${ic('chevron_left')}Anterior</button>
          <span class="mudo num">${F.pagina} / ${total}</span>
          <button class="btn btn--pequeno" data-pag="${F.pagina + 1}" ${F.pagina === total ? 'disabled' : ''}>Próxima${ic('chevron_right')}</button>
        </div>
      </div>
    </section>`;
  }

  function linha(s) {
    const t = C.finalizada(s) ? R.temposPorEtapa(s).total : C.abertaHa(s);
    const prio = s.prioridade;
    return `<tr tabindex="0" data-abrir="${s.id}">
      <td class="c-dt nw">${C.fmtData(s.criadoEm, true)}</td>
      <td class="c-mod">${esc(s.moduloRotulo)}</td>
      <td class="c-nome"><span class="principal-txt">${esc(s.condutor)}</span>
        <span class="sub">CPF ${esc(s.cpf)}${s.placas.length ? ' · ' + s.placas.map((p) => '<b class="placa">' + esc(p) + '</b>').join(' ') : ''}</span></td>
      <td class="c-pre"><span class="chips">${C.chipsCliente(s.clientes)}</span></td>
      <td class="c-prio nw"><span class="prio prio--${prio.id === 'alta' ? 'alta' : prio.id === 'media' ? 'media' : 'baixa'}">${esc(prio.rotulo)}</span></td>
      <td class="c-resp nw">${s.responsavel
        ? `<span class="resp"><span class="avatar avatar--p">${esc(C.iniciais(s.responsavel))}</span>${esc(s.responsavel.replace(' (exemplo)', ''))}</span>`
        : '<span class="mudo">ninguém ainda</span>'}</td>
      <td class="dir c-esp nw">${t == null ? '—' : `<span class="espera ${C.atrasada(s) ? 'espera--err' : ''}">${emTexto(t)}</span>
        ${window.PECAS.barraIdade(t, s.previstoMin)}`}</td>
      <td class="c-sit nw">${C.chipSituacao(s)}</td>
    </tr>`;
  }

  /* ======================================================================== */
  /* Eventos                                                                   */
  /* ======================================================================== */
  function ligar(app) {
    const re = () => desenhar(app);

    $$('[data-atalho]').forEach((b) => b.addEventListener('click', () => {
      F.atalho = b.dataset.atalho; F.pagina = 1; re();
    }));

    $$('[data-escopo]').forEach((b) => b.addEventListener('click', () => {
      F.escopo = b.dataset.escopo; F.pagina = 1; re();
      C.toast(F.escopo === 'minhas' ? 'Mostrando só o que você enviou' : 'Mostrando tudo o que você acompanha', 'groups');
    }));

    // Barra de situações: clique troca, Shift/Ctrl soma. A regra do dashboard.
    $$('[data-faixa]').forEach((b) => b.addEventListener('click', (e) => {
      const id = b.dataset.faixa;
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        F.faixas = F.faixas.includes(id) ? F.faixas.filter((x) => x !== id) : F.faixas.concat(id);
      } else {
        F.faixas = F.faixas.length === 1 && F.faixas[0] === id ? [] : [id];
      }
      F.pagina = 1; re();
    }));

    $$('[data-tirar]').forEach((b) => b.addEventListener('click', () => {
      const [k, v] = b.dataset.tirar.split(':');
      if (k === 'faixa') F.faixas = F.faixas.filter((x) => x !== v);
      else F[k] = '';
      F.pagina = 1; re();
    }));

    const limpar = () => { const e = F.escopo, a = F.atalho; zerar(); F.escopo = e; F.atalho = a; re(); };
    const bl = $('#btn-limpar'); if (bl) bl.addEventListener('click', limpar);
    const bl2 = $('#btn-limpar2'); if (bl2) bl2.addEventListener('click', limpar);

    const bp = $('#btn-periodo'); if (bp) bp.addEventListener('click', () => abrirCalendario(bp, app));
    const bg = $('#btn-graficos'); if (bg) bg.addEventListener('click', () => {
      C.PREF.gravar('acomp-graficos', graficosOcultos() ? 'mostra' : 'oculta'); re();
    });
    const bf = $('#btn-filtros'); if (bf) bf.addEventListener('click', () => abrirFiltros(app));
    const ba = $('#btn-atualizar'); if (ba) ba.addEventListener('click', () => {
      // No sistema real isto refaz o fetch. Aqui mostra o estado "carregando".
      $('#ac-corpo').innerHTML = `<section class="cartao">${C.esqueleto(8)}</section>`;
      setTimeout(re, 420);
    });
    const be = $('#btn-exportar'); if (be) be.addEventListener('click', () => exportar(app));

    $$('[data-ord]').forEach((b) => b.addEventListener('click', () => {
      if (F.ordem === b.dataset.ord) F.cresc = !F.cresc;
      else { F.ordem = b.dataset.ord; F.cresc = false; }
      re();
    }));
    $$('[data-pag]').forEach((b) => b.addEventListener('click', () => {
      F.pagina = Number(b.dataset.pag); re();
      $('.grade-caixa').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }));
    $$('[data-dens]').forEach((b) => b.addEventListener('click', () => {
      document.documentElement.dataset.densidade = b.dataset.dens;
      C.PREF.gravar('densidade', b.dataset.dens); re();
    }));
    const bt = $('#b-tab');
    if (bt) {
      let t;
      bt.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => { F.motorista = bt.value; F.pagina = 1; re(); const n = $('#b-tab'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 260);
      });
    }
    const va = $('[data-ver-abertas]');
    if (va) va.addEventListener('click', () => {
      F.faixas = ['em_analise', 'aguardando_rdo', 'em_andamento', 'externo']; F.pagina = 1; re();
    });

    $$('[data-abrir]').forEach((el) => {
      const abrir = () => detalhe(Number(el.dataset.abrir));
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') abrir(); });
    });
  }

  /* ---- Gaveta de filtros -------------------------------------------------- */
  function abrirFiltros(app) {
    C.gaveta({
      titulo: 'Filtros',
      sub: 'Os principais primeiro. Vazio significa "todos".',
      corpo: `
        <div class="secao-f"><h3>Principais</h3>
          <p class="mudo" style="margin:-4px 0 4px">O período é escolhido no calendário, ao lado do título.</p>
          <label class="campo"><span>Motorista</span><input type="search" id="f-mot" value="${esc(F.motorista)}" placeholder="Nome do condutor"></label>
          <label class="campo"><span>Placa</span><input type="search" id="f-pla" value="${esc(F.placa)}" placeholder="ABC1D23"></label>
          <label class="campo"><span>Proprietário</span><input type="search" id="f-pro" value="${esc(F.proprietario)}" placeholder="Nome ou razão social"></label>
        </div>
        <div class="secao-f"><h3>Formulário e cliente</h3>
          <label class="campo"><span>Formulário</span><select id="f-mod"><option value="">Todos</option>
            ${D.MODULOS.map((m) => `<option value="${m.slug}" ${F.modulo === m.slug ? 'selected' : ''}>${esc(m.curto)}</option>`).join('')}</select></label>
          <label class="campo"><span>Cliente</span><select id="f-cli"><option value="">Todos</option>
            ${D.CLIENTES.map((c) => `<option value="${esc(c)}" ${F.cliente === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        </div>
        <div class="secao-f"><h3>Situação, responsável e prioridade</h3>
          <div class="atalhos">${D.FAIXAS.map((f) => `<button type="button" class="chipf" data-gf="${f.id}"
            aria-pressed="${F.faixas.includes(f.id)}">${esc(f.rotulo)}</button>`).join('')}</div>
          <label class="campo"><span>Responsável</span><select id="f-resp"><option value="">Todos</option>
            ${D.RESPONSAVEIS.map((r) => `<option value="${esc(r)}" ${F.responsavel === r ? 'selected' : ''}>${esc(r.replace(' (exemplo)', ''))}</option>`).join('')}</select></label>
          <label class="campo"><span>Prioridade</span><select id="f-prio"><option value="">Todas</option>
            ${D.PRIORIDADES.map((p) => `<option value="${p.id}" ${F.prioridade === p.id ? 'selected' : ''}>${esc(p.rotulo)}</option>`).join('')}</select></label>
        </div>`,
      pe: `<button class="btn" data-acao="limpar">Limpar tudo</button><button class="btn btn--pri" data-acao="aplicar">Aplicar</button>`,
      aoAbrir: (g) => {
        $$('[data-gf]', g).forEach((b) => b.addEventListener('click', () => {
          const on = b.getAttribute('aria-pressed') === 'true';
          b.setAttribute('aria-pressed', String(!on));
        }));
        $('[data-acao=limpar]', g).addEventListener('click', () => {
          const e = F.escopo; zerar(); F.escopo = e; C.fecharCamada(); desenhar(app);
        });
        $('[data-acao=aplicar]', g).addEventListener('click', () => {
          F.motorista = $('#f-mot', g).value.trim();
          F.placa = $('#f-pla', g).value.trim();
          F.proprietario = $('#f-pro', g).value.trim();
          F.modulo = $('#f-mod', g).value;
          F.cliente = $('#f-cli', g).value;
          F.responsavel = $('#f-resp', g).value;
          F.prioridade = $('#f-prio', g).value;
          F.faixas = $$('[data-gf]', g).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.gf);
          F.pagina = 1;
          C.fecharCamada();
          desenhar(app);
        });
      },
    });
  }

  /* ---- Exportar ----------------------------------------------------------- */
  function exportar(app) {
    const lista = filtrar(noPeriodo(base(app.papel), intervalo()));
    if (!lista.length) return C.toast('Nenhuma solicitação com estes filtros', 'error');
    // Exporta o FILTRADO, e com mais colunas do que a tela: é na planilha que
    // se cruza dado. Os tempos vão em MINUTOS, para somar e dar média lá.
    const cab = ['Nº', 'Enviado', 'Formulário', 'Solicitante', 'Motorista', 'CPF', 'Proprietário', 'Placas',
      'Clientes', 'Prioridade', 'Situação', 'Responsável', 'Assumido em',
      'Min. p/ assumir', 'Min. RDO', 'Min. gerenciadoras', 'Min. total', 'Previsão (min)'];
    const linhas = lista.map((s) => {
      const t = R.temposPorEtapa(s);
      return [s.id, C.fmtData(s.criadoEm, true), s.moduloRotulo, s.solicitante.email, s.condutor, s.cpf,
        s.proprietario || '', s.placas.join(' / '), s.clientes.join(' | '), s.prioridade.rotulo,
        D.SITUACOES[s.situacao].rotulo, s.responsavel || '', s.assumidoEm ? C.fmtData(s.assumidoEm, true) : '',
        t.esperaAssumir, t.rdo, t.gerenciadoras, t.total, s.previstoMin];
    });
    C.modal({
      titulo: 'Exportar para Excel',
      sub: 'No protótipo nada é baixado. Isto é o que a planilha teria.',
      corpo: `<p>Seriam exportadas <b class="num">${lista.length}</b> linhas e <b class="num">${cab.length}</b> colunas —
          mais colunas do que a tabela mostra, porque na planilha o espaço não é escasso e é lá que se cruza dado.</p>
        <p class="mudo">Os tempos vão em <b>minutos</b>, como número: "1 h 20 min" seria bonito e inútil numa coluna de cálculo.</p>
        <div class="grade-caixa" style="max-height:260px"><table class="grade"><thead><tr>${cab.map((c) => `<th><span>${esc(c)}</span></th>`).join('')}</tr></thead>
          <tbody>${linhas.slice(0, 5).map((l) => `<tr>${l.map((v) => `<td class="nw">${esc(v == null ? '—' : v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="mudo">Primeiras 5 de ${lista.length}.</p>`,
      pe: `<button class="btn btn--pri" data-fechar>Entendi</button>`,
    });
  }

  /* ---- Status em cada gerenciadora (Motorista | Veículo) -------------------
     Fonte HOJE: o Tráfego informa no painel. Amanhã: a execução de cada
     destino (conector ligado) atualiza sozinha. A tela é a mesma.
     Recorte pela pesquisa: "só motorista" não tem linha de veículo e vice-versa;
     candidato não tem veículo. */
  const ST_GR = {
    aprovado:    { r: 'Aprovado',         tom: 'ok',   ic: 'check' },
    reprovado:   { r: 'Reprovado',        tom: 'err',  ic: 'close' },
    analise:     { r: 'Em análise',       tom: 'info', ic: 'schedule' },
    aguardando:  { r: 'Aguardando envio', tom: '',     ic: 'schedule' },
    nao_enviado: { r: 'Não enviado',      tom: '',     ic: 'close' },
  };
  const FINAL = (x) => x === 'aprovado' || x === 'reprovado';

  function statusGerenciadoras(s) {
    const tp = s.tipoPesquisa;
    const temMot = ['completo', 'motorista', 'renovacao'].includes(tp) || s.modulo === 'candidato';
    const temVei = s.modulo !== 'candidato' && ['completo', 'veiculo', 'carreta', 'renovacao'].includes(tp);
    const G = Object.fromEntries(D.GERENCIADORAS.map((g) => [g.id, g]));
    const linhas = [];
    s.clientes.forEach((c) => (D.GR_DO_CLIENTE[c] || []).forEach((gid) => {
      let l = linhas.find((x) => x.g.id === gid);
      if (!l) { l = { g: G[gid], clientes: [] }; linhas.push(l); }
      l.clientes.push(c);
    }));
    linhas.forEach((l, i) => {
      let base, quando = null, rotQuando = '';
      if (s.rdoAprovado === false) { base = 'nao_enviado'; rotQuando = 'RDO reprovado'; }
      else if (!s.rdoAprovado) { base = 'aguardando'; rotQuando = 'sai depois do RDO aprovado'; }
      else {
        const decs = l.clientes.map((c) => s.decisoes[c]).filter(Boolean);
        if (decs.length === l.clientes.length) {
          base = decs.some((d) => d.status === 'reprovado') ? 'reprovado' : 'aprovado';
          quando = decs.map((d) => d.em).sort().pop(); rotQuando = 'respondeu ';
        } else { base = 'analise'; quando = s.rdoEm; rotQuando = 'enviado '; }
      }
      // Motorista e veículo respondem separado: exemplo fixo pelo nº.
      let mot = base, vei = base;
      if (base === 'reprovado' && temMot && temVei) { if ((s.id + i) % 2) vei = 'aprovado'; else mot = 'aprovado'; }
      if (base === 'analise' && temMot && temVei && (s.id + i) % 3 === 0) mot = 'aprovado';
      l.mot = temMot ? mot : null;
      l.vei = temVei ? vei : null;
      l.quando = quando; l.rotQuando = rotQuando;
      l.respondeu = [l.mot, l.vei].filter(Boolean).every(FINAL);
    });
    return { linhas, temMot, temVei };
  }

  function blocoGerenciadoras(s) {
    const { linhas, temMot, temVei } = statusGerenciadoras(s);
    const tit = `<h4 class="bloco-tit">${ic('verified_user')}Gerenciadoras</h4>`;
    if (!linhas.length) {
      return tit + '<p class="mudo">Nenhuma gerenciadora ligada aos clientes deste cadastro.</p>';
    }
    const chip = (k, oQue) => {
      if (!k) return `<td class="gr-st__fora" title="Não faz parte desta pesquisa">—</td>`;
      const x = ST_GR[k];
      return `<td><span class="chip${x.tom ? ' chip--' + x.tom : ''}" aria-label="${esc(oQue + ': ' + x.r)}">${ic(x.ic)}${esc(x.r)}</span></td>`;
    };
    const resp = linhas.filter((l) => l.respondeu).length;
    const enviadas = linhas.filter((l) => l.quando && s.rdoAprovado).length;
    const resumo = !s.rdoAprovado
      ? (s.rdoAprovado === false ? 'Não foi enviado: o RDO reprovou.' : 'Ainda não enviado: sai depois do RDO aprovado.')
      : `${resp} de ${linhas.length} ${linhas.length === 1 ? 'respondeu' : 'responderam'}` + (enviadas - resp > 0 ? ` · ${enviadas - resp} em análise` : '');
    return tit + `
      <p class="gr-st__resumo">${esc(resumo)}</p>
      <div class="gr-st__caixa"><table class="gr-st__t">
        <thead><tr><th scope="col">Gerenciadora</th><th scope="col">Motorista</th><th scope="col">Veículo</th></tr></thead>
        <tbody>${linhas.map((l) => `<tr>
          <th scope="row"><span class="gr-st__nome" style="--pg:${l.g.cor}"><i class="pb-pino" aria-hidden="true"></i>${esc(l.g.nome)}</span>
            <small>${esc(l.clientes.map(C.nomeCliente || ((c) => c)).join(', '))}${l.rotQuando ? ' · ' + esc(l.rotQuando) : ''}${l.quando ? esc(C.fmtData(l.quando, true)) : ''}</small></th>
          ${chip(l.mot, 'Motorista')}${chip(l.vei, 'Veículo')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="nota">${!temMot ? 'Pesquisa só do veículo: sem linha de motorista. ' : !temVei ? 'Sem veículo nesta pesquisa. ' : ''}Hoje o status é informado pelo Tráfego no painel. Quando a integração de cada gerenciadora for ligada, ele chega sozinho. No sistema real esta lista se atualiza sem recarregar a página.</p>`;
  }

  /* ---- Detalhe de uma solicitação ----------------------------------------- */
  function detalhe(id) {
    const s = D.SOLICITACOES.find((x) => x.id === id);
    if (!s) return;
    const t = R.temposPorEtapa(s);
    const etapas = [
      { r: 'Enviada', q: C.fmtData(s.criadoEm, true), ok: true },
      { r: 'Assumida', q: s.assumidoEm ? C.fmtData(s.assumidoEm, true) + ' · ' + s.responsavel : null },
      { r: 'RDO', q: s.rdoEm ? C.fmtData(s.rdoEm, true) + ' · ' + (s.rdoAprovado ? 'aprovado' : 'reprovado') : null, erro: s.rdoAprovado === false },
      { r: 'Concluída', q: s.finalizadoEm ? C.fmtData(s.finalizadoEm, true) : null },
    ];
    C.modal({
      titulo: '#' + s.id + ' · ' + s.condutor,
      sub: s.moduloRotulo + ' · enviada por ' + esc(s.solicitante.email),
      larga: true,
      corpo: `
        <div class="det-topo">${C.chipSituacao(s)}
          <span class="chips">${C.chipsCliente(s.clientes)}</span>
          <span class="chip chip--contorno">${esc(s.prioridade.rotulo)}</span></div>
        ${window.PECAS.fichasCadastro(s)}
        <div class="det-dupla">
          <section class="det-dupla__etapa">
            <h4 class="bloco-tit">${ic('history')}Etapa</h4>
            <ul class="tempo">${etapas.map((e) => `<li class="${e.erro ? 'erro' : e.q ? 'feito' : ''}">
              <span class="tempo__p">${ic(e.erro ? 'close' : e.q ? 'check' : 'schedule')}</span>
              <span><span class="tempo__t">${esc(e.r)}</span>
              <span class="tempo__m">${e.q ? esc(e.q) : 'ainda não'}</span></span></li>`).join('')}</ul>
          </section>
          <section class="det-dupla__gr gr-st">${blocoGerenciadoras(s)}</section>
        </div>
        <h4 class="bloco-tit">${ic('schedule')}Tempos</h4>
        <div class="bm-lista">
          ${P.barraMeta({ rotulo: 'Esperando ser assumida', valor: t.esperaAssumir, meta: 30 })}
          ${P.barraMeta({ rotulo: 'Pesquisa RDO', valor: t.rdo, meta: 30 })}
          ${P.barraMeta({ rotulo: 'Gerenciadoras', valor: t.gerenciadoras, meta: 30 })}
          ${P.barraMeta({ rotulo: 'Total', valor: t.total != null ? t.total : C.abertaHa(s), meta: s.previstoMin,
            apoio: t.total == null ? 'ainda em curso' : '' })}
        </div>
        <p class="nota">${s.documentos} documento(s) anexado(s). No sistema real, abrem aqui.</p>`,
      pe: `<button class="btn" data-fechar>Fechar</button>
           <a class="btn btn--pri" href="#/painel">${ic('open_in_new')}Abrir no Painel ${esc(s.moduloRotulo)}</a>`,
    });
  }

  window.PAGINAS.acompanhamento = pagina;
})();
