/* ============================================================================
   Progresso do formulário (protótipo 5.1 / 5.4), nas telas reais.

   Só LÊ a tela: conta os campos obrigatórios VISÍVEIS (os que o tipo de
   pesquisa escondeu não entram) e quantos já têm valor sem erro. Não valida,
   não bloqueia e não envia nada — quem decide continua sendo a validação do
   próprio formulário (public/js/validacao.js), igual ao servidor.
   ========================================================================== */
(function () {
  const form = document.querySelector('#painel-form form');
  const acoes = form && form.querySelector('.form-acoes');
  if (!form || !acoes) return;

  const prog = document.createElement('div');
  prog.className = 'form-prog';
  prog.setAttribute('aria-live', 'polite');
  const aviso = acoes.querySelector('.aviso-erros');
  if (aviso) aviso.after(prog); else acoes.prepend(prog);

  // Visível = nenhum ancestral escondido (atributo hidden ou display:none).
  // Não depende de layout, então vale igual em qualquer navegador.
  function visivel(el) {
    for (let n = el; n && n !== form; n = n.parentElement) {
      if (n.hidden || getComputedStyle(n).display === 'none') return false;
    }
    return true;
  }

  function preenchido(campo) {
    const radios = campo.querySelectorAll('input[type=radio], input[type=checkbox]');
    if (radios.length) return [...radios].some((r) => r.checked);
    const c = campo.querySelector('input, select, textarea');
    return !!(c && String(c.value || '').trim());
  }

  function contar() {
    secoes();
    const ob = [...form.querySelectorAll('.campo')].filter((c) => c.querySelector('.obrigatorio') && visivel(c));
    const ok = ob.filter((c) => preenchido(c) && !c.classList.contains('com-erro')).length;
    const falta = ob.length - ok;
    if (!ob.length) { if (!prog.hidden) prog.hidden = true; return; }
    if (prog.hidden) prog.hidden = false;
    if (prog.classList.contains('form-prog--ok') !== !falta) prog.classList.toggle('form-prog--ok', !falta);
    // Só reescreve quando muda: o observador abaixo vê a própria barra.
    const html = `<span><b>${ok}</b> de <b>${ob.length}</b> campos obrigatórios</span>
      <span class="form-prog__tr" aria-hidden="true"><span class="form-prog__f" style="width:${(ok / ob.length * 100).toFixed(0)}%"></span></span>
      ${falta ? '' : '<span>Tudo preenchido. Confira antes de enviar.</span>'}`;
    if (prog.dataset.html !== html) { prog.dataset.html = html; prog.innerHTML = html; }
  }

  /* ---- Navegação por seções (protótipo 5.1) -----------------------------
     Lê as seções que o formulário já desenhou; não cria campo nem muda ordem.
     Cada seção ganha o contador "obrigatórios feitos/total". */
  const nav = document.createElement('nav');
  nav.className = 'form-nav';
  nav.setAttribute('aria-label', 'Seções do formulário');
  form.prepend(nav);
  form.classList.add('com-nav');

  function tituloDe(sec) {
    const t = sec.querySelector('.form-secao__titulo');
    if (!t) return '';
    const c = t.cloneNode(true);
    c.querySelectorAll('.material-symbols-rounded, .form-secao__p').forEach((x) => x.remove());
    return c.textContent.trim();
  }

  function secoes() {
    const lista = [...form.querySelectorAll('.form-secao')].filter((s) => visivel(s) && tituloDe(s));
    const itens = lista.map((s, i) => {
      if (!s.id) s.id = 'sec-auto-' + i;
      const ob = [...s.querySelectorAll('.campo')].filter((c) => c.querySelector('.obrigatorio') && visivel(c));
      const ok = ob.filter((c) => preenchido(c) && !c.classList.contains('com-erro')).length;
      // Contador na própria seção.
      const tit = s.querySelector('.form-secao__titulo');
      let p = tit.querySelector('.form-secao__p');
      if (ob.length) {
        if (!p) { p = document.createElement('span'); p.className = 'form-secao__p'; tit.appendChild(p); }
        const txt = ok + '/' + ob.length;
        if (p.textContent !== txt) p.textContent = txt;
        if (p.classList.contains('is-ok') !== (ok === ob.length)) p.classList.toggle('is-ok', ok === ob.length);
      } else if (p) p.remove();
      const completa = ob.length && ok === ob.length;
      return `<li><a href="#${s.id}" class="${completa ? 'is-ok' : ''}">
        <span class="form-nav__n">${completa ? '<span class="material-symbols-rounded">check</span>' : i + 1}</span>
        <span>${tituloDe(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))}<small>${ob.length ? ok + '/' + ob.length + ' obrigatórios' : 'sem obrigatórios'}</small></span></a></li>`;
    });
    const html = itens.length > 1 ? '<ol>' + itens.join('') + '</ol>' : '';
    if (nav.dataset.html !== html) { nav.dataset.html = html; nav.innerHTML = html; }
    const esconder = !html || form.style.display === 'none';
    if (nav.hidden !== esconder) nav.hidden = esconder;
  }
  nav.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const alvo = document.getElementById(a.getAttribute('href').slice(1));
    if (alvo) { alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); const c = alvo.querySelector('input, select, textarea'); if (c) c.focus({ preventScroll: true }); }
  });

  let t;
  const agendar = () => { clearTimeout(t); t = setTimeout(contar, 60); };
  form.addEventListener('input', agendar);
  form.addEventListener('change', agendar);
  form.addEventListener('reset', agendar);
  document.addEventListener('click', agendar);   // tipo de pesquisa muda os campos
  new MutationObserver((ms) => { if (ms.some((m) => !prog.contains(m.target) && m.target !== prog && !nav.contains(m.target) && m.target !== nav && !(m.target.classList && m.target.classList.contains('form-secao__p')) && !(m.target.parentElement && m.target.parentElement.classList && m.target.parentElement.classList.contains('form-secao__p')))) agendar(); }).observe(form, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  agendar();
})();
