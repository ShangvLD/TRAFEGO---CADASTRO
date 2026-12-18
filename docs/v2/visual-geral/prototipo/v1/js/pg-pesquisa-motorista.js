/* ============================================================================
   Pesquisa motorista [9.x] — acompanhamento da validade da pesquisa de cada
   motorista nas GERENCIADORAS DE RISCO.

   Protótipo ESTÁTICO: os motoristas são fictícios, o CPF aparece só mascarado
   e o botão "Atualizar" SIMULA a resposta — nenhuma gerenciadora é consultada.

   Seletor de gerenciadora: Todas, Opentech, BrasilRisk, Apisul, Otnet e
   Opentech Azul. Só a BrasilRisk tem integração construída (src/pesquisa-brk.js).
   Nas outras não há dado: a tela diz "sem integração" e mostra "—". O cenário
   "Todas integradas (exemplo)" do Simular preenche as outras com dado
   fictício, só para ver como a tela fica cheia.

   Em "Todas", cada gerenciadora ganha duas colunas: Situação e Validade.
   A "situação geral" do motorista (usada nos cards e no filtro) é a MAIS GRAVE
   entre as gerenciadoras com integração; "Sem consulta" só quando nenhuma delas
   tem resposta. Assim cada motorista cai em uma situação e a soma fecha.

   Regras que a tela reproduz (as mesmas de src/pesquisa-brk.js):
     - cada motorista cai em UMA das 7 situações, então a soma fecha no total;
     - "Sem consulta" é sem dado: aparece como "—", nunca como zero ou válido;
     - a lista lê o que já foi consultado (cache); só "Atualizar" consulta;
     - teto de 5 atualizações por minuto por pessoa (decisão de 18/12/2026);
     - quem vê: Administrador e Responsável.
   ========================================================================== */

(function () {
  const C = window.CVG;
  const D = window.DADOS;
  const { $, $$, esc } = C;

  const DIA = 86400000;
  const HOJE = D.HOJE;
  const AVISO_DIAS = 30;     // "vence em breve": faltam 30 dias ou menos
  const TETO_POR_MIN = 5;    // por pessoa

  /* ---- Gerenciadoras de risco ----------------------------------------------
     integracao: 'pronta' | 'teste' | 'nao'. Só 'pronta' tem dado de verdade.
     cor: só IDENTIFICA a gerenciadora (cabeçalho e filete). Não é cor de status:
     a situação continua nos chips verde/âmbar/vermelho/azul, com rótulo.      */
  const GERENCIADORAS = D.GERENCIADORAS; // lista única, em dados.js
  const G_POR_ID = Object.fromEntries(GERENCIADORAS.map((g) => [g.id, g]));
  let gerId = C.PREF.ler('pesq-gerenciadora', 'todas');
  if (gerId !== 'todas' && !G_POR_ID[gerId]) gerId = 'todas';

  /* ---- As 7 situações, na ordem de gravidade ------------------------------ */
  const SIT = [
    { id: 'pendencia', rotulo: 'Pendência na gerenciadora', curto: 'Pendência', chip: 'err', ic: 'block',
      ajuda: 'A gerenciadora apontou problema no cadastro do motorista. Precisa de ação antes de viajar.' },
    { id: 'vencida', rotulo: 'Vencida', curto: 'Vencida', chip: 'err', ic: 'error',
      ajuda: 'A pesquisa foi aprovada, mas a data de validade já passou.' },
    { id: 'sem_pesquisa', rotulo: 'Sem pesquisa válida', curto: 'Sem pesquisa', chip: 'err', ic: 'cancel',
      ajuda: 'A gerenciadora respondeu que não existe pesquisa para este motorista, ou que ela está vencida.' },
    { id: 'vence_em_breve', rotulo: 'Vence em breve', curto: 'Vence em breve', chip: 'warn', ic: 'schedule',
      ajuda: 'Aprovada, mas faltam ' + AVISO_DIAS + ' dias ou menos para vencer.' },
    { id: 'em_andamento', rotulo: 'Em andamento', curto: 'Em andamento', chip: 'info', ic: 'hourglass',
      ajuda: 'A gerenciadora ainda está pesquisando.' },
    { id: 'valida', rotulo: 'Válida', curto: 'Válida', chip: 'ok', ic: 'check_circle',
      ajuda: 'Aprovada e faltam mais de ' + AVISO_DIAS + ' dias para vencer.' },
    { id: 'sem_dado', rotulo: 'Sem consulta', curto: 'Sem consulta', chip: 'neu', ic: 'help',
      ajuda: 'Ninguém consultou este motorista na gerenciadora ainda. Não é aprovado nem reprovado: é sem dado.' },
  ];
  const SIT_POR_ID = Object.fromEntries(SIT.map((s) => [s.id, s]));

  /* ---- Vínculo do motorista ------------------------------------------------
     Recorte da tela (como a gerenciadora): muda os cards E a lista.
     No sistema real o vínculo ainda não existe: vai ser preenchido por um
     robô. Enquanto ele não classificar todo mundo, quem está sem vínculo cai
     em "Sem vínculo" — assim ninguém some da tela e a soma fecha.            */
  const VINCULOS = [
    { id: 'agregado', rotulo: 'Agregado' },
    { id: 'terceiro', rotulo: 'Terceiro' },
    { id: 'frota', rotulo: 'Frota' },
    { id: 'sem', rotulo: 'Sem vínculo' },
  ];
  const vinculoDe = (m) => m.vinculo || 'sem';
  const V_POR_ID = Object.fromEntries(VINCULOS.map((v) => [v.id, v]));
  let vinculo = C.PREF.ler('pesq-vinculo', 'todos');
  if (vinculo !== 'todos' && !V_POR_ID[vinculo]) vinculo = 'todos';
  const gravidade = (id) => SIT.findIndex((s) => s.id === id);

  /* ---- Motoristas fictícios ------------------------------------------------
     brk: a resposta guardada da BrasilRisk.
       consultado: horas atrás da última consulta (null = nunca consultado)
       validade:   dias a partir de hoje (negativo = já venceu)
       simula:     o que o "Atualizar" devolve neste protótipo                 */
  const MOTORISTAS = [
    { id: 101, vinculo: 'agregado', nome: 'Carlos Eduardo Lima (exemplo)', cpf: '***.482.317-**', brk: { codigo: 5, validade: 182, consultado: 30, pesquisa: 'BRK-55102', por: 'ana.moreira@exemplo' } },
    { id: 102, vinculo: 'terceiro', nome: 'Marcos Vinícius Rocha (exemplo)', cpf: '***.915.204-**', brk: { codigo: 5, validade: 12, consultado: 26, pesquisa: 'BRK-54877', por: 'ana.moreira@exemplo', simula: 'renova' } },
    { id: 103, vinculo: 'frota', nome: 'José Ricardo Alves (exemplo)', cpf: '***.330.871-**', brk: { codigo: 5, validade: -9, consultado: 50, pesquisa: 'BRK-51230', por: 'victor@exemplo' } },
    { id: 104, vinculo: 'terceiro', nome: 'Paulo Henrique Souza (exemplo)', cpf: '***.207.664-**', brk: { codigo: 3, validade: null, consultado: 4, pesquisa: 'BRK-55311', por: 'ana.moreira@exemplo',
      mensagem: 'Divergência no número da CNH informado.' } },
    { id: 105, vinculo: 'agregado', nome: 'Antônio Carlos Dias (exemplo)', cpf: '***.774.019-**', brk: { codigo: 2, validade: null, consultado: 3, pesquisa: 'BRK-55420', por: 'victor@exemplo', simula: 'conclui' } },
    { id: 106, vinculo: 'frota', nome: 'Rafael Gomes Pereira (exemplo)', cpf: '***.661.548-**', brk: { codigo: 5, validade: 240, consultado: 70, pesquisa: 'BRK-53998', por: 'ana.moreira@exemplo' } },
    { id: 107, vinculo: 'terceiro', nome: 'Fernando Augusto Melo (exemplo)', cpf: '***.128.903-**', brk: { codigo: 1, validade: null, consultado: 28, pesquisa: null, por: 'victor@exemplo' } },
    { id: 108, vinculo: 'agregado', nome: 'Lucas Martins Ferreira (exemplo)', cpf: '***.509.276-**', brk: { codigo: null, validade: null, consultado: null, simula: 'ok_nova' } },
    { id: 109, vinculo: 'terceiro', nome: 'Rodrigo Teixeira Cruz (exemplo)', cpf: '***.843.115-**', brk: { codigo: 5, validade: 27, consultado: 20, pesquisa: 'BRK-54012', por: 'ana.moreira@exemplo', simula: 'rede' } },
    { id: 110, vinculo: null, nome: 'Diego Almeida Santos (exemplo)', cpf: '***.392.640-**', brk: { codigo: 5, validade: 96, consultado: 120, pesquisa: 'BRK-52240', por: 'victor@exemplo' } },
    { id: 111, vinculo: 'terceiro', nome: 'Bruno César Ribeiro (exemplo)', cpf: '***.000.000-**', brk: { codigo: null, validade: null, consultado: null, simula: 'cpf_invalido' } },
    { id: 112, vinculo: 'frota', nome: 'Thiago Moura Barbosa (exemplo)', cpf: '***.617.382-**', brk: { codigo: 4, validade: null, consultado: 10, pesquisa: 'BRK-55290', por: 'victor@exemplo',
      mensagem: 'Problema no SIPA: aguardando regularização do motorista.' } },
    { id: 113, vinculo: 'agregado', nome: 'Eduardo Nunes Castro (exemplo)', cpf: '***.258.794-**', brk: { codigo: 5, validade: 4, consultado: 6, pesquisa: 'BRK-54501', por: 'ana.moreira@exemplo' } },
    { id: 114, vinculo: null, nome: 'Gustavo Pires Cardoso (exemplo)', cpf: '***.476.531-**', brk: { codigo: null, validade: null, consultado: null } },
  ];

  /* ---- Dado fictício das outras gerenciadoras (só no cenário de exemplo) ---
     Sorteio fixo pelo índice: a mesma tela em todo carregamento.             */
  const MODELOS = [
    { codigo: 5, validade: 210 }, { codigo: 5, validade: 19 }, { codigo: 5, validade: -4 },
    { codigo: 2 }, { codigo: 3, mensagem: 'Documento do veículo divergente.' }, { codigo: 1 },
    { codigo: null }, { codigo: 5, validade: 88 }, { codigo: 5, validade: 140 },
  ];
  const ficticio = {};
  function registroFicticio(m, g) {
    const k = m.id + ':' + g.id;
    if (!ficticio[k]) {
      const i = MOTORISTAS.indexOf(m), j = GERENCIADORAS.indexOf(g);
      const t = MODELOS[(i * 4 + j * 7) % MODELOS.length];
      ficticio[k] = {
        codigo: t.codigo, mensagem: t.mensagem || null,
        validade: t.validade == null ? null : t.validade + (i % 4) * 3,
        consultado: t.codigo == null ? null : 2 + ((i + j) * 11) % 140,
        pesquisa: t.codigo == null ? null : g.curto + '-' + (40000 + i * 37 + j * 101),
        por: t.codigo == null ? null : 'ana.moreira@exemplo',
      };
    }
    return ficticio[k];
  }

  /* ---- Quem tem dado -------------------------------------------------------- */
  let cenario = 'normal';     // normal | todas_integradas | desligada | vazia | erro
  const temDado = (g) => g.integracao === 'pronta' || cenario === 'todas_integradas';
  /** A resposta guardada de um motorista numa gerenciadora, ou null se não há integração. */
  function registro(m, g) {
    if (!temDado(g)) return null;
    return g.id === 'brasilrisk' ? m.brk : registroFicticio(m, g);
  }

  /* ---- Classificação: o mesmo critério do serviço ------------------------- */
  function situacaoDe(r) {
    if (!r || r.consultado == null || r.codigo == null) return 'sem_dado';
    if (r.codigo === 3 || r.codigo === 4) return 'pendencia';
    if (r.codigo === 2) return 'em_andamento';
    if (r.codigo === 1) return 'sem_pesquisa';
    if (r.codigo === 5) {
      if (r.validade == null) return 'sem_dado';
      if (r.validade < 0) return 'vencida';
      if (r.validade <= AVISO_DIAS) return 'vence_em_breve';
      return 'valida';
    }
    return 'sem_dado';
  }
  /** Situação do motorista na visão atual: numa gerenciadora, ou a mais grave entre as que têm dado. */
  function situacaoNaVisao(m) {
    if (gerId !== 'todas') return situacaoDe(registro(m, G_POR_ID[gerId]));
    const sits = GERENCIADORAS.filter(temDado).map((g) => situacaoDe(registro(m, g)));
    return sits.reduce((pior, s) => (gravidade(s) < gravidade(pior) ? s : pior), 'sem_dado');
  }
  /** Validade usada para ordenar: a mais próxima de vencer entre as que têm dado. */
  function validadeNaVisao(m) {
    const gs = gerId === 'todas' ? GERENCIADORAS.filter(temDado) : [G_POR_ID[gerId]];
    const vs = gs.map((g) => registro(m, g)).filter((r) => r && r.validade != null).map((r) => r.validade);
    return vs.length ? Math.min(...vs) : 9999;
  }

  const fmtDia = (d) => d.toLocaleDateString('pt-BR');
  function textoValidade(r) {
    if (!r) return { data: '—', apoio: 'sem integração' };
    if (r.validade == null) return { data: '—', apoio: situacaoDe(r) === 'sem_dado' ? 'sem dado' : 'não se aplica' };
    const v = r.validade;
    return {
      data: fmtDia(new Date(HOJE.getTime() + v * DIA)),
      apoio: v < 0 ? 'venceu há ' + (-v) + (v === -1 ? ' dia' : ' dias')
        : v === 0 ? 'vence hoje' : 'faltam ' + v + (v === 1 ? ' dia' : ' dias'),
    };
  }
  function textoConsulta(r) {
    if (!r) return 'sem integração';
    if (r.consultado == null) return 'nunca consultado';
    const h = r.consultado;
    if (h < 1) return 'há instantes';
    if (h < 24) return 'há ' + Math.round(h) + ' h';
    const d = Math.round(h / 24);
    return 'há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  const chipSit = (id, curto) => {
    const s = SIT_POR_ID[id];
    return `<span class="chip chip--${s.chip}" title="${esc(s.ajuda)}">${ic(s.ic)}${esc(curto ? s.curto : s.rotulo)}</span>`;
  };
  const rotuloIntegracao = (g) => (temDado(g) ? '' : g.integracao === 'teste' ? 'em teste' : 'sem integração');

  /* ---- Estado da tela ------------------------------------------------------ */
  let filtro = null;          // id de situação, ou null = todas
  let busca = '';
  let ocupado = null;         // id do motorista que está sendo atualizado
  const minhasAtualizacoes = []; // instantes (ms) das minhas atualizações, para o teto

  function pagina(el) { desenhar(el); }

  function desenhar(el) {
    const todas = gerId === 'todas';
    const g = todas ? null : G_POR_ID[gerId];
    const nomeVisao = todas ? 'nas gerenciadoras' : 'na ' + g.nome;
    const semDadoNaVisao = todas ? !GERENCIADORAS.some(temDado) : !temDado(g);

    const cadastro = cenario === 'vazia' ? [] : MOTORISTAS;
    const base = vinculo === 'todos' ? cadastro : cadastro.filter((m) => vinculoDe(m) === vinculo);
    const nomeVinc = vinculo === 'todos' ? '' : V_POR_ID[vinculo].rotulo.toLowerCase();
    const comVinc = vinculo === 'sem' ? 'sem vínculo' : 'com vínculo ' + nomeVinc;
    const conta = Object.fromEntries(SIT.map((s) => [s.id, 0]));
    base.forEach((m) => { conta[situacaoNaVisao(m)] += 1; });
    const total = base.length;
    const b = busca.trim().toUpperCase();
    const bDig = b.replace(/\D/g, '');
    const lista = base
      .filter((m) => !filtro || situacaoNaVisao(m) === filtro)
      .filter((m) => !b || m.nome.toUpperCase().includes(b) || (bDig && m.cpf.replace(/\D/g, '').includes(bDig)))
      .sort((a, x) => gravidade(situacaoNaVisao(a)) - gravidade(situacaoNaVisao(x))
        || validadeNaVisao(a) - validadeNaVisao(x));
    const precisaAcao = conta.pendencia + conta.vencida + conta.sem_pesquisa;
    const geral = todas ? ' Em "Todas", vale a situação mais grave entre as gerenciadoras com integração.' : '';

    el.innerHTML = `
      <section class="pcab"><div class="pcab__linha">
        <div class="pcab__tit"><h2>Pesquisa motorista ${C.etq('9.1')}</h2>
          <p class="mudo">Validade da pesquisa de cada motorista ${esc(nomeVisao)}</p></div>
        <div class="pcab__acoes">
          <label class="pb-ger"><span>Gerenciadora ${C.etq('9.4')}</span>
            <select id="pb-ger" class="pb-sel">
              <option value="todas" ${todas ? 'selected' : ''}>Todas</option>
              ${GERENCIADORAS.map((x) => `<option value="${x.id}" ${x.id === gerId ? 'selected' : ''}>${esc(x.nome)}${rotuloIntegracao(x) ? ' (' + rotuloIntegracao(x) + ')' : ''}</option>`).join('')}
            </select></label>
          <label class="pb-ger"><span>Vínculo ${C.etq('9.5')}</span>
            <select id="pb-vinc" class="pb-sel">
              <option value="todos" ${vinculo === 'todos' ? 'selected' : ''}>Todos (${cadastro.length})</option>
              ${VINCULOS.map((v) => `<option value="${v.id}" ${vinculo === v.id ? 'selected' : ''}>${esc(v.rotulo)} (${cadastro.filter((m) => vinculoDe(m) === v.id).length})</option>`).join('')}
            </select></label>
          <label class="faixa-prototipo__sel">Simular
            <select id="pb-cenario" aria-label="Simular estado da tela">
              <option value="normal" ${cenario === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="todas_integradas" ${cenario === 'todas_integradas' ? 'selected' : ''}>Todas integradas (exemplo)</option>
              <option value="desligada" ${cenario === 'desligada' ? 'selected' : ''}>Integração desligada</option>
              <option value="vazia" ${cenario === 'vazia' ? 'selected' : ''}>Nenhum motorista</option>
              <option value="erro" ${cenario === 'erro' ? 'selected' : ''}>Erro ao carregar</option>
            </select></label>
          <button class="btn" ${semDadoNaVisao ? 'disabled' : ''}>${ic('download')}Exportar</button>
        </div></div></section>

      ${semDadoNaVisao ? C.estado('vazio',
        g.integracao === 'teste' ? 'Integração com a ' + g.nome + ' em teste' : 'Ainda não há integração com a ' + g.nome,
        (g.txt || 'Por enquanto não dá para consultar a pesquisa dos motoristas nesta gerenciadora.')
          + ' Sem integração não há dado: nenhum número é mostrado.')
      : cenario === 'erro' ? C.estado('erro', 'Não deu para carregar a lista',
        'O servidor não respondeu. Nada foi perdido: tente de novo em alguns segundos.',
        '<button class="btn btn--pri" id="pb-tentar">' + ic('refresh') + 'Tentar de novo</button>') : `

      ${cenario === 'desligada' ? `<div class="alerta alerta--warn">${ic('warning')}<span>
        <strong>A consulta às gerenciadoras está desligada neste ambiente.</strong>
        A lista mostra a última consulta guardada de cada motorista. O botão Atualizar volta quando a integração for ligada.</span></div>` : ''}

      ${todas && cenario !== 'todas_integradas' ? `<div class="alerta alerta--info">${ic('info')}<span>
        Só a <b>BrasilRisk</b> tem integração hoje. As colunas das outras gerenciadoras mostram "—" até a integração existir.</span></div>` : ''}

      ${total ? '' : cadastro.length ? C.estado('filtro', 'Nenhum motorista ' + comVinc,
        'Escolha outro vínculo no topo.') : C.estado('vazio', 'Nenhum motorista no cadastro',
        'Quando houver condutores cadastrados, a situação da pesquisa de cada um aparece aqui.')}

      <div class="grade-kpis grade-kpis--4">
        ${kpi('Motoristas', total, nomeVinc ? comVinc : 'no cadastro', null,
          (nomeVinc ? 'Condutores ' + comVinc + '.' : 'Todos os condutores do cadastro.') + ' É a soma das 7 situações.' + geral)}
        ${kpi('Precisam de ação', total ? precisaAcao : null, 'pendência, vencida ou sem pesquisa', precisaAcao ? 'err' : null,
          'Soma de Pendência na gerenciadora, Vencida e Sem pesquisa válida.' + geral)}
        ${kpi('Vencem em ' + AVISO_DIAS + ' dias', total ? conta.vence_em_breve : null, 'aprovadas, perto de vencer', conta.vence_em_breve ? 'warn' : null,
          'Pesquisa aprovada com validade entre hoje e ' + AVISO_DIAS + ' dias.' + geral)}
        ${kpi('Sem consulta', total ? conta.sem_dado : null, todas ? 'sem resposta em nenhuma gerenciadora' : 'nunca consultados na ' + g.nome, null,
          (todas ? 'Motoristas sem resposta conclusiva em nenhuma gerenciadora com integração.'
            : 'Motoristas sem nenhuma resposta conclusiva da ' + g.nome + '.') + ' Não contam como aprovados nem reprovados.')}
      </div>

      ${total ? `<section class="cartao cartao--tabela">
        <div class="ferramentas" style="padding:12px 14px">
          <div class="busca"><label class="sr" for="pb-busca">Buscar motorista</label>${ic('search')}
            <input id="pb-busca" type="search" placeholder="Nome ou dígitos do CPF" value="${esc(busca)}"></div>
          <label class="sr" for="pb-sit">Situação${todas ? ' (a mais grave entre as gerenciadoras)' : ''}</label>
          <select id="pb-sit" class="pb-sel">
            <option value="">${todas ? 'Todas as situações gerais' : 'Todas as situações'} (${total})</option>
            ${SIT.map((x) => `<option value="${x.id}" ${filtro === x.id ? 'selected' : ''} ${conta[x.id] ? '' : 'disabled'}>${esc(x.rotulo)} (${conta[x.id]})</option>`).join('')}
          </select>
          <span class="direita mudo num" style="font-size:.88rem">${lista.length} de ${total}</span>
        </div>
        ${lista.length ? (todas ? tabelaTodas(lista) : tabelaUma(lista, g))
          : C.estado('filtro', 'Nenhum motorista com esse filtro', 'Escolha outra situação ou mude a busca.')}
      </section>
      <p class="nota">${ic('info')} A lista mostra a última resposta guardada de cada motorista e não consulta nenhuma gerenciadora ao abrir.
        ${todas ? 'Para atualizar, escolha a gerenciadora no seletor ou abra o motorista.'
          : 'Só o botão <b>Atualizar</b> consulta a ' + esc(g.nome) + ','} Há um limite de ${TETO_POR_MIN} atualizações por minuto por pessoa.
        O CPF aparece sempre mascarado.</p>` : ''}`}`;

    ligar(el);
  }

  function kpi(rotulo, valor, apoio, tom, info) {
    return window.PECAS.kpi({ rotulo, valor, apoio, tom, info });
  }

  /* ---- Uma gerenciadora: situação, validade, consulta e Atualizar --------- */
  function tabelaUma(lista, g) {
    return `<div class="grade-caixa"><table class="grade pb-grade">
      <thead><tr><th><span>Motorista ${C.etq('9.3')}</span></th><th><span>Situação</span></th>
        <th><span>Validade</span></th><th class="grade-esconde-movel"><span>Última consulta</span></th>
        <th class="dir"><span>Ação</span></th></tr></thead>
      <tbody>${lista.map((m) => linhaUma(m, g)).join('')}</tbody></table></div>`;
  }
  function linhaUma(m, g) {
    const r = registro(m, g);
    const v = textoValidade(r);
    return `<tr tabindex="0" data-abrir="${m.id}">
      <td class="c-nome"><span class="principal-txt">${esc(m.nome)}</span><span class="sub"><span class="num">CPF ${esc(m.cpf)}</span> · ${esc(V_POR_ID[vinculoDe(m)].rotulo)}</span></td>
      <td>${chipSit(situacaoDe(r))}</td>
      <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
      <td class="nw mudo grade-esconde-movel">${esc(textoConsulta(r))}</td>
      <td class="dir nw">${botaoAtualizar(m, g)}</td>
    </tr>`;
  }
  function botaoAtualizar(m, g) {
    const r = registro(m, g);
    const chave = m.id + ':' + g.id;
    const recente = r && r.consultado != null && r.consultado < 5 / 60;
    const desligada = cenario === 'desligada';
    const rot = ocupado === chave ? 'Consultando…' : recente ? 'Atualizado' : 'Atualizar';
    return `<button class="btn btn--pequeno" data-atualizar="${chave}"
      ${desligada || ocupado || recente || !r ? 'disabled' : ''}
      title="${!r ? 'Sem integração com a ' + esc(g.nome) : desligada ? 'Integração desligada neste ambiente'
        : recente ? 'Consultado há menos de 5 minutos' : 'Consultar este motorista na ' + esc(g.nome) + ' agora'}">
      ${ic(ocupado === chave ? 'sync' : 'refresh')}${rot}</button>`;
  }

  /* ---- Todas: duas colunas (Situação, Validade) por gerenciadora ---------- */
  function tabelaTodas(lista) {
    return `<div class="grade-caixa"><table class="grade pb-grade pb-grade--todas">
      <thead>
        <tr><th rowspan="2" class="pb-fixa"><span>Motorista ${C.etq('9.3')}</span></th>
          ${GERENCIADORAS.map((g) => `<th colspan="2" class="pb-ger-th" style="--pg:${g.cor}"><span><i class="pb-pino" aria-hidden="true"></i>${esc(g.nome)}
            ${rotuloIntegracao(g) ? `<small class="pb-semint">${esc(rotuloIntegracao(g))}</small>` : ''}</span></th>`).join('')}</tr>
        <tr>${GERENCIADORAS.map((g) => `<th class="pb-ini pb-sub" style="--pg:${g.cor}"><span>Situação</span></th><th class="pb-sub" style="--pg:${g.cor}"><span>Validade</span></th>`).join('')}</tr>
      </thead>
      <tbody>${lista.map((m) => `<tr tabindex="0" data-abrir="${m.id}">
        <td class="c-nome pb-fixa"><span class="principal-txt">${esc(m.nome)}</span><span class="sub"><span class="num">CPF ${esc(m.cpf)}</span> · ${esc(V_POR_ID[vinculoDe(m)].rotulo)}</span></td>
        ${GERENCIADORAS.map((g) => {
          const r = registro(m, g);
          if (!r) return `<td class="pb-ini mudo" style="--pg:${g.cor}">—</td><td class="mudo">—</td>`;
          const v = textoValidade(r);
          return `<td class="pb-ini nw" style="--pg:${g.cor}">${chipSit(situacaoDe(r), true)}</td>
            <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>`;
        }).join('')}
      </tr>`).join('')}</tbody></table></div>`;
  }

  function ligar(el) {
    const sg = $('#pb-ger', el);
    if (sg) sg.addEventListener('change', () => {
      gerId = sg.value; C.PREF.gravar('pesq-gerenciadora', gerId); filtro = null; busca = ''; desenhar(el);
    });
    const sv = $('#pb-vinc', el);
    if (sv) sv.addEventListener('change', () => {
      vinculo = sv.value; C.PREF.gravar('pesq-vinculo', vinculo); filtro = null; desenhar(el);
    });
    const sel = $('#pb-cenario', el);
    if (sel) sel.addEventListener('change', () => { cenario = sel.value; filtro = null; desenhar(el); });
    const tentar = $('#pb-tentar', el);
    if (tentar) tentar.addEventListener('click', () => { cenario = 'normal'; desenhar(el); });
    const fs = $('#pb-sit', el);
    if (fs) fs.addEventListener('change', () => { filtro = fs.value || null; desenhar(el); });
    const bb = $('#pb-busca', el);
    let t;
    if (bb) bb.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        busca = bb.value; desenhar(el);
        const n = $('#pb-busca', el); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      }, 250);
    });
    $$('[data-atualizar]', el).forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); atualizar(b.dataset.atualizar, el);
    }));
    $$('[data-abrir]', el).forEach((tr) => {
      const ab = () => detalhe(Number(tr.dataset.abrir), el);
      tr.addEventListener('click', ab);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ab(); });
    });
  }

  /* ---- "Atualizar": simulação das respostas que a rota real devolve -------- */
  function atualizar(chave, el) {
    const [idTxt, gid] = chave.split(':');
    const m = MOTORISTAS.find((x) => x.id === Number(idTxt));
    const g = G_POR_ID[gid];
    const r = registro(m, g);
    if (!r) return;
    const agora = Date.now();
    while (minhasAtualizacoes.length && agora - minhasAtualizacoes[0] > 60000) minhasAtualizacoes.shift();
    if (minhasAtualizacoes.length >= TETO_POR_MIN) {
      const espera = Math.ceil((60000 - (agora - minhasAtualizacoes[0])) / 1000);
      C.toast('Você já fez ' + TETO_POR_MIN + ' atualizações neste minuto. Tente de novo em ' + espera + ' s.', 'hourglass');
      return;
    }
    minhasAtualizacoes.push(agora);
    ocupado = chave; redesenhar(el);
    setTimeout(() => {
      ocupado = null;
      const res = r.simula || 'igual';
      if (res === 'rede') {
        C.toast('A ' + g.nome + ' não respondeu. A tela continua com a consulta de ' + textoConsulta(r) + '.', 'warning');
      } else if (res === 'cpf_invalido') {
        C.toast('O CPF deste motorista no cadastro é inválido. Corrija o cadastro para consultar.', 'error');
      } else {
        if (res === 'renova') { r.validade = 365; r.pesquisa = g.curto + '-55601'; }
        if (res === 'conclui') { r.codigo = 5; r.validade = 365; }
        if (res === 'ok_nova') { r.codigo = 5; r.validade = 365; r.pesquisa = g.curto + '-55602'; }
        r.consultado = 0; r.por = 'você';
        r.simula = null;
        C.toast('Consulta feita na ' + g.nome + ': ' + SIT_POR_ID[situacaoDe(r)].rotulo + '.', 'check');
      }
      redesenhar(el);
    }, 1100);
  }
  /** Redesenha a página e, se a janela de detalhe estiver aberta, ela também. */
  function redesenhar(el) {
    desenhar(el);
    const aberta = document.querySelector('[data-pb-detalhe]');
    if (aberta) { C.fecharCamada(); detalhe(Number(aberta.dataset.pbDetalhe), el); }
  }

  /* ---- Detalhe em janela: uma linha por gerenciadora ----------------------- */
  const CODIGOS_BRK = { 1: 'Não existe ou vencida', 2: 'Pesquisa em andamento', 3: 'Problema no cadastro',
    4: 'Problema no SIPA', 5: 'Apto', 7: 'Sem viagens (PGR)' };
  function detalhe(id, el) {
    const m = MOTORISTAS.find((x) => x.id === id);
    const gs = gerId === 'todas' ? GERENCIADORAS : [G_POR_ID[gerId]];
    const mensagens = gs.map((g) => ({ g, r: registro(m, g) })).filter((x) => x.r && x.r.mensagem);
    C.modal({
      titulo: m.nome,
      sub: 'CPF ' + esc(m.cpf) + ' · ' + esc(V_POR_ID[vinculoDe(m)].rotulo),
      larga: gs.length > 1,
      corpo: `<div data-pb-detalhe="${m.id}">
        ${mensagens.map((x) => `<div class="alerta alerta--err" style="margin-bottom:10px">${ic('warning')}<span>
          <strong>O que a ${esc(x.g.nome)} disse</strong>${esc(x.r.mensagem)}</span></div>`).join('')}
        <div class="grade-caixa" style="min-height:0;max-height:none"><table class="grade pb-det">
          <thead><tr><th><span>Gerenciadora</span></th><th><span>Situação</span></th><th><span>Validade</span></th>
            <th><span>Nº da pesquisa</span></th><th><span>Última consulta</span></th><th class="dir"><span>Ação</span></th></tr></thead>
          <tbody>${gs.map((g) => {
            const r = registro(m, g);
            if (!r) {
              return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td colspan="4" class="mudo">${esc(rotuloIntegracao(g) === 'em teste'
                ? 'Integração em teste: ainda sem dado' : 'Sem integração: não há dado')}</td><td class="dir">—</td></tr>`;
            }
            const v = textoValidade(r);
            const cod = g.id === 'brasilrisk' && r.codigo != null ? ' · resposta ' + r.codigo + ' (' + (CODIGOS_BRK[r.codigo] || 'outra') + ')' : '';
            return `<tr><td class="nw" style="--pg:${g.cor}"><i class="pb-pino" aria-hidden="true"></i><b>${esc(g.nome)}</b></td><td>${chipSit(situacaoDe(r))}</td>
              <td class="nw"><span class="num">${esc(v.data)}</span><span class="sub">${esc(v.apoio)}</span></td>
              <td class="nw"><span class="num">${r.pesquisa ? esc(r.pesquisa) : '—'}</span>${cod ? `<span class="sub">${esc(cod.slice(3))}</span>` : ''}</td>
              <td class="nw mudo">${esc(textoConsulta(r))}${r.por ? `<span class="sub">por ${esc(r.por)}</span>` : ''}</td>
              <td class="dir nw">${botaoAtualizar(m, g)}</td></tr>`;
          }).join('')}</tbody></table></div></div>`,
      pe: `<button class="btn" data-fechar>Fechar</button>`,
      aoAbrir: (jan) => {
        $$('[data-atualizar]', jan).forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation(); atualizar(b.dataset.atualizar, el);
        }));
      },
    });
  }

  window.PAGINAS['pesquisa-motorista'] = pagina;
})();
