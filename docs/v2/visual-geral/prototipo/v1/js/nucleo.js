/* ============================================================================
   Núcleo do protótipo: regras puras, casca, roteador e componentes.

   As REGRAS PURAS ficam em window.REGRAS, isoladas de propósito: são elas que
   a implementação vai mover para um arquivo próprio com testes em node:test
   (agrupar situações, tempos por etapa, mediana, P90, faixas). Elas não tocam
   em DOM e não conhecem o protótipo.
   ========================================================================== */

(function () {
  const D = window.DADOS;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

  const esc = (t) => String(t == null ? '' : t)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PREF = {
    ler(k, p) { try { const v = localStorage.getItem('cvg.' + k); return v == null ? p : JSON.parse(v); } catch (e) { return p; } },
    gravar(k, v) { try { localStorage.setItem('cvg.' + k, JSON.stringify(v)); } catch (e) {} },
  };

  /* ======================================================================== */
  /* REGRAS PURAS — sem DOM, sem protótipo                                    */
  /* ======================================================================== */
  const REGRAS = {};

  /** Minutos entre dois carimbos ISO. null se faltar um deles. */
  REGRAS.minutosEntre = function (de, ate) {
    if (!de || !ate) return null;
    return Math.max(0, Math.round((new Date(ate) - new Date(de)) / 60000));
  };

  /** "1 h 20 min", "50 min", "2 d 3 h" — a unidade sempre escrita. */
  REGRAS.emTexto = function (min) {
    if (min == null) return '—';
    const m = Math.max(0, Math.round(min));
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    const d = Math.floor(h / 24);
    return d + ' d' + (h % 24 ? ' ' + (h % 24) + ' h' : '');
  };

  /**
   * Os tempos de UMA solicitação, por etapa. Tudo em minutos CORRIDOS: o
   * sistema não tem calendário de expediente, então 4 h podem ser 4 h de
   * madrugada. Etapa sem os dois carimbos devolve null — nunca zero.
   */
  REGRAS.temposPorEtapa = function (s) {
    const m = REGRAS.minutosEntre;
    return {
      esperaAssumir: m(s.criadoEm, s.assumidoEm),
      rdo: m(s.assumidoEm, s.rdoEm),
      gerenciadoras: m(s.rdoEm, s.finalizadoEm),
      total: m(s.criadoEm, s.finalizadoEm),
    };
  };

  /** Mediana. Lista vazia -> null (e não zero). */
  REGRAS.mediana = function (v) {
    const x = v.filter((n) => typeof n === 'number' && isFinite(n)).sort((a, b) => a - b);
    if (!x.length) return null;
    const i = Math.floor(x.length / 2);
    return x.length % 2 ? x[i] : Math.round((x[i - 1] + x[i]) / 2);
  };

  /** Percentil por interpolação linear. p entre 0 e 1. */
  REGRAS.percentil = function (v, p) {
    const x = v.filter((n) => typeof n === 'number' && isFinite(n)).sort((a, b) => a - b);
    if (!x.length) return null;
    const pos = (x.length - 1) * p;
    const b = Math.floor(pos);
    const resto = pos - b;
    return Math.round(x[b] + (x[Math.min(b + 1, x.length - 1)] - x[b]) * resto);
  };
  REGRAS.media = function (v) {
    const x = v.filter((n) => typeof n === 'number' && isFinite(n));
    return x.length ? Math.round(x.reduce((a, b) => a + b, 0) / x.length) : null;
  };

  /**
   * Agrupa as nove situações nas sete faixas da barra.
   * GARANTIA: a soma das faixas é sempre igual ao total da lista — toda
   * situação pertence a exatamente uma faixa. É isso que o teste do "os totais
   * fecham" verifica.
   */
  REGRAS.agruparSituacoes = function (lista, faixas) {
    const mapa = {};
    faixas.forEach((f) => f.situacoes.forEach((s) => { mapa[s] = f.id; }));
    const conta = {};
    const detalhe = {};
    faixas.forEach((f) => { conta[f.id] = 0; detalhe[f.id] = {}; });
    let soltas = 0;
    lista.forEach((s) => {
      const id = mapa[s.situacao];
      if (!id) { soltas++; return; }
      conta[id]++;
      detalhe[id][s.situacao] = (detalhe[id][s.situacao] || 0) + 1;
    });
    return { conta, detalhe, soltas, total: lista.length };
  };

  /** Faixas de duração: até 1 h, 1–4 h, 4–24 h, mais de 24 h. */
  REGRAS.FAIXAS_TEMPO = [
    { id: 'h1', rotulo: 'até 1 h', ate: 60 },
    { id: 'h4', rotulo: '1 a 4 h', ate: 240 },
    { id: 'h24', rotulo: '4 a 24 h', ate: 1440 },
    { id: 'mais', rotulo: 'mais de 24 h', ate: Infinity },
  ];
  REGRAS.distribuir = function (valores) {
    const r = {};
    REGRAS.FAIXAS_TEMPO.forEach((f) => { r[f.id] = 0; });
    valores.filter((n) => typeof n === 'number').forEach((n) => {
      const f = REGRAS.FAIXAS_TEMPO.find((x) => n <= x.ate);
      r[f.id]++;
    });
    return r;
  };

  /** Variação percentual contra o período anterior. Base zero -> null. */
  REGRAS.variacao = function (agora, antes) {
    if (antes == null || antes === 0 || agora == null) return null;
    return Math.round(((agora - antes) / antes) * 100);
  };

  /** Previsão interna (src/fluxo.js): 60 min + 10 por item adicional. */
  REGRAS.previsao = (placas) => 60 + 10 * (placas || 0);

  window.REGRAS = REGRAS;

  /* ======================================================================== */
  /* Derivados do protótipo                                                    */
  /* ======================================================================== */
  const agoraMs = () => D.HOJE.getTime();
  const sitDe = (s) => D.SITUACOES[s.situacao];
  const finalizada = (s) => sitDe(s).fim;

  /** Há quanto tempo está aberta (minutos). Finalizada -> null. */
  function abertaHa(s) {
    if (finalizada(s)) return null;
    return Math.round((agoraMs() - new Date(s.criadoEm).getTime()) / 60000);
  }
  /** Estourou a previsão interna? Só vale para quem ainda está aberta. */
  function atrasada(s) {
    const a = abertaHa(s);
    return a != null && a > s.previstoMin;
  }

  function fmtData(isoT, comHora) {
    if (!isoT) return '—';
    const d = new Date(isoT);
    const s = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return comHora ? s + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : s;
  }
  const diaIso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function iniciais(nome) {
    const p = String(nome).replace(/\(.*\)/, '').trim().split(/\s+/);
    return ((p[0] || '')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  /* ---- Cor por cliente: a MESMA tabela de public/js/app.js ---------------- */
  const CLIENTE_COR = {
    'MERCADO LIVRE': '#c98a00', SHOPEE: '#ee4d2d', AMAZON: '#146eb4',
    SAMSUNG: '#034ea2', KENVUE: '#c026d3', JOMED: '#005a9e',
  };
  const PALETA = ['#005a9e', '#c98a00', '#ee4d2d', '#7b2ff7', '#1f8a4c', '#0e7490', '#9d174d'];
  function corCliente(nome) {
    const k = String(nome || '').toUpperCase();
    if (CLIENTE_COR[k]) return CLIENTE_COR[k];
    let h = 0;
    for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    return PALETA[h % PALETA.length];
  }
  const chipCliente = (n) => `<span class="chip chip--cliente" style="--chip:${corCliente(n)}">${esc(n)}</span>`;
  const chipsCliente = (l) => (l || []).map(chipCliente).join('');

  /* ---- Peças ------------------------------------------------------------- */
  const chip = (tom, txt, icone) => `<span class="chip chip--${tom || 'neu'}">${icone ? ic(icone) : ''}${esc(txt)}</span>`;
  /** Chip de situação: cor + RÓTULO, sempre os dois. */
  function chipSituacao(s) {
    const x = sitDe(s);
    return `<span class="chip chip--sit chip--sit-${x.tom}" title="${esc(x.ajuda)}">${esc(x.rotulo)}</span>`;
  }
  function estado(tipo, titulo, txt, acao) {
    const icone = { vazio: 'inbox', erro: 'error', semacesso: 'block', filtro: 'filter_list' }[tipo] || 'info';
    return `<div class="estado estado--${tipo}" role="${tipo === 'erro' ? 'alert' : 'status'}">${ic(icone)}
      <h3>${esc(titulo)}</h3><p>${esc(txt)}</p>${acao || ''}</div>`;
  }
  const esqueleto = (n) => `<div class="esqueleto" role="status" aria-label="Carregando">${'<div></div>'.repeat(n || 6)}</div>`;

  /** Etiqueta numerada discreta, para você comentar pelo número. */
  const etq = (n) => `<span class="etq" title="Elemento ${n} — cite este número no retorno">[${n}]</span>`;

  /** (i) com a definição do indicador: de onde vem, o que entra, o que não entra. */
  function info(txt) {
    return `<button type="button" class="info" data-info="${esc(txt)}" aria-label="Como este número é calculado">${ic('info')}</button>`;
  }

  /* ---- Toast, gaveta, modal ---------------------------------------------- */
  function toast(msg, icone) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = ic(icone || 'check_circle') + esc(msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  let camada = null;
  function fecharCamada() {
    if (!camada) return;
    const { el, fundo, volta } = camada;
    el.remove(); fundo.remove(); camada = null;
    if (volta && volta.focus) volta.focus();
  }
  function prenderFoco(el, e) {
    const f = $$('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', el)
      .filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const pri = f[0], ult = f[f.length - 1];
    if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
  function abrirCamada(tipo, o) {
    fecharCamada();
    const fundo = document.createElement('div');
    fundo.className = 'fundo';
    fundo.addEventListener('click', fecharCamada);
    const el = document.createElement(tipo === 'gaveta' ? 'aside' : 'div');
    el.className = tipo + (o.larga ? ' ' + tipo + '--larga' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const idT = 'cam-' + Date.now();
    el.setAttribute('aria-labelledby', idT);
    const cab = `<div class="${tipo}__cab"><div><h2 id="${idT}">${esc(o.titulo)}</h2>${o.sub ? `<p>${o.sub}</p>` : ''}</div>
      <button class="btn btn--icone btn--fantasma" data-fechar aria-label="Fechar">${ic('close')}</button></div>`;
    el.innerHTML = cab + `<div class="${tipo}__corpo">${o.corpo}</div>` + (o.pe ? `<div class="${tipo}__pe">${o.pe}</div>` : '');
    document.body.append(fundo, el);
    camada = { el, fundo, volta: document.activeElement };
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fecharCamada(); }
      if (e.key === 'Tab') prenderFoco(el, e);
    });
    $$('[data-fechar]', el).forEach((b) => b.addEventListener('click', fecharCamada));
    if (o.aoAbrir) o.aoAbrir(el);
    const primeiro = $('input, select, textarea, button:not([data-fechar])', el) || $('button', el);
    if (primeiro) primeiro.focus();
    return el;
  }
  const gaveta = (o) => abrirCamada('gaveta', o);
  const modal = (o) => abrirCamada('modal', o);

  /* ======================================================================== */
  /* Registro das telas → menu                                                */
  /* ======================================================================== */
  const listaDe = (p, campo) => {
    const u = D.USUARIOS[p]; const v = u ? u[campo] : [];
    return v === '*' ? D.MODULOS.map((m) => m.slug) : (v || []);
  };
  const PERM = {
    painel: (p) => listaDe(p, 'paineis').length > 0,
    formulario: (p) => listaDe(p, 'formularios').length > 0,
    admin: (p) => !!(D.USUARIOS[p] && D.USUARIOS[p].admin),
    // Pesquisa motorista: só Administrador e Responsável (decisão de 18/12/2026).
    responsavelOuAdmin: (p) => !!(D.USUARIOS[p] && D.USUARIOS[p].admin) || /^responsavel(_|$)/.test(p),
    todos: () => true,
  };

  const REGISTRO = [
    { id: 'guia', grupo: 'Protótipo', rotulo: 'Guia de estilo', icone: 'label', pode: PERM.todos,
      titulo: 'Guia de estilo vivo', sub: 'Cada componente do sistema de design, em cada estado' },
    { id: 'antes', grupo: 'Protótipo', rotulo: 'Antes e depois', icone: 'compare', pode: PERM.todos,
      titulo: 'Antes e depois', sub: 'A tela de hoje, com dado fictício, ao lado da proposta' },
    { id: 'formulario', grupo: 'Solicitar', rotulo: 'Cadastro Terceiro', icone: 'local_shipping', pode: PERM.formulario,
      titulo: 'Cadastro Terceiro', sub: 'Amostra do sistema de design aplicada a um formulário' },
    { id: 'acompanhamento', grupo: 'Acompanhar', rotulo: 'Acompanhamento', icone: 'monitoring', pode: PERM.todos,
      titulo: 'Acompanhamento', sub: 'Minhas solicitações e Relatórios numa página só' },
    { id: 'pesquisa-motorista', grupo: 'Acompanhar', rotulo: 'Pesquisa motorista', icone: 'verified_user', pode: PERM.responsavelOuAdmin,
      titulo: 'Pesquisa motorista', sub: 'Validade da pesquisa de cada motorista na gerenciadora de risco' },
    { id: 'painel', grupo: 'Aprovar', rotulo: 'Painel Terceiro', icone: 'playlist_add_check', pode: PERM.painel,
      titulo: 'Painel Terceiro', sub: 'Amostra do sistema de design aplicada a um painel de análise' },
    { id: 'usuarios', grupo: 'Administração', rotulo: 'Usuários', icone: 'group', pode: PERM.admin,
      titulo: 'Usuários', sub: 'Amostra do sistema de design aplicada a uma tabela de administração' },
  ];

  const app = {
    papel: PREF.ler('papel', 'admin'),
    get usuario() { return D.USUARIOS[this.papel]; },
    rotaAtual: null,
  };
  const paginaInicial = () => 'acompanhamento';

  function desenharMenu(atual) {
    const itens = REGISTRO.filter((r) => r.pode(app.papel));
    const grupos = [];
    itens.forEach((r) => {
      let g = grupos.find((x) => x.nome === r.grupo);
      if (!g) grupos.push((g = { nome: r.grupo, itens: [] }));
      g.itens.push(r);
    });
    const recolhido = document.documentElement.dataset.menu === 'recolhido';
    $('#menu').innerHTML = `
      <nav class="menu__caixa" aria-label="Navegação principal">
        <div class="menu__marca"><span class="menu__logo" aria-hidden="true">J</span>
          <span class="menu__nome">Tráfego · Cadastro<small>Jomed</small></span></div>
        ${grupos.map((g) => `<div class="menu__grupo" role="group" aria-label="${esc(g.nome)}">
          <div class="menu__grupo-titulo">${esc(g.nome)}</div>
          ${g.itens.map((r) => `<a class="menu__item" href="#/${r.id}" ${r.id === atual ? 'aria-current="page"' : ''}
            title="${esc(r.rotulo)}">${ic(r.icone)}<span class="menu__rotulo">${esc(r.rotulo)}</span></a>`).join('')}
        </div>`).join('')}
        <div class="menu__pe">
          <div class="menu__conta"><span class="avatar">${esc(iniciais(app.usuario.nome))}</span>
            <span class="menu__rotulo menu__conta-txt"><b>${esc(app.usuario.nome)}</b><small>${esc(app.usuario.rotulo)}</small></span></div>
          <button class="menu__item menu__recolher" id="btn-recolher" aria-pressed="${recolhido}"
            title="${recolhido ? 'Expandir menu' : 'Recolher menu'}">${ic(recolhido ? 'chevron_right' : 'chevron_left')}
            <span class="menu__rotulo">${recolhido ? 'Expandir' : 'Recolher menu'}</span></button>
        </div>
      </nav>`;
    $('#btn-recolher').addEventListener('click', alternarMenu);
    $$('#menu .menu__item[href]').forEach((a) => a.addEventListener('click', () => {
      document.documentElement.dataset.menuMovel = 'fechado'; $('#menu-fundo').hidden = true;
    }));
  }
  function alternarMenu() {
    const r = document.documentElement;
    r.dataset.menu = r.dataset.menu === 'recolhido' ? 'expandido' : 'recolhido';
    PREF.gravar('menu', r.dataset.menu);
    desenharMenu(app.rotaAtual);
  }

  function desenharTopo(reg) {
    $('#topo').innerHTML = `
      <button class="btn btn--icone btn--fantasma topo__abrir-menu" id="btn-menu-movel" aria-label="Abrir menu">${ic('menu')}</button>
      <div class="topo__titulo"><h1>${esc(reg ? reg.titulo : 'Não encontrada')}</h1>${reg && reg.sub ? `<p>${esc(reg.sub)}</p>` : ''}</div>
      <div class="topo__acoes">
        <label class="papel"><span>Ver como</span>
          <select id="sel-papel" aria-label="Papel do protótipo">
            ${Object.entries(D.USUARIOS).map(([k, v]) => `<option value="${k}" ${k === app.papel ? 'selected' : ''}>${esc(v.rotulo)}</option>`).join('')}
          </select></label>
      </div>`;
    $('#sel-papel').addEventListener('change', (e) => {
      app.papel = e.target.value;
      PREF.gravar('papel', app.papel);
      const r2 = REGISTRO.find((r) => r.id === app.rotaAtual);
      if (!r2 || !r2.pode(app.papel)) location.hash = '#/' + paginaInicial();
      else rotear();
      toast('Vendo como ' + app.usuario.rotulo + ': o menu e o escopo mudam conforme a permissão', 'person');
    });
    $('#btn-menu-movel').addEventListener('click', () => {
      document.documentElement.dataset.menuMovel = 'aberto';
      $('#menu-fundo').hidden = false;
      const p = $('#menu .menu__item'); if (p) p.focus();
    });
  }

  function rotear() {
    const partes = (location.hash.replace(/^#\/?/, '') || paginaInicial()).split('/');
    const id = partes[0];
    const reg = REGISTRO.find((r) => r.id === id);
    app.rotaAtual = id;
    fecharCamada();
    desenharMenu(id);
    desenharTopo(reg);
    document.documentElement.dataset.menuMovel = 'fechado';
    $('#menu-fundo').hidden = true;
    const el = $('#conteudo');
    el.innerHTML = '';
    if (!reg) {
      el.innerHTML = estado('erro', 'Página não encontrada', 'O endereço não corresponde a nenhuma tela deste protótipo.',
        `<a class="btn btn--pri" href="#/${paginaInicial()}">Ir para o início</a>`);
      return;
    }
    if (!reg.pode(app.papel)) {
      el.innerHTML = estado('semacesso', 'Sem acesso para ' + app.usuario.rotulo,
        'Esta tela não aparece no menu deste papel. No sistema real o servidor responde 403.',
        `<a class="btn btn--pri" href="#/${paginaInicial()}">Ir para o início</a>`);
      return;
    }
    document.title = reg.titulo + ' · Cadastro (protótipo visual)';
    const pg = window.PAGINAS[id];
    if (pg) pg(el, partes.slice(1), app);
    else el.innerHTML = estado('vazio', 'Em construção', '');
    el.focus({ preventScroll: true });
  }

  /* ---- Faixa de largura, como a PaginaV2 do dashboard -------------------- */
  function medirFaixa() {
    const el = $('.conteudo');
    if (!el) return;
    const w = el.clientWidth;
    el.dataset.faixa = w <= 600 ? '1' : w <= 860 ? '2' : w <= 1150 ? '3' : w <= 1400 ? '4' : '5';
  }

  /* ---- (i) dos indicadores, em um popover só ----------------------------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.info');
    if (!b) return;
    e.stopPropagation();
    $$('.info-balao').forEach((x) => x.remove());
    const bal = document.createElement('div');
    bal.className = 'info-balao';
    bal.setAttribute('role', 'status');
    bal.textContent = b.dataset.info;
    document.body.appendChild(bal);
    const r = b.getBoundingClientRect();
    bal.style.top = (r.bottom + window.scrollY + 6) + 'px';
    bal.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.innerWidth - bal.offsetWidth - 12)) + 'px';
    const fora = () => { bal.remove(); document.removeEventListener('click', fora); };
    setTimeout(() => document.addEventListener('click', fora), 0);
  });

  window.PAGINAS = window.PAGINAS || {};

  document.addEventListener('DOMContentLoaded', () => {
    const r = document.documentElement;
    r.dataset.menu = PREF.ler('menu', 'expandido');
    r.dataset.densidade = PREF.ler('densidade', 'confortavel');
    $('#menu-fundo').addEventListener('click', () => {
      r.dataset.menuMovel = 'fechado'; $('#menu-fundo').hidden = true;
    });
    window.addEventListener('hashchange', rotear);
    window.addEventListener('resize', medirFaixa);
    rotear();
    medirFaixa();
    if (window.ResizeObserver) new ResizeObserver(medirFaixa).observe($('.conteudo'));
  });

  window.CVG = {
    $, $$, esc, PREF, D, REGRAS, app, REGISTRO, rotear, medirFaixa,
    fmtData, diaIso, iniciais, abertaHa, atrasada, finalizada, sitDe,
    chip, chipSituacao, chipCliente, chipsCliente, corCliente,
    estado, esqueleto, etq, info, toast, gaveta, modal, fecharCamada,
    emTexto: REGRAS.emTexto,
  };
})();
