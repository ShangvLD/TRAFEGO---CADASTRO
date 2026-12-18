/* ============================================================================
   SOLICITAÇÃO DE CADASTRO — a tela antes do formulário (18/12/2026).

   Junta as três entradas (Cadastro Terceiro, Agregado, Candidato) numa só:
     1. tipo de cadastro  — só os formulários que o menu da pessoa já traz
                            (o servidor decide; esta tela não tem regra própria);
     2. tipo de pesquisa  — só no Terceiro, que é o único formulário que tem
                            essa escolha hoje; a lista vem do servidor
                            (/api/config-formulario), a mesma do formulário;
     3. o que renovar     — só na Renovação.
   "Continuar" leva ao formulário de sempre (/cadastro/<módulo>), que recebe a
   escolha pela URL e abre já recortado. Cada formulário mantém sua checagem.
   ========================================================================== */
(function () {
  const C = window.CVG;
  const { $, $$, esc } = C;
  const ic = (n) => window.ic(n);
  // Ícones do servidor seguem o Material Symbols (o mesmo das outras telas).
  const ms = (n) => `<span class="material-symbols-rounded" aria-hidden="true">${esc(n || 'chevron_right')}</span>`;

  const raiz = () => document.getElementById('av-pagina');
  let FORMS = [];          // [{ slug, rotulo, curto, icone, descricao }]
  let TIPOS = [];          // tipos de pesquisa do Terceiro
  const qp = new URLSearchParams(location.search);
  const E = { slug: null, pesquisa: null, alvo: null };

  function desenhar() {
    const f = FORMS.find((x) => x.slug === E.slug);
    const temPesquisa = E.slug === 'terceiro' && TIPOS.length;
    const tipo = TIPOS.find((t) => t.id === E.pesquisa);
    const precisaAlvo = !!(tipo && tipo.renovacao);
    const pronto = !!f && (!temPesquisa || (tipo && (!precisaAlvo || E.alvo)));

    const cadastro = TIPOS.filter((t) => !t.renovacao);
    const renov = TIPOS.filter((t) => t.renovacao);
    const opc = (attr, id, icone, nome, resumo, sel, extra) => `<button type="button" class="sol-op${extra ? ' ' + extra : ''}"
        ${attr}="${esc(id)}" aria-pressed="${sel}">
        <span class="sol-op__ic">${ms(icone)}</span>
        <span class="sol-op__nome">${esc(nome)}</span>
        ${resumo ? `<span class="sol-op__resumo">${esc(resumo)}</span>` : ''}
      </button>`;

    let passo = 1;
    raiz().innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Solicitação de cadastro</h2>
          <p class="mudo">Escolha o tipo de cadastro${TIPOS.length ? ' e, no Terceiro, o que vai ser pesquisado' : ''}. O formulário vem em seguida, só com o que você escolheu.</p></div>
      </div></section>

      <section class="cartao">
        <div class="cartao__cab"><h3><span class="sol-passo">${passo++}</span>Tipo de cadastro</h3></div>
        ${FORMS.length ? `<div class="sol-opcoes">${FORMS.map((x) => opc('data-slug', x.slug, x.icone, x.curto, x.descricao, x.slug === E.slug)).join('')}</div>`
          : C.estado('semacesso', 'Nenhum formulário liberado', 'Seu perfil não envia cadastro. Fale com o administrador se isso estiver errado.')}
      </section>

      ${f && E.slug === 'terceiro' && TIPOS.length ? `
      <section class="cartao">
        <div class="cartao__cab"><h3><span class="sol-passo">${passo++}</span>Tipo de pesquisa</h3>
          <p>O formulário se ajusta: só aparecem os campos e os anexos daquilo que você escolher.</p></div>
        <div class="sol-opcoes">${cadastro.map((t) => opc('data-pesquisa', t.id, t.icone, t.rotulo, t.resumo, t.id === E.pesquisa)).join('')}
          ${renov.length ? '<span class="sol-ou">ou</span>' + renov.map((t) => opc('data-pesquisa', t.id, t.icone, t.rotulo, t.resumo, t.id === E.pesquisa, 'sol-op--renov')).join('') : ''}</div>
        ${tipo && tipo.ajuda ? `<p class="nota">${esc(tipo.ajuda)}</p>` : ''}
      </section>` : ''}

      ${f && E.slug !== 'terceiro' ? `
      <section class="cartao cartao--fino">
        <p class="mudo" style="margin:0">${ms('info')} O ${esc(f.rotulo)} não tem escolha de tipo de pesquisa: o formulário vem inteiro.</p>
      </section>` : ''}

      ${precisaAlvo ? `
      <section class="cartao">
        <div class="cartao__cab"><h3><span class="sol-passo">${passo++}</span>O que você deseja renovar?</h3></div>
        <div class="sol-opcoes">${((tipo && tipo.alvos) || ['motorista', 'veiculo', 'carreta']).map((id) => {
          const d = TIPOS.find((t) => t.id === id);
          return opc('data-alvo', id, d ? d.icone : 'chevron_right', d ? d.rotulo : id, '', id === E.alvo);
        }).join('')}</div>
      </section>` : ''}

      ${FORMS.length ? `
      <div class="form-pe sol-pe">
        <div class="form-pe__txt">${pronto
          ? `${ic('check_circle')}<span><b>${esc(f.curto)}</b>${tipo ? ' · ' + esc(tipo.rotulo) : ''}${precisaAlvo && E.alvo ? ' · ' + esc((TIPOS.find((t) => t.id === E.alvo) || {}).rotulo || E.alvo) : ''}</span>`
          : !f ? 'Escolha o tipo de cadastro.' : !tipo ? 'Escolha o tipo de pesquisa.' : 'Escolha o que deseja renovar.'}</div>
        <button class="btn btn--pri" id="sol-continuar" ${pronto ? '' : 'disabled'}>Continuar para o formulário</button>
      </div>` : ''}`;

    $$('[data-slug]').forEach((b) => b.addEventListener('click', () => {
      if (E.slug !== b.dataset.slug) { E.slug = b.dataset.slug; E.pesquisa = null; E.alvo = null; }
      desenhar(); focar('[data-slug="' + E.slug + '"]');
    }));
    $$('[data-pesquisa]').forEach((b) => b.addEventListener('click', () => {
      if (E.pesquisa !== b.dataset.pesquisa) { E.pesquisa = b.dataset.pesquisa; E.alvo = null; }
      desenhar(); focar('[data-pesquisa="' + E.pesquisa + '"]');
    }));
    $$('[data-alvo]').forEach((b) => b.addEventListener('click', () => {
      E.alvo = b.dataset.alvo; desenhar(); focar('[data-alvo="' + E.alvo + '"]');
    }));
    const bc = $('#sol-continuar');
    if (bc) bc.addEventListener('click', continuar);
  }

  function focar(sel) { const el = $(sel); if (el) el.focus(); }

  function continuar() {
    const f = FORMS.find((x) => x.slug === E.slug);
    if (!f) return;
    let url = f.href;
    if (E.slug === 'terceiro' && E.pesquisa) {
      const p = new URLSearchParams({ pesquisa: E.pesquisa });
      if (E.alvo) p.set('alvo', E.alvo);
      url += '?' + p.toString();
    }
    window.location.href = url;
  }

  async function iniciar(ev) {
    const menu = (ev && ev.detail && ev.detail.menu) || [];
    const itens = menu.filter((i) => i && /^\/cadastro\/[a-z0-9_-]+$/i.test(i.href || ''));
    raiz().innerHTML = `<section class="cartao">${C.esqueleto(4)}</section>`;
    // Descrição e nome curto de cada módulo: a mesma rota que os painéis usam.
    FORMS = await Promise.all(itens.map(async (i) => {
      const slug = i.href.split('/').pop();
      let m = null;
      try { const r = await fetch('/api/modulos/' + encodeURIComponent(slug)); const j = await r.json(); if (j.ok) m = j.modulo; } catch (e) { /* */ }
      return { slug, href: i.href, rotulo: (m && m.rotulo) || i.rotulo, curto: (m && m.rotuloCurto) || i.rotulo,
        icone: (m && m.icone) || i.icone, descricao: m && m.descricao };
    }));
    if (FORMS.some((x) => x.slug === 'terceiro')) {
      try {
        const r = await fetch('/api/config-formulario?tipoPesquisa=completo');
        const j = await r.json();
        TIPOS = (j && j.tiposDePesquisa) || [];
      } catch (e) { TIPOS = []; }
    }
    const pedido = qp.get('tipo');
    E.slug = FORMS.some((x) => x.slug === pedido) ? pedido : (FORMS.length === 1 ? FORMS[0].slug : null);
    desenhar();
  }

  // O aviso do app.js pode ter passado antes deste script rodar: aí busca o
  // menu de novo, na mesma rota.
  if (window.permissoes) fetch('/api/eu').then((r) => r.json()).then((d) => iniciar({ detail: d })).catch(() => iniciar(null));
  else document.addEventListener('usuario-carregado', iniciar, { once: true });
})();
