/* ============================================================================
   Conector Fake — o único que "executa" nesta rodada, e só em teste.

   POR QUE. A fila (proposta 021) precisa ser testada contra as coisas que dão
   errado de verdade, não contra o caminho feliz. O Fake produz, sob comando,
   os cinco cenários que a outbox tem de aguentar:

     sucesso             devolve identificador
     erro_recuperavel    cai agora, pode dar certo na próxima (rede, timeout)
     erro_definitivo     não adianta repetir (campo inválido, regra do destino)
     lento               demora; serve para testar trava e tempo limite
     duplicado           o destino diz "já existe", com o identificador de antes

   O último é o que mais importa: sem ele, "já existe" vira erro e o cadastro
   fica eternamente na fila, quando na verdade ESTÁ FEITO.

   NUNCA abre rede. Recusa rodar fora de teste.
   ========================================================================== */

const contrato = require('./contrato');

const CENARIOS = ['sucesso', 'erro_recuperavel', 'erro_definitivo', 'lento', 'duplicado'];

function descrever() {
  return {
    destino: 'fake',
    rotulo: 'Conector de teste',
    modo: 'automatico',
    versao: '1',
    abreRede: false,
    cenarios: CENARIOS,
    sabe: CENARIOS,
    naoSabe: ['qualquer coisa de verdade'],
  };
}

function soEmTeste() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('o conector fake não roda em produção');
  }
}

const mapear = (cadastro, payload, ctx) => contrato.mapear('datapar', cadastro, payload, ctx);

function validar(payload) {
  return require('./manual-assistido').validar('datapar', payload);
}

/**
 * @param cenario  um de CENARIOS
 * @param chave    chave de idempotência (vira o identificador devolvido)
 */
async function executar(_payload, { cenario = 'sucesso', chave = 'teste', esperaMs = 0 } = {}) {
  soEmTeste();
  if (!CENARIOS.includes(cenario)) throw new Error(`cenário desconhecido: ${cenario}`);

  if (cenario === 'lento') {
    await new Promise((r) => setTimeout(r, esperaMs));
    return { ok: true, situacao: 'cadastrado', id_externo: `FAKE-${chave}`, demorou: true };
  }
  if (cenario === 'sucesso') {
    return { ok: true, situacao: 'cadastrado', id_externo: `FAKE-${chave}` };
  }
  if (cenario === 'duplicado') {
    // "Já existe" NÃO é erro: é sucesso que chegou atrasado.
    return { ok: true, situacao: 'cadastrado', id_externo: `FAKE-${chave}`, jaExistia: true };
  }
  if (cenario === 'erro_recuperavel') {
    const e = new Error('tempo esgotado falando com o destino');
    e.recuperavel = true;
    throw e;
  }
  const e = new Error('o destino recusou: campo fora do formato aceito');
  e.recuperavel = false;
  throw e;
}

function consultarStatus({ chave } = {}) {
  soEmTeste();
  return { ok: true, situacao: 'cadastrado', id_externo: `FAKE-${chave}` };
}

function reconciliar(args) {
  return require('./manual-assistido').reconciliar(args);
}

module.exports = { CENARIOS, descrever, mapear, validar, executar, consultarStatus, reconciliar };
