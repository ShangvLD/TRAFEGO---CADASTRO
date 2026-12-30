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
  /* PORTE PARA O SISTEMA REAL (18/12/2026) — gerado por scratchpad/portar_acomp.py.
     O desenho e as regras são os do protótipo aprovado. Mudou só:
       - os dados vêm de /api/minhas-solicitacoes e /api/relatorios (as mesmas
         rotas de antes, cada uma com a sua checagem no servidor);
       - a linha é identificada por "módulo:id" (os ids se repetem entre módulos);
       - Atualizar refaz a busca; Exportar baixa a planilha de verdade;
       - o detalhe mostra o cadastro real. Nada fictício entra na tela. */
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
  // Padrão: gráficos OCULTOS, a lista logo abaixo dos quatro números (como o time usa o protótipo).
  const graficosOcultos = () => C.PREF.ler('acomp-graficos', 'oculta') === 'oculta';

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
    C.camadas().appendChild(pop);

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
  function escoposDoPapel() {
    const u = window.permissoes || {};
    const temForm = (u.formularios || []).length;
    const temPainel = (u.paineis || []).length;
    const r = [];
    if (temPainel) r.push('todas');
    if (temForm) r.push('minhas');
    return r;
  }

  function base() {
    const escopos = escoposDoPapel();
    const escopo = F.escopo && escopos.includes(F.escopo) ? F.escopo : escopos[0];
    F.escopo = escopo;
    return CARGA[escopo] || [];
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

  /** A busca da tabela: motorista, CPF (com ou sem pontuação), placa ou proprietário. */
  function casaBusca(s, termo) {
    if (semAcento(s.condutor).includes(termo) || semAcento(s.proprietario).includes(termo)) return true;
    const dig = termo.replace(/\D/g, '');
    if (dig.length >= 3 && s.cpfDig && s.cpfDig.includes(dig)) return true;
    const pl = termo.replace(/[^A-Z0-9]/g, '');
    return !!pl && s.placas.some((p) => semAcento(p).replace(/[^A-Z0-9]/g, '').includes(pl));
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
      if (mot && !casaBusca(s, mot)) return false;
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
    base();
    if (!CARGA[F.escopo]) {
      const corpo = $('#ac-corpo');
      if (corpo) corpo.innerHTML = `<section class="cartao">${C.esqueleto(8)}</section>`;
      carregar(F.escopo).then(() => desenhar(app)).catch((e) => {
        $('#ac-topo').innerHTML = '';
        $('#ac-corpo').innerHTML = C.estado('erro', 'Não foi possível carregar', e.message || 'Tente atualizar a página.',
          '<button class="btn btn--pri" id="btn-tentar">Tentar de novo</button>');
        const b = $('#btn-tentar'); if (b) b.addEventListener('click', () => desenhar(app));
      });
      return;
    }
    const intv = intervalo();
    const tudo = base();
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
    const escopos = escoposDoPapel();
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
          return `<li class="paradas__i" tabindex="0" data-abrir="${esc(s.chave)}">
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
          <div class="busca"><label class="sr" for="b-tab">Buscar por motorista, CPF, placa ou proprietário</label>
            ${ic('search')}<input id="b-tab" type="search" placeholder="Motorista, CPF, placa ou proprietário" value="${esc(F.motorista)}"
              autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="b-tab-sug">
            <div class="busca-res" id="b-tab-sug" role="listbox" aria-label="Sugestões de motorista" hidden></div></div>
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
    return `<tr tabindex="0" data-abrir="${esc(s.chave)}">
      <td class="c-dt nw">${C.fmtData(s.criadoEm, true)}</td>
      <td class="c-mod">${esc(s.moduloRotulo)}</td>
      <td class="c-nome"><span class="principal-txt">${esc(s.condutor)}</span>
        <span class="sub">${s.cpf ? 'CPF <span class="ac-cpf">' + esc(s.cpf) + '</span>' : '#' + s.id}${s.placas.length ? ' · ' + s.placas.map((p) => '<b class="placa">' + esc(p) + '</b>').join(' ') : ''}</span></td>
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
      F.escopo = b.dataset.escopo; F.pagina = 1;
      try { localStorage.setItem('acomp-visao', F.escopo); const u = new URL(location.href); u.searchParams.set('visao', F.escopo); history.replaceState(null, '', u); } catch (e) { /* */ }
      re();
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
      delete CARGA[F.escopo];
      re();
    });
    const be = $('#btn-exportar'); if (be) be.addEventListener('click', () => exportar());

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
    const sug = $('#b-tab-sug');
    if (bt) {
      let t;
      let marcado = -1;
      const fecharSug = () => { if (sug) sug.hidden = true; bt.setAttribute('aria-expanded', 'false'); marcado = -1; };
      const itensSug = () => sug ? [...sug.querySelectorAll('button[data-nome]')] : [];
      const marcarSug = (n) => {
        const its = itensSug();
        if (!its.length) return;
        marcado = (n + its.length) % its.length;
        its.forEach((x, i) => x.setAttribute('aria-selected', i === marcado ? 'true' : 'false'));
        its[marcado].scrollIntoView({ block: 'nearest' });
      };
      const pintarSug = () => {
        if (!sug) return;
        const termo = semAcento(bt.value.trim());
        if (!termo) { fecharSug(); return; }
        const porNome = new Map();
        noPeriodo(base(), intervalo()).forEach((s) => {
          if (s.condutor && semAcento(s.condutor).includes(termo)) porNome.set(s.condutor, (porNome.get(s.condutor) || 0) + 1);
        });
        const achados = [...porNome.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
        marcado = -1;
        sug.innerHTML = achados.length
          ? achados.map(([nome, n]) => `<button type="button" role="option" aria-selected="false" data-nome="${esc(nome)}">${ic('person')}<span>${esc(nome)}</span><span class="n">${n}</span></button>`).join('')
          : '<p>Nenhum motorista encontrado neste período</p>';
        sug.hidden = false;
        bt.setAttribute('aria-expanded', 'true');
      };
      const escolherSug = (nome) => {
        fecharSug();
        F.motorista = nome; F.pagina = 1; re();
        const n = $('#b-tab'); if (n) n.focus();
      };
      bt.addEventListener('input', () => {
        pintarSug();
        clearTimeout(t);
        t = setTimeout(() => { F.motorista = bt.value; F.pagina = 1; re(); const n = $('#b-tab'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 260);
      });
      bt.addEventListener('focus', () => { if (bt.value.trim()) pintarSug(); });
      bt.addEventListener('blur', () => setTimeout(fecharSug, 150));
      bt.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (!sug || sug.hidden) pintarSug(); marcarSug(marcado + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); marcarSug(marcado - 1); }
        else if (e.key === 'Escape' && sug && !sug.hidden) { e.preventDefault(); fecharSug(); }
        else if (e.key === 'Enter' && sug && !sug.hidden && marcado >= 0) {
          e.preventDefault();
          const its = itensSug();
          if (its[marcado]) escolherSug(its[marcado].dataset.nome);
        }
      });
      if (sug) sug.addEventListener('mousedown', (e) => {
        const b = e.target.closest('button[data-nome]');
        if (!b) return;
        e.preventDefault();
        escolherSug(b.dataset.nome);
      });
    }
    const va = $('[data-ver-abertas]');
    if (va) va.addEventListener('click', () => {
      F.faixas = ['em_analise', 'aguardando_rdo', 'em_andamento', 'externo']; F.pagina = 1; re();
    });

    $$('[data-abrir]').forEach((el) => {
      const abrir = () => detalhe(el.dataset.abrir);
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

  /* ---- Exportar -----------------------------------------------------------
     Exporta o FILTRADO, com mais colunas do que a tela: é na planilha que se
     cruza dado. Tempos em MINUTOS, como número. CPF inteiro: é dado de trabalho do cadastro. */
  function exportar() {
    const lista = filtrar(noPeriodo(base(), intervalo()));
    if (!lista.length) return C.toast('Nenhuma solicitação com estes filtros', 'error');
    const cab = ['Nº', 'Enviado', 'Formulário', 'Solicitante', 'Motorista', 'CPF', 'Proprietário', 'Placas',
      'Clientes', 'Prioridade', 'Situação', 'Responsável', 'Assumido em',
      'Min. p/ assumir', 'Min. RDO', 'Min. gerenciadoras', 'Min. total', 'Previsão (min)'];
    const larg = [8, 18, 14, 30, 32, 16, 32, 20, 34, 18, 20, 26, 18, 15, 12, 18, 12, 14];
    const linhas = lista.map((s) => {
      const t2 = R.temposPorEtapa(s);
      const v = (x) => (x == null ? '' : x);
      return [s.id, C.fmtData(s.criadoEm, true), s.moduloRotulo, s.solicitante.email, s.condutor, s.cpf || '',
        s.proprietario || '', s.placas.join(' / '), s.clientes.join(' | '), s.prioridade.rotulo,
        (D.SITUACOES[s.situacao] || {}).rotulo || s.situacao, s.responsavel || '',
        s.assumidoEm ? C.fmtData(s.assumidoEm, true) : '',
        v(t2.esperaAssumir), v(t2.rdo), v(t2.gerenciadoras), v(t2.total), v(s.previstoMin)];
    });
    try {
      const blob = window.gerarXlsx(cab.map((c, i) => ({ titulo: c, largura: larg[i] })), linhas, 'Solicitações');
      const h = new Date(); const p = (n) => String(n).padStart(2, '0');
      window.baixarBlob(blob, `acompanhamento_${F.escopo === 'minhas' ? 'minhas_' : ''}${p(h.getDate())}-${p(h.getMonth() + 1)}-${h.getFullYear()}.xlsx`);
      C.toast(lista.length + ' linha(s) exportada(s)', 'download');
    } catch (e) {
      C.toast('Não foi possível gerar a planilha: ' + e.message, 'error');
    }
  }

  /* ======================================================================== */
  /* DADOS REAIS                                                               */
  /* ======================================================================== */

  /* Situações e faixas: as MESMAS nove do servidor (src/fluxo.js), com o
     rótulo, o tom e a ajuda do protótipo. Uma situação que o servidor
     inventar amanhã entra com o rótulo que ele mandar e fica fora das faixas:
     a barra então mostra "soma ≠ total" em vez de esconder a diferença. */
  Object.assign(D, {
    SITUACOES: {
      em_analise:        { rotulo: 'Em análise',        tom: 'espera',     fim: false, ajuda: 'Enviado. Ninguém assumiu ainda.' },
      aguardando_rdo:    { rotulo: 'Aguardando RDO',    tom: 'espera',     fim: false, ajuda: 'Faça a pesquisa no RDO antes de acionar as gerenciadoras.' },
      em_andamento:      { rotulo: 'Em andamento',      tom: 'andamento',  fim: false, ajuda: 'Alguém assumiu e está conduzindo o cadastro.' },
      pendente_shopee:   { rotulo: 'Pendente Shopee',   tom: 'externo',    fim: false, ajuda: 'Aguardando a Shopee. Sem cadastro prévio, o retorno pode levar até 24 h.' },
      pendente_amazon:   { rotulo: 'Pendente Amazon',   tom: 'externo',    fim: false, ajuda: 'Aguardando retorno da Amazon.' },
      aprovado:          { rotulo: 'Aprovado',          tom: 'aprovado',   fim: true,  ajuda: 'Aprovado em todos os clientes.' },
      aprovado_em_parte: { rotulo: 'Aprovado em parte', tom: 'meio-termo', fim: true,  ajuda: 'Aprovado em alguns clientes e reprovado em outros.' },
      reprovado:         { rotulo: 'Reprovado',         tom: 'reprovado',  fim: true,  ajuda: 'Reprovado em todos os clientes.' },
      reprovado_rdo:     { rotulo: 'Reprovado no RDO',  tom: 'reprovado',  fim: true,  ajuda: 'Reprovado na pesquisa interna. Não segue para as gerenciadoras.' },
    },
    FAIXAS: [
      { id: 'em_analise',        rotulo: 'Em análise',                tom: 'espera',     situacoes: ['em_analise'] },
      { id: 'aguardando_rdo',    rotulo: 'Aguardando RDO',            tom: 'espera2',    situacoes: ['aguardando_rdo'] },
      { id: 'em_andamento',      rotulo: 'Em andamento',              tom: 'andamento',  situacoes: ['em_andamento'] },
      { id: 'externo',           rotulo: 'Esperando cliente externo', tom: 'externo',    situacoes: ['pendente_shopee', 'pendente_amazon'] },
      { id: 'aprovado',          rotulo: 'Aprovado',                  tom: 'aprovado',   situacoes: ['aprovado'] },
      { id: 'aprovado_em_parte', rotulo: 'Aprovado em parte',         tom: 'meio-termo', situacoes: ['aprovado_em_parte'] },
      { id: 'reprovado',         rotulo: 'Reprovado',                 tom: 'reprovado',  situacoes: ['reprovado', 'reprovado_rdo'] },
    ],
    // O protótipo usa alta/média/baixa; o servidor, imediato/urgente/pode_aguardar.
    // O rótulo mostrado é sempre o do servidor.
    PRIORIDADES: [
      { id: 'alta', rotulo: 'Imediato', ordem: 1 },
      { id: 'media', rotulo: 'Urgente', ordem: 2 },
      { id: 'baixa', rotulo: 'Pode aguardar', ordem: 3 },
    ],
    MODULOS: [], CLIENTES: [], RESPONSAVEIS: [],
  });
  const PRIO = { imediato: 'alta', urgente: 'media', pode_aguardar: 'baixa' };

  /* O que já foi buscado, por escopo. Atualizar apaga e busca de novo. */
  const CARGA = {};

  const iso = (v) => {
    const d = v && (window.comoData ? window.comoData(v) : new Date(v));
    return d && !isNaN(d) ? d.toISOString() : null;
  };
  const lerJson = (v) => {
    if (!v) return {};
    if (typeof v === 'object') return v;
    try { return JSON.parse(v) || {}; } catch (e) { return {}; }
  };

  /** Uma linha da API no formato que as peças do protótipo esperam.
      Só campos tratados: as colunas cruas rdo_* NÃO são lidas. */
  function adaptar(s) {
    const sit = (s.situacao && s.situacao.situacao) || s.status_geral || s.status || 'em_analise';
    if (!D.SITUACOES[sit]) {
      D.SITUACOES[sit] = { rotulo: (s.situacao && s.situacao.rotulo) || sit, tom: 'andamento',
        fim: !!(s.situacao && s.situacao.finalizado), ajuda: (s.situacao && s.situacao.ajuda) || '' };
    }
    const rdo = s.rdo || {};
    const p = s.prioridade;
    const pid = p ? PRIO[p.id] || 'baixa' : '';
    return {
      chave: (s.modulo || 'terceiro') + ':' + s.id,
      id: s.id,
      modulo: s.modulo || 'terceiro',
      moduloRotulo: s.moduloRotulo || s.modulo || '—',
      criadoEm: iso(s.criado_em),
      assumidoEm: iso(s.assumido_em),
      finalizadoEm: iso(s.finalizado_em),
      rdoEm: rdo.restrito ? null : iso(rdo.em),
      rdoAprovado: rdo.restrito ? null : (rdo.aprovado == null ? null : rdo.aprovado),
      situacao: sit,
      condutor: s.condutor || s.solicitante_nome || '—',
      cpf: formatarCpf(s.cpf),
      cpfDig: String(s.cpf || '').replace(/\D/g, ''),
      proprietario: s.proprietario || '',
      placas: s.placas || [],
      clientes: (s.clientes || []).map((c) => String(c).toUpperCase()),
      prioridade: p ? { id: pid, rotulo: p.rotulo, ordem: p.ordem || { alta: 1, media: 2, baixa: 3 }[pid] }
        : { id: '', rotulo: 'Sem prioridade', ordem: 9 },
      responsavel: s.responsavel || null,
      previstoMin: s.previsao && typeof s.previsao.minutos === 'number' ? s.previsao.minutos : null,
      solicitante: { nome: s.solicitante_nome || '', email: s.solicitante_email || '' },
      decisoes: lerJson(s.decisoes),
      bruto: s,
    };
  }

  async function carregar(escopo) {
    const r = await fetch(escopo === 'minhas' ? '/api/minhas-solicitacoes' : '/api/relatorios');
    if (r.status === 401) { window.location.href = '/login'; return new Promise(() => {}); }
    const j = await r.json();
    if (!j.ok) throw new Error(j.erro || 'Sem permissão.');
    D.HOJE = new Date();
    const lista = (j.solicitacoes || []).map(adaptar).filter((s) => s.criadoEm);
    CARGA[escopo] = lista;

    // Opções dos filtros: só o que existe nos dados. Nada de lista fixa.
    const mods = new Map((j.modulos || []).map((m) => [m.slug, m.rotulo]));
    lista.forEach((s) => { if (!mods.has(s.modulo)) mods.set(s.modulo, s.moduloRotulo); });
    const atuais = new Map(D.MODULOS.map((m) => [m.slug, m]));
    mods.forEach((rot, slug) => {
      if (!atuais.has(slug)) atuais.set(slug, { slug, rotulo: rot, curto: String(rot).replace(/^Cadastro\s+/i, '') });
    });
    D.MODULOS = [...atuais.values()];
    const cli = new Set(D.CLIENTES), resp = new Set(D.RESPONSAVEIS);
    lista.forEach((s) => { s.clientes.forEach((c) => cli.add(c)); if (s.responsavel) resp.add(s.responsavel); });
    D.CLIENTES = [...cli].sort();
    D.RESPONSAVEIS = [...resp].sort();
    return lista;
  }

  /* ======================================================================== */
  /* DETALHE REAL                                                              */
  /* Reaproveita /api/modulos/:slug/solicitacoes/:id/detalhe — a mesma rota   */
  /* de antes, que já assina as URLs dos anexos e já aplica quem vê o quê.    */
  /* ======================================================================== */

  /* Campos, documentos e fichas: peças comuns em public/v2/fichas.js (as telas
     de Solicitações de cadastro usam as mesmas). */
  const FC = window.FichasCadastro;
  const ehRdo = FC.ehRdo;
  const formatarCpf = FC.formatarCpf;
  const camposDoDetalhe = (texto) => FC.campos(texto);
  const docCard = FC.docCard;

  /** RDO: quem acompanha o painel vê; para quem só envia, o servidor manda
      restrito:true e aqui não aparece nada além da etapa. */
  function blocoRdo(r, docs) {
    const rdo = r.rdo || {};
    if (rdo.restrito || rdo.aprovado == null) return '';
    const ok = rdo.aprovado === true;
    const comp = docs.find((d) => ehRdo(d.tipo));
    return `<section class="ac-rdo ac-rdo--${ok ? 'ok' : 'err'}">
      <h4 class="bloco-tit">${ic(ok ? 'check_circle' : 'block')}${ok ? 'RDO aprovado' : 'Reprovado no RDO'}</h4>
      <p class="mudo">${ok ? 'Liberado' : 'Reprovado'} por ${esc(rdo.por || '—')}${rdo.em ? ' · ' + esc(C.fmtData(iso(rdo.em), true)) : ''}</p>
      ${rdo.obs ? `<p><b>${ok ? 'Observação' : 'Motivo da reprovação'}:</b> ${esc(rdo.obs)}</p>`
        : ok ? '' : '<p><b>Motivo da reprovação:</b> nenhum motivo foi registrado.</p>'}
      ${comp ? `<div class="ac-docs">${docCard(comp)}</div>`
        : (!ok && rdo.temComprovante ? '<p class="mudo">Há um comprovante anexado: o arquivo é visível ao administrador.</p>' : '')}
    </section>`;
  }

  /* Gerenciadoras: o status por gerenciadora (motorista | veículo) AINDA NÃO
     é registrado no sistema. O que existe é a decisão por CLIENTE, que o
     Tráfego marca no painel. Mostra isso, com o nome certo, e diz o que falta.
     A decisão por cliente só aparece para quem acompanha o painel (escopo
     "Todas"): as telas de quem envia nunca a mostraram. */
  const ST_DEC = {
    aprovado: { r: 'Aprovado', tom: 'ok', ic: 'check' },
    reprovado: { r: 'Reprovado', tom: 'err', ic: 'close' },
  };
  function blocoGerenciadoras(s) {
    const tit = `<h4 class="bloco-tit">${ic('verified_user')}Gerenciadoras</h4>`;
    const nota = '<p class="nota">O status em cada gerenciadora (motorista e veículo) ainda não é registrado no sistema. Quando for, aparece aqui.</p>';
    if (F.escopo !== 'todas') return tit + '<p class="mudo">A situação acima resume o andamento.</p>' + nota;
    if (!s.clientes.length) return tit + '<p class="mudo">Nenhum cliente informado neste cadastro.</p>' + nota;
    const rot = s.rdoAprovado === false ? 'não segue: RDO reprovado'
      : s.rdoAprovado ? 'em análise' : 'aguardando o RDO';
    return tit + `
      <div class="gr-st__caixa"><table class="gr-st__t">
        <thead><tr><th scope="col">Cliente</th><th scope="col">Decisão</th></tr></thead>
        <tbody>${s.clientes.map((c) => {
          const d = s.decisoes[c] || s.decisoes[Object.keys(s.decisoes).find((k) => k.toUpperCase() === c)];
          const x = d && ST_DEC[d.status];
          return `<tr><th scope="row">${C.chipCliente(c)}${d && d.em ? `<small>respondeu ${esc(C.fmtData(iso(d.em), true))}</small>` : ''}</th>
            <td>${x ? `<span class="chip chip--${x.tom}">${ic(x.ic)}${esc(x.r)}</span>` : `<span class="chip">${ic('schedule')}${esc(rot)}</span>`}</td></tr>`;
        }).join('')}</tbody>
      </table></div>` + nota;
  }

  /* ---- Fichas do cadastro (Condutor · Cavalo · Carreta · Proprietário) -----
     Em public/v2/fichas.js: os campos vão para a ficha pelo rótulo e os
     documentos pelo tipo; o que não se encaixa vira "Outras respostas". */
  const fichasReais = (campos, docs) => FC.fichas(campos, docs);

  function linhaDet(rot, val) {
    return val ? `<div class="ac-campo"><dt>${esc(rot)}</dt><dd>${val}</dd></div>` : '';
  }

  let aberto = null;

  async function detalhe(chave) {
    const s = (CARGA[F.escopo] || []).find((x) => x.chave === chave);
    if (!s) return;
    const t = R.temposPorEtapa(s);
    const restrito = (s.bruto.rdo || {}).restrito;
    const rdoTxt = restrito
      ? (['em_analise', 'aguardando_rdo'].includes(s.situacao) ? null : 'feito (resultado interno)')
      : (s.rdoEm ? C.fmtData(s.rdoEm, true) + ' · ' + (s.rdoAprovado ? 'aprovado' : 'reprovado') : null);
    const etapas = [
      { r: 'Enviada', q: C.fmtData(s.criadoEm, true) },
      { r: 'Assumida', q: s.assumidoEm ? C.fmtData(s.assumidoEm, true) + (s.responsavel ? ' · ' + s.responsavel : '') : null },
      { r: 'RDO', q: rdoTxt, erro: s.rdoAprovado === false },
      { r: 'Concluída', q: s.finalizadoEm ? C.fmtData(s.finalizadoEm, true) : (C.finalizada(s) ? 'sim' : null) },
    ];
    const pin = window.permissoes || {};
    const temPainel = (pin.paineis || []).includes(s.modulo);
    const el = C.modal({
      titulo: '#' + s.id + ' · ' + s.condutor,
      sub: esc(s.moduloRotulo) + (s.solicitante.email ? ' · enviada por ' + esc(s.solicitante.email) : ''),
      larga: true,
      corpo: `
        <div class="det-topo">${C.chipSituacao(s)}
          <span class="chips">${C.chipsCliente(s.clientes)}</span>
          <span class="chip chip--contorno">${esc(s.prioridade.rotulo)}</span></div>
        <div id="ac-fichas">${C.esqueleto(3)}</div>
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
        <div id="ac-det-real">${C.esqueleto(5)}</div>`,
      pe: `<button class="btn" data-fechar>Fechar</button>
           ${temPainel ? `<a class="btn btn--pri" href="/painel/geral?modulo=${encodeURIComponent(s.modulo)}">${ic('open_in_new')}Abrir em Solicitações</a>` : ''}`,
    });

    const alvo = el.querySelector('#ac-det-real');
    const alvoFichas = el.querySelector('#ac-fichas');
    let j;
    try {
      const r = await fetch('/api/modulos/' + encodeURIComponent(s.modulo) + '/solicitacoes/' + encodeURIComponent(s.id) + '/detalhe');
      j = await r.json();
      if (!j.ok) throw new Error(j.erro || 'Não foi possível carregar.');
    } catch (e) {
      if (alvo.isConnected) alvo.innerHTML = C.estado('erro', 'Não foi possível abrir o cadastro', e.message || 'Tente de novo.');
      if (alvoFichas && alvoFichas.isConnected) alvoFichas.innerHTML = '';
      return;
    }
    if (!alvo.isConnected) return;
    const r = j.solicitacao;
    const todos = j.documentos || [];
    const docs = todos.filter((d) => !ehRdo(d.tipo));
    const campos = camposDoDetalhe(r.detalhes);
    const fx = fichasReais(campos, docs);
    if (alvoFichas) alvoFichas.innerHTML = fx.html;
    const hist = (j.historico || []).length
      ? `<ul class="ac-hist">${j.historico.map((h) => `<li><b>${esc(h.usuario_nome)}</b>
          <span class="mudo">${h.papel === 'responsavel' ? 'Responsável' : 'Colaborador'} · entrou ${esc(C.fmtData(iso(h.entrou_em), true))}${h.saiu_em ? ' · saiu ' + esc(C.fmtData(iso(h.saiu_em), true)) : ''}</span></li>`).join('')}</ul>`
      : '<p class="mudo">Ninguém assumiu este cadastro ainda.</p>';

    alvo.innerHTML = [
      blocoRdo(r, todos),
      r.previsao ? `<p class="nota">Previsão interna: <b>${esc(r.previsao.texto)}</b>${r.previsao.externa ? ' + ' + esc(r.previsao.externa.texto) + ' de cliente externo' : ''}.</p>` : '',
      fx.outros.length ? `<h4 class="bloco-tit">${ic('description')}Outras respostas</h4><dl class="ac-campos">`
        + fx.outros.map((c) => linhaDet(c[0], esc(c[1]))).join('') + '</dl>' : '',
      campos.length ? '' : '<p class="mudo">Sem dados detalhados.</p>',
      j.temTestePratico && window.TestePratico
        ? `<h4 class="bloco-tit">${ic('fact_check')}Teste prático de direção</h4><div id="bloco-teste">${window.TestePratico.resumo(j.teste, r.id)}</div>`
        : '',
      `<h4 class="bloco-tit">${ic('folder')}Documentos (${docs.length})</h4>`,
      docs.length ? `<div class="ac-docs">${docs.map(docCard).join('')}</div>` : '<p class="mudo">Nenhum documento anexado.</p>',
      `<h4 class="bloco-tit">${ic('history')}Histórico do atendimento</h4>`,
      hist,
    ].join('');
    aberto = { solicitacao: r, modulo: s.modulo, teste: j.teste || null };
    alvo.addEventListener('click', (e) => {
      if (!e.target.closest('[data-abrir-teste]') || !aberto) return;
      window.TestePratico.abrir(aberto.modulo, aberto.solicitacao, {
        aoSalvar: (teste) => {
          aberto.teste = teste;
          const b = document.getElementById('bloco-teste');
          if (b) b.innerHTML = window.TestePratico.resumo(teste, aberto.solicitacao.id);
        },
      });
    });
  }

  /* ======================================================================== */
  /* Início                                                                    */
  /* ======================================================================== */
  function iniciar() {
    const raiz = document.getElementById('av-pagina');
    if (!raiz) return;
    const pode = escoposDoPapel();
    if (!pode.length) {
      raiz.innerHTML = C.estado('semacesso', 'Nada para acompanhar',
        'Seu perfil não envia formulário nem acompanha painel. Fale com o administrador se isso estiver errado.');
      return;
    }
    let pedida = new URLSearchParams(location.search).get('visao');
    if (!pedida) { try { pedida = localStorage.getItem('acomp-visao'); } catch (e) { /* */ } }
    F.escopo = pode.includes(pedida) ? pedida : pode[0];
    const dens = C.PREF.ler('densidade', null);
    if (dens) document.documentElement.dataset.densidade = dens;
    pagina(raiz, null, {});
  }
  if (window.permissoes) iniciar();
  else document.addEventListener('usuario-carregado', iniciar, { once: true });
})();
