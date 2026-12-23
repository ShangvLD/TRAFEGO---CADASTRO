/* ============================================================================
   P5.7 — De-para das grafias de proprietário já recebidas

   SOMENTE LEITURA. Não altera uma linha sequer. Agrupa, pela normalização do
   P5, as grafias que já entraram no campo "proprietário" das solicitações e
   escreve um relatório para o cadastrador revisar à mão.

   POR QUE NÃO CORRIGE SOZINHO. Duas grafias que normalizam igual quase sempre
   são a mesma empresa — mas "quase sempre" não é critério para reescrever o
   cadastro de ninguém. O trabalho deste script é mostrar o estrago e propor o
   agrupamento; quem decide é gente. O que de fato estanca a bagunça é o
   formulário nativo passar a oferecer o nome vindo do espelho (P5.0), e isso
   não depende de corrigir o passado.

   CONFERÊNCIA CONTRA O ESPELHO. Quando `veiculos_wr` existe, cada grupo é
   confrontado com o proprietário que o espelho atribui às placas citadas na
   mesma solicitação. Aí o de-para deixa de ser palpite e vira casamento: a
   placa diz quem é o dono.

   O RELATÓRIO É REDIGIDO. Razão social precisa aparecer para o de-para servir
   de alguma coisa, mas o campo recebeu, na prática, telefone e CNPJ colados ao
   nome. Tudo que parecer documento ou telefone sai mascarado — ver `redigir`.

   Uso:  node scripts/propostas/variantes-proprietario.js [saida.md]
   Padrão: docs/portal-cadastro/DE-PARA-PROPRIETARIOS.md
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const db = require('../../src/db');
const { normalizarNome } = require('../../src/memoria/fontes');

const SAIDA =
  process.argv[2] ||
  path.join(__dirname, '..', '..', 'docs', 'portal-cadastro', 'DE-PARA-PROPRIETARIOS.md');

/** Rótulos pelos quais o proprietário aparece no texto livre do Forms. */
const ROTULOS = [
  'proprietario',
  'proprietário',
  'nome do proprietario',
  'nome do proprietário',
  'proprietario do veiculo',
  'proprietário do veículo',
];

/** Mascara o que não é nome: CPF, CNPJ e telefone digitados dentro do campo. */
function redigir(texto) {
  return String(texto || '')
    .replace(/\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-\s]?\d{2}/g, '[cnpj]')
    .replace(/\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}/g, '[cpf]')
    .replace(/\(?\d{2}\)?[\s-]?9?\d{4}[-\s]?\d{4}/g, '[telefone]')
    .replace(/\d{8,}/g, '[numero]');
}

/**
 * A chave do agrupamento.
 *
 * É a normalização do P5 com um passo a mais: documentos e telefones digitados
 * dentro do campo saem antes de comparar. "FULANO LTDA" e
 * "FULANO LTDA 11.222.333/0001-81" são a mesma empresa com um CNPJ colado;
 * sem este passo, viram dois proprietários e o de-para perde justamente os
 * casos que mais precisam de revisão.
 */
function chaveDeGrupo(valor) {
  const semDocumento = String(valor || '')
    .replace(/\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-\s]?\d{2}/g, ' ')
    .replace(/\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}/g, ' ')
    .replace(/\(?\d{2}\)?[\s-]?9?\d{4}[-\s]?\d{4}/g, ' ')
    .replace(/\d{6,}/g, ' ');
  return normalizarNome(semDocumento);
}

/** Extrai o valor do campo proprietário de um bloco de texto livre. */
function proprietarioDoTexto(detalhes) {
  const linhas = String(detalhes || '').split(/\r?\n/);
  for (const linha of linhas) {
    const corte = linha.indexOf(':');
    if (corte < 1) continue;
    const rotulo = normalizarNome(linha.slice(0, corte)).toLowerCase();
    if (!ROTULOS.some((r) => rotulo === normalizarNome(r).toLowerCase())) continue;
    const valor = linha.slice(corte + 1).trim();
    if (valor) return valor;
  }
  return null;
}

/** Placas citadas na mesma solicitação, para conferir contra o espelho. */
function placasDoTexto(detalhes) {
  const achadas = String(detalhes || '')
    .toUpperCase()
    .match(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/g);
  return [...new Set((achadas || []).map((p) => p.replace(/[^A-Z0-9]/g, '')))];
}

async function tabelaExiste(nome) {
  const r = await db
    .prepare(
      "SELECT 1 AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ?"
    )
    .get(nome);
  return !!r;
}

async function main() {
  const linhas = await db
    .prepare('SELECT id, detalhes FROM solicitacoes WHERE coalesce(detalhes, \'\') <> \'\'')
    .all();

  // grupo normalizado -> { grafias: Map(grafia -> n), placas: Set, total }
  const grupos = new Map();
  let comProprietario = 0;

  for (const l of linhas) {
    const valor = proprietarioDoTexto(l.detalhes);
    if (!valor) continue;
    comProprietario += 1;

    const chave = chaveDeGrupo(valor);
    if (!chave) continue;
    if (!grupos.has(chave)) grupos.set(chave, { grafias: new Map(), placas: new Set(), total: 0 });
    const g = grupos.get(chave);
    g.total += 1;
    g.grafias.set(valor, (g.grafias.get(valor) || 0) + 1);
    for (const p of placasDoTexto(l.detalhes)) g.placas.add(p);
  }

  // Conferência contra o espelho de veículos, quando ele existir.
  const temEspelho = await tabelaExiste('veiculos_wr');
  const donoDaPlaca = new Map();
  if (temEspelho) {
    const todas = [...new Set([...grupos.values()].flatMap((g) => [...g.placas]))];
    for (let i = 0; i < todas.length; i += 500) {
      const lote = todas.slice(i, i + 500);
      const marcas = lote.map(() => '?').join(', ');
      const r = await db
        .prepare(`SELECT placa, proprietario FROM veiculos_wr WHERE placa IN (${marcas})`)
        .all(...lote);
      for (const linha of r) donoDaPlaca.set(linha.placa, linha.proprietario);
    }
  }

  const ordenados = [...grupos.entries()].sort((a, b) => {
    const dif = b[1].grafias.size - a[1].grafias.size;
    return dif !== 0 ? dif : b[1].total - a[1].total;
  });

  const multiplas = ordenados.filter(([, g]) => g.grafias.size > 1);
  const totalGrafias = ordenados.reduce((s, [, g]) => s + g.grafias.size, 0);

  const hoje = new Date().toISOString().slice(0, 10);
  const out = [];
  out.push('# De-para das grafias de proprietário');
  out.push('');
  out.push(`Gerado em **${hoje}** por \`scripts/propostas/variantes-proprietario.js\`.`);
  out.push('**Somente leitura: nada foi corrigido.** Este arquivo é material de revisão.');
  out.push('');
  out.push('Documentos e telefones digitados dentro do campo aparecem mascarados.');
  out.push('');
  out.push('## Números');
  out.push('');
  out.push(`- Solicitações com texto: **${linhas.length}**`);
  out.push(`- Com campo de proprietário preenchido: **${comProprietario}**`);
  out.push(`- Grafias distintas: **${totalGrafias}**`);
  out.push(`- Proprietários depois de agrupar: **${ordenados.length}**`);
  out.push(`- Grupos com mais de uma grafia: **${multiplas.length}**`);
  out.push(
    `- Conferência contra o espelho de veículos: **${temEspelho ? 'disponível' : 'indisponível (tabela veiculos_wr ausente)'}**`
  );
  out.push('');

  if (!multiplas.length) {
    out.push('Nenhum grupo com mais de uma grafia. Nada a revisar.');
  } else {
    out.push('## Grupos a revisar');
    out.push('');
    out.push('A grafia mais frequente vem primeiro; é a candidata a forma canônica.');
    out.push('A coluna "espelho" só é preenchida quando a placa citada na mesma');
    out.push('solicitação permite confirmar quem é o dono no Datapar.');
    out.push('');
    for (const [, g] of multiplas) {
      const grafias = [...g.grafias.entries()].sort((a, b) => b[1] - a[1]);
      const doEspelho = [
        ...new Set([...g.placas].map((p) => donoDaPlaca.get(p)).filter(Boolean)),
      ];
      out.push(`### ${redigir(grafias[0][0])}`);
      out.push('');
      out.push('| grafia encontrada | vezes |');
      out.push('|---|---:|');
      for (const [grafia, n] of grafias) out.push(`| ${redigir(grafia)} | ${n} |`);
      out.push('');
      if (doEspelho.length === 1) {
        out.push(`**Espelho:** as placas citadas apontam para \`${redigir(doEspelho[0])}\`.`);
      } else if (doEspelho.length > 1) {
        out.push(
          `**Espelho:** as placas citadas apontam para ${doEspelho.length} proprietários diferentes — ` +
            'o grupo pode estar juntando empresas distintas. Revisar com atenção.'
        );
      } else if (temEspelho) {
        out.push('**Espelho:** nenhuma das placas citadas está no espelho.');
      }
      out.push('');
    }
  }

  fs.writeFileSync(SAIDA, out.join('\n'), 'utf8');

  // No console, só contagem. O relatório tem os nomes; o log não precisa.
  console.log(`solicitações com texto: ${linhas.length}`);
  console.log(`com proprietário preenchido: ${comProprietario}`);
  console.log(`grafias distintas: ${totalGrafias} -> ${ordenados.length} proprietários`);
  console.log(`grupos com mais de uma grafia: ${multiplas.length}`);
  console.log(`espelho de veículos: ${temEspelho ? 'conferido' : 'indisponível'}`);
  console.log(`relatório: ${SAIDA}`);
}

main()
  .then(() => db.fechar && db.fechar())
  .catch((e) => {
    console.error('FALHA:', e.message);
    process.exit(1);
  });
