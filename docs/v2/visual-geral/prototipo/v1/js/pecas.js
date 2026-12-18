/* ============================================================================
   Peças do sistema de design que desenham DADO: KPI, minigráfico, barra
   segmentada, barra com meta, barras empilhadas e lista de barras.

   Tudo em CSS e SVG escrito à mão — nenhuma biblioteca de gráfico, nenhum CDN.
   Regras que valem para todas:
     - cor só com função, e nunca sozinha: sempre com rótulo, número ou ícone;
     - "sem dado" é "—", nunca zero;
     - todo gráfico tem alternativa em texto (aria-label ou a própria legenda).
   ========================================================================== */

(function () {
  const { esc, emTexto } = window.CVG;

  /* ---- KPI ---------------------------------------------------------------
     Um número herói, o rótulo, a variação contra o período anterior e um
     minigráfico. A cor do número só muda quando o número PEDE AÇÃO.          */
  function kpi(o) {
    const v = o.variacao;
    // Em "esperando", subir é ruim; em "aprovação", subir é bom. Quem manda é
    // o campo "subirEhBom", não o sinal do número.
    const bom = v == null ? null : (o.subirEhBom === false ? v < 0 : v > 0);
    const varia = v == null ? ''
      : `<span class="kpi__var kpi__var--${bom ? 'ok' : 'err'}" title="contra o período anterior de mesmo tamanho">
           ${ic(v > 0 ? 'arrow_up' : v < 0 ? 'arrow_down' : 'swap_vert')}${Math.abs(v)}%</span>`;
    return `<div class="kpi ${o.tom ? 'kpi--' + o.tom : ''}" ${o.etiqueta ? '' : ''}>
      ${o.tom ? '<span class="kpi__marca"></span>' : ''}
      <div class="kpi__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}${o.etiqueta ? window.CVG.etq(o.etiqueta) : ''}</div>
      <div class="kpi__linha"><div class="kpi__val num">${o.valor == null ? '—' : esc(String(o.valor))}</div>${varia}</div>
      <div class="kpi__apoio">${o.apoio || ''}</div>
      ${o.serie ? minigrafico(o.serie, o.tom) : ''}
    </div>`;
  }

  /* ---- Minigráfico (sparkline) -------------------------------------------
     Uma polyline num viewBox de 100x28. Sem eixo e sem marca: é forma, não
     leitura precisa — o número exato está no KPI logo acima.                 */
  function minigrafico(serie, tom) {
    const v = serie.filter((n) => typeof n === 'number');
    if (v.length < 2) return '';
    const max = Math.max(...v), min = Math.min(...v);
    const amp = max - min || 1;
    const pts = v.map((n, i) => {
      const x = (i / (v.length - 1)) * 100;
      const y = 26 - ((n - min) / amp) * 24;
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    return `<svg class="mini mini--${tom || 'neu'}" viewBox="0 0 100 28" preserveAspectRatio="none"
      role="img" aria-label="Tendência do período: ${v.length} pontos, de ${min} a ${max}">
      <polyline points="${pts.join(' ')}"/>
      <circle cx="100" cy="${(26 - ((v[v.length - 1] - min) / amp) * 24).toFixed(1)}" r="2.2"/>
    </svg>`;
  }

  /* ---- Barra segmentada de situações -------------------------------------
     UM elemento proporcional no lugar de oito cartões. Cada fatia é um botão:
     clicar filtra, Shift/Ctrl soma. A legenda embaixo é a alternativa em
     texto — quem não enxerga a barra lê a contagem e o percentual.           */
  function barraSituacoes(faixas, conta, detalhe, total, ativas) {
    if (!total) return window.CVG.estado('vazio', 'Nenhuma solicitação no período', 'Escolha outro intervalo acima.');
    const pct = (n) => (n / total) * 100;
    const fatias = faixas.filter((f) => conta[f.id] > 0).map((f) => {
      const n = conta[f.id];
      const det = Object.entries(detalhe[f.id] || {})
        .map(([k, q]) => window.DADOS.SITUACOES[k].rotulo + ': ' + q).join(' · ');
      const on = ativas.includes(f.id);
      return `<button type="button" class="bs__fatia bs__fatia--${f.tom}" style="flex:${n}"
        data-faixa="${f.id}" aria-pressed="${on}" title="${esc(f.rotulo)} — ${n} (${pct(n).toFixed(0)}%)${det && det !== f.rotulo + ': ' + n ? '\n' + det : ''}">
        <span class="bs__n num">${pct(n) >= 4 ? n : ''}</span></button>`;
    }).join('');
    const legenda = faixas.filter((f) => conta[f.id] > 0).map((f) => {
      const n = conta[f.id];
      const on = ativas.includes(f.id);
      return `<button type="button" class="bs__leg" data-faixa="${f.id}" aria-pressed="${on}">
        <i class="bs__cor bs__cor--${f.tom}"></i>${esc(f.rotulo)}
        <b class="num">${n}</b><span class="num">${pct(n).toFixed(0)}%</span></button>`;
    }).join('');
    return `<div class="bs">
      <div class="bs__barra" role="img" aria-label="Situações: ${faixas.filter((f) => conta[f.id] > 0)
        .map((f) => f.rotulo + ' ' + conta[f.id]).join(', ')}. Total ${total}.">${fatias}</div>
      <div class="bs__legenda">${legenda}</div>
    </div>`;
  }

  /* ---- Barra de tempo com META -------------------------------------------
     A marca da meta é uma linha vertical sobre o trilho. A barra muda de cor
     ao ultrapassar — e o rótulo diz "acima da meta", porque a cor não basta. */
  function barraMeta(o) {
    const max = Math.max(o.valor || 0, o.meta || 0, o.max || 0) * 1.12 || 1;
    if (o.valor == null) {
      return `<div class="bm"><div class="bm__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}</div>
        <div class="bm__trilho"></div><div class="bm__val">—<small>sem dado no período</small></div></div>`;
    }
    const estourou = o.meta != null && o.valor > o.meta;
    return `<div class="bm ${estourou ? 'bm--fora' : ''}">
      <div class="bm__rot">${esc(o.rotulo)}${o.info ? window.CVG.info(o.info) : ''}</div>
      <div class="bm__trilho">
        <div class="bm__barra" style="width:${Math.min(100, (o.valor / max) * 100).toFixed(1)}%"></div>
        ${o.meta != null ? `<span class="bm__meta" style="left:${Math.min(100, (o.meta / max) * 100).toFixed(1)}%"
          title="Meta da previsão interna: ${emTexto(o.meta)}"></span>` : ''}
        ${o.p90 != null ? `<span class="bm__p90" style="left:${Math.min(100, (o.p90 / max) * 100).toFixed(1)}%"
          title="P90: ${emTexto(o.p90)} — 9 em cada 10 ficaram abaixo disso"></span>` : ''}
      </div>
      <div class="bm__val"><b class="num">${emTexto(o.valor)}</b>
        <small>${o.meta == null ? (o.apoio || '') : estourou
          ? 'acima da meta de ' + emTexto(o.meta)
          : 'dentro da meta de ' + emTexto(o.meta)}</small></div>
    </div>`;
  }

  /* ---- Barras empilhadas (distribuição) ---------------------------------- */
  function empilhada(segmentos, total, rotulo) {
    if (!total) return '<p class="mudo">Sem dado no período.</p>';
    return `<div class="emp" role="img" aria-label="${esc(rotulo || '')}: ${segmentos
      .map((s) => s.rotulo + ' ' + s.n).join(', ')}">
      ${segmentos.filter((s) => s.n > 0).map((s) => `<span class="emp__s emp__s--${s.tom}" style="flex:${s.n}"
        title="${esc(s.rotulo)}: ${s.n} (${((s.n / total) * 100).toFixed(0)}%)">${(s.n / total) > 0.1 ? s.n : ''}</span>`).join('')}
    </div>`;
  }

  /* ---- Lista de barras (ranking) ----------------------------------------- */
  function listaBarras(itens, opts) {
    const o = opts || {};
    if (!itens.length) return '<p class="mudo">Sem dado no período.</p>';
    const max = Math.max(...itens.map((i) => i.total || i.valor || 0)) || 1;
    return `<ul class="lb">${itens.map((i) => {
      const segs = i.segmentos
        ? i.segmentos.filter((s) => s.n > 0).map((s) => `<span class="lb__s lb__s--${s.tom}" style="flex:${s.n}"
            title="${esc(s.rotulo)}: ${s.n}"></span>`).join('')
        : `<span class="lb__s lb__s--andamento" style="flex:1"></span>`;
      const larg = ((i.total || i.valor) / max) * 100;
      return `<li class="lb__i">
        <span class="lb__nome">${i.html || esc(i.nome)}</span>
        <span class="lb__barra"><span class="lb__fill" style="width:${larg.toFixed(1)}%">${segs}</span></span>
        <span class="lb__v num">${esc(String(i.rotuloValor != null ? i.rotuloValor : i.total || i.valor))}</span>
        ${o.apoio ? `<span class="lb__ap">${esc(i.apoio || '')}</span>` : ''}
      </li>`;
    }).join('')}</ul>`;
  }

  /* ---- Barra de idade de uma linha (mais antigas paradas) ---------------- */
  function barraIdade(min, meta) {
    const prop = Math.min(1, min / Math.max(meta * 2, 1));
    const tom = min > meta * 2 ? 'err' : min > meta ? 'warn' : 'ok';
    return `<span class="bi bi--${tom}" title="${emTexto(min)} aberta, previsão de ${emTexto(meta)}">
      <span class="bi__f" style="width:${(prop * 100).toFixed(0)}%"></span></span>`;
  }

  /* ---- Foto do condutor segurando a CNH ----------------------------------
     O anexo FOTO_CONDUTOR_CNH do formulário ("Foto segurando a CNH"), no topo
     do card Condutor: quem analisa vê o ROSTO do motorista ao lado do
     documento. Protótipo: sem foto de gente de verdade, a imagem é um desenho
     de exemplo. Sem anexo, o espaço fica reservado e diz que a foto não veio.
     Clicar amplia e reduz dentro da própria janela.                          */
  function fotoCnh(anexada) {
    if (!anexada) {
      return `<div class="foto-cnh foto-cnh--vazia" role="img" aria-label="Foto segurando a CNH ainda não anexada">
        ${ic('person')}<span><b>Foto segurando a CNH</b>ainda não anexada</span></div>`;
    }
    return `<button type="button" class="foto-cnh" data-foto-cnh aria-expanded="false"
        title="Ampliar a foto" aria-label="Foto do condutor segurando a CNH. Clique para ampliar">
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="160" height="110" fill="#dfe5ec"/>
        <circle cx="62" cy="40" r="18" fill="#9aa8b8"/>
        <path d="M28 110c2-26 16-40 34-40s32 14 34 40z" fill="#9aa8b8"/>
        <g transform="rotate(-8 112 70)">
          <rect x="88" y="52" width="52" height="34" rx="4" fill="#f4f7fa" stroke="#7d8da0" stroke-width="1.5"/>
          <rect x="93" y="58" width="13" height="16" rx="2" fill="#b8c4d1"/>
          <rect x="110" y="59" width="24" height="3" rx="1.5" fill="#b8c4d1"/>
          <rect x="110" y="65" width="18" height="3" rx="1.5" fill="#b8c4d1"/>
          <rect x="110" y="71" width="22" height="3" rx="1.5" fill="#b8c4d1"/>
        </g>
        <path d="M84 84c4-6 10-8 14-6l-6 12z" fill="#9aa8b8"/>
      </svg>
      <span class="foto-cnh__leg">${ic('visibility')}Foto segurando a CNH · exemplo</span>
    </button>`;
  }
  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-foto-cnh]');
    if (!f) return;
    const grande = f.classList.toggle('foto-cnh--grande');
    f.setAttribute('aria-expanded', String(grande));
    f.title = grande ? 'Reduzir a foto' : 'Ampliar a foto';
  });

  /* ---- Cards do cadastro: espelho do FORMULÁRIO ------------------------------
     Os cards mostram as MESMAS perguntas e anexos do formulário de cada módulo
     (src/campos.js e os documentos de cada módulo), agrupados pelo ESCOPO —
     o mesmo campo que /admin/formulario usa:

       motorista  -> card Condutor      veiculo -> card Cavalo
       carreta    -> card Carreta       seção Proprietário -> card Proprietário

     Por isso:
       - cada formulário mostra só o que ELE pergunta (o agregado não tem TAG
         nem rastreador; o candidato não tem veículo; só terceiro e candidato
         pedem a foto segurando a CNH);
       - o tipo de pesquisa recorta: "só motorista" não tem card de veículo,
         "só carreta" não tem cavalo;
       - dois veículos no mesmo formulário = um card para cada;
       - pergunta nova criada na configuração cai sozinha no card do escopo
         dela. Exemplo aqui: "Chassi" (marcado como novo), que o formulário
         ainda NÃO pergunta.
     Dado pessoal: CPF, PIS e nº da CNH mascarados; CNPJ inteiro. Fictício.   */
  const FORM = {
    terceiro: {
      condutor: [['condutor_nome', 'Condutor'], ['condutor_cpf', 'CPF'], ['condutor_telefone', 'Contato'],
        ['condutor_email', 'E-mail'], ['cnh_numero', 'Nº da CNH'], ['cnh_categoria', 'Categoria'], ['cnh_validade', 'Validade da CNH']],
      cavalo: [['placa_cavalo', 'Placa'], ['chassi_cavalo', 'Chassi', 'novo'], ['tag', 'TAG de pedágio'],
        ['rastreador', 'Rastreador'], ['rastreador_id', 'Rastreador ID']],
      carreta: [['placa_carreta', 'Placa'], ['chassi_carreta', 'Chassi', 'novo']],
      proprietario: [['proprietario_nome', 'Proprietário'], ['proprietario_documento', 'CPF / CNPJ'],
        ['proprietario_telefone', 'Contato'], ['proprietario_pis', 'Código PIS']],
      // na ordem do inventário (src/validacao.js, TIPOS_DOCUMENTO: do mais ao menos anexado)
      docs: [['CNH', 'CNH do condutor', 'motorista', true], ['CRLV_CAVALO', 'CRLV do cavalo', 'veiculo', true],
        ['COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'motorista', false],
        ['CRLV_CARRETA', 'CRLV da carreta', 'carreta', true],
        ['FOTO_CONDUTOR_CNH', 'Foto segurando a CNH', 'motorista', false], ['ANTT', 'ANTT', 'veiculo', true],
        ['CERT_DIRECAO_SEGURA', 'Direção Segura (SEST SENAT)', 'motorista', true, ['MERCADO LIVRE', 'SHOPEE', 'AMAZON']]],
    },
    agregado: {
      condutor: [['condutor_nome', 'Nome do condutor'], ['condutor_cpf', 'CPF do condutor'],
        ['condutor_telefone', 'Número do condutor'], ['condutor_email', 'E-mail do condutor']],
      cavalo: [['placa_cavalo', 'Placa'], ['chassi_cavalo', 'Chassi', 'novo']],
      carreta: [['placa_carreta', 'Placa'], ['chassi_carreta', 'Chassi', 'novo']],
      proprietario: [['proprietario_nome', 'Nome do proprietário'], ['conta_pambank', 'Conta PamBank']],
      docs: [['CNH', 'CNH do condutor', 'motorista', true], ['CERT_DIRECAO_SEGURA', 'Curso de Direção Segura', 'motorista', true],
        ['CERT_ACIDENTE_RODOVIA', 'Curso de Acidente em Rodovia', 'motorista', true],
        ['COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'motorista', false],
        ['CRLV_CAVALO', 'CRLV do cavalo', 'veiculo', true], ['CRLV_CARRETA', 'CRLV da carreta', 'carreta', true]],
    },
    candidato: {
      condutor: [['condutor_nome', 'Nome do condutor'], ['condutor_cpf', 'CPF'], ['condutor_telefone', 'Telefone'],
        ['condutor_email', 'E-mail'], ['tipo_motorista', 'Tipo de motorista'], ['localidade', 'Localidade']],
      cavalo: [], carreta: [], proprietario: [],
      docs: [['CNH', 'CNH', 'motorista', true], ['MOPP', 'MOPP', 'motorista', true],
        ['COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 'motorista', false],
        ['FOTO_CONDUTOR_CNH', 'Foto segurando a CNH', 'motorista', false]],
    },
  };
  // Que escopos cada tipo de pesquisa pergunta (src/pesquisas.js).
  const ESCOPOS_DA_PESQUISA = {
    completo: ['motorista', 'veiculo', 'carreta'], motorista: ['motorista'],
    veiculo: ['veiculo'], carreta: ['carreta'], renovacao: ['motorista', 'veiculo', 'carreta'],
  };

  function numeroDe(id, salto) { // sorteio fixo pelo nº da solicitação
    let x = (id * 2654435761 + salto * 40503) >>> 0;
    return () => { x = (x * 1103515245 + 12345) >>> 0; return x; };
  }
  function chassiDe(id, salto) {
    const r = numeroDe(id, salto), L = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
    let c = '9B' + 'SDFWM'[r() % 5];
    while (c.length < 17) c += L[r() % L.length];
    return c;
  }
  function cnpjDe(id) {
    const r = numeroDe(id, 7); let d = '';
    for (let i = 0; i < 8; i++) d += r() % 10;
    return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/0001-' + String(r() % 100).padStart(2, '0');
  }
  const diaBR = (dias) => new Date(window.DADOS.HOJE.getTime() + dias * 86400000).toLocaleDateString('pt-BR');

  /** Respostas fictícias do formulário, coerentes por solicitação. Opcional às vezes vem vazio. */
  function respostasDe(s) {
    const r = numeroDe(s.id, 3);
    const dig = (n) => String(r() % Math.pow(10, n)).padStart(n, '0');
    const vazio = (k) => (s.id + k) % 4 === 0; // ~1 em 4 opcionais sem resposta
    const pf = !!s.proprietario && s.proprietario.includes('Autônomo');
    const primeiro = s.condutor.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    return {
      condutor_nome: s.condutor, condutor_cpf: s.cpf,
      condutor_telefone: '(47) 9' + dig(4) + '-' + dig(4) + ' (exemplo)',
      condutor_email: vazio(1) ? null : primeiro + '@exemplo.test',
      cnh_numero: vazio(2) ? null : '*******' + dig(4), cnh_categoria: vazio(2) ? null : ['E', 'D', 'AE'][r() % 3],
      cnh_validade: vazio(2) ? null : diaBR(120 + (r() % 900)),
      tipo_motorista: ['TRUCK', 'TOCO', 'CAVALO'][r() % 3], localidade: ['Joinville / SC', 'Itajaí / SC', 'Curitiba / PR'][r() % 3],
      placa_cavalo: s.placas[0] || null, placa_carreta: s.placas[1] || null,
      chassi_cavalo: vazio(3) ? null : chassiDe(s.id, 0), chassi_carreta: vazio(5) ? null : chassiDe(s.id, 1),
      tag: vazio(6) ? null : ['CONECT CAR', 'SEM PARAR', 'VELOE'][r() % 3],
      rastreador: ['SASCAR', 'AUTOTRAC', 'ONIXSAT', 'OMNILINK'][r() % 4], rastreador_id: vazio(7) ? null : dig(7),
      proprietario_nome: s.proprietario,
      proprietario_documento: !s.proprietario ? null : pf ? '***.' + dig(3) + '.' + dig(3) + '-**' : cnpjDe(s.id),
      proprietario_documento_tipo: pf ? 'CPF' : 'CNPJ',
      proprietario_telefone: vazio(8) ? null : '(11) 9' + dig(4) + '-' + dig(4) + ' (exemplo)',
      proprietario_pis: pf ? '***.' + dig(5) + '.**-*' : null,
      conta_pambank: vazio(9) ? null : dig(6) + '-' + (r() % 10),
    };
  }

  /** Anexos pedidos: os do módulo, recortados pelo cliente e pelo que existe (carreta). */
  function anexosDe(s, form) {
    const pedidos = form.docs.filter(([cod, , escopo, , ops]) =>
      (escopo !== 'carreta' || s.placas.length > 1) && (!ops || s.clientes.some((c) => ops.includes(c))));
    const r = numeroDe(s.id, 11);
    return pedidos.map(([cod, rotulo, escopo, temValidade], i) => {
      const recebido = i < s.documentos;
      const dias = recebido && temValidade ? (i === 2 && s.id % 3 === 0 ? -15 : 40 + (r() % 600)) : null;
      return { cod, rotulo, escopo, recebido, validade: dias };
    });
  }
  function listaAnexos(anexos) {
    if (!anexos.length) return '';
    return `<ul class="anexos">${anexos.map((a) => {
      const vencido = a.validade != null && a.validade < 0;
      const tom = !a.recebido ? 'falta' : vencido ? 'vencido' : 'ok';
      const txt = !a.recebido ? 'faltando' : a.validade == null ? 'anexado' : (vencido ? 'venceu ' : 'até ') + diaBR(a.validade);
      return `<li class="anexos__i anexos__i--${tom}">${ic(tom === 'ok' ? 'check_circle' : tom === 'vencido' ? 'error' : 'schedule')}
        <span>${esc(a.rotulo)}</span><small>${esc(txt)}</small></li>`;
    }).join('')}</ul>`;
  }

  function dlCampos(campos, resp) {
    return `<dl>${campos.map(([id, rot, novo]) => {
      let rotulo = rot;
      if (id === 'proprietario_documento' && resp[id]) rotulo = resp.proprietario_documento_tipo;
      if (id === 'proprietario_pis' && resp.proprietario_documento_tipo !== 'CPF') return ''; // empresa não tem PIS
      const v = resp[id];
      const classe = /placa/.test(id) ? 'placa' : /cpf|documento|pis|chassi|cnh_numero|telefone|rastreador_id|pambank/.test(id) ? 'num' : '';
      const etq = novo ? ' <span class="novo" title="O formulário ainda não pergunta: seria uma pergunta nova na configuração">novo</span>' : '';
      return `<dt>${esc(rotulo)}</dt>`
        + (v ? `<dd class="${classe}${/chassi/.test(id) ? ' ficha__longo' : ''}">${esc(v)}${etq}</dd>` : `<dd class="mudo">não informado${etq}</dd>`);
    }).join('')}</dl>`;
  }

  function fichasCadastro(s, opts) {
    const o = opts || {};
    const form = FORM[s.modulo] || FORM.terceiro;
    const resp = respostasDe(s);
    const escopos = ESCOPOS_DA_PESQUISA[s.tipoPesquisa] || ESCOPOS_DA_PESQUISA.completo;
    const anexos = anexosDe(s, form).filter((a) => escopos.includes(a.escopo));
    const doEscopo = (e) => anexos.filter((a) => a.escopo === e);
    const foto = anexos.find((a) => a.cod === 'FOTO_CONDUTOR_CNH');
    const cards = [];

    if (escopos.includes('motorista') || s.tipoPesquisa === 'renovacao' || !s.placas.length) {
      cards.push(`<div class="ficha"><h4>${ic('badge')}Condutor${o.etqCondutor ? ' ' + window.CVG.etq(o.etqCondutor) : ''}</h4>
        ${foto ? fotoCnh(foto.recebido) : ''}
        ${dlCampos(form.condutor, resp)}${listaAnexos(doEscopo('motorista').filter((a) => a.cod !== 'FOTO_CONDUTOR_CNH'))}</div>`);
    } else {
      // pesquisa só do veículo: o condutor aparece só identificado
      cards.push(`<div class="ficha"><h4>${ic('badge')}Condutor</h4>${dlCampos(form.condutor.slice(0, 2), resp)}
        <p class="ficha__nota">${ic('info')}Pesquisa só do veículo: o formulário não pergunta o resto do condutor.</p></div>`);
    }
    const veics = [];
    if (form.cavalo.length && s.placas[0] && escopos.includes('veiculo')) veics.push(['cavalo', 'Cavalo', 'local_shipping', form.cavalo, 'veiculo']);
    if (form.carreta.length && s.placas[1] && escopos.includes('carreta')) veics.push(['carreta', 'Carreta', 'rv_hookup', form.carreta, 'carreta']);
    veics.forEach(([, titulo, icone, campos, escopo], i) => {
      cards.push(`<div class="ficha"><h4>${ic(icone)}${titulo}
          ${veics.length > 1 ? `<small class="ficha__n">veículo ${i + 1} de ${veics.length}</small>` : ''}</h4>
        ${dlCampos(campos, resp)}${listaAnexos(doEscopo(escopo))}</div>`);
    });
    if (form.proprietario.length && s.proprietario) {
      cards.push(`<div class="ficha"><h4>${ic('business')}Proprietário</h4>${dlCampos(form.proprietario, resp)}
        ${veics.length > 1 ? `<p class="ficha__nota">${ic('info')}O formulário tem um proprietário para os ${veics.length} veículos.</p>` : ''}</div>`);
    }
    return `<div class="fichas fichas--auto">${cards.join('')}</div>`;
  }

  window.PECAS = { kpi, minigrafico, barraSituacoes, barraMeta, empilhada, listaBarras, barraIdade, fotoCnh, fichasCadastro };
})();
