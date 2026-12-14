/* ============================================================================
   Guia de estilo vivo: cada peça do sistema de design, em cada estado.

   É a página que você usa para discordar de uma decisão sem precisar abrir a
   tela inteira. Também é o contrato da implementação: toda tela nova usa estas
   classes, e nada aqui depende de biblioteca ou de CDN.

   E a página "Antes e depois", que reproduz a tela de hoje com dado fictício,
   ao lado da proposta, para a comparação ser olho no olho.
   ========================================================================== */

(function () {
  const C = window.CVG;
  const P = window.PECAS;
  const R = window.REGRAS;
  const D = window.DADOS;
  const { $, $$, esc, emTexto } = C;

  const bloco = (titulo, n, txt, html) => `<section class="cartao guia__b">
    <div class="cartao__cab"><h3>${esc(titulo)} ${n ? C.etq(n) : ''}</h3></div>
    ${txt ? `<p class="guia__txt">${txt}</p>` : ''}
    <div class="guia__demo">${html}</div></section>`;

  function guia(el) {
    const amostra = D.SOLICITACOES.slice(0, 40);
    const { conta, detalhe, total } = R.agruparSituacoes(amostra, D.FAIXAS);

    el.innerHTML = `
      <section class="pcab"><div class="pcab__linha"><div class="pcab__tit">
        <h2>Guia de estilo vivo</h2>
        <p class="mudo">Toda tela nova ou alterada usa estas peças. Cor só com função, e nunca sozinha.</p>
      </div></div></section>

      ${bloco('Cor com função', '2.1',
        'Sete papéis, e só sete. A mesma situação tem a mesma cor em toda parte — barra, chip, ponto e borda. Nenhuma cor decorativa.',
        `<div class="guia__cores">${[
          ['espera', 'Espera', 'ninguém agiu ainda'],
          ['espera2', 'Espera (RDO)', 'pesquisa interna pendente'],
          ['andamento', 'Andamento', 'alguém está conduzindo'],
          ['externo', 'Externo', 'a espera é de fora'],
          ['aprovado', 'Aprovado', 'pode seguir'],
          ['meio-termo', 'Meio-termo', 'aprovado em parte'],
          ['reprovado', 'Reprovado', 'não segue'],
        ].map(([t, r, q]) => `<div class="guia__cor"><i class="bs__cor bs__cor--${t}"></i>
          <b>${esc(r)}</b><small>${esc(q)}</small></div>`).join('')}</div>`)}

      ${bloco('Tipografia', '2.2',
        'Base de 14px, crescendo até 16px em telas muito largas. <b>Nada abaixo de 12px</b> — hoje há texto de 10,5px em produção. Número sempre tabular, para as colunas alinharem.',
        `<div class="guia__tipo">
          <p style="font-size:1.45rem;font-weight:700;letter-spacing:-.02em">Título de página · 1,45rem/700</p>
          <p style="font-size:1.08rem;font-weight:700">Título de cartão · 1,08rem/700</p>
          <p>Texto corrente · 1rem/400. A linha fica abaixo de 80 caracteres, que é onde o olho ainda acha o começo da seguinte sem esforço.</p>
          <p class="mudo" style="font-size:.88rem">Apoio e legenda · 0,88rem — o menor tamanho do sistema.</p>
          <p class="num" style="font-size:1.85rem;font-weight:700">1.248 · 1.111 · 0.000 <span style="font-size:.9rem;font-weight:400" class="mudo">tabular-nums: os dígitos têm a mesma largura</span></p>
        </div>`)}

      ${bloco('Chips de situação', '2.3',
        'As nove situações de <code>src/fluxo.js</code>. Cada uma com rótulo escrito: a cor nunca é o único sinal.',
        `<div class="chips">${Object.keys(D.SITUACOES).map((k) => C.chipSituacao({ situacao: k })).join('')}</div>
         <div class="chips" style="margin-top:10px">${C.chipsCliente(D.CLIENTES)}
          ${C.chip('ok', 'Ativo', 'check')}${C.chip('warn', 'Vence em 5 dias', 'schedule')}
          ${C.chip('err', 'Bloqueado', 'block')}${C.chip('neu', 'Sem dado')}${C.chip('contorno', 'Renovação')}</div>`)}

      ${bloco('Botões e campos', '2.4', 'Altura de 38px (44px no toque). Foco sempre visível.',
        `<div class="guia__linha"><button class="btn btn--pri">${ic('send')}Ação principal</button>
          <button class="btn">Secundária</button><button class="btn btn--ok">${ic('check')}Aprovar</button>
          <button class="btn btn--err">${ic('close')}Reprovar</button>
          <button class="btn btn--fantasma">Fantasma</button>
          <button class="btn btn--icone">${ic('more_vert')}</button>
          <button class="btn" disabled>Desativada</button></div>
         <div class="guia__linha" style="margin-top:12px">
          <label class="campo"><span>Campo normal</span><input value="Texto"></label>
          <label class="campo campo--erro"><span>Campo com erro</span><input value="ABC12">
            <small class="campo__erro">${ic('error')}Placa no padrão ABC1D23. Confira as letras e os números.</small></label>
          <label class="campo"><span>Seleção</span><select><option>Escolha…</option></select></label>
         </div>
         <div class="guia__linha" style="margin-top:12px">
          <div class="seg"><button aria-pressed="true">${ic('groups')}Todas</button><button aria-pressed="false">${ic('person')}Minhas</button></div>
          <button class="chipf" aria-pressed="true">Filtro ligado${ic('close')}</button>
          <button class="chipf" aria-pressed="false">Filtro desligado</button>
         </div>`)}

      ${bloco('KPI com variação e minigráfico', '2.5',
        'Um número herói por bloco. A cor do número só muda quando ele <b>pede ação</b>. A variação compara com o período anterior do mesmo tamanho; o (i) diz de onde vem o número.',
        `<div class="grade-kpis grade-kpis--4">
          ${P.kpi({ rotulo: 'Normal', valor: 128, variacao: 12, subirEhBom: true, apoio: 'antes: 114', serie: [4, 6, 3, 9, 7, 11, 8, 12], info: 'Exemplo: toda definição mora aqui.' })}
          ${P.kpi({ rotulo: 'Pede atenção', valor: 7, tom: 'warn', subirEhBom: false, variacao: 40, apoio: 'mais antiga há 2 d' })}
          ${P.kpi({ rotulo: 'Erro', valor: 3, tom: 'err', subirEhBom: false, variacao: 200, apoio: 'fora da previsão' })}
          ${P.kpi({ rotulo: 'Sem dado', valor: null, apoio: 'nenhuma fechou no período' })}
        </div>`)}

      ${bloco('Barra segmentada de situações', '2.6',
        'Um elemento proporcional no lugar de oito cartões iguais. Clicar filtra; Shift ou Ctrl soma. A legenda embaixo é a alternativa em texto.',
        P.barraSituacoes(D.FAIXAS, conta, detalhe, total, ['em_analise']))}

      ${bloco('Barra de tempo com meta', '2.7',
        'A marca mostra a meta (a previsão interna do fluxo). Passou, a barra muda de cor <b>e</b> o rótulo diz "acima da meta" — cor sozinha não informa.',
        `<div class="bm-lista">
          ${P.barraMeta({ rotulo: 'Dentro da meta', valor: 22, meta: 30, p90: 48 })}
          ${P.barraMeta({ rotulo: 'Acima da meta', valor: 95, meta: 30, p90: 180 })}
          ${P.barraMeta({ rotulo: 'Sem dado', valor: null })}
        </div>`)}

      ${bloco('Barras empilhadas e lista de barras', '2.8',
        'Distribuição e ranking. A lista de barras recebe os mesmos sete papéis de cor.',
        `${P.empilhada([{ rotulo: 'até 1 h', n: 18, tom: 'aprovado' }, { rotulo: '1 a 4 h', n: 24, tom: 'andamento' },
          { rotulo: '4 a 24 h', n: 9, tom: 'espera' }, { rotulo: 'mais de 24 h', n: 4, tom: 'reprovado' }], 55, 'Exemplo')}
         <div style="margin-top:14px">${P.listaBarras([
          { nome: 'Mercado Livre', html: C.chipCliente('MERCADO LIVRE'), total: 38, segmentos: [{ rotulo: 'ok', n: 26, tom: 'aprovado' }, { rotulo: 'parte', n: 4, tom: 'meio-termo' }, { rotulo: 'rep', n: 5, tom: 'reprovado' }, { rotulo: 'aberto', n: 3, tom: 'andamento' }] },
          { nome: 'Shopee', html: C.chipCliente('SHOPEE'), total: 21, segmentos: [{ rotulo: 'ok', n: 12, tom: 'aprovado' }, { rotulo: 'aberto', n: 9, tom: 'andamento' }] },
          { nome: 'Amazon', html: C.chipCliente('AMAZON'), total: 11, segmentos: [{ rotulo: 'ok', n: 8, tom: 'aprovado' }, { rotulo: 'rep', n: 3, tom: 'reprovado' }] },
        ])}</div>`)}

      ${bloco('Semáforo de pré-análise', '2.9',
        'Três sinais, sempre na mesma ordem e sempre com rótulo. Forma + cor + texto.',
        `<div class="sema sema--grande">
          <div class="sema__s sema__s--ok">${ic('check')}<span>Blacklist<small>Fora da lista</small></span></div>
          <div class="sema__s sema__s--warn">${ic('warning')}<span>Documentos<small>2 faltando</small></span></div>
          <div class="sema__s sema__s--err">${ic('schedule')}<span>Prazo<small>passou da previsão</small></span></div>
        </div>`)}

      ${bloco('Avisos', '2.10', 'Quatro tons, sempre com título e com o que fazer.',
        `<div class="alertas">
          <div class="alerta alerta--err">${ic('block')}<span><strong>Proprietário na Blacklist Jomed</strong>
            Bloqueado em 12/09/2026. O cadastro não segue — registre a decisão e avise quem enviou.</span></div>
          <div class="alerta alerta--warn">${ic('warning')}<span><strong>Dois documentos faltando</strong>
            CRLV da carreta e comprovante de endereço. Peça correção antes de acionar as gerenciadoras.</span></div>
          <div class="alerta alerta--info">${ic('info')}<span><strong>Shopee sem cadastro prévio</strong>
            O retorno pode levar até 24 h. Essa espera não entra na previsão interna.</span></div>
          <div class="alerta alerta--ok">${ic('check_circle')}<span><strong>RDO aprovado</strong>
            A decisão por cliente está liberada.</span></div>
        </div>`)}

      ${bloco('Estados: carregando, vazio, filtro e erro', '2.11',
        'Hoje "carregando" e "vazio" usam o <b>mesmo</b> bloco, e o erro de rede não oferece saída. Aqui são quatro, e três têm ação.',
        `<div class="g2">
          <div>${C.esqueleto(4)}<p class="mudo" style="text-align:center;font-size:.85rem">Carregando — esqueleto, nunca "0"</p></div>
          <div>${C.estado('vazio', 'Nenhuma solicitação enviada', 'Quando você enviar uma, ela aparece aqui.',
            '<a class="btn btn--pri" href="#/formulario">Enviar a primeira</a>')}</div>
          <div>${C.estado('filtro', 'Nenhuma com estes filtros', 'O período tem solicitações, mas nenhuma passa pelos filtros.',
            '<button class="btn btn--pri">Limpar filtros</button>')}</div>
          <div>${C.estado('erro', 'Não deu para carregar', 'A resposta do servidor falhou. Nada foi perdido: tente de novo.',
            '<button class="btn btn--pri">Tentar de novo</button>')}</div>
        </div>`)}

      ${bloco('Gaveta, janela e aviso curto', '2.12', 'Sombra só no que flutua: cartão não tem sombra.',
        `<div class="guia__linha">
          <button class="btn" id="g-gaveta">${ic('filter_list')}Abrir gaveta de filtros</button>
          <button class="btn" id="g-modal">${ic('open_in_new')}Abrir janela</button>
          <button class="btn" id="g-toast">${ic('notifications')}Mostrar aviso curto</button>
        </div>`)}

      ${bloco('Tabela', '2.13',
        'Cabeçalho fixo ao rolar, ordenação, duas densidades e, no celular, cada linha vira um cartão de duas linhas.',
        `<div class="grade-caixa" style="max-height:260px"><table class="grade"><thead><tr>
          <th aria-sort="descending"><button>Enviado${ic('arrow_down', 'ord')}</button></th>
          <th><button>Motorista${ic('swap_vert', 'ord')}</button></th><th><span>Clientes</span></th>
          <th class="dir"><button>Tempo${ic('swap_vert', 'ord')}</button></th><th><span>Situação</span></th></tr></thead>
          <tbody>${D.SOLICITACOES.slice(0, 6).map((s) => `<tr><td class="nw">${C.fmtData(s.criadoEm, true)}</td>
            <td class="c-nome"><span class="principal-txt">${esc(s.condutor)}</span><span class="sub">CPF ${esc(s.cpf)}</span></td>
            <td><span class="chips">${C.chipsCliente(s.clientes)}</span></td>
            <td class="dir nw num">${emTexto(C.finalizada(s) ? R.temposPorEtapa(s).total : C.abertaHa(s))}</td>
            <td class="nw">${C.chipSituacao(s)}</td></tr>`).join('')}</tbody></table></div>`)}

      ${bloco('Acessibilidade e movimento', '2.14', '',
        `<ul class="lista-chk">
          <li>${ic('check')}Contraste AA em todo texto e em todo chip — os tons de chip são escurecidos de propósito.</li>
          <li>${ic('check')}Foco visível em tudo que recebe teclado (experimente dar Tab nesta página).</li>
          <li>${ic('check')}Todo gráfico tem alternativa em texto: a barra de situações tem <code>aria-label</code> com as contagens, e a legenda repete o número.</li>
          <li>${ic('check')}Movimento só onde responde a uma ação. <code>prefers-reduced-motion</code> desliga o esqueleto e as transições.</li>
          <li>${ic('check')}Alvo de toque de 44px no celular.</li>
        </ul>`)}`;

    $('#g-gaveta', el).addEventListener('click', () => C.gaveta({
      titulo: 'Filtros', sub: 'Principais primeiro; vazio significa "todos".',
      corpo: `<div class="secao-f"><h3>Principais</h3>
        <label class="campo"><span>Motorista</span><input placeholder="Nome"></label>
        <label class="campo"><span>Placa</span><input placeholder="ABC1D23"></label></div>`,
      pe: `<button class="btn" data-fechar>Limpar</button><button class="btn btn--pri" data-fechar>Aplicar</button>`,
    }));
    $('#g-modal', el).addEventListener('click', () => C.modal({
      titulo: 'Exemplo de janela', sub: 'Esc fecha e o foco volta para o botão.',
      corpo: '<p>Fica presa ao teclado enquanto aberta: Tab não escapa para trás dela.</p>',
      pe: '<button class="btn btn--pri" data-fechar>Fechar</button>',
    }));
    $('#g-toast', el).addEventListener('click', () => C.toast('Rascunho guardado', 'save'));
  }

  /* ======================= ANTES E DEPOIS ================================= */
  function antes(el) {
    const amostra = D.SOLICITACOES.slice(0, 14);
    const conta = (sit) => D.SOLICITACOES.filter((s) => s.situacao === sit).length;
    const CARDS = [
      ['Solicitações', D.SOLICITACOES.length], ['Aprovadas', conta('aprovado')],
      ['Reprovadas', conta('reprovado') + conta('reprovado_rdo')], ['Em análise', conta('em_analise')],
      ['Aguardando RDO', conta('aguardando_rdo')], ['Em andamento', conta('em_andamento')],
      ['Pendente Shopee', conta('pendente_shopee')], ['Pendente Amazon', conta('pendente_amazon')],
      ['Aprovado em parte', conta('aprovado_em_parte')], ['Tempo médio', '1 h 4 min'], ['Média p/ assumir', '—'],
    ];

    el.innerHTML = `
      <section class="pcab"><div class="pcab__linha"><div class="pcab__tit">
        <h2>Antes e depois</h2>
        <p class="mudo">À esquerda, a tela de hoje reproduzida com os mesmos dados fictícios. À direita, a proposta.</p>
      </div></div></section>

      <div class="antes-depois">
        <section class="cartao ad__col">
          <div class="cartao__cab"><h3>Hoje — Relatórios</h3><span class="chip chip--neu">as classes e a estrutura de views/relatorios.html</span></div>
          <div class="ad__antes">
            <div class="velho-hero"><h2>Relatórios</h2>
              <p>Indicadores, tempos e exportação. Os números respeitam os filtros abaixo — mudou o filtro, mudaram os cards.</p></div>
            <div class="velho-cards">${CARDS.map(([r, v]) => `<div class="velho-card">
              <div class="velho-card__rot">${esc(r)}</div><div class="velho-card__val">${esc(String(v))}</div></div>`).join('')}</div>
            <div class="velho-tab"><table><thead><tr><th>Enviado</th><th>Formulário</th><th>Motorista</th><th>Clientes</th><th>Status</th></tr></thead>
              <tbody>${amostra.slice(0, 6).map((s) => `<tr><td>${C.fmtData(s.criadoEm, true)}</td><td>${esc(s.moduloRotulo)}</td>
                <td>${esc(s.condutor)}</td><td>${esc(s.clientes.join(' | '))}</td><td>${esc(D.SITUACOES[s.situacao].rotulo)}</td></tr>`).join('')}</tbody></table></div>
          </div>
          <ul class="ad__notas">
            <li>${ic('close')}11 cartões iguais, sem hierarquia — e dois deles são tempos, não contagens.</li>
            <li>${ic('close')}Banner de ~120px antes de qualquer informação.</li>
            <li>${ic('close')}"Média p/ assumir" em "—" porque o dado só existe para quem está com o cadastro agora.</li>
            <li>${ic('close')}Nenhuma noção de prazo, de meta ou do que está parado.</li>
            <li>${ic('close')}10 campos de filtro sempre abertos, e nenhum chip dizendo o que está ligado.</li>
            <li>${ic('close')}Uma segunda tela (Minhas solicitações) com outra tabela para os mesmos dados.</li>
          </ul>
        </section>

        <section class="cartao ad__col">
          <div class="cartao__cab"><h3>Proposta — Acompanhamento</h3><span class="chip chip--info">uma tela só</span></div>
          <ul class="ad__notas ad__notas--ok">
            <li>${ic('check')}Quatro indicadores-chave, com variação e minigráfico. ${C.etq('4.2')}</li>
            <li>${ic('check')}Uma barra de situações no lugar de oito cartões — e ela filtra. ${C.etq('4.3')}</li>
            <li>${ic('check')}Tempo por etapa, com a meta da previsão interna marcada. ${C.etq('4.4')}</li>
            <li>${ic('check')}"Mais antigas paradas" antes das médias: ação na frente de estatística. ${C.etq('4.5')}</li>
            <li>${ic('check')}Filtros numa gaveta, com chips do que está ligado. ${C.etq('4.1')}</li>
            <li>${ic('check')}Minhas e Todas na mesma tela, no escopo que o servidor já dá hoje.</li>
          </ul>
          <a class="btn btn--pri" href="#/acompanhamento">${ic('open_in_new')}Abrir a proposta</a>
          <p class="nota">Os dois lados usam a <b>mesma lista fictícia</b>: os números batem entre eles.</p>
        </section>
      </div>`;
  }

  window.PAGINAS.guia = guia;
  window.PAGINAS.antes = antes;
})();
