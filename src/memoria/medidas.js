/* ============================================================================
   P5.8 — Medidas de sucesso da memória de cadastro

   Cinco números, e um princípio acima deles: SEM DADO NÃO É ZERO. Enquanto a
   proposta 040 não for aplicada, as colunas `origem_valor` e `wr_id` não
   existem; a medida que depende delas devolve `disponivel: false` com o
   motivo escrito, e a tela diz "ainda não dá para medir". Zero ali seria
   mentira — e mentira que se lê como fracasso do projeto.

   As medidas:

     1. GRAFIAS POR PROPRIETÁRIO. Quantos jeitos diferentes de escrever o mesmo
        proprietário existem no cadastro. É o número que deu origem ao P5 (514
        grafias para 826 respostas do Forms). Cai quando a placa passa a puxar
        o proprietário.

     2. PROPRIETÁRIO VINDO DO ESPELHO. Dos cadastros criados, quantos tiveram o
        proprietário escolhido da fonte em vez de digitado. Era 0 antes do P5,
        por construção: não havia de onde escolher.

     3. DUPLICIDADES CONFERIDAS. Quantas vezes alguém viu o aviso e seguiu
        assim mesmo, conferindo. Não é "duplicidade evitada" — isso não dá
        para contar, porque quem desiste fecha a tela e não deixa rastro. É o
        que dá para medir honestamente.

     4. RENOVAÇÕES. Quantas solicitações nasceram como renovação, e quantas
        vezes a renovação foi oferecida e recusada com motivo.

     5. FRESCOR DAS FONTES. De quando são os dados que a tela está sugerindo.
        Espelho velho sugere errado, e isso precisa aparecer antes de alguém
        reclamar que "o portal está dando nome errado".

   TUDO É LEITURA. Nenhuma consulta aqui escreve. Nenhuma devolve CPF, nome ou
   telefone: só contagens.
   ========================================================================== */

'use strict';

/** Tudo o que falhar por estrutura ausente vira isto, nunca um zero. */
function indisponivel(motivo) {
  return { disponivel: false, motivo };
}

/** Erros de "a estrutura não existe". Qualquer outro erro sobe. */
function estruturaAusente(err) {
  return err && (err.code === '42P01' || err.code === '42703');
}

async function medir(db, fn, motivoSeAusente) {
  try {
    return await fn();
  } catch (err) {
    if (estruturaAusente(err)) return indisponivel(motivoSeAusente);
    throw err;
  }
}

function criar(opcoes) {
  const { db = require('../db') } = opcoes || {};

  /* ---------------------------------------------------------------------
     1. Grafias distintas por proprietário
     ------------------------------------------------------------------- */
  async function grafias() {
    return medir(
      db,
      async () => {
        const r = await db
          .prepare(
            `SELECT COUNT(*)::int AS linhas,
                    COUNT(DISTINCT btrim(upper(nome)))::int AS grafias,
                    COUNT(DISTINCT regexp_replace(coalesce(documento, ''), '\\D', '', 'g'))
                      FILTER (WHERE coalesce(documento, '') <> '')::int AS documentos
               FROM proprietarios`
          )
          .get();
        if (!r || !r.linhas) {
          return { disponivel: true, linhas: 0, grafias: 0, documentos: 0, porDocumento: null };
        }
        return {
          disponivel: true,
          linhas: r.linhas,
          grafias: r.grafias,
          documentos: r.documentos,
          // Quantas grafias, em média, para cada documento distinto. 1,0 é o
          // alvo: um jeito de escrever por proprietário.
          porDocumento: r.documentos ? Number((r.grafias / r.documentos).toFixed(2)) : null,
        };
      },
      'A tabela de proprietários ainda não existe neste banco.'
    );
  }

  /* ---------------------------------------------------------------------
     2. Proprietário vindo do espelho (depende da proposta 040)
     ------------------------------------------------------------------- */
  async function origemDosValores() {
    return medir(
      db,
      async () => {
        const linhas = await db
          .prepare(
            `SELECT origem_valor AS origem, COUNT(*)::int AS quantos
               FROM proprietarios
              GROUP BY origem_valor`
          )
          .all();
        const porOrigem = {};
        let total = 0;
        for (const l of linhas) {
          porOrigem[l.origem || 'digitado'] = l.quantos;
          total += l.quantos;
        }
        const doEspelho = porOrigem.espelho || 0;
        return {
          disponivel: true,
          total,
          porOrigem,
          doEspelho,
          percentual: total ? Number(((doEspelho * 100) / total).toFixed(1)) : null,
        };
      },
      'A proposta 040 ainda não foi aplicada: não há coluna de origem para medir.'
    );
  }

  /* ---------------------------------------------------------------------
     3 e 4. Anotações de decisão e renovações
     ------------------------------------------------------------------- */
  async function decisoes() {
    return medir(
      db,
      async () => {
        // O tipo da anotação está no sufixo da chave de idempotência
        // ("<modulo>:<id>:<tipo>") — não há coluna própria, e criar uma só
        // para contar seria estrutura nova em produção por causa de um
        // número. `de = para` é o que distingue anotação de transição.
        const linhas = await db
          .prepare(
            `SELECT split_part(chave, ':', 3) AS tipo, COUNT(*)::int AS quantos
               FROM evento_solicitacao
              WHERE de = para AND chave IS NOT NULL
              GROUP BY split_part(chave, ':', 3)`
          )
          .all();
        const por = {};
        for (const l of linhas) if (l.tipo) por[l.tipo] = l.quantos;
        return {
          disponivel: true,
          duplicidadeConfirmada: por.duplicidade_confirmada || 0,
          renovacaoRecusada: por.renovacao_recusada || 0,
          porTipo: por,
        };
      },
      'A proposta 011 ainda não foi aplicada: não há histórico de eventos para medir.'
    );
  }

  async function renovacoes() {
    return medir(
      db,
      async () => {
        const r = await db
          .prepare(
            `SELECT COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE tipo_pesquisa = 'renovacao')::int AS renovacoes
               FROM solicitacoes`
          )
          .get();
        const total = (r && r.total) || 0;
        const renov = (r && r.renovacoes) || 0;
        return {
          disponivel: true,
          total,
          renovacoes: renov,
          percentual: total ? Number(((renov * 100) / total).toFixed(1)) : null,
        };
      },
      'A coluna de tipo de pesquisa ainda não existe neste banco.'
    );
  }

  /* ---------------------------------------------------------------------
     5. Frescor das fontes
     ------------------------------------------------------------------- */
  async function frescor(fontes) {
    if (!fontes || typeof fontes.disponibilidade !== 'function') {
      return indisponivel('A camada de fontes não foi informada.');
    }
    const d = await fontes.disponibilidade();
    return { disponivel: true, fontes: d };
  }

  /** Tudo junto, para a tela. Uma medida que falha não derruba as outras. */
  async function tudo(fontes) {
    const [g, o, dec, ren, fr] = await Promise.all([
      grafias().catch((e) => indisponivel(String(e.message || e))),
      origemDosValores().catch((e) => indisponivel(String(e.message || e))),
      decisoes().catch((e) => indisponivel(String(e.message || e))),
      renovacoes().catch((e) => indisponivel(String(e.message || e))),
      frescor(fontes).catch((e) => indisponivel(String(e.message || e))),
    ]);
    return {
      medidoEm: new Date().toISOString(),
      grafias: g,
      origemDosValores: o,
      decisoes: dec,
      renovacoes: ren,
      frescor: fr,
    };
  }

  return { tudo, grafias, origemDosValores, decisoes, renovacoes, frescor };
}

module.exports = { criar, indisponivel };
