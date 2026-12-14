/* ============================================================================
   5. CONTROLE DE PESQUISA (VALIDADE) — V2
   Retorno da V1:
   - a validade é POR GERENCIADORA (GR), não por cliente: o cliente só diz
     quais GRs são exigidas (Mercado Livre → Brasil Risk);
   - três abas (Motoristas, Veículos, Carretas) e três colunas (Frota,
     Agregado, Terceiro), cada uma com a sua fonte de dado;
   - a renovação é feita DENTRO da GR: a tela só lista as datas e aponta o que
     vai vencer. Não abre solicitação nem Forms.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { $, $$ } = C;
  // Escapa e mostra datas AAAA-MM-DD como DD/MM/AAAA.
  const esc = (x) => C.esc(String(x == null ? '' : x).replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1'));
  const st = { tipo: 'motorista', visao: 'quadro', gr: '', vinculo: '', busca: '', situacao: null, ordem: { col: 'urgencia', dir: 'asc' } };

  const FONTES = {
    manual: { rot: 'Manual', icone: 'edit_note' },
    formulario: { rot: 'Forms', icone: 'description' },
    robo: { rot: 'Robô', icone: 'smart_toy' },
    api: { rot: 'API', icone: 'api' },
  };
  const TIPO = { motorista: ['Motoristas', 'person', 'Motorista'], veiculo: ['Veículos', 'local_shipping', 'Veículo'], carreta: ['Carretas', 'rv_hookup', 'Carreta'] };
  const VINC = ['frota', 'agregado', 'terceiro'];
  const RANK = { vencida: 0, vence: 1, sem: 2, vigente: 3 };
  const gr = (id) => D.GERENCIADORAS.find((g) => g.id === id);
  const grsVisiveis = () => D.GERENCIADORAS.filter((g) => !st.gr || g.id === st.gr);

  /** Pares item × GR (as GRs exigidas pelos clientes + as que já têm registro). */
  function pares(c) {
    const ids = new Set([...D.grsExigidas(c), ...Object.keys(c.gr)]);
    return grsVisiveis()
      .filter((g) => ids.has(g.id))
      .map((g) => {
        const r = c.gr[g.id] || null;
        const s = C.statusValidade(r ? r.validade : null, { rotuloSem: 'Sem dado' });
        return { c, g, r, s, exigida: D.grsExigidas(c).includes(g.id) };
      });
  }
  const chaveUrg = (p) => [RANK[p.s.chave], p.s.dias == null ? 0 : p.s.dias];
  const cmpUrg = (a, b) => { const x = chaveUrg(a), y = chaveUrg(b); return x[0] - y[0] || x[1] - y[1]; };
  const pior = (c) => pares(c).sort(cmpUrg)[0] || null;
  const proximo = (c) => pares(c).map((p) => p.r && p.r.validade).filter(Boolean).sort()[0] || null;

  /** Itens visíveis (tipo, busca, situação e, na grade, vínculo). */
  function itens(comVinculo) {
    const q = st.busca.trim().toLowerCase();
    return D.CONTROLE.filter((c) => {
      if (c.tipo !== st.tipo) return false;
      if (comVinculo && st.vinculo && c.vinculo !== st.vinculo) return false;
      const ps = pares(c);
      if (!ps.length) return false;
      if (st.situacao && !ps.some((p) => p.s.chave === st.situacao)) return false;
      if (q && ![c.item, c.cpf, ...c.clientes].filter(Boolean).some((v) => v.toLowerCase().includes(q))) return false;
      return true;
    });
  }
  const ordenarUrg = (l) => l.slice().sort((a, b) => cmpUrg(pior(a), pior(b)) || a.item.localeCompare(b.item));

  // ---- Peças -------------------------------------------------------------
  function seloGr(p) {
    const txt = p.s.chave === 'vigente' ? 'até ' + C.fmtData(p.r.validade) : p.s.rotulo;
    const ic2 = { vencida: 'error', vence: 'schedule', sem: 'help', vigente: 'check' }[p.s.chave];
    return `<button class="selo-gr chip chip--${p.s.tom}" data-origem="${p.c.id}|${p.g.id}" title="Origem do dado: ${esc(p.g.nome)}">${ic(ic2)}<b>${esc(p.g.sigla)}</b><span>${esc(txt)}</span>${p.r && p.r.conflito ? `<span class="selo-gr__conf" title="Robô leu valor diferente">${ic('smart_toy')}</span>` : ''}</button>`;
  }
  function chipFonte(v) {
    const V = D.VINCULOS[v];
    return V.fonte === 'robo'
      ? `<span class="chip chip--contorno">${ic('smart_toy')}${esc(V.fonteTxt)}</span>`
      : `<span class="chip chip--info">${ic('description')}${esc(V.fonteTxt)}</span>`;
  }
  const nomeItem = (c) => `<span class="principal-txt ${c.tipo !== 'motorista' ? 'placa' : ''}">${esc(c.item)}</span>`;

  function quadro(el) {
    const lst = itens(false);
    return `<div class="quadro" aria-label="Quadro por vínculo">${VINC.map((v) => {
      const col = ordenarUrg(lst.filter((c) => c.vinculo === v));
      const ps = col.flatMap(pares);
      const n = (ch) => ps.filter((p) => p.s.chave === ch).length;
      const V = D.VINCULOS[v];
      return `<section class="quadro__col" aria-labelledby="qc-${v}">
        <header class="quadro__cab">
          <div class="quadro__tit"><h2 id="qc-${v}">${esc(V.rotulo)}</h2><span class="cont">${col.length}</span></div>
          ${chipFonte(v)}
          <p class="quadro__resumo">${n('vencida') ? `<span class="t-err">${n('vencida')} vencida${n('vencida') > 1 ? 's' : ''}</span>` : '<span>0 vencidas</span>'} · <span class="${n('vence') ? 't-warn' : ''}">${n('vence')} vence${n('vence') === 1 ? '' : 'm'} em 30 dias</span> · <span>${n('sem')} sem dado</span></p>
        </header>
        ${col.length ? `<ul class="quadro__lista">${col.map((c) => {
          const pp = pior(c);
          return `<li class="quadro__item quadro__item--${pp ? pp.s.tom : 'neu'}">
            <div class="quadro__nome">${nomeItem(c)}${c.cpf ? `<span class="sub">CPF ${esc(c.cpf)}</span>` : ''}<span class="sub">${c.clientes.map((x) => esc(x.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()))).join(', ')}</span></div>
            <div class="quadro__selos">${pares(c).sort(cmpUrg).map(seloGr).join('')}</div>
          </li>`;
        }).join('')}</ul>` : C.estado('vazio', 'Nada nesta coluna', st.busca || st.situacao || st.gr ? 'Nenhum item com estes filtros.' : V.fonte === 'robo' ? 'Os dados chegam quando o robô for ligado.' : 'Nenhuma solicitação do Forms com RDO ainda.')}
      </section>`;
    }).join('')}</div>`;
  }

  function th(col, rot, extra) {
    const at = st.ordem.col === col;
    return `<th ${extra || ''} ${at ? `aria-sort="${st.ordem.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button data-ord="${col}">${rot}<span class="ord">${ic(at ? (st.ordem.dir === 'asc' ? 'arrow_up' : 'arrow_down') : 'swap_vert', 'p')}</span></button></th>`;
  }
  function grade() {
    const k = st.ordem.col;
    const val = (c) => (k === 'item' ? c.item : k === 'vinculo' ? VINC.indexOf(c.vinculo) : k === 'proximo' ? proximo(c) || '9999' : chaveUrg(pior(c))[0] * 10000 + chaveUrg(pior(c))[1]);
    const lst = itens(true).sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (st.ordem.dir === 'asc' ? 1 : -1); });
    const gs = grsVisiveis();
    const celGr = (c, g) => {
      const p = pares(c).find((x) => x.g.id === g.id);
      if (!p) return '<span class="mudo" title="Nenhum cliente deste item usa esta GR">não exigida</span>';
      return `<button class="cel-gr" data-origem="${c.id}|${g.id}"><span class="num">${p.r ? C.fmtData(p.r.validade) : '—'}</span>${C.chip(p.s.tom, p.s.rotulo)}${p.r && p.r.conflito ? ' ' + C.chip('warn', 'Conferir') : ''}</button>`;
    };
    return `
      <div class="ferramentas">
        <div class="seg" role="group" aria-label="Vínculo">${[['', 'Todos'], ...VINC.map((v) => [v, D.VINCULOS[v].rotulo])].map(([v, r]) => `<button data-vinc="${v}" aria-pressed="${st.vinculo === v}">${r}</button>`).join('')}</div>
      </div>
      <div class="grade-caixa">
        ${lst.length ? `<table class="grade" aria-label="Validade por gerenciadora">
          <thead><tr>${th('item', TIPO[st.tipo][2])}${th('vinculo', 'Vínculo', 'class="grade-esconde-movel"')}<th class="grade-esconde-movel"><span>Clientes</span></th>${gs.map((g) => `<th><span>${esc(g.nome)}</span></th>`).join('')}${th('proximo', 'Próximo vencimento')}</tr></thead>
          <tbody>${lst.map((c) => `<tr style="cursor:default">
            <td>${nomeItem(c)}${c.cpf ? `<span class="sub">CPF ${esc(c.cpf)}</span>` : ''}</td>
            <td class="grade-esconde-movel">${esc(D.VINCULOS[c.vinculo].rotulo)}<span class="sub">${ic(D.VINCULOS[c.vinculo].fonte === 'robo' ? 'smart_toy' : 'description', 'p')} ${D.VINCULOS[c.vinculo].fonte === 'robo' ? 'Robô' : 'Forms'}</span></td>
            <td class="grade-esconde-movel">${c.clientes.map((x) => C.chip('neu', x)).join(' ')}</td>
            ${gs.map((g) => `<td>${celGr(c, g)}</td>`).join('')}
            <td class="num">${C.fmtData(proximo(c))}</td>
          </tr>`).join('')}</tbody></table>` : C.estado('vazio', 'Nada nesta combinação', 'Nenhum item com estes filtros. Limpe os filtros para ver todos.', '<button class="btn" id="p-limpar2">Limpar filtros</button>')}
      </div>`;
  }

  function desenhar(el) {
    // KPIs contam pares item × GR do tipo atual (respeitam o filtro de GR).
    const doTipo = D.CONTROLE.filter((c) => c.tipo === st.tipo);
    const todos = doTipo.flatMap(pares);
    const de = (ch) => todos.filter((p) => p.s.chave === ch);
    const porGr = (l) => grsVisiveis().map((g) => `${g.sigla} ${l.filter((p) => p.g.id === g.id).length}`).join(' · ');
    const vence = de('vence');
    const faixa = (n) => vence.filter((p) => p.s.faixa <= n).length;
    const k = (ch, rot, l, apoio, tom, icone) => `<button class="kpi ${tom ? 'kpi--' + tom : ''}" data-sit="${ch}" aria-pressed="${st.situacao === ch}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(icone)}${rot}</span><span class="kpi__val">${l.length}</span><span class="kpi__apoio">${apoio}</span></button>`;
    const conflito = D.CONTROLE.flatMap((c) => Object.entries(c.gr).filter(([, r]) => r.conflito).map(([g]) => ({ c, g })))[0];

    el.innerHTML = `
      <div class="abas" role="tablist" aria-label="O que controlar">
        ${Object.entries(TIPO).map(([k2, [r, i]]) => `<button role="tab" aria-selected="${st.tipo === k2}" data-tipo="${k2}">${ic(i)}${r}<span class="cont">${D.CONTROLE.filter((c) => c.tipo === k2).length}</span></button>`).join('')}
        <span style="align-self:center;margin-left:6px">${C.etq('5.1')}</span>
      </div>
      <section class="kpis kpis--4" aria-label="Validade por gerenciadora (item × GR)">
        ${k('vigente', 'Vigentes', de('vigente'), porGr(de('vigente')), '', 'check_circle')}
        ${k('vence', 'Vencem em 30 dias', vence, `${faixa(7)} em 7 · ${faixa(15)} em 15 · ${faixa(30)} em 30 dias<br>${porGr(vence)}`, vence.length ? 'warn' : '', 'schedule')}
        ${k('vencida', 'Vencidas', de('vencida'), porGr(de('vencida')), de('vencida').length ? 'err' : '', 'error')}
        ${k('sem', 'Sem dado', de('sem'), 'exigida pelo cliente, à espera da API da GR · ' + porGr(de('sem')), '', 'help')}
      </section>
      <div class="alerta alerta--info">${ic('info')}<div><strong>A renovação é feita dentro de cada gerenciadora</strong>Esta tela só lista as datas e aponta o que vai vencer; o time renova lá dentro. ${C.etq('5.3')}</div></div>
      <div class="alerta" style="background:var(--c-track);color:var(--c-text2)">${ic('api')}<div><strong>A validade vem da API de cada gerenciadora ${C.etq('5.7')}</strong>A integração ainda não existe. Enquanto não existir, a data fica <b>em branco</b> ("sem dado") em vez de calculada por prazo: o sistema não inventa vencimento. Frota e Agregado também recebem dado por robô; no Terceiro, o que existe hoje é a data do RDO do Forms.</div></div>
      ${conflito ? `<div class="alerta alerta--warn">${ic('smart_toy')}<div><strong>1 valor lido por robô diferente do gravado</strong>${esc(conflito.c.item)} · ${esc(gr(conflito.g).nome)}. Não foi aplicado: confira e escolha qual vale. ${C.etq('5.2')}</div><button class="btn" data-origem="${conflito.c.id}|${conflito.g}" style="margin-left:auto">Conferir</button></div>` : ''}
      <div class="ferramentas">
        <div class="seg" role="group" aria-label="Visão">
          <button data-visao="quadro" aria-pressed="${st.visao === 'quadro'}">${ic('view_week')}Quadro</button>
          <button data-visao="grade" aria-pressed="${st.visao === 'grade'}">${ic('table_rows')}Grade</button>
        </div>
        ${C.etq('5.5')}
        <div class="busca">${ic('search')}<label class="sr" for="p-busca">Buscar</label><input id="p-busca" type="search" placeholder="${st.tipo === 'motorista' ? 'Nome, CPF ou cliente' : 'Placa ou cliente'}" value="${esc(st.busca)}"></div>
        <div class="seg" role="group" aria-label="Gerenciadora">${[['', 'Todas as GRs'], ...D.GERENCIADORAS.map((g) => [g.id, g.nome])].map(([g, r]) => `<button data-gr="${g}" aria-pressed="${st.gr === g}">${esc(r)}</button>`).join('')}</div>
        ${st.situacao || st.busca || st.gr || st.vinculo ? `<button class="btn btn--fantasma" id="p-limpar">${ic('close')}Limpar</button>` : ''}
        <div class="direita">
          <button class="btn" id="p-exportar">${ic('download')}Exportar</button>
        </div>
      </div>
      ${st.visao === 'quadro' ? quadro(el) : grade()}
      <section class="duas-col">
        <div class="cartao">
          <div class="cartao__cab"><h2>${ic('notifications')} Aviso diário por gerenciadora ${C.etq('5.4')}</h2></div>
          <p class="mudo" style="margin-bottom:10px">Prévia do resumo da manhã (e-mail ou Teams pelo Power Automate). Uma lista por GR, para o time renovar lá dentro:</p>
          ${D.GERENCIADORAS.map((g) => {
            const ps = D.CONTROLE.flatMap(pares).filter((p) => p.g.id === g.id);
            const lin = (rot, tom, f) => { const l = ps.filter(f); return l.length ? `<li>${C.chip(tom, rot)}<span>${l.sort(cmpUrg).map((p) => esc(p.c.item) + ' <span class="mudo">(' + esc(TIPO[p.c.tipo][2].toLowerCase()) + ')</span>').join(', ')}</span></li>` : ''; };
            return `<h3 class="aviso-gr">${esc(g.nome)}</h3><ul class="lista-simples">
              ${lin('vencidas', 'err', (p) => p.s.chave === 'vencida')}
              ${lin('até 7 dias', 'err', (p) => p.s.chave === 'vence' && p.s.faixa === 7)}
              ${lin('até 15 dias', 'warn', (p) => p.s.chave === 'vence' && p.s.faixa === 15)}
              ${lin('até 30 dias', 'warn', (p) => p.s.chave === 'vence' && p.s.faixa === 30)}
            </ul>`;
          }).join('')}
        </div>
        <div class="cartao">
          <div class="cartao__cab"><h2>${ic('hub')} Cliente → gerenciadora ${C.etq('5.6')}</h2></div>
          <p class="mudo" style="margin-bottom:10px">De onde sai "quais GRs cada item precisa". No sistema seria uma tabela pequena, editável pelo admin.</p>
          <ul class="lista-simples">
            ${D.GERENCIADORAS.map((g) => `<li>${ic('verified_user')}<span><b>${esc(g.nome)}</b> atende ${g.clientes.map((x) => C.chip('neu', x)).join(' ')}<br><span class="mudo">Validade: ${g.api ? 'pela API da GR' : 'API ainda não ligada, campo em branco'}</span></span>${g.confirmado ? C.chip('ok', 'Cliente confirmado') : C.chip('warn', 'Cliente a confirmar')}${C.chip(g.api ? 'ok' : 'neu', g.api ? 'API ligada' : 'API a ligar', 'api')}</li>`).join('')}
          </ul>
          <h3 class="aviso-gr">De onde vem cada coluna</h3>
          <ul class="lista-simples">
            ${VINC.map((v) => `<li>${ic(D.VINCULOS[v].fonte === 'robo' ? 'smart_toy' : 'description')}<span><b>${esc(D.VINCULOS[v].rotulo)}</b>: ${esc(D.VINCULOS[v].ajuda)}</span></li>`).join('')}
          </ul>
        </div>
      </section>`;

    $$('[data-sit]', el).forEach((b) => b.addEventListener('click', () => { st.situacao = st.situacao === b.dataset.sit ? null : b.dataset.sit; desenhar(el); }));
    $$('[data-tipo]', el).forEach((b) => b.addEventListener('click', () => { st.tipo = b.dataset.tipo; desenhar(el); }));
    $$('[data-visao]', el).forEach((b) => b.addEventListener('click', () => { st.visao = b.dataset.visao; desenhar(el); }));
    $$('[data-gr]', el).forEach((b) => b.addEventListener('click', () => { st.gr = b.dataset.gr; desenhar(el); }));
    $$('[data-vinc]', el).forEach((b) => b.addEventListener('click', () => { st.vinculo = b.dataset.vinc; desenhar(el); }));
    const bb = $('#p-busca', el);
    bb.addEventListener('input', () => { st.busca = bb.value; const p = bb.selectionStart; desenhar(el); const n = $('#p-busca', el); n.focus(); n.setSelectionRange(p, p); });
    [$('#p-limpar', el), $('#p-limpar2', el)].filter(Boolean).forEach((b) => b.addEventListener('click', () => { st.busca = ''; st.gr = ''; st.vinculo = ''; st.situacao = null; desenhar(el); }));
    $$('[data-ord]', el).forEach((b) => b.addEventListener('click', () => { const c = b.dataset.ord; st.ordem = st.ordem.col === c ? { col: c, dir: st.ordem.dir === 'asc' ? 'desc' : 'asc' } : { col: c, dir: 'asc' }; desenhar(el); }));
    $$('[data-origem]', el).forEach((b) => b.addEventListener('click', () => { const [id, g] = b.dataset.origem.split('|'); origem(D.CONTROLE.find((c) => c.id === id), g, el); }));
    $('#p-exportar', el).addEventListener('click', () => {
      const L = [['Item', 'Tipo', 'Vínculo', 'CPF (mascarado)', 'Gerenciadora', 'Realizada', 'Validade', 'Situação', 'Origem']];
      itens(st.visao === 'grade').forEach((c) => pares(c).forEach((p) => L.push([c.item, TIPO[c.tipo][2], D.VINCULOS[c.vinculo].rotulo, c.cpf || '', p.g.nome, p.r ? p.r.realizada : '', p.r ? p.r.validade : '', p.s.rotulo, p.r ? FONTES[p.r.fonte].rot : ''])));
      C.baixar('validade-pesquisa-por-gr-exemplo.csv', C.csv(L), 'text/csv;charset=utf-8');
      C.toast(L.length - 1 + ' linha(s) exportadas, uma por item e GR (dados fictícios)', 'download');
    });
  }

  function origem(c, gId, el) {
    const g = gr(gId);
    const r = c.gr[gId] || null;
    const V = D.VINCULOS[c.vinculo];
    const s = C.statusValidade(r ? r.validade : null, { rotuloSem: 'Sem dado' });
    const f = r ? FONTES[r.fonte] : null;
    const hist = r ? (r.historico && r.historico.length ? r.historico : [{ em: r.em, por: r.por, fonte: r.fonte, valor: 'Validade ' + r.validade, acao: 'Registro atual' }]) : [];
    const gv = C.gaveta({
      titulo: 'Origem do dado',
      sub: esc(c.item) + ' · ' + TIPO[c.tipo][2] + ' · ' + esc(V.rotulo) + ' · ' + esc(g.nome),
      larga: true,
      corpo: `
        ${r && r.conflito ? `<div class="alerta alerta--warn">${ic('warning')}<div><strong>O robô leu um valor diferente do gravado</strong>Gravado: validade ${C.fmtData(r.validade)}. Lido pelo robô: ${C.fmtData(r.lido)}. Nada foi alterado até alguém confirmar.</div></div>` : ''}
        ${!r ? `<div class="alerta alerta--info">${ic('info')}<div><strong>Sem dado da ${esc(g.nome)}</strong>O campo fica em branco de propósito: a validade vem da API da GR, que ainda não está ligada. ${V.fonte === 'robo' ? 'Enquanto isso, o robô de ' + esc(V.rotulo.toLowerCase()) + ' (também a ligar) pode trazer a data.' : 'Enquanto isso, a data do RDO do Forms é o que existe.'}</div></div>` : ''}
        <dl class="origem">
          <div class="origem__item"><dt>Situação</dt><dd>${C.chip(s.tom, s.rotulo)}</dd></div>
          <div class="origem__item"><dt>Validade</dt><dd>${r ? C.fmtData(r.validade) : '—'}</dd></div>
          <div class="origem__item"><dt>Realizada em</dt><dd>${r ? C.fmtData(r.realizada) : '—'}</dd></div>
          <div class="origem__item"><dt>Origem</dt><dd>${f ? ic(f.icone, 'p') + ' ' + f.rot : '—'}</dd></div>
          <div class="origem__item"><dt>Atualizado por</dt><dd>${esc(r ? r.por : '—')}</dd></div>
          <div class="origem__item"><dt>Atualizado em</dt><dd>${r ? C.fmtData(r.em, true) : '—'}</dd></div>
          <div class="origem__item"><dt>Fonte da coluna</dt><dd>${esc(V.fonteTxt)}</dd></div>
          <div class="origem__item"><dt>API da ${esc(g.sigla)}</dt><dd>${g.api ? C.chip('ok', 'Ligada') : C.chip('neu', 'A ligar: validade em branco')}</dd></div>
          <div class="origem__item"><dt>Clientes do item</dt><dd>${c.clientes.map((x) => esc(x)).join(', ')}</dd></div>
        </dl>
        ${r && r.conflito ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn--pri" id="o-aceitar">${ic('check')}Aceitar o valor do robô</button><button class="btn" id="o-manter">${ic('undo')}Manter o valor gravado</button></div>` : ''}
        ${hist.length ? `<section class="bloco"><h3>${ic('history')}Histórico</h3>
          <ol class="tempo">${hist.map((h, i) => `<li class="${i === 0 && r.conflito ? 'atual' : 'feito'}"><span class="tempo__p">${ic(FONTES[h.fonte] ? FONTES[h.fonte].icone : 'check')}</span><div><div class="tempo__t">${esc(h.acao)}</div><div class="tempo__m">${esc(h.valor)} · ${esc(h.por)} · ${C.fmtData(h.em, true)}</div></div></li>`).join('')}</ol>
        </section>` : ''}
        <section class="bloco"><h3>${ic('description')}Modelo proposto (para validar, nada criado)</h3>
          <div class="grade-caixa" style="max-height:none;min-height:0"><table class="grade" style="font-size:.88rem"><thead><tr><th><span>Campo</span></th><th><span>Para quê</span></th></tr></thead><tbody>
            ${[['alvo_tipo, alvo_id', 'motorista (condutores), veículo ou carreta (veiculos): IDs estáveis'], ['gerenciadora', 'BRK, OpenTech…: a validade é da GR, não do cliente'], ['vinculo', 'frota | agregado | terceiro'], ['realizada_em, valida_ate, resultado', 'o que importa para o vencimento'], ['solicitacao_id', 'de qual solicitação veio (Terceiro, pelo RDO)'], ['origem', 'manual | formulario | robo | api (a API da GR é a fonte final da validade)'], ['atualizado_por, atualizado_em, valor_lido', 'rastro do último valor'], ['pendente_confirmacao', 'valor de fora diferente do gravado'], ['pesquisas_historico', 'uma linha por mudança, só inclusão']].map(([a, b]) => `<tr style="cursor:default"><td><code>${a}</code></td><td>${b}</td></tr>`).join('')}
          </tbody></table></div>
        </section>`,
      pe: `<span class="mudo" style="font-size:.84rem;align-self:center">Os robôs ainda não existem.</span><button class="btn btn--pri" data-fechar>Fechar</button>`,
    });
    const resolver = (aceitar) => {
      r.historico = r.historico || [];
      r.historico.unshift({ em: new Date(D.HOJE.getTime()).toISOString(), por: 'Você (exemplo)', fonte: 'manual', valor: 'Validade ' + (aceitar ? r.lido : r.validade), acao: aceitar ? 'Confirmou o valor do robô' : 'Manteve o valor gravado e descartou a leitura' });
      if (aceitar) {
        r.validade = r.lido;
        const plano = D.PESQUISAS.find((p) => p.id === c.id + '-' + gId);
        if (plano) plano.validade = r.lido;
      }
      r.conflito = false;
      C.fecharCamada();
      C.toast(aceitar ? 'Valor do robô aplicado, com histórico.' : 'Valor gravado mantido. A leitura ficou no histórico.', 'check_circle');
      C.desenharMenu(C.app.rotaAtual);
      desenhar(el);
    };
    const a = $('#o-aceitar', gv); if (a) a.addEventListener('click', () => resolver(true));
    const m = $('#o-manter', gv); if (m) m.addEventListener('click', () => resolver(false));
  }

  window.PAGINAS.pesquisa = (el) => desenhar(el);
})();
