/* ============================================================================
   TRÁFEGO — Cadastro
   A CAIXA: a lista de solicitações em cartões, com pastas, recortes, busca,
   ordenação por coluna, densidade e buscas salvas.

   POR QUE UM MÓDULO E NÃO CÓDIGO EM CADA TELA: o painel do Terceiro
   (views/responsavel.html) e o painel genérico dos módulos
   (views/modulo-painel.html) já escreviam a MESMA lista em dois arquivos — e
   já tinham divergido em cabeçalho e contadores. Uma lista escrita duas vezes
   vira duas listas diferentes; é só questão de tempo.

   O QUE ESTE MÓDULO NÃO FAZ: não decide, não grava, não chama API, não
   conhece regra de negócio. Ele recebe a lista já pronta do servidor e
   devolve HTML. Quem abre, decide e exclui continua sendo a tela.

   A TABELA foi retirada em 08/12/2026, a pedido: com a caixa mostrando as
   mesmas informações e a grade ocupando a largura inteira, manter dois
   formatos da mesma lista só dobrava o que podia divergir.

   Origem: docs/refino-visual, rodadas V2 e V3.
   ========================================================================== */

window.Caixa = (function () {
    'use strict';

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, (c) =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
        );
    }
    const ic = (n) => `<span class="material-symbols-rounded">${n}</span>`;

    // =====================================================================
    // 1. LINGUAGEM DE ESTADOS
    //
    // Os NOVE estados são os do fluxo real (src/fluxo.js). O rótulo e a ajuda
    // vêm de lá: aqui moram só a cor e o ícone, para a tela não manter uma
    // segunda tabela de nomes envelhecendo sozinha.
    //
    // Regra: cor nunca é o único sinal — todo estado tem ícone e rótulo.
    // =====================================================================
    const ESTADO = {
        em_analise:        { classe: 'livre',     icone: 'inbox' },
        aguardando_rdo:    { classe: 'rdo',       icone: 'travel_explore' },
        reprovado_rdo:     { classe: 'parado',    icone: 'block' },
        em_andamento:      { classe: 'andamento', icone: 'headset_mic' },
        pendente_shopee:   { classe: 'externo',   icone: 'schedule_send' },
        pendente_amazon:   { classe: 'externo',   icone: 'schedule_send' },
        aprovado:          { classe: 'aprovado',  icone: 'check_circle' },
        reprovado:         { classe: 'reprovado', icone: 'cancel' },
        aprovado_em_parte: { classe: 'parcial',   icone: 'rule' },
    };

    // Rede de segurança: estado novo no servidor que esta tela ainda não
    // conhece cai aqui pela COR, em vez de sumir da linha.
    const POR_COR = {
        espera: { classe: 'rdo', icone: 'schedule' },
        andamento: { classe: 'andamento', icone: 'headset_mic' },
        externo: { classe: 'externo', icone: 'schedule_send' },
        aprovado: { classe: 'aprovado', icone: 'check_circle' },
        reprovado: { classe: 'reprovado', icone: 'cancel' },
        'meio-termo': { classe: 'parcial', icone: 'rule' },
    };

    // Telas antigas que só têm status_geral (sem o fluxo do RDO).
    const ESTADO_LEGADO = {
        pendente:  { classe: 'rdo',       icone: 'schedule',     rotulo: 'Pendente' },
        aprovado:  { classe: 'aprovado',  icone: 'check_circle', rotulo: 'Aprovado' },
        reprovado: { classe: 'reprovado', icone: 'cancel',       rotulo: 'Reprovado' },
        parcial:   { classe: 'parcial',   icone: 'rule',         rotulo: 'Aprovado em parte' },
    };

    function estiloDe(s) {
        const sit = s && s.situacao;
        if (sit && sit.situacao && ESTADO[sit.situacao]) return ESTADO[sit.situacao];
        if (sit && POR_COR[sit.cor]) return POR_COR[sit.cor];
        return { classe: 'livre', icone: 'help' };
    }

    /** O selo da situação: cor, ícone e rótulo, nos três tamanhos. */
    function selo(s, tamanho) {
        const sit = s && s.situacao;
        const t = tamanho ? ' est--' + tamanho : '';
        if (!sit) {
            // status_geral é o campo do terceiro; status, o dos módulos.
            const l = ESTADO_LEGADO[s && (s.status_geral || s.status)];
            if (!l) return '';
            return `<span class="est est--${l.classe}${t}">${ic(l.icone)}${esc(l.rotulo)}</span>`;
        }
        const e = estiloDe(s);
        return `<span class="est est--${e.classe}${t}" title="${esc(sit.ajuda || '')}">${ic(e.icone)}${esc(sit.rotulo)}</span>`;
    }

    /** Para a franja vermelha: o cadastro está parado contra. */
    const paradoContra = (s) => !!(s.situacao && ['reprovado_rdo', 'reprovado'].includes(s.situacao.situacao));
    const semDono = (s) => !!(s.situacao && s.situacao.situacao === 'em_analise');
    const finalizado = (s) => !!(s.situacao
        ? s.situacao.finalizado
        : ['aprovado', 'reprovado', 'parcial'].includes(s.status_geral || s.status));
    const atrasado = (s) => !!(s.tempos && s.tempos.atrasado);

    // =====================================================================
    // 2. COLUNAS QUE ORDENAM
    //
    // "ini" é a direção do PRIMEIRO clique: texto começa em A→Z, número e
    // urgência começam pelo mais crítico — que é o que se quer ver primeiro.
    // =====================================================================
    const ORDEM_ESTADO = [
        'reprovado_rdo', 'aguardando_rdo', 'em_analise', 'em_andamento',
        'pendente_shopee', 'pendente_amazon', 'aprovado_em_parte', 'reprovado', 'aprovado',
    ];

    const COLUNAS = [
        { k: 'chegada', rot: 'Chegada', area: null, ini: 'desc',
          val: (s) => String(s.criado_em || '') },
        { k: 'prioridade', rot: 'Prioridade', area: null, ini: 'asc',
          val: (s) => (s.prioridade && typeof s.prioridade.ordem === 'number' ? s.prioridade.ordem : 99) },
        // Nos módulos estes campos vivem em `dados`; daí o segundo caminho.
        { k: 'quem', rot: 'Quem', area: 'quem', ini: 'asc',
          val: (s) => {
              const d = s.dados || {};
              return String(s.condutor || d.condutor_nome || s.proprietario || d.proprietario_nome || s.solicitante_email || '').toLowerCase();
          } },
        { k: 'veiculo', rot: 'Veículo', area: 'veic', ini: 'asc',
          val: (s) => String(s.placa_cavalo || (s.dados || {}).placa_cavalo || (s.placas || [])[0] || 'zzz').toLowerCase() },
        { k: 'clientes', rot: 'Clientes', area: 'cli', ini: 'asc',
          val: (s) => (s.clientes || ((s.dados && s.dados.operacoes) || [])).slice().sort().join(',').toLowerCase() },
        { k: 'espera', rot: 'Espera', area: 'esp', ini: 'desc', dir: true,
          val: (s) => (s.tempos && typeof s.tempos.decorridoMin === 'number' ? s.tempos.decorridoMin : -1) },
        { k: 'situacao', rot: 'Situação', area: 'sit', ini: 'asc',
          val: (s) => {
              const c = s.situacao && s.situacao.situacao;
              const i = ORDEM_ESTADO.indexOf(c);
              return i === -1 ? 99 : i;
          } },
    ];
    const COL = (k) => COLUNAS.find((c) => c.k === k) || COLUNAS[0];

    function ordenar(lista, ord) {
        const c = COL(ord.k);
        const sinal = ord.dir === 'asc' ? 1 : -1;
        return lista.slice().sort((a, b) => {
            const va = c.val(a); const vb = c.val(b);
            if (va < vb) return -1 * sinal;
            if (va > vb) return 1 * sinal;
            // Desempate estável: o mais recente primeiro, sempre.
            return String(b.criado_em || '').localeCompare(String(a.criado_em || ''));
        });
    }

    // =====================================================================
    // 3. PASTAS E RECORTES
    //
    // Pasta é "de quem é" (livre, comigo, concluída). Recorte é "o que pede
    // ação" e vem dos indicadores do topo. Os dois juntos respondem
    // "o que eu pego agora".
    // =====================================================================
    function pastasPadrao(ctx) {
        return [
            { k: 'todas', rot: 'Todas', icone: 'inbox', teste: () => true },
            { k: 'livres', rot: 'Ninguém assumiu', icone: 'person_add', teste: (s) => semDono(s) },
            { k: 'minhas', rot: 'Comigo', icone: 'person', teste: (s) => ctx.souEu(s) },
            { k: 'externo', rot: 'Esperando cliente', icone: 'schedule_send',
              teste: (s) => !!(s.situacao && ['pendente_shopee', 'pendente_amazon'].includes(s.situacao.situacao)) },
            { k: 'concluidas', rot: 'Concluídas', icone: 'check_circle', teste: (s) => finalizado(s) },
        ];
    }

    function kpisPadrao() {
        return [
            { k: 'livres', icone: 'person_add', rot: 'Ninguém assumiu', extra: '',
              apoio: 'esperando alguém pegar', teste: (s) => semDono(s) },
            { k: 'rdo', icone: 'travel_explore', rot: 'Aguardando RDO', extra: 'cx-kpi--acao',
              apoio: 'assumidas, sem a pesquisa interna',
              teste: (s) => !!(s.situacao && s.situacao.situacao === 'aguardando_rdo') },
            { k: 'atrasadas', icone: 'schedule', rot: 'Fora do prazo', extra: 'cx-kpi--acao',
              apoio: 'passou da previsão', teste: (s) => atrasado(s) && !finalizado(s) },
            { k: 'concluidas', icone: 'check_circle', rot: 'Concluídas', extra: '',
              apoio: 'já decididas', teste: (s) => finalizado(s) },
        ];
    }

    // =====================================================================
    // 4. PEDAÇOS DA LINHA
    // =====================================================================
    function esperaHtml(s) {
        const t = s.tempos || {};
        if (!t.decorrido) return '<span class="cx-espera">—</span>';
        const prev = s.previsao && s.previsao.texto ? s.previsao.texto : null;
        const apoio = finalizado(s)
            ? 'até concluir'
            : (t.atrasado ? 'fora do prazo' : (prev ? 'previsão ' + prev : 'dentro do prazo'));
        return `<span class="cx-espera" ${t.atrasado && !finalizado(s) ? 'style="color:var(--danger)"' : ''}>${esc(t.decorrido)}</span>
                <small class="cx-espera__apoio">${esc(apoio)}</small>`;
    }

    /**
     * Origem do cadastro.
     *
     * O Microsoft Forms não pergunta a modalidade da pesquisa; o formulário do
     * portal grava tipo_pesquisa desde o envio. É a mesma distinção que a
     * coluna "Tipo" já usa hoje — não é um campo novo.
     */
    function origemHtml(s) {
        const doPortal = !!(s.pesquisa && s.pesquisa.etiqueta);
        return `<span class="cx-origem" title="${doPortal ? 'Enviado pelo formulário do portal' : 'Recebido pelo Microsoft Forms'}">
            ${ic(doPortal ? 'edit_note' : 'description')}${doPortal ? 'Portal' : 'Forms'}</span>`;
    }

    function prioridadeHtml(s) {
        if (!s.prioridade) return '';
        const o = typeof s.prioridade.ordem === 'number' ? s.prioridade.ordem : 99;
        return `<small class="cx-prio cx-prio--${o}">${esc(s.prioridade.rotulo)}</small>`;
    }

    // =====================================================================
    // 5. O CONTROLADOR
    // =====================================================================
    function criar(cfg) {
        // visual: 'prototipo' liga o desenho do protótipo aprovado (Painel único).
        const proto = cfg.visual === 'prototipo';
        const raiz = cfg.raiz;
        const escopo = cfg.escopo || 'geral';
        const CHAVE_DENS = 'cx.densidade';          // vale para todas as caixas
        const CHAVE_FX = 'cx.buscas.' + escopo;     // as buscas são da caixa

        const st = {
            pasta: 'todas',
            recorte: null,
            busca: '',
            cliente: '',             // filtro avançado, só quando cfg.filtros o pede
            de: '',                  // período: recebido de (AAAA-MM-DD, data local)
            ate: '',
            ord: { k: 'chegada', dir: 'desc' },
        };
        const PADRAO = { pasta: 'todas', recorte: null, busca: '', ord: { k: 'chegada', dir: 'desc' } };

        // Filtros avançados que esta caixa mostra. Vazio = nenhum (o padrão do
        // painel do terceiro, que não muda). O painel dos módulos pede
        // ['cliente','periodo'] e com isso a barra antiga foi aposentada.
        const FILTROS = Array.isArray(cfg.filtros) ? cfg.filtros : [];
        const temFiltro = (k) => FILTROS.includes(k);

        let densidade = ler(CHAVE_DENS, 'confortavel');
        let salvas = ler(CHAVE_FX, null);
        if (!Array.isArray(salvas)) salvas = sugestoesIniciais();

        function ler(chave, padrao) {
            try {
                const v = localStorage.getItem(chave);
                if (v == null) return padrao;
                return chave === CHAVE_DENS ? v : JSON.parse(v);
            } catch (e) { return padrao; }
        }
        function gravar(chave, valor) {
            try {
                localStorage.setItem(chave, typeof valor === 'string' ? valor : JSON.stringify(valor));
            } catch (e) { /* navegador sem storage: a escolha vale só nesta visita */ }
        }

        /** Três exemplos para o time editar ou apagar — não são regra. */
        function sugestoesIniciais() {
            return [
                { id: 'i1', nome: 'Fora do prazo e sem dono', pasta: 'livres', recorte: 'atrasadas', busca: '', ord: { k: 'espera', dir: 'desc' } },
                { id: 'i2', nome: 'Aguardando RDO', pasta: 'todas', recorte: 'rdo', busca: '', ord: { k: 'espera', dir: 'desc' } },
                { id: 'i3', nome: 'Comigo, por prioridade', pasta: 'minhas', recorte: null, busca: '', ord: { k: 'prioridade', dir: 'asc' } },
            ];
        }

        /**
         * A CHAVE da linha — o que identifica o cadastro dentro da caixa.
         *
         * Em um painel só, é o id: não há dois cadastros com o mesmo. Mas cada
         * módulo guarda os seus numa TABELA PRÓPRIA, e os ids recomeçam: existe
         * o #313 do candidato e o #313 do agregado. Numa caixa que junta todos
         * eles, o id sozinho faria um clique abrir o cadastro errado e uma
         * seleção marcar dois.
         *
         * Quem junta (a caixa geral) põe um `cx_chave` em cada linha. Quem não
         * junta não faz nada: a chave continua sendo o id, como sempre foi.
         * O NÚMERO MOSTRADO na tela é sempre o id de verdade — a chave é
         * identificação interna, não é para ler.
         */
        function chaveDe(s) {
            return s.cx_chave != null ? s.cx_chave : s.id;
        }

        /**
         * Forms × Portal vale para quem tem as duas portas de entrada. Nos
         * módulos, não: tudo entra pelo portal, e a etiqueta diria uma
         * distinção que não existe. Na caixa geral a resposta muda LINHA A
         * LINHA — por isso aceita também uma função.
         */
        function semOrigem(s) {
            return typeof cfg.semOrigem === 'function' ? !!cfg.semOrigem(s) : !!cfg.semOrigem;
        }

        // ---- contexto que vem da tela -----------------------------------
        function ctx() {
            const d = cfg.dados() || {};
            const atendimentos = d.atendimentos || {};
            return {
                lista: d.lista || [],
                atendimentos,
                anexos: d.anexos || {},
                ehAdmin: !!d.ehAdmin,
                usuarioId: d.usuarioId,
                resumoDe: (s) => atendimentos[chaveDe(s)] || null,
                souEu: (s) => {
                    const r = atendimentos[chaveDe(s)];
                    if (!r || !r.emAtendimento || d.usuarioId == null) return false;
                    if (r.responsavel && String(r.responsavel.id) === String(d.usuarioId)) return true;
                    return (r.colaboradores || []).some((c) => String(c.id) === String(d.usuarioId));
                },
            };
        }

        // ---- filtrar ------------------------------------------------------
        function casa(s, q) {
            if (!q) return true;
            // Além dos campos do topo (painel do terceiro), inclui os campos
            // DERIVADOS pelos mesmos ganchos que desenham a linha — nos módulos
            // o nome e as placas vivem em `dados`, não em colunas. Sem isso a
            // busca por nome de motorista não acharia nada nessas telas.
            const campos = [
                s.id, s.condutor, s.proprietario, s.solicitante_email, s.solicitante_nome,
                s.placa_cavalo, s.placa_carreta, s.responsavel, s.assunto,
                s.pesquisa && s.pesquisa.etiqueta,
                cfg.nomeDe && cfg.nomeDe(s),
                cfg.proprietarioDe && cfg.proprietarioDe(s),
            ]
                .concat(s.clientes || [])
                .concat(s.placas || [])
                .concat(cfg.placasDe ? cfg.placasDe(s) : [])
                .concat(clientesDe(s));
            return campos.filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
        }

        /** Clientes de um cadastro, para o filtro e as opções do seletor. */
        function clientesDe(s) {
            if (cfg.clientesDe) return (cfg.clientesDe(s) || []).filter(Boolean);
            if (Array.isArray(s.clientes)) return s.clientes.filter(Boolean);
            const ops = (s.dados && s.dados.operacoes) || [];
            return Array.isArray(ops) ? ops.filter(Boolean) : [];
        }

        /**
         * Data local (AAAA-MM-DD) do recebimento, para o filtro de período.
         * Usa comoData() do app.js: comparar o texto UTC cru jogaria os
         * cadastros do fim do dia para o dia seguinte — o erro de fuso de sempre.
         */
        function diaLocal(s) {
            const d = window.comoData ? window.comoData(s.criado_em) : null;
            if (!d) return null;
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
                   '-' + String(d.getDate()).padStart(2, '0');
        }

        function passaAvancado(s) {
            if (temFiltro('cliente') && st.cliente) {
                if (!clientesDe(s).some((c) => c.toUpperCase() === st.cliente)) return false;
            }
            if (temFiltro('periodo') && (st.de || st.ate)) {
                const dia = diaLocal(s);
                if (!dia) return false;
                if (st.de && dia < st.de) return false;
                if (st.ate && dia > st.ate) return false;
            }
            return true;
        }

        function aplicar(c, f) {
            const q = String(f.busca || '').trim().toLowerCase();
            const pasta = pastasPadrao(c).find((p) => p.k === f.pasta) || pastasPadrao(c)[0];
            const kpi = f.recorte ? kpisPadrao().find((x) => x.k === f.recorte) : null;
            const filtrada = c.lista.filter((s) =>
                pasta.teste(s) && (!kpi || kpi.teste(s)) && casa(s, q) && passaAvancado(s));
            return ordenar(filtrada, f.ord);
        }

        const igual = (f) => f.pasta === st.pasta && (f.recorte || null) === st.recorte
            && (f.busca || '') === st.busca && f.ord.k === st.ord.k && f.ord.dir === st.ord.dir;

        // ---- desenhar -----------------------------------------------------
        function kpisHtml(c) {
            if (proto) {
                // Desenho do protótipo (docs/v2/visual-geral): cartão com rótulo,
                // número grande e apoio; filete de cor só quando pede ação.
                return `<div class="pv-kpis">` + kpisPadrao().map((x) => {
                    const n = c.lista.filter(x.teste).length;
                    const ativo = st.recorte === x.k;
                    const tom = !n ? '' : x.k === 'atrasadas' ? 'err' : (x.k === 'livres' || x.k === 'rdo') ? 'warn' : '';
                    return `<button class="pv-kpi ${tom ? 'pv-kpi--' + tom : ''}" type="button" data-cx-rec="${x.k}" aria-pressed="${ativo}"
                        title="${ativo ? 'Tirar este recorte da lista' : 'Mostrar só estas na lista'}">
                        ${tom ? '<span class="pv-kpi__marca"></span>' : ''}
                        <span class="pv-kpi__rot">${esc(x.rot)}</span>
                        <span class="pv-kpi__val">${n}</span>
                        <span class="pv-kpi__apoio">${esc(x.apoio)}</span>
                    </button>`;
                }).join('') + `</div>`;
            }
            return `<div class="cx-kpis">` + kpisPadrao().map((x) => {
                const n = c.lista.filter(x.teste).length;
                const ativo = st.recorte === x.k;
                return `<button class="cx-kpi ${x.extra}" type="button" data-cx-rec="${x.k}" aria-pressed="${ativo}"
                    title="${ativo ? 'Tirar este recorte da lista' : 'Mostrar só estas na lista'}">
                    <span class="cx-kpi__rot">${ic(x.icone)}${esc(x.rot)}</span>
                    <span class="cx-kpi__val">${n}</span>
                    <span class="cx-kpi__apoio">${esc(x.apoio)}</span>
                </button>`;
            }).join('') + `</div>`;
        }

        function salvasHtml(c) {
            const chips = salvas.map((f) => {
                const n = aplicar(c, f).length;
                return `<span class="fx-chip ${igual(f) ? 'fx-chip--ativo' : ''}">
                    <button class="fx-chip__usar" type="button" data-cx-fx="${esc(f.id)}">${ic('bookmark')}${esc(f.nome)}<span class="fx-chip__n">${n}</span></button>
                    <button class="fx-chip__x" type="button" data-cx-fx-x="${esc(f.id)}" aria-label="Apagar a busca ${esc(f.nome)}" title="Apagar">${ic('close')}</button>
                </span>`;
            }).join('');
            return `<div class="cx-salvas">
                <span class="fx-rot">${ic('bookmarks')}Buscas salvas</span>
                ${chips || '<span class="fx-vazio">Nenhuma ainda. Monte pasta, recorte, busca e ordem, e clique em Salvar esta busca.</span>'}
                <button class="cx-btn fx-salvar" type="button" data-cx-salvar>${ic('bookmark_add')}Salvar esta busca</button>
            </div>`;
        }

        function pastasHtml(c) {
            return `<div class="cx-pastas" role="tablist">` + pastasPadrao(c).map((p) =>
                `<button class="cx-pasta" role="tab" type="button" data-cx-pasta="${p.k}" aria-selected="${st.pasta === p.k}">
                    ${ic(p.icone)}${esc(p.rot)}<span class="cx-pasta__n">${c.lista.filter(p.teste).length}</span>
                </button>`).join('') + `</div>`;
        }

        function barraHtml() {
            if (proto) {
                const todas = cfg.aoSelecao
                    ? `<label class="pv-todas"><input type="checkbox" data-cx-todos> Selecionar todas desta lista</label>` : '';
                if (cfg.semBusca && !todas) return '';
                return `<div class="pv-ferr">${cfg.semBusca ? '' : `<div class="pv-busca">${ic('search')}
                    <label class="cx-sr" for="cx-q-${escopo}">Buscar</label>
                    <input id="cx-q-${escopo}" type="search" placeholder="Nº, motorista ou placa" value="${esc(st.busca)}">
                </div>`}${todas}</div>`;
            }
            return `<div class="cx-barra">
                ${cfg.semBusca ? '' : `<div class="cx-busca">${ic('search')}
                    <label class="cx-sr" for="cx-q-${escopo}">Buscar nesta lista</label>
                    <input id="cx-q-${escopo}" type="search" placeholder="Buscar nesta lista" value="${esc(st.busca)}">
                </div>`}
                <div class="cx-barra__dir">
                    <label class="cx-sr" for="cx-ord-${escopo}">Ordenar por</label>
                    <select class="cx-btn" id="cx-ord-${escopo}" data-cx-sel-ord>
                        ${COLUNAS.map((c) => `<option value="${c.k}" ${st.ord.k === c.k ? 'selected' : ''}>Ordenar por ${esc(c.rot)}</option>`).join('')}
                    </select>
                    <button class="cx-btn" type="button" data-cx-dir title="Inverter a ordem">
                        ${ic(st.ord.dir === 'asc' ? 'arrow_upward' : 'arrow_downward')}${st.ord.dir === 'asc' ? 'Crescente' : 'Decrescente'}
                    </button>
                    <div class="cx-seg" role="group" aria-label="Densidade da lista">
                        <button type="button" data-cx-dens="confortavel" aria-pressed="${densidade === 'confortavel'}">${ic('density_medium')}Confortável</button>
                        <button type="button" data-cx-dens="compacto" aria-pressed="${densidade === 'compacto'}">${ic('density_small')}Compacto</button>
                    </div>
                </div>
            </div>`;
        }

        /**
         * Linha de filtros avançados (cliente, período), só quando a tela os
         * pede. É o que a barra de filtros antiga do painel dos módulos fazia —
         * agora dentro da caixa, para haver UM modelo de filtro, não dois.
         */
        function filtrosHtml(c) {
            if (!FILTROS.length) return '';
            const partes = [];

            if (temFiltro('cliente')) {
                const nomes = new Set();
                for (const s of c.lista) for (const n of clientesDe(s)) nomes.add(n.toUpperCase());
                // Sem clientes na lista (ex.: módulo candidato) o filtro some —
                // um seletor com uma opção só seria peso morto.
                if (nomes.size) {
                    partes.push(`<div class="cx-filtro">
                        <label for="cx-cli-${escopo}">Cliente</label>
                        <select id="cx-cli-${escopo}" data-cx-cli>
                            <option value="">Todos</option>
                            ${[...nomes].sort().map((n) => `<option value="${esc(n)}" ${st.cliente === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                        </select>
                    </div>`);
                }
            }

            if (temFiltro('periodo')) {
                partes.push(`<div class="cx-filtro">
                    <label for="cx-de-${escopo}">Recebido de</label>
                    <input type="date" id="cx-de-${escopo}" data-cx-de value="${esc(st.de)}">
                </div>
                <div class="cx-filtro">
                    <label for="cx-ate-${escopo}">até</label>
                    <input type="date" id="cx-ate-${escopo}" data-cx-ate value="${esc(st.ate)}">
                </div>`);
            }

            if (!partes.length) return '';
            const ativo = !!(st.cliente || st.de || st.ate);
            return `<div class="cx-filtros">${partes.join('')}
                <div class="cx-filtro cx-filtro--acao">
                    <button type="button" class="cx-limpar" data-cx-limpar ${ativo ? '' : 'disabled'}>Limpar filtros</button>
                </div>
            </div>`;
        }

        function cabHtml() {
            const cel = (area) => {
                const c = COLUNAS.find((x) => x.area === area);
                if (!c) return '<span></span>';
                const ativa = st.ord.k === c.k;
                const aria = ativa ? (st.ord.dir === 'asc' ? 'ascending' : 'descending') : 'none';
                const seta = ativa ? (st.ord.dir === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more';
                return `<button class="cx-ord${c.dir ? ' cx-ord--dir' : ''}" type="button" data-cx-ord="${c.k}"
                    aria-sort="${aria}" title="Ordenar por ${esc(c.rot)}">${esc(c.rot)}${ic(seta)}</button>`;
            };
            return `<div class="cx-cab cx-grade">
                <span></span>
                <span class="cx-linha__sel"><input type="checkbox" data-cx-todos title="Selecionar todas as desta lista"></span>
                ${cel('quem')}${cel('veic')}${cel('cli')}${cel('esp')}${cel('sit')}<span></span>
            </div>`;
        }

        function linhaHtml(s, c) {
            const resumo = c.resumoDe(s);
            const placas = cfg.placasDe ? cfg.placasDe(s) : [s.placa_cavalo, s.placa_carreta].filter(Boolean);
            // Nos módulos os clientes vêm de dados.operacoes, não do assunto —
            // o assunto lá guarda o resumo do cadastro. Daí o gancho.
            const clientes = cfg.clientesHtml
                ? cfg.clientesHtml(s)
                : (window.clientesChips ? window.clientesChips(s.assunto) : '');
            const dono = (cfg.proprietarioDe ? cfg.proprietarioDe(s) : s.proprietario) || '';
            const nome = (cfg.nomeDe && cfg.nomeDe(s)) || s.condutor || dono
                || (placas.length ? 'Veículo ' + placas[0] : 'Cadastro ' + s.id);
            const quem = resumo && resumo.emAtendimento
                ? (resumo.responsavel ? 'com ' + String(resumo.responsavel.nome || '').split(/\s+/).slice(0, 2).join(' ') : 'sem responsável')
                : 'ninguém assumiu';

            // No compacto várias dessas linhas saem da tela: o title guarda o
            // resumo inteiro, para nada depender de trocar de densidade.
            const title = [nome, '#' + s.id, s.solicitante_email, dono, quem]
                .filter(Boolean).join(' · ');

            return `<li class="cx-linha cx-grade ${semDono(s) ? 'cx-linha--livre' : ''} ${paradoContra(s) ? 'cx-linha--parada' : ''}"
                        data-id="${chaveDe(s)}" tabindex="0" title="${esc(title)}">
                <span class="cx-linha__faixa" aria-hidden="true"></span>
                <span class="cx-linha__sel col-sel"><input type="checkbox" class="sel-linha" data-id="${chaveDe(s)}" aria-label="Selecionar o cadastro ${s.id}"></span>
                <div class="cx-linha__quem">
                    <div class="cx-linha__nome">${esc(nome)}</div>
                    <div class="cx-linha__meta">
                        <span class="num">#${s.id}</span>
                        ${s.pesquisa && s.pesquisa.etiqueta ? `<span>${esc(s.pesquisa.etiqueta)}</span>` : ''}
                        ${cfg.marcaHtml ? cfg.marcaHtml(s) : ''}
                        ${semOrigem(s) ? '' : origemHtml(s)}
                        ${prioridadeHtml(s)}
                        ${cfg.anexoHtml ? cfg.anexoHtml(s) : ''}
                    </div>
                    <div class="cx-linha__de">de ${esc(s.solicitante_email || '—')}</div>
                </div>
                <div class="cx-linha__veic">
                    ${placas.length ? placas.map((p) => `<span class="cx-placa">${esc(p)}</span>`).join(' + ') : '<span style="color:var(--text-secondary)">sem veículo</span>'}
                    <small>${esc(dono || '—')}</small>
                </div>
                <div class="cx-linha__cli">${clientes}</div>
                <div class="cx-linha__esp">${esperaHtml(s)}</div>
                <div class="cx-linha__sit">
                    ${selo(s)}
                    <small>${esc(quem)}</small>
                </div>
                <div class="cx-linha__acoes">
                    <button class="btn-acao ver" type="button" data-id="${chaveDe(s)}" title="Ver e decidir" aria-label="Ver e decidir o cadastro ${s.id}">${ic('visibility')}</button>
                    ${cfg.acoesHtml ? cfg.acoesHtml(s) : ''}
                    ${c.ehAdmin ? `<button class="btn-acao excluir" type="button" data-id="${chaveDe(s)}" title="Excluir" aria-label="Excluir o cadastro ${s.id}">${ic('delete')}</button>` : ''}
                </div>
            </li>`;
        }

        /**
         * PRÉ-ANÁLISE (protótipo): sinais na mesma ordem, sempre com rótulo.
         * Só o que o servidor JÁ manda: prazo (tempos/previsão) e anexos. A
         * blacklist do protótipo fica de fora até haver o dado por cadastro —
         * sinal inventado é pior que sinal nenhum.
         */
        function sinaisDe(s) {
            const t = s.tempos || {};
            const prazo = finalizado(s) ? { t: 'ok', ic: 'check', tit: 'Prazo', txt: 'concluída' }
                : t.atrasado ? { t: 'err', ic: 'schedule', tit: 'Prazo', txt: 'passou da previsão' }
                : t.decorrido ? { t: 'ok', ic: 'schedule', tit: 'Prazo', txt: 'dentro da previsão' }
                : { t: 'neu', ic: 'help', tit: 'Prazo', txt: 'sem dado' };
            const n = cfg.anexosDe ? cfg.anexosDe(s) : null;
            const docs = n == null ? { t: 'neu', ic: 'help', tit: 'Documentos', txt: 'sem dado' }
                : n > 0 ? { t: 'ok', ic: 'attach_file', tit: 'Documentos', txt: n + ' anexado(s)' }
                : { t: 'warn', ic: 'warning', tit: 'Documentos', txt: 'nenhum anexo' };
            // Ordem do protótipo: o que o cadastro TEM primeiro, o prazo por último.
            return [docs, prazo];
        }

        /* A segunda linha da coluna do meio, como no protótipo: o que
           identifica o cadastro além da placa. Nada de "—" sozinho: parte sem
           dado simplesmente não entra. */
        function subLinha(s, dono, n) {
            return [
                cfg.marcaTexto ? cfg.marcaTexto(s) : '',
                s.pesquisa && s.pesquisa.etiqueta ? s.pesquisa.etiqueta : '',
                dono || '',
                n != null ? n + ' documento(s)' : '',
            ].filter(Boolean).join(' · ');
        }

        function linhaProto(s, c) {
            const resumo = c.resumoDe(s);
            const placas = cfg.placasDe ? cfg.placasDe(s) : [s.placa_cavalo, s.placa_carreta].filter(Boolean);
            const clientes = cfg.clientesHtml ? cfg.clientesHtml(s) : (window.clientesChips ? window.clientesChips(s.assunto) : '');
            const dono = (cfg.proprietarioDe ? cfg.proprietarioDe(s) : s.proprietario) || '';
            const nome = (cfg.nomeDe && cfg.nomeDe(s)) || s.condutor || dono || (placas.length ? 'Veículo ' + placas[0] : 'Cadastro ' + s.id);
            const quem = resumo && resumo.emAtendimento
                ? (resumo.responsavel ? String(resumo.responsavel.nome || '').split(/\s+/).slice(0, 2).join(' ') : 'sem responsável')
                : 'ninguém assumiu';
            const si = sinaisDe(s);
            const siTxt = si.map((x) => x.tit + ': ' + x.txt).join('. ');
            const n = cfg.anexosDe ? cfg.anexosDe(s) : null;
            const t = s.tempos || {};
            const min = finalizado(s) ? t.totalMin : t.decorridoMin;
            const meta = s.previsao && s.previsao.minutos;
            let barra = '';
            if (min != null && meta) {
                const prop = Math.min(1, min / Math.max(meta * 2, 1));
                const tom = min > meta * 2 ? 'err' : min > meta ? 'warn' : 'ok';
                barra = `<span class="pv-bi pv-bi--${tom}" title="previsão de ${esc(s.previsao.texto || meta + ' min')}"><span style="width:${(prop * 100).toFixed(0)}%"></span></span>`;
            }
            const tempo = finalizado(s) ? (t.total || t.decorrido) : t.decorrido;
            // Painéis de formulário: a seleção (exportar documentos), a
            // prioridade, a etiqueta da pesquisa e as ações da tela dona
            // (teste prático, excluir do admin) continuam na linha.
            const comSel = !!cfg.aoSelecao;
            return `<li class="cx-linha pv-l ${comSel ? 'pv-l--sel' : ''} ${semDono(s) ? 'pv-l--nova' : ''}" data-id="${chaveDe(s)}" tabindex="0">
                ${comSel ? `<span class="cx-linha__sel pv-sel"><input type="checkbox" class="sel-linha" data-id="${chaveDe(s)}" aria-label="Selecionar o cadastro ${s.id}"></span>` : ''}
                <span class="pv-sema" role="img" aria-label="Pré-análise. ${esc(siTxt)}" title="${esc(siTxt)}">
                    ${si.map((x) => `<span class="pv-sema__s pv-sema__s--${x.t}">${ic(x.ic)}</span>`).join('')}</span>
                <span class="pv-de"><b>${esc(nome)}</b>
                    <small>#${s.id} · ${esc(s.solicitante_nome || s.solicitante_email || '—')}</small>
                    ${s.prioridade ? `<span class="pv-prio">${prioridadeHtml(s)}</span>` : ''}</span>
                <span class="pv-txt"><span class="pv-as">${placas.length ? placas.map((p) => '<b class="pv-placa">' + esc(p) + '</b>').join(' ') : 'sem placa'}</span>
                    <span class="pv-pv">${esc(subLinha(s, dono, n))}</span></span>
                <span class="pv-cli">${clientes}</span>
                <span class="pv-sit">${selo(s)}<small>${esc(quem)}</small></span>
                <span class="pv-dt"><span class="pv-espera ${t.atrasado && !finalizado(s) ? 'pv-espera--err' : ''}">${esc(tempo || '—')}</span>${barra}</span>
                <span class="pv-ac"><button class="btn-acao ver pv-btn" type="button" data-id="${chaveDe(s)}">Abrir</button>
                    ${cfg.acoesHtml ? cfg.acoesHtml(s) : ''}
                    ${c.ehAdmin ? `<button class="btn-acao excluir" type="button" data-id="${chaveDe(s)}" title="Excluir" aria-label="Excluir o cadastro ${s.id}">${ic('delete')}</button>` : ''}</span>
            </li>`;
        }

        function desenhar() {
            const c = ctx();
            const lista = aplicar(c, st);

            // semClientes: o candidato não se vincula a cliente. Mostrar uma
            // coluna sempre vazia só rouba largura de quem tem o que dizer.
            raiz.className = 'cx'
                + (proto ? ' cx--proto' : '')
                + (densidade === 'compacto' && !proto ? ' cx--compacto' : '')
                + (cfg.semClientes && cfg.semClientes() ? ' cx--sem-cli' : '');
            if (cfg.topo) cfg.topo.innerHTML = kpisHtml(c);

            const corpoHtml = (lista.length
                    ? (proto
                        ? `<ul class="pv-caixa" role="list">${lista.map((s) => linhaProto(s, c)).join('')}</ul>`
                        : cabHtml() + `<ul class="cx-lista" role="list">${lista.map((s) => linhaHtml(s, c)).join('')}</ul>`)
                    : (!c.lista.length && cfg.vazioHtml
                        // Caixa vazia de verdade é diferente de filtro que não
                        // achou nada: a primeira merece explicação, a segunda
                        // merece o caminho de volta.
                        ? `<div class="cx-vazio">${cfg.vazioHtml()}</div>`
                        : `<div class="cx-vazio">${ic('inbox')}<h4 style="margin:8px 0 4px;color:var(--text)">Nada nesta lista</h4>
                           <p style="margin:0">Troque de pasta, tire o recorte do topo ou limpe a busca.</p></div>`));

            // O painel dos módulos já tem barra de filtros própria (cliente,
            // status, atendimento, período). Duas formas de filtrar a mesma
            // lista acabam se contradizendo — lá as pastas, o recorte e as
            // buscas salvas ficam desligados até as duas serem unificadas.
            raiz.innerHTML = (cfg.semSalvas ? '' : salvasHtml(c))
                + (cfg.semPastas ? '' : pastasHtml(c))
                + filtrosHtml(c)
                + barraHtml() + corpoHtml;

            ligar();
            if (cfg.aoDesenhar) cfg.aoDesenhar(lista);
        }

        // ---- eventos ------------------------------------------------------
        function ordenarPor(k) {
            if (st.ord.k === k) st.ord.dir = st.ord.dir === 'asc' ? 'desc' : 'asc';
            else st.ord = { k: k, dir: COL(k).ini };
            desenhar();
        }

        function ligar() {
            const q = (sel) => raiz.querySelectorAll(sel);

            q('[data-cx-pasta]').forEach((b) => b.addEventListener('click', () => { st.pasta = b.dataset.cxPasta; desenhar(); }));
            // Os KPIs são desenhados em cfg.topo, FORA da raiz da lista — por isso
            // o clique do recorte precisa ser ligado nos dois lugares, senão os
            // cards do topo ficam sem interação. desenhar() recria o topo, então
            // ligar() (chamado ao fim de desenhar) reata os ouvintes a cada render.
            const recBtns = cfg.topo
                ? [...q('[data-cx-rec]'), ...cfg.topo.querySelectorAll('[data-cx-rec]')]
                : [...q('[data-cx-rec]')];
            recBtns.forEach((b) => b.addEventListener('click', () => {
                st.recorte = st.recorte === b.dataset.cxRec ? null : b.dataset.cxRec; desenhar();
            }));
            q('[data-cx-ord]').forEach((b) => b.addEventListener('click', () => ordenarPor(b.dataset.cxOrd)));
            q('[data-cx-dens]').forEach((b) => b.addEventListener('click', () => {
                densidade = b.dataset.cxDens; gravar(CHAVE_DENS, densidade); desenhar();
            }));

            const sel = raiz.querySelector('[data-cx-sel-ord]');
            if (sel) sel.addEventListener('change', () => { st.ord = { k: sel.value, dir: COL(sel.value).ini }; desenhar(); });
            const dir = raiz.querySelector('[data-cx-dir]');
            if (dir) dir.addEventListener('click', () => { st.ord.dir = st.ord.dir === 'asc' ? 'desc' : 'asc'; desenhar(); });

            q('[data-cx-fx]').forEach((b) => b.addEventListener('click', () => {
                const f = salvas.find((x) => x.id === b.dataset.cxFx);
                if (!f) return;
                const alvo = igual(f) ? PADRAO : f;
                st.pasta = alvo.pasta; st.recorte = alvo.recorte || null; st.busca = alvo.busca || '';
                st.ord = { k: alvo.ord.k, dir: alvo.ord.dir };
                desenhar();
            }));
            q('[data-cx-fx-x]').forEach((b) => b.addEventListener('click', () => {
                const f = salvas.find((x) => x.id === b.dataset.cxFxX);
                if (!f || !window.confirm('Apagar a busca salva "' + f.nome + '"?')) return;
                salvas = salvas.filter((x) => x.id !== f.id); gravar(CHAVE_FX, salvas); desenhar();
            }));
            const salvar = raiz.querySelector('[data-cx-salvar]');
            if (salvar) salvar.addEventListener('click', () => {
                const c = ctx();
                const pasta = (pastasPadrao(c).find((p) => p.k === st.pasta) || {}).rot;
                const rec = st.recorte ? (kpisPadrao().find((x) => x.k === st.recorte) || {}).rot : '';
                const sugestao = [pasta, rec, st.busca && '"' + st.busca + '"', 'por ' + COL(st.ord.k).rot]
                    .filter(Boolean).join(' · ');
                const nome = window.prompt('Nome da busca salva:', sugestao);
                if (!nome) return;
                salvas = salvas.concat([{
                    id: 'u' + Date.now(), nome: nome.trim().slice(0, 60),
                    pasta: st.pasta, recorte: st.recorte, busca: st.busca,
                    ord: { k: st.ord.k, dir: st.ord.dir },
                }]);
                gravar(CHAVE_FX, salvas); desenhar();
            });

            const campo = raiz.querySelector('[type=search]');
            if (campo) campo.addEventListener('input', () => {
                st.busca = campo.value;
                const pos = campo.selectionStart;
                desenhar();
                const novo = raiz.querySelector('[type=search]');
                if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (e) { /* search sem seleção */ } }
            });

            const selCli = raiz.querySelector('[data-cx-cli]');
            if (selCli) selCli.addEventListener('change', () => { st.cliente = selCli.value; desenhar(); });
            const inDe = raiz.querySelector('[data-cx-de]');
            if (inDe) inDe.addEventListener('change', () => { st.de = inDe.value; desenhar(); });
            const inAte = raiz.querySelector('[data-cx-ate]');
            if (inAte) inAte.addEventListener('change', () => { st.ate = inAte.value; desenhar(); });
            const limpar = raiz.querySelector('[data-cx-limpar]');
            if (limpar) limpar.addEventListener('click', () => {
                st.cliente = ''; st.de = ''; st.ate = ''; desenhar();
            });

            const todos = raiz.querySelector('[data-cx-todos]');
            if (todos) todos.addEventListener('change', () => {
                raiz.querySelectorAll('.sel-linha').forEach((c) => { c.checked = todos.checked; });
                if (cfg.aoSelecao) cfg.aoSelecao();
            });
        }

        // Clique e teclado da linha: abrir, excluir, selecionar.
        raiz.addEventListener('click', (e) => {
            if (e.target.closest('[data-cx-todos]')) return;
            const btn = e.target.closest('.btn-acao');
            if (btn) {
                e.stopPropagation();
                if (btn.classList.contains('excluir')) { if (cfg.aoExcluir) cfg.aoExcluir(btn.dataset.id); return; }
                // Ações que a tela dona acrescentou por acoesHtml: ela decide
                // o que fazer. Devolvendo true, o clique já está atendido e a
                // caixa não abre o cadastro por cima.
                if (cfg.aoAcao && cfg.aoAcao(btn) === true) return;
                if (cfg.aoAbrir) cfg.aoAbrir(btn.dataset.id);
                return;
            }
            if (e.target.closest('.cx-linha__sel')) return; // marcar não é abrir
            const li = e.target.closest('.cx-linha[data-id]');
            if (li && cfg.aoAbrir) cfg.aoAbrir(li.dataset.id);
        });
        raiz.addEventListener('change', (e) => {
            if (e.target.classList.contains('sel-linha') && cfg.aoSelecao) cfg.aoSelecao();
        });
        raiz.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const li = e.target.closest && e.target.closest('.cx-linha[data-id]');
            if (li && e.target === li) { e.preventDefault(); if (cfg.aoAbrir) cfg.aoAbrir(li.dataset.id); }
        });

        return {
            desenhar,
            ordenarPor,
            ordem: () => ({ k: st.ord.k, dir: st.ord.dir }),
            // A janela de detalhe mostra a MESMA pré-análise da linha: os
            // dois lugares não podem discordar sobre o mesmo cadastro.
            sinais: sinaisDe,
        };
    }

    return { criar, selo, ordenar, COLUNAS, ESTADO };
})();
