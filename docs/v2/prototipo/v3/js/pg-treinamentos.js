/* ============================================================================
   4. TREINAMENTOS E CERTIFICADOS
   Certificado = documento (CERT_*, MOPP já são tipos de documento). O catálogo
   só acrescenta validade padrão e "obrigatório para quem".
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc, $, $$ } = C;
  const st = { aba: 'registros', tipoPessoa: 'todos', trein: '', busca: '', situacao: null };
  const ORIGEM = { documentos: 'Documento da solicitação', manual: 'Lançamento manual', importacao: 'Importação CSV' };

  const cat = (codigo) => D.CATALOGO.find((c) => c.codigo === codigo);
  const pessoa = (id) => D.PESSOAS.find((p) => p.id === id);
  function statusCert(r) { return r ? C.statusValidade(r.validade, { rotuloSem: 'Sem certificado', semEhErro: true }) : C.statusValidade(null, { rotuloSem: 'Sem certificado', semEhErro: true }); }

  /** Registros: certificados existentes + obrigatórios que faltam. */
  function registros() {
    const L = D.CERTIFICADOS.map((r) => ({ ...r, p: pessoa(r.pessoa), c: cat(r.codigo), s: statusCert(r) }));
    D.PESSOAS.forEach((p) => p.exige.forEach((cod) => {
      if (!D.CERTIFICADOS.some((r) => r.pessoa === p.id && r.codigo === cod)) L.push({ pessoa: p.id, codigo: cod, p, c: cat(cod), s: statusCert(null), falta: true });
    }));
    return L;
  }
  function filtrar(L, ignorarSit) {
    return L.filter((r) => {
      if (st.tipoPessoa !== 'todos' && r.p.tipo !== st.tipoPessoa) return false;
      if (st.trein && r.codigo !== st.trein) return false;
      if (!ignorarSit && st.situacao && !(st.situacao === 'vence' ? r.s.chave === 'vence' : r.s.chave === st.situacao)) return false;
      const q = st.busca.trim().toLowerCase();
      if (q && ![r.p.nome, r.c.nome, r.p.vinculo].some((v) => v.toLowerCase().includes(q))) return false;
      return true;
    });
  }

  function kpis(L) {
    const base = filtrar(L, true);
    const n = (ch) => base.filter((r) => r.s.chave === ch).length;
    const vence = base.filter((r) => r.s.chave === 'vence');
    const fx = (d) => vence.filter((r) => r.s.faixa <= d).length;
    const k = (ch, rot, val, apoio, tom, icone, e) => `<button class="kpi ${tom ? 'kpi--' + tom : ''}" data-sit="${ch}" aria-pressed="${st.situacao === ch}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(icone)}${rot} ${e ? C.etq(e) : ''}</span><span class="kpi__val">${val}</span><span class="kpi__apoio">${apoio}</span></button>`;
    return `<section class="kpis kpis--4" aria-label="Indicadores de certificados">
      ${k('vigente', 'Vigentes', n('vigente'), 'mais de 30 dias de validade', '', 'check_circle')}
      ${k('vence', 'Vencendo', vence.length, `<b>${fx(7)}</b> em 7 · <b>${fx(15)}</b> em 15 · <b>${fx(30)}</b> em 30 dias`, vence.length ? 'warn' : '', 'schedule', '4.4')}
      ${k('vencida', 'Vencidos', n('vencida'), 'precisam ser refeitos', n('vencida') ? 'err' : '', 'error')}
      ${k('sem', 'Sem certificado', n('sem'), 'obrigatório e não registrado', n('sem') ? 'err' : '', 'help')}
    </section>`;
  }

  function abaRegistros(L) {
    const lst = filtrar(L).sort((a, b) => a.s.ordem - b.s.ordem || (a.validade || '').localeCompare(b.validade || ''));
    if (!lst.length) return `<div class="grade-caixa">${C.estado('vazio', 'Nenhum registro neste filtro', 'Limpe os filtros ou lance um certificado.')}</div>`;
    return `<div class="grade-caixa"><table class="grade" aria-label="Registros de certificado">
      <thead><tr><th><span>Pessoa</span></th><th class="grade-esconde-movel"><span>Tipo de pessoa</span></th><th><span>Treinamento</span></th><th class="grade-esconde-movel"><span>Realizado</span></th><th><span>Validade</span></th><th><span>Situação</span></th><th class="grade-esconde-movel"><span>Anexo</span></th><th class="grade-esconde-movel"><span>Origem ${C.etq('4.2')}</span></th></tr></thead>
      <tbody>${lst.map((r) => `<tr style="cursor:default">
        <td><span class="principal-txt">${esc(r.p.nome)}</span><span class="sub">${esc(r.p.vinculo)}</span></td>
        <td class="grade-esconde-movel">${r.p.tipo === 'interno' ? C.chip('info', 'Interno') : C.chip('neu', 'Motorista')}</td>
        <td>${esc(r.c.nome)}<span class="sub">${esc(r.codigo)}</span></td>
        <td class="grade-esconde-movel num">${r.falta ? '—' : C.fmtData(r.realizado)}</td>
        <td class="num">${r.falta ? '—' : C.fmtData(r.validade)}</td>
        <td>${C.chip(r.s.tom, r.s.rotulo)}</td>
        <td class="grade-esconde-movel">${r.falta ? '<span class="mudo">—</span>' : r.anexo ? `<button class="btn btn--fantasma" style="min-height:30px;padding:0 6px" aria-label="Ver anexo">${ic('attach_file', 'p')}Ver</button>` : C.chip('warn', 'Sem anexo')}</td>
        <td class="grade-esconde-movel">${r.falta ? '<span class="mudo">—</span>' : esc(ORIGEM[r.origem])}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  function abaPessoa(L) {
    const pessoas = D.PESSOAS.filter((p) => (st.tipoPessoa === 'todos' || p.tipo === st.tipoPessoa) && (!st.busca || p.nome.toLowerCase().includes(st.busca.toLowerCase())));
    const cols = D.CATALOGO.filter((c) => !st.trein || c.codigo === st.trein);
    return `<div class="grade-caixa"><table class="grade matriz" aria-label="Certificados por pessoa">
      <thead><tr><th><span>Pessoa</span></th>${cols.map((c) => `<th><span>${esc(c.nome)}</span></th>`).join('')}</tr></thead>
      <tbody>${pessoas.map((p) => `<tr style="cursor:default"><td><span class="principal-txt">${esc(p.nome)}</span><span class="sub">${esc(p.vinculo)}</span></td>${cols.map((c) => {
        const r = L.find((x) => x.pessoa === p.id && x.codigo === c.codigo);
        if (!r) return `<td class="cel"><span class="mudo" title="Não exigido">—</span></td>`;
        return `<td class="cel">${C.chip(r.s.tom, r.s.chave === 'vigente' ? 'Vigente' : r.s.rotulo)}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="mudo" style="font-size:.84rem">“—” = treinamento não exigido para essa pessoa.</p>`;
  }

  function abaTreinamento(L) {
    return `<div class="fichas" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${D.CATALOGO.map((c) => {
      const rs = filtrar(L, true).filter((r) => r.codigo === c.codigo);
      const n = (ch) => rs.filter((r) => r.s.chave === ch).length;
      const t = rs.length || 1;
      const seg = [['vigente', 'var(--c-ok)'], ['vence', 'var(--c-warn)'], ['vencida', 'var(--c-err)'], ['sem', 'var(--c-border2)']];
      return `<div class="cartao"><div class="cartao__cab"><h3>${esc(c.nome)}</h3><span class="direita">${C.chip(c.existe ? 'ok' : 'info', c.existe ? 'Tipo de documento existente' : 'Novo')}</span></div>
        <p class="mudo" style="font-size:.86rem;margin-bottom:10px">Validade padrão ${c.validadeMeses} meses · ${esc(c.obrigatorioPara)}</p>
        <div class="barra-dist" role="img" aria-label="${n('vigente')} vigentes, ${n('vence')} vencendo, ${n('vencida')} vencidos, ${n('sem')} sem certificado">${seg.map(([k, cor]) => `<span style="width:${(n(k) / t) * 100}%;background:${cor}"></span>`).join('')}</div>
        <div class="legenda">${seg.map(([k, cor]) => `<span><i style="background:${cor}"></i>${{ vigente: 'Vigentes', vence: 'Vencendo', vencida: 'Vencidos', sem: 'Sem certificado' }[k]} <b>${n(k)}</b></span>`).join('')}</div>
      </div>`;
    }).join('')}</div>`;
  }

  function abaCatalogo() {
    return `<div class="grade-caixa"><table class="grade" aria-label="Catálogo de treinamentos">
      <thead><tr><th><span>Treinamento</span></th><th><span>Código</span></th><th><span>Validade padrão</span></th><th><span>Obrigatório para</span></th><th><span>No sistema hoje</span></th></tr></thead>
      <tbody>${D.CATALOGO.map((c) => `<tr style="cursor:default"><td class="principal-txt">${esc(c.nome)}</td><td><code>${esc(c.codigo)}</code></td><td class="num">${c.validadeMeses} meses</td><td>${esc(c.obrigatorioPara)}</td><td>${c.existe ? C.chip('ok', 'Já é tipo de documento', 'check') : C.chip('info', 'Seria criado')}</td></tr>`).join('')}</tbody></table></div>
      <p class="mudo" style="font-size:.86rem">Validade padrão e “obrigatório para” são suposições do protótipo: confirmar com o time.</p>`;
  }

  function desenhar(el) {
    const L = registros();
    const corpo = { registros: abaRegistros, pessoa: abaPessoa, treinamento: abaTreinamento, catalogo: abaCatalogo }[st.aba](L);
    el.innerHTML = `
      <div class="alerta alerta--info">${ic('info')}<div><strong>Certificado é documento ${C.etq('4.2')}</strong>Direção Segura, Acidente em Rodovia e MOPP já são tipos de documento com validade. O que chega numa solicitação aparece aqui sem segundo cadastro. Os internos precisariam de um cadastro de pessoa (decisão D1).</div></div>
      ${kpis(L)}
      <div class="abas" role="tablist" aria-label="Visão">
        ${[['registros', 'Registros'], ['pessoa', 'Por pessoa'], ['treinamento', 'Por treinamento'], ['catalogo', 'Catálogo']].map(([k, r]) => `<button role="tab" aria-selected="${st.aba === k}" data-aba="${k}">${r}</button>`).join('')}
      </div>
      <div class="ferramentas">
        <div class="busca">${ic('search')}<label class="sr" for="t-busca">Buscar</label><input id="t-busca" type="search" placeholder="Pessoa, treinamento ou vínculo" value="${esc(st.busca)}"></div>
        <div class="seg" role="group" aria-label="Tipo de pessoa">${[['todos', 'Todos'], ['motorista', 'Motoristas'], ['interno', 'Internos']].map(([k, r]) => `<button data-tp="${k}" aria-pressed="${st.tipoPessoa === k}">${r}</button>`).join('')}</div>
        <label class="sr" for="t-trein">Treinamento</label>
        <select id="t-trein" class="btn"><option value="">Todos os treinamentos</option>${D.CATALOGO.map((c) => `<option value="${c.codigo}" ${st.trein === c.codigo ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>
        ${C.etq('4.1')}
        <div class="direita">
          <button class="btn" id="t-importar">${ic('upload')}Importar CSV</button>
          <button class="btn" id="t-exportar">${ic('download')}Exportar</button>
          <button class="btn btn--pri" id="t-lancar">${ic('add')}Lançar certificado</button>${C.etq('4.3')}
        </div>
      </div>
      ${st.situacao ? `<div class="filtros-ativos"><span class="mudo">Filtrando:</span><button data-tirar>${esc({ vigente: 'Vigentes', vence: 'Vencendo', vencida: 'Vencidos', sem: 'Sem certificado' }[st.situacao])} ${ic('close', 'p')}</button></div>` : ''}
      ${corpo}`;

    $$('[data-sit]', el).forEach((b) => b.addEventListener('click', () => { st.situacao = st.situacao === b.dataset.sit ? null : b.dataset.sit; if (st.aba === 'catalogo') st.aba = 'registros'; desenhar(el); }));
    $$('[data-aba]', el).forEach((b) => b.addEventListener('click', () => { st.aba = b.dataset.aba; desenhar(el); }));
    $$('[data-tp]', el).forEach((b) => b.addEventListener('click', () => { st.tipoPessoa = b.dataset.tp; desenhar(el); }));
    const tb = $('#t-busca', el);
    tb.addEventListener('input', () => { st.busca = tb.value; const p = tb.selectionStart; desenhar(el); const n = $('#t-busca', el); n.focus(); n.setSelectionRange(p, p); });
    $('#t-trein', el).addEventListener('change', (e) => { st.trein = e.target.value; desenhar(el); });
    const tirar = $('[data-tirar]', el); if (tirar) tirar.addEventListener('click', () => { st.situacao = null; desenhar(el); });
    $('#t-lancar', el).addEventListener('click', () => lancar(el));
    $('#t-importar', el).addEventListener('click', () => importar(el));
    $('#t-exportar', el).addEventListener('click', () => {
      const rs = filtrar(L);
      const linhas = [['Pessoa', 'Tipo de pessoa', 'Vínculo', 'Treinamento', 'Código', 'Realizado', 'Validade', 'Situação', 'Origem']];
      rs.forEach((r) => linhas.push([r.p.nome, r.p.tipo, r.p.vinculo, r.c.nome, r.codigo, r.realizado || '', r.validade || '', r.s.rotulo, r.falta ? '' : ORIGEM[r.origem]]));
      C.baixar('certificados-exemplo.csv', C.csv(linhas), 'text/csv;charset=utf-8');
      C.toast(rs.length + ' linha(s) exportadas (dados fictícios)', 'download');
    });
  }

  function lancar(el) {
    const hoje = D.HOJE.toISOString().slice(0, 10);
    const g = C.gaveta({
      titulo: 'Lançar certificado',
      sub: 'Grava como documento do tipo escolhido, com validade.',
      corpo: `
        <label class="campo"><span>Pessoa</span><select id="l-p"><option value="">Escolha…</option>${D.PESSOAS.map((p) => `<option value="${p.id}">${esc(p.nome)} · ${p.tipo === 'interno' ? 'Interno' : 'Motorista'}</option>`).join('')}</select></label>
        <label class="campo"><span>Treinamento</span><select id="l-c">${D.CATALOGO.map((c) => `<option value="${c.codigo}" data-m="${c.validadeMeses}">${esc(c.nome)} (${c.validadeMeses} meses)</option>`).join('')}</select></label>
        <div class="secao-f"><div class="linha2"><label class="campo"><span>Realizado em</span><input type="date" id="l-r" value="${hoje}" max="${hoje}"></label><label class="campo"><span>Válido até</span><input type="date" id="l-v"><small>Calculado pela validade padrão; pode ajustar.</small></label></div></div>
        <label class="campo"><span>Anexo do certificado</span><input type="file" accept=".pdf,image/*"><small>No protótipo o arquivo não é enviado.</small></label>
        <small id="l-erro" class="mudo" hidden style="color:var(--c-err-tx)"></small>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="l-ok">${ic('save')}Salvar certificado</button>`,
    });
    const calc = () => {
      const m = Number($('#l-c', g).selectedOptions[0].dataset.m);
      const r = $('#l-r', g).value; if (!r) return;
      const d = new Date(r + 'T12:00:00'); d.setMonth(d.getMonth() + m);
      $('#l-v', g).value = d.toISOString().slice(0, 10);
    };
    $('#l-c', g).addEventListener('change', calc); $('#l-r', g).addEventListener('change', calc); calc();
    $('#l-ok', g).addEventListener('click', () => {
      const p = $('#l-p', g).value;
      if (!p) { const e = $('#l-erro', g); e.hidden = false; e.textContent = 'Escolha a pessoa.'; $('#l-p', g).focus(); return; }
      const r = $('#l-r', g).value, v = $('#l-v', g).value, c = $('#l-c', g).value;
      const i = D.CERTIFICADOS.findIndex((x) => x.pessoa === p && x.codigo === c);
      const novo = { pessoa: p, codigo: c, realizado: r, validade: v, anexo: true, origem: 'manual' };
      if (i >= 0) D.CERTIFICADOS[i] = novo; else D.CERTIFICADOS.push(novo);
      C.fecharCamada(); C.toast('Certificado salvo: ' + cat(c).nome + ' de ' + pessoa(p).nome, 'check_circle'); desenhar(el);
    });
  }

  function importar(el) {
    const exemplo = [
      ['Ricardo Neves Bastos', 'CERT_DIRECAO_SEGURA', '2026-12-01', '', 'ok', 'Validade calculada: 24 meses'],
      ['Lucas Ferraz Duarte', 'CERT_DIRECAO_SEGURA', '2026-11-20', '2028-11-20', 'ok', ''],
      ['Paula Monitoramento (exemplo)', 'CERT_INTEGRACAO', '2026-12-05', '2027-12-05', 'ok', 'Substitui o registro atual'],
      ['Pessoa Inexistente', 'CERT_DIRECAO_SEGURA', '2026-10-10', '', 'err', 'Pessoa não encontrada: confira o nome'],
      ['Helena Barros Siqueira', 'MOPP', '10/13/2026', '', 'err', 'Data inválida (use AAAA-MM-DD ou DD/MM/AAAA)'],
    ];
    const g = C.gaveta({
      titulo: 'Importar certificados (CSV)',
      sub: 'Prévia linha a linha antes de gravar. Nada é gravado sem confirmar.',
      larga: true,
      corpo: `
        <label class="campo"><span>Arquivo CSV</span><input type="file" accept=".csv" id="i-arq"><small>Colunas: pessoa; codigo; realizado; validade (opcional). Separador “;”.</small></label>
        <button class="btn" id="i-exemplo" style="align-self:start">${ic('description')}Usar planilha de exemplo</button>
        <div id="i-previa"></div>`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="i-ok" disabled>${ic('upload')}Importar linhas válidas</button>`,
    });
    const previa = () => {
      const ok = exemplo.filter((x) => x[4] === 'ok').length;
      $('#i-previa', g).innerHTML = `<div class="alerta alerta--${ok === exemplo.length ? 'ok' : 'warn'}">${ic('info')}<div><strong>${ok} de ${exemplo.length} linhas prontas</strong>${exemplo.length - ok} com erro ficam de fora; corrija na planilha e importe de novo.</div></div>
        <div class="grade-caixa" style="max-height:none;min-height:0"><table class="grade" style="font-size:.9rem"><thead><tr><th><span>Linha</span></th><th><span>Pessoa</span></th><th><span>Código</span></th><th><span>Realizado</span></th><th><span>Resultado</span></th></tr></thead><tbody>
        ${exemplo.map((x, i) => `<tr style="cursor:default"><td class="num">${i + 2}</td><td>${esc(x[0])}</td><td><code>${esc(x[1])}</code></td><td class="num">${esc(x[2])}</td><td>${C.chip(x[4], x[4] === 'ok' ? 'Pronta' : 'Erro', x[4] === 'ok' ? 'check' : 'error')}${x[5] ? `<span class="sub">${esc(x[5])}</span>` : ''}</td></tr>`).join('')}
        </tbody></table></div>`;
      const b = $('#i-ok', g); b.disabled = false; b.lastChild.textContent = 'Importar ' + ok + ' linhas válidas';
    };
    $('#i-exemplo', g).addEventListener('click', previa);
    $('#i-arq', g).addEventListener('change', previa);
    $('#i-ok', g).addEventListener('click', () => {
      C.fecharCamada(); C.toast('3 certificados importados (simulação). Os 2 com erro ficaram de fora.', 'upload'); desenhar(el);
    });
  }

  window.PAGINAS.treinamentos = (el) => desenhar(el);
})();
