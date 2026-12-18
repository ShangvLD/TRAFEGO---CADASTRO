/* ============================================================================
   Base do visual V2 no sistema real — GERADO por scratchpad/portar_v2.py.
   Trechos COPIADOS do protótipo aprovado (nucleo.js: regras puras e peças de
   tela; pecas.js: KPI, minigráfico, barras). O que muda é só a origem dos
   dados (window.DADOS é montado pela página a partir da API) e o lugar onde
   modal/gaveta/toast são postos (o contêiner #av-camadas, que é .av).
   ========================================================================== */
(function () {
  const D = window.DADOS = window.DADOS || { HOJE: new Date(), SITUACOES: {} };
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (t) => String(t == null ? '' : t)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PREF = {
    ler(k, p) { try { const v = localStorage.getItem('cvg.' + k); return v == null ? p : JSON.parse(v); } catch (e) { return p; } },
    gravar(k, v) { try { localStorage.setItem('cvg.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const ic = (n, c) => window.ic(n, c);
  function camadas() {
    let c = document.getElementById('av-camadas');
    if (!c) { c = document.createElement('div'); c.id = 'av-camadas'; c.className = 'av'; document.body.appendChild(c); }
    return c;
  }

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
  window.REGRAS = REGRAS;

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
    camadas().appendChild(t);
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
    camadas().append(fundo, el);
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

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.info');
    if (!b) return;
    e.stopPropagation();
    $$('.info-balao').forEach((x) => x.remove());
    const bal = document.createElement('div');
    bal.className = 'info-balao';
    bal.setAttribute('role', 'status');
    bal.textContent = b.dataset.info;
    camadas().appendChild(bal);
    const r = b.getBoundingClientRect();
    bal.style.top = (r.bottom + window.scrollY + 6) + 'px';
    bal.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.innerWidth - bal.offsetWidth - 12)) + 'px';
    const fora = () => { bal.remove(); document.removeEventListener('click', fora); };
    setTimeout(() => document.addEventListener('click', fora), 0);
  });

  window.CVG = {
    $, $$, esc, PREF, D, REGRAS, camadas,
    fmtData, diaIso, iniciais, abertaHa, atrasada, finalizada, sitDe,
    chip, chipSituacao, chipCliente, chipsCliente, corCliente,
    estado, esqueleto, etq, info, toast, gaveta, modal, fecharCamada,
    emTexto: REGRAS.emTexto,
  };
})();

(function () {
  const { esc, emTexto } = window.CVG;
  const ic = (n, c) => window.ic(n, c);
  function kpi(o) {
    const v = o.variacao;
    // Em "esperando", subir é ruim; em "aprovação", subir é bom. Quem manda é
    // o campo "subirEhBom", não o sinal do número.
    const bom = v == null ? null : (o.subirEhBom === false ? v < 0 : v > 0);
    const varia = v == null ? ''
      : `<span class="kpi__var kpi__var--${bom ? 'ok' : 'err'}" title="contra o período anterior de mesmo tamanho">
           ${ic(v > 0 ? 'arrow_up' : v < 0 ? 'arrow_down' : 'swap_vert')}${Math.abs(v)}%</span>`;
    return `<div class="kpi ${o.tom ? 'kpi--' + o.tom : ''}" ${o.etiqueta ? '' : ''}>
      ${o.tom ? '<span class="kpi__marca"></span>' : ''}
      <div class="kpi__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}${o.etiqueta ? window.CVG.etq(o.etiqueta) : ''}</div>
      <div class="kpi__linha"><div class="kpi__val num">${o.valor == null ? '—' : esc(String(o.valor))}</div>${varia}</div>
      <div class="kpi__apoio">${o.apoio || ''}</div>
      ${o.serie ? minigrafico(o.serie, o.tom) : ''}
    </div>`;
  }

  /* ---- Minigráfico (sparkline) -------------------------------------------
     Uma polyline num viewBox de 100x28. Sem eixo e sem marca: é forma, não
     leitura precisa — o número exato está no KPI logo acima.                 */
  function minigrafico(serie, tom) {
    const v = serie.filter((n) => typeof n === 'number');
    if (v.length < 2) return '';
    const max = Math.max(...v), min = Math.min(...v);
    const amp = max - min || 1;
    const pts = v.map((n, i) => {
      const x = (i / (v.length - 1)) * 100;
      const y = 26 - ((n - min) / amp) * 24;
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    return `<svg class="mini mini--${tom || 'neu'}" viewBox="0 0 100 28" preserveAspectRatio="none"
      role="img" aria-label="Tendência do período: ${v.length} pontos, de ${min} a ${max}">
      <polyline points="${pts.join(' ')}"/>
      <circle cx="100" cy="${(26 - ((v[v.length - 1] - min) / amp) * 24).toFixed(1)}" r="2.2"/>
    </svg>`;
  }

  /* ---- Barra segmentada de situações -------------------------------------
     UM elemento proporcional no lugar de oito cartões. Cada fatia é um botão:
     clicar filtra, Shift/Ctrl soma. A legenda embaixo é a alternativa em
     texto — quem não enxerga a barra lê a contagem e o percentual.           */
  function barraSituacoes(faixas, conta, detalhe, total, ativas) {
    if (!total) return window.CVG.estado('vazio', 'Nenhuma solicitação no período', 'Escolha outro intervalo acima.');
    const pct = (n) => (n / total) * 100;
    const fatias = faixas.filter((f) => conta[f.id] > 0).map((f) => {
      const n = conta[f.id];
      const det = Object.entries(detalhe[f.id] || {})
        .map(([k, q]) => window.DADOS.SITUACOES[k].rotulo + ': ' + q).join(' · ');
      const on = ativas.includes(f.id);
      return `<button type="button" class="bs__fatia bs__fatia--${f.tom}" style="flex:${n}"
        data-faixa="${f.id}" aria-pressed="${on}" title="${esc(f.rotulo)} — ${n} (${pct(n).toFixed(0)}%)${det && det !== f.rotulo + ': ' + n ? '\n' + det : ''}">
        <span class="bs__n num">${pct(n) >= 4 ? n : ''}</span></button>`;
    }).join('');
    const legenda = faixas.filter((f) => conta[f.id] > 0).map((f) => {
      const n = conta[f.id];
      const on = ativas.includes(f.id);
      return `<button type="button" class="bs__leg" data-faixa="${f.id}" aria-pressed="${on}">
        <i class="bs__cor bs__cor--${f.tom}"></i>${esc(f.rotulo)}
        <b class="num">${n}</b><span class="num">${pct(n).toFixed(0)}%</span></button>`;
    }).join('');
    return `<div class="bs">
      <div class="bs__barra" role="img" aria-label="Situações: ${faixas.filter((f) => conta[f.id] > 0)
        .map((f) => f.rotulo + ' ' + conta[f.id]).join(', ')}. Total ${total}.">${fatias}</div>
      <div class="bs__legenda">${legenda}</div>
    </div>`;
  }

  /* ---- Barra de tempo com META -------------------------------------------
     A marca da meta é uma linha vertical sobre o trilho. A barra muda de cor
     ao ultrapassar — e o rótulo diz "acima da meta", porque a cor não basta. */
  function barraMeta(o) {
    const max = Math.max(o.valor || 0, o.meta || 0, o.max || 0) * 1.12 || 1;
    if (o.valor == null) {
      return `<div class="bm"><div class="bm__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}</div>
        <div class="bm__trilho"></div><div class="bm__val">—<small>sem dado no período</small></div></div>`;
    }
    const estourou = o.meta != null && o.valor > o.meta;
    return `<div class="bm ${estourou ? 'bm--fora' : ''}">
      <div class="bm__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}</div>
      <div class="bm__trilho">
        <div class="bm__barra" style="width:${Math.min(100, (o.valor / max) * 100).toFixed(1)}%"></div>
        ${o.meta != null ? `<span class="bm__meta" style="left:${Math.min(100, (o.meta / max) * 100).toFixed(1)}%"
          title="Meta da previsão interna: ${emTexto(o.meta)}"></span>` : ''}
        ${o.p90 != null ? `<span class="bm__p90" style="left:${Math.min(100, (o.p90 / max) * 100).toFixed(1)}%"
          title="P90: ${emTexto(o.p90)} — 9 em cada 10 ficaram abaixo disso"></span>` : ''}
      </div>
      <div class="bm__val"><b class="num">${emTexto(o.valor)}</b>
        <small>${o.meta == null ? (o.apoio || '') : estourou
          ? 'acima da meta de ' + emTexto(o.meta)
          : 'dentro da meta de ' + emTexto(o.meta)}</small></div>
    </div>`;
  }

  /* ---- Barras empilhadas (distribuição) ---------------------------------- */
  function empilhada(segmentos, total, rotulo) {
    if (!total) return '<p class="mudo">Sem dado no período.</p>';
    return `<div class="emp" role="img" aria-label="${esc(rotulo || '')}: ${segmentos
      .map((s) => s.rotulo + ' ' + s.n).join(', ')}">
      ${segmentos.filter((s) => s.n > 0).map((s) => `<span class="emp__s emp__s--${s.tom}" style="flex:${s.n}"
        title="${esc(s.rotulo)}: ${s.n} (${((s.n / total) * 100).toFixed(0)}%)">${(s.n / total) > 0.1 ? s.n : ''}</span>`).join('')}
    </div>`;
  }

  /* ---- Lista de barras (ranking) ----------------------------------------- */
  function listaBarras(itens, opts) {
    const o = opts || {};
    if (!itens.length) return '<p class="mudo">Sem dado no período.</p>';
    const max = Math.max(...itens.map((i) => i.total || i.valor || 0)) || 1;
    return `<ul class="lb">${itens.map((i) => {
      const segs = i.segmentos
        ? i.segmentos.filter((s) => s.n > 0).map((s) => `<span class="lb__s lb__s--${s.tom}" style="flex:${s.n}"
            title="${esc(s.rotulo)}: ${s.n}"></span>`).join('')
        : `<span class="lb__s lb__s--andamento" style="flex:1"></span>`;
      const larg = ((i.total || i.valor) / max) * 100;
      return `<li class="lb__i">
        <span class="lb__nome">${i.html || esc(i.nome)}</span>
        <span class="lb__barra"><span class="lb__fill" style="width:${larg.toFixed(1)}%">${segs}</span></span>
        <span class="lb__v num">${esc(String(i.rotuloValor != null ? i.rotuloValor : i.total || i.valor))}</span>
        ${o.apoio ? `<span class="lb__ap">${esc(i.apoio || '')}</span>` : ''}
      </li>`;
    }).join('')}</ul>`;
  }

  /* ---- Barra de idade de uma linha (mais antigas paradas) ---------------- */
  function barraIdade(min, meta) {
    const prop = Math.min(1, min / Math.max(meta * 2, 1));
    const tom = min > meta * 2 ? 'err' : min > meta ? 'warn' : 'ok';
    return `<span class="bi bi--${tom}" title="${emTexto(min)} aberta, previsão de ${emTexto(meta)}">
      <span class="bi__f" style="width:${(prop * 100).toFixed(0)}%"></span></span>`;
  }


  window.PECAS = { kpi, minigrafico, barraSituacoes, barraMeta, empilhada, listaBarras, barraIdade };
})();
