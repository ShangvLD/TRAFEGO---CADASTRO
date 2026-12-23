/* ============================================================================
   Contrato de extrator (P3.F) — ler campo de documento anexado.

   A REGRA QUE MANDA EM TUDO AQUI: campo extraído é SUGESTÃO, nunca verdade.
   Ele chega destacado, com a confiança e a origem, e só vira dado do cadastro
   quando uma pessoa confirma. Um extrator que preenche sozinho transforma erro
   de leitura em cadastro errado no Datapar — e ninguém descobre, porque o campo
   parece preenchido por gente.

   Nesta rodada NÃO há OCR e não há extrator real. O que existe é o encaixe: o
   contrato e um fake, para a tela de confirmação poder ser construída e testada
   antes de existir leitura de verdade.

   LGPD: a sugestão vive na resposta e na tela. Não vai para log, não é gravada
   em tabela própria, e some quando a pessoa confirma ou descarta.
   ========================================================================== */

const VERBOS = ['descrever', 'extrair'];

/** Documentos de onde faz sentido extrair, e os campos que cada um tem. */
const DOCUMENTOS = {
  CRLV: ['placa', 'renavam', 'chassi', 'marca_modelo', 'ano', 'eixos', 'tara', 'lotacao', 'municipio', 'uf', 'combustivel'],
  CNH: ['condutor_nome', 'condutor_cpf', 'cnh_numero', 'cnh_categoria', 'cnh_validade', 'cnh_primeira_habilitacao'],
  ANTT: ['antt', 'proprietario_nome', 'proprietario_documento'],
};

/** Abaixo disto a sugestão aparece, mas marcada como incerta e nunca pré-marcada. */
const CONFIANCA_MINIMA = 0.75;

/**
 * Embrulha o que um extrator devolveu na forma que a tela espera.
 * Nenhum campo vem "aceito": `confirmado` começa sempre falso.
 */
function comoSugestao(campos = [], { documento, arquivo } = {}) {
  return (campos || []).map((c) => ({
    campo: c.campo,
    valor: c.valor === undefined ? null : c.valor,
    confianca: typeof c.confianca === 'number' ? c.confianca : 0,
    incerta: !(typeof c.confianca === 'number' && c.confianca >= CONFIANCA_MINIMA),
    documento: documento || null,
    // Só o tipo do documento e um apelido do arquivo: nunca o caminho, que
    // hoje ainda carrega nome e CPF (ver P1.4).
    de: arquivo ? String(arquivo).split(/[\\/]/).pop() : null,
    confirmado: false,
    origem: 'extrator',
  }));
}

/** Um extrator cumpre o contrato? */
function conferirContrato(extrator) {
  const faltam = VERBOS.filter((v) => typeof (extrator || {})[v] !== 'function');
  const d = extrator && typeof extrator.descrever === 'function' ? extrator.descrever() : null;
  const erros = [];
  if (faltam.length) erros.push(`faltam os verbos: ${faltam.join(', ')}`);
  if (d && d.aplicaSozinho) erros.push('extrator não pode aplicar sozinho: sugestão sempre passa por confirmação');
  return { ok: erros.length === 0, erros };
}

/**
 * Aplica ao payload canônico SÓ o que a pessoa confirmou.
 * Devolve também o que foi ignorado, para a tela poder dizer o que não entrou.
 */
function aplicarConfirmadas(entrada = {}, sugestoes = []) {
  const saida = { ...entrada };
  const aplicadas = [];
  const ignoradas = [];
  for (const s of sugestoes) {
    if (s.confirmado && s.valor !== null && s.valor !== undefined && String(s.valor).trim() !== '') {
      saida[s.campo] = s.valor;
      aplicadas.push(s.campo);
    } else {
      ignoradas.push(s.campo);
    }
  }
  return { entrada: saida, aplicadas, ignoradas };
}

module.exports = { VERBOS, DOCUMENTOS, CONFIANCA_MINIMA, comoSugestao, conferirContrato, aplicarConfirmadas };
