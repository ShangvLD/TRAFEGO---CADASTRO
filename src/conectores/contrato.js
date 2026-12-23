/* ============================================================================
   Contrato de conector (P3.D) — como o Portal fala com um sistema de destino.

   REGRA QUE ORGANIZA ESTE ARQUIVO: o conector não decide NADA sobre o cadastro.
   Ele traduz. Quem decide se o cadastro vai, quando vai e em que modo é a
   configuração (config/destinos.json) mais a pessoa que autoriza. Um conector
   que decide sozinho é um robô, e robô não foi autorizado aqui.

   São seis verbos, e nenhum deles é "mandar e torcer":

     descrever()        quem sou, que versão de mapa uso, o que sei fazer
     mapear(payload)    canônico -> campos do destino, dizendo o que FALTA
     validar(payload)   dá para digitar isto lá? (sem rede)
     executar(...)      faz. No modo assistido, "fazer" é montar a ficha.
     consultarStatus()  o que o destino diz hoje sobre este cadastro
     reconciliar()      o que o destino tem e o portal não sabe

   NENHUM conector desta rodada abre rede. O único real é o manual-assistido,
   e "assistido" quer dizer exatamente isto: uma pessoa digita no sistema de
   destino e marca o que fez. Os stubs recusam `executar` com uma mensagem que
   diz por quê. Isso é de propósito: um stub que finge sucesso é pior que um
   stub que falha, porque o erro só aparece no dia da virada.

   LGPD: `mapear` devolve valor de campo — inclusive CPF, que o cadastrador
   PRECISA ver para digitar. Nada disso vai para log: as funções deste arquivo
   não imprimem valor nenhum, e `resumoParaLog()` existe para quando for preciso
   registrar que algo aconteceu sem registrar o quê.
   ========================================================================== */

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const MODOS = ['desligado', 'assistido', 'automatico_com_aprovacao', 'automatico'];
const SITUACOES = ['nao_aplicavel', 'pendente', 'em_andamento', 'cadastrado', 'erro', 'rejeitado'];

/* ------------------------------ configuração ----------------------------- */

let cacheDestinos = null;
function lerJson(relativo) {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, relativo), 'utf8'));
}

/** config/destinos.json, lido uma vez. `recarregar()` para os testes. */
function destinos() {
  if (!cacheDestinos) cacheDestinos = lerJson('config/destinos.json');
  return cacheDestinos;
}
function recarregar() {
  cacheDestinos = null;
  cacheMapas.clear();
}

const cacheMapas = new Map();
function mapaDe(destino) {
  if (!cacheMapas.has(destino)) {
    const cfg = destinos().destinos[destino];
    if (!cfg) throw new Error(`destino desconhecido: ${destino}`);
    cacheMapas.set(destino, lerJson(cfg.mapa));
  }
  return cacheMapas.get(destino);
}

/**
 * Quais destinos se aplicam a este cadastro.
 *
 * Devolve TODOS os destinos configurados, cada um com `aplica` true/false e o
 * motivo. Devolver só os que se aplicam esconderia a informação mais útil:
 * "a BRK não entra porque é terceiro" é resposta; sumir com a BRK não é.
 */
function destinosPara({ tipo, vinculo, clientes = [] } = {}) {
  const cfg = destinos().destinos;
  const nomes = Object.keys(cfg);
  const alvos = (clientes || []).map((c) => String(c).trim().toUpperCase());

  return nomes.map((nome) => {
    const d = cfg[nome];
    const regra = d.aplica_se || {};
    let aplica = true;
    let motivo = null;

    if (d.modo === 'desligado') {
      aplica = false;
      motivo = 'destino desligado na configuração';
    } else if (regra.tipo && tipo && !regra.tipo.includes(tipo)) {
      aplica = false;
      motivo = `não se aplica ao tipo "${tipo}"`;
    } else if (regra.vinculo && vinculo && !regra.vinculo.includes(vinculo)) {
      aplica = false;
      motivo = `não se aplica ao vínculo "${vinculo}"`;
    } else if (regra.clientes && regra.clientes.length && !regra.clientes.some((c) => alvos.includes(c))) {
      aplica = false;
      motivo = `nenhum cliente deste cadastro usa ${d.rotulo}`;
    }

    return {
      destino: nome,
      rotulo: d.rotulo,
      modo: d.modo,
      obrigatorio: !!d.obrigatorio,
      aplica,
      motivo,
      // "não se aplica" e "ainda não foi feito" são coisas diferentes. Sem essa
      // distinção o total de destinos nunca fecha.
      situacaoInicial: aplica ? 'pendente' : 'nao_aplicavel',
    };
  });
}

/* --------------------------- leitura do canônico -------------------------- */

/**
 * Lê um caminho do payload canônico. Entende `veiculo.x`, que não existe no
 * canônico: o canônico tem uma LISTA de veículos, e a ficha do destino é por
 * veículo. O conector resolve isso passando `ctx.veiculo`.
 */
function ler(payload, caminho, ctx = {}) {
  if (!caminho) return null;
  if (caminho.startsWith('veiculo.')) {
    const v = ctx.veiculo || null;
    return v ? v[caminho.slice('veiculo.'.length)] ?? null : null;
  }
  return caminho.split('.').reduce((o, parte) => (o && o[parte] !== undefined ? o[parte] : null), payload);
}

/** Constante do destino, podendo depender do vínculo. */
function constante(linha, payload) {
  if (linha.valor !== 'por_vinculo') return linha.valor;
  const tabela = linha.tabela || {};
  const v = payload && payload.vinculo;
  // Vínculo fora da tabela não vira chute: vira lacuna declarada.
  return v && tabela[v] !== undefined ? tabela[v] : null;
}

/**
 * Canônico -> campos de um cadastro do destino.
 *
 * Devolve `campos` (na ordem da tela) e três listas que são o ponto deste
 * módulo inteiro:
 *   faltando  o destino exige e não temos o valor  -> trava
 *   lacunas   o destino pede e a origem não tem o campo -> alguém busca à mão
 *   confirmar o campo é leitura minha da tela, não regra escrita
 */
function mapear(destino, cadastro, payload, ctx = {}) {
  const mapa = mapaDe(destino);
  const linhas = (mapa.cadastros || {})[cadastro];
  if (!linhas) throw new Error(`mapa de ${destino} não tem o cadastro "${cadastro}"`);

  const campos = [];
  const faltando = [];
  const lacunas = [];
  const confirmar = [];

  for (const linha of linhas) {
    const temConstante = Object.prototype.hasOwnProperty.call(linha, 'valor');
    const valor = temConstante ? constante(linha, payload) : ler(payload, linha.origem, ctx);
    const vazio = valor === null || valor === undefined || String(valor).trim() === '';

    if (linha.falta || (linha.falta_se_vazio && vazio)) {
      lacunas.push({ campo: linha.campo, de_onde: linha.de_onde || null });
    }
    if (linha.exige && vazio) faltando.push(linha.campo);
    if (linha.a_confirmar) confirmar.push(linha.campo);

    campos.push({
      campo: linha.campo,
      valor: vazio ? null : String(valor),
      // De onde saiu: o cadastrador precisa saber se o valor veio do pedido ou
      // é constante do sistema, porque a conferência é diferente.
      fonte: temConstante ? 'constante' : 'pedido',
      exige: !!linha.exige,
      nota: linha.nota || null,
    });
  }

  return { destino, cadastro, versao_mapa: mapa.versao, campos, faltando, lacunas, confirmar };
}

/** Quais cadastros do destino este payload gera (motorista, veículo por placa, parceiro). */
function cadastrosDe(destino, payload) {
  const mapa = mapaDe(destino);
  const tem = (nome) => !!(mapa.cadastros || {})[nome];
  const saida = [];

  if (tem('motorista') && payload.condutor && payload.condutor.cpf) {
    saida.push({ cadastro: 'motorista', ctx: {} });
  }
  for (const v of payload.veiculos || []) {
    if (tem('veiculo')) saida.push({ cadastro: 'veiculo', ctx: { veiculo: v }, rotulo: `${v.papel} ${v.placa}` });
  }
  if (tem('parceiro') && payload.proprietario && payload.proprietario.documento) {
    saida.push({ cadastro: 'parceiro', ctx: {} });
  }
  return saida;
}

/* ------------------------------ idempotência ------------------------------ */

/**
 * Chave de envio: (módulo, solicitação, destino, versão do mapa).
 *
 * Mudou o mapa, é envio novo e legítimo. Não mudou, é a mesma coisa de novo e
 * a outbox recusa. Não entra dado pessoal na chave — ela aparece em log.
 */
function chaveDeEnvio({ modulo, solicitacaoId, destino, versaoMapa }) {
  return `${modulo}:${solicitacaoId}:${destino}:v${versaoMapa}`;
}

/** Espera antes da próxima tentativa: 1, 2, 4, 8… minutos, teto de 60. */
function esperaDeRetentativa(tentativa) {
  const minutos = Math.min(60, Math.pow(2, Math.max(0, tentativa - 1)));
  return minutos * 60 * 1000;
}

/* -------------------------------- contrato -------------------------------- */

const VERBOS = ['descrever', 'mapear', 'validar', 'executar', 'consultarStatus', 'reconciliar'];

/** Um conector cumpre o contrato? Usado pelo teste e por quem escrever o próximo. */
function conferirContrato(conector) {
  const faltam = VERBOS.filter((v) => typeof (conector || {})[v] !== 'function');
  const d = conector && typeof conector.descrever === 'function' ? conector.descrever() : null;
  const erros = [];
  if (faltam.length) erros.push(`faltam os verbos: ${faltam.join(', ')}`);
  if (d && !MODOS.includes(d.modo)) erros.push(`modo inválido: ${d && d.modo}`);
  if (d && !d.destino) erros.push('descrever() não diz o destino');
  return { ok: erros.length === 0, erros };
}

/** Linha de log sem nenhum valor de campo. */
function resumoParaLog(resultado) {
  return {
    destino: resultado.destino,
    cadastro: resultado.cadastro,
    versao_mapa: resultado.versao_mapa,
    campos: (resultado.campos || []).length,
    faltando: (resultado.faltando || []).length,
    lacunas: (resultado.lacunas || []).length,
  };
}

/**
 * Mensagem de erro sem dado pessoal, para gravar em `execucao_destino.erro`.
 * Corta o que parece CPF, CNPJ, placa, telefone ou e-mail.
 */
function sanitizarErro(e) {
  const bruto = String((e && e.message) || e || '').slice(0, 300);
  return bruto
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]')
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]')
    .replace(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/gi, '[placa]')
    .replace(/\b\d{10,11}\b/g, '[numero]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]');
}

module.exports = {
  MODOS,
  SITUACOES,
  VERBOS,
  destinos,
  recarregar,
  mapaDe,
  destinosPara,
  mapear,
  cadastrosDe,
  chaveDeEnvio,
  esperaDeRetentativa,
  conferirContrato,
  resumoParaLog,
  sanitizarErro,
};
