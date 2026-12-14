/* ============================================================================
   Páginas de apoio: Minhas solicitações (visão do solicitante) e as telas que
   já existem e só ganham a casca nova na fase 1.
   ========================================================================== */

(function () {
  const C = window.CV2;
  const D = window.DADOS;
  const { esc } = C;

  function falta(s) {
    const sit = C.situacaoDe(s);
    if (s.correcao) return 'Sua correção: ' + s.correcao;
    if (sit === 'em_analise') return 'Alguém do Tráfego assumir o atendimento';
    if (sit === 'aguardando_rdo') return 'Resultado da pesquisa RDO';
    if (sit === 'pendente_shopee') return 'Retorno da Shopee (espera externa de até 24 h)';
    if (sit === 'pendente_amazon') return 'Retorno da Amazon (espera externa de até 24 h)';
    if (sit === 'em_andamento') return 'Decisão de: ' + s.clientes.filter((c) => !s.decisoes[c]).join(', ');
    return null;
  }

  window.PAGINAS.minhas = (el, _p, app) => {
    const minhas = D.SOLICITACOES.filter((s) => s.solicitante.nome === app.usuario.nome || (app.papel !== 'solicitante' && s.solicitante.nome.startsWith('Carla')));
    if (!C.on('S38')) {
      // Sem S38: lista simples, só com a situação (sem "o que falta" nem correção).
      el.innerHTML = `<div class="grade-caixa"><table class="grade" aria-label="Minhas solicitações"><thead><tr><th><span>Solicitação</span></th><th><span>Número</span></th><th><span>Situação</span></th></tr></thead><tbody>${minhas.map((s) => `<tr style="cursor:default"><td>${esc(C.tituloSol(s))}</td><td class="num">${esc(s.id)}</td><td>${C.chipSituacao(s)}</td></tr>`).join('')}</tbody></table></div>`;
      return;
    }
    el.innerHTML = `
      <div class="alerta alerta--info">${ic('info')}<div><strong>Visão de quem enviou ${C.etq('6.1')}</strong>Em que etapa está, o que falta e os pedidos de correção do Tráfego. ${app.papel !== 'solicitante' ? 'Como você não é solicitante, o exemplo mostra as de Carla Operações (exemplo).' : ''}</div></div>
      <div class="fila" role="list">${minhas.map((s) => {
        const f = falta(s);
        return `<div class="cartao" role="listitem" style="display:grid;gap:10px">
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:1.05rem">${esc(C.tituloSol(s))}</b><span class="mudo num">${esc(s.id)} · ${esc(C.rotuloTipo(s))}</span><span style="margin-left:auto">${C.chipSituacao(s)}</span></div>
          ${f ? `<div class="alerta alerta--${s.correcao ? 'warn' : 'info'}">${ic(s.correcao ? 'undo' : 'hourglass')}<div><strong>${s.correcao ? 'O Tráfego pediu uma correção' : 'Falta'}</strong>${esc(f)}</div>${s.correcao ? `<button class="btn btn--pri" style="margin-left:auto" data-resp="${s.id}">${ic('upload')}Enviar correção</button>` : ''}</div>` : `<div class="mudo">Concluída em ${C.fmtData(s.historico[s.historico.length - 1].em, true)}.</div>`}
          <div class="chips">${s.clientes.map((c) => { const d = s.decisoes[c]; return C.chip(d ? (d.status === 'aprovado' ? 'ok' : 'err') : 'neu', c + (d ? ': ' + d.status : '')); }).join('')}</div>
        </div>`;
      }).join('') || C.estado('vazio', 'Nenhuma solicitação enviada', 'Use “Nova solicitação” para cadastrar um motorista, veículo ou carreta.', '<a class="btn btn--pri" href="#/nova">Nova solicitação</a>')}</div>`;
    C.$$('[data-resp]', el).forEach((b) => b.addEventListener('click', () => {
      const s = D.SOLICITACOES.find((x) => x.id === b.dataset.resp);
      s.historico.push({ em: new Date(D.HOJE.getTime()).toISOString(), por: app.usuario.nome, acao: 'Enviou a correção pedida' });
      s.correcao = null;
      C.toast('Correção enviada. A solicitação volta para a análise.', 'send');
      window.PAGINAS.minhas(el, _p, app);
    }));
  };

  /* ------------------------------------------------------------------
     CLIENTES E GERENCIADORAS

     Cada cliente tem UMA gerenciadora responsável — é para ela que o time
     passa a pesquisa. Mercado Livre e Amazon vão para a Brasil Risk; Shopee,
     para a OpenTech. Isto é configuração, e não regra escrita no código:
     cliente novo, ou troca de gerenciadora, se resolve aqui.

     No sistema, esta tela é uma aba de "Configurar formulário"
     (views/admin-formulario.html), ao lado das operações — porque é lá que os
     clientes já são cadastrados (cfg_operacoes).
     ------------------------------------------------------------------ */
  window.PAGINAS['clientes-gr'] = (el, _p, app) => {
    const ehAdmin = app.papel === 'admin';
    const mapa = {};
    D.GERENCIADORAS.forEach((g) => g.clientes.forEach((c) => { mapa[c] = g.id; }));
    // Todo cliente que aparece em alguma solicitação, mesmo sem gerenciadora.
    const clientes = [...new Set([...Object.keys(mapa), ...D.SOLICITACOES.flatMap((s) => s.clientes)])].sort();
    const semGr = clientes.filter((c) => !mapa[c]);

    el.innerHTML = `
      <section class="cartao cartao--hero">
        <h2>Clientes e gerenciadoras</h2>
        <p>Cada cliente tem uma gerenciadora responsável: é para ela que o time passa a pesquisa.
           A validade também é dela, e a renovação é feita lá dentro. Trocar aqui muda o que aparece
           na janela de atendimento e no Controle de pesquisa.</p>
      </section>

      ${semGr.length ? `<div class="alerta alerta--err">${ic('error')}<div><strong>${semGr.length} cliente${semGr.length > 1 ? 's' : ''} sem gerenciadora</strong>${semGr.map(esc).join(', ')} — a solicitação desse cliente não tem para onde ir.</div></div>` : ''}

      <section class="cartao" style="padding:0;overflow:hidden">
        <div class="cartao__cab" style="padding:14px 16px;border-bottom:1px solid var(--c-border);margin:0">
          <h2>${ic('hub')}Casamento cliente → gerenciadora</h2>
          <span class="mudo" style="font-size:.86rem">${ehAdmin ? 'Você pode alterar' : 'Só o administrador altera'}</span>
        </div>
        <div class="grade-caixa" style="border:0;border-radius:0">
          <table class="grade" aria-label="Clientes e gerenciadoras">
            <thead><tr><th><span>Cliente</span></th><th><span>Gerenciadora responsável</span></th><th><span>Pesquisas hoje</span></th></tr></thead>
            <tbody>${clientes.map((c) => {
              const n = D.SOLICITACOES.filter((s) => s.clientes.includes(c)).length;
              return `<tr>
                <td>${C.chipCliente(c)}</td>
                <td>
                  <select data-cliente="${esc(c)}" aria-label="Gerenciadora de ${esc(c)}" ${ehAdmin ? '' : 'disabled'}>
                    <option value="" ${mapa[c] ? '' : 'selected'}>— sem gerenciadora —</option>
                    ${D.GERENCIADORAS.map((g) => `<option value="${g.id}" ${mapa[c] === g.id ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}
                  </select>
                </td>
                <td class="num">${n}</td>
              </tr>`;
            }).join('')}</tbody>
          </table>
        </div>
      </section>

      <section class="cartao">
        <div class="cartao__cab"><h2>${ic('verified_user')}As gerenciadoras</h2></div>
        <ul class="lista-simples">
          ${D.GERENCIADORAS.map((g) => `<li>${ic('verified_user')}<span><b>${esc(g.nome)}</b> atende ${g.clientes.length ? C.chipsCliente(g.clientes) : '<span class="mudo">nenhum cliente</span>'}<br>
            <span class="mudo">Validade da pesquisa: ${g.api ? 'pela API da ' + esc(g.sigla) : 'API ainda não ligada — o campo fica em branco'}</span></span></li>`).join('')}
        </ul>
        <p class="mudo" style="font-size:.86rem;margin-top:8px">${ic('info', 'p')} Cadastrar gerenciadora nova é a mesma tela, na implementação: hoje o protótipo traz as duas que você usa.</p>
      </section>`;

    C.$$('select[data-cliente]', el).forEach((sel) => sel.addEventListener('change', () => {
      const novo = {};
      C.$$('select[data-cliente]', el).forEach((s) => { if (s.value) novo[s.dataset.cliente] = s.value; });
      localStorage.setItem('cv2.clienteGr', JSON.stringify(novo));
      C.toast('Casamento salvo. Recarregando para aplicar em todas as telas.', 'link');
      setTimeout(() => location.reload(), 700);
    }));
  };

  const EXISTENTES = {
    nova: ['views/cadastro.html e views/modulo-formulario.html', 'O formulário nativo continua igual; na fase 1 ganha só a casca (menu lateral, tokens, fonte local).'],
    blacklist: ['views/blacklist.html', 'Mantida como está; ganha a casca. Ver S33 (blacklist também por CPF do condutor e placa).'],
    relatorios: ['views/relatorios.html', 'Mantida; sai do menu da conta e entra no menu lateral. Os KPIs corrigidos (S8) valem aqui também.'],
    usuarios: ['views/admin-usuarios.html', 'Mantida; ganha a casca.'],
    formulario: ['views/admin-formulario.html', 'Mantida; ganha a casca. É onde se configuram documentos, validade e escopo.'],
  };
  Object.entries(EXISTENTES).forEach(([id, [arq, txt]]) => {
    window.PAGINAS[id] = (el) => {
      el.innerHTML = `<div class="cartao">${C.estado('existente', 'Tela existente: fora do protótipo', txt, `<code class="mudo">${esc(arq)}</code>`)}</div>`;
    };
  });
})();
