/* ============================================================================
   FORMS — uma caixa por formulário (Terceiro, Agregado, Candidato).

   Retorno da V2: "monta como se fosse o Gmail, porque eu quero ter a
   visibilidade do forms que estou respondendo e de como estou recebendo", e
   "cada um com sua própria grade, com sua janela flutuante".

   Então cada formulário tem a SUA caixa: lista de chegada no formato de caixa
   de e-mail (não lida em negrito, remetente, assunto, prévia, anexo, data à
   direita) e a janela flutuante ao clicar. Quem preferir a tabela de hoje
   troca no botão "Tabela" — as mesmas colunas de views/responsavel.html.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc, $, $$ } = C;
  const st = {}; // por slug

  const estadoDe = (slug) => (st[slug] = st[slug] || { visao: 'caixa', pasta: 'todas', busca: '', ordem: 'chegada', marcadas: new Set() });

  const PASTAS = [
    ['todas', 'Todas', 'inbox', () => true],
    ['nao_lidas', 'Não lidas', 'mark_email_unread', (s) => !s.lida && !C.finalizada(s)],
    ['livres', 'Ninguém assumiu', 'person_add', (s) => !s.assumido && !C.finalizada(s)],
    ['minhas', 'Comigo', 'person', (s) => s.assumido && s.assumido.por === C.app.usuario.nome && !C.finalizada(s)],
    ['concluidas', 'Concluídas', 'check_circle', (s) => C.finalizada(s)],
  ];

  function doModulo(m) { return D.SOLICITACOES.filter((s) => s.modulo === m.slug); }
  function lista(m) {
    const e = estadoDe(m.slug);
    const filtro = (PASTAS.find((p) => p[0] === e.pasta) || PASTAS[0])[3];
    const q = e.busca.trim().toLowerCase();
    return doModulo(m)
      .filter(filtro)
      .filter((s) => !q || [s.id, s.solicitante.nome, s.solicitante.email, s.condutor && s.condutor.nome, s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa, s.proprietario && s.proprietario.nome]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
      .sort((a, b) => (e.ordem === 'prioridade' ? C.urgencia(b).pontos - C.urgencia(a).pontos : new Date(b.chegouEm) - new Date(a.chegouEm)));
  }

  // ---- Peças da linha de caixa de entrada --------------------------------
  function quando(iso) {
    const d = new Date(iso);
    const hoje = D.HOJE;
    const mesmoDia = d.toDateString() === hoje.toDateString();
    if (mesmoDia) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
  }
  function assunto(s) {
    if (s.condutor) return s.condutor.nome;
    if (s.veiculo) return 'Veículo ' + s.veiculo.placa;
    return s.id;
  }
  function previa(s) {
    const partes = [C.rotuloTipo(s)];
    const placas = [s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa].filter(Boolean);
    if (placas.length) partes.push(placas.join(' + '));
    if (s.proprietario) partes.push(s.proprietario.nome);
    const n = s.documentos.filter((d) => d.arquivo).length;
    partes.push(n + ' de ' + s.documentos.length + ' documentos');
    return partes.join(' · ');
  }
  function selosGr(s) {
    return C.grsDe(s).map((g) => {
      const ps = C.pesquisasDe(s).filter((p) => p.gr === g.id).map(C.statusPesquisa);
      const pior = ps.sort((a, b) => a.ordem - b.ordem)[0];
      const tom = pior ? pior.tom : 'neu';
      const txt = pior ? pior.rotulo.toLowerCase() : 'sem dado';
      return `<span class="chip chip--${tom}" title="Gerenciadora que o time precisa passar: ${esc(g.nome)} · pesquisa ${esc(txt)}">${ic('verified_user')}${esc(g.sigla)}</span>`;
    }).join('');
  }

  function caixa(el, m) {
    const e = estadoDe(m.slug);
    const L = lista(m);
    return `<ul class="caixa" role="list" aria-label="Chegadas do formulário ${esc(m.rotuloCurto)}">
      ${L.length ? L.map((s) => {
        const t = C.sla(s);
        return `<li class="caixa__l ${s.lida || C.finalizada(s) ? '' : 'caixa__l--nova'}" data-id="${s.id}" tabindex="0" role="listitem">
          <input type="checkbox" data-marcar="${s.id}" aria-label="Selecionar ${esc(s.id)}" ${e.marcadas.has(s.id) ? 'checked' : ''}>
          <span class="caixa__pre" title="Pré-análise automática">${C.semaforo(s)}</span>
          <span class="caixa__de"><b>${esc(s.solicitante.nome.replace(' (exemplo)', ''))}</b><small>${esc(s.solicitante.email)}</small></span>
          <span class="caixa__txt">
            <span class="caixa__as">${esc(assunto(s))}</span>
            <span class="caixa__pv">${esc(previa(s))}</span>
          </span>
          <span class="caixa__sel">${C.chipsCliente(s.clientes)}${selosGr(s)}</span>
          <span class="caixa__sit">${C.chipSituacao(s)}<small>${s.assumido ? esc(s.assumido.por.replace(' (exemplo)', '')) : 'ninguém assumiu'}</small></span>
          <span class="caixa__dt">${esc(quando(s.chegouEm))}<small class="${t.fim ? '' : 'espera--' + t.tom}">${t.fim ? '—' : esc(t.rotulo)}</small></span>
        </li>`;
      }).join('') : `<li>${C.estado('vazio', 'Nada nesta pasta', e.busca ? 'Nenhuma chegada com essa busca.' : 'Quando alguém enviar o formulário ' + m.rotulo + ', a chegada aparece aqui.')}</li>`}
    </ul>`;
  }

  // ---- Tabela de hoje (views/responsavel.html) ---------------------------
  function tabela(el, m) {
    const e = estadoDe(m.slug);
    const L = lista(m);
    const admin = C.app.papel === 'admin';
    return `<div class="grade-caixa" style="border:0;border-radius:0">
      ${L.length ? `<table class="grade grade--painel" aria-label="Solicitações recebidas">
        <thead><tr><th class="sel"><span><input type="checkbox" id="pn-todos" aria-label="Selecionar todas"></span></th>
        <th><span>Data</span></th><th><span>Solicitante</span></th><th><span>Tipo</span></th>
        <th class="grade-esconde-movel"><span>Assunto</span></th><th class="grade-esconde-movel"><span>Anexo</span></th>
        <th><span>Atendimento</span></th><th><span>Status</span></th><th><span>Ações</span></th></tr></thead>
        <tbody>${L.map((s) => `<tr data-id="${s.id}" tabindex="0">
          <td class="sel"><input type="checkbox" data-marcar="${s.id}" aria-label="Selecionar ${esc(s.id)}" ${e.marcadas.has(s.id) ? 'checked' : ''}></td>
          <td class="nw"><span class="num">${esc(C.fmtData(s.chegouEm, true))}</span></td>
          <td><div class="sol-cel"><span class="sol-email">${esc(s.solicitante.email)}</span><span class="sol-nome">${esc(s.solicitante.nome)}</span></div></td>
          <td><span class="etiq-pesquisa ${s.tipoPesquisa === 'renovacao' ? 'etiq-pesquisa--renovacao' : ''}">${esc(C.rotuloTipo(s))}</span></td>
          <td class="grade-esconde-movel"><div class="chips">${C.chipsCliente(s.clientes)}</div></td>
          <td class="grade-esconde-movel">${C.chip('neu', s.documentos.filter((d) => d.arquivo).length + '/' + s.documentos.length)}</td>
          <td>${s.assumido ? C.chip('info', s.assumido.por.replace(' (exemplo)', ''), 'person') : C.chip('neu', 'Ninguém assumiu', 'person_add')}</td>
          <td>${C.chipSituacao(s)}</td>
          <td><div style="display:flex;gap:6px"><button class="btn btn--icone btn--fantasma" data-ver="${s.id}" title="Ver e decidir" aria-label="Ver e decidir ${esc(s.id)}">${ic('visibility')}</button>${admin ? `<button class="btn btn--icone btn--fantasma" data-excluir="${s.id}" title="Excluir" aria-label="Excluir ${esc(s.id)}">${ic('delete')}</button>` : ''}</div></td>
        </tr>`).join('')}</tbody></table>` : C.estado('vazio', 'Nada nesta pasta', 'Troque de pasta ou limpe a busca.')}
    </div>`;
  }

  // ---- Como este formulário é montado ------------------------------------
  const ESCOPO = { motorista: ['Motorista', 'person'], veiculo: ['Veículo', 'local_shipping'], carreta: ['Carreta', 'rv_hookup'], geral: ['Geral', 'folder'] };
  function construcao(m) {
    return `<details class="cartao">
      <summary style="cursor:pointer;font-weight:700">${ic('tune')} Como este formulário é montado ${C.etq('7.2')}</summary>
      <div class="duas-col" style="margin-top:12px">
        <div>
          <h3 class="aviso-gr">Regras do módulo</h3>
          <ul class="lista-simples" style="font-size:.92rem">
            <li>${ic('groups')}<span><b>Clientes</b>: ${esc(m.operacoes)}</span></li>
            <li>${ic('travel_explore')}<span><b>Pesquisa RDO</b>: ${m.temRdo ? 'sim, antes da decisão' : 'não'}</span></li>
            <li>${ic('fact_check')}<span><b>Decisão</b>: ${m.decidePorCliente ? 'uma por cliente (só o Terceiro)' : 'uma para o cadastro inteiro'}</span></li>
            ${m.temTestePratico ? `<li>${ic('check')}<span><b>Teste prático</b>: nota de 0 a 10, aplicada na seleção</span></li>` : ''}
            <li>${ic('mail')}<span><b>Quem preenche</b>: ${m.dominioExigido ? 'só e-mail @' + esc(m.dominioExigido) + ' (time interno)' : 'qualquer domínio (externo)'}</span></li>
            <li>${ic('database')}<span><b>Tabela</b>: <code>${esc(m.tabela)}</code> · tela: <code>${esc(m.view)}</code></span></li>
          </ul>
        </div>
        <div>
          <h3 class="aviso-gr">Documentos exigidos <span class="mudo" style="font-weight:400">(cfg_documentos, editável em Configurar formulário)</span></h3>
          <ul class="lista-simples" style="font-size:.92rem">
            ${m.docs.map((d) => `<li>${ic(ESCOPO[d.escopo][1])}<span><b>${esc(d.rotulo)}</b> <code class="mudo">${esc(d.codigo)}</code><br><span class="mudo">${ESCOPO[d.escopo][0]}${d.temValidade ? ' · tem validade' : ' · sem validade'}${d.condicionadoA ? ' · só quando houver ' + esc(d.condicionadoA.replace('placa_', '')) : ''}</span></span>${C.chip(d.obrigatorio ? 'warn' : 'neu', d.obrigatorio ? 'Obrigatório' : 'Opcional')}</li>`).join('')}
          </ul>
        </div>
      </div>
    </details>`;
  }

  // ---- Página ------------------------------------------------------------
  function desenhar(el, m) {
    const e = estadoDe(m.slug);
    const todas = doModulo(m);
    const naoLidas = todas.filter((s) => !s.lida && !C.finalizada(s)).length;
    const sit = (s) => C.situacaoDe(s);
    const cont = (f) => todas.filter(f).length;

    el.innerHTML = `
      <section class="kpis kpis--5" aria-label="Indicadores de ${esc(m.rotuloCurto)}">
        ${[
          ['inbox', 'Chegaram', todas.length, naoLidas ? naoLidas + ' ainda não abertas' : 'todas abertas', ''],
          ['schedule', 'Pendentes', cont((s) => ['em_analise', 'aguardando_rdo'].includes(sit(s))), 'ainda não concluídas', ''],
          ['check_circle', 'Aprovadas', cont((s) => sit(s) === 'aprovado'), '', 'ok'],
          ['cancel', 'Reprovadas', cont((s) => ['reprovado', 'reprovado_rdo'].includes(sit(s))), 'inclui reprovado no RDO', 'err'],
          ['rule', 'Parciais', cont((s) => sit(s) === 'aprovado_em_parte'), m.decidePorCliente ? 'aprovado em parte dos clientes' : 'não se aplica a este módulo', ''],
        ].map(([i, rot, val, apoio, tom]) => `<div class="kpi ${tom ? 'kpi--' + tom : ''}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(i)}${rot}</span><span class="kpi__val">${val}</span><span class="kpi__apoio">${apoio}</span></div>`).join('')}
      </section>

      <div class="abas" role="tablist" aria-label="Pastas">
        ${PASTAS.map(([k, rot, icone, f]) => `<button role="tab" aria-selected="${e.pasta === k}" data-pasta="${k}">${ic(icone)}${rot}<span class="cont">${todas.filter(f).length}</span></button>`).join('')}
        <span style="align-self:center;margin-left:6px">${C.etq('7.1')}</span>
      </div>

      <div class="ferramentas">
        <div class="busca">${ic('search')}<label class="sr" for="fm-busca">Buscar nesta caixa</label><input id="fm-busca" type="search" placeholder="Remetente, motorista, placa ou nº" value="${esc(e.busca)}"></div>
        <div class="seg" role="group" aria-label="Visão">
          <button data-visao="caixa" aria-pressed="${e.visao === 'caixa'}">${ic('mail')}Caixa</button>
          <button data-visao="tabela" aria-pressed="${e.visao === 'tabela'}">${ic('table_rows')}Tabela</button>
        </div>
        <button class="btn" id="fm-ordem">${ic('sort')}${e.ordem === 'prioridade' ? 'Ordenar por chegada' : 'Ordenar por prioridade'}</button>
        ${e.marcadas.size ? `<button class="btn" id="fm-lote">${ic('folder_zip')}Exportar ${e.marcadas.size} selecionada(s)</button>` : ''}
        <div class="direita">
          <button class="btn" id="fm-atualizar">${ic('refresh')}Atualizar</button>
        </div>
      </div>

      <section class="cartao" style="padding:0;overflow:hidden">
        ${e.visao === 'caixa' ? caixa(el, m) : tabela(el, m)}
      </section>

      ${construcao(m)}`;

    const abrir = (id) => {
      const s = D.SOLICITACOES.find((x) => x.id === id);
      if (!s) return;
      s.lida = true; s.novo = false;
      window.DETALHE.abrir(s, { aoMudar: () => { desenhar(el, m); C.desenharMenu('forms-' + m.slug); } });
      C.desenharMenu('forms-' + m.slug);
    };
    $$('.caixa__l, tbody tr', el).forEach((li) => {
      li.addEventListener('click', (ev) => { if (!ev.target.closest('input, button')) abrir(li.dataset.id); });
      li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') abrir(li.dataset.id); });
    });
    $$('[data-ver]', el).forEach((b) => b.addEventListener('click', () => abrir(b.dataset.ver)));
    $$('[data-excluir]', el).forEach((b) => b.addEventListener('click', () => C.toast('No sistema real, excluir é só do admin e pede confirmação. Aqui nada é apagado.', 'delete')));
    $$('[data-pasta]', el).forEach((b) => b.addEventListener('click', () => { e.pasta = b.dataset.pasta; desenhar(el, m); }));
    $$('[data-visao]', el).forEach((b) => b.addEventListener('click', () => { e.visao = b.dataset.visao; desenhar(el, m); }));
    $$('[data-marcar]', el).forEach((c) => c.addEventListener('change', () => {
      if (c.checked) e.marcadas.add(c.dataset.marcar); else e.marcadas.delete(c.dataset.marcar);
      desenhar(el, m);
    }));
    const todos = $('#pn-todos', el);
    if (todos) todos.addEventListener('change', () => { lista(m).forEach((s) => (todos.checked ? e.marcadas.add(s.id) : e.marcadas.delete(s.id))); desenhar(el, m); });
    const bb = $('#fm-busca', el);
    bb.addEventListener('input', () => { e.busca = bb.value; const p = bb.selectionStart; desenhar(el, m); const n = $('#fm-busca', el); n.focus(); n.setSelectionRange(p, p); });
    $('#fm-ordem', el).addEventListener('click', () => { e.ordem = e.ordem === 'prioridade' ? 'chegada' : 'prioridade'; desenhar(el, m); });
    $('#fm-atualizar', el).addEventListener('click', () => { desenhar(el, m); C.toast('Caixa atualizada', 'refresh'); });
    const lote = $('#fm-lote', el);
    if (lote) lote.addEventListener('click', () => C.toast(e.marcadas.size + ' selecionada(s): o ZIP de documentos já existe no sistema; aqui é só simulação.', 'folder_zip'));
  }

  // ---- Formulário em si (tela existente) ---------------------------------
  function formulario(el, m) {
    el.innerHTML = `
      <section class="cartao cartao--hero">
        <h2>${esc(m.rotulo)}</h2>
        <p>${esc(m.descricao)}</p>
      </section>
      <div class="cartao">${C.estado('existente', 'Formulário existente: fora do protótipo',
        'O formulário nativo continua como está — campos, validação e upload. Na fase 1 ele ganha só a casca nova.',
        `<code class="mudo">${esc(m.view)}</code>`)}</div>
      ${construcao(m)}
      <div class="alerta alerta--info">${ic('info')}<div><strong>O que chega por aqui vai para Forms · ${esc(m.rotuloCurto)}</strong>É lá que o time vê a chegada e decide.</div><a class="btn" href="#/forms-${m.slug}" style="margin-left:auto">${ic(m.icone)}Abrir a caixa</a></div>`;
  }

  D.MODULOS.forEach((m) => {
    window.PAGINAS['forms-' + m.slug] = (el) => desenhar(el, m);
    window.PAGINAS['form-' + m.slug] = (el) => formulario(el, m);
  });
})();
