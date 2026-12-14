/* ============================================================================
   Amostra 1: um FORMULÁRIO no sistema de design (Cadastro Terceiro).

   O que muda em relação ao de hoje, e por quê:
     [5.1] seções com progresso: formulário longo sem noção de fim cansa
     [5.2] validação ao SAIR do campo, com mensagem que ensina a corrigir
     [5.3] upload com arrastar, estado e lista do que foi anexado
     [5.4] barra de envio fixa no rodapé: hoje o botão rola para fora da tela
     [5.5] resumo de conferência antes de mandar
     [5.6] confirmação com o número da solicitação e os próximos passos

   Nenhum campo do formulário original sai — TAG e pessoa física/jurídica
   estão aqui. Nada é enviado: o protótipo não fala com servidor nenhum.
   ========================================================================== */

(function () {
  const C = window.CVG;
  const D = window.DADOS;
  const { $, $$, esc } = C;

  let valores = {};
  let erros = {};
  let enviado = false;

  const chaveDe = (sec, campo) => sec + '|' + campo;

  /* ---- Validação: as mesmas regras do src/validacao.js ------------------- */
  function validar(c, v) {
    const t = String(v == null ? '' : v).trim();
    if (c.obrig && !t) return 'Preencha este campo. Ele é obrigatório para o cadastro seguir.';
    if (!t) return null;
    if (c.tipo === 'cpf') {
      const d = t.replace(/\D/g, '');
      if (d.length !== 11 && d.length !== 14) return 'CPF tem 11 dígitos e CNPJ tem 14. Você digitou ' + d.length + '.';
    }
    if (c.tipo === 'placa') {
      if (!/^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/i.test(t.replace(/\s/g, ''))) {
        return 'Placa no padrão ABC1D23 (Mercosul) ou ABC1234. Confira as letras e os números.';
      }
    }
    if (c.tipo === 'tel' && t.replace(/\D/g, '').length < 10) {
      return 'Telefone com DDD: 10 ou 11 dígitos.';
    }
    return null;
  }

  function mascarar(c, v) {
    if (c.tipo === 'cpf') {
      const d = v.replace(/\D/g, '').slice(0, 14);
      if (d.length <= 11) return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
      return d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
    }
    if (c.tipo === 'placa') return v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
    return v;
  }

  /* ---- Progresso: obrigatórios preenchidos / obrigatórios da seção ------- */
  function progresso(sec) {
    const ob = sec.campos.filter((c) => c.obrig);
    const ok = ob.filter((c) => {
      const v = valores[chaveDe(sec.titulo, c.rot)];
      return v != null && String(v).trim() !== '' && !validar(c, v);
    });
    return { ok: ok.length, total: ob.length };
  }

  function pagina(el) {
    desenhar(el);
  }

  function desenhar(el) {
    if (enviado) return confirmacao(el);
    const prog = D.FORMULARIO.map(progresso);
    const feitos = prog.reduce((a, p) => a + p.ok, 0);
    const totais = prog.reduce((a, p) => a + p.total, 0);

    el.innerHTML = `
      <section class="pcab">
        <div class="pcab__linha">
          <div class="pcab__tit"><h2>Cadastro Terceiro ${C.etq('5.1')}</h2>
            <p class="mudo">Preencha as cinco seções. Nada é enviado neste protótipo.</p></div>
          <div class="form-prog">
            <span class="form-prog__t num">${feitos} de ${totais} campos obrigatórios</span>
            <span class="form-prog__tr"><span class="form-prog__f" style="width:${totais ? (feitos / totais) * 100 : 0}%"></span></span>
          </div>
        </div>
      </section>

      <div class="form-corpo">
        <nav class="form-nav" aria-label="Seções do formulário">
          <ol>${D.FORMULARIO.map((s, i) => {
            const p = prog[i];
            const completa = p.total && p.ok === p.total;
            return `<li><a href="#sec-${i}" class="${completa ? 'is-ok' : ''}">
              <span class="form-nav__n">${completa ? ic('check') : i + 1}</span>
              <span>${esc(s.titulo)}<small>${p.ok}/${p.total} obrigatórios</small></span></a></li>`;
          }).join('')}</ol>
        </nav>

        <form class="form-campos" id="form" novalidate>
          ${D.FORMULARIO.map((s, i) => secao(s, i)).join('')}
          <p class="nota">${ic('info')} Os campos do formulário original continuam todos aqui, inclusive
            <b>TAG de pedágio</b> e <b>pessoa física ou jurídica</b>. Nenhum foi removido.</p>
        </form>
      </div>

      <div class="form-pe" ${C.etq('5.4') ? '' : ''}>
        <div class="form-pe__txt">${totais - feitos > 0
          ? `<b class="num">${totais - feitos}</b> campo(s) obrigatório(s) ainda em branco`
          : `${ic('check_circle')} Tudo preenchido. Confira antes de enviar.`}</div>
        <button class="btn" type="button" id="btn-rascunho">${ic('save')}Salvar rascunho</button>
        <button class="btn btn--pri" type="button" id="btn-conferir" ${totais - feitos > 0 ? 'disabled' : ''}>
          ${ic('send')}Conferir e enviar</button>
      </div>`;
    ligar(el);
  }

  function secao(s, i) {
    const p = progresso(s);
    return `<fieldset class="form-sec" id="sec-${i}">
      <legend><span class="form-sec__ic">${ic(s.icone)}</span>${esc(s.titulo)}
        <span class="form-sec__p ${p.ok === p.total ? 'is-ok' : ''}">${p.ok}/${p.total}</span></legend>
      <div class="form-grade">${s.campos.map((c) => campo(s.titulo, c)).join('')}</div>
    </fieldset>`;
  }

  function campo(sec, c) {
    const k = chaveDe(sec, c.rot);
    const v = valores[k] == null ? '' : valores[k];
    const err = erros[k];
    const id = 'c-' + k.replace(/\W+/g, '-');
    const ajuda = c.ajuda ? `<small id="${id}-a">${esc(c.ajuda)}</small>` : '';
    const erro = err ? `<small class="campo__erro" id="${id}-e" role="alert">${ic('error')}${esc(err)}</small>` : '';
    const descr = [c.ajuda ? id + '-a' : '', err ? id + '-e' : ''].filter(Boolean).join(' ');
    const comum = `id="${id}" data-k="${esc(k)}" data-sec="${esc(sec)}" data-rot="${esc(c.rot)}"
      ${descr ? `aria-describedby="${descr}"` : ''} ${err ? 'aria-invalid="true"' : ''}`;

    let controle;
    if (c.tipo === 'select') {
      controle = `<select ${comum}><option value="">Escolha…</option>
        ${c.ops.map((o) => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else if (c.tipo === 'radio') {
      controle = `<div class="radios">${c.ops.map((o, j) => `<label class="radio">
        <input type="radio" name="${id}" value="${esc(o)}" ${v === o ? 'checked' : ''} ${j === 0 ? comum : `data-k="${esc(k)}"`}>
        <span>${esc(o)}</span></label>`).join('')}</div>`;
    } else if (c.tipo === 'chips') {
      const sel = Array.isArray(v) ? v : [];
      controle = `<div class="atalhos" ${comum.replace('id=', 'data-grupo id=')}>${c.ops.map((o) => `<button type="button"
        class="chipf" data-chip="${esc(k)}" data-v="${esc(o)}" aria-pressed="${sel.includes(o)}">${esc(o)}</button>`).join('')}</div>`;
    } else if (c.tipo === 'arquivo') {
      const arq = valores[k];
      controle = arq
        ? `<div class="arq arq--ok"><span class="arq__ic">${ic('description')}</span>
            <span class="arq__txt"><b>${esc(arq)}</b><small>exemplo · 248 KB · enviado</small></span>
            <button type="button" class="btn btn--icone btn--fantasma" data-tirar-arq="${esc(k)}" aria-label="Remover ${esc(arq)}">${ic('delete')}</button></div>`
        : `<button type="button" class="arq arq--vazio" data-arq="${esc(k)}" ${comum}>
            <span class="arq__ic">${ic('upload')}</span>
            <span class="arq__txt"><b>Arraste o arquivo aqui</b><small>ou clique para escolher · PDF, JPG ou PNG</small></span></button>`;
    } else {
      const tipo = c.tipo === 'data' ? 'date' : c.tipo === 'tel' ? 'tel' : 'text';
      controle = `<input type="${tipo}" value="${esc(v)}" ${comum}
        ${c.tipo === 'placa' ? 'placeholder="ABC1D23" class="placa"' : ''}
        ${c.tipo === 'cpf' ? 'placeholder="000.000.000-00" inputmode="numeric"' : ''}>`;
    }

    return `<div class="campo ${err ? 'campo--erro' : ''} ${c.tipo === 'chips' || c.tipo === 'arquivo' ? 'campo--largo' : ''}">
      <label for="${id}">${esc(c.rot)}${c.obrig ? '<b class="campo__ob" title="obrigatório">*</b>' : '<span class="campo__op">opcional</span>'}</label>
      ${controle}${erro || ajuda}
    </div>`;
  }

  function ligar(el) {
    const re = () => desenhar(el);

    // Validação ao SAIR do campo (blur), não a cada tecla: corrigir alguém no
    // meio da digitação é ruído, não ajuda.
    $$('#form input, #form select', el).forEach((inp) => {
      inp.addEventListener('blur', () => {
        const k = inp.dataset.k; if (!k) return;
        const [sec, rot] = k.split('|');
        const c = D.FORMULARIO.find((s) => s.titulo === sec).campos.find((x) => x.rot === rot);
        valores[k] = inp.value;
        erros[k] = validar(c, inp.value);
        if (!erros[k]) delete erros[k];
        const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
        re();
        if (foco) { const n = $(`[data-k="${CSS.escape(foco)}"]`, el); if (n && n.focus) n.focus(); }
      });
      inp.addEventListener('input', () => {
        const k = inp.dataset.k; if (!k) return;
        const [sec, rot] = k.split('|');
        const c = D.FORMULARIO.find((s) => s.titulo === sec).campos.find((x) => x.rot === rot);
        if (c.tipo === 'cpf' || c.tipo === 'placa') {
          const pos = inp.selectionStart;
          inp.value = mascarar(c, inp.value);
          if (pos != null) inp.setSelectionRange(inp.value.length, inp.value.length);
        }
        valores[k] = inp.value;
      });
    });

    $$('[data-chip]', el).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.chip;
      const atual = Array.isArray(valores[k]) ? valores[k] : [];
      valores[k] = atual.includes(b.dataset.v) ? atual.filter((x) => x !== b.dataset.v) : atual.concat(b.dataset.v);
      const [sec, rot] = k.split('|');
      const c = D.FORMULARIO.find((s) => s.titulo === sec).campos.find((x) => x.rot === rot);
      erros[k] = valores[k].length ? null : (c.obrig ? 'Escolha pelo menos um cliente.' : null);
      if (!erros[k]) delete erros[k];
      re();
    }));

    $$('[data-arq]', el).forEach((b) => {
      const por = () => { valores[b.dataset.arq] = 'documento-exemplo.pdf'; delete erros[b.dataset.arq]; re(); C.toast('Arquivo de exemplo anexado', 'upload'); };
      b.addEventListener('click', por);
      b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('arq--sobre'); });
      b.addEventListener('dragleave', () => b.classList.remove('arq--sobre'));
      b.addEventListener('drop', (e) => { e.preventDefault(); por(); });
    });
    $$('[data-tirar-arq]', el).forEach((b) => b.addEventListener('click', () => {
      delete valores[b.dataset.tirarArq]; re();
    }));

    const r = $('#btn-rascunho', el);
    if (r) r.addEventListener('click', () => C.toast('Rascunho guardado neste navegador (exemplo)', 'save'));
    const cf = $('#btn-conferir', el);
    if (cf) cf.addEventListener('click', () => conferir(el));
  }

  /* ---- [5.5] Resumo antes de enviar --------------------------------------- */
  function conferir(el) {
    const linhas = D.FORMULARIO.map((s) => `<h4 class="bloco-tit">${ic(s.icone)}${esc(s.titulo)}</h4>
      <dl class="conf">${s.campos.map((c) => {
        const v = valores[chaveDe(s.titulo, c.rot)];
        const txt = Array.isArray(v) ? v.join(', ') : v;
        return `<dt>${esc(c.rot)}</dt><dd class="${txt ? '' : 'mudo'}">${txt ? esc(txt) : '— não preenchido'}</dd>`;
      }).join('')}</dl>`).join('');
    C.modal({
      titulo: 'Confira antes de enviar',
      sub: 'Depois do envio, mudar um dado exige pedir correção a quem analisa.',
      larga: true,
      corpo: linhas,
      pe: `<button class="btn" data-fechar>Voltar e corrigir</button>
           <button class="btn btn--pri" id="btn-enviar">${ic('send')}Enviar solicitação</button>`,
      aoAbrir: (m) => $('#btn-enviar', m).addEventListener('click', () => {
        C.fecharCamada(); enviado = true; desenhar(el);
      }),
    });
  }

  /* ---- [5.6] Confirmação -------------------------------------------------- */
  function confirmacao(el) {
    el.innerHTML = `<section class="cartao cartao--fim">
      <span class="fim__ic">${ic('check_circle')}</span>
      <h2>Solicitação <b class="num">#4502</b> enviada</h2>
      <p>Ela entrou na fila do Painel Terceiro. Você acompanha em <b>Acompanhamento</b>.</p>
      <ol class="fim__passos">
        <li><b>Agora</b> — alguém da equipe assume o cadastro.</li>
        <li><b>Depois</b> — é feita a pesquisa interna (RDO).</li>
        <li><b>Por fim</b> — cada cliente aprova ou reprova. Mercado Livre e Samsung, neste caso.</li>
      </ol>
      <p class="mudo">Previsão interna: <b>1 h 20 min</b> (60 min de base + 10 min por placa, duas placas).
        Shopee e Amazon, quando entram, podem levar até 24 h a mais — essa espera é de fora e não entra na previsão.</p>
      <div class="fim__acoes">
        <a class="btn btn--pri" href="#/acompanhamento">${ic('monitoring')}Acompanhar</a>
        <button class="btn" id="btn-outro">${ic('add')}Enviar outra</button>
      </div>
    </section>`;
    $('#btn-outro', el).addEventListener('click', () => {
      enviado = false; valores = {}; erros = {}; desenhar(el);
    });
  }

  window.PAGINAS.formulario = pagina;
})();
