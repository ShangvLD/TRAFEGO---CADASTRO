/* ============================================================================
   cpf_hash — chave de ligação da API /api/v1 com o Painel JOMED

   A ligação lógica entre os dois lados é o CPF, mas o CPF NUNCA trafega: no fio
   e no log vai só o cpf_hash. Os dois lados calculam o MESMO hash a partir do
   MESMO CPF e do MESMO segredo (combinado fora de banda), e os hashes casam
   exatamente como o CPF cru casaria.

   Algoritmo (fixado, igual ao comentário de sql/propostas/C_03_cpf_hash.sql):
     HMAC-SHA256( chave = SEGREDO, mensagem = CPF só-dígitos com 11 posições )
     saída: hex minúsculo.

   O SEGREDO vive em env (CPF_HASH_SEGREDO), nunca no banco, nunca no corpo da
   resposta, nunca em log. Ver docs/integracoes/API-V1-SPEC.md.
   ========================================================================== */

'use strict';

const crypto = require('crypto');

/**
 * Segredo de TESTE, publicado de propósito na spec para os vetores de teste
 * serem reprodutíveis do lado do Painel. Não protege nada — só é usado sobre
 * CPFs FICTÍCIOS. O boot de produção recusa subir se o segredo real for igual
 * a este (ver exigirSegredoProducao).
 */
const SEGREDO_DE_TESTE = 'SEGREDO_DE_TESTE_NAO_USAR_EM_PRODUCAO';

/** Reduz um CPF a só os dígitos. */
function soDigitos(cpf) {
  return String(cpf == null ? '' : cpf).replace(/\D/g, '');
}

/**
 * cpf_hash = HMAC-SHA256(segredo, cpf 11 dígitos), hex minúsculo.
 * Devolve null quando o CPF não tem 11 dígitos (linha sem CPF reconhecível não
 * ganha chave falsa — fica fora da ligação, de propósito).
 */
function cpfHash(cpf, segredo) {
  if (typeof segredo !== 'string' || !segredo) {
    throw new Error('cpfHash: segredo ausente.');
  }
  const d = soDigitos(cpf);
  if (d.length !== 11) return null;
  return crypto.createHmac('sha256', segredo).update(d, 'utf8').digest('hex');
}

/**
 * Trava de boot (pedido do Victor, 23/12): a API não sobe em produção com o
 * segredo vazio nem igual ao de teste. Falha no boot com mensagem clara, em vez
 * de seguir com um padrão silencioso — segredo de exemplo que vaza para
 * produção por omissão é um clássico.
 *
 * Devolve o segredo de produção validado; lança Error caso contrário.
 */
function exigirSegredoProducao(env = process.env) {
  const s = env.CPF_HASH_SEGREDO;
  if (!s || !String(s).trim()) {
    throw new Error(
      'CPF_HASH_SEGREDO ausente: a API /api/v1 não sobe sem o segredo de produção.',
    );
  }
  if (s === SEGREDO_DE_TESTE) {
    throw new Error(
      'CPF_HASH_SEGREDO é igual ao SEGREDO_DE_TESTE: recuse subir em produção. ' +
        'Defina um segredo real, combinado fora de banda com o Painel.',
    );
  }
  return s;
}

module.exports = { cpfHash, soDigitos, exigirSegredoProducao, SEGREDO_DE_TESTE };
