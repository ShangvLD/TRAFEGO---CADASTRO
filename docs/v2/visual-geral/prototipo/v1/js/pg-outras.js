/* ============================================================================
   Amostras 2 e 3: um PAINEL de análise e a tabela de USUÁRIOS no mesmo
   sistema de design — a prova de que o padrão serve às outras telas.

   Painel [6.x]: mantém o que você já decidiu nas rodadas anteriores (caixa, e
   detalhe em JANELA, não ao lado) e acrescenta o que ainda não existe:
   semáforo de pré-análise e barra de espera.

   Usuários [7.x]: edição em gaveta, papel e situação em chips, e exclusão com
   CONFIRMAÇÃO NOMEADA — hoje é um confirm() do navegador, que se aceita no
   Enter por reflexo.
   ========================================================================== */

(function () {
  const C = window.CVG;
  const P = window.PECAS;
  const R = window.REGRAS;
  const D = window.DADOS;
  const { $, $$, esc, emTexto } = C;

  /* ======================= PAINEL TERCEIRO ================================ */
  let pasta = 'todas';
  let busca = '';

  const PASTAS = [
    { id: 'todas', rotulo: 'Todas', ic: 'inbox', filtro: () => true },
    { id: 'ninguem', rotulo: 'Ninguém assumiu', ic: 'priority_high', filtro: (s) => s.situacao === 'em_analise' },
    { id: 'minhas', rotulo: 'Comigo', ic: 'person', filtro: (s) => s.responsavel === D.RESPONSAVEIS[0] },
    { id: 'externo', rotulo: 'Esperando cliente', ic: 'hourglass', filtro: (s) => ['pendente_shopee', 'pendente_amazon'].includes(s.situacao) },
    { id: 'fim', rotulo: 'Concluídas', ic: 'check_circle', filtro: (s) => C.finalizada(s) },
  ];

  /** Pré-análise automática: 3 sinais, sempre na mesma ordem e com rótulo. */
  function preAnalise(s) {
    const sinais = [];
    const bloqueado = s.id % 23 === 0;
    sinais.push(bloqueado
      ? { t: 'err', ic: 'block', titulo: 'Blacklist', txt: 'Proprietário bloqueado' }
      : s.proprietario ? { t: 'ok', ic: 'check', titulo: 'Blacklist', txt: 'Fora da lista' }
        : { t: 'neu', ic: 'help', titulo: 'Blacklist', txt: 'Sem documento para comparar' });
    const faltam = Math.max(0, 4 - s.documentos);
    sinais.push(faltam
      ? { t: 'warn', ic: 'warning', titulo: 'Documentos', txt: faltam + ' faltando' }
      : { t: 'ok', ic: 'check', titulo: 'Documentos', txt: s.documentos + ' anexados' });
    const atraso = C.atrasada(s);
    sinais.push(atraso
      ? { t: 'err', ic: 'schedule', titulo: 'Prazo', txt: 'passou da previsão' }
      : C.finalizada(s) ? { t: 'ok', ic: 'check', titulo: 'Prazo', txt: 'concluída' }
        : { t: 'ok', ic: 'schedule', titulo: 'Prazo', txt: 'dentro da previsão' });
    return sinais;
  }
  function semaforo(s) {
    const si = preAnalise(s);
    const txt = si.map((x) => x.titulo + ': ' + x.txt).join('. ');
    return `<span class="sema" role="img" aria-label="Pré-análise. ${esc(txt)}" title="${esc(txt)}">
      ${si.map((x) => `<span class="sema__s sema__s--${x.t}">${ic(x.ic)}</span>`).join('')}</span>`;
  }

  function painel(el) {
    desenharPainel(el);
  }

  function desenharPainel(el) {
    const todas = D.SOLICITACOES.filter((s) => s.modulo === 'terceiro');
    const b = busca.trim().toUpperCase();
    const lista = todas.filter(PASTAS.find((p) => p.id === pasta).filtro)
      .filter((s) => !b || s.condutor.toUpperCase().includes(b) || String(s.id).includes(b)
        || s.placas.some((p) => p.includes(b)));

    const abertas = todas.filter((s) => !C.finalizada(s));
    const semDono = todas.filter((s) => s.situacao === 'em_analise');
    const atrasadas = abertas.filter(C.atrasada);

    el.innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Painel Terceiro ${C.etq('6.1')}</h2>
          <p class="mudo">Analisar, pesquisar no RDO e decidir por cliente</p></div>
        <div class="pcab__acoes">
          <button class="btn">${ic('filter_list')}Filtros</button>
          <button class="btn">${ic('download')}Exportar</button>
        </div></div></section>

      <div class="grade-kpis grade-kpis--4">
        ${P.kpi({ rotulo: 'Em aberto', valor: abertas.length, apoio: 'de ' + todas.length + ' no total' })}
        ${P.kpi({ rotulo: 'Ninguém assumiu', valor: semDono.length, tom: semDono.length ? 'warn' : null,
          apoio: 'a mais antiga há ' + emTexto(C.abertaHa(semDono.slice().sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))[0] || abertas[0])) })}
        ${P.kpi({ rotulo: 'Fora da previsão', valor: atrasadas.length, tom: atrasadas.length ? 'err' : null,
          apoio: 'abertas além de 60 min + 10 por placa' })}
        ${P.kpi({ rotulo: 'Concluídas', valor: todas.length - abertas.length,
          apoio: 'mediana ' + emTexto(R.mediana(todas.filter(C.finalizada).map((s) => R.temposPorEtapa(s).total))) })}
      </div>

      <section class="cartao cartao--tabela">
        <div class="abas" role="tablist">${PASTAS.map((p) => {
          const n = todas.filter(p.filtro).length;
          return `<button role="tab" aria-selected="${pasta === p.id}" data-pasta="${p.id}">
            ${ic(p.ic)}${esc(p.rotulo)}<span class="cont num">${n}</span></button>`;
        }).join('')}</div>
        <div class="ferramentas" style="padding:12px 14px 0">
          <div class="busca"><label class="sr" for="b-pan">Buscar</label>${ic('search')}
            <input id="b-pan" type="search" placeholder="Nº, motorista ou placa" value="${esc(busca)}"></div>
        </div>
        ${lista.length ? `<ul class="caixa">${lista.slice(0, 30).map(linhaCaixa).join('')}</ul>`
          : C.estado('filtro', 'Nada nesta pasta', 'Mude de pasta ou limpe a busca.')}
      </section>`;

    $$('[data-pasta]', el).forEach((b2) => b2.addEventListener('click', () => { pasta = b2.dataset.pasta; desenharPainel(el); }));
    const bp = $('#b-pan', el);
    let t;
    bp.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { busca = bp.value; desenharPainel(el); const n = $('#b-pan', el); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    });
    $$('[data-janela]', el).forEach((li) => {
      const ab = () => janela(Number(li.dataset.janela));
      li.addEventListener('click', ab);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') ab(); });
    });
  }

  function linhaCaixa(s) {
    const idade = C.finalizada(s) ? R.temposPorEtapa(s).total : C.abertaHa(s);
    return `<li class="caixa__l ${s.situacao === 'em_analise' ? 'caixa__l--nova' : ''}" tabindex="0" data-janela="${s.id}">
      <span class="caixa__pre">${semaforo(s)}</span>
      <span class="caixa__de"><b>${esc(s.condutor)}</b><small>#${s.id} · ${esc(s.solicitante.nome)}</small></span>
      <span class="caixa__txt"><span class="caixa__as">${s.placas.map((p) => '<b class="placa">' + esc(p) + '</b>').join(' ') || 'sem placa'}</span>
        <span class="caixa__pv">${esc(s.proprietario || '—')} · ${s.documentos} documento(s)</span></span>
      <span class="caixa__sel"><span class="chips">${C.chipsCliente(s.clientes)}</span></span>
      <span class="caixa__sit">${C.chipSituacao(s)}<small>${s.responsavel ? esc(s.responsavel.replace(' (exemplo)', '')) : 'ninguém assumiu'}</small></span>
      <span class="caixa__dt"><span class="espera ${C.atrasada(s) ? 'espera--err' : ''}">${emTexto(idade)}</span>
        ${P.barraIdade(idade, s.previstoMin)}</span>
      <span class="caixa__ac"><button class="btn btn--pequeno btn--pri" onclick="event.stopPropagation()">${s.responsavel ? 'Abrir' : 'Assumir'}</button></span>
    </li>`;
  }

  function janela(id) {
    const s = D.SOLICITACOES.find((x) => x.id === id);
    const si = preAnalise(s);
    C.modal({
      titulo: '#' + s.id + ' · ' + s.condutor,
      sub: 'Terceiro · ' + C.fmtData(s.criadoEm, true) + ' · ' + esc(s.solicitante.email),
      larga: true,
      corpo: `
        <div class="det-topo">${C.chipSituacao(s)}<span class="chips">${C.chipsCliente(s.clientes)}</span>
          <span class="chip chip--contorno">${esc(s.prioridade.rotulo)}</span>
          <span class="chip chip--contorno">${esc(D.TIPOS_PESQUISA[s.tipoPesquisa])}</span></div>

        <h4 class="bloco-tit">${ic('rule')}Pré-análise automática ${C.etq('6.2')}</h4>
        <div class="sema sema--grande">${si.map((x) => `<div class="sema__s sema__s--${x.t}">${ic(x.ic)}
          <span>${esc(x.titulo)}<small>${esc(x.txt)}</small></span></div>`).join('')}</div>

        <div class="fichas">
          <div class="ficha"><h4>${ic('badge')}Condutor</h4><dl><dt>Nome</dt><dd>${esc(s.condutor)}</dd>
            <dt>CPF</dt><dd>${esc(s.cpf)}</dd></dl></div>
          <div class="ficha"><h4>${ic('local_shipping')}Veículo</h4><dl>
            ${s.placas.map((p, i) => `<dt>${i ? 'Carreta' : 'Cavalo'}</dt><dd class="placa">${esc(p)}</dd>`).join('') || '<dt>Placas</dt><dd class="mudo">—</dd>'}
            <dt>TAG</dt><dd class="mudo">não informada</dd></dl></div>
          <div class="ficha"><h4>${ic('business')}Proprietário</h4><dl><dt>Nome</dt><dd>${esc(s.proprietario || '—')}</dd>
            <dt>Tipo</dt><dd>${s.proprietario && s.proprietario.includes('Autônomo') ? 'Pessoa física' : 'Pessoa jurídica'}</dd></dl></div>
        </div>

        <h4 class="bloco-tit">${ic('travel_explore')}Pesquisa RDO</h4>
        ${s.rdoEm
          ? `<div class="alerta alerta--${s.rdoAprovado ? 'ok' : 'err'}">${ic(s.rdoAprovado ? 'check_circle' : 'block')}
              <span><strong>${s.rdoAprovado ? 'RDO aprovado' : 'Reprovado no RDO'}</strong>
              ${C.fmtData(s.rdoEm, true)} · ${esc(s.responsavel || '—')}${s.rdoObs ? '<br>' + esc(s.rdoObs) : ''}</span></div>`
          : `<div class="alerta alerta--warn">${ic('warning')}<span><strong>Ainda não pesquisado</strong>
              A decisão por cliente só abre depois desta etapa.</span></div>`}

        <h4 class="bloco-tit">${ic('verified_user')}Decisão por cliente</h4>
        <div class="clientes-dec">${s.clientes.map((c) => {
          const d = s.decisoes[c];
          return `<div class="cli"><div class="cli__nome">${C.chipCliente(c)}
            ${d ? C.chip(d.status === 'aprovado' ? 'ok' : 'err', d.status === 'aprovado' ? 'Aprovado' : 'Reprovado') : C.chip('neu', 'Sem decisão')}</div>
            ${d ? `<small class="mudo">${C.fmtData(d.em, true)}</small>`
              : `<div class="cli__botoes"><button class="btn btn--ok btn--pequeno" ${s.rdoAprovado ? '' : 'disabled'}>Aprovar</button>
                 <button class="btn btn--err btn--pequeno" ${s.rdoAprovado ? '' : 'disabled'}>Reprovar</button></div>`}
          </div>`;
        }).join('')}</div>

        <h4 class="bloco-tit">${ic('schedule')}Tempo ${C.etq('6.3')}</h4>
        <div class="bm-lista">
          ${P.barraMeta({ rotulo: 'Esperando ser assumida', valor: R.temposPorEtapa(s).esperaAssumir, meta: 30 })}
          ${P.barraMeta({ rotulo: 'Aberta há', valor: C.finalizada(s) ? R.temposPorEtapa(s).total : C.abertaHa(s), meta: s.previstoMin })}
        </div>`,
      pe: `<button class="btn" data-fechar>Fechar</button>
        <button class="btn btn--pri">${ic('person_add')}${s.responsavel ? 'Assumir de ' + esc(s.responsavel.replace(' (exemplo)', '')) : 'Assumir atendimento'}</button>`,
    });
  }

  /* ========================= USUÁRIOS ===================================== */
  function usuarios(el) {
    desenharUsuarios(el);
  }
  function desenharUsuarios(el) {
    el.innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Usuários ${C.etq('7.1')}</h2>
          <p class="mudo">Quem entra no Portal e o que cada um pode fazer</p></div>
        <div class="pcab__acoes"><button class="btn btn--pri">${ic('person_add')}Novo usuário</button></div>
      </div></section>

      <section class="cartao cartao--tabela">
        <div class="grade-caixa"><table class="grade">
          <thead><tr><th><span>Pessoa</span></th><th><span>Papel</span></th><th><span>Situação</span></th>
            <th><span>Último acesso</span></th><th class="dir"><span>Ações</span></th></tr></thead>
          <tbody>${D.LISTA_USUARIOS.map((u, i) => `<tr>
            <td class="c-nome"><span class="resp"><span class="avatar avatar--p">${esc(C.iniciais(u.nome))}</span>
              <span><span class="principal-txt">${esc(u.nome)}</span><span class="sub">${esc(u.email)}</span></span></span></td>
            <td>${C.chip(u.papel === 'admin' ? 'info' : u.papel.startsWith('responsavel') ? 'neu' : 'contorno', D.PAPEIS_ROTULO[u.papel])}</td>
            <td>${u.ativo ? C.chip('ok', 'Ativo', 'check') : C.chip('neu', 'Inativo', 'close')}</td>
            <td class="nw mudo">${C.fmtData(u.ultimo, true)}</td>
            <td class="dir nw"><button class="btn btn--pequeno" data-editar="${i}">${ic('edit')}Editar</button>
              <button class="btn btn--pequeno btn--err" data-excluir="${i}">${ic('delete')}Excluir</button></td>
          </tr>`).join('')}</tbody>
        </table></div>
      </section>
      <p class="nota">${ic('info')} Criar e modificar usuário continua restrito a quem já pode hoje.
        O desenho é o mesmo para todos; o que muda é só o que cada papel enxerga.</p>`;

    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => editar(D.LISTA_USUARIOS[b.dataset.editar])));
    $$('[data-excluir]', el).forEach((b) => b.addEventListener('click', () => excluir(D.LISTA_USUARIOS[b.dataset.excluir])));
  }

  function editar(u) {
    C.gaveta({
      titulo: 'Editar usuário',
      sub: esc(u.email),
      corpo: `
        <div class="secao-f">
          <label class="campo"><span>Nome</span><input value="${esc(u.nome)}"></label>
          <label class="campo"><span>E-mail</span><input value="${esc(u.email)}" type="email"></label>
        </div>
        <div class="secao-f"><h3>Papel</h3>
          <p class="mudo" style="font-size:.88rem">O papel decide quais formulários a pessoa preenche e quais painéis ela acompanha.</p>
          <div class="atalhos">${Object.entries(D.PAPEIS_ROTULO).filter(([k]) => k !== 'solicitante')
            .map(([k, r]) => `<button type="button" class="chipf" aria-pressed="${u.papel === k}">${esc(r)}</button>`).join('')}</div>
        </div>
        <div class="secao-f"><h3>Situação</h3>
          <label class="radio"><input type="radio" name="sit" ${u.ativo ? 'checked' : ''}><span>Ativo — pode entrar</span></label>
          <label class="radio"><input type="radio" name="sit" ${u.ativo ? '' : 'checked'}><span>Inativo — não entra, mas o histórico fica</span></label>
        </div>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" data-fechar>Salvar</button>`,
    });
  }

  /** Confirmação NOMEADA: digitar o nome. Um confirm() se aceita por reflexo. */
  function excluir(u) {
    C.modal({
      titulo: 'Excluir ' + u.nome.replace(' (exemplo)', '') + '?',
      sub: 'Isto não tem desfazer.',
      corpo: `<div class="alerta alerta--err">${ic('warning')}<span><strong>O histórico de atendimento desta pessoa continua</strong>
          nos cadastros que ela conduziu — o nome segue aparecendo lá. O que se perde é o acesso.</span></div>
        <label class="campo"><span>Para confirmar, digite <b>${esc(u.nome.replace(' (exemplo)', ''))}</b></span>
          <input id="conf-nome" autocomplete="off"></label>
        <p class="mudo" style="font-size:.88rem">Considere deixar a pessoa <b>Inativa</b>: ela para de entrar e nada se perde.</p>`,
      pe: `<button class="btn" data-fechar>Cancelar</button>
        <button class="btn btn--err" id="btn-ex" disabled>${ic('delete')}Excluir definitivamente</button>`,
      aoAbrir: (m) => {
        const inp = $('#conf-nome', m), bt = $('#btn-ex', m);
        inp.addEventListener('input', () => {
          bt.disabled = inp.value.trim() !== u.nome.replace(' (exemplo)', '');
        });
        bt.addEventListener('click', () => { C.fecharCamada(); C.toast('Nada foi excluído: isto é um protótipo', 'info'); });
      },
    });
  }

  window.PAGINAS.painel = painel;
  window.PAGINAS.usuarios = usuarios;
})();
