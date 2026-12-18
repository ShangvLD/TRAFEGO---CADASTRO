/* ============================================================================
   FORMULÁRIOS E PAINÉIS DE APROVAÇÃO — um por módulo, como hoje.

   Retorno da V2: "cadê os formulários? a construção e a disposição estavam bem
   construídas, quero manter aquilo". Então o painel aqui é o de hoje
   (views/responsavel.html e views/modulo-painel.html), com as mesmas colunas,
   os mesmos indicadores e a MESMA janela flutuante ao clicar na linha.

   O menu sai de D.MODULOS, como src/menu.js sai de src/modulos.js: um item
   para preencher o formulário e um para o painel dele.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc, $, $$ } = C;
  const st = {}; // por slug: { ordem, marcadas }

  const estadoDe = (slug) => (st[slug] = st[slug] || { ordem: 'chegada', marcadas: new Set() });

  // ---- Células, iguais às de hoje ----------------------------------------
  const BOLINHA = { alta: ['err', 'Prioridade alta'], media: ['warn', 'Prioridade média'], normal: null };
  function celData(s) {
    const p = BOLINHA[s.prioridade];
    return `${p ? `<span class="prio prio--${p[0]}" title="${esc(p[1])}" aria-label="${esc(p[1])}"></span>` : ''}<span class="num">${esc(C.fmtData(s.chegouEm, true))}</span>`;
  }
  function celSolicitante(s) {
    return `<div class="sol-cel"><span class="sol-email">${esc(s.solicitante.email)}</span><span class="sol-nome">${esc(s.solicitante.nome)}</span>${s.condutor ? `<span class="sol-resumo"><span class="sol-rot">Condutor</span>${esc(s.condutor.nome)}</span>` : ''}${s.veiculo ? `<span class="sol-resumo"><span class="sol-rot">Placa</span>${esc(s.veiculo.placa)}</span>` : ''}</div>`;
  }
  function celTipo(s) {
    if (!s.tipoPesquisa) return '<span class="mudo" title="O Microsoft Forms não pergunta a modalidade">—</span>';
    return `<span class="etiq-pesquisa ${s.tipoPesquisa === 'renovacao' ? 'etiq-pesquisa--renovacao' : ''}">${esc(C.rotuloTipo(s))}</span>`;
  }
  const celAssunto = (s) => `<div class="chips">${s.clientes.map((c) => C.chip('neu', c)).join('')}</div>`;
  function celAnexo(s) {
    const n = s.documentos.filter((d) => d.arquivo).length;
    const falta = s.documentos.length - n;
    if (!n) return '<span class="mudo">—</span>';
    return `<span class="chip chip--${falta ? 'warn' : 'ok'}" title="${n} de ${s.documentos.length} documentos enviados">${ic('attach_file')}${n}/${s.documentos.length}</span>`;
  }
  function celAtendimento(s) {
    if (!s.assumido) return C.chip('neu', 'Ninguém assumiu', 'person_add');
    const eu = s.assumido.por === C.app.usuario.nome;
    return `<span class="chip chip--${eu ? 'info' : 'contorno'}" title="Desde ${C.fmtData(s.assumido.em, true)}">${ic('person')}${esc(eu ? 'Você' : s.assumido.por.replace(' (exemplo)', ''))}</span>`;
  }

  // ---- Painel de um módulo ------------------------------------------------
  function painel(el, m) {
    const e = estadoDe(m.slug);
    const todas = D.SOLICITACOES.filter((s) => s.modulo === m.slug);
    const sit = (s) => C.situacaoDe(s);
    const cont = (f) => todas.filter(f).length;
    const lista = todas.slice().sort((a, b) => {
      if (e.ordem === 'prioridade') return C.urgencia(b).pontos - C.urgencia(a).pontos;
      return new Date(b.chegouEm) - new Date(a.chegouEm);
    });
    const admin = C.app.papel === 'admin';

    el.innerHTML = `
      <section class="cartao cartao--hero">
        <h2>Painel de aprovação · ${esc(m.rotuloCurto)}</h2>
        <p>Aqui você revisa as solicitações recebidas, consulta as respostas e os anexos, e define se cada cadastro é aprovado ou reprovado. Clique na linha para abrir os detalhes.</p>
      </section>

      <section class="kpis kpis--5" aria-label="Indicadores do painel">
        ${[
          ['inbox', 'Total', todas.length, ''],
          ['schedule', 'Pendentes', cont((s) => ['em_analise', 'aguardando_rdo'].includes(sit(s))), ''],
          ['check_circle', 'Aprovadas', cont((s) => sit(s) === 'aprovado'), 'ok'],
          ['cancel', 'Reprovadas', cont((s) => ['reprovado', 'reprovado_rdo'].includes(sit(s))), 'err'],
          ['rule', 'Parciais', cont((s) => sit(s) === 'aprovado_em_parte'), ''],
        ].map(([i, rot, val, tom]) => `<div class="kpi ${tom ? 'kpi--' + tom : ''}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(i)}${rot}</span><span class="kpi__val">${val}</span></div>`).join('')}
      </section>
      <p class="mudo" style="font-size:.84rem;margin-top:-4px">${ic('info', 'p')} Estes números já saem corrigidos: hoje os KPIs do Terceiro contam errado (S8).</p>

      <section class="cartao" style="padding:0;overflow:hidden">
        <div class="cartao__cab" style="padding:14px 16px;border-bottom:1px solid var(--c-border);margin:0">
          <h2>${ic('list_alt')}Solicitações recebidas</h2>
          <div class="direita" style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" id="pn-exportar" ${e.marcadas.size ? '' : 'disabled'}>${ic('folder_zip')}Exportar documentos${e.marcadas.size ? ' (' + e.marcadas.size + ')' : ''}</button>
            <button class="btn" id="pn-ordem" title="Alterna entre a ordem de chegada e a fila por grau de importância">${ic('sort')}${e.ordem === 'prioridade' ? 'Ordenar por chegada' : 'Ordenar por prioridade'}</button>
            <button class="btn" id="pn-atualizar">${ic('refresh')}Atualizar</button>
          </div>
        </div>
        <div class="grade-caixa" style="border:0;border-radius:0">
          ${lista.length ? `<table class="grade grade--painel" aria-label="Solicitações recebidas">
            <thead><tr>
              <th class="sel"><span><input type="checkbox" id="pn-todos" aria-label="Selecionar todas"></span></th>
              <th><span>Data</span></th><th><span>Solicitante</span></th><th><span>Tipo</span></th>
              <th class="grade-esconde-movel"><span>Assunto</span></th><th class="grade-esconde-movel"><span>Anexo</span></th>
              <th><span>Atendimento</span></th><th><span>Status</span></th><th><span>Ações</span></th>
            </tr></thead>
            <tbody>${lista.map((s) => `<tr data-id="${s.id}" tabindex="0" class="${s.tipoPesquisa === 'renovacao' ? 'linha-renovacao' : ''}">
              <td class="sel"><input type="checkbox" data-marcar="${s.id}" aria-label="Selecionar ${esc(s.id)}" ${e.marcadas.has(s.id) ? 'checked' : ''}></td>
              <td class="nw">${celData(s)}</td>
              <td>${celSolicitante(s)}</td>
              <td>${celTipo(s)}</td>
              <td class="grade-esconde-movel">${celAssunto(s)}</td>
              <td class="grade-esconde-movel">${celAnexo(s)}</td>
              <td>${celAtendimento(s)}</td>
              <td>${C.chipSituacao(s)}</td>
              <td><div style="display:flex;gap:6px"><button class="btn btn--icone btn--fantasma" data-ver="${s.id}" title="Ver e decidir" aria-label="Ver e decidir ${esc(s.id)}">${ic('visibility')}</button>${admin ? `<button class="btn btn--icone btn--fantasma" data-excluir="${s.id}" title="Excluir" aria-label="Excluir ${esc(s.id)}">${ic('delete')}</button>` : ''}</div></td>
            </tr>`).join('')}</tbody></table>`
            : C.estado('vazio', 'Nenhuma solicitação recebida', 'Quando alguém enviar o formulário ' + m.rotulo + ', ela aparece aqui.')}
        </div>
      </section>`;

    const abrir = (id) => {
      const s = D.SOLICITACOES.find((x) => x.id === id);
      if (!s) return;
      s.novo = false;
      window.DETALHE.abrir(s, { aoMudar: () => { painel(el, m); C.desenharMenu('painel-' + m.slug); } });
    };
    $$('tbody tr', el).forEach((tr) => {
      tr.addEventListener('click', (ev) => { if (!ev.target.closest('input, button')) abrir(tr.dataset.id); });
      tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') abrir(tr.dataset.id); });
    });
    $$('[data-ver]', el).forEach((b) => b.addEventListener('click', () => abrir(b.dataset.ver)));
    $$('[data-excluir]', el).forEach((b) => b.addEventListener('click', () => C.toast('No sistema real, excluir é só do admin e pede confirmação. Aqui nada é apagado.', 'delete')));
    $$('[data-marcar]', el).forEach((c) => c.addEventListener('change', () => {
      if (c.checked) e.marcadas.add(c.dataset.marcar); else e.marcadas.delete(c.dataset.marcar);
      painel(el, m);
    }));
    const todos = $('#pn-todos', el);
    if (todos) todos.addEventListener('change', () => { lista.forEach((s) => (todos.checked ? e.marcadas.add(s.id) : e.marcadas.delete(s.id))); painel(el, m); });
    $('#pn-ordem', el).addEventListener('click', () => { e.ordem = e.ordem === 'prioridade' ? 'chegada' : 'prioridade'; painel(el, m); });
    $('#pn-atualizar', el).addEventListener('click', () => { painel(el, m); C.toast('Lista atualizada', 'refresh'); });
    $('#pn-exportar', el).addEventListener('click', () => C.toast(e.marcadas.size + ' solicitação(ões): o ZIP de documentos já existe no sistema; aqui é só simulação.', 'folder_zip'));
  }

  // ---- Formulário de um módulo -------------------------------------------
  function formulario(el, m) {
    el.innerHTML = `
      <section class="cartao cartao--hero">
        <h2>${esc(m.rotulo)}</h2>
        <p>${esc(m.descricao)}</p>
      </section>
      <div class="cartao">${C.estado('existente', 'Formulário existente: fora do protótipo',
        'O formulário nativo continua exatamente como está — campos, validação e upload de documentos. Na fase 1 ele ganha só a casca nova (menu lateral, tokens e fonte local).',
        `<code class="mudo">${esc(m.view)}</code>`)}</div>
      <div class="alerta alerta--info">${ic('info')}<div><strong>O painel deste formulário está no menu</strong>Em “Painéis de aprovação · Painel ${esc(m.rotuloCurto)}”, com a lista e a janela de detalhes de hoje.</div><a class="btn" href="#/painel-${m.slug}" style="margin-left:auto">${ic(m.iconePainel)}Abrir o painel</a></div>`;
  }

  D.MODULOS.forEach((m) => {
    window.PAGINAS['painel-' + m.slug] = (el) => painel(el, m);
    window.PAGINAS['form-' + m.slug] = (el) => formulario(el, m);
  });
})();
