/* ============================================================================
   Stub do Datapar — descreve e mapeia, NÃO executa.

   POR QUE UM STUB QUE FALHA. A tentação é escrever um conector que finge
   sucesso para "o fluxo ficar completo". Isso é pior que não ter nada: o erro
   só aparece no dia da virada, com cadastro real, e ninguém sabe se o que
   passou passou mesmo. Este stub cumpre o contrato inteiro e recusa `executar`
   com uma frase que diz o que falta — que é a verdade de hoje: não se sabe
   COMO o Datapar recebe dados.

   O que ele serve: validar o mapa, montar a prévia dos campos e deixar o
   encaixe pronto para o dia em que houver caminho de entrada.
   ========================================================================== */

const contrato = require('./contrato');

function descrever() {
  return {
    destino: 'datapar',
    rotulo: 'Datapar / Rodopar',
    modo: 'assistido',
    versao: contrato.mapaDe('datapar').versao,
    abreRede: false,
    sabe: ['mapear', 'validar'],
    naoSabe: ['executar'],
    porQueNaoExecuta:
      'não existe caminho de entrada documentado no Datapar (API, importação em lote ou outro). ' +
      'Enquanto não houver, o caminho real é o conector manual assistido.',
  };
}

const mapear = (cadastro, payload, ctx) => contrato.mapear('datapar', cadastro, payload, ctx);

function validar(payload) {
  return require('./manual-assistido').validar('datapar', payload);
}

function executar() {
  throw new Error(descrever().porQueNaoExecuta);
}

function consultarStatus() {
  return { ok: false, situacao: null, motivo: 'sem caminho de leitura no Datapar' };
}

function reconciliar(args) {
  return require('./manual-assistido').reconciliar(args);
}

module.exports = { descrever, mapear, validar, executar, consultarStatus, reconciliar };
