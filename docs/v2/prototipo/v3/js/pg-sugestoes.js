/* ============================================================================
   6. SUGESTÕES DE MELHORIA — aceitar / ajustar / descartar + comentário.
   Grava no localStorage deste navegador e exporta em JSON para a próxima rodada.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const { esc, $, $$ } = C;
  const st = { origem: 'todas', voto: 'todas', busca: '' };
  const VOTOS = { aceitar: ['ok', 'Aceitar', 'check'], ajustar: ['warn', 'Ajustar', 'edit'], descartar: ['neu', 'Descartar', 'close'] };
  const ROTA = { entrada: 'Caixa de entrada', analise: 'Todos numa tela', 'forms-terceiro': 'Forms · Terceiro', 'forms-agregado': 'Forms · Agregado', 'forms-candidato': 'Forms · Candidato', pesquisa: 'Controle de pesquisa', treinamentos: 'Treinamentos', minhas: 'Minhas solicitações', sugestoes: 'Fora das telas (código e docs)' };

  const DECISOES = [
    ['D8', 'Detalhe em janela flutuante (decidido na V3)', 'Você decidiu: o detalhe NÃO fica ao lado da lista; abre numa janela flutuante, em todas as telas. A S11 fica descartada e não liga nem em "Todas".'],
    ['D9', 'Seções do menu (parcial)', 'Você decidiu: seção Forms com Terceiro, Agregado e Candidato separados, cada um com a sua caixa; a Blacklist sai da Análise e fica em seção própria. Falta decidir como agrupar o resto (Relatórios, Treinamentos, Controle de pesquisa).'],
    ['D1', 'Quem o controle de treinamento cobre', 'Suposto: motoristas cadastrados E internos, com campo "tipo de pessoa". Internos exigem um cadastro de pessoa que hoje não existe.'],
    ['D2', 'Regra de validade da pesquisa (revista na V2)', 'Validade POR GERENCIADORA, não por cliente (você confirmou: Mercado Livre usa a Brasil Risk). Você confirmou também que a validade virá da API de cada GR: enquanto a integração não existir, o campo fica em branco, sem calcular por prazo. Continua suposto: "vence em breve" = 30 dias, com avisos em 30/15/7, e Shopee e Amazon na OpenTech.'],
    ['D3', 'De onde vêm os dados (revista na V2)', 'Você confirmou: Frota por um robô novo, Agregado por robô, Terceiro pelas solicitações do Forms que já existem. Suposto: robô grava pela mesma porta com origem própria; valor diferente do gravado fica aguardando confirmação.'],
    ['D7', 'Renovação de pesquisa (nova na V2)', 'Você confirmou: a renovação é feita dentro da GR. A tela só lista as datas e aponta o que vai vencer; não abre solicitação nem Forms.'],
    ['D4', 'O que cada papel enxerga', 'Suposto: responsável e admin veem Entrada, Análise, Pesquisa, Treinamentos, Relatórios e Blacklist; solicitante vê Minhas solicitações e Nova solicitação; admin vê também Administração.'],
    ['D5', '"Pedir correção" é estado novo no fluxo', 'Suposto: é uma pausa fora das situações atuais (não muda aprovar/reprovar). Precisa do seu OK por mexer no fluxo.'],
    ['D6', 'Uma tela de Análise para os três módulos', 'Suposto: Terceiro, Agregado e Candidato na mesma tela, com abas; o Terceiro mantém a decisão por cliente.'],
  ];

  const votos = () => C.PREF.ler('votos', {});
  function gravar(id, campo, valor) {
    const v = votos();
    v[id] = Object.assign({ voto: null, comentario: '' }, v[id], { [campo]: valor, em: new Date().toISOString() });
    C.PREF.gravar('votos', v);
  }

  function desenhar(el, alvo) {
    const v = votos();
    const L = window.SUGESTOES.filter((s) => {
      if (st.origem !== 'todas' && s.origem !== st.origem) return false;
      const mv = (v[s.id] || {}).voto || null;
      if (st.voto === 'sem' && mv) return false;
      if (!['todas', 'sem'].includes(st.voto) && mv !== st.voto) return false;
      const q = st.busca.toLowerCase();
      if (q && ![s.id, s.titulo, s.oque].some((x) => x.toLowerCase().includes(q))) return false;
      return true;
    });
    const n = (k) => window.SUGESTOES.filter((s) => (v[s.id] || {}).voto === k).length;
    const total = window.SUGESTOES.length;

    el.innerHTML = `
      <section class="kpis kpis--5" aria-label="Resumo das sugestões">
        <div class="kpi"><span class="kpi__rot">${ic('lightbulb')}Sugestões</span><span class="kpi__val">${total}</span><span class="kpi__apoio">${window.SUGESTOES.filter((s) => s.origem === 'pedido').length} pedidas · ${window.SUGESTOES.filter((s) => s.origem === 'achado').length} achadas no código</span></div>
        <div class="kpi"><span class="kpi__rot">${ic('check')}Aceitas</span><span class="kpi__val">${n('aceitar')}</span><span class="kpi__apoio">entram no plano</span></div>
        <div class="kpi"><span class="kpi__rot">${ic('edit')}Ajustar</span><span class="kpi__val">${n('ajustar')}</span><span class="kpi__apoio">voltam na próxima versão</span></div>
        <div class="kpi"><span class="kpi__rot">${ic('close')}Descartadas</span><span class="kpi__val">${n('descartar')}</span><span class="kpi__apoio">saem do escopo</span></div>
        <div class="kpi"><span class="kpi__rot">${ic('help')}Sem marcação</span><span class="kpi__val">${total - n('aceitar') - n('ajustar') - n('descartar')}</span><span class="kpi__apoio">a avaliar</span></div>
      </section>

      <details class="cartao" open>
        <summary style="cursor:pointer;font-weight:700">Decisões para validar (V1, revistas na V2)</summary>
        <ul class="lista-simples" style="margin-top:8px">${DECISOES.map(([id, t, x]) => `<li style="align-items:flex-start"><span class="chip chip--info">${id}</span><span><b>${esc(t)}</b><br><span class="mudo">${esc(x)}</span></span></li>`).join('')}</ul>
      </details>

      <div class="ferramentas">
        <div class="busca">${ic('search')}<label class="sr" for="s-busca">Buscar sugestão</label><input id="s-busca" type="search" placeholder="Buscar (ex.: S14, duplicidade)" value="${esc(st.busca)}"></div>
        <div class="seg" role="group" aria-label="Origem">${[['todas', 'Todas'], ['pedido', 'Pedidas por você'], ['achado', 'Achadas no código']].map(([k, r]) => `<button data-o="${k}" aria-pressed="${st.origem === k}">${r}</button>`).join('')}</div>
        <div class="seg" role="group" aria-label="Marcação">${[['todas', 'Todas'], ['sem', 'Sem marcação'], ['aceitar', 'Aceitas'], ['ajustar', 'Ajustar'], ['descartar', 'Descartadas']].map(([k, r]) => `<button data-v="${k}" aria-pressed="${st.voto === k}">${r}</button>`).join('')}</div>
        <div class="direita">
          <button class="btn" id="s-limpar">${ic('undo')}Limpar marcações</button>
          <button class="btn btn--pri" id="s-exportar">${ic('download')}Exportar JSON</button>
        </div>
      </div>
      <div class="alerta alerta--info">${ic('tune')}<div><strong>V2: só S1 a S10 ligadas, para ver o efeito aos poucos</strong>As telas de pesquisa (S28 a S30, S39, S40) também ficam ligadas, porque são a revisão que você pediu. Cada sugestão desligada volta ao comportamento de hoje ou some, quando não existe hoje. Ligue uma a uma aqui, ou troque para "Todas" na faixa do topo.</div></div>
      <p class="mudo" style="font-size:.86rem">Esforço: P até 1 dia · M de 2 a 5 dias · G mais de 1 semana. As marcações ficam neste navegador; exporte o JSON e me envie para a V2.</p>

      <div class="sug-lista">${L.length ? L.map((s) => {
        const mv = v[s.id] || {};
        return `<article class="cartao sug ${s.descartada ? 'sug--descartada' : ''} ${mv.voto ? 'sug--' + ({ aceitar: 'aceita', ajustar: 'ajustar', descartar: 'descartada' }[mv.voto]) : ''}" id="sug-${s.id}" aria-labelledby="t-${s.id}">
          <div class="sug__id">${s.id}<small>${s.origem === 'pedido' ? 'pedida' : 'achada'}</small></div>
          <div>
            <h3 id="t-${s.id}">${esc(s.titulo)}</h3>
            ${s.descartada ? `<div class="alerta alerta--warn" style="margin-bottom:8px">${ic('close')}<div><strong>Descartada</strong>${esc(s.descartada)}</div></div>` : ''}
            <p class="sug__txt">${esc(s.oque)}</p>
            <div class="sug__meta">
              ${C.chip('info', 'Esforço ' + s.esforco)}
              ${/^BUG/.test(s.oque) ? C.chip('err', 'Bug em produção', 'error') : ''}
              ${/^Sim/.test(s.producao) ? C.chip('warn', 'Mexe em produção', 'warning') : C.chip('ok', 'Sem mudança em produção', 'check')}
            </div>
            <div class="ficha" style="border:0;padding:8px 0 0"><dl>
              <dt>Ganho</dt><dd style="font-weight:500">${esc(s.ganho)}</dd>
              <dt>Risco</dt><dd style="font-weight:500">${esc(s.risco)}</dd>
              <dt>Produção</dt><dd style="font-weight:500">${esc(s.producao)}</dd>
            </dl></div>
            <p class="sug__onde">${C.BASE.includes(s.id) || C.SEMPRE.includes(s.id) ? `<span class="sug-ligada">${C.chip('ok', 'Ligada: base desta versão', 'check')}</span>` : `<button class="btn sug-ligada" data-ligar="${s.id}" aria-pressed="${C.on(s.id)}" style="min-height:30px">${ic(C.on(s.id) ? 'check' : 'close', 'p')}${C.on(s.id) ? 'Ligada no protótipo' : 'Desligada no protótipo'}</button>`} · Onde: <a href="#/${s.rota}">${esc(ROTA[s.rota] || s.rota)}</a>${s.etiquetas.length ? ' · etiquetas ' + s.etiquetas.map((e) => `<span class="etq" style="cursor:default">[${e}]</span>`).join(' ') : ''}</p>
          </div>
          <div class="sug__voto">
            <div class="seg" role="group" aria-label="Marcar ${s.id}">${Object.entries(VOTOS).map(([k, [, r, i]]) => `<button data-voto="${k}" data-id="${s.id}" aria-pressed="${mv.voto === k}">${ic(i, 'p')}${r}</button>`).join('')}</div>
            <label class="campo"><span>Comentário</span><textarea data-com="${s.id}" placeholder="Ex.: no ${s.etiquetas[0] || s.id} quero…">${esc(mv.comentario || '')}</textarea></label>
            <small class="mudo" data-salvo="${s.id}" aria-live="polite">${mv.em ? 'Salvo neste navegador' : ''}</small>
          </div>
        </article>`;
      }).join('') : C.estado('vazio', 'Nenhuma sugestão neste filtro', 'Troque o filtro de origem ou de marcação.')}</div>`;

    $$('[data-o]', el).forEach((b) => b.addEventListener('click', () => { st.origem = b.dataset.o; desenhar(el); }));
    $$('[data-v]', el).forEach((b) => b.addEventListener('click', () => { st.voto = b.dataset.v; desenhar(el); }));
    const sb = $('#s-busca', el);
    sb.addEventListener('input', () => { st.busca = sb.value; const p = sb.selectionStart; desenhar(el); const n = $('#s-busca', el); n.focus(); n.setSelectionRange(p, p); });
    $$('[data-voto]', el).forEach((b) => b.addEventListener('click', () => {
      const atual = (votos()[b.dataset.id] || {}).voto;
      gravar(b.dataset.id, 'voto', atual === b.dataset.voto ? null : b.dataset.voto);
      desenhar(el, b.dataset.id);
      const f = $(`[data-voto="${b.dataset.voto}"][data-id="${b.dataset.id}"]`, el); if (f) f.focus();
    }));
    $$('[data-ligar]', el).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.ligar;
      const atual = C.ligadas();
      const lista = (atual ? [...atual] : window.SUGESTOES.map((x) => x.id)).filter((x) => !C.BASE.includes(x) && !C.SEMPRE.includes(x));
      const nova = C.on(id) ? lista.filter((x) => x !== id) : lista.concat(id);
      C.definirSugestoes('personalizar', nova);
      C.toast(id + (C.on(id) ? ' ligada' : ' desligada') + ' no protótipo', 'tune');
    }));
    let tempo;
    $$('[data-com]', el).forEach((t) => t.addEventListener('input', () => {
      clearTimeout(tempo);
      tempo = setTimeout(() => { gravar(t.dataset.com, 'comentario', t.value); const s = $(`[data-salvo="${t.dataset.com}"]`, el); if (s) s.textContent = 'Salvo neste navegador'; }, 400);
    }));
    $('#s-exportar', el).addEventListener('click', () => {
      const vv = votos();
      const json = {
        prototipo: 'Cadastro V2', versao: 'v2', exportadoEm: new Date().toISOString(), modoSugestoes: C.modoSugestoes(),
        sugestoes: window.SUGESTOES.map((s) => ({ id: s.id, titulo: s.titulo, etiquetas: s.etiquetas, ligadaNoPrototipo: C.on(s.id), voto: (vv[s.id] || {}).voto || null, comentario: (vv[s.id] || {}).comentario || '' })),
      };
      C.baixar('cadastro-v2-sugestoes-v2.json', JSON.stringify(json, null, 2), 'application/json');
      C.toast('JSON exportado com ' + Object.keys(vv).length + ' marcação(ões)', 'download');
    });
    $('#s-limpar', el).addEventListener('click', () => {
      C.modal({
        titulo: 'Limpar todas as marcações?', sub: 'Apaga votos e comentários deste navegador. Exporte o JSON antes se quiser guardar.',
        corpo: '', pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--err" id="lp-ok">${ic('close')}Limpar marcações</button>`,
        aoAbrir(m) { $('#lp-ok', m).addEventListener('click', () => { C.PREF.gravar('votos', {}); C.fecharCamada(); C.toast('Marcações apagadas', 'undo'); desenhar(el); }); },
      });
    });
    if (alvo) {
      const a = $('#sug-' + alvo, el);
      if (a) { a.scrollIntoView({ block: 'center' }); a.style.boxShadow = 'inset 0 0 0 2px var(--c-primary)'; }
    }
  }

  window.PAGINAS.sugestoes = (el, params) => { if (params[0]) { st.origem = 'todas'; st.voto = 'todas'; st.busca = ''; } desenhar(el, params[0]); };
})();
