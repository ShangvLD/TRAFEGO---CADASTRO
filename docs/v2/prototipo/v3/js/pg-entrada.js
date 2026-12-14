/* ============================================================================
   2. CHEGADA DA SOLICITAÇÃO — caixa de entrada do analista
   O momento em que o formulário é respondido e a solicitação chega.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc } = C;
  let filtro = 'todas';
  let destaque = null;
  let busca = '';
  let chegadasPendentes = [];

  function assumir(s, quem) {
    s.assumido = { por: quem, em: new Date(D.HOJE.getTime()).toISOString() };
    s.novo = false;
    s.historico.push({ em: s.assumido.em, por: quem, acao: 'Assumiu o atendimento' });
  }

  function cartao(s, i, app) {
    const sinais = C.preAnalise(s);
    const pior = C.piorTom(sinais);
    const t = C.sla(s);
    const u = C.urgencia(s);
    const ruim = sinais.filter((x) => x.tom === 'err' || x.tom === 'warn');
    const resumoRuim = ruim.length ? ruim.map((x) => x.txt).join(' · ') : 'Nada a apontar na pré-análise';
    const veic = [s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa].filter(Boolean);
    const comigo = s.assumido && s.assumido.por === app.usuario.nome;
    return `
      <div class="cartao-sol cartao-sol--${pior}" role="listitem" data-id="${s.id}" ${destaque === s.id ? 'style="outline:2px solid var(--c-primary);outline-offset:2px"' : ''}>
        <span class="cartao-sol__faixa" aria-hidden="true"></span>
        <div class="cartao-sol__cab">
          <div class="cartao-sol__nome">${s.novo ? '<span class="novo" title="Ainda não aberta"></span> ' : ''}<a href="#/analise/${s.id}" style="color:inherit;text-decoration:none">${esc(C.tituloSol(s))}</a>
            ${i === 0 && filtro !== 'comigo' && !s.assumido ? `<span class="chip chip--info" style="margin-left:6px">${ic('bolt')}Pegar primeiro</span>` : ''}</div>
          <div class="cartao-sol__sub">
            <span class="num">${esc(s.id)}</span>
            ${C.chip('neu', C.rotuloModulo(s.modulo))}
            <span>${esc(C.rotuloTipo(s))}</span>
            ${C.chip('contorno', s.origem === 'forms' ? 'Forms' : 'Portal', s.origem === 'forms' ? 'description' : 'edit_note')}
            ${s.origem === 'forms' && i < 3 ? C.etq('2.6') : ''}
          </div>
          ${u.motivo ? `<div class="cartao-sol__sub" style="color:var(--c-text2)">${ic('flag', 'p')} ${esc(u.motivo)}</div>` : ''}
        </div>
        <div class="cartao-sol__veic">
          ${veic.length ? `<div>${veic.map((p) => `<span class="placa">${esc(p)}</span>`).join(' + ')}</div>` : '<div class="mudo">Sem veículo</div>'}
          <div class="chips" style="margin-top:4px">${C.chipsCliente(s.clientes)}</div>
        </div>
        <div class="cartao-sol__sema">${C.semaforo(s)}<div class="cartao-sol__semaforo-txt mudo" style="font-size:.84rem;margin-top:4px">${esc(resumoRuim)}</div></div>
        <div class="cartao-sol__espera">
          <span class="espera espera--${t.tom}">${esc(t.rotulo)}</span>
          <small>${t.foraHa ? 'fora do prazo há ' + esc(t.foraHa) : t.externo ? 'espera externa até 24 h' : 'prazo ' + esc(C.fmtDuracao(t.previsto))}</small>
          <small><span class="prio prio--${s.prioridade}">${{ alta: 'Alta', media: 'Média', normal: 'Normal' }[s.prioridade]}</span></small>
        </div>
        <div class="cartao-sol__acoes">
          ${!s.assumido ? `<button class="btn btn--pri" data-assumir="${s.id}">${ic('person')}Assumir</button>` : `<span class="mudo" style="font-size:.84rem;align-self:center">${comigo ? 'Com você' : esc(s.assumido.por.replace(' (exemplo)', ''))}</span>`}
          <a class="btn" href="#/analise/${s.id}" aria-label="Abrir ${esc(C.tituloSol(s))}">${ic('chevron_right')}</a>
        </div>
      </div>`;
  }

  function desenhar(el, app) {
    const q = busca.trim().toLowerCase();
    const casa = (s) => !q || [s.id, s.condutor && s.condutor.nome, s.veiculo && s.veiculo.placa,
      s.carreta && s.carreta.placa, s.proprietario && s.proprietario.nome, s.condutor && s.condutor.cpfChave]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    const abertas = D.SOLICITACOES.filter((s) => !C.finalizada(s) && casa(s));
    const porUrg = (a, b) => C.urgencia(b).pontos - C.urgencia(a).pontos;
    const livres = abertas.filter((s) => !s.assumido).sort(porUrg);
    const comigo = abertas.filter((s) => s.assumido && s.assumido.por === app.usuario.nome).sort(porUrg);
    const outros = abertas.filter((s) => s.assumido && s.assumido.por !== app.usuario.nome).sort(porUrg);
    const fora = abertas.filter((s) => C.sla(s).foraHa).length;
    const impedidas = abertas.filter((s) => C.piorTom(C.preAnalise(s)) === 'err').length;

    const grupos = [
      { id: 'livres', titulo: 'Ninguém assumiu', icone: 'inbox', itens: livres, mostrar: ['todas', 'livres'] },
      { id: 'comigo', titulo: 'Com você', icone: 'person', itens: comigo, mostrar: ['todas', 'comigo'] },
      { id: 'outros', titulo: 'Com outros analistas', icone: 'group', itens: outros, mostrar: ['todas', 'outros'] },
    // Buscando, grupo vazio só ocupa espaço: some. Sem busca ele fica, porque
    // "fila zerada" é informação.
    ].filter((g) => g.mostrar.includes(filtro) && (!q || g.itens.length));

    el.innerHTML = `
      <section class="kpis kpis--4" aria-label="Resumo da fila">
        <div class="kpi"><span class="kpi__rot">${ic('inbox')}Ninguém assumiu</span><span class="kpi__val">${livres.length}</span><span class="kpi__apoio">${livres.filter((s) => s.novo).length} ainda não abertas</span></div>
        <div class="kpi ${fora ? 'kpi--warn' : ''}"><span class="kpi__marca"></span><span class="kpi__rot">${ic('schedule')}Fora do prazo ${C.etq('2.3')}</span><span class="kpi__val">${fora}</span><span class="kpi__apoio">previsão do fluxo: 60 min + 10 por placa</span></div>
        <div class="kpi ${impedidas ? 'kpi--err' : ''}"><span class="kpi__marca"></span><span class="kpi__rot">${ic('error')}Com impedimento</span><span class="kpi__val">${impedidas}</span><span class="kpi__apoio">bloqueio, documento vencido ou divergência</span></div>
        <div class="kpi"><span class="kpi__rot">${ic('person')}Com você</span><span class="kpi__val">${comigo.length}</span><span class="kpi__apoio">em andamento no seu nome</span></div>
      </section>

      <div class="ferramentas">
        <div class="seg" role="group" aria-label="Mostrar">
          ${[['todas', 'Todas', abertas.length], ['livres', 'Ninguém assumiu', livres.length], ['comigo', 'Com você', comigo.length], ['outros', 'Com outros', outros.length]]
            .map(([k, r, n]) => `<button data-filtro="${k}" aria-pressed="${filtro === k}">${esc(r)} <span class="mudo num">${n}</span></button>`).join('')}
        </div>
        ${C.etq('2.1')}
        <div class="busca">${ic('search')}<label class="sr" for="busca-fila">Buscar nesta lista</label><input id="busca-fila" type="search" placeholder="Buscar nesta lista" value="${esc(busca)}"></div>
        <div class="direita">
          <button class="btn" id="btn-simular" title="Protótipo: simula o Power Automate entregando uma resposta do Forms">${ic('send')}Simular resposta do Forms</button>
          <button class="btn btn--pri" id="btn-proxima" ${livres.length ? '' : 'disabled'}>${ic('bolt')}Pegar a próxima</button>${C.etq('2.5')}
        </div>
      </div>

      <div id="aviso-chegada" ${chegadasPendentes.length ? '' : 'hidden'} class="alerta alerta--info" role="status" aria-live="polite">
        ${ic('notifications')}<div><strong>${chegadasPendentes.length} nova${chegadasPendentes.length > 1 ? 's' : ''} solicitaç${chegadasPendentes.length > 1 ? 'ões chegaram' : 'ão chegou'} pelo Forms</strong>A lista não se mexe sozinha enquanto você lê. ${C.etq('2.4')}</div>
        <button class="btn" id="btn-mostrar-novas" style="margin-left:auto">Mostrar</button>
      </div>

      <p class="mudo" style="font-size:.88rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        Pré-análise ${C.etq('2.2')}: ${['Blacklist', 'Documentos', 'CPF / placa', 'Pesquisa'].map((t, i) => `<span>${i + 1}. ${t}</span>`).join('')}
        <span>· ${C.chip('ok', 'pode seguir', 'check')} ${C.chip('warn', 'atenção', 'warning')} ${C.chip('err', 'impede', 'error')} ${C.chip('neu', 'sem dado', 'help')}</span> ${C.etq('2.7')}
      </p>

      ${grupos
        .map((g) => `<section class="fila-grupo" aria-labelledby="g-${g.id}">
          <h2 id="g-${g.id}">${ic(g.icone)}${esc(g.titulo)} <span class="chip chip--neu num">${g.itens.length}</span></h2>
          ${g.itens.length ? `<div class="fila" role="list">${g.itens.map((s, i) => cartao(s, i, app)).join('')}</div>` : C.estado('vazio', g.id === 'livres' ? 'Fila zerada' : 'Nada aqui', g.id === 'livres' ? 'Tudo o que chegou já tem responsável. Novas respostas do Forms aparecem aqui com aviso.' : 'Nenhuma solicitação em andamento neste grupo.')}
        </section>`)
        .join('')}
    `;

    C.$$('[data-filtro]', el).forEach((b) => b.addEventListener('click', () => { filtro = b.dataset.filtro; desenhar(el, app); }));
    const campoBusca = C.$('#busca-fila', el);
    if (campoBusca) {
      // Redesenhar a lista rouba o foco: devolvo o cursor onde ele estava.
      campoBusca.addEventListener('input', () => {
        busca = campoBusca.value;
        const pos = campoBusca.selectionStart;
        desenhar(el, app);
        const novo = C.$('#busca-fila', el);
        if (novo) { novo.focus(); novo.setSelectionRange(pos, pos); }
      });
    }
    C.$$('[data-assumir]', el).forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const s = D.SOLICITACOES.find((x) => x.id === b.dataset.assumir);
      assumir(s, app.usuario.nome);
      C.toast(s.id + ' assumida por você. Abrindo a análise.', 'person');
      location.hash = '#/analise/' + s.id;
    }));
    C.$$('.cartao-sol', el).forEach((c) => c.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      location.hash = '#/analise/' + c.dataset.id;
    }));
    C.$('#btn-proxima', el).addEventListener('click', () => {
      const s = livres[0];
      if (!s) return;
      assumir(s, app.usuario.nome);
      C.toast('Você assumiu a próxima: ' + s.id + ' (' + (C.urgencia(s).motivo || 'mais antiga') + ')', 'bolt');
      location.hash = '#/analise/' + s.id;
    });
    C.$('#btn-simular', el).addEventListener('click', () => {
      const n = D.SOLICITACOES.filter((s) => s.id.startsWith('T-')).length;
      const novo = JSON.parse(JSON.stringify(D.SOLICITACOES[0]));
      Object.assign(novo, {
        id: 'T-' + (1052 + n - 13),
        chegouEm: new Date(D.HOJE.getTime()).toISOString(), novo: true, assumido: null, prioridade: 'normal',
        condutor: Object.assign(novo.condutor, { nome: 'Nova Resposta Exemplo ' + (chegadasPendentes.length + 1), cpfChave: '000000', cpf: '•••.000.000-••' }),
        veiculo: { placa: 'EXZ' + (chegadasPendentes.length + 1) + 'A00', tipo: 'Cavalo' }, carreta: null,
        blacklist: { bloqueado: false, comparou: false },
        historico: [{ em: new Date(D.HOJE.getTime()).toISOString(), por: 'Microsoft Forms', acao: 'Solicitação recebida pelo formulário (simulação)' }],
      });
      novo.documentos[3].estado = 'pendente';
      D.SOLICITACOES.unshift(novo);
      chegadasPendentes.push(novo.id);
      C.desenharMenu('entrada');
      const aviso = C.$('#aviso-chegada', el);
      aviso.hidden = false;
      aviso.querySelector('strong').textContent = chegadasPendentes.length + (chegadasPendentes.length > 1 ? ' novas solicitações chegaram pelo Forms' : ' nova solicitação chegou pelo Forms');
      C.toast('Chegou uma resposta do Forms: ' + novo.id, 'notifications');
    });
    const mostrar = C.$('#btn-mostrar-novas', el);
    if (mostrar) mostrar.addEventListener('click', () => { destaque = chegadasPendentes[chegadasPendentes.length - 1]; chegadasPendentes = []; filtro = 'todas'; desenhar(el, app); });
  }

  window.PAGINAS.entrada = (el, _p, app) => desenhar(el, app);
})();
