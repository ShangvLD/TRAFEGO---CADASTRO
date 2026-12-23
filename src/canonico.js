/* ============================================================================
   Modelo canônico da solicitação (P2.A)

   UMA FORMA SÓ, com os nomes da JOMED — não os do Datapar nem os de
   gerenciadora. É a camada que esconde o fato estruturante levantado na
   auditoria: o terceiro grava em tabelas tipadas e o agregado/candidato num
   JSON `dados`. Quem consome (tela, conector do P3, memória de cadastro do P5,
   API do P4) fala com esta forma e não precisa saber de qual das três tabelas
   a resposta veio.

   O que ele faz, e só:
     montar()     -> transforma a entrada do formulário no payload canônico,
                     já normalizado (CPF só dígitos, placa maiúscula sem hífen,
                     data ISO) e carimbado com `schema_version`.
     validar()    -> devolve os erros por campo, com as MESMAS regras de
                     src/validacao.js que o front usa.
     deLinha()    -> lê o que já está gravado (as três tabelas) na forma
                     canônica, para o histórico entrar junto.

   O que ele NÃO faz: não grava, não decide, não chama ninguém. É função pura,
   e é por isso que dá para testá-lo sem banco.

   VERSÃO. `VERSAO` sobe quando a forma muda de um jeito que um leitor antigo
   não entenderia (campo que sai, significado que troca). Campo novo opcional
   não sobe versão. O número gravado é o que permite, daqui a um ano, saber se
   um campo vazio é "não preencheu" ou "não existia".
   ========================================================================== */

const v = require('./validacao');

const VERSAO = 1;

const TIPOS = ['condutor', 'cavalo', 'carreta', 'conjunto'];
const VINCULOS = ['frota', 'agregado', 'terceiro', 'candidato'];

/* -------------------------------------------------------------------------
   Normalização — a mesma em toda entrada, para o dado não depender de como a
   pessoa digitou. Sem isto, "ABC-1D23" e "abc1d23" viram dois veículos.
   ------------------------------------------------------------------------- */

const texto = (x) => {
  const t = String(x == null ? '' : x).trim().replace(/\s+/g, ' ');
  return t || null;
};
const maiusculas = (x) => (texto(x) ? texto(x).toUpperCase() : null);
const digitos = (x) => {
  const d = String(x == null ? '' : x).replace(/\D/g, '');
  return d || null;
};
const placa = (x) => (texto(x) ? v.normalizarPlaca(x) : null);
const data = (x) => {
  if (!texto(x)) return null;
  const r = v.normalizarData(x);
  return r || null;
};

/* -------------------------------------------------------------------------
   Montagem
   ------------------------------------------------------------------------- */

/**
 * @param entrada  o que veio do formulário (nomes do formulário)
 * @param ctx      { modulo, vinculo, tipo, origem, solicitante }
 */
function montar(entrada = {}, ctx = {}) {
  const e = entrada || {};

  const condutor = {
    nome: maiusculas(e.condutor_nome || e.nome),
    cpf: digitos(e.condutor_cpf || e.cpf),
    telefone: digitos(e.condutor_telefone || e.telefone),
    email: texto(e.condutor_email || e.email),
    cnh_numero: digitos(e.cnh_numero),
    cnh_categoria: maiusculas(e.cnh_categoria || e.categoria_cnh),
    cnh_validade: data(e.cnh_validade),
    pis: digitos(e.condutor_pis || e.pis),
  };

  const proprietario = {
    nome: maiusculas(e.proprietario_nome),
    documento: digitos(e.proprietario_documento || e.proprietario_cpf_cnpj),
    telefone: digitos(e.proprietario_telefone),
    // Proveniência (P5): 'espelho' quando veio da lista do Datapar pela placa,
    // 'digitado' quando a pessoa escreveu. Nasce digitado até o espelho existir.
    origem_valor: e.proprietario_origem === 'espelho' ? 'espelho' : 'digitado',
    wr_id: texto(e.proprietario_wr_id),
  };

  const veiculos = [];
  if (placa(e.placa_cavalo)) {
    veiculos.push({
      papel: 'cavalo',
      placa: placa(e.placa_cavalo),
      renavam: digitos(e.renavam_cavalo),
      chassi: maiusculas(e.chassi_cavalo),
      antt: digitos(e.antt || e.antt_cavalo),
      rastreador: texto(e.rastreador),
      rastreador_id: texto(e.rastreador_id),
      tag: texto(e.tag),
    });
  }
  if (placa(e.placa_carreta)) {
    veiculos.push({
      papel: 'carreta',
      placa: placa(e.placa_carreta),
      renavam: digitos(e.renavam_carreta),
      chassi: maiusculas(e.chassi_carreta),
      antt: digitos(e.antt_carreta),
    });
  }

  return {
    schema_version: VERSAO,
    tipo: TIPOS.includes(ctx.tipo) ? ctx.tipo : tipoDe(veiculos),
    vinculo: VINCULOS.includes(ctx.vinculo) ? ctx.vinculo : null,
    modulo: texto(ctx.modulo),
    origem: texto(ctx.origem) || 'portal',
    // O solicitante vem SEMPRE da sessão, nunca do corpo — o servidor já faz
    // isso hoje, e o canônico não pode ser a porta dos fundos disso.
    solicitante: ctx.solicitante ? { nome: texto(ctx.solicitante.nome), email: texto(ctx.solicitante.email) } : null,
    condutor,
    proprietario,
    veiculos,
    clientes: Array.isArray(e.clientes) ? e.clientes.map(maiusculas).filter(Boolean) : [],
    prioridade: texto(e.prioridade),
    observacao: texto(e.observacao || e.obs),
  };
}

/** Sem veículo é cadastro de condutor; com os dois, conjunto. */
function tipoDe(veiculos) {
  const papeis = (veiculos || []).map((x) => x.papel);
  if (papeis.includes('cavalo') && papeis.includes('carreta')) return 'conjunto';
  if (papeis.includes('cavalo')) return 'cavalo';
  if (papeis.includes('carreta')) return 'carreta';
  return 'condutor';
}

/* -------------------------------------------------------------------------
   Validação — mesmas regras do front, aplicadas no servidor
   ------------------------------------------------------------------------- */

/**
 * @param exigir  o que é obrigatório NESTE formulário. Vazio = valida só o
 *                que foi preenchido (formato), sem exigir campo.
 * @returns { ok, erros: { campo: mensagem } }
 */
function validar(payload, { exigir = [] } = {}) {
  const p = payload || {};
  const erros = {};
  const pede = (campo) => exigir.includes(campo);
  const guarda = (campo, r) => {
    if (r && !r.ok) erros[campo] = r.erro;
  };
  const c = p.condutor || {};
  const prop = p.proprietario || {};

  guarda('condutor_nome', v.validarNome(c.nome, { obrigatorio: pede('condutor_nome') }));
  guarda('condutor_cpf', v.validarCpf(c.cpf, { obrigatorio: pede('condutor_cpf') }));
  guarda('condutor_telefone', v.validarTelefone(c.telefone, { obrigatorio: pede('condutor_telefone') }));
  if (c.email || pede('condutor_email')) {
    guarda('condutor_email', v.validarEmail(c.email, { obrigatorio: pede('condutor_email') }));
  }
  guarda('cnh_numero', v.validarCnhNumero(c.cnh_numero, { obrigatorio: pede('cnh_numero') }));
  guarda('cnh_categoria', v.validarCategoriaCnh(c.cnh_categoria, { obrigatorio: pede('cnh_categoria') }));
  guarda('cnh_validade', v.validarData(c.cnh_validade, { obrigatorio: pede('cnh_validade'), rotulo: 'A validade da CNH' }));
  guarda('condutor_pis', v.validarPis(c.pis, { obrigatorio: pede('condutor_pis') }));

  guarda('proprietario_nome', v.validarNome(prop.nome, { obrigatorio: pede('proprietario_nome'), rotulo: 'O nome do proprietário' }));
  guarda('proprietario_documento', v.validarCpfOuCnpj(prop.documento, { obrigatorio: pede('proprietario_documento') }));

  (p.veiculos || []).forEach((ve) => {
    const rot = ve.papel === 'carreta' ? 'A placa da carreta' : 'A placa do cavalo';
    guarda(`placa_${ve.papel}`, v.validarPlaca(ve.placa, { obrigatorio: true, rotulo: rot }));
    guarda(`renavam_${ve.papel}`, v.validarRenavam(ve.renavam, { obrigatorio: pede(`renavam_${ve.papel}`) }));
    guarda(`chassi_${ve.papel}`, v.validarChassi(ve.chassi, { obrigatorio: pede(`chassi_${ve.papel}`) }));
    guarda(`antt_${ve.papel}`, v.validarAntt(ve.antt, { obrigatorio: pede(`antt_${ve.papel}`) }));
  });

  if (p.vinculo && !VINCULOS.includes(p.vinculo)) erros.vinculo = 'Vínculo desconhecido.';
  if (p.tipo && !TIPOS.includes(p.tipo)) erros.tipo = 'Tipo de cadastro desconhecido.';

  return { ok: Object.keys(erros).length === 0, erros };
}

/* -------------------------------------------------------------------------
   Leitura do que já está gravado
   ------------------------------------------------------------------------- */

/**
 * Lê uma linha já gravada na forma canônica, venha ela de onde vier.
 *
 * @param row     a linha (solicitacoes, solicitacoes_agregado ou _candidato)
 * @param campos  o `detalhes` já quebrado em { ROTULO: valor } (terceiro/Forms)
 *                ou o objeto `dados` (agregado/candidato)
 */
function deLinha(row = {}, campos = {}, { modulo, vinculo } = {}) {
  const c = campos || {};
  const pega = (...nomes) => {
    for (const n of nomes) {
      if (c[n] != null && String(c[n]).trim() !== '') return c[n];
    }
    return null;
  };

  const base = montar(
    {
      condutor_nome: pega('CONDUTOR', 'NOME', 'condutor_nome', 'nome'),
      condutor_cpf: pega('CPF', 'CPF DO CONDUTOR', 'condutor_cpf', 'cpf'),
      condutor_telefone: pega('TELEFONE', 'condutor_telefone', 'telefone'),
      condutor_email: pega('E-MAIL', 'EMAIL', 'condutor_email', 'email'),
      cnh_numero: pega('CNH', 'NUMERO CNH', 'cnh_numero'),
      cnh_categoria: pega('CATEGORIA CNH', 'CATEGORIA DA CNH', 'cnh_categoria'),
      cnh_validade: pega('VALIDADE CNH', 'VALIDADE DA CNH', 'cnh_validade'),
      proprietario_nome: pega('PROPRIETÁRIO', 'PROPRIETARIO', 'proprietario_nome'),
      proprietario_documento: pega('CPF/CNPJ PROPRIETÁRIO', 'CNPJ', 'proprietario_documento'),
      placa_cavalo: pega('PLACA CAVALO', 'placa_cavalo'),
      placa_carreta: pega('PLACA CARRETA', 'placa_carreta'),
      observacao: pega('OBS', 'OBSERVAÇÃO', 'observacao'),
    },
    { modulo: modulo || row.modulo, vinculo, origem: row.origem }
  );

  return {
    ...base,
    // A versão GRAVADA manda: ler uma resposta antiga com o número de hoje
    // seria dizer que ela foi preenchida num formulário que não existia.
    schema_version: row.schema_version != null ? Number(row.schema_version) : null,
    id: row.id != null ? Number(row.id) : null,
    estado: row.estado || null,
    criado_em: row.criado_em || null,
  };
}

module.exports = { VERSAO, TIPOS, VINCULOS, montar, validar, deLinha, tipoDe };
