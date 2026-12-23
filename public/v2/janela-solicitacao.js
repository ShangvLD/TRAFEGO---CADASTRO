/* ============================================================================
   Janela "Detalhes da solicitação" no desenho do protótipo — peças COMUNS

   Referência: janela(id) em docs/v2/visual-geral/prototipo/v1/js/pg-outras.js.
   Ordem do protótipo: chips → Pré-análise automática → fichas do cadastro →
   Pesquisa RDO → Decisão por cliente → Tempo → rodapé.

   As duas telas de Solicitações de cadastro montam a janela com estas peças:
     views/responsavel.html    terceiro (decisão por cliente)
     views/modulo-painel.html  agregado e candidato (decisão do cadastro inteiro)
   Cada tela continua dona do que DECIDE (RDO, aprovar, reprovar, excluir): as
   peças daqui só devolvem HTML e não chamam o servidor.

   O que a tela real tem e o protótipo não tinha entra no mesmo desenho, sem
   esconder nada: quem está no atendimento, o que falta, outras respostas do
   formulário, a lista de documentos e o histórico.

   Depende de: window.ic (public/v2/icones.js), window.CVG e window.PECAS
   (public/v2/base.js), window.FichasCadastro (public/v2/fichas.js).
   ========================================================================== */
(function () {
  'use strict';

  const ic = (n) => window.ic(n);
  const esc = (t) => String(t == null ? '' : t)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FC = () => window.FichasCadastro;
  const quando = (v) => (window.Atendimento && window.Atendimento.quando ? window.Atendimento.quando(v)
    : (window.dataBR ? window.dataBR(v) : String(v || '')));

  /** Título de bloco, como bloco-tit do protótipo. */
  const secao = (icone, titulo) => `<h4 class="bloco-tit">${ic(icone)}${titulo}</h4>`;

  /** Chip de cliente (mesma cor do resto do sistema). */
  const chipsClientes = (lista) => (window.CVG ? window.CVG.chipsCliente(lista || []) : (lista || []).map(esc).join(' '));

  /**
   * Linha de chips do topo: situação, clientes, prioridade, tipo de pesquisa.
   * @param o { selo, clientes, prioridade, pesquisa, falta }
   */
  function topo(o) {
    const chips = [
      o.selo || '',
      (o.clientes && o.clientes.length) ? `<span class="chips">${chipsClientes(o.clientes)}</span>` : '',
      o.prioridade ? `<span class="chip chip--contorno">${esc(o.prioridade)}</span>` : '',
      o.pesquisa ? `<span class="chip chip--contorno">${esc(o.pesquisa)}</span>` : '',
    ].join('');
    const falta = o.falta && o.falta.length
      ? `<p class="det-falta">${ic('schedule')} Falta: ${o.falta.map(esc).join(' · ')}</p>` : '';
    return `<div class="det-topo">${chips}</div>${falta}`;
  }

  /** Quem está cuidando do cadastro (vem de public/js/atendimento.js). */
  function atendimento(resumo) {
    if (!resumo || !resumo.emAtendimento) return '';
    const r = resumo.responsavel;
    const cols = (resumo.colaboradores || []).map((c) => String(c.nome || '').split(/\s+/)[0]).filter(Boolean);
    return `<div class="alerta alerta--info">${ic('person')}<span>
      <strong>Em atendimento${r ? ' com ' + esc(r.nome) : ' (sem responsável)'}</strong>
      ${r && r.desde ? 'desde ' + esc(quando(r.desde)) : ''}${cols.length ? ' · colaboradores: ' + esc(cols.join(', ')) : ''}
      ${resumo.atualizadoEm ? ' · última atualização ' + esc(quando(resumo.atualizadoEm)) : ''}</span></div>`;
  }

  /**
   * Pré-análise automática: os MESMOS sinais da linha da lista (caixa.sinais).
   * Dois sinais, Documentos e Prazo (decisão de 18/12/2026): o terceiro, a
   * blacklist por cadastro, só entra quando o servidor informar o dado.
   */
  function preAnalise(sinais) {
    if (!sinais || !sinais.length) return '';
    return secao('rule', 'Pré-análise automática') +
      `<div class="sema sema--grande sema--${sinais.length}">${sinais.map((x) => `<div class="sema__s sema__s--${x.t}">${ic(x.ic)}
        <span>${esc(x.tit)}<small>${esc(x.txt)}</small></span></div>`).join('')}</div>`;
  }

  /**
   * As fichas do cadastro e as respostas que não couberam nelas.
   * @param o { detalhes, docsPortal (undefined = carregando), anexosForms, pular (RegExp de rótulos a omitir) }
   */
  function cadastro(o) {
    const F = FC();
    const campos = F.campos(o.detalhes, { pular: o.pular });
    const docs = (o.docsPortal || []).filter((d) => !F.ehRdo(d.tipo)).concat(F.anexosDoForms(o.anexosForms));
    const fx = F.fichas(campos, docs, { carregandoDocs: o.docsPortal === undefined });
    const outras = fx.outros.length
      ? secao('description', 'Outras respostas') + `<dl class="ac-campos">${fx.outros.map(([rot, val]) => {
        const v = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? `<a href="mailto:${esc(val)}">${esc(val)}</a>` : esc(val);
        return `<div class="ac-campo"><dt>${esc(rot)}</dt><dd>${v}</dd></div>`;
      }).join('')}</dl>`
      : '';
    if (!campos.length && !docs.length) {
      return fx.html + '<p class="det-vazio">Sem dados detalhados neste cadastro.</p>';
    }
    return fx.html + outras;
  }

  /**
   * Todos os documentos, numa lista só, dizendo de onde cada um veio. O
   * comprovante do RDO fica no bloco do RDO, não aqui.
   */
  function documentos(o) {
    const F = FC();
    const forms = F.anexosDoForms(o.anexosForms);
    if (o.docsPortal === undefined) {
      return secao('folder', 'Documentos') + `<p class="det-vazio">${ic('hourglass')} Carregando os documentos…</p>`;
    }
    const portal = (o.docsPortal || []).filter((d) => !F.ehRdo(d.tipo));
    const todos = portal.concat(forms);
    return secao('folder', `Documentos (${todos.length})`) + (todos.length
      ? `<div class="ac-docs">${todos.map(F.docCard).join('')}</div>`
      : '<p class="det-vazio">Nenhum documento anexado nesta solicitação.</p>');
  }

  /**
   * Tempo, com barra e meta, como barraMeta() do protótipo. Só desenha a barra
   * que tem dado: tempo que o servidor não informa não vira zero nem traço.
   * @param o { paraAssumirMin, esperandoMin, abertaMin, totalMin, metaMin, finalizado }
   */
  function tempo(o) {
    const P = window.PECAS;
    if (!P) return '';
    const barras = [];
    if (o.paraAssumirMin != null) {
      barras.push(P.barraMeta({ rotulo: 'Esperando ser assumida', valor: o.paraAssumirMin, meta: 30 }));
    } else if (o.esperandoMin != null) {
      barras.push(P.barraMeta({ rotulo: 'Esperando ser assumida (ainda ninguém assumiu)', valor: o.esperandoMin, meta: 30 }));
    }
    if (o.finalizado && o.totalMin != null) {
      barras.push(P.barraMeta({ rotulo: 'Tempo até concluir', valor: o.totalMin, meta: o.metaMin != null ? o.metaMin : undefined }));
    } else if (!o.finalizado && o.abertaMin != null) {
      barras.push(P.barraMeta({ rotulo: 'Aberta há', valor: o.abertaMin, meta: o.metaMin != null ? o.metaMin : undefined }));
    }
    if (!barras.length) return '';
    return secao('schedule', 'Tempo') + `<div class="bm-lista">${barras.join('')}</div>`;
  }

  /** Quem passou pelo cadastro (só os módulos mandam o histórico). */
  function historico(lista) {
    if (!lista || !lista.length) return '';
    return secao('history', 'Quem passou por este cadastro') +
      `<ul class="ac-hist">${lista.map((h) => `<li><b>${esc(h.usuario_nome)}</b>
        <span class="mudo">${h.papel === 'responsavel' ? 'Responsável' : 'Colaborador'}${h.entrou_em ? ' · entrou ' + esc(quando(h.entrou_em)) : ''}${h.saiu_em ? ' · saiu ' + esc(quando(h.saiu_em)) : ''}</span></li>`).join('')}</ul>`;
  }

  /**
   * Ciclo de vida: o caminho que o cadastro percorreu (P2.B).
   *
   * Mostra do mais novo para o mais antigo, dizendo quem moveu e por quê.
   * "sistema" é quando o próprio dado moveu (uma decisão, o RDO, a
   * formalização); "humano" é quando alguém mandou. Sem eventos, não desenha
   * nada — cadastro antigo não tem histórico, e inventar linha seria mentira.
   */
  const ESTADO_ROTULO = {
    enviada: 'Enviada',
    em_analise: 'Em análise',
    pendencia_documento: 'Pendência de documento',
    aprovada_para_cadastro: 'Aprovada para cadastro',
    em_cadastro: 'Em cadastro',
    formalizada_no_datapar: 'Formalizada no Datapar',
    rejeitada: 'Rejeitada',
    cancelada: 'Cancelada',
  };
  const rotuloEstado = (id) => ESTADO_ROTULO[id] || String(id || '');

  function cicloDeVida(eventos) {
    if (!eventos || !eventos.length) return '';
    const linhas = eventos.map((ev) => {
      // Quem aparece sempre que o evento guardou um nome: mesmo quando o
      // estado foi derivado pelo sistema, a ação que o causou teve autor, e
      // essa é justamente a pergunta que o histórico existe para responder.
      const quem = ev.quem ? 'por ' + esc(ev.quem) : 'pelo sistema';

      // ANOTAÇÃO, não transição: `de` igual a `para` é o que o P5 grava quando
      // o usuário confirma uma duplicidade ou recusa uma renovação. A
      // solicitação não mudou de estado; alguém registrou uma decisão. Desenhar
      // "Enviada → Enviada" seria mentir sobre o que aconteceu.
      if (ev.de && ev.de === ev.para) {
        return `<li class="ac-hist__nota"><b>${esc(ev.motivo || 'Anotação')}</b>
          <span class="mudo">${esc(quando(ev.em))} · ${quem}</span></li>`;
      }

      const de = ev.de ? `${esc(rotuloEstado(ev.de))} → ` : '';
      return `<li><b>${de}${esc(rotuloEstado(ev.para))}</b>
        <span class="mudo">${esc(quando(ev.em))} · ${quem}${ev.motivo ? ' · ' + esc(ev.motivo) : ''}</span></li>`;
    });
    return secao('sync', 'Caminho deste cadastro') + `<ul class="ac-hist">${linhas.join('')}</ul>`;
  }

  /** Minutos entre um carimbo do banco e agora (ou outro carimbo). null se faltar. */
  function minutosDesde(de, ate) {
    const conv = (v) => (v ? (window.comoData ? window.comoData(v) : new Date(v)) : null);
    const a = conv(de);
    const b = ate ? conv(ate) : new Date();
    if (!a || !b || isNaN(a) || isNaN(b)) return null;
    return Math.max(0, Math.round((b - a) / 60000));
  }

  window.JanelaSolicitacao = { secao, topo, atendimento, preAnalise, cadastro, documentos, tempo, historico, cicloDeVida, rotuloEstado, minutosDesde, chipsClientes };
})();
