/* Faixa de largura, como medirFaixa() do protótipo (docs/v2/.../js/nucleo.js):
   1 ≤ 600 px < 2 ≤ 860 < 3 ≤ 1150 < 4 ≤ 1400 < 5. O CSS das telas v2 troca a
   grade (indicadores, gráficos, listas) conforme a faixa de largura do #av-pagina (atributo data-largura: data-faixa já é usado pela barra de situações). */
(function () {
  'use strict';
  function medir() {
    var el = document.getElementById('av-pagina');
    if (!el) return;
    var w = el.clientWidth;
    var f = w <= 600 ? '1' : w <= 860 ? '2' : w <= 1150 ? '3' : w <= 1400 ? '4' : '5';
    if (el.dataset.largura !== f) el.dataset.largura = f;
  }
  if (window.ResizeObserver) {
    var ligar = function () { var el = document.getElementById('av-pagina'); if (el) new ResizeObserver(medir).observe(el); medir(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
  } else {
    window.addEventListener('resize', medir);
    document.addEventListener('DOMContentLoaded', medir);
  }
})();
