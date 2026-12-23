/* ============================================================================
   P5 — Memória de cadastro no formulário nativo

   Três coisas, e nenhuma delas impede o envio:

     1. SUGESTÃO. Digitar três letras do nome do motorista traz até dez nomes
        do Datapar. Escolher um preenche CPF e nome com a grafia de lá — que é
        o que mata as 514 grafias distintas que o campo livre produziu.

     2. A PLACA PUXA O PROPRIETÁRIO. Informada a placa, o veículo vem do
        espelho e o proprietário vem junto. Quando o espelho sabe o documento,
        o campo fica preenchido e somente leitura. Quando não sabe, fica
        editável com o motivo escrito — ver `aplicarProprietario`.

     3. AVISO DE DUPLICIDADE. CPF ou placa que já tenham solicitação em
        andamento mostram um aviso com o número da solicitação existente. É
        AVISO, não bloqueio: o usuário confirma e segue.

   SE O ESPELHO NÃO RESPONDER, NADA MUDA. Toda chamada aqui é "se der certo,
   melhora"; nenhuma trava campo, nenhuma impede o envio. O formulário sem
   este arquivo continua sendo o formulário de antes.

   Depende só de fetch e do DOM. Sem biblioteca, sem CDN.
   ========================================================================== */
(function () {
  'use strict';

  var MINIMO = 3;
  var ESPERA_MS = 300; // o quanto se espera parar de digitar antes de buscar

  /* Como os campos se chamam no formulário. Ficam aqui, num lugar só, porque
     são o contrato com `cfg_campos`: se um id mudar lá, muda aqui. */
  var CAMPOS = {
    condutorNome: 'condutor_nome',
    condutorCpf: 'condutor_cpf',
    placaCavalo: 'placa_cavalo',
    placaCarreta: 'placa_carreta',
    proprietarioNome: 'proprietario_nome',
    proprietarioDocumento: 'proprietario_documento',
  };

  /* O que foi escolhido de lista, por campo. Vira `proveniencia` no envio. */
  var marcas = { condutor: null, proprietario: null, cavalo: null, carreta: null };

  /* Decisões que a pessoa tomou diante do que a memória mostrou. Viram
     anotação no histórico da solicitação — ver `src/memoria/anotacoes.js`.
     Não são campo do cadastro: são o registro de por que se seguiu assim. */
  var decisoes = { duplicidade: null, renovacao: null };

  /* Onde a identificação fica guardada ao trocar de tela para a renovação.
     SESSIONSTORAGE, E NÃO A URL: um CPF não vai em endereço de página. */
  var CHAVE_RENOVACAO = 'memoria-cadastro:renovacao';

  function esc(t) {
    var d = document.createElement('div');
    d.textContent = t == null ? '' : String(t);
    return d.innerHTML;
  }

  function digitos(v) {
    return String(v || '').replace(/\D/g, '');
  }

  function formatarCpf(d) {
    d = digitos(d);
    if (d.length !== 11) return d;
    return d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9);
  }

  function formatarDocumento(d) {
    d = digitos(d);
    if (d.length === 11) return formatarCpf(d);
    if (d.length !== 14) return d;
    return (
      d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8, 12) + '-' + d.slice(12)
    );
  }

  function dataBr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '';
    var p = iso.slice(0, 10).split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  async function pedir(caminho, corpo) {
    try {
      var r = await fetch('/api/memoria/' + caminho, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo || {}),
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) {
      // Espelho fora do ar é silêncio, não erro na cara do usuário: ele está
      // preenchendo um formulário, não administrando um banco.
      return null;
    }
  }

  function campo(form, id) {
    return form.querySelector('[data-campo="' + id + '"]');
  }

  function entrada(form, id) {
    return form.querySelector('#' + id);
  }

  /* --- a tarja abaixo de um campo ---------------------------------------- */
  function tarja(form, id, classe, html) {
    var c = campo(form, id);
    if (!c) return null;
    var t = c.querySelector('.mem-tarja');
    if (!t) {
      t = document.createElement('div');
      t.className = 'mem-tarja';
      c.appendChild(t);
    }
    t.className = 'mem-tarja mem-tarja--' + classe;
    t.innerHTML = html;
    t.hidden = !html;
    return t;
  }

  function limparTarja(form, id) {
    var c = campo(form, id);
    var t = c && c.querySelector('.mem-tarja');
    if (t) t.remove();
  }

  /* =======================================================================
     1. Sugestão de motorista
     ===================================================================== */
  function ligarSugestao(form) {
    var elNome = entrada(form, CAMPOS.condutorNome);
    var elCpf = entrada(form, CAMPOS.condutorCpf);
    if (!elNome) return;

    var caixaCampo = campo(form, CAMPOS.condutorNome);
    var lista = document.createElement('ul');
    lista.className = 'mem-sugestoes';
    lista.hidden = true;
    lista.setAttribute('role', 'listbox');
    caixaCampo.appendChild(lista);

    var temporizador = null;

    function fechar() {
      lista.hidden = true;
      lista.innerHTML = '';
    }

    function escolher(item) {
      elNome.value = item.nome || '';
      if (elCpf && item.cpf) {
        elCpf.value = formatarCpf(item.cpf);
        elCpf.dispatchEvent(new Event('change', { bubbles: true }));
      }
      marcas.condutor = { wrId: digitos(item.cpf), origem: 'espelho' };
      tarja(
        form,
        CAMPOS.condutorNome,
        'ok',
        '<span class="mem-ponto"></span>Nome como está no Datapar' +
          (item.vistoEm ? ' · dados de ' + esc(dataBr(item.vistoEm)) : '')
      );
      fechar();
      elNome.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function desenhar(itens) {
      if (!itens.length) return fechar();
      lista.innerHTML = itens
        .map(function (i, n) {
          return (
            '<li role="option" tabindex="0" data-n="' + n + '">' +
            '<strong>' + esc(i.nome || '—') + '</strong>' +
            '<span>' + esc(formatarCpf(i.cpf)) +
            (i.tipo ? ' · ' + esc(i.tipo) : '') +
            (i.situacao ? ' · ' + esc(i.situacao) : '') +
            '</span></li>'
          );
        })
        .join('');
      lista.hidden = false;
      Array.prototype.forEach.call(lista.children, function (li) {
        var item = itens[Number(li.getAttribute('data-n'))];
        li.addEventListener('mousedown', function (ev) {
          ev.preventDefault();
          escolher(item);
        });
        li.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            escolher(item);
          }
        });
      });
    }

    elNome.addEventListener('input', function () {
      // Digitou à mão depois de escolher: a marca de origem cai. Não dá para
      // dizer que veio do Datapar um nome que a pessoa editou.
      marcas.condutor = null;
      limparTarja(form, CAMPOS.condutorNome);

      var termo = elNome.value.trim();
      clearTimeout(temporizador);
      if (termo.length < MINIMO) return fechar();
      temporizador = setTimeout(async function () {
        var r = await pedir('busca', { tipo: 'motorista', termo: termo });
        if (!r || !r.ok) return fechar();
        if (r.fonte === 'ausente') return fechar();
        desenhar(r.itens || []);
      }, ESPERA_MS);
    });

    elNome.addEventListener('blur', function () {
      setTimeout(fechar, 150);
    });
    elNome.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') fechar();
      if (ev.key === 'ArrowDown' && !lista.hidden && lista.firstChild) {
        ev.preventDefault();
        lista.firstChild.focus();
      }
    });
  }

  /* =======================================================================
     2. A placa puxa o veículo e o proprietário
     ===================================================================== */
  function aplicarProprietario(form, prop, papel) {
    var elNome = entrada(form, CAMPOS.proprietarioNome);
    var elDoc = entrada(form, CAMPOS.proprietarioDocumento);
    if (!elNome && !elDoc) return;

    function soltar() {
      if (elNome) elNome.readOnly = false;
      if (elDoc) elDoc.readOnly = false;
      marcas.proprietario = null;
    }

    if (!prop) return soltar();

    if (prop.desfecho === 'unico') {
      if (elNome) {
        elNome.value = prop.nome || '';
        // Somente leitura, não desabilitado: campo desabilitado não é enviado
        // pelo formulário, e o valor precisa chegar ao servidor.
        elNome.readOnly = true;
      }
      if (elDoc) {
        elDoc.value = formatarDocumento(prop.documento);
        elDoc.readOnly = true;
      }
      marcas.proprietario = { wrId: prop.wrId, origem: 'espelho' };
      tarja(
        form,
        CAMPOS.proprietarioNome,
        'ok',
        '<span class="mem-ponto"></span>Veio da placa, pelo cadastro do Datapar. ' +
          '<button type="button" class="mem-link" data-mem-soltar="1">Corrigir à mão</button>'
      );
      var btn = campo(form, CAMPOS.proprietarioNome).querySelector('[data-mem-soltar]');
      if (btn) {
        btn.addEventListener('click', function () {
          soltar();
          tarja(form, CAMPOS.proprietarioNome, 'aviso',
            'Preenchido à mão. Vai sinalizado para o cadastrador conferir.');
        });
      }
      return;
    }

    // Todos os outros desfechos: o campo FICA EDITÁVEL e o motivo é dito.
    // Travar aqui emperraria justamente o caso mais urgente — o veículo novo.
    soltar();
    if (elNome && prop.nome && prop.desfecho !== 'nao_encontrado') elNome.value = prop.nome;

    var textos = {
      frota_propria: 'Frota própria da Jomed — o proprietário é a própria empresa.',
      sem_documento: 'O Datapar tem este proprietário, mas sem CNPJ. Informe o documento.',
      ambiguo: prop.aviso || 'Há mais de um parceiro com este nome. Confirme o documento com o Tráfego.',
      nao_encontrado: 'Proprietário não encontrado no Datapar. Vai sinalizado para o cadastrador criar.',
      fonte_ausente: 'O cadastro de parceiros do Datapar não está disponível agora. Informe à mão.',
      sem_nome: 'O espelho não trouxe o proprietário desta placa.',
    };
    tarja(form, CAMPOS.proprietarioNome,
      prop.desfecho === 'ambiguo' ? 'alerta' : 'aviso',
      esc(textos[prop.desfecho] || 'Informe o proprietário à mão.'));
  }

  function ligarPlaca(form, idCampo, papel) {
    var el = entrada(form, idCampo);
    if (!el) return;

    el.addEventListener('change', async function () {
      var placa = String(el.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      marcas[papel] = null;
      if (placa.length !== 7) return limparTarja(form, idCampo);

      var r = await pedir('veiculo', { placa: placa });
      if (!r || !r.ok) return;

      if (r.fonte === 'ausente') {
        tarja(form, idCampo, 'aviso', 'Espelho do Datapar indisponível — siga preenchendo à mão.');
        return;
      }
      if (!r.achado) {
        tarja(form, idCampo, 'aviso',
          'Placa não encontrada no Datapar. Se é veículo novo, siga: vai sinalizada para cadastrar.');
        aplicarProprietario(form, null, papel);
        avisarDuplicidade(form, idCampo, { placa: placa });
        return;
      }

      var v = r.veiculo;
      marcas[papel] = { wrId: v.wrId, origem: 'espelho' };

      // O papel vem do espelho: se a placa de um semi-reboque foi digitada no
      // campo do cavalo, dizer isso agora é melhor do que o Datapar recusar
      // depois.
      var discorda =
        (papel === 'cavalo' && v.papel === 'carreta') || (papel === 'carreta' && v.papel === 'cavalo');

      var resumo =
        '<span class="mem-ponto"></span>' +
        esc([v.marcaModelo, v.ano].filter(Boolean).join(' · ') || 'Veículo do Datapar') +
        (v.situacao ? ' · ' + esc(v.situacao) : '') +
        (v.vistoEm ? ' · dados de ' + esc(dataBr(v.vistoEm)) : '');

      if (discorda) {
        tarja(form, idCampo, 'alerta',
          resumo + '<br>No Datapar esta placa é de <strong>' + esc(v.papel) + '</strong>, não de ' +
          esc(papel) + '. Confira o campo.');
      } else if (v.situacao && String(v.situacao).toUpperCase() !== 'ATIVA') {
        tarja(form, idCampo, 'alerta',
          resumo + '<br>Situação <strong>' + esc(v.situacao) + '</strong> no Datapar.');
      } else {
        tarja(form, idCampo, 'ok', resumo);
      }

      aplicarProprietario(form, v.proprietario, papel);
      avisarDuplicidade(form, idCampo, { placa: placa });
    });
  }

  /* =======================================================================
     3. Aviso de duplicidade
     ===================================================================== */
  async function avisarDuplicidade(form, idCampo, chave, identificacao) {
    var r = await pedir('historico', chave);
    var c = campo(form, idCampo);
    if (!c) return;

    oferecerRenovacao(form, idCampo, r, identificacao);
    if (chave && chave.cpf) mostrarSituacao(form, chave.cpf, r);

    var antigo = c.querySelector('.mem-dup');
    if (antigo) antigo.remove();
    if (!r || !r.ok || !r.emAndamento || !r.emAndamento.length) return;

    var itens = r.emAndamento
      .map(function (i) {
        return (
          '<li>Solicitação <a href="/acompanhamento?abrir=' + encodeURIComponent(i.id) + '">nº ' +
          esc(i.id) + '</a>' +
          (i.situacao ? ' · ' + esc(i.situacao) : '') +
          (i.criadoEm ? ' · de ' + esc(dataBr(i.criadoEm)) : '') +
          '</li>'
        );
      })
      .join('');

    var caixa = document.createElement('div');
    caixa.className = 'mem-dup';
    caixa.innerHTML =
      '<p class="mem-dup__titulo">' + esc(r.aviso || 'Já existe solicitação em andamento.') + '</p>' +
      '<ul>' + itens + '</ul>' +
      (r.pesquisa && r.pesquisa.validade
        ? '<p class="mem-dup__pesquisa">Pesquisa anterior de ' + esc(dataBr(r.pesquisa.dataPesquisa)) +
          ', válida até ' + esc(dataBr(r.pesquisa.validade)) + '. Pode ser caso de renovação.</p>'
        : '') +
      '<label class="mem-dup__confirma"><input type="checkbox" data-mem-confirma="1"> ' +
      'Já verifiquei e quero abrir outra mesmo assim</label>';
    c.appendChild(caixa);

    var chk = caixa.querySelector('[data-mem-confirma]');
    chk.addEventListener('change', function () {
      // O formato é o que `src/memoria/anotacoes.js` espera. Um contrato só.
      decisoes.duplicidade = chk.checked
        ? { confirmou: true, abertas: r.emAndamento.map(function (i) { return i.id; }) }
        : null;
    });
  }

  /* =======================================================================
     4. Renovação: oferecer antes de deixar abrir cadastro novo

     A pesquisa ainda vale. Abrir cadastro completo aqui é refazer trabalho
     que já existe — e é o que mais enche a fila. Então a tela OFERECE o
     caminho da renovação. Quem recusa escreve por quê, e a justificativa
     fica no histórico da solicitação, não só na cabeça de quem preencheu.
     ===================================================================== */
  function oferecerRenovacao(form, idCampo, r, identificacao) {
    var c = campo(form, idCampo);
    if (!c) return;

    var antigo = c.querySelector('.mem-renov');
    if (antigo) antigo.remove();
    decisoes.renovacao = null;
    if (!r || !r.ok || !r.renovacao || !r.renovacao.cabe) return;

    var dias = r.renovacao.diasRestantes;
    var caixa = document.createElement('div');
    caixa.className = 'mem-renov';
    caixa.innerHTML =
      '<p class="mem-renov__titulo">' + esc(r.renovacao.texto) +
        (typeof dias === 'number' && dias >= 0
          ? ' <span class="mudo">(' + (dias === 0 ? 'vence hoje' : dias + ' dia' + (dias === 1 ? '' : 's')) + ')</span>'
          : '') +
      '</p>' +
      '<div class="mem-renov__acoes">' +
        '<button type="button" class="btn btn--secundario" data-mem-renovar="1">Ir para a renovação</button>' +
        '<button type="button" class="mem-link" data-mem-nao-renovar="1">Não é renovação</button>' +
      '</div>' +
      '<div class="mem-renov__motivo" hidden>' +
        '<label for="mem-renov-motivo">Por que não é renovação?</label>' +
        '<textarea id="mem-renov-motivo" rows="2" maxlength="300" ' +
          'placeholder="Ex.: mudou de empresa e o cadastro precisa nascer de novo."></textarea>' +
      '</div>';
    c.appendChild(caixa);

    caixa.querySelector('[data-mem-renovar]').addEventListener('click', function () {
      // A identificação viaja pela sessão, não pelo endereço.
      try {
        sessionStorage.setItem(CHAVE_RENOVACAO, JSON.stringify(identificacao || {}));
      } catch (e) { /* sem sessionStorage a pessoa digita de novo, e pronto */ }
      window.location.href =
        '/cadastro/terceiro?pesquisa=renovacao&alvo=' + encodeURIComponent(r.renovacao.alvo || 'motorista');
    });

    var area = caixa.querySelector('.mem-renov__motivo');
    var txt = caixa.querySelector('#mem-renov-motivo');
    caixa.querySelector('[data-mem-nao-renovar]').addEventListener('click', function () {
      area.hidden = false;
      txt.focus();
    });
    // Clicar em "Não é renovação" JÁ É a recusa; o texto é o detalhe. Exigir
    // a frase só ensinaria a digitar ponto final.
    caixa.querySelector('[data-mem-nao-renovar]').addEventListener('click', function () {
      decisoes.renovacao = { recusou: true, motivo: '', pesquisaAte: r.renovacao.validade || null };
    });
    txt.addEventListener('input', function () {
      decisoes.renovacao = {
        recusou: true,
        motivo: txt.value.trim(),
        pesquisaAte: r.renovacao.validade || null,
      };
    });
  }

  /** Veio da oferta de renovação: preenche a identificação que ficou guardada
      e apaga o rastro — ela não fica na sessão depois de usada. */
  function aproveitarRenovacaoPedida() {
    var bruto = null;
    try {
      bruto = sessionStorage.getItem(CHAVE_RENOVACAO);
      sessionStorage.removeItem(CHAVE_RENOVACAO);
    } catch (e) { return; }
    if (!bruto) return;

    var dados;
    try { dados = JSON.parse(bruto); } catch (e) { return; }
    if (!dados || !dados.campo || !dados.valor) return;

    // O bloco da renovação é desenhado depois que a configuração chega; por
    // isso se espera o campo aparecer, por tempo limitado.
    var tentativas = 0;
    var t = setInterval(function () {
      var el = document.getElementById(dados.campo);
      if (el) {
        clearInterval(t);
        el.value = dados.valor;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        return;
      }
      if (++tentativas > 40) clearInterval(t);
    }, 150);
  }

  /* =======================================================================
     5. O que já se sabe do condutor: GRs e Datapar

     Com o CPF preenchido, o espaço livre embaixo do nome passa a mostrar
     duas coisas que hoje obrigam a abrir outro sistema:

       - A SITUAÇÃO NAS GERENCIADORAS. Só a BrasilRisk tem integração. As
         outras aparecem NOMEADAS como "sem integração" — calar sobre elas
         faria o quadro ser lido como "nada pendente em lugar nenhum".
         A situação e o rótulo vêm do servidor (src/memoria/resumo.js), que
         usa o mesmo classificador da tela Pesquisa GR.

       - O CÓDIGO DO MOTORISTA NO DATAPAR, quando o CPF já casa com o espelho
         do WR. Sem casamento não escreve "não cadastrado": escreve que o
         espelho não achou. Ausência de prova não é prova de ausência — a
         mesma regra do detalhe em views/responsavel.html.

     É informação, não trava: nada aqui impede preencher nem enviar.
     ===================================================================== */
  var TOM_CLASSE = { ok: 'ok', erro: 'err', atencao: 'warn', andamento: 'info', neutro: 'neu' };

  function caixaSituacao(form) {
    var c = campo(form, CAMPOS.condutorNome);
    if (!c) return null;
    var caixa = c.querySelector('.mem-sit');
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.className = 'mem-sit';
      c.appendChild(caixa);
    }
    return caixa;
  }

  /** Uma linha de gerenciadora: nome, chip da situação e o prazo, quando há. */
  function linhaGr(g) {
    var s = g.situacao || {};
    var tom = TOM_CLASSE[s.tom] || 'neu';
    var prazo = '';
    if (g.validade && (s.id === 'valida' || s.id === 'vence_em_breve' || s.id === 'vencida')) {
      prazo = (s.id === 'vencida' ? 'venceu em ' : 'até ') + dataBr(g.validade) +
        (g.diasRestantes == null ? '' : ' (' + g.diasRestantes + ' dias)');
    }
    return (
      '<div class="mem-sit__linha">' +
        '<span class="mem-sit__gr">' + esc(g.nome) + '</span>' +
        '<span class="mem-sit__chip mem-sit__chip--' + tom + '" title="' + esc(s.ajuda || '') + '">' +
          esc(s.rotulo || 'Sem consulta') + '</span>' +
        (prazo ? '<span class="mem-sit__prazo">' + esc(prazo) + '</span>' : '') +
      '</div>'
    );
  }

  /** O bloco do Datapar. `c` é a resposta de /api/memoria/cadastro, ou null. */
  function linhaDatapar(c) {
    if (c === null) return '<div class="mem-sit__linha mem-sit__linha--datapar"><span class="mem-sit__gr">Datapar</span>' +
      '<span class="mudo">consultando…</span></div>';
    if (!c.achado || !c.wrId) {
      var motivo = c.motivo === 'fonte_ausente'
        ? 'o espelho do Datapar não está disponível aqui'
        : 'este CPF não está no espelho do Datapar';
      return '<div class="mem-sit__linha mem-sit__linha--datapar">' +
        '<span class="mem-sit__gr">Datapar</span>' +
        '<span class="mudo">Sem código — ' + esc(motivo) + '.</span></div>';
    }
    var extra = [c.situacao || '', c.vistoEm ? 'visto em ' + dataBr(c.vistoEm) : '']
      .filter(Boolean).join(' · ');
    return '<div class="mem-sit__linha mem-sit__linha--datapar">' +
      '<span class="mem-sit__gr">Datapar</span>' +
      '<span class="mem-sit__codigo">cadastro #' + esc(c.wrId) + '</span>' +
      (extra ? '<span class="mem-sit__prazo">' + esc(extra) + '</span>' : '') +
      '</div>';
  }

  function desenharSituacao(form, gr, cadastro) {
    var caixa = caixaSituacao(form);
    if (!caixa || !gr) return;
    caixa.innerHTML =
      '<p class="mem-sit__titulo">O que já se sabe deste CPF</p>' +
      (gr.comIntegracao || []).map(linhaGr).join('') +
      (gr.semIntegracao && gr.semIntegracao.length
        ? '<p class="mem-sit__sem">' + esc(gr.semIntegracao.join(', ')) +
          ': sem integração — não dá para consultar por aqui.</p>'
        : '') +
      linhaDatapar(cadastro);
  }

  function limparSituacao(form) {
    var c = campo(form, CAMPOS.condutorNome);
    var caixa = c && c.querySelector('.mem-sit');
    if (caixa) caixa.remove();
  }

  /** Desenha com o que já veio do histórico e completa com o Datapar depois. */
  async function mostrarSituacao(form, cpf, r) {
    if (!r || !r.ok || !r.gr) { limparSituacao(form); return; }
    desenharSituacao(form, r.gr, null);
    var c = await pedir('cadastro', { cpf: cpf });
    // Se a chamada falhou, `pedir` devolve null: trata como "não achou", que é
    // o que a tela pode afirmar sem mentir.
    desenharSituacao(form, r.gr, c || { achado: false });
  }

  /* =======================================================================
     Frescor: de quando são os dados
     ===================================================================== */
  async function mostrarFrescor(form) {
    try {
      var r = await fetch('/api/memoria/fontes');
      if (!r.ok) return;
      var j = await r.json();
      if (!j || !j.ok) return;
      var partes = [];
      if (j.fontes.motorista.fonte === 'espelho' && j.fontes.motorista.vistoEm) {
        partes.push('motoristas de ' + dataBr(j.fontes.motorista.vistoEm));
      }
      if (j.fontes.veiculo.fonte === 'espelho' && j.fontes.veiculo.vistoEm) {
        partes.push('veículos de ' + dataBr(j.fontes.veiculo.vistoEm));
      }
      if (!partes.length) return;

      var aviso = document.createElement('p');
      aviso.className = 'mem-frescor';
      aviso.textContent = 'Sugestões do Datapar: ' + partes.join(' · ');
      form.insertBefore(aviso, form.firstChild);
    } catch (e) {
      /* sem frescor na tela; o formulário não depende disto */
    }
  }

  /* ===================================================================== */

  function ligar(form) {
    if (!form) return;
    ligarSugestao(form);
    ligarPlaca(form, CAMPOS.placaCavalo, 'cavalo');
    ligarPlaca(form, CAMPOS.placaCarreta, 'carreta');

    var elCpf = entrada(form, CAMPOS.condutorCpf);
    if (elCpf) {
      elCpf.addEventListener('change', function () {
        var d = digitos(elCpf.value);
        if (d.length === 11) {
          avisarDuplicidade(form, CAMPOS.condutorCpf, { cpf: d },
            { campo: 'renovacao_cpf', valor: formatarCpf(d) });
        } else {
          // CPF incompleto ou apagado: o quadro some. Deixar na tela o que
          // foi apurado para OUTRO CPF é pior do que não mostrar nada.
          limparSituacao(form);
        }
      });
    }

    mostrarFrescor(form);
    aproveitarRenovacaoPedida();
  }

  /** O que o envio manda junto. Nenhum valor de campo: só a marca de como
      cada um foi obtido. */
  function proveniencia() {
    var saida = {};
    for (var k in marcas) if (marcas[k]) saida[k] = marcas[k];
    return Object.keys(saida).length ? saida : null;
  }

  /** Há aviso de duplicidade esperando confirmação? O formulário pergunta
      antes de enviar. */
  function duplicidadePendente(form) {
    var caixas = form.querySelectorAll('.mem-dup');
    for (var i = 0; i < caixas.length; i++) {
      var chk = caixas[i].querySelector('[data-mem-confirma]');
      if (chk && !chk.checked) return true;
    }
    return false;
  }

  /** As decisões que o envio manda junto, para virarem anotação no histórico.
      Nenhum dado pessoal: só o que foi decidido e por quê. */
  function decisoesDoEnvio() {
    var saida = {};
    if (decisoes.duplicidade) saida.duplicidade = decisoes.duplicidade;
    if (decisoes.renovacao) saida.renovacao = decisoes.renovacao;
    return Object.keys(saida).length ? saida : null;
  }

  function limpar(form) {
    marcas = { condutor: null, proprietario: null, cavalo: null, carreta: null };
    decisoes = { duplicidade: null, renovacao: null };
    if (!form) return;
    Array.prototype.forEach.call(form.querySelectorAll('.mem-tarja, .mem-dup, .mem-frescor, .mem-renov, .mem-sit'), function (e) {
      e.remove();
    });
  }

  window.MemoriaCadastro = {
    ligar: ligar,
    proveniencia: proveniencia,
    decisoes: decisoesDoEnvio,
    duplicidadePendente: duplicidadePendente,
    limpar: limpar,
    CAMPOS: CAMPOS,
  };
})();
