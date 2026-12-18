/* ============================================================================
   5. CONTROLE DE PESQUISA (VALIDADE)
   Por motorista, veículo e carreta. Preparado para receber dado de robô/API
   sem sobrescrever às cegas. Não há robô nem integração aqui.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { $, $$ } = C;
  // Escapa e mostra datas AAAA-MM-DD vindas do "valor lido" como DD/MM/AAAA.
  const esc = (x) => C.esc(String(x == null ? '' : x).replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1'));
  const st = { tipo: 'todos', busca: '', cliente: '', situacao: null, ordem: { col: 'validade', dir: 'asc' } };
  let seq = 1060;

  const FONTES = {
    manual: { rot: 'Manual', icone: 'edit_note' },
    formulario: { rot: 'Formulário', icone: 'description' },
    robo: { rot: 'Robô', icone: 'smart_toy' },
    api: { rot: 'API', icone: 'api' },
  };
  const TIPO = { motorista: ['Motorista', 'person'], veiculo: ['Veículo', 'local_shipping'], carreta: ['Carreta', 'rv_hookup'] };

  function itens() {
    return D.PESQUISAS.filter((p) => {
      const s = C.statusPesquisa(p);
      if (st.tipo !== 'todos' && p.tipo !== st.tipo) return false;
      if (st.cliente && p.cliente !== st.cliente) return false;
      if (st.situacao && s.chave !== st.situacao) return false;
      const q = st.busca.trim().toLowerCase();
      if (q && ![p.item, p.cpf, p.cliente].filter(Boolean).some((v) => v.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => {
      const k = st.ordem.col;
      const v = (p) => (k === 'validade' ? (p.validade || (C.statusPesquisa(p).chave === 'sem' ? '0000' : '9999')) : k === 'item' ? p.item : k === 'ultima' ? p.ultima || '' : C.statusPesquisa(p).ordem);
      const x = v(a), y = v(b);
      return (x < y ? -1 : x > y ? 1 : 0) * (st.ordem.dir === 'asc' ? 1 : -1);
    });
  }

  function th(col, rot) {
    const at = st.ordem.col === col;
    return `<th ${at ? `aria-sort="${st.ordem.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button data-ord="${col}">${esc(rot)}<span class="ord">${ic(at ? (st.ordem.dir === 'asc' ? 'arrow_up' : 'arrow_down') : 'swap_vert', 'p')}</span></button></th>`;
  }

  function desenhar(el) {
    const todos = D.PESQUISAS.filter((p) => st.tipo === 'todos' || p.tipo === st.tipo);
    const cont = (ch) => todos.filter((p) => C.statusPesquisa(p).chave === ch).length;
    const vence = todos.filter((p) => C.statusPesquisa(p).chave === 'vence');
    const faixa = (n) => vence.filter((p) => C.statusPesquisa(p).faixa <= n).length;
    const k = (ch, rot, val, apoio, tom, icone) => `<button class="kpi ${tom ? 'kpi--' + tom : ''}" data-sit="${ch}" aria-pressed="${st.situacao === ch}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(icone)}${rot}</span><span class="kpi__val">${val}</span><span class="kpi__apoio">${apoio}</span></button>`;
    const lst = itens();
    const conflitos = D.PESQUISAS.filter((p) => p.conflito).length;

    el.innerHTML = `
      <section class="kpis kpis--5" aria-label="Indicadores de validade">
        ${k('vigente', 'Vigentes', cont('vigente'), 'mais de 30 dias de validade', '', 'check_circle')}
        ${k('vence', 'Vencem em 30 dias', vence.length, `${faixa(7)} em 7 · ${faixa(15)} em 15 · ${faixa(30)} em 30 dias`, vence.length ? 'warn' : '', 'schedule')}
        ${k('vencida', 'Vencidas', cont('vencida'), 'precisam de renovação', cont('vencida') ? 'err' : '', 'error')}
        ${k('sem', 'Sem pesquisa', cont('sem'), 'cadastro sem pesquisa registrada', '', 'help')}
        ${k('renovacao', 'Em renovação', cont('renovacao'), 'solicitação de renovação aberta', '', 'sync')}
      </section>
      ${conflitos ? `<div class="alerta alerta--warn">${ic('smart_toy')}<div><strong>${conflitos} valor lido por robô diferente do gravado</strong>Não foi aplicado. Confira em “Origem do dado” e escolha qual vale. ${C.etq('5.2')}</div><button class="btn" data-origem="${D.PESQUISAS.find((p) => p.conflito).id}" style="margin-left:auto">Conferir</button></div>` : ''}
      <div class="abas" role="tablist" aria-label="Tipo">
        ${[['todos', 'Todos'], ['motorista', 'Motoristas'], ['veiculo', 'Veículos'], ['carreta', 'Carretas']].map(([k2, r]) => `<button role="tab" aria-selected="${st.tipo === k2}" data-tipo="${k2}">${r}<span class="cont">${D.PESQUISAS.filter((p) => k2 === 'todos' || p.tipo === k2).length}</span></button>`).join('')}
      </div>
      <div class="ferramentas">
        <div class="busca">${ic('search')}<label class="sr" for="p-busca">Buscar</label><input id="p-busca" type="search" placeholder="Motorista, placa ou cliente" value="${esc(st.busca)}"></div>
        <label class="sr" for="p-cli">Cliente</label>
        <select id="p-cli" class="btn"><option value="">Todos os clientes</option>${['MERCADO LIVRE', 'SHOPEE', 'AMAZON'].map((c) => `<option ${st.cliente === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        ${st.situacao || st.cliente || st.busca ? `<button class="btn btn--fantasma" id="p-limpar">${ic('close')}Limpar</button>` : ''}
        ${C.etq('5.1')}
        <div class="direita">
          <span class="mudo" style="font-size:.84rem">${ic('info', 'p')} Validade padrão: 12 meses (a validar)</span>
          <button class="btn" id="p-exportar">${ic('download')}Exportar</button>
        </div>
      </div>
      <div class="grade-caixa">
        ${lst.length ? `<table class="grade" aria-label="Validade da pesquisa">
          <thead><tr>${th('item', 'Motorista / placa')}<th><span>Tipo</span></th><th class="grade-esconde-movel"><span>Cliente</span></th>${th('ultima', 'Última pesquisa')}${th('validade', 'Validade')}${th('situacao', 'Situação')}<th class="grade-esconde-movel"><span>Origem ${C.etq('5.2')}</span></th><th><span>Ações ${C.etq('5.3')}</span></th></tr></thead>
          <tbody>${lst.map((p) => {
            const s = C.statusPesquisa(p);
            const f = p.origem ? FONTES[p.origem.fonte] : null;
            const podeRenovar = ['vencida', 'vence', 'sem'].includes(s.chave);
            return `<tr>
              <td><span class="principal-txt ${p.tipo !== 'motorista' ? 'placa' : ''}">${esc(p.item)}</span>${p.cpf ? `<span class="sub">CPF ${esc(p.cpf)}</span>` : ''}</td>
              <td>${ic(TIPO[p.tipo][1], 'p')} ${TIPO[p.tipo][0]}</td>
              <td class="grade-esconde-movel">${p.cliente ? C.chip('neu', p.cliente) : '<span class="mudo">—</span>'}</td>
              <td class="num">${C.fmtData(p.ultima)}</td>
              <td class="num">${C.fmtData(p.validade)}</td>
              <td>${C.chip(s.tom, s.rotulo)}${p.emRenovacao ? `<span class="sub"><a href="#/analise/${esc(p.emRenovacao)}">${esc(p.emRenovacao)}</a></span>` : ''}</td>
              <td class="grade-esconde-movel">${f ? `<button class="btn btn--fantasma" data-origem="${p.id}" style="min-height:32px;padding:0 8px">${ic(f.icone, 'p')}${f.rot}${p.conflito ? ' ' + C.chip('warn', 'Conferir') : ''}</button>` : '<span class="mudo">—</span>'}</td>
              <td>${podeRenovar ? `<button class="btn" data-renovar="${p.id}" style="min-height:34px">${ic('sync')}Abrir renovação</button>` : p.origem ? `<button class="btn btn--fantasma" data-origem="${p.id}" style="min-height:34px">${ic('history')}Histórico</button>` : ''}</td>
            </tr>`;
          }).join('')}</tbody></table>` : C.estado('vazio', 'Nada nesta combinação', 'Nenhum motorista, veículo ou carreta com essa situação. Limpe os filtros para ver todos.', '<button class="btn" id="p-limpar2">Limpar filtros</button>')}
      </div>
      <section class="duas-col">
        <div class="cartao">
          <div class="cartao__cab"><h2>${ic('notifications')} Aviso automático de vencimento ${C.etq('5.4')}</h2></div>
          <p class="mudo" style="margin-bottom:10px">Prévia do resumo diário que o Power Automate poderia mandar (e-mail ou Teams):</p>
          <ul class="lista-simples">
            ${[7, 15, 30].map((n) => `<li>${C.chip(n === 7 ? 'err' : 'warn', 'até ' + n + ' dias')}<span>${D.PESQUISAS.filter((p) => { const s = C.statusPesquisa(p); return s.chave === 'vence' && s.faixa === n; }).map((p) => esc(p.item)).join(', ') || '<span class="mudo">nenhuma</span>'}</span></li>`).join('')}
            <li>${C.chip('err', 'vencidas')}<span>${D.PESQUISAS.filter((p) => C.statusPesquisa(p).chave === 'vencida').map((p) => esc(p.item)).join(', ')}</span></li>
          </ul>
        </div>
        <div class="cartao">
          <div class="cartao__cab"><h2>${ic('smart_toy')} Preparado para robôs e APIs</h2></div>
          <ul class="lista-simples" style="font-size:.92rem">
            <li>${ic('label')}<span>Cada validade guarda <b>origem</b> (manual, formulário, robô, API), <b>quem</b> e <b>quando</b> atualizou e o <b>valor lido</b>.</span></li>
            <li>${ic('history')}<span>Toda mudança vira uma linha de <b>histórico</b>; nada é apagado.</span></li>
            <li>${ic('warning')}<span>Valor de fora <b>diferente</b> do gravado não sobrescreve: fica <b>aguardando confirmação</b> de uma pessoa.</span></li>
            <li>${ic('api')}<span>Robôs e APIs entram depois, pela mesma porta. Nada construído agora.</span></li>
          </ul>
        </div>
      </section>`;

    $$('[data-sit]', el).forEach((b) => b.addEventListener('click', () => { st.situacao = st.situacao === b.dataset.sit ? null : b.dataset.sit; desenhar(el); }));
    $$('[data-tipo]', el).forEach((b) => b.addEventListener('click', () => { st.tipo = b.dataset.tipo; desenhar(el); }));
    const bb = $('#p-busca', el);
    bb.addEventListener('input', () => { st.busca = bb.value; const p = bb.selectionStart; desenhar(el); const n = $('#p-busca', el); n.focus(); n.setSelectionRange(p, p); });
    $('#p-cli', el).addEventListener('change', (e) => { st.cliente = e.target.value; desenhar(el); });
    [$('#p-limpar', el), $('#p-limpar2', el)].filter(Boolean).forEach((b) => b.addEventListener('click', () => { st.busca = ''; st.cliente = ''; st.situacao = null; desenhar(el); }));
    $$('[data-ord]', el).forEach((b) => b.addEventListener('click', () => { const c = b.dataset.ord; st.ordem = st.ordem.col === c ? { col: c, dir: st.ordem.dir === 'asc' ? 'desc' : 'asc' } : { col: c, dir: 'asc' }; desenhar(el); }));
    $$('[data-origem]', el).forEach((b) => b.addEventListener('click', () => origem(D.PESQUISAS.find((p) => p.id === b.dataset.origem), el)));
    $$('[data-renovar]', el).forEach((b) => b.addEventListener('click', () => {
      const p = D.PESQUISAS.find((x) => x.id === b.dataset.renovar);
      C.modal({
        titulo: 'Abrir renovação de pesquisa',
        sub: 'Usa o fluxo que já existe: tipo de pesquisa “renovação”, alvo ' + TIPO[p.tipo][0].toLowerCase() + '.',
        corpo: `<div class="ficha"><dl><dt>Alvo</dt><dd>${esc(p.item)}</dd><dt>Situação</dt><dd>${C.chip(C.statusPesquisa(p).tom, C.statusPesquisa(p).rotulo)}</dd><dt>Cliente</dt><dd>${esc(p.cliente || '—')}</dd></dl></div>
          <label class="campo"><span>Observação para quem vai pesquisar</span><textarea placeholder="Opcional"></textarea></label>`,
        pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="r-ok">${ic('sync')}Abrir renovação</button>`,
        aoAbrir(m) {
          $('#r-ok', m).addEventListener('click', () => {
            p.emRenovacao = 'T-' + seq++;
            p.origem = p.origem || { fonte: 'formulario', historico: [] };
            p.origem.historico = [{ em: new Date(D.HOJE.getTime()).toISOString(), por: 'Você (exemplo)', fonte: 'formulario', valor: 'Renovação ' + p.emRenovacao, acao: 'Abriu renovação' }].concat(p.origem.historico || []);
            C.fecharCamada(); C.toast('Renovação ' + p.emRenovacao + ' aberta. Ela entra na Caixa de entrada.', 'sync'); desenhar(el);
          });
        },
      });
    }));
    $('#p-exportar', el).addEventListener('click', () => {
      const L = [['Item', 'Tipo', 'CPF (mascarado)', 'Cliente', 'Última pesquisa', 'Validade', 'Situação', 'Origem']];
      lst.forEach((p) => L.push([p.item, TIPO[p.tipo][0], p.cpf || '', p.cliente || '', p.ultima || '', p.validade || '', C.statusPesquisa(p).rotulo, p.origem ? FONTES[p.origem.fonte].rot : '']));
      C.baixar('validade-pesquisa-exemplo.csv', C.csv(L), 'text/csv;charset=utf-8');
      C.toast(lst.length + ' linha(s) exportadas (dados fictícios)', 'download');
    });
  }

  function origem(p, el) {
    const o = p.origem;
    const f = FONTES[o.fonte];
    const hist = o.historico && o.historico.length ? o.historico : [{ em: o.em, por: o.por, fonte: o.fonte, valor: o.valorLido, acao: 'Registro atual' }];
    const g = C.gaveta({
      titulo: 'Origem do dado',
      sub: esc(p.item) + ' · ' + TIPO[p.tipo][0] + (p.cliente ? ' · ' + esc(p.cliente) : ''),
      larga: true,
      corpo: `
        ${p.conflito ? `<div class="alerta alerta--warn">${ic('warning')}<div><strong>O robô leu um valor diferente do gravado</strong>Gravado: validade ${C.fmtData(p.validade)}. Lido pelo robô: ${esc(o.valorLido)}. Nada foi alterado até alguém confirmar.</div></div>` : ''}
        <dl class="origem">
          <div class="origem__item"><dt>Origem</dt><dd>${ic(f.icone, 'p')} ${f.rot}</dd></div>
          <div class="origem__item"><dt>Atualizado por</dt><dd>${esc(o.por || '—')}</dd></div>
          <div class="origem__item"><dt>Atualizado em</dt><dd>${C.fmtData(o.em, true)}</dd></div>
          <div class="origem__item"><dt>Valor lido</dt><dd>${esc(o.valorLido || '—')}</dd></div>
        </dl>
        ${p.conflito ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn--pri" id="o-aceitar">${ic('check')}Aceitar o valor do robô</button><button class="btn" id="o-manter">${ic('undo')}Manter o valor gravado</button></div>` : ''}
        <section class="bloco"><h3>${ic('history')}Histórico</h3>
          <ol class="tempo">${hist.map((h, i) => `<li class="${i === 0 && p.conflito ? 'atual' : 'feito'}"><span class="tempo__p">${ic(FONTES[h.fonte] ? FONTES[h.fonte].icone : 'check')}</span><div><div class="tempo__t">${esc(h.acao)}</div><div class="tempo__m">${esc(h.valor)} · ${esc(h.por)} · ${C.fmtData(h.em, true)}</div></div></li>`).join('')}</ol>
        </section>
        <section class="bloco"><h3>${ic('description')}Modelo proposto (para validar, nada criado)</h3>
          <div class="grade-caixa" style="max-height:none;min-height:0"><table class="grade" style="font-size:.88rem"><thead><tr><th><span>Campo</span></th><th><span>Para quê</span></th></tr></thead><tbody>
            ${[['alvo_tipo, alvo_id', 'motorista (condutores), veículo ou carreta (veiculos): IDs estáveis'], ['cliente', 'operação/gerenciadora (cfg_operacoes)'], ['realizada_em, valida_ate, resultado', 'o que importa para o vencimento'], ['solicitacao_id', 'de qual solicitação veio (RDO)'], ['origem', 'manual | formulario | robo | api'], ['atualizado_por, atualizado_em, valor_lido', 'rastro do último valor'], ['pendente_confirmacao', 'valor de fora diferente do gravado'], ['pesquisas_historico', 'uma linha por mudança, só inclusão']].map(([a, b]) => `<tr style="cursor:default"><td><code>${a}</code></td><td>${b}</td></tr>`).join('')}
          </tbody></table></div>
        </section>`,
      pe: `<span class="mudo" style="font-size:.84rem;align-self:center">Robô e API ainda não existem.</span><button class="btn btn--pri" data-fechar>Fechar</button>`,
    });
    const resolver = (aceitar) => {
      const valor = o.valorLido;
      o.historico.unshift({ em: new Date(D.HOJE.getTime()).toISOString(), por: 'Você (exemplo)', fonte: 'manual', valor: aceitar ? valor : 'Validade ' + p.validade, acao: aceitar ? 'Confirmou o valor do robô' : 'Manteve o valor gravado e descartou a leitura' });
      if (aceitar) p.validade = valor.replace('Validade ', '');
      p.conflito = false;
      C.fecharCamada(); C.toast(aceitar ? 'Valor do robô aplicado, com histórico.' : 'Valor gravado mantido. A leitura ficou no histórico.', 'check_circle'); desenhar(el);
    };
    const a = $('#o-aceitar', g); if (a) a.addEventListener('click', () => resolver(true));
    const m = $('#o-manter', g); if (m) m.addEventListener('click', () => resolver(false));
  }

  window.PAGINAS.pesquisa = (el) => desenhar(el);
})();
