/* ============================================================================
   Comparação de segredos em tempo constante

   Estava só dentro do server.js, usada pelo webhook do Forms. Virou módulo
   em 21/12/2026 para a rota da carga automática usar A MESMA comparação, em
   vez de uma segunda cópia: segredo não é lugar de ter duas implementações.
   O comportamento é o de antes, letra por letra.
   ========================================================================== */

'use strict';

const crypto = require('crypto');

/**
 * Compara dois segredos sem deixar o TEMPO da comparação contar quantos
 * caracteres bateram.
 *
 * Os dois lados são reduzidos a um hash de tamanho fixo antes da comparação
 * porque timingSafeEqual exige buffers do mesmo comprimento — e o comprimento
 * do que chegou é justamente uma das coisas que não devem vazar.
 */
function segredoConfere(recebido, esperado) {
  if (typeof recebido !== 'string' || !recebido) return false;
  const digerir = (v) => crypto.createHash('sha256').update(String(v), 'utf8').digest();
  return crypto.timingSafeEqual(digerir(recebido), digerir(esperado));
}

module.exports = { segredoConfere };
