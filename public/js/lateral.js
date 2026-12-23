/* ============================================================================
   BARRA LATERAL — o menu sai do topo e vira uma coluna à esquerda

   POR QUE: a barra do topo tem largura fixa e a lista de módulos não tem.
   Com sete itens ela já ocupava a tela inteira, e abaixo de 1024 px o CSS a
   escondia — essas telas ficavam SEM navegação. A coluna cresce para baixo e
   aceita seções, que é como as pessoas descrevem o trabalho: solicitar,
   acompanhar, aprovar, administrar.

   DE ONDE VEM O MENU: do mesmo lugar de sempre. O app.js busca /api/eu e
   dispara `usuario-carregado` com a resposta inteira; aqui a gente só ouve.
   Nenhuma permissão é decidida neste arquivo — quem decide continua sendo o
   src/menu.js do servidor. Se um item não veio, ele não aparece.

   AS SEÇÕES SÃO AGRUPAMENTO VISUAL: saem do endereço de cada item, aqui no
   navegador. O servidor não mudou, e um módulo novo entra sozinho na seção
   certa — /cadastro/x em Solicitar, /painel/x em Aprovar.

   Arquivo NOVO e aditivo: não altera app.js nem base.css. O cabeçalho antigo
   continua no HTML e continua sendo ele que manda nas telas estreitas.
   ========================================================================== */
(function () {
    'use strict';

    // Chave NOVA (18/12/2026): o padrão passou a ser ABERTA, como no protótipo,
    // e a chave antiga já guardava "recolhida" para todo mundo (ela era gravada
    // na primeira visita, sem a pessoa escolher nada).
    var CHAVE_MODO = 'lx.modo.v2';     // 'recolhida' | 'aberta'
    var raiz = null;
    var veu = null;
    var dica = null;
    var conta = null;

    function esc(txt) {
        var d = document.createElement('div');
        d.textContent = txt == null ? '' : String(txt);
        return d.innerHTML;
    }

    function iniciais(nome) {
        var p = String(nome || '').trim().split(/\s+/);
        return ((p[0] || '')[0] || '').concat(p.length > 1 ? (p[p.length - 1][0] || '') : '').toUpperCase();
    }

    /** O item da página aberta. /painel/terceiro também vale em /painel/terceiro/algo. */
    function ehAtual(href) {
        var atual = window.location.pathname;
        if (href === atual) return true;
        // O Painel continua aceso quando a pessoa está dentro do painel
        // de um módulo (é para lá que ele leva ao abrir um cadastro).
        if (href === '/painel/geral' && atual.indexOf('/painel/') === 0) return true;
        return href !== '/' && atual.indexOf(href + '/') === 0;
    }

    /* ----------------------------------------------------------------------
       SEÇÕES

       A ordem aqui é a ordem do trabalho: primeiro pedir, depois acompanhar o
       que foi pedido, depois decidir o que os outros pediram, e por último
       administrar. Quem não tem permissão para uma seção inteira não vê nem o
       título dela — a seção vazia é descartada.
       -------------------------------------------------------------------- */
    var SECOES = [
        {
            nome: 'Solicitar',
            // Os formulários de cadastro, um por módulo.
            cabe: function (i) { return i.href.indexOf('/cadastro') === 0; },
        },
        {
            nome: 'Acompanhar',
            // O que esta pessoa mandou, os números do que passou por aqui e a
            // validade da pesquisa de cada motorista nas gerenciadoras.
            cabe: function (i) { return i.href === '/acompanhamento' || i.href === '/pesquisa-motorista'; },
        },
        {
            nome: 'Aprovar',
            // Os painéis: decidir o cadastro que os outros mandaram.
            cabe: function (i) { return i.href.indexOf('/painel') === 0; },
        },
        // Administração NÃO é uma seção da coluna: o que sobra do menu da conta
        // (usuários, formulário, memória, blacklist) vai para a janela de perfil,
        // no pé da barra. Ver agrupar() (devolve esses itens em `admin`) e
        // abrirConta() (desenha-os no popover).
    ];

    function agrupar(menu, menuConta) {
        var itens = (menu || []).concat(menuConta || []);
        var vistos = {};
        var unicos = [];
        for (var i = 0; i < itens.length; i++) {
            // Relatórios aparecia nas duas listas do servidor; na coluna, um
            // item repetido parece dois lugares diferentes.
            if (!itens[i] || !itens[i].href || vistos[itens[i].href]) continue;
            vistos[itens[i].href] = true;
            unicos.push(itens[i]);
        }

        /* ------------------------------------------------------------------
           A CAIXA DE ENTRADA GERAL

           Não vem do servidor: é uma TELA DERIVADA, que junta os painéis que
           a pessoa já pode abrir. Por isso ela nasce aqui, e só para quem tem
           pelo menos um painel — sem painel nenhum, a caixa geral seria uma
           página vazia prometendo o que não existe.

           Ela entra em primeiro lugar em Aprovar porque é por onde se começa:
           ver tudo o que chegou, e só então entrar no formulário certo.
           ------------------------------------------------------------------ */
        var temPainel = unicos.some(function (i) { return i.href.indexOf('/painel') === 0; });
        if (temPainel) {
            /* PAINEL ÚNICO (decisão de 18/12/2026): a caixa geral virou O
               lugar de atender, e os painéis de cada módulo saíram da coluna
               — o time troca de formulário pelo filtro de lá. As rotas
               /painel/<módulo> continuam existindo (o Painel abre o
               cadastro nelas, e favoritos antigos não quebram); só deixaram de
               ser três itens de menu. Permissão não muda: o filtro só mostra
               os módulos que o servidor já liberou. */
            unicos = unicos.filter(function (i) { return i.href.indexOf('/painel/') !== 0; });
            unicos.unshift({ href: '/painel/geral', rotulo: 'Solicitações de cadastro', icone: 'inbox', aviso: true });
        }

        /* SOLICITAÇÃO DE CADASTRO ÚNICA (18/12/2026): os formulários de cada
           módulo viram UM item, que leva à tela de escolha (/cadastro). As
           rotas /cadastro/<módulo> continuam (é para lá que a escolha leva).
           Quem pode qual formulário continua vindo do servidor: a tela de
           escolha só oferece os itens que estavam aqui. */
        var forms = unicos.filter(function (i) { return i.href.indexOf('/cadastro/') === 0; });
        if (forms.length) {
            window.formulariosDoMenu = forms;
            var pos = unicos.indexOf(forms[0]);
            unicos = unicos.filter(function (i) { return i.href.indexOf('/cadastro/') !== 0; });
            unicos.splice(pos, 0, { href: '/cadastro', rotulo: 'Solicitação de cadastro', icone: 'edit_note' });
        }

        var grupos = [];
        var sobra = unicos.slice();
        for (var s = 0; s < SECOES.length; s++) {
            var secao = SECOES[s];
            var meus = [];
            var resto = [];
            for (var j = 0; j < sobra.length; j++) {
                (secao.cabe(sobra[j]) ? meus : resto).push(sobra[j]);
            }
            sobra = resto;
            if (meus.length) grupos.push({ nome: secao.nome, itens: meus });
        }
        // O que não coube em nenhuma seção é administração: vai para a janela
        // de perfil, não para a coluna.
        return { grupos: grupos, admin: sobra };
    }

    /* ----------------------------------------------------------------------
       DESENHO
       -------------------------------------------------------------------- */
    function itemHtml(i) {
        var atual = ehAtual(i.href);
        return '<a class="lx__item" href="' + esc(i.href) + '" data-nome="' + esc(i.rotulo) + '"' +
            (atual ? ' aria-current="page"' : '') + '>' +
            '<span class="material-symbols-rounded">' + esc(i.icone || 'chevron_right') + '</span>' +
            '<span class="lx__item-txt">' + esc(i.rotulo) + '</span>' +
            // O aviso de quantos entraram. Nasce vazio e escondido: quem o
            // preenche é o public/js/novos.js, se houver o que avisar.
            (i.aviso ? '<span class="lx__aviso" data-lx-novos hidden></span>' : '') +
            '</a>';
    }

    function desenhar(dados) {
        var agrupado = agrupar(dados.menu, dados.menuConta);
        var grupos = agrupado.grupos;
        var u = dados.usuario || {};

        // Marca como no protótipo: o "J" num quadrado e o nome do sistema.
        var html = '<a class="lx__marca" href="/" title="Tráfego · Cadastro — Jomed" data-nome="Tráfego · Cadastro">' +
            '<span class="lx__logo" aria-hidden="true">J</span>' +
            '<span class="lx__marca-txt"><strong>Tráfego · Cadastro</strong><span>Jomed</span></span></a>' +
            '<nav class="lx__nav" aria-label="Menu principal">';

        for (var g = 0; g < grupos.length; g++) {
            // Recolhida, o nome da seção não cabe — vira o traço que separa.
            html += '<div class="lx__secao">' + esc(grupos[g].nome) + '</div>' +
                '<div class="lx__traco" aria-hidden="true"></div>';
            for (var i = 0; i < grupos[g].itens.length; i++) html += itemHtml(grupos[g].itens[i]);
        }

        html += '</nav><div class="lx__pe">' +
            '<button class="lx__item" type="button" data-lx-conta data-nome="' + esc(u.nome || 'Conta') + '">' +
            '<span class="lx__avatar">' + esc(iniciais(u.nome)) + '</span>' +
            '<span class="lx__item-txt lx__conta-txt"><b>' + esc(u.nome || 'Conta') + '</b>' +
            '<small>' + esc(dados.papelRotulo || u.papel || '') + '</small></span></button>' +
            '<button class="lx__item" type="button" data-lx-alternar data-nome="Expandir o menu" aria-expanded="false">' +
            '<span class="material-symbols-rounded">chevron_left</span>' +
            '<span class="lx__item-txt">Recolher menu</span></button>' +
            '</div>';

        raiz.innerHTML = html;
        raiz.dadosConta = {
            nome: u.nome, email: u.email, papel: dados.papelRotulo || u.papel,
            admin: agrupado.admin,
        };
    }

    /* ----------------------------------------------------------------------
       ABRIR, FECHAR, LEMBRAR

       Recolhida é o padrão: o trabalho é a lista, não o menu. Quem prefere
       ver os nomes abre uma vez e a escolha fica salva neste navegador.
       -------------------------------------------------------------------- */
    function aplicarModo(modo) {
        var aberta = modo === 'aberta';
        raiz.classList.toggle('lx--aberta', aberta);
        document.body.classList.toggle('lx-aberta', aberta);
        var btn = raiz.querySelector('[data-lx-alternar]');
        if (btn) {
            btn.setAttribute('aria-expanded', String(aberta));
            btn.setAttribute('data-nome', aberta ? 'Recolher o menu' : 'Expandir o menu');
            btn.querySelector('.material-symbols-rounded').textContent = aberta ? 'chevron_left' : 'chevron_right';
            btn.querySelector('.lx__item-txt').textContent = 'Recolher menu';
        }
        try { localStorage.setItem(CHAVE_MODO, modo); } catch (e) { /* navegador sem storage */ }
    }

    function modoSalvo() {
        try { return localStorage.getItem(CHAVE_MODO) === 'recolhida' ? 'recolhida' : 'aberta'; } catch (e) { return 'aberta'; }
    }

    function abrirGaveta(abrir) {
        raiz.classList.toggle('lx--gaveta', abrir);
        if (abrir && !veu) {
            veu = document.createElement('div');
            veu.className = 'lx-veu';
            veu.addEventListener('click', function () { abrirGaveta(false); });
            document.body.appendChild(veu);
        } else if (!abrir && veu) {
            veu.remove();
            veu = null;
        }
    }

    /* ----------------------------------------------------------------------
       BALÃO COM O NOME

       Recolhida, o item é só um ícone. Sem o nome em algum lugar, "aquele do
       prédio" vira adivinhação. O balão fica fixo na tela (e não dentro do
       trilho) para a rolagem da coluna não cortar os itens de baixo.
       -------------------------------------------------------------------- */
    function mostrarDica(alvo) {
        if (raiz.classList.contains('lx--aberta') || window.innerWidth <= 1024) return;
        esconderDica();
        dica = document.createElement('div');
        dica.className = 'lx-dica';
        dica.textContent = alvo.getAttribute('data-nome') || '';
        document.body.appendChild(dica);
        // Encostado na BORDA DO TRILHO, não na do item: o item tem margem
        // lateral, e medir por ele deixava o balão por cima da coluna azul.
        var r = alvo.getBoundingClientRect();
        dica.style.left = (raiz.getBoundingClientRect().right + 10) + 'px';
        dica.style.top = (r.top + r.height / 2 - dica.offsetHeight / 2) + 'px';
    }

    function esconderDica() {
        if (dica) { dica.remove(); dica = null; }
    }

    /* ----------------------------------------------------------------------
       MENU DA CONTA

       Identidade, os itens de administração (usuários, formulário, memória,
       blacklist) e sair. A administração mora aqui, e não como uma seção da
       coluna: é tarefa de poucos e esvaziava a barra de todo mundo com um
       bloco que a maioria nunca usa. Quem não tem nenhum desses itens
       (servidor não liberou) só vê identidade e sair.

       O SAIR não é reimplementado aqui: ele aciona o botão do cabeçalho, que
       continua sendo quem fala com /api/logout no app.js. Duas versões da
       mesma saída é como se perde uma delas numa mudança futura.
       -------------------------------------------------------------------- */
    function abrirConta(alvo) {
        if (conta) { fecharConta(); return; }
        var d = raiz.dadosConta || {};
        var admin = d.admin || [];
        var adminHtml = admin.map(function (i) {
            return '<a class="lx-conta__item"' + (ehAtual(i.href) ? ' aria-current="page"' : '') +
                ' href="' + esc(i.href) + '">' +
                '<span class="material-symbols-rounded">' + esc(i.icone || 'chevron_right') + '</span>' +
                esc(i.rotulo) + '</a>';
        }).join('');
        conta = document.createElement('div');
        conta.className = 'lx-conta';
        conta.innerHTML = '<strong>' + esc(d.nome || '—') + '</strong>' +
            '<small>' + esc(d.email || '—') + '</small>' +
            (d.papel ? '<span class="lx-conta__papel">' + esc(d.papel) + '</span>' : '') +
            '<div class="lx-conta__sep"></div>' +
            (adminHtml ? adminHtml + '<div class="lx-conta__sep"></div>' : '') +
            '<button type="button" data-lx-sair><span class="material-symbols-rounded">logout</span> Sair</button>';
        document.body.appendChild(conta);

        // Ancora a janela no BOTÃO da conta, não na borda da barra. Com a barra
        // aberta ela sobe de dentro da coluna (fica colada ao usuário, não solta
        // no meio do conteúdo); só recolhida é que aparece ao lado, como as
        // dicas dos ícones — aí a coluna é estreita demais para contê-la.
        var r = alvo.getBoundingClientRect();
        var raizR = raiz.getBoundingClientRect();
        var aberta = raizR.width > 120;
        if (aberta) {
            conta.style.left = (raizR.left + 12) + 'px';
            conta.style.width = (raizR.width - 24) + 'px';
            conta.style.top = Math.max(8, r.top - conta.offsetHeight - 8) + 'px';
        } else {
            conta.style.left = (raizR.right + 10) + 'px';
            conta.style.top = Math.max(8, Math.min(r.bottom - conta.offsetHeight, window.innerHeight - conta.offsetHeight - 8)) + 'px';
        }

        conta.addEventListener('click', function (e) {
            e.stopPropagation();
            if (!e.target.closest('[data-lx-sair]')) return;
            var sair = document.getElementById('btn-sair');
            if (sair) sair.click();
        });
    }

    function fecharConta() {
        if (conta) { conta.remove(); conta = null; }
    }

    /* ----------------------------------------------------------------------
       BARRA DO TOPO (como no protótipo)

       Nome da página e, se a página tiver, uma linha de explicação
       (<meta name="subtitulo">). O botão de três traços abre e fecha o menu.
       Só nas telas largas: nas estreitas quem manda é o cabeçalho antigo.
       -------------------------------------------------------------------- */
    function montarTopo() {
        if (document.querySelector('.lx-topo')) return;
        var titulo = String(document.title || '').split(/\s+[—|-]\s+/)[0];
        var meta = document.querySelector('meta[name="subtitulo"]');
        var topo = document.createElement('header');
        topo.className = 'lx-topo';
        topo.innerHTML = '<button type="button" class="lx-topo__menu" aria-label="Abrir ou recolher o menu">' +
            '<span class="material-symbols-rounded">menu</span></button>' +
            '<div class="lx-topo__titulo"><h1>' + esc(titulo) + '</h1>' +
            (meta && meta.content ? '<p>' + esc(meta.content) + '</p>' : '') + '</div>';
        topo.querySelector('button').addEventListener('click', function () {
            aplicarModo(raiz.classList.contains('lx--aberta') ? 'recolhida' : 'aberta');
        });
        // A página pode trocar o título depois de carregar (o formulário de
        // cada módulo faz isso): a barra acompanha.
        var tag = document.querySelector('title');
        if (tag && window.MutationObserver) {
            new MutationObserver(function () {
                topo.querySelector('h1').textContent = String(document.title || '').split(/\s+[—|-]\s+/)[0];
            }).observe(tag, { childList: true, characterData: true, subtree: true });
        }
        var cab = document.querySelector('.app-header');
        if (cab && cab.parentNode) cab.parentNode.insertBefore(topo, cab.nextSibling);
        else document.body.insertBefore(topo, raiz.nextSibling);
    }

    /* ----------------------------------------------------------------------
       MONTAGEM
       -------------------------------------------------------------------- */
    function ligar(dados) {
        raiz = document.createElement('aside');
        raiz.className = 'lx';
        raiz.id = 'lx';
        document.body.insertBefore(raiz, document.body.firstChild);
        document.body.classList.add('tem-lateral');

        desenhar(dados);
        aplicarModo(modoSalvo());
        montarTopo();

        // O botão que abre a gaveta entra no cabeçalho antigo, no lugar onde o
        // menu do topo ficava — que abaixo de 1024 px estava vazio.
        var cabecalho = document.querySelector('.app-header__inner');
        if (cabecalho) {
            var abrir = document.createElement('button');
            abrir.type = 'button';
            abrir.className = 'lx-abrir';
            abrir.setAttribute('aria-label', 'Abrir o menu');
            abrir.innerHTML = '<span class="material-symbols-rounded">menu</span> Menu';
            abrir.addEventListener('click', function (e) {
                e.stopPropagation();
                abrirGaveta(!raiz.classList.contains('lx--gaveta'));
            });
            var nav = cabecalho.querySelector('#main-nav');
            cabecalho.insertBefore(abrir, nav || cabecalho.lastElementChild);
        }

        raiz.addEventListener('click', function (e) {
            var alternar = e.target.closest('[data-lx-alternar]');
            if (alternar) {
                esconderDica();
                aplicarModo(raiz.classList.contains('lx--aberta') ? 'recolhida' : 'aberta');
                return;
            }
            var btnConta = e.target.closest('[data-lx-conta]');
            if (btnConta) {
                e.stopPropagation();
                esconderDica();
                abrirConta(btnConta);
                return;
            }
            // Clicou num item de navegação: a gaveta não precisa ficar aberta
            // por cima da página que está sendo carregada.
            if (e.target.closest('.lx__item')) abrirGaveta(false);
        });

        raiz.addEventListener('mouseover', function (e) {
            var it = e.target.closest('.lx__item, .lx__marca');
            if (it && it.getAttribute('data-nome')) mostrarDica(it);
        });
        raiz.addEventListener('mouseout', esconderDica);
        raiz.addEventListener('focusin', function (e) {
            var it = e.target.closest('.lx__item');
            if (it) mostrarDica(it);
        });
        raiz.addEventListener('focusout', esconderDica);

        document.addEventListener('click', function () { fecharConta(); });
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            fecharConta();
            esconderDica();
            abrirGaveta(false);
        });
        window.addEventListener('resize', function () { esconderDica(); fecharConta(); });
    }

    // O app.js já busca /api/eu; esperar o evento dele evita uma segunda
    // chamada e garante que o menu desenhado aqui é exatamente o que o
    // servidor liberou.
    document.addEventListener('usuario-carregado', function (ev) {
        if (!document.getElementById('lx')) ligar(ev.detail || {});
    });
    // Se a resposta do /api/eu chegou enquanto este arquivo ainda baixava, o
    // evento já passou: o app.js deixa os dados em window.dadosUsuario.
    if (window.dadosUsuario && !document.getElementById('lx')) ligar(window.dadosUsuario);
})();
