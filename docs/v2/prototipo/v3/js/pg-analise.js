/* ============================================================================
   3. ANÁLISE DA SOLICITAÇÃO — lista à esquerda, detalhe à direita.
   Respeita o fluxo atual (src/fluxo.js): assumir → RDO → decisão.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc, $, $$ } = C;
  const agoraISO = () => new Date(D.HOJE.getTime()).toISOString();

  const st = {
    modulo: 'todos', busca: '', sel: null, marcadas: new Set(), simEstado: 'normal', doc: null,
    ordem: { col: 'urgencia', dir: 'desc' }, kpi: null,
    f: { de: '', ate: '', motorista: '', placa: '', proprietario: '', situacoes: [], clientes: [], origens: [], tipos: [], pre: [] },
  };
  let elPagina = null;
  let appRef = null;

  // ------------------------------------------------------------------------
  // Filtro (cada contagem ignora o próprio campo, como no padrão V2)
  // ------------------------------------------------------------------------
  function passa(s, ignorar) {
    const f = st.f;
    if (st.modulo !== 'todos' && s.modulo !== st.modulo) return false;
    const q = st.busca.trim().toLowerCase();
    if (q && ![s.id, s.condutor && s.condutor.nome, s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa, s.proprietario && s.proprietario.nome, s.solicitante.nome, s.condutor && s.condutor.cpfChave].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) return false;
    const dia = s.chegouEm.slice(0, 10);
    if (ignorar !== 'data' && f.de && dia < f.de) return false;
    if (ignorar !== 'data' && f.ate && dia > f.ate) return false;
    if (f.motorista && !(s.condutor && s.condutor.nome.toLowerCase().includes(f.motorista.toLowerCase()))) return false;
    if (f.placa && ![s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa].filter(Boolean).some((p) => p.toLowerCase().includes(f.placa.toLowerCase()))) return false;
    if (f.proprietario && !(s.proprietario && s.proprietario.nome.toLowerCase().includes(f.proprietario.toLowerCase()))) return false;
    if (ignorar !== 'situacoes' && f.situacoes.length && !f.situacoes.includes(C.situacaoDe(s))) return false;
    if (ignorar !== 'clientes' && f.clientes.length && !s.clientes.some((c) => f.clientes.includes(c))) return false;
    if (ignorar !== 'origens' && f.origens.length && !f.origens.includes(s.origem)) return false;
    if (ignorar !== 'tipos' && f.tipos.length && !f.tipos.includes(s.tipoPesquisa)) return false;
    if (ignorar !== 'pre' && f.pre.length && !f.pre.includes(C.piorTom(C.preAnalise(s)))) return false;
    if (ignorar !== 'kpi' && st.kpi) {
      const sit = C.situacaoDe(s);
      if (st.kpi === 'pendentes' && C.finalizada(s)) return false;
      if (st.kpi === 'emanalise' && (C.finalizada(s) || !s.assumido)) return false;
      if (st.kpi === 'aprovadas' && !['aprovado', 'aprovado_em_parte'].includes(sit)) return false;
      if (st.kpi === 'reprovadas' && !['reprovado', 'reprovado_rdo'].includes(sit)) return false;
    }
    return true;
  }
  function contarFiltros() {
    const f = st.f;
    return (f.de || f.ate ? 1 : 0) + ['motorista', 'placa', 'proprietario'].filter((k) => f[k]).length + ['situacoes', 'clientes', 'origens', 'tipos', 'pre'].filter((k) => f[k].length).length;
  }

  const ORD = {
    urgencia: (s) => C.urgencia(s).pontos,
    nome: (s) => C.tituloSol(s).toLowerCase(),
    espera: (s) => (C.finalizada(s) ? -1 : C.minutosDesde(s.chegouEm)),
    situacao: (s) => D.SITUACOES[C.situacaoDe(s)].etapa,
    chegada: (s) => s.chegouEm,
    pre: (s) => ({ err: 3, warn: 2, ok: 1 })[C.piorTom(C.preAnalise(s))],
  };
  function lista() {
    const fn = ORD[st.ordem.col];
    return D.SOLICITACOES.filter((s) => passa(s)).sort((a, b) => {
      const x = fn(a), y = fn(b);
      return (x < y ? -1 : x > y ? 1 : 0) * (st.ordem.dir === 'asc' ? 1 : -1);
    });
  }

  // ------------------------------------------------------------------------
  // KPIs
  // ------------------------------------------------------------------------
  function kpis() {
    const todas = D.SOLICITACOES.filter((s) => st.modulo === 'todos' || s.modulo === st.modulo);
    const abertas = todas.filter((s) => !C.finalizada(s));
    const fins = todas.filter((s) => C.finalizada(s) && C.minutosDesde(s.chegouEm) <= 7 * 1440);
    const aprov = fins.filter((s) => ['aprovado', 'aprovado_em_parte'].includes(C.situacaoDe(s))).length;
    const repr = fins.filter((s) => ['reprovado', 'reprovado_rdo'].includes(C.situacaoDe(s))).length;
    const durs = fins.map((s) => (new Date(s.historico[s.historico.length - 1].em) - new Date(s.chegouEm)) / 60000).filter((x) => x > 0);
    const media = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : 0;
    const antiga = abertas.slice().sort((a, b) => a.chegouEm.localeCompare(b.chegouEm))[0];
    const k = (id, rot, val, apoio, tom, icone) =>
      `<button class="kpi ${tom ? 'kpi--' + tom : ''}" data-kpi="${id}" aria-pressed="${st.kpi === id}"><span class="kpi__marca"></span><span class="kpi__rot">${ic(icone)}${esc(rot)}</span><span class="kpi__val">${val}</span><span class="kpi__apoio">${apoio}</span></button>`;
    return `<section class="kpis" aria-label="Indicadores">
      ${k('pendentes', 'Pendentes', abertas.length, 'ainda não concluídas', '', 'hourglass')}
      ${k('emanalise', 'Em análise', abertas.filter((s) => s.assumido).length, 'com responsável', '', 'person')}
      ${k('aprovadas', 'Aprovadas', aprov, 'últimos 7 dias', '', 'check_circle')}
      ${k('reprovadas', 'Reprovadas', repr, 'últimos 7 dias', '', 'cancel')}
      <div class="kpi"><span class="kpi__rot">${ic('schedule')}Tempo médio</span><span class="kpi__val">${C.fmtDuracao(media)}</span><span class="kpi__apoio">da chegada à decisão, 7 dias</span></div>
      ${antiga ? `<button class="kpi ${C.sla(antiga).tom === 'err' ? 'kpi--err' : C.sla(antiga).tom === 'warn' ? 'kpi--warn' : ''}" data-abrir="${antiga.id}"><span class="kpi__marca"></span><span class="kpi__rot">${ic('flag')}Mais antiga parada</span><span class="kpi__val">${C.fmtDuracao(C.minutosDesde(antiga.chegouEm))}</span><span class="kpi__apoio">${esc(antiga.id)} · ${esc(D.SITUACOES[C.situacaoDe(antiga)].rotulo)}</span></button>` : ''}
    </section>`;
  }

  // ------------------------------------------------------------------------
  // Grade
  // ------------------------------------------------------------------------
  function th(col, rot, extra) {
    const ativo = st.ordem.col === col;
    const sort = ativo ? (st.ordem.dir === 'asc' ? 'ascending' : 'descending') : null;
    return `<th ${sort ? `aria-sort="${sort}"` : ''} ${extra || ''}><button data-ord="${col}">${esc(rot)}<span class="ord">${ic(ativo ? (st.ordem.dir === 'asc' ? 'arrow_up' : 'arrow_down') : 'swap_vert', 'p')}</span></button></th>`;
  }
  function grade(itens) {
    const det = !!st.sel;
    const esconde = det ? 'hidden' : '';
    if (st.simEstado === 'carregando') return `<div class="grade-caixa">${C.esqueleto(8)}</div>`;
    if (st.simEstado === 'erro') return `<div class="grade-caixa">${C.estado('erro', 'Não foi possível ler as solicitações', 'O servidor não respondeu. Nada foi perdido: as decisões já gravadas continuam lá.', '<button class="btn btn--pri" data-sim="normal">' + ic('refresh') + 'Tentar de novo</button>')}</div>`;
    if (st.simEstado === 'vazio' || !itens.length) {
      return `<div class="grade-caixa">${C.estado('vazio', 'Nenhuma solicitação neste filtro', contarFiltros() || st.busca || st.kpi ? 'Os filtros escondem tudo. Limpe-os para ver a lista inteira.' : 'Quando o Forms ou o Portal enviar uma solicitação, ela aparece aqui.', contarFiltros() || st.busca || st.kpi ? '<button class="btn" data-limpar>' + ic('close') + 'Limpar filtros</button>' : '')}</div>`;
    }
    const todasMarcadas = itens.every((s) => st.marcadas.has(s.id));
    return `<div class="grade-caixa" id="grade-caixa">
      <table class="grade grade--cartoes${C.on('S22') ? '' : ' grade--sem-sel'}" aria-label="Solicitações" aria-rowcount="${itens.length}">
        <thead><tr>
          ${C.on('S22') ? `<th class="sel"><span><input type="checkbox" id="marcar-todas" aria-label="Selecionar todas as visíveis" ${todasMarcadas ? 'checked' : ''}></span></th>` : ''}
          ${th('nome', 'Solicitação')}
          <th ${esconde} class="grade-esconde-movel"><span>Placas</span></th>
          <th ${esconde} class="grade-esconde-movel"><span>Proprietário</span></th>
          <th ${esconde} class="grade-esconde-movel"><span>Clientes</span></th>
          ${th('pre', 'Pré-análise')}
          ${th('espera', 'Espera')}
          ${th('situacao', 'Situação')}
          ${th('chegada', 'Chegada', esconde + ' class="grade-esconde-movel"')}
        </tr></thead>
        <tbody>
          ${itens
            .map((s) => {
              const t = C.sla(s);
              const placas = [s.veiculo && s.veiculo.placa, s.carreta && s.carreta.placa].filter(Boolean);
              return `<tr data-id="${s.id}" tabindex="0" aria-selected="${st.sel === s.id}">
                ${C.on('S22') ? `<td class="sel c-sel"><input type="checkbox" data-marcar="${s.id}" aria-label="Selecionar ${esc(s.id)}" ${st.marcadas.has(s.id) ? 'checked' : ''}></td>` : ''}
                <td class="c-nome"><span class="principal-txt">${s.novo ? '<span class="novo" title="Ainda não aberta"></span> ' : ''}${esc(C.tituloSol(s))}</span>
                  <span class="sub">${esc(s.id)} · ${esc(C.rotuloModulo(s.modulo))} · ${esc(C.rotuloTipo(s))}${det ? (placas.length ? ' · ' + placas.join(' + ') : '') : ' · ' + (s.origem === 'forms' ? 'Forms' : 'Portal')}</span></td>
                <td ${esconde} class="grade-esconde-movel">${placas.length ? placas.map((p) => `<span class="placa">${esc(p)}</span>`).join('<br>') : '<span class="mudo">—</span>'}</td>
                <td ${esconde} class="grade-esconde-movel">${s.proprietario ? esc(s.proprietario.nome) + `<span class="sub">${esc(s.proprietario.tipo)}</span>` : '<span class="mudo">—</span>'}</td>
                <td ${esconde} class="grade-esconde-movel"><div class="chips">${C.chipsCliente(s.clientes)}</div></td>
                <td class="c-pre">${C.semaforo(s)}</td>
                <td class="nw c-esp"><span class="espera ${t.fim ? 'mudo' : 'espera--' + t.tom}">${t.fim ? '—' : esc(t.rotulo)}</span>${t.foraHa ? `<span class="sub">atrasada</span>` : ''}</td>
                <td class="c-sit">${C.chipSituacao(s)}${s.assumido && !C.finalizada(s) ? `<span class="sub">${esc(s.assumido.por.replace(' (exemplo)', ''))}</span>` : !s.assumido ? '<span class="sub">ninguém assumiu</span>' : ''}</td>
                <td ${esconde} class="grade-esconde-movel num">${esc(C.fmtData(s.chegouEm, true))}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table></div>`;
  }

  // ------------------------------------------------------------------------
  // Detalhe
  // ------------------------------------------------------------------------
  const ETAPAS = ['Chegou', 'Atendimento', 'Pesquisa RDO', 'Decisão', 'Concluída'];
  function etapas(s) {
    const sit = C.situacaoDe(s);
    const est = { em_analise: [1, 1], aguardando_rdo: [2, 2], reprovado_rdo: [2, -2], em_andamento: [3, 3], pendente_shopee: [3, 3], pendente_amazon: [3, 3], aprovado: [5, 5], aprovado_em_parte: [5, 5], reprovado: [5, -3] }[sit];
    return `<ol class="etapas" aria-label="Etapas do fluxo">${ETAPAS.map((e, i) => {
      let c = '';
      if (est[1] < 0 && i === -est[1]) c = 'erro';
      else if (i < est[0]) c = 'feito';
      else if (i === est[1]) c = 'atual';
      if (sit === 'reprovado_rdo' && i > 2) c = '';
      return `<li class="${c}" ${c === 'atual' ? 'aria-current="step"' : ''}><div class="barra"></div><span>${esc(i === 4 && C.finalizada(s) ? (sit.startsWith('reprovado') ? 'Encerrada' : 'Concluída') : e)}</span></li>`;
    }).join('')}</ol>`;
  }

  function alertas(s) {
    const a = [];
    if (s.blacklist.bloqueado && C.on('S18')) a.push(['err', 'block', 'Proprietário na Blacklist Jomed', s.blacklist.motivo + ' No sistema atual esse motivo fica gravado em "observação" e não aparece na tela.', '3.12']);
    if (C.on('S13')) (s.divergencias || []).forEach((d) => a.push(['err', 'compare', d.campo + ' do formulário diferente do documento', 'Formulário: ' + d.formulario + ' · ' + d.doc + ' anexada: ' + d.documento + '. Confira antes de seguir.', '3.7']));
    if (C.on('S14')) (s.duplicidade || []).forEach((d) => a.push(['warn', 'content_copy', 'Possível duplicidade', d.motivo, '3.8', d.id]));
    s.documentos.filter((d) => d.estado === 'vencido').forEach((d) => a.push(['err', 'error', d.rotulo + ' vencida', 'Venceu em ' + C.fmtData(d.validade) + '.']));
    if (s.rdo && s.rdo.aprovado === false) a.push(['err', 'cancel', 'Reprovado no RDO', s.rdo.obs || '']);
    Object.entries(s.decisoes || {}).filter(([, v]) => v.status === 'reprovado' && v.obs).slice(0, 1).forEach(([c, v]) => a.push(['info', 'info', 'Motivo registrado', (c === '_unica' ? '' : c + ': ') + v.obs]));
    if (s.correcao) a.push(['warn', 'undo', 'Aguardando correção do solicitante', s.correcao]);
    if (!a.length) return '';
    return `<div class="alertas">${a.map(([t, i, tit, txt, e, link]) => `<div class="alerta alerta--${t}">${ic(i)}<div><strong>${esc(tit)} ${e ? C.etq(e) : ''}</strong>${esc(txt)}${link ? ` <a href="#/analise/${link}">Abrir ${esc(link)}</a>` : ''}</div></div>`).join('')}</div>`;
  }

  function ficha(titulo, icone, linhas) {
    return `<div class="ficha"><h4>${ic(icone)}${esc(titulo)}</h4><dl>${linhas.map(([k, v, cls]) => `<dt>${esc(k)}</dt><dd class="${cls || ''}">${v}</dd>`).join('')}</dl></div>`;
  }
  function fichas(s) {
    const f = [];
    if (s.condutor) {
      const cnh = C.statusValidade(s.condutor.cnhValidade);
      const div = (s.divergencias || []).find((d) => d.campo === 'CPF');
      f.push(ficha('Condutor', 'person', [
        ['Nome', esc(s.condutor.nome)],
        ['CPF', esc(s.condutor.cpf) + (div ? ' ' + C.chip('err', 'diverge', 'compare') : ''), div ? 'diverge' : ''],
        ['CNH', 'Cat. ' + esc(s.condutor.cnhCat) + ' · ' + C.fmtData(s.condutor.cnhValidade)],
        ['Situação CNH', C.chip(cnh.tom, cnh.rotulo)],
      ]));
    }
    if (s.veiculo || s.carreta) {
      f.push(ficha('Veículo', 'local_shipping', [
        ['Cavalo', s.veiculo ? `<span class="placa">${esc(s.veiculo.placa)}</span>` : '—'],
        ['Carreta', s.carreta ? `<span class="placa">${esc(s.carreta.placa)}</span>` : '—'],
        ['Placas', String(s.placas)],
      ]));
    }
    if (s.proprietario) {
      f.push(ficha('Proprietário', 'business', [
        ['Nome', esc(s.proprietario.nome)],
        [s.proprietario.tipo === 'PJ' ? 'CNPJ' : 'CPF', esc(s.proprietario.doc)],
        ['Blacklist', s.blacklist.bloqueado ? C.chip('err', 'Bloqueado', 'block') : s.blacklist.comparou ? C.chip('ok', 'Fora da lista', 'check') : C.chip('neu', 'Sem documento', 'help')],
      ]));
    }
    return `<div class="fichas">${f.join('')}</div>`;
  }

  const DOC_ESTADO = {
    recebido: { tom: 'ok', icone: 'check', rot: 'Recebido' },
    pendente: { tom: 'warn', icone: 'warning', rot: 'Faltando' },
    vencido: { tom: 'err', icone: 'error', rot: 'Vencido' },
    divergente: { tom: 'err', icone: 'compare', rot: 'Divergente' },
  };
  function documentos(s) {
    const docs = s.documentos;
    if (!C.on('S12')) {
      // Como hoje: lista de arquivos para baixar, sem estado nem visor.
      return `<section class="bloco" aria-labelledby="h-docs"><h3 id="h-docs">${ic('attach_file')}Documentos</h3>
        <ul class="lista-simples lista-docs">${docs.map((d) => `<li>${ic('description')}<span>${esc(d.rotulo)}</span>${d.arquivo ? `<a href="#" onclick="return false" style="margin-left:auto">Baixar</a>` : '<span class="mudo" style="margin-left:auto">não enviado</span>'}</li>`).join('')}</ul></section>`;
    }
    const aberto = docs.find((d) => d.codigo === st.doc) || docs.find((d) => d.estado === 'divergente') || docs.find((d) => d.arquivo) || docs[0];
    const ok = docs.filter((d) => d.estado === 'recebido').length;
    const sub = (d) => {
      if (d.estado === 'pendente') return 'Não enviado';
      if (d.validade) { const v = C.statusValidade(d.validade); return 'Validade ' + C.fmtData(d.validade) + (v.tom !== 'ok' ? ' · ' + v.rotulo.toLowerCase() : ''); }
      return d.arquivo ? 'Sem validade' : '';
    };
    let visor = '';
    if (aberto && aberto.arquivo) {
      const div = (s.divergencias || []).find((x) => x.doc === aberto.codigo || (aberto.codigo === 'CNH' && x.doc === 'CNH'));
      visor = `<div class="visor" aria-label="Visualização do anexo">
        <div class="visor__barra">${ic('attach_file')}<span>${esc(aberto.arquivo)}</span><span class="direita"><button class="btn btn--fantasma btn--icone" title="Abrir em nova aba" aria-label="Abrir em nova aba">${ic('open_in_new')}</button><button class="btn btn--fantasma btn--icone" title="Baixar" aria-label="Baixar">${ic('download')}</button></span></div>
        <div class="visor__folha"><div class="folha-falsa" role="img" aria-label="Imagem fictícia do documento ${esc(aberto.rotulo)}">
          <span class="marca-exemplo">EXEMPLO</span>
          <b>${esc(aberto.rotulo)}</b>
          ${s.condutor && ['CNH', 'MOPP', 'CERT_DIRECAO_SEGURA', 'CERT_ACIDENTE_RODOVIA'].includes(aberto.codigo) ? `<span>Nome: ${esc(s.condutor.nome)}</span><span>CPF: ${esc(aberto.lido ? aberto.lido.cpf : s.condutor.cpf)}</span>` : ''}
          ${s.veiculo && aberto.codigo.startsWith('CRLV_CAVALO') ? `<span>Placa: ${esc(s.veiculo.placa)}</span>` : ''}
          ${s.carreta && aberto.codigo === 'CRLV_CARRETA' ? `<span>Placa: ${esc(s.carreta.placa)}</span>` : ''}
          ${aberto.validade ? `<span>Validade: ${C.fmtData(aberto.validade)}</span>` : ''}
          <span class="mudo" style="margin-top:auto">Pré-visualização simulada do anexo</span>
        </div></div>
        ${div && C.on('S13') ? `<div class="comparar" aria-label="Comparação formulário e documento"><span class="t"></span><span class="t">Formulário</span><span class="t">${esc(aberto.rotulo)}</span><span class="t">${esc(div.campo)}</span><span>${esc(div.formulario)}</span><span class="x">${esc(div.documento)}</span><span class="t">Nome</span><span>${esc(s.condutor.nome)}</span><span>${esc(s.condutor.nome)}</span><span style="grid-column:1/-1;display:flex;gap:6px;margin-top:6px"><button class="btn">${ic('check')}Confere</button><button class="btn btn--err">${ic('close')}Não confere</button>${C.etq('3.7')}</span></div>` : ''}
      </div>`;
    } else {
      visor = `<div class="visor">${C.estado('vazio', 'Sem anexo', 'Este documento ainda não foi enviado. Use “Pedir correção” para solicitá-lo.')}</div>`;
    }
    return `<section class="bloco" aria-labelledby="h-docs">
      <h3 id="h-docs">${ic('attach_file')}Documentos ${C.etq('3.6')} <span class="direita">${C.chip(ok === docs.length ? 'ok' : 'warn', ok + ' de ' + docs.length + ' em ordem')}</span></h3>
      <div class="docs">
        <ul class="docs__lista">${docs.map((d) => {
          const e = DOC_ESTADO[d.estado];
          return `<li><button class="doc doc--${e.tom}" data-doc="${d.codigo}" aria-pressed="${aberto && aberto.codigo === d.codigo}"><span class="doc__ic">${ic(e.icone)}</span><span><span class="doc__nome">${esc(d.rotulo)}</span><span class="doc__sub">${esc(sub(d))}${d.arquivo && !d.validade && ['ANTT', 'CRLV_CAVALO', 'CRLV_CARRETA'].includes(d.codigo) ? ' ' + C.etq('3.16') : ''}</span></span>${C.chip(e.tom, e.rot)}</button></li>`;
        }).join('')}</ul>
        ${visor}
      </div>
    </section>`;
  }

  function blocoRdo(s) {
    const sit = C.situacaoDe(s);
    let corpo;
    if (!s.assumido) corpo = `<p class="mudo">Assuma o atendimento para responder a pesquisa RDO.</p>`;
    else if (!s.rdo) corpo = `<p style="margin-bottom:10px">A pesquisa RDO foi aprovada? A decisão por cliente só abre depois desta resposta.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn--ok" data-rdo="sim">${ic('check')}RDO aprovado</button><button class="btn btn--err" data-rdo="nao">${ic('close')}RDO reprovado</button>${C.etq('3.15')}</div>`;
    else corpo = `<div class="alerta alerta--${s.rdo.aprovado ? 'ok' : 'err'}">${ic(s.rdo.aprovado ? 'check_circle' : 'cancel')}<div><strong>RDO ${s.rdo.aprovado ? 'aprovado' : 'reprovado'}</strong>${esc(s.rdo.por.replace(' (exemplo)', ''))} em ${C.fmtData(s.rdo.em, true)}${s.rdo.obs ? '. ' + esc(s.rdo.obs) : ''}</div></div>`;
    return `<section class="bloco" aria-labelledby="h-rdo"><h3 id="h-rdo">${ic('travel_explore')}Pesquisa RDO ${sit === 'aguardando_rdo' ? C.chip('warn', 'Sua vez') : ''}</h3>${corpo}</section>`;
  }

  function blocoDecisao(s) {
    const sit = C.situacaoDe(s);
    const pode = ['em_andamento', 'pendente_shopee', 'pendente_amazon'].includes(sit);
    if (s.modulo !== 'terceiro') {
      const u = s.decisoes._unica;
      return `<section class="bloco" aria-labelledby="h-dec"><h3 id="h-dec">${ic('fact_check')}Decisão do cadastro</h3>
        ${u ? `<div class="alerta alerta--${u.status === 'aprovado' ? 'ok' : 'err'}">${ic(u.status === 'aprovado' ? 'check_circle' : 'cancel')}<div><strong>${u.status === 'aprovado' ? 'Aprovado' : 'Reprovado'}</strong>${esc(u.por.replace(' (exemplo)', ''))} em ${C.fmtData(u.em, true)}${u.obs ? '. Motivo: ' + esc(u.obs) : ''}</div></div>`
          : `<p class="mudo">${pode ? 'Decisão única para o cadastro inteiro (Agregado e Candidato não decidem por cliente). Use os botões abaixo.' : 'Abre depois do RDO aprovado.'}</p>`}</section>`;
    }
    return `<section class="bloco" aria-labelledby="h-dec"><h3 id="h-dec">${ic('fact_check')}Decisão por cliente ${C.etq('3.9')}</h3>
      ${!pode && !C.finalizada(s) ? `<p class="mudo" style="margin-bottom:8px">Abre depois do RDO aprovado.</p>` : ''}
      <div class="clientes-dec">${s.clientes.map((c) => {
        const d = s.decisoes[c];
        const externo = (c === 'SHOPEE' && sit === 'pendente_shopee') || (c === 'AMAZON' && sit === 'pendente_amazon');
        return `<div class="cli"><div class="cli__nome">${esc(c)} ${d ? C.chip(d.status === 'aprovado' ? 'ok' : 'err', d.status === 'aprovado' ? 'Aprovado' : 'Reprovado') : externo ? C.chip('warn', 'Espera externa') : C.chip('neu', 'Pendente')}</div>
          ${d ? `<span class="mudo" style="font-size:.84rem">${esc(d.por.replace(' (exemplo)', ''))}, ${C.fmtData(d.em, true)}${d.obs ? '<br>Motivo: ' + esc(d.obs) : ''}</span>` : ''}
          ${pode ? `<div class="cli__botoes">${d ? `<button class="btn" data-limpar-cli="${esc(c)}">${ic('undo')}Desfazer</button>` : `<button class="btn btn--ok" data-cli="${esc(c)}" data-st="aprovado">Aprovar</button><button class="btn btn--err" data-cli="${esc(c)}" data-st="reprovado">Reprovar</button>`}</div>` : ''}
        </div>`;
      }).join('')}</div></section>`;
  }

  function linhaTempo(s) {
    if (!C.on('S17')) return '';
    const h = s.historico.slice().reverse();
    return `<section class="bloco" aria-labelledby="h-hist"><h3 id="h-hist">${ic('history')}Quem fez o quê ${C.etq('3.11')}</h3>
      <ol class="tempo">${h.map((x, i) => {
        const erro = /reprov|Blacklist/i.test(x.acao);
        return `<li class="${i === 0 && !C.finalizada(s) ? 'atual' : erro ? 'erro' : 'feito'}"><span class="tempo__p">${ic(erro ? 'close' : 'check')}</span><div><div class="tempo__t">${esc(x.acao)}</div><div class="tempo__m">${esc(x.por)} · ${C.fmtData(x.em, true)}</div></div></li>`;
      }).join('')}</ol></section>`;
  }

  function acoes(s) {
    const sit = C.situacaoDe(s);
    const esq = [];
    const dir = [];
    if (!C.finalizada(s) && C.on('S16')) esq.push(`<button class="btn" data-acao="correcao">${ic('undo')}Pedir correção</button>${C.etq('3.10')}`);
    const pesqRuim = C.preAnalise(s).find((x) => x.id === 'pesq' && (x.tom === 'err' || x.tom === 'warn'));
    // V2: a renovação é feita na GR; daqui só se consulta a validade.
    if (pesqRuim) esq.push(`<a class="btn" href="#/pesquisa">${ic('travel_explore')}Ver validade por GR</a>`);
    if (!s.assumido) {
      dir.push(`<button class="btn btn--pri" data-acao="assumir">${ic('person')}Assumir atendimento ${C.on('S21') ? '' : '<!--'}<kbd style="background:transparent;color:inherit;border-color:rgba(255,255,255,.5)">A</kbd>${C.on('S21') ? '' : '-->'}</button>`);
    } else if (sit === 'aguardando_rdo') {
      dir.push(`<button class="btn" disabled title="Responda a pesquisa RDO primeiro">${ic('close')}Reprovar</button><button class="btn btn--pri" disabled title="Responda a pesquisa RDO primeiro">${ic('check')}Aprovar</button><span class="mudo" style="font-size:.84rem;align-self:center">Responda o RDO primeiro</span>`);
    } else if (['em_andamento', 'pendente_shopee', 'pendente_amazon'].includes(sit)) {
      const rot = s.modulo === 'terceiro' ? ' todos' : '';
      dir.push(`<button class="btn btn--err" data-acao="reprovar-todos">${ic('close')}Reprovar${rot}</button><button class="btn btn--ok" data-acao="aprovar-todos">${ic('check')}Aprovar${rot}</button>`);
    }
    return `<div class="detalhe__acoes">${esq.join('')}<div class="direita">${dir.join('')}</div></div>`;
  }

  /** O que foi recebido: por onde veio, quando e quem mandou. */
  function recebido(s) {
    const n = s.documentos.filter((d) => d.arquivo).length;
    return `<section class="bloco" aria-labelledby="h-rec"><h3 id="h-rec">${ic(s.origem === 'forms' ? 'mail' : 'send')}O que foi recebido ${C.etq('7.3')}</h3>
      <dl class="origem origem--2">
        <div class="origem__item"><dt>Quem mandou</dt><dd>${esc(s.solicitante.nome.replace(' (exemplo)', ''))}<br><span class="mudo">${esc(s.solicitante.email)}</span></dd></div>
        <div class="origem__item"><dt>Chegou por</dt><dd>${s.origem === 'forms' ? 'Microsoft Forms' : 'Portal'}<br><span class="mudo">${s.origem === 'forms' ? 'webhook do Power Automate' : 'formulário nativo'} · ${C.fmtData(s.chegouEm, true)}</span></dd></div>
        <div class="origem__item"><dt>O que pediu</dt><dd>${esc(C.rotuloTipo(s))}<br><span class="mudo">formulário ${esc(C.rotuloModulo(s.modulo))}</span></dd></div>
        <div class="origem__item"><dt>Veio com</dt><dd>${n} de ${s.documentos.length} documentos<br><span class="mudo">${s.clientes.map((c) => esc(c)).join(', ')}</span></dd></div>
      </dl></section>`;
  }

  /** Para quais gerenciadoras o time precisa passar este cadastro. */
  function gerenciadoras(s) {
    const grs = C.grsDe(s);
    if (!grs.length) return '';
    return `<section class="bloco" aria-labelledby="h-gr"><h3 id="h-gr">${ic('verified_user')}Gerenciadoras a passar ${C.etq('7.4')}</h3>
      <p class="mudo" style="margin:0 0 8px;font-size:.9rem">Sai dos clientes desta solicitação. A validade é de cada GR e a renovação é feita lá dentro.</p>
      <div class="gr-lista">${grs.map((g) => {
        const ps = C.pesquisasDe(s).filter((p) => p.gr === g.id).map((p) => Object.assign({ item: p.item }, C.statusPesquisa(p)));
        const pior = ps.slice().sort((a, b) => a.ordem - b.ordem)[0];
        const clientes = g.clientes.filter((c) => s.clientes.includes(c));
        return `<div class="gr-item">
          <div class="gr-item__cab"><b>${esc(g.nome)}</b>${C.chip(pior ? pior.tom : 'neu', pior ? pior.rotulo : 'Sem dado')}</div>
          <div class="mudo" style="font-size:.86rem">Por: ${clientes.map((c) => esc(c)).join(', ')}</div>
          ${ps.length ? `<ul class="gr-item__ps">${ps.map((p) => `<li>${esc(p.item)} ${C.chip(p.tom, p.rotulo)}</li>`).join('')}</ul>`
            : `<div class="mudo" style="font-size:.86rem">Sem pesquisa registrada: a validade vem da API da GR, ainda não ligada.</div>`}
        </div>`;
      }).join('')}</div>
      <a class="btn" href="#/pesquisa">${ic('travel_explore')}Ver no Controle de pesquisa</a></section>`;
  }

  function detalhe(s) {
    return `<article class="cartao detalhe" aria-labelledby="det-titulo" id="detalhe">
      <div class="detalhe__cab">
        <div class="detalhe__linha1">
          <div>
            <div class="cartao-sol__sub" style="margin:0 0 4px"><span class="num">${esc(s.id)}</span>${C.chip('neu', C.rotuloModulo(s.modulo))}<span>${esc(C.rotuloTipo(s))}</span>${C.chip('contorno', s.origem === 'forms' ? 'Forms' : 'Portal')}</div>
            <h2 id="det-titulo">${esc(C.tituloSol(s))}</h2>
          </div>
          <div class="direita">
            ${C.chipSituacao(s)}
            ${C.on('S20') ? `<button class="btn btn--icone btn--fantasma" data-acao="imprimir" title="Imprimir a análise" aria-label="Imprimir a análise">${ic('print')}</button>${C.etq('3.13')}` : ''}
            <button class="btn btn--icone btn--fantasma" data-acao="fechar" title="Fechar (Esc)" aria-label="Fechar o detalhe">${ic('close')}</button>
          </div>
        </div>
        ${etapas(s)}
        <div class="mudo" style="font-size:.86rem">${s.assumido ? 'Atendimento: ' + esc(s.assumido.por.replace(' (exemplo)', '')) + ' desde ' + C.fmtData(s.assumido.em, true) : 'Ninguém assumiu ainda'} · espera ${esc(C.sla(s).fim ? 'encerrada' : C.sla(s).rotulo)}</div>
      </div>
      <div class="detalhe__corpo">
        ${alertas(s)}
        <section class="bloco" aria-labelledby="h-pre"><h3 id="h-pre">${ic('bolt')}Pré-análise automática ${C.etq('3.5')}</h3>${C.semaforo(s, true)}</section>
        ${recebido(s)}
        ${fichas(s)}
        ${gerenciadoras(s)}
        ${documentos(s)}
        ${blocoRdo(s)}
        ${blocoDecisao(s)}
        ${linhaTempo(s)}
      </div>
      ${acoes(s)}
    </article>`;
  }

  // ------------------------------------------------------------------------
  // Ações (só em memória)
  // ------------------------------------------------------------------------
  function registrar(s, acao) { s.historico.push({ em: agoraISO(), por: appRef.usuario.nome, acao }); }
  function redesenhar() { desenhar(); C.desenharMenu('analise'); }

  const MOTIVOS = ['Documento vencido', 'Divergência de dados', 'Pendência no resultado da pesquisa', 'Restrição no veículo', 'Documento ilegível', 'Outro'];
  function pedirMotivo(titulo, confirmar, comAnexo, aoConfirmar) {
    if (!comAnexo && !C.on('S15')) {
      // Como hoje: um campo só, marcado "opcional".
      C.modal({
        titulo, sub: 'Como hoje: motivo opcional.',
        corpo: `<label class="campo"><span>Motivo (opcional)</span><textarea id="m-txt"></textarea></label>`,
        pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--err" id="m-ok">${esc(confirmar)}</button>`,
        aoAbrir(el) { $('#m-ok', el).addEventListener('click', () => { const txt = $('#m-txt', el).value.trim(); C.fecharCamada(); aoConfirmar(txt); }); },
      });
      return;
    }
    C.modal({
      titulo,
      sub: comAnexo ? 'Regra atual do RDO: motivo e comprovante são obrigatórios.' : 'Motivo obrigatório (sugestão S15). Hoje é um prompt() do navegador marcado “opcional”.',
      corpo: `<label class="campo"><span>Motivo</span><select id="m-tipo"><option value="">Escolha…</option>${MOTIVOS.map((m) => `<option>${m}</option>`).join('')}</select></label>
        <label class="campo" id="m-campo"><span>Detalhe para quem enviou</span><textarea id="m-txt" placeholder="O que está errado e o que fazer para corrigir"></textarea><small id="m-erro" hidden></small></label>
        ${comAnexo ? `<label class="campo"><span>Comprovante (RESULTADO_RDO)</span><input type="file" id="m-anexo" accept=".pdf,image/*"><small>No protótipo o arquivo não é enviado.</small></label>` : ''}`,
      pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--err" id="m-ok">${ic('close')}${esc(confirmar)}</button>`,
      aoAbrir(el) {
        $('#m-ok', el).addEventListener('click', () => {
          const tipo = $('#m-tipo', el).value;
          const txt = $('#m-txt', el).value.trim();
          const erros = [];
          if (!tipo) erros.push('escolha o motivo');
          if (txt.length < 10) erros.push('escreva o detalhe (mínimo 10 letras)');
          if (comAnexo && !$('#m-anexo', el).files.length) erros.push('anexe o comprovante');
          if (erros.length) {
            $('#m-campo', el).classList.add('campo--erro');
            const e = $('#m-erro', el); e.hidden = false; e.textContent = 'Falta: ' + erros.join(', ') + '.';
            return;
          }
          C.fecharCamada();
          aoConfirmar(tipo + ': ' + txt);
        });
      },
    });
  }

  function agir(s, acao, extra) {
    if (acao === 'assumir') {
      s.assumido = { por: appRef.usuario.nome, em: agoraISO() }; s.novo = false;
      registrar(s, 'Assumiu o atendimento'); C.toast('Atendimento assumido. Próximo passo: pesquisa RDO.', 'person'); redesenhar();
    } else if (acao === 'rdo-sim') {
      s.rdo = { aprovado: true, por: appRef.usuario.nome, em: agoraISO() };
      registrar(s, 'RDO aprovado'); redesenhar();
      if (C.on('S23')) desfazer('RDO aprovado. A decisão por cliente foi liberada.', () => { s.rdo = null; s.historico.pop(); redesenhar(); });
      else C.toast('RDO aprovado.', 'check_circle');
    } else if (acao === 'rdo-nao') {
      pedirMotivo('Reprovar no RDO', 'Reprovar no RDO', true, (m) => {
        s.rdo = { aprovado: false, por: appRef.usuario.nome, em: agoraISO(), obs: m };
        registrar(s, 'RDO reprovado. Motivo: ' + m + ' Comprovante anexado.'); C.toast('Reprovado no RDO. Solicitação encerrada.', 'cancel'); redesenhar();
      });
    } else if (acao === 'cli') {
      const { cliente, status } = extra;
      const gravar = (obs) => {
        s.decisoes[cliente] = { status, obs, por: appRef.usuario.nome, em: agoraISO() };
        registrar(s, cliente + ': ' + status + (obs ? '. Motivo: ' + obs : '')); C.toast(cliente + ': ' + status, status === 'aprovado' ? 'check_circle' : 'cancel'); redesenhar();
      };
      if (status === 'reprovado') pedirMotivo('Reprovar para ' + cliente, 'Reprovar ' + cliente, false, gravar); else gravar('');
    } else if (acao === 'limpar-cli') {
      const ant = s.decisoes[extra]; delete s.decisoes[extra];
      registrar(s, extra + ': decisão desfeita (antes: ' + ant.status + ')'); redesenhar();
    } else if (acao === 'aprovar-todos' || acao === 'reprovar-todos') {
      const status = acao === 'aprovar-todos' ? 'aprovado' : 'reprovado';
      const gravar = (obs) => {
        if (s.modulo === 'terceiro') s.clientes.forEach((c) => { if (!s.decisoes[c]) s.decisoes[c] = { status, obs, por: appRef.usuario.nome, em: agoraISO() }; });
        else s.decisoes._unica = { status, obs, por: appRef.usuario.nome, em: agoraISO() };
        registrar(s, (s.modulo === 'terceiro' ? 'Todos os clientes pendentes: ' : 'Cadastro ') + status + (obs ? '. Motivo: ' + obs : ''));
        C.toast('Decisão gravada: ' + status, status === 'aprovado' ? 'check_circle' : 'cancel'); redesenhar();
      };
      if (status === 'reprovado') pedirMotivo(s.modulo === 'terceiro' ? 'Reprovar todos os clientes pendentes' : 'Reprovar o cadastro', 'Reprovar', false, gravar); else gravar('');
    } else if (acao === 'correcao') {
      const marc = s.documentos.filter((d) => d.estado !== 'recebido');
      C.modal({
        titulo: 'Pedir correção ao solicitante',
        sub: 'Sugestão S16: pausa a análise sem reprovar. ' + esc(s.solicitante.nome) + ' vê o pedido em Minhas solicitações.',
        corpo: `<fieldset class="campo" style="border:0;padding:0;margin:0"><span>O que corrigir</span>${s.documentos.map((d) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" ${marc.includes(d) ? 'checked' : ''}> ${esc(d.rotulo)} ${C.chip(DOC_ESTADO[d.estado].tom, DOC_ESTADO[d.estado].rot)}</label>`).join('')}</fieldset>
          <label class="campo"><span>Mensagem</span><textarea id="c-txt">${esc(marc.length ? 'Por favor, reenvie: ' + marc.map((d) => d.rotulo + ' (' + DOC_ESTADO[d.estado].rot.toLowerCase() + ')').join(', ') + '.' : '')}</textarea></label>`,
        pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="c-ok">${ic('send')}Enviar pedido</button>`,
        aoAbrir(el) {
          $('#c-ok', el).addEventListener('click', () => {
            s.correcao = $('#c-txt', el).value.trim() || 'Correção pedida.';
            registrar(s, 'Pediu correção: ' + s.correcao); C.fecharCamada(); C.toast('Pedido de correção enviado a ' + s.solicitante.nome, 'send'); redesenhar();
          });
        },
      });
    } else if (acao === 'renovacao') {
      registrar(s, 'Abriu renovação de pesquisa (tipo renovação, fluxo existente)');
      C.toast('Renovação aberta pelo fluxo existente (tipo_pesquisa = renovação)', 'sync'); redesenhar();
    } else if (acao === 'imprimir') {
      window.print();
    } else if (acao === 'fechar') {
      st.sel = null; if (janela) { janela = null; C.fecharCamada(); } location.hash = '#/analise';
    }
  }
  function desfazer(msg, fn) {
    C.$$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = `${ic('check_circle')}${esc(msg)} <button class="btn" style="min-height:30px;margin-left:8px">${ic('undo')}Desfazer</button>`;
    document.body.appendChild(t);
    t.querySelector('button').addEventListener('click', () => { t.remove(); fn(); C.toast('Desfeito.', 'undo'); });
    setTimeout(() => t.remove(), 6000);
  }

  // ------------------------------------------------------------------------
  // Gaveta de filtros (padrão V2)
  // ------------------------------------------------------------------------
  function chipsFiltro(campo, opcoes) {
    return `<div class="atalhos">${opcoes.map(([v, r]) => {
      const n = D.SOLICITACOES.filter((s) => passa(s, campo) && ({
        situacoes: () => C.situacaoDe(s) === v, clientes: () => s.clientes.includes(v), origens: () => s.origem === v,
        tipos: () => s.tipoPesquisa === v, pre: () => C.piorTom(C.preAnalise(s)) === v,
      })[campo]()).length;
      const on = st.f[campo].includes(v);
      if (!n && !on) return '';
      return `<button class="chipf" data-f="${campo}" data-v="${esc(v)}" aria-pressed="${on}">${esc(r)} <span class="n">${n}</span></button>`;
    }).join('')}</div>`;
  }
  function abrirFiltros() {
    const total = D.SOLICITACOES.length;
    const corpo = () => `
      <label class="campo"><span>Busca livre</span><input id="f-busca" type="search" value="${esc(st.busca)}" placeholder="Número, nome, placa, dígitos do CPF"></label>
      <div class="secao-f"><h3>Principais</h3>
        <div class="campo"><span>Intervalo de datas (data de chegada)</span>
          <div class="atalhos">${[['Hoje', 0], ['Semana', 6], ['Mês', 29], ['Trimestre', 89], ['Ano', 364]].map(([r, d]) => `<button class="chipf" data-per="${d}">${r}</button>`).join('')}</div>
          <div class="linha2" style="margin-top:6px"><label class="campo"><span>De</span><input type="date" id="f-de" value="${st.f.de}"></label><label class="campo"><span>Até</span><input type="date" id="f-ate" value="${st.f.ate}"></label></div>
        </div>
        <label class="campo"><span>Motorista</span><input id="f-motorista" list="dl-mot" value="${esc(st.f.motorista)}"><datalist id="dl-mot">${D.SOLICITACOES.filter((s) => s.condutor).map((s) => `<option value="${esc(s.condutor.nome)}">`).join('')}</datalist></label>
        <label class="campo"><span>Placa</span><input id="f-placa" value="${esc(st.f.placa)}" placeholder="Cavalo ou carreta"></label>
        <label class="campo"><span>Proprietário</span><input id="f-proprietario" value="${esc(st.f.proprietario)}"></label>
      </div>
      <div class="secao-f"><h3>Situação ${C.etq('3.17')}</h3>${chipsFiltro('situacoes', Object.entries(D.SITUACOES).map(([k, v]) => [k, v.rotulo]))}</div>
      <div class="secao-f"><h3>Pré-análise</h3>${chipsFiltro('pre', [['err', 'Com impedimento'], ['warn', 'Pede atenção'], ['ok', 'Sem pendência']])}</div>
      <div class="secao-f"><h3>Cliente</h3>${chipsFiltro('clientes', ['MERCADO LIVRE', 'SHOPEE', 'AMAZON', 'JOMED'].map((c) => [c, c]))}</div>
      <div class="secao-f"><h3>Tipo de pesquisa</h3>${chipsFiltro('tipos', Object.entries(D.TIPOS_PESQUISA))}</div>
      <div class="secao-f"><h3>Origem</h3>${chipsFiltro('origens', [['forms', 'Microsoft Forms'], ['portal', 'Portal']])}</div>
      <p class="mudo" style="font-size:.84rem">Os filtros valem para esta tela e ficam guardados neste navegador.</p>`;
    const g = C.gaveta({
      titulo: 'Filtros',
      sub: `<span id="f-conta">${lista().length} de ${total} solicitações no filtro</span>`,
      corpo: corpo(),
      pe: `<button class="btn" id="f-limpar">${ic('close')}Limpar filtros</button><button class="btn btn--pri" data-fechar>Aplicar e fechar</button>`,
      aoFechar: () => desenhar(),
    });
    const ligar = () => {
      const atual = () => { $('#f-conta', g).textContent = `${lista().length} de ${total} solicitações no filtro`; };
      $('#f-busca', g).addEventListener('input', (e) => { st.busca = e.target.value; atual(); });
      ['de', 'ate', 'motorista', 'placa', 'proprietario'].forEach((k) => $('#f-' + k, g).addEventListener('input', (e) => { st.f[k] = e.target.value; atual(); }));
      $$('[data-per]', g).forEach((b) => b.addEventListener('click', () => {
        const d = Number(b.dataset.per);
        st.f.ate = D.HOJE.toISOString().slice(0, 10);
        st.f.de = new Date(D.HOJE.getTime() - d * 86400000).toISOString().slice(0, 10);
        $('#f-de', g).value = st.f.de; $('#f-ate', g).value = st.f.ate; atual();
      }));
      $$('[data-f]', g).forEach((b) => b.addEventListener('click', () => {
        const arr = st.f[b.dataset.f];
        const i = arr.indexOf(b.dataset.v);
        if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v);
        const rolagem = $('.gaveta__corpo', g).scrollTop;
        $('.gaveta__corpo', g).innerHTML = corpo(); ligar(); $('.gaveta__corpo', g).scrollTop = rolagem;
        const foco = $(`[data-f="${b.dataset.f}"][data-v="${b.dataset.v}"]`, g); if (foco) foco.focus();
        atual();
      }));
    };
    ligar();
    $('#f-limpar', g).addEventListener('click', () => { limpar(); $('.gaveta__corpo', g).innerHTML = corpo(); ligar(); $('#f-conta', g).textContent = `${lista().length} de ${total} solicitações no filtro`; });
  }
  function limpar() {
    st.busca = ''; st.kpi = null;
    st.f = { de: '', ate: '', motorista: '', placa: '', proprietario: '', situacoes: [], clientes: [], origens: [], tipos: [], pre: [] };
  }
  function filtrosAtivos() {
    const f = st.f;
    const c = [];
    if (st.kpi) c.push(['kpi', null, 'Indicador: ' + { pendentes: 'Pendentes', emanalise: 'Em análise', aprovadas: 'Aprovadas', reprovadas: 'Reprovadas' }[st.kpi]]);
    if (f.de || f.ate) c.push(['data', null, 'Chegada ' + (f.de ? C.fmtData(f.de) : '…') + ' a ' + (f.ate ? C.fmtData(f.ate) : '…')]);
    ['motorista', 'placa', 'proprietario'].forEach((k) => f[k] && c.push([k, null, k[0].toUpperCase() + k.slice(1) + ': ' + f[k]]));
    f.situacoes.forEach((v) => c.push(['situacoes', v, D.SITUACOES[v].rotulo]));
    f.clientes.forEach((v) => c.push(['clientes', v, v]));
    f.origens.forEach((v) => c.push(['origens', v, v === 'forms' ? 'Forms' : 'Portal']));
    f.tipos.forEach((v) => c.push(['tipos', v, D.TIPOS_PESQUISA[v]]));
    f.pre.forEach((v) => c.push(['pre', v, { err: 'Com impedimento', warn: 'Pede atenção', ok: 'Sem pendência' }[v]]));
    if (!c.length) return '';
    return `<div class="filtros-ativos" aria-label="Filtros ativos"><span class="mudo">Filtrando:</span>${c.map(([k, v, r]) => `<button data-tirar="${k}" data-v="${esc(v || '')}" aria-label="Remover filtro ${esc(r)}">${esc(r)} ${ic('close', 'p')}</button>`).join('')}<button class="btn btn--fantasma" data-limpar style="min-height:28px">Limpar tudo</button></div>`;
  }

  // Filtros salvos (no navegador)
  const PRONTOS = {
    'Fora do prazo': () => { limpar(); st.ordem = { col: 'espera', dir: 'desc' }; st.kpi = 'pendentes'; },
    'Esperando RDO': () => { limpar(); st.f.situacoes = ['aguardando_rdo']; },
    'Shopee e Amazon pendentes': () => { limpar(); st.f.situacoes = ['pendente_shopee', 'pendente_amazon']; },
    'Com impedimento': () => { limpar(); st.f.pre = ['err']; },
  };
  function salvosDoUsuario() { return C.PREF.ler('filtrosSalvos', {}); }

  // ------------------------------------------------------------------------
  // Página
  // ------------------------------------------------------------------------
  function desenhar() {
    const el = elPagina;
    // Janela aberta a partir de outra tela (painel de um formulário): só ela
    // se redesenha; a página da análise nem está no documento.
    if (!el || !el.isConnected) {
      const s0 = st.sel ? D.SOLICITACOES.find((x) => x.id === st.sel) : null;
      if (s0) janelaDetalhe(s0);
      if (aoMudarExterno) aoMudarExterno();
      return;
    }
    const itens = lista();
    if (st.sel && !D.SOLICITACOES.find((s) => s.id === st.sel)) st.sel = null;
    const s = st.sel ? D.SOLICITACOES.find((x) => x.id === st.sel) : null;
    const n = contarFiltros();
    const cont = (m) => D.SOLICITACOES.filter((x) => (m === 'todos' || x.modulo === m) && !C.finalizada(x)).length;
    const salvos = salvosDoUsuario();
    const rolagemGrade = $('#grade-caixa') ? $('#grade-caixa').scrollTop : 0;

    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px">${C.etq('3.1')}<span class="mudo" style="font-size:.84rem">Indicadores clicáveis: filtram a grade.</span></div>
      ${kpis()}
      <div class="abas" role="tablist" aria-label="Módulo">
        ${[['todos', 'Todos'], ['terceiro', 'Terceiro'], ['agregado', 'Agregado'], ['candidato', 'Candidato']].map(([k, r]) => `<button role="tab" aria-selected="${st.modulo === k}" data-mod="${k}">${r}<span class="cont">${cont(k)}</span></button>`).join('')}
      </div>
      <div class="ferramentas">
        <div class="busca">${ic('search')}<label class="sr" for="busca-grade">Buscar na lista</label><input id="busca-grade" type="search" placeholder="Buscar nesta lista" value="${esc(st.busca)}"></div>
        <button class="btn ${n ? 'btn--pri' : ''}" id="btn-filtros" aria-haspopup="dialog">${ic('filter_list')}Filtros${n ? `<span class="selo">${n}</span>` : ''}</button>${C.etq('3.3')}
        <label class="sr" for="sel-salvos">Filtros salvos</label>
        <select id="sel-salvos" class="btn" style="padding-right:8px"><option value="">Filtros salvos…</option>${Object.keys(PRONTOS).map((k) => `<option>${esc(k)}</option>`).join('')}${Object.keys(salvos).map((k) => `<option value="u:${esc(k)}">★ ${esc(k)}</option>`).join('')}<option value="__salvar">+ Salvar o filtro atual</option></select>
        <div class="direita">
          <div class="seg" role="group" aria-label="Densidade da grade">${C.etq('3.2')}
            <button data-dens="confortavel" aria-pressed="${document.documentElement.dataset.densidade !== 'compacta'}" title="Confortável">${ic('density_large', 'p')}<span>Confortável</span></button>
            <button data-dens="compacta" aria-pressed="${document.documentElement.dataset.densidade === 'compacta'}" title="Compacta">${ic('density', 'p')}<span>Compacta</span></button>
          </div>
          ${C.on('S20') ? `<button class="btn" id="btn-exportar">${ic('download')}Exportar</button>` : ''}
          <label class="sr" for="sel-sim">Simular estado da grade</label>
          <select id="sel-sim" class="btn" title="Protótipo: mostra os estados da grade">${[['normal', 'Estado: normal'], ['carregando', 'Estado: carregando'], ['vazio', 'Estado: vazio'], ['erro', 'Estado: erro']].map(([k, r]) => `<option value="${k}" ${st.simEstado === k ? 'selected' : ''}>${r}</option>`).join('')}</select>
        </div>
      </div>
      ${filtrosAtivos()}
      ${st.marcadas.size && C.on('S22') ? `<div class="lote" role="region" aria-label="Ações em lote"><b>${st.marcadas.size} selecionada${st.marcadas.size > 1 ? 's' : ''}</b>${C.etq('3.14')}
        <button class="btn" data-lote="assumir">${ic('person')}Assumir</button><button class="btn" data-lote="exportar">${ic('download')}Exportar</button><button class="btn" data-lote="zip">${ic('attach_file')}Baixar documentos (ZIP)</button>
        <button class="btn" disabled title="Só quando todas já passaram pelo RDO">${ic('check')}Aprovar em lote</button><button class="btn btn--fantasma" data-lote="limpar" style="margin-left:auto">Limpar seleção</button></div>` : ''}
      <div class="analise ${s && C.on('S11') ? '' : 'analise--so-lista'}">
        <div style="min-width:0;display:flex;flex-direction:column;gap:6px">
          <div class="mudo" style="font-size:.84rem;display:flex;gap:8px;align-items:center">${itens.length} solicitaç${itens.length === 1 ? 'ão' : 'ões'} · ordem: ${esc({ urgencia: 'urgência', nome: 'nome', espera: 'espera', situacao: 'situação', chegada: 'chegada', pre: 'pré-análise' }[st.ordem.col])} ${C.etq('3.4')}${C.on('S21') ? '<span style="margin-left:auto"><kbd>J</kbd> <kbd>K</kbd> navegam</span>' : ''}</div>
          ${grade(itens)}
        </div>
        ${s && C.on('S11') ? detalhe(s) : ''}
      </div>`;

    if ($('#grade-caixa')) $('#grade-caixa').scrollTop = rolagemGrade;
    ligar(el, s);
    if (s && !C.on('S11')) janelaDetalhe(s);
    else if (janela) { const j = janela; janela = null; if (j.isConnected) C.fecharCamada(); }
  }

  // Sem S11: o detalhe abre numa janela de 620px, como o modal de hoje.
  let janela = null;
  let janelaVolta = null;   // o que fazer ao fechar quando veio de outra tela
  let aoMudarExterno = null; // redesenhar a tela que abriu a janela
  function janelaDetalhe(s) {
    if (janela && janela.isConnected && janela.dataset.id === s.id) {
      const c = $('.modal__corpo', janela);
      const topo = c.scrollTop;
      c.innerHTML = detalhe(s);
      c.scrollTop = topo;
      ligarDetalhe(janela, s);
      return;
    }
    janela = C.modal({
      titulo: 'Solicitação ' + s.id,
      sub: esc(C.rotuloModulo(s.modulo)) + ' · ' + esc(s.solicitante.email),
      corpo: detalhe(s),
      aoAbrir: (m) => { m.classList.add('modal--detalhe'); m.dataset.id = s.id; },
      aoFechar: () => {
        janela = null;
        const volta = janelaVolta; janelaVolta = null;
        const mudou = aoMudarExterno; aoMudarExterno = null;
        st.sel = null;
        if (volta) { volta(); if (mudou) mudou(); return; }
        // Só volta para a lista se ainda estamos na Análise: fechar por troca
        // de tela não deve navegar de novo.
        if (C.app.rotaAtual === 'analise') location.hash = '#/analise';
      },
    });
    ligarDetalhe(janela, s);
  }

  function ligar(el, s) {
    $$('[data-kpi]', el).forEach((b) => b.addEventListener('click', () => { st.kpi = st.kpi === b.dataset.kpi ? null : b.dataset.kpi; desenhar(); }));
    $$('[data-abrir]', el).forEach((b) => b.addEventListener('click', () => { location.hash = '#/analise/' + b.dataset.abrir; }));
    $$('[data-mod]', el).forEach((b) => b.addEventListener('click', () => { st.modulo = b.dataset.mod; desenhar(); }));
    const bg = $('#busca-grade', el);
    bg.addEventListener('input', () => { st.busca = bg.value; const p = bg.selectionStart; desenhar(); const nb = $('#busca-grade'); nb.focus(); nb.setSelectionRange(p, p); });
    $('#btn-filtros', el).addEventListener('click', abrirFiltros);
    $$('[data-dens]', el).forEach((b) => b.addEventListener('click', () => { document.documentElement.dataset.densidade = b.dataset.dens; C.PREF.gravar('densidade', b.dataset.dens); desenhar(); }));
    $('#sel-sim', el).addEventListener('change', (e) => { st.simEstado = e.target.value; desenhar(); });
    $$('[data-sim]', el).forEach((b) => b.addEventListener('click', () => { st.simEstado = 'carregando'; desenhar(); setTimeout(() => { st.simEstado = b.dataset.sim; desenhar(); }, 700); }));
    $$('[data-limpar]', el).forEach((b) => b.addEventListener('click', () => { limpar(); desenhar(); }));
    $$('[data-tirar]', el).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.tirar;
      if (k === 'kpi') st.kpi = null;
      else if (k === 'data') { st.f.de = ''; st.f.ate = ''; }
      else if (Array.isArray(st.f[k])) st.f[k] = st.f[k].filter((x) => x !== b.dataset.v);
      else st.f[k] = '';
      desenhar();
    }));
    $('#sel-salvos', el).addEventListener('change', (e) => {
      const v = e.target.value;
      if (v === '__salvar') {
        C.modal({
          titulo: 'Salvar o filtro atual', sub: 'Fica guardado neste navegador.',
          corpo: `<label class="campo"><span>Nome</span><input id="sv-nome" placeholder="Ex.: Shopee da semana"></label>`,
          pe: `<button class="btn" data-fechar>Cancelar</button><button class="btn btn--pri" id="sv-ok">${ic('save')}Salvar</button>`,
          aoAbrir(m) {
            $('#sv-ok', m).addEventListener('click', () => {
              const nome = $('#sv-nome', m).value.trim(); if (!nome) return $('#sv-nome', m).focus();
              const sv = salvosDoUsuario(); sv[nome] = { f: st.f, busca: st.busca, modulo: st.modulo }; C.PREF.gravar('filtrosSalvos', sv);
              C.fecharCamada(); C.toast('Filtro “' + nome + '” salvo', 'save'); desenhar();
            });
          },
        });
        e.target.value = '';
        return;
      }
      if (v.startsWith('u:')) { const sv = salvosDoUsuario()[v.slice(2)]; if (sv) { st.f = JSON.parse(JSON.stringify(sv.f)); st.busca = sv.busca; st.modulo = sv.modulo; } }
      else if (PRONTOS[v]) PRONTOS[v]();
      desenhar();
    });
    if ($('#btn-exportar', el)) $('#btn-exportar', el).addEventListener('click', () => exportar(lista()));
    $$('[data-ord]', el).forEach((b) => b.addEventListener('click', () => {
      const col = b.dataset.ord;
      st.ordem = st.ordem.col === col ? { col, dir: st.ordem.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: col === 'nome' ? 'asc' : 'desc' };
      desenhar();
    }));
    const mt = $('#marcar-todas', el);
    if (mt) mt.addEventListener('change', () => { lista().forEach((x) => (mt.checked ? st.marcadas.add(x.id) : st.marcadas.delete(x.id))); desenhar(); });
    $$('[data-marcar]', el).forEach((c) => {
      c.addEventListener('click', (e) => e.stopPropagation());
      c.addEventListener('change', () => { c.checked ? st.marcadas.add(c.dataset.marcar) : st.marcadas.delete(c.dataset.marcar); desenhar(); });
    });
    $$('[data-lote]', el).forEach((b) => b.addEventListener('click', () => {
      const ids = [...st.marcadas];
      const sel = D.SOLICITACOES.filter((x) => ids.includes(x.id));
      if (b.dataset.lote === 'assumir') { let n = 0; sel.forEach((x) => { if (!x.assumido && !C.finalizada(x)) { x.assumido = { por: appRef.usuario.nome, em: agoraISO() }; x.novo = false; registrar(x, 'Assumiu o atendimento (em lote)'); n++; } }); C.toast(n + ' assumida(s). As que já tinham responsável ficaram como estavam.', 'person'); }
      if (b.dataset.lote === 'exportar') exportar(sel);
      if (b.dataset.lote === 'zip') C.toast('O ZIP de documentos já existe no sistema; aqui é só simulação.', 'attach_file');
      st.marcadas.clear(); redesenhar();
    }));
    $$('tbody tr', el).forEach((tr) => {
      tr.addEventListener('click', () => { location.hash = '#/analise/' + tr.dataset.id; });
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = '#/analise/' + tr.dataset.id; });
    });
    if (!s || !C.on('S11')) return;
    ligarDetalhe(el, s);
  }

  function ligarDetalhe(el, s) {
    $$('[data-doc]', el).forEach((b) => b.addEventListener('click', () => { st.doc = b.dataset.doc; desenhar(); const f = $(`[data-doc="${b.dataset.doc}"]`); if (f) f.focus(); }));
    $$('[data-acao]', el).forEach((b) => b.addEventListener('click', () => agir(s, b.dataset.acao)));
    $$('[data-rdo]', el).forEach((b) => b.addEventListener('click', () => agir(s, b.dataset.rdo === 'sim' ? 'rdo-sim' : 'rdo-nao')));
    $$('[data-cli]', el).forEach((b) => b.addEventListener('click', () => agir(s, 'cli', { cliente: b.dataset.cli, status: b.dataset.st })));
    $$('[data-limpar-cli]', el).forEach((b) => b.addEventListener('click', () => agir(s, 'limpar-cli', b.dataset.limparCli)));
  }

  function exportar(itens) {
    const L = [['Número', 'Módulo', 'Motorista', 'CPF (mascarado)', 'Placa', 'Carreta', 'Proprietário', 'Clientes', 'Origem', 'Situação', 'Pré-análise', 'Chegada']];
    itens.forEach((s) => L.push([s.id, C.rotuloModulo(s.modulo), s.condutor ? s.condutor.nome : '', s.condutor ? s.condutor.cpf : '', s.veiculo ? s.veiculo.placa : '', s.carreta ? s.carreta.placa : '', s.proprietario ? s.proprietario.nome : '', s.clientes.join(' | '), s.origem, D.SITUACOES[C.situacaoDe(s)].rotulo, C.preAnalise(s).map((x) => x.titulo + ': ' + x.txt).join(' / '), C.fmtData(s.chegouEm, true)]));
    C.baixar('solicitacoes-exemplo.csv', C.csv(L), 'text/csv;charset=utf-8');
    C.toast(itens.length + ' linha(s) exportadas (dados fictícios)', 'download');
  }

  // Atalhos da tela
  document.addEventListener('atalho', (ev) => {
    if (appRef == null || appRef.rotaAtual !== 'analise') return;
    const e = ev.detail;
    const itens = lista();
    const i = itens.findIndex((x) => x.id === st.sel);
    if (e.key === 'j' || e.key === 'k') {
      const prox = itens[e.key === 'j' ? Math.min(itens.length - 1, i + 1) : Math.max(0, i - 1)];
      if (prox) { location.hash = '#/analise/' + prox.id; }
    } else if (e.key === 'f') { abrirFiltros(); }
    else if (e.key === 'a' && st.sel) { const s = itens[i] || D.SOLICITACOES.find((x) => x.id === st.sel); if (s && !s.assumido) agir(s, 'assumir'); }
    else if (e.key === 'Escape' && st.sel) { agir(null, 'fechar'); }
  });

  // Janela de detalhes reaproveitada pelo painel de cada formulário.
  window.DETALHE = {
    abrir(s, opc) {
      const o = opc || {};
      appRef = C.app;
      janelaVolta = o.aoFechar || null;
      aoMudarExterno = o.aoMudar || null;
      st.sel = s.id; st.doc = null;
      janelaDetalhe(s);
    },
  };

  window.PAGINAS.analise = (el, params, app) => {
    elPagina = el; appRef = app;
    st.sel = params[0] || null;
    st.doc = null;
    if (st.sel) { const s = D.SOLICITACOES.find((x) => x.id === st.sel); if (s && s.novo) s.novo = false; }
    desenhar();
    if (st.sel) {
      const tr = $(`tr[data-id="${st.sel}"]`, el);
      if (tr) { tr.scrollIntoView({ block: 'nearest' }); tr.focus({ preventScroll: true }); }
      if (window.innerWidth <= 1500) { const d = $('#detalhe'); if (d) d.scrollIntoView({ block: 'start' }); }
    }
  };
})();
