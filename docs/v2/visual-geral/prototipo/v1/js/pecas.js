/* ============================================================================
   Peças do sistema de design que desenham DADO: KPI, minigráfico, barra
   segmentada, barra com meta, barras empilhadas e lista de barras.

   Tudo em CSS e SVG escrito à mão — nenhuma biblioteca de gráfico, nenhum CDN.
   Regras que valem para todas:
     - cor só com função, e nunca sozinha: sempre com rótulo, número ou ícone;
     - "sem dado" é "—", nunca zero;
     - todo gráfico tem alternativa em texto (aria-label ou a própria legenda).
   ========================================================================== */

(function () {
  const { esc, emTexto } = window.CVG;

  /* ---- KPI ---------------------------------------------------------------
     Um número herói, o rótulo, a variação contra o período anterior e um
     minigráfico. A cor do número só muda quando o número PEDE AÇÃO.          */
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
