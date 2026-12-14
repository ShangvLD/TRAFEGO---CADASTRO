/* ============================================================================
   Núcleo do protótipo: regras puras, registro de páginas (menu por papel),
   casca, roteador e componentes compartilhados.

   As REGRAS PURAS (situacaoDe, preAnalise, statusValidade, sla) são as que a
   implementação vai precisar testar; ficam isoladas aqui de propósito.
   ========================================================================== */

(function () {
  const D = window.DADOS;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

  // ------------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------------
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const agora = () => D.HOJE.getTime();
  function fmtData(iso, comHora) {
    if (!iso) return '—';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    const s = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return comHora ? s + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : s;
  }
  function fmtDuracao(minutos) {
    const m = Math.max(0, Math.round(minutos));
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    const d = Math.floor(h / 24);
    return d + ' d' + (h % 24 ? ' ' + (h % 24) + ' h' : '');
  }
  function minutosDesde(iso) { return (agora() - new Date(iso).getTime()) / 60000; }
  function diasAte(isoData) {
    if (!isoData) return null;
    const alvo = new Date(isoData + 'T00:00:00').getTime();
    const hoje = new Date(D.HOJE.toISOString().slice(0, 10) + 'T00:00:00').getTime();
    return Math.round((alvo - hoje) / 86400000);
  }
  function iniciais(nome) {
    const p = String(nome).replace(/\(.*\)/, '').trim().split(/\s+/);
    return ((p[0] || '')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo || 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function csv(linhas) {
    return '﻿' + linhas.map((l) => l.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  }

  // ------------------------------------------------------------------------
  // Estado persistido (só preferências do protótipo, nunca dado)
  // ------------------------------------------------------------------------
  const PREF = {
    ler(k, padrao) { try { const v = localStorage.getItem('cv2.' + k); return v == null ? padrao : JSON.parse(v); } catch (e) { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('cv2.' + k, JSON.stringify(v)); } catch (e) { /* modo privado */ } },
  };

  // ------------------------------------------------------------------------
  // REGRAS PURAS
  // ------------------------------------------------------------------------

  /** Espelho do src/fluxo.js (situacaoDe / situacaoSimplesDe). A regra NÃO muda. */
  function situacaoDe(s) {
    if (!s.assumido) return 'em_analise';
    if (!s.rdo) return 'aguardando_rdo';
    if (s.rdo.aprovado === false) return 'reprovado_rdo';
    if (s.modulo !== 'terceiro') {
      const u = s.decisoes && s.decisoes._unica;
      return u ? u.status : 'em_andamento';
    }
    const pend = s.clientes.filter((c) => !s.decisoes[c]);
    if (pend.length) {
      if (pend.length === 1 && pend[0] === 'SHOPEE') return 'pendente_shopee';
      if (pend.length === 1 && pend[0] === 'AMAZON') return 'pendente_amazon';
      return 'em_andamento';
    }
    const st = s.clientes.map((c) => s.decisoes[c].status);
    if (st.every((x) => x === 'aprovado')) return 'aprovado';
    if (st.every((x) => x === 'reprovado')) return 'reprovado';
    return 'aprovado_em_parte';
  }
  const finalizada = (s) => !!D.SITUACOES[situacaoDe(s)].fim;

  /** Validade de pesquisa, certificado ou documento. */
  function statusValidade(validade, opts) {
    const o = opts || {};
    if (o.emRenovacao) return { chave: 'renovacao', tom: 'info', rotulo: 'Em renovação', ordem: 2 };
    if (o.reprovada) return { chave: 'reprovada', tom: 'err', rotulo: 'Reprovada', ordem: 0 };
    if (!validade) return { chave: 'sem', tom: o.semEhErro ? 'err' : 'neu', rotulo: o.rotuloSem || 'Sem pesquisa', ordem: 1 };
    const d = diasAte(validade);
    if (d < 0) return { chave: 'vencida', tom: 'err', rotulo: 'Vencida há ' + -d + (d === -1 ? ' dia' : ' dias'), dias: d, ordem: 0 };
    if (d <= 30) return { chave: 'vence', tom: 'warn', rotulo: d === 0 ? 'Vence hoje' : 'Vence em ' + d + (d === 1 ? ' dia' : ' dias'), dias: d, faixa: d <= 7 ? 7 : d <= 15 ? 15 : 30, ordem: 3 };
    return { chave: 'vigente', tom: 'ok', rotulo: 'Vigente', dias: d, ordem: 4 };
  }
  function statusPesquisa(p) {
    return statusValidade(p.validade, { emRenovacao: p.emRenovacao, reprovada: p.resultado === 'reprovado' });
  }

  /** Previsão de conclusão: 60 min + 10 min por placa (fluxo.js). */
  function sla(s) {
    const previsto = 60 + 10 * (s.placas || 0);
    const sit = situacaoDe(s);
    if (finalizada(s)) return { tom: 'neu', rotulo: 'Concluída', espera: 0, previsto, fim: true };
    const espera = minutosDesde(s.chegouEm);
    const externo = sit === 'pendente_shopee' || sit === 'pendente_amazon';
    const limite = externo ? 24 * 60 : previsto;
    const tom = espera <= limite ? 'ok' : espera <= 24 * 60 ? 'warn' : 'err';
    return { tom, espera, previsto: limite, externo, rotulo: fmtDuracao(espera), foraHa: espera > limite ? fmtDuracao(espera - limite) : null };
  }

  /** V2: só as GRs que atendem os clientes desta solicitação (a validade é da GR). */
  const siglaGr = (id) => { const g = D.GERENCIADORAS.find((x) => x.id === id); return g ? g.sigla : id; };
  function pesquisasDe(s) {
    const alvo = [];
    if (s.condutor) alvo.push(s.condutor.nome);
    if (s.veiculo) alvo.push(s.veiculo.placa);
    if (s.carreta) alvo.push(s.carreta.placa);
    const grs = D.GERENCIADORAS.filter((g) => g.clientes.some((c) => s.clientes.includes(c))).map((g) => g.id);
    return D.PESQUISAS.filter((p) => alvo.includes(p.item) && grs.includes(p.gr));
  }

  /** GRs que o time precisa passar esta solicitação, pelos clientes dela. */
  function grsDe(s) {
    return D.GERENCIADORAS.filter((g) => g.clientes.some((c) => s.clientes.includes(c)));
  }

  // ------------------------------------------------------------------------
  // Sugestões ligadas/desligadas (V2): cada Sx pode ser desligada para ver a
  // tela "antes". S1–S10 são a base desta versão e ficam sempre ligadas.
  // ------------------------------------------------------------------------
  const BASE = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10'];
  // Telas em revisão por pedido seu: sempre ligadas nesta versão.
  const SEMPRE = ['S28', 'S29', 'S30', 'S39', 'S40', 'S41', 'S42', 'S43'];
  // Descartadas por decisão sua: ficam desligadas mesmo em "Todas".
  const NUNCA = ['S11']; // lista e detalhe lado a lado -> você preferiu a janela
  const PRESETS = { base: BASE.concat(SEMPRE), todas: null };
  function ligadas() {
    const modo = PREF.ler('ligadasModo', 'base');
    if (modo === 'todas') return null; // null = todas
    if (modo === 'personalizar') return new Set(PREF.ler('ligadasLista', PRESETS.base).concat(BASE, SEMPRE));
    return new Set(PRESETS.base);
  }
  function on(id) { if (NUNCA.includes(id)) return false; const l = ligadas(); return !l || l.has(id); }

  /**
   * Pré-análise automática: 4 sinais, sempre na mesma ordem.
   * tom: ok | warn | err | neu (sem dado).
   */
  function preAnalise(s) {
    const sinais = [];
    // 1. Blacklist
    if (s.blacklist.bloqueado) sinais.push({ id: 'blacklist', tom: 'err', icone: 'block', titulo: 'Blacklist', txt: 'Proprietário bloqueado', det: s.blacklist.motivo });
    else if (!s.blacklist.comparou) sinais.push({ id: 'blacklist', tom: 'neu', icone: 'help', titulo: 'Blacklist', txt: 'Sem documento para comparar', det: 'Não veio CPF/CNPJ do proprietário. Hoje a blacklist compara só esse documento.' });
    else sinais.push({ id: 'blacklist', tom: 'ok', icone: 'check', titulo: 'Blacklist', txt: 'Fora da lista' });

    // 2. Documentos
    const venc = s.documentos.filter((d) => d.estado === 'vencido');
    const pend = s.documentos.filter((d) => d.estado === 'pendente');
    const vencendo = s.documentos.filter((d) => d.estado === 'recebido' && d.validade && diasAte(d.validade) <= 30);
    if (venc.length) sinais.push({ id: 'docs', tom: 'err', icone: 'error', titulo: 'Documentos', txt: venc.length + ' vencido' + (venc.length > 1 ? 's' : ''), det: venc.map((d) => d.rotulo).join(', ') });
    else if (pend.length) sinais.push({ id: 'docs', tom: 'warn', icone: 'warning', titulo: 'Documentos', txt: pend.length + ' faltando', det: pend.map((d) => d.rotulo).join(', ') });
    else if (vencendo.length) sinais.push({ id: 'docs', tom: 'warn', icone: 'schedule', titulo: 'Documentos', txt: 'Completos, ' + vencendo.length + ' vencendo', det: vencendo.map((d) => d.rotulo + ' (' + statusValidade(d.validade).rotulo.toLowerCase() + ')').join(', ') });
    else sinais.push({ id: 'docs', tom: 'ok', icone: 'check', titulo: 'Documentos', txt: 'Completos' });

    // 3. Identidade: divergência formulário x documento, duplicidade
    // Sem S13 (comparação) e S14 (duplicidade) o sistema não confere nada aqui:
    // o sinal diz isso em vez de fingir "confere".
    if (!on('S13') && !on('S14')) sinais.push({ id: 'ident', tom: 'neu', icone: 'help', titulo: 'CPF / placa', txt: 'Não verificado', det: 'Ligue S13 (comparação) e S14 (duplicidade) para conferir.' });
    else if (on('S13') && s.divergencias && s.divergencias.length) sinais.push({ id: 'ident', tom: 'err', icone: 'compare', titulo: 'CPF / placa', txt: s.divergencias[0].campo + ' divergente', det: 'Formulário ' + s.divergencias[0].formulario + ' x ' + s.divergencias[0].doc + ' ' + s.divergencias[0].documento });
    else if (on('S14') && s.duplicidade && s.duplicidade.length) sinais.push({ id: 'ident', tom: 'warn', icone: 'content_copy', titulo: 'CPF / placa', txt: 'Possível duplicidade', det: s.duplicidade.map((d) => d.motivo).join('; ') });
    else sinais.push({ id: 'ident', tom: 'ok', icone: 'check', titulo: 'CPF / placa', txt: 'Confere' });

    // 4. Pesquisa
    const ps = pesquisasDe(s).map((p) => Object.assign({ gr: siglaGr(p.gr) }, statusPesquisa(p)));
    const det = ps.map((x) => x.gr + ': ' + x.rotulo.toLowerCase()).join(' · ');
    const pior = ps.sort((a, b) => a.ordem - b.ordem)[0];
    if (!ps.length || !pior) sinais.push({ id: 'pesq', tom: 'neu', icone: 'travel_explore', titulo: 'Pesquisa', txt: 'Sem pesquisa anterior', det: 'Cadastro novo: a pesquisa RDO desta solicitação será a primeira.' });
    else if (pior.chave === 'vencida' || pior.chave === 'reprovada') sinais.push({ id: 'pesq', tom: 'err', icone: 'error', titulo: 'Pesquisa', txt: pior.gr + ': ' + pior.rotulo.toLowerCase(), det });
    else if (pior.chave === 'vence') sinais.push({ id: 'pesq', tom: 'warn', icone: 'schedule', titulo: 'Pesquisa', txt: pior.gr + ': ' + pior.rotulo.toLowerCase(), det });
    else if (pior.chave === 'sem') sinais.push({ id: 'pesq', tom: 'neu', icone: 'travel_explore', titulo: 'Pesquisa', txt: 'Sem dado da ' + pior.gr, det: det + ' · a validade vem da API da GR, ainda não ligada' });
    else sinais.push({ id: 'pesq', tom: 'ok', icone: 'check', titulo: 'Pesquisa', txt: 'Vigente nas GRs', det });
    return sinais;
  }
  function piorTom(sinais) {
    if (sinais.some((x) => x.tom === 'err')) return 'err';
    if (sinais.some((x) => x.tom === 'warn')) return 'warn';
    return 'ok';
  }

  /** Ordem "pegar primeiro" e o motivo dela, em palavras. */
  function urgencia(s) {
    const sinais = preAnalise(s);
    const t = sla(s);
    let pontos = 0;
    const motivos = [];
    if (s.prioridade === 'alta') { pontos += 30; motivos.push('prioridade alta'); }
    if (s.prioridade === 'media') { pontos += 12; }
    if (!t.fim && t.foraHa) { pontos += 25 + Math.min(30, t.espera / 60); motivos.push('fora do prazo há ' + t.foraHa); }
    const bloqueio = sinais.find((x) => x.id === 'blacklist' && x.tom === 'err');
    if (bloqueio) { pontos += 20; motivos.push('bloqueio: decisão rápida'); }
    const erros = sinais.filter((x) => x.tom === 'err').length;
    pontos += erros * 4;
    if (s.novo) pontos += 2;
    return { pontos, motivo: motivos.join(' · ') };
  }

  // ------------------------------------------------------------------------
  // Peças visuais reutilizadas
  // ------------------------------------------------------------------------
  const chip = (tom, txt, icone) => `<span class="chip chip--${tom || 'neu'}">${icone ? ic(icone) : ''}${esc(txt)}</span>`;

  /* --------------------------------------------------------------------
     Cor por cliente — a MESMA tabela que o sistema já usa em
     public/js/app.js (corCliente). Marca conhecida tem cor fixa; cliente
     novo recebe uma cor estável por hash, para não trocar de cor a cada
     carregamento. A cor nunca é o único sinal: o chip sempre traz o nome.
     -------------------------------------------------------------------- */
  const CLIENTE_COR = {
    'MERCADO LIVRE': '#c98a00', // amarelo/âmbar da marca, escurecido para contraste
    SHOPEE: '#ee4d2d',          // laranja
    AMAZON: '#146eb4',          // azul
    SAMSUNG: '#034ea2',
    BAYER: '#1f8a4c',
    LOREAL: '#111827',
    "L'OREAL": '#111827',
    KENVUE: '#c026d3',
    'KENVUE ANGEL': '#db2777',
    JOMED: '#005a9e',
  };
  const CLIENTE_PALETA = ['#005a9e', '#c98a00', '#ee4d2d', '#7b2ff7', '#1f8a4c', '#0e7490', '#9d174d',
    '#4338ca', '#0f766e', '#a16207', '#be123c', '#3f6212', '#b91c1c', '#6d28d9'];
  function corCliente(nome) {
    const k = String(nome || '').toUpperCase();
    if (CLIENTE_COR[k]) return CLIENTE_COR[k];
    let h = 0;
    for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    return CLIENTE_PALETA[h % CLIENTE_PALETA.length];
  }
  const chipCliente = (nome) => `<span class="chip chip--cliente" style="--chip:${corCliente(nome)}">${esc(nome)}</span>`;
  const chipsCliente = (lista) => (lista || []).map(chipCliente).join('');
  function chipSituacao(s) {
    const k = situacaoDe(s);
    const x = D.SITUACOES[k];
    return chip(x.tom, x.rotulo);
  }
  function semaforo(s, grande) {
    const sinais = preAnalise(s);
    if (grande) {
      return `<div class="sema sema--grande" role="list" aria-label="Pré-análise automática">${sinais
        .map((x) => `<div role="listitem" class="sema__s sema__s--${x.tom}" title="${esc(x.det || '')}">${ic(x.icone)}<span>${esc(x.titulo)}<small>${esc(x.txt)}</small></span></div>`)
        .join('')}</div>`;
    }
    const resumo = sinais.map((x) => x.titulo + ': ' + x.txt).join('. ');
    return `<span class="sema" role="img" aria-label="Pré-análise. ${esc(resumo)}" title="${esc(resumo)}">${sinais
      .map((x) => `<span class="sema__s sema__s--${x.tom}">${ic(x.icone)}</span>`)
      .join('')}</span>`;
  }
  /** Etiqueta numerada discreta ligada a uma sugestão: [3.2] */
  function etq(num) {
    const e = (window.ETIQUETAS || {})[num];
    if (e && !on(e.s)) return ''; // sugestão desligada: some a etiqueta
    const titulo = e ? e.s + ': ' + e.txt : 'Etiqueta ' + num;
    return `<a class="etq" href="#/sugestoes/${e ? e.s : ''}" title="${esc(titulo)}" aria-label="Etiqueta ${num}, ${esc(titulo)}">[${num}]</a>`;
  }
  function estado(tipo, titulo, txt, acao) {
    const icone = { vazio: 'inbox', erro: 'error', semacesso: 'block', existente: 'open_in_new' }[tipo] || 'info';
    return `<div class="estado estado--${tipo}" role="${tipo === 'erro' ? 'alert' : 'status'}">${ic(icone)}<h3>${esc(titulo)}</h3><p>${esc(txt)}</p>${acao || ''}</div>`;
  }
  const esqueleto = (n) => `<div class="esqueleto" role="status" aria-label="Carregando">${'<div></div>'.repeat(n || 6)}</div>`;
  function rotuloModulo(m) { return { terceiro: 'Terceiro', agregado: 'Agregado', candidato: 'Candidato' }[m] || m; }
  function rotuloTipo(s) {
    if (s.tipoPesquisa === 'renovacao') return 'Renovação' + (s.alvoRenovacao ? ' · ' + ({ motorista: 'motorista', veiculo: 'veículo', carreta: 'carreta' }[s.alvoRenovacao]) : '');
    return D.TIPOS_PESQUISA[s.tipoPesquisa] || '—';
  }
  function tituloSol(s) {
    if (s.condutor) return s.condutor.nome;
    if (s.veiculo) return 'Veículo ' + s.veiculo.placa;
    return s.id;
  }

  // ------------------------------------------------------------------------
  // Toast, gaveta e modal (foco preso, Esc fecha, foco volta)
  // ------------------------------------------------------------------------
  function toast(msg, icone) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = ic(icone || 'check_circle') + esc(msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  let camada = null;
  function fecharCamada() {
    if (!camada) return;
    const { el, fundo, volta, aoFechar } = camada;
    el.remove(); fundo.remove(); camada = null;
    if (aoFechar) aoFechar();
    if (volta && volta.focus) volta.focus();
  }
  function prenderFoco(el, e) {
    const f = $$('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', el).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const pri = f[0], ult = f[f.length - 1];
    if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
  function abrirCamada(tipo, o) {
    fecharCamada();
    const fundo = document.createElement('div');
    fundo.className = 'fundo';
    fundo.addEventListener('click', fecharCamada);
    const el = document.createElement(tipo === 'gaveta' ? 'aside' : 'div');
    el.className = tipo + (o.larga ? ' gaveta--larga' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const idT = 'cam-t-' + Date.now();
    el.setAttribute('aria-labelledby', idT);
    if (tipo === 'gaveta') {
      el.innerHTML = `<div class="gaveta__cab"><div><h2 id="${idT}">${esc(o.titulo)}</h2>${o.sub ? `<p>${o.sub}</p>` : ''}</div><button class="btn btn--icone btn--fantasma" data-fechar aria-label="Fechar">${ic('close')}</button></div><div class="gaveta__corpo">${o.corpo}</div>${o.pe ? `<div class="gaveta__pe">${o.pe}</div>` : ''}`;
    } else {
      el.innerHTML = `<div class="modal__cab"><h2 id="${idT}">${esc(o.titulo)}</h2>${o.sub ? `<p class="mudo">${o.sub}</p>` : ''}</div><div class="modal__corpo">${o.corpo}</div><div class="modal__pe">${o.pe || ''}</div>`;
    }
    document.body.append(fundo, el);
    camada = { el, fundo, volta: document.activeElement, aoFechar: o.aoFechar };
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fecharCamada(); }
      if (e.key === 'Tab') prenderFoco(el, e);
    });
    $$('[data-fechar]', el).forEach((b) => b.addEventListener('click', fecharCamada));
    if (o.aoAbrir) o.aoAbrir(el);
    const primeiro = $(o.focar || 'input, textarea, select, button:not([data-fechar])', el) || $('button', el);
    if (primeiro) primeiro.focus();
    return el;
  }
  const gaveta = (o) => abrirCamada('gaveta', o);
  const modal = (o) => abrirCamada('modal', o);

  // ------------------------------------------------------------------------
  // REGISTRO DE PÁGINAS → menu por papel
  // Uma página nova = uma entrada aqui (como src/modulos.js + src/menu.js).
  // ------------------------------------------------------------------------
  // Espelho de src/papeis.js: quem preenche cada formulário e quem aprova cada
  // painel sai do papel, módulo a módulo.
  const listaDe = (p, campo) => { const u = D.USUARIOS[p]; const v = u ? u[campo] : []; return v === '*' ? D.MODULOS.map((m) => m.slug) : (v || []); };
  const podeFormulario = (p, slug) => listaDe(p, 'formularios').includes(slug);
  const podePainel = (p, slug) => listaDe(p, 'paineis').includes(slug);
  const PERM = {
    painel: (p) => listaDe(p, 'paineis').length > 0,
    formulario: (p) => listaDe(p, 'formularios').length > 0,
    admin: (p) => p === 'admin',
    todos: () => true,
  };
  const contarNovas = () => D.SOLICITACOES.filter((s) => !s.assumido && !finalizada(s)).length;
  const contarPendentes = () => D.SOLICITACOES.filter((s) => !finalizada(s)).length;
  const contarPesquisaAlerta = () => D.PESQUISAS.filter((p) => ['vencida', 'vence'].includes(statusPesquisa(p).chave)).length;

  const REGISTRO = [
    { id: 'entrada', grupo: 'Solicitações', rotulo: 'Caixa de entrada', icone: 'inbox', pode: PERM.painel, contador: contarNovas, titulo: 'Caixa de entrada', sub: 'O que chegou e o que pegar primeiro' },
    { id: 'minhas', grupo: 'Solicitações', rotulo: 'Minhas solicitações', icone: 'fact_check', pode: PERM.formulario, titulo: 'Minhas solicitações', sub: 'O que você enviou e o que falta' },
    ...D.MODULOS.map((m) => ({
      id: 'forms-' + m.slug, grupo: 'Forms', rotulo: m.rotuloCurto, icone: m.icone, pode: (p) => podePainel(p, m.slug),
      contador: () => D.SOLICITACOES.filter((s) => s.modulo === m.slug && !s.lida && !finalizada(s)).length, contadorTom: 'alerta',
      titulo: 'Forms ' + m.rotuloCurto, sub: 'O que chegou por este formulário. Clique para abrir a janela.', modulo: m.slug,
    })),
    ...D.MODULOS.map((m) => ({
      id: 'form-' + m.slug, grupo: 'Preencher formulário', rotulo: m.rotulo, icone: m.icone, pode: (p) => podeFormulario(p, m.slug),
      titulo: m.rotulo, sub: m.descricao, modulo: m.slug,
    })),
    { id: 'analise', grupo: 'Forms', rotulo: 'Todos numa tela', icone: 'playlist_add_check', pode: PERM.painel, contador: contarPendentes, contadorTom: 'neutro', titulo: 'Análise de solicitações', sub: 'Proposta (D6): Terceiro, Agregado e Candidato numa tela só' },
    { id: 'blacklist', grupo: 'Blacklist', rotulo: 'Blacklist Jomed', icone: 'block', pode: PERM.painel, titulo: 'Blacklist Jomed', sub: 'Tela existente' },
    { id: 'pesquisa', grupo: 'Controle de pesquisa', rotulo: 'Validade da pesquisa', icone: 'travel_explore', pode: PERM.painel, contador: contarPesquisaAlerta, contadorTom: 'alerta', titulo: 'Controle de pesquisa', sub: 'Validade por gerenciadora: Frota, Agregado e Terceiro' },
    { id: 'treinamentos', grupo: 'Treinamentos', rotulo: 'Treinamentos e certificados', icone: 'school', sug: 'S24', pode: PERM.painel, titulo: 'Treinamentos e certificados', sub: 'Catálogo, registros e vencimentos' },
    { id: 'relatorios', grupo: 'Relatórios', rotulo: 'Relatórios', icone: 'monitoring', pode: PERM.painel, titulo: 'Relatórios', sub: 'Tela existente' },
    { id: 'usuarios', grupo: 'Administração', rotulo: 'Usuários', icone: 'group', pode: PERM.admin, titulo: 'Usuários', sub: 'Tela existente' },
    { id: 'formulario', grupo: 'Administração', rotulo: 'Configurar formulário', icone: 'tune', pode: PERM.admin, titulo: 'Configurar formulário', sub: 'Tela existente' },
    { id: 'clientes-gr', grupo: 'Administração', rotulo: 'Clientes e gerenciadoras', icone: 'hub', pode: PERM.painel, titulo: 'Clientes e gerenciadoras', sub: 'Qual gerenciadora recebe a pesquisa de cada cliente' },
    { id: 'sugestoes', grupo: 'Protótipo', rotulo: 'Sugestões de melhoria', icone: 'lightbulb', pode: PERM.todos, titulo: 'Sugestões de melhoria', sub: 'Marque aceitar, ajustar ou descartar e comente' },
  ];
  window.PAGINAS = window.PAGINAS || {};

  const app = {
    papel: PREF.ler('papel', 'responsavel'),
    get usuario() { return D.USUARIOS[this.papel]; },
  };

  function paginaInicial() { return PERM.painel(app.papel) ? 'entrada' : 'minhas'; }

  function desenharMenu(atual) {
    const itens = REGISTRO.filter((r) => r.pode(app.papel) && (!r.sug || on(r.sug)));
    const grupos = [];
    itens.forEach((r) => {
      let g = grupos.find((x) => x.nome === r.grupo);
      if (!g) grupos.push((g = { nome: r.grupo, itens: [] }));
      g.itens.push(r);
    });
    const recolhido = document.documentElement.dataset.menu === 'recolhido';
    $('#menu').innerHTML = `
      <nav class="menu__caixa" aria-label="Navegação principal">
        <div class="menu__marca"><span class="menu__logo" aria-hidden="true">J</span><span class="menu__nome">Tráfego · Cadastro<small>Jomed</small></span></div>
        ${etq('1.1')}
        ${grupos
          .map(
            (g) => `<div class="menu__grupo" role="group" aria-label="${esc(g.nome)}">
              <div class="menu__grupo-titulo">${esc(g.nome)}</div>
              ${g.itens
                .map((r) => {
                  const n = r.contador ? r.contador() : 0;
                  const selo = n ? `<span class="menu__selo${r.contadorTom === 'alerta' ? ' menu__selo--alerta' : ''}" aria-label="${n} ${r.id === 'entrada' ? 'novas' : r.id === 'pesquisa' ? 'vencidas ou vencendo' : 'em aberto'}">${n}</span>` : '';
                  return `<a class="menu__item" href="#/${r.id}" ${r.id === atual ? 'aria-current="page"' : ''} title="${esc(r.rotulo)}">${ic(r.icone)}<span class="menu__rotulo">${esc(r.rotulo)}</span>${selo}</a>`;
                })
                .join('')}
            </div>`
          )
          .join('')}
        <div class="menu__pe">
          <button class="menu__item menu__recolher" id="btn-recolher" aria-pressed="${recolhido}" title="${recolhido ? 'Expandir menu' : 'Recolher menu'} ([)">${ic(recolhido ? 'chevron_right' : 'chevron_left')}<span class="menu__rotulo">${recolhido ? 'Expandir menu' : 'Recolher menu'}</span></button>
        </div>
      </nav>`;
    $('#btn-recolher').addEventListener('click', alternarMenu);
    $$('#menu .menu__item[href]').forEach((a) => a.addEventListener('click', () => { document.documentElement.dataset.menuMovel = 'fechado'; }));
  }
  function alternarMenu() {
    const r = document.documentElement;
    r.dataset.menu = r.dataset.menu === 'recolhido' ? 'expandido' : 'recolhido';
    PREF.gravar('menu', r.dataset.menu);
    desenharMenu(app.rotaAtual);
  }

  function desenharTopo(reg) {
    const u = app.usuario;
    const tema = document.documentElement.dataset.tema === 'escuro';
    $('#topo').innerHTML = `
      <button class="btn btn--icone btn--fantasma topo__abrir-menu" id="btn-menu-movel" aria-label="Abrir menu">${ic('menu')}</button>
      <div class="topo__titulo"><h1>${esc(reg ? reg.titulo : 'Página não encontrada')}</h1>${reg && reg.sub ? `<p>${esc(reg.sub)}</p>` : ''}</div>
      <div class="topo__acoes">
        ${etq('1.2')}
        <label class="papel"><span>Ver como</span>
          <select id="sel-papel" aria-label="Papel do protótipo">
            ${Object.entries(D.USUARIOS).map(([k, v]) => `<option value="${k}" ${k === app.papel ? 'selected' : ''}>${esc(v.rotulo)}</option>`).join('')}
          </select>
        </label>
        <button class="btn btn--icone btn--fantasma" id="btn-tema" ${on('S19') ? '' : 'hidden'} aria-pressed="${tema}" aria-label="Modo escuro" title="Modo escuro">${ic(tema ? 'light_mode' : 'dark_mode')}</button>
        <button class="btn btn--icone btn--fantasma" id="btn-atalhos" ${on('S21') ? '' : 'hidden'} aria-label="Atalhos de teclado" title="Atalhos de teclado (?)">${ic('keyboard')}</button>
        <span class="avatar" title="${esc(u.nome)} · ${esc(u.rotulo)}" aria-label="${esc(u.nome)}">${esc(iniciais(u.nome))}</span>
      </div>`;
    $('#sel-papel').addEventListener('change', (e) => {
      app.papel = e.target.value;
      PREF.gravar('papel', app.papel);
      const reg2 = REGISTRO.find((r) => r.id === app.rotaAtual);
      if (!reg2 || !reg2.pode(app.papel)) location.hash = '#/' + paginaInicial();
      else rotear();
      toast('Vendo como ' + app.usuario.rotulo + ': o menu mudou conforme a permissão', 'person');
    });
    $('#btn-tema').addEventListener('click', () => {
      const r = document.documentElement;
      r.dataset.tema = r.dataset.tema === 'escuro' ? 'claro' : 'escuro';
      PREF.gravar('tema', r.dataset.tema);
      desenharTopo(reg);
    });
    $('#btn-atalhos').addEventListener('click', mostrarAtalhos);
    $('#btn-menu-movel').addEventListener('click', () => {
      document.documentElement.dataset.menuMovel = 'aberto';
      const f = $('#menu-fundo');
      f.hidden = false;
      const primeiro = $('#menu .menu__item');
      if (primeiro) primeiro.focus();
    });
  }

  function mostrarAtalhos() {
    const L = [
      ['/', 'Buscar na lista da tela'],
      ['J / K', 'Próxima / anterior na grade'],
      ['Enter', 'Abrir a linha selecionada'],
      ['A', 'Assumir o atendimento aberto'],
      ['F', 'Abrir os filtros'],
      ['[', 'Recolher / expandir o menu'],
      ['Esc', 'Fechar gaveta, janela ou detalhe'],
      ['?', 'Esta lista'],
    ];
    modal({
      titulo: 'Atalhos de teclado',
      sub: 'Sugestão S21: funcionam fora de campos de texto.',
      corpo: `<ul class="lista-simples">${L.map(([k, t]) => `<li><kbd>${esc(k)}</kbd><span>${esc(t)}</span></li>`).join('')}</ul>`,
      pe: `<button class="btn btn--pri" data-fechar>Fechar</button>`,
    });
  }

  // ------------------------------------------------------------------------
  // Roteador (hash, funciona por file:// e por servidor estático)
  // ------------------------------------------------------------------------
  function rotear() {
    const partes = (location.hash.replace(/^#\/?/, '') || paginaInicial()).split('/');
    const id = partes[0];
    const reg = REGISTRO.find((r) => r.id === id);
    // Trocar de tela fecha gaveta ou janela aberta: ela pertence à tela anterior.
    app.rotaAtual = id;
    fecharCamada();
    desenharMenu(id);
    desenharTopo(reg);
    const el = $('#conteudo');
    document.documentElement.dataset.menuMovel = 'fechado';
    $('#menu-fundo').hidden = true;
    if (!reg) {
      el.innerHTML = estado('erro', 'Página não encontrada', 'O endereço não corresponde a nenhuma tela do protótipo.', `<a class="btn btn--pri" href="#/${paginaInicial()}">Ir para o início</a>`);
      return;
    }
    if (reg.sug && !on(reg.sug)) {
      el.innerHTML = estado('vazio', 'Tela desligada nesta visão', 'Esta tela é a sugestão ' + reg.sug + ', desligada no seletor "Sugestões ligadas" da faixa acima.', `<a class="btn btn--pri" href="#/sugestoes/${reg.sug}">Ver a sugestão ${reg.sug}</a>`);
      return;
    }
    if (!reg.pode(app.papel)) {
      el.innerHTML = estado('semacesso', 'Sem acesso para ' + app.usuario.rotulo, 'Esta tela não aparece no menu deste papel. No sistema real o servidor responde 403.', `<a class="btn btn--pri" href="#/${paginaInicial()}">Ir para o início</a>`);
      return;
    }
    document.title = reg.titulo + ' · Cadastro V2 (protótipo)';
    const pg = window.PAGINAS[id];
    el.innerHTML = '';
    if (pg) pg(el, partes.slice(1), app);
    else el.innerHTML = estado('vazio', 'Em construção', '');
    el.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------
  // Atalhos globais
  // ------------------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (camada) return;
    const t = e.target;
    if (t.matches && t.matches('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!on('S21')) return; // sem S21 não há atalho de teclado
    if (e.key === '/') { const b = $('.busca input, input[type=search]'); if (b) { e.preventDefault(); b.focus(); b.select(); } }
    else if (e.key === '?') { e.preventDefault(); mostrarAtalhos(); }
    else if (e.key === '[') { alternarMenu(); }
    else document.dispatchEvent(new CustomEvent('atalho', { detail: e }));
  });

  // ------------------------------------------------------------------------
  // Seletor "Sugestões ligadas" (faixa do protótipo)
  // ------------------------------------------------------------------------
  function definirSugestoes(modo, lista) {
    PREF.gravar('ligadasModo', modo);
    if (lista) PREF.gravar('ligadasLista', lista);
    const sel = $('#sel-sugestoes');
    if (sel) sel.value = modo;
    const r = document.documentElement;
    if (!on('S19')) r.dataset.tema = 'claro'; else r.dataset.tema = PREF.ler('tema', 'claro');
    rotear();
  }
  function personalizarSugestoes() {
    const atual = ligadas();
    const extras = (window.SUGESTOES || []).filter((s) => !BASE.includes(s.id) && !SEMPRE.includes(s.id));
    const marcado = (id) => !atual || atual.has(id);
    gaveta({
      titulo: 'Escolher sugestões ligadas',
      sub: 'S1 a S10 são a base desta versão e ficam sempre ligadas. As telas de pesquisa (S28 a S30, S39, S40) também.',
      corpo: `<p class="mudo" style="margin:0 0 10px">Desligada, a tela volta ao comportamento de hoje (ou some, quando não existe hoje).</p>
        <div class="lista-marcar">${extras.map((s) => `<label class="marcar"><input type="checkbox" value="${s.id}" ${marcado(s.id) ? 'checked' : ''}><b>${s.id}</b><span>${esc(s.titulo)}</span></label>`).join('')}</div>`,
      pe: `<button class="btn" data-acao="nenhuma">Desmarcar todas</button><button class="btn" data-acao="todas">Marcar todas</button><button class="btn btn--pri" data-acao="aplicar">Aplicar</button>`,
      aoAbrir: (g) => {
        const caixas = () => $$('input[type=checkbox]', g);
        $('[data-acao=nenhuma]', g).addEventListener('click', () => caixas().forEach((c) => { c.checked = false; }));
        $('[data-acao=todas]', g).addEventListener('click', () => caixas().forEach((c) => { c.checked = true; }));
        $('[data-acao=aplicar]', g).addEventListener('click', () => {
          const lista = caixas().filter((c) => c.checked).map((c) => c.value);
          fecharCamada();
          definirSugestoes('personalizar', lista);
          toast(lista.length + ' sugestões extras ligadas, além da base S1 a S10', 'tune');
        });
      },
    });
  }
  function ligarSeletorSugestoes() {
    const sel = $('#sel-sugestoes');
    if (!sel) return;
    sel.value = PREF.ler('ligadasModo', 'base');
    sel.addEventListener('change', () => {
      if (sel.value === 'escolher') { sel.value = PREF.ler('ligadasModo', 'base'); personalizarSugestoes(); return; }
      definirSugestoes(sel.value);
      toast({ todas: 'Todas as sugestões ligadas', base: 'Só S1 a S10 ligadas (mais as telas de pesquisa)', personalizar: 'Voltou à sua escolha personalizada' }[sel.value], 'tune');
    });
  }

  // ------------------------------------------------------------------------
  // Partida
  // ------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    const r = document.documentElement;
    r.dataset.menu = PREF.ler('menu', 'expandido');
    r.dataset.tema = on('S19') ? PREF.ler('tema', 'claro') : 'claro';
    ligarSeletorSugestoes();
    r.dataset.densidade = PREF.ler('densidade', 'confortavel');
    r.dataset.etiquetas = PREF.ler('etiquetas', 'visiveis');
    $('#menu-fundo').addEventListener('click', () => { r.dataset.menuMovel = 'fechado'; $('#menu-fundo').hidden = true; });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && r.dataset.menuMovel === 'aberto') { r.dataset.menuMovel = 'fechado'; $('#menu-fundo').hidden = true; $('#btn-menu-movel').focus(); }
    });
    $('#btn-etiquetas').addEventListener('click', (e) => {
      r.dataset.etiquetas = r.dataset.etiquetas === 'ocultas' ? 'visiveis' : 'ocultas';
      PREF.gravar('etiquetas', r.dataset.etiquetas);
      e.currentTarget.setAttribute('aria-pressed', r.dataset.etiquetas === 'visiveis');
      e.currentTarget.lastChild.textContent = r.dataset.etiquetas === 'visiveis' ? 'Ocultar etiquetas' : 'Mostrar etiquetas';
    });
    window.addEventListener('hashchange', rotear);
    rotear();
  });

  window.CV2 = {
    $, $$, esc, fmtData, fmtDuracao, minutosDesde, diasAte, iniciais, baixar, csv, PREF,
    situacaoDe, finalizada, statusValidade, statusPesquisa, sla, preAnalise, piorTom, urgencia, pesquisasDe,
    chip, chipSituacao, chipCliente, chipsCliente, corCliente, semaforo, etq, estado, esqueleto, rotuloModulo, rotuloTipo, tituloSol,
    toast, gaveta, modal, fecharCamada, REGISTRO, app, rotear, desenharMenu,
    on, ligadas, BASE, SEMPRE, NUNCA, siglaGr, grsDe, modoSugestoes: () => PREF.ler('ligadasModo', 'base'), definirSugestoes,
  };
})();
