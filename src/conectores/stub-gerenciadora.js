/* ============================================================================
   Stub de gerenciadora (BRK e OpenTech) — atrás de flag, DESLIGADO.

   A BRK tem SOAP e o portal já consulta validade por lá (src/pesquisa-brk.js).
   CADASTRAR, porém, é outra coisa, e não foi autorizado: nenhuma chamada sai
   daqui. A OpenTech está desligada por decisão do Victor (22/12).

   `executar` só passa quando TRÊS coisas forem verdade ao mesmo tempo:
     1. o destino não está 'desligado' em config/destinos.json;
     2. a variável de ambiente de liberação está ligada;
     3. quem chamou passou `autorizadoPor`.
   Qualquer uma faltando, recusa. Três travas porque uma só se esquece ligada.
   ========================================================================== */

const contrato = require('./contrato');

function cfgDe(destino) {
  const c = contrato.destinos().destinos[destino];
  if (!c) throw new Error(`destino desconhecido: ${destino}`);
  return c;
}

function descrever(destino = 'brk') {
  const c = cfgDe(destino);
  return {
    destino,
    rotulo: c.rotulo,
    modo: c.modo,
    versao: contrato.mapaDe(destino).versao,
    abreRede: false,
    sabe: ['mapear', 'validar'],
    naoSabe: ['executar'],
    porQueNaoExecuta:
      'cadastro em gerenciadora não foi autorizado. A consulta de validade da BRK que já existe ' +
      'continua em src/pesquisa-brk.js e não passa por aqui.',
  };
}

const mapear = (destino, cadastro, payload, ctx) => contrato.mapear(destino, cadastro, payload, ctx);

function validar(destino, payload) {
  return require('./manual-assistido').validar(destino, payload);
}

function liberado(destino) {
  const c = cfgDe(destino);
  if (c.modo === 'desligado') return { ok: false, motivo: `destino ${destino} desligado na configuração` };
  if (process.env.CONECTOR_GERENCIADORA_LIGADO !== '1') {
    return { ok: false, motivo: 'liberação de ambiente ausente' };
  }
  return { ok: true };
}

function executar(destino, payload, { autorizadoPor } = {}) {
  const l = liberado(destino);
  if (!l.ok) throw new Error(`${descrever(destino).porQueNaoExecuta} (${l.motivo})`);
  if (!autorizadoPor) throw new Error('execução em gerenciadora exige autorização nominal');
  throw new Error('nenhum envio real foi construído nesta rodada');
}

function consultarStatus() {
  return { ok: false, situacao: null, motivo: 'consulta de cadastro em gerenciadora não construída' };
}

function reconciliar(args) {
  return require('./manual-assistido').reconciliar(args);
}

module.exports = { descrever, mapear, validar, executar, consultarStatus, reconciliar, liberado };
