/* ============================================================================
   QUANTOS ENTRARAM DESDE A SUA ÚLTIMA VISITA

   O aviso ao lado de "Caixa de entrada geral", no menu: o número de cadastros
   que chegaram depois da última vez que esta pessoa abriu a caixa geral.

   DE ONDE SAI O NÚMERO — e por que não da lista inteira

   Cada módulo já tem uma rota de "impressão digital" (`.../versao`), que o
   servidor criou justamente para o painel se atualizar sozinho sem puxar as
   linhas todas: é uma consulta agregada, muito mais barata que devolver os
   cadastros com anexos e atendimentos. Este aviso aparece em TODA página
   logada, então ele usa essa rota, e não a lista — buscar três listas
   completas a cada tela aberta custaria caro por um número de duas casas.

   A rota devolve o MAIOR ID da tabela. O aviso é a diferença entre o maior id
   de agora e o maior id da última visita, por módulo. É uma CONTA, não uma
   leitura: se o banco pular um id (uma gravação que falhou no meio), o aviso
   conta um que não existe. Vale a troca — o número existe para dizer "tem
   coisa nova lá", e quem clica vê a lista de verdade.

   PRIMEIRA VISITA NÃO TEM AVISO: sem marca anterior, a conta seria "tudo o que
   já existe", e 52 em vermelho na primeira vez não é notícia, é susto.

   A marca fica neste navegador (localStorage). Em outro computador a contagem
   recomeça — é o preço de não gravar nada no banco, que esta rodada não mexe.
   ========================================================================== */
(function () {
    'use strict';

    var CHAVE = 'novos.visto';   // { slug: maiorIdVisto }

    function lido() {
        try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; }
    }

    function gravar(v) {
        try { localStorage.setItem(CHAVE, JSON.stringify(v)); } catch (e) { /* sem storage */ }
    }

    /** A rota da impressão digital de cada módulo. O terceiro tem a histórica. */
    function rotaVersao(slug) {
        return slug === 'terceiro'
            ? '/api/solicitacoes/versao'
            : '/api/modulos/' + slug + '/solicitacoes/versao';
    }

    /**
     * Conta quantos entraram, por módulo, desde a última visita.
     * Devolve { total, porModulo, atual } — `atual` é o que marcar como visto.
     */
    async function contar(paineis) {
        var visto = lido();
        var atual = {};
        var porModulo = {};
        var total = 0;

        await Promise.all((paineis || []).map(async function (slug) {
            try {
                var r = await fetch(rotaVersao(slug), { headers: { 'Cache-Control': 'no-store' } });
                if (!r.ok) return;                   // módulo fechado para esta pessoa: não entra na conta
                var j = await r.json();
                if (!j || !j.ok) return;

                var maior = Number(j.maxId || 0);
                atual[slug] = maior;

                // Sem marca anterior, esta é a primeira visita: só registra.
                if (visto[slug] == null) return;

                var n = maior - Number(visto[slug]);
                if (n > 0) { porModulo[slug] = n; total += n; }
            } catch (e) { /* sem rede: o aviso simplesmente não aparece */ }
        }));

        return { total: total, porModulo: porModulo, atual: atual };
    }

    /**
     * "Eu vi." Chamado pela caixa geral quando ela termina de desenhar.
     * Recebe a lista que ela montou e guarda o maior id de cada módulo — aqui
     * a conta é exata, porque os cadastros estão todos na mão.
     */
    function marcarVisto(lista) {
        var visto = lido();
        (lista || []).forEach(function (s) {
            var slug = s.cx_modulo;
            var id = Number(s.id);
            if (!slug || !isFinite(id)) return;
            if (visto[slug] == null || id > visto[slug]) visto[slug] = id;
        });
        gravar(visto);
        pintar(0, {});
    }

    /** Escreve o número no aviso do menu (ou o esconde, quando é zero). */
    function pintar(total, porModulo) {
        var el = document.querySelector('[data-lx-novos]');
        if (!el) return;

        if (!total) {
            el.hidden = true;
            el.textContent = '';
            el.removeAttribute('title');
            return;
        }

        el.hidden = false;
        el.textContent = total > 99 ? '99+' : String(total);
        // Um número sozinho não diz de onde veio. O título abre a conta.
        var partes = Object.keys(porModulo).map(function (s) { return porModulo[s] + ' em ' + s; });
        el.title = total === 1
            ? '1 cadastro novo desde a sua última visita (' + partes.join(', ') + ')'
            : total + ' cadastros novos desde a sua última visita (' + partes.join(', ') + ')';
        el.setAttribute('aria-label', el.title);
    }

    async function atualizar() {
        var paineis = (window.permissoes && window.permissoes.paineis) || [];
        if (!paineis.length) return;
        var r = await contar(paineis);
        // A marca NÃO é gravada aqui: ver o aviso não é ver os cadastros.
        pintar(r.total, r.porModulo);
    }

    window.Novos = { atualizar: atualizar, marcarVisto: marcarVisto };

    // O menu lateral é desenhado quando o app.js termina de carregar o usuário;
    // o aviso vai logo depois, quando já existe onde escrever.
    document.addEventListener('usuario-carregado', function () {
        setTimeout(atualizar, 0);
    });
})();
