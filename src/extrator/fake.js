/* ============================================================================
   Extrator fake — devolve sugestões combinadas, sem ler arquivo nenhum.

   Serve para construir e testar a tela de confirmação antes de existir leitura
   real. Não abre arquivo, não faz OCR, não chama serviço. O que ele devolve é
   o que o chamador mandou devolver, mais um caso de confiança baixa, porque a
   tela precisa mostrar o campo incerto diferente do campo seguro.
   ========================================================================== */

const contrato = require('./contrato');

function descrever() {
  return {
    extrator: 'fake',
    rotulo: 'Extrator de teste',
    leArquivo: false,
    ocr: false,
    aplicaSozinho: false,
    documentos: Object.keys(contrato.DOCUMENTOS),
  };
}

/**
 * @param documento  CRLV | CNH | ANTT
 * @param combinado  { campo: valor } — o que fingir que leu
 * @param incertos   campos que voltam com confiança baixa
 */
function extrair({ documento, arquivo, combinado = {}, incertos = [] } = {}) {
  const conhecidos = contrato.DOCUMENTOS[documento];
  if (!conhecidos) {
    return { ok: false, motivo: `documento sem extração definida: ${documento}`, sugestoes: [] };
  }
  const campos = Object.keys(combinado)
    .filter((c) => conhecidos.includes(c))
    .map((c) => ({ campo: c, valor: combinado[c], confianca: incertos.includes(c) ? 0.4 : 0.95 }));

  const foraDoDocumento = Object.keys(combinado).filter((c) => !conhecidos.includes(c));
  return {
    ok: true,
    sugestoes: contrato.comoSugestao(campos, { documento, arquivo }),
    // Pedir campo que o documento não tem é erro de quem chamou, e some calado
    // se ninguém disser. Aqui diz.
    ignorados: foraDoDocumento,
  };
}

module.exports = { descrever, extrair };
