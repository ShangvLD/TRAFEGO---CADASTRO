/* ============================================================================
   Camada de acesso às solicitações de cadastro

   Concentra as consultas da tabela "solicitacoes". Enquanto a integração com
   o Microsoft Forms (Fase 4) não existe, os dados vêm do seed de exemplo.
   ========================================================================== */

const crypto = require('crypto');
const db = require('./db');
const fluxo = require('./fluxo');
const pesquisas = require('./pesquisas');
const validacao = require('./validacao');

// ---------------------------------------------------------------------------
// Anexos
//
// Cada solicitação pode ter vários documentos (o Microsoft Forms permite mais
// de um upload). Guardamos uma lista [{ nome, url }] em JSON na coluna "anexos".
// A entrada pode chegar de várias formas (link único, texto, ou o JSON que o
// Power Automate manda do campo de upload do Forms), então normalizamos tudo.
// ---------------------------------------------------------------------------

/** Extrai um nome de arquivo amigável de uma URL (ou "Documento"). */
function nomeDeUrl(url) {
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    return base || 'Documento';
  } catch {
    return 'Documento';
  }
}

/** Converte um item (string ou objeto do Forms) em { nome, url }. */
function itemParaAnexo(item) {
  if (item == null) return null;

  if (typeof item === 'string') {
    const s = item.trim();
    if (!s) return null;
    const ehUrl = /^https?:\/\//i.test(s);
    return ehUrl ? { nome: nomeDeUrl(s), url: s } : { nome: s, url: null };
  }

  if (typeof item === 'object') {
    // O Forms/Power Automate usa "name" e "link".
    const url = item.link || item.url || item.href || null;
    const nome = item.name || item.nome || item.fileName || (url ? nomeDeUrl(url) : null) || 'Documento';
    if (!url && !item.name && !item.nome && !item.fileName) return null;
    return { nome, url: url || null };
  }

  return null;
}

/** Normaliza qualquer entrada de anexo em uma lista [{ nome, url }]. */
function normalizarAnexos(entrada) {
  if (entrada == null) return [];

  if (Array.isArray(entrada)) {
    return entrada.map(itemParaAnexo).filter(Boolean);
  }

  if (typeof entrada === 'object') {
    const a = itemParaAnexo(entrada);
    return a ? [a] : [];
  }

  const txt = String(entrada).trim();
  if (!txt) return [];

  // Pode vir como JSON (o campo de upload do Forms serializa assim).
  if (txt[0] === '[' || txt[0] === '{') {
    try {
      return normalizarAnexos(JSON.parse(txt));
    } catch {
      /* não era JSON — segue como texto */
    }
  }

  // Vários links separados por quebra de linha ou ";".
  return txt
    .split(/[\n;]+/)
    .map((p) => itemParaAnexo(p))
    .filter(Boolean);
}

/**
 * Acrescenta o campo "anexos" (array) a uma linha do banco, para o front não
 * precisar interpretar. Usa a coluna nova "anexos" (JSON) e, se estiver vazia
 * (linhas antigas), cai para a coluna antiga "anexo".
 */
// ---------------------------------------------------------------------------
// Clientes / operações e decisão por cliente
//
// O "assunto" traz vários clientes separados por "|" (um por pesquisa do
// Forms). Cada um pode ser aprovado/reprovado separadamente; guardamos isso
// na coluna "decisoes" (JSON): { "<cliente>": { status, obs, por, em } }.
// ---------------------------------------------------------------------------

/** Extrai a lista de clientes do assunto (sem vazios, sem repetir). */
function parseClientes(assunto) {
  const vistos = new Set();
  const lista = [];
  for (const parte of String(assunto || '').split('|')) {
    const nome = parte.trim();
    if (!nome) continue;
    const chave = nome.toUpperCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    lista.push(nome);
  }
  return lista;
}

/** Lê o JSON de decisões de uma linha (objeto vazio se não houver). */
function parseDecisoes(row) {
  if (!row || !row.decisoes) return {};
  try {
    const d = JSON.parse(row.decisoes);
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

/**
 * Status "geral" da solicitação a partir das decisões por cliente:
 *   pendente  -> algum cliente ainda sem decisão
 *   aprovado  -> todos aprovados
 *   reprovado -> todos reprovados
 *   parcial   -> misto (uns aprovados, outros reprovados)
 * Sem clientes ou sem nenhuma decisão, cai para o status legado da linha.
 */
function statusGeral(clientes, decisoes, statusLegado) {
  if (!clientes.length) return statusLegado || 'pendente';
  if (Object.keys(decisoes).length === 0) return statusLegado || 'pendente';

  let aprov = 0, reprov = 0, pend = 0;
  for (const c of clientes) {
    const st = decisoes[c] && decisoes[c].status;
    if (st === 'aprovado') aprov++;
    else if (st === 'reprovado') reprov++;
    else pend++;
  }
  if (pend > 0) return 'pendente';
  if (reprov === 0) return 'aprovado';
  if (aprov === 0) return 'reprovado';
  return 'parcial';
}

/**
 * Lê o texto de "detalhes" ("Rótulo: valor | Rótulo: valor") num objeto.
 *
 * O formato é o do Microsoft Forms, e continua sendo gravado junto com as
 * tabelas estruturadas. Ler daqui serve aos dois: cadastro antigo, que só tem
 * o texto, e cadastro novo, onde o texto é gerado a partir das tabelas.
 */
function camposDoDetalhe(detalhes) {
  const mapa = {};
  for (const parte of String(detalhes || '').split('|')) {
    const i = parte.indexOf(':');
    if (i < 0) continue;
    const rot = parte.slice(0, i).trim();
    const val = parte.slice(i + 1).trim();
    if (rot) mapa[rot.toUpperCase()] = val;
  }
  return mapa;
}

/** Valor útil? (o Forms aceitava ".", "-" e "N/A" como resposta) */
function util(v) {
  const t = String(v == null ? '' : v).trim();
  return t && !/^(\.|-|--|n\/a|na)$/i.test(t) ? t : null;
}

/**
 * Quantos itens ALÉM do motorista este cadastro tem.
 *
 * Cada um custa 10 minutos na previsão. Hoje são as placas (cavalo e carreta);
 * quando houver implemento ou outro complemento, é aqui que ele entra — e a
 * previsão acompanha sem mexer no cálculo.
 */
function itensAdicionaisDe(campos) {
  return ['PLACA CAVALO', 'PLACA CARRETA'].filter((r) => util(campos[r])).length;
}

/**
 * @param ctx.atendimento  resumo de src/atendimentos (quem assumiu e quando)
 * @param ctx.agora        carimbo do banco, para os tempos em curso
 */
function hidratar(row, ctx = {}) {
  if (!row) return row;
  let anexos = [];
  if (row.anexos) {
    try {
      anexos = JSON.parse(row.anexos);
    } catch {
      anexos = [];
    }
  }
  if ((!anexos || !anexos.length) && row.anexo) {
    anexos = normalizarAnexos(row.anexo);
  }
  const clientes = parseClientes(row.assunto);
  const decisoes = parseDecisoes(row);

  // rdo_aprovado é integer no banco (1/0/NULL) porque a coluna nasceu antes de
  // haver boolean no schema; aqui vira o que o resto do código espera.
  const rdoAprovado = row.rdo_aprovado === null || row.rdo_aprovado === undefined
    ? null
    : Number(row.rdo_aprovado) === 1;

  const at = ctx.atendimento || null;
  const assumidoEm = at && at.responsavel ? at.responsavel.desde : null;

  const situacao = fluxo.situacaoDe({
    rdoAprovado,
    clientes,
    decisoes,
    assumido: !!(at && at.emAtendimento),
  });

  const prioridade = validacao.acharPrioridade(row.prioridade);
  const campos = camposDoDetalhe(row.detalhes);
  const placas = ['PLACA CAVALO', 'PLACA CARRETA'].map((r) => util(campos[r])).filter(Boolean);

  const previsao = fluxo.previsaoDe({
    itensAdicionais: itensAdicionaisDe(campos),
    clientes,
  });

  const tempos = fluxo.temposDe({
    criadoEm: row.criado_em,
    assumidoEm,
    finalizadoEm: row.finalizado_em,
    agora: ctx.agora || row.criado_em,
    previsaoMin: previsao.minutos,
  });

  return {
    ...row,
    anexos: Array.isArray(anexos) ? anexos : [],
    clientes,
    decisoes,
    rdo: {
      aprovado: rdoAprovado,
      por: row.rdo_por || null,
      em: row.rdo_em || null,
      obs: row.rdo_obs || null,
    },
    // "situacao" é o estado do fluxo inteiro (inclui o RDO). "status_geral"
    // continua sendo só o resultado das gerenciadoras — telas antigas leem ele.
    situacao,
    previsao,
    tempos,
    // Campos que a tela de acompanhamento filtra e mostra em coluna.
    condutor: util(campos['CONDUTOR']) || util(campos['NOME']),
    proprietario: util(campos['PROPRIETÁRIO']) || util(campos['PROPRIETARIO']),
    // CPF do condutor, inteiro: quem cadastra copia ele para o Datapar e as
    // gerenciadoras. Já viajava nesta mesma resposta dentro de "detalhes";
    // aqui só vem separado para a lista mostrar e buscar. Nunca vai para log.
    cpf: util(campos['CPF']) || util(campos['CPF DO CONDUTOR']),
    placas,
    // As duas placas SEPARADAS, além do array acima. O array serve ao filtro
    // ("esta placa aparece no cadastro?"), mas não diz qual é cavalo e qual é
    // carreta — e o painel precisa rotular cada uma para quem lê a linha.
    placa_cavalo: util(campos['PLACA CAVALO']),
    placa_carreta: util(campos['PLACA CARRETA']),
    prioridade: prioridade
      ? { id: prioridade.id, rotulo: prioridade.rotulo, bolinha: prioridade.bolinha, cor: prioridade.cor, ordem: prioridade.ordem }
      : null,
    // Modalidade da pesquisa. Nulo nos cadastros anteriores à modalidade
    // existir — a tela mostra a etiqueta só quando há uma, em vez de fingir
    // que os antigos foram "completos".
    pesquisa: row.tipo_pesquisa
      ? {
          tipo: row.tipo_pesquisa,
          alvo: row.alvo_renovacao || null,
          renovacao: row.tipo_pesquisa === 'renovacao',
          etiqueta: pesquisas.etiqueta(row.tipo_pesquisa, row.alvo_renovacao),
        }
      : null,
    responsavel: at && at.responsavel ? at.responsavel.nome : null,
    assumido_em: assumidoEm,
    colaboradores: at ? (at.colaboradores || []).length : 0,
    status_geral: statusGeral(clientes, decisoes, row.status),
  };
}

/** Lista todas as solicitações, mais recentes primeiro. */
async function listar() {
  const linhas = await db
    .prepare('SELECT * FROM solicitacoes ORDER BY datetime(criado_em) DESC, id DESC')
    .all();
  return comContexto(linhas);
}

/**
 * Acrescenta a cada linha quem a assumiu e os tempos.
 *
 * Uma consulta de atendimento para a lista inteira, e um só "agora": pedir o
 * relógio do banco por linha seriam dezenas de idas, e ainda dariam tempos
 * levemente diferentes entre linhas da MESMA tela.
 */
async function comContexto(linhas) {
  if (!linhas.length) return [];

  const atendimentos = require('./atendimentos');
  const [mapa, agora] = await Promise.all([
    atendimentos.resumoDeVarias('terceiro', linhas.map((l) => l.id)),
    agoraDoBanco(),
  ]);

  const hidratadas = linhas.map((l) => hidratar(l, { atendimento: mapa[l.id], agora }));

  // Ordem padrão: a mais RECENTE primeiro. É como a lista é lida no dia a dia
  // — o que acabou de entrar é o que se procura ao abrir a tela.
  //
  // A ordem por prioridade não é imposta aqui: virou um botão na tela. Forçá-la
  // sempre esconderia o cadastro que acabou de chegar atrás de uma fila de
  // urgentes antigos, e nem toda leitura desta lista é "quem atendo agora".
  return hidratadas.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
}

/** Lista apenas as solicitações de um e-mail (área do solicitante). */
async function listarPorEmail(email) {
  const linhas = await db
    .prepare(
      `SELECT * FROM solicitacoes
       WHERE lower(solicitante_email) = lower(?)
       ORDER BY datetime(criado_em) DESC, id DESC`
    )
    .all(email);
  return comContexto(linhas);
}

/** Busca uma solicitação pelo id. */
async function buscarPorId(id) {
  const linha = await db.prepare('SELECT * FROM solicitacoes WHERE id = ?').get(id);
  if (!linha) return linha;
  return (await comContexto([linha]))[0];
}

/** Busca uma solicitação pelo id da resposta do Forms (para evitar duplicar). */
async function buscarPorOrigemId(origem_id) {
  if (!origem_id) return null;
  return db.prepare('SELECT * FROM solicitacoes WHERE origem_id = ?').get(origem_id);
}

/** Busca por chave de deduplicação determinística (rede de segurança do webhook). */
async function buscarPorChaveDedup(chave) {
  if (!chave) return null;
  return db.prepare('SELECT * FROM solicitacoes WHERE chave_dedup = ?').get(chave);
}

/**
 * Chave idempotente determinística para quando o Power Automate NÃO envia
 * origem_id (hoje: 100% dos casos). Mesma resposta reenviada no mesmo dia gera a
 * mesma chave; o índice único parcial (proposta 001) barra a segunda gravação.
 * Normaliza para tolerar variações triviais de espaçamento e caixa.
 */
function chaveDedup({ solicitante_email, assunto, detalhes }) {
  const norm = (v) => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
  const dia = new Date().toISOString().slice(0, 10); // UTC, igual ao DEFAULT do banco
  const base = [norm(solicitante_email), norm(assunto), norm(detalhes), dia].join('|');
  return crypto.createHash('sha256').update(base).digest('hex');
}

/**
 * Registra a decisão do responsável (aprovado/reprovado).
 * Retorna a solicitação atualizada, ou null se o id não existir.
 */
async function registrarDecisao(id, { status, observacao, revisadoPor }) {
  const info = await db
    .prepare(
      `UPDATE solicitacoes
       SET status = ?, observacao = ?, revisado_por = ?, revisado_em = datetime('now', 'localtime')
       WHERE id = ?`
    )
    .run(status, observacao || null, revisadoPor || null, id);

  if (info.changes === 0) return null;

  // Desfecho: encerra os atendimentos abertos desta solicitacao. Este e o
  // caminho antigo (status direto, sem decisao por cliente); o caminho novo
  // fecha em salvarDecisoes. Voltar a "pendente" nao reabre atendimento.
  if (status === 'aprovado' || status === 'reprovado') {
    await require('./atendimentos').encerrarDaSolicitacao('terceiro', id);
  }
  await ajustarSituacaoDatapar(id, status);
  await porEmDia(id, { quem: revisadoPor, motivo: 'decisão registrada' });

  return buscarPorId(id);
}

/* --------------------------------------------------------------------------
   Estado do ciclo de vida (P2.B)

   Uma função só, chamada no fim de cada ação que muda alguma coisa. Ela relê o
   cadastro, pergunta ao src/estados.js qual estado os DADOS dizem, e grava o
   evento quando mudou. É o único ponto de entrada: assim não nasce um segundo
   lugar decidindo o estado, que foi o defeito apontado na auditoria.
   -------------------------------------------------------------------------- */
async function porEmDia(id, { quem, motivo } = {}) {
  try {
    const s = await buscarPorId(id);
    if (!s) return null;
    return await require('./estados').sincronizar('terceiro', id, s, {
      situacao: s.situacao,
      emAtendimento: !!s.assumido_em,
      quem,
      motivo,
    });
  } catch (e) {
    // Estado e histórico são registro, não fluxo: se falharem, o cadastro
    // continua andando. O erro aparece no log, sem dado pessoal.
    console.warn('[estados] não foi possível sincronizar a solicitação', id, e.code || e.message);
    return null;
  }
}

/* --------------------------------------------------------------------------
   Formalização no Datapar (P1.6)

   "Concluída" passou a significar "formalizada no Datapar". Enquanto não há
   conector, quem marca é o cadastrador, com o id que o Datapar devolveu. Três
   grupos, nunca dois (ver proposta 003):
     no_datapar     cadastro existe lá
     nao_no_datapar elegível, ainda não formalizada
     nao_aplicavel  reprovada — não tem segmento de cadastro, nunca formaliza

   As funções toleram a proposta 003 NÃO estar aplicada: nesse caso a coluna
   não existe (42703) e devolvem um erro explicando, em vez de derrubar a rota.
   -------------------------------------------------------------------------- */

/** Erro de coluna ausente = proposta 003 ainda não aplicada neste banco. */
function semProposta003(e) {
  return e && (e.code === '42703' || /datapar_situacao|datapar_id/.test(String(e.message || '')));
}
const AVISO_003 =
  'Marcação do Datapar indisponível neste ambiente: a proposta 003 ainda não foi aplicada ao banco.';

/**
 * Mantém o grupo do Datapar coerente com o status.
 *
 * Reprovado não tem segmento de cadastro: vai para 'nao_aplicavel'. Sair do
 * reprovado devolve para 'nao_no_datapar' — mas NUNCA mexe em quem já está
 * 'no_datapar', senão desfazer uma reprovação apagaria uma formalização real.
 */
async function ajustarSituacaoDatapar(id, status) {
  try {
    await db
      .prepare(
        `UPDATE solicitacoes
            SET datapar_situacao = CASE WHEN ? = 'reprovado' THEN 'nao_aplicavel' ELSE 'nao_no_datapar' END
          WHERE id = ? AND COALESCE(datapar_situacao, '') <> 'no_datapar'`
      )
      .run(status, id);
  } catch (e) {
    if (!semProposta003(e)) throw e;
  }
}

/**
 * Marca a solicitação como formalizada no Datapar.
 * @param dataparId  o código que o Datapar devolveu (obrigatório: é a prova).
 */
async function registrarFormalizacao(id, { dataparId, por }) {
  const codigo = String(dataparId == null ? '' : dataparId).trim();
  if (!codigo) return { erro: 'Informe o ID do cadastro no Datapar.' };
  if (codigo.length > 60) return { erro: 'ID do Datapar longo demais (máximo 60 caracteres).' };

  const atual = await buscarPorId(id);
  if (!atual) return null;
  // Reprovada não formaliza: não existe cadastro a criar no Datapar.
  if (atual.status === 'reprovado') {
    return { erro: 'Cadastro reprovado não é formalizado no Datapar.' };
  }

  try {
    const info = await db
      .prepare(
        `UPDATE solicitacoes
            SET datapar_id = ?, datapar_situacao = 'no_datapar', datapar_origem = 'manual',
                formalizado_em = ${db.AGORA_SQL}, revisado_por = COALESCE(?, revisado_por)
          WHERE id = ?`
      )
      .run(codigo, por || null, id);
    if (info.changes === 0) return null;
  } catch (e) {
    if (semProposta003(e)) return { erro: AVISO_003 };
    throw e;
  }
  await porEmDia(id, { quem: por, motivo: 'formalizada no Datapar' });
  return buscarPorId(id);
}

/** Desfaz a marcação (id digitado errado acontece). Volta para "ainda não". */
async function desfazerFormalizacao(id, { por } = {}) {
  const atual = await buscarPorId(id);
  if (!atual) return null;
  try {
    const info = await db
      .prepare(
        `UPDATE solicitacoes
            SET datapar_id = NULL, formalizado_em = NULL, datapar_origem = NULL,
                datapar_situacao = CASE WHEN status = 'reprovado' THEN 'nao_aplicavel' ELSE 'nao_no_datapar' END,
                revisado_por = COALESCE(?, revisado_por)
          WHERE id = ?`
      )
      .run(por || null, id);
    if (info.changes === 0) return null;
  } catch (e) {
    if (semProposta003(e)) return { erro: AVISO_003 };
    throw e;
  }
  await porEmDia(id, { quem: por, motivo: 'marcação do Datapar desfeita' });
  return buscarPorId(id);
}

/** Cria uma nova solicitação (usado pelo seed, pelo webhook do Forms e por testes). */
async function criar({ solicitante_nome, solicitante_email, assunto, detalhes, anexo, anexos, origem, origem_id, chave_dedup }) {
  // Aceita "anexos" (lista/array) e/ou "anexo" (texto/link/JSON), e normaliza.
  const lista = normalizarAnexos(anexos != null ? anexos : anexo);
  const anexosJson = lista.length ? JSON.stringify(lista) : null;
  // Mantém a coluna antiga "anexo" preenchida com o 1º documento (compat).
  const anexoLegado = lista.length ? lista[0].url || lista[0].nome : anexo || null;

  // A coluna chave_dedup só entra no INSERT quando o chamador a fornece (webhook).
  // Assim seed/testes seguem funcionando em bancos onde a proposta 001 ainda não
  // foi aplicada (coluna ausente). Depende de 001 só quando de fato usada.
  const colunas = ['solicitante_nome', 'solicitante_email', 'assunto', 'detalhes', 'anexo', 'anexos', 'origem', 'origem_id'];
  const valores = [solicitante_nome, solicitante_email, assunto, detalhes || null, anexoLegado, anexosJson, origem || null, origem_id || null];
  if (chave_dedup !== undefined) {
    colunas.push('chave_dedup');
    valores.push(chave_dedup || null);
  }
  const marcadores = colunas.map(() => '?').join(', ');

  const info = await db
    .prepare(`INSERT INTO solicitacoes (${colunas.join(', ')}) VALUES (${marcadores}) RETURNING id`)
    .run(...valores);
  return buscarPorId(info.lastInsertRowid);
}

/**
 * Registra uma resposta vinda do Microsoft Forms (encaminhada pelo Power
 * Automate). Se a mesma resposta chegar de novo (mesmo origem_id), não grava
 * de novo — apenas devolve a que já existe.
 *
 * Retorna { solicitacao, duplicada }.
 */
async function registrarDoForms(dados) {
  const origem_id = dados.origem_id || null;

  // 1) Preferência: dedup pelo id da resposta do Forms, se o fluxo o enviar.
  if (origem_id) {
    const existente = await buscarPorOrigemId(origem_id);
    if (existente) return { solicitacao: hidratar(existente), duplicada: true };
  }

  // 2) Rede de segurança: sem origem_id, dedup por chave determinística.
  const chave = chaveDedup(dados);
  const jaExiste = await buscarPorChaveDedup(chave);
  if (jaExiste) return { solicitacao: hidratar(jaExiste), duplicada: true };

  try {
    const solicitacao = await criar({ ...dados, origem: 'forms', origem_id, chave_dedup: chave });
    return { solicitacao, duplicada: false };
  } catch (e) {
    // Corrida: dois reenvios quase simultâneos passam pelo SELECT acima e o
    // índice único barra o segundo (violação 23505). Trata como duplicada.
    if (e && e.code === '23505') {
      const existente = await buscarPorChaveDedup(chave);
      if (existente) return { solicitacao: hidratar(existente), duplicada: true };
    }
    throw e;
  }
}

/**
 * Importa uma solicitação histórica (backfill de planilha do Forms), preservando
 * a data original e o status. Deduplica por origem_id (para poder rodar de novo
 * sem duplicar). Retorna { solicitacao, duplicada }.
 */
async function importar({ solicitante_nome, solicitante_email, assunto, detalhes, anexos, status, criado_em, origem_id }) {
  if (origem_id) {
    const existente = await buscarPorOrigemId(origem_id);
    if (existente) return { solicitacao: hidratar(existente), duplicada: true };
  }

  const lista = normalizarAnexos(anexos);
  const anexosJson = lista.length ? JSON.stringify(lista) : null;
  const anexoLegado = lista.length ? lista[0].url || lista[0].nome : null;
  const st = ['pendente', 'aprovado', 'reprovado'].includes(status) ? status : 'pendente';

  const info = await db
    .prepare(
      `INSERT INTO solicitacoes
         (solicitante_nome, solicitante_email, assunto, detalhes, anexo, anexos, status, origem, origem_id, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'importado', ?, COALESCE(?, datetime('now', 'localtime')))
       RETURNING id`
    )
    .run(
      solicitante_nome,
      solicitante_email,
      assunto,
      detalhes || null,
      anexoLegado,
      anexosJson,
      st,
      origem_id || null,
      criado_em || null
    );
  return { solicitacao: await buscarPorId(info.lastInsertRowid), duplicada: false };
}

/** Exclui uma solicitação pelo id. Retorna true se removeu algo. */
async function excluir(id) {
  // Os anexos enviados pelo portal ficam na tabela "documentos", que perdeu a
  // chave estrangeira ao passar a servir os três módulos — a cascata é feita
  // aqui, senão os arquivos ficariam órfãos no storage.
  await require('./documentos').excluirDaSolicitacao('terceiro', id);
  await require('./atendimentos').excluirDaSolicitacao('terceiro', id);

  const info = await db.prepare('DELETE FROM solicitacoes WHERE id = ?').run(id);
  return info.changes > 0;
}

/**
 * Conta as solicitações por status GERAL (considerando a decisão por cliente).
 * Inclui "parcial" (decisões mistas). Calculado em JS porque o status geral
 * depende do JSON de decisões, não de uma única coluna.
 */
async function contarPorStatus() {
  const linhas = await db
    .prepare('SELECT status, assunto, decisoes, rdo_aprovado FROM solicitacoes')
    .all();

  // Duas contagens no mesmo passe. "resumo" é o que as telas antigas já leem;
  // "situacoes" é o fluxo completo, com o RDO — e é o que o painel mostra.
  const resumo = { total: 0, pendente: 0, aprovado: 0, reprovado: 0, parcial: 0 };
  const situacoes = {};
  for (const k of Object.keys(fluxo.SITUACOES)) situacoes[k] = 0;

  for (const l of linhas) {
    const clientes = parseClientes(l.assunto);
    const decisoes = parseDecisoes(l);

    const sg = statusGeral(clientes, decisoes, l.status);
    if (resumo[sg] == null) resumo[sg] = 0;
    resumo[sg]++;
    resumo.total++;

    const rdoAprovado = l.rdo_aprovado === null || l.rdo_aprovado === undefined
      ? null
      : Number(l.rdo_aprovado) === 1;
    situacoes[fluxo.situacaoDe({ rdoAprovado, clientes, decisoes }).situacao]++;
  }

  return { ...resumo, situacoes };
}

/**
 * Registra o resultado da pesquisa no RDO.
 *
 * A validação do impedimento fica em fluxo.js e é chamada AQUI, não só na
 * rota: gravar um "reprovado" sem comprovante deixaria a auditoria sem a
 * única prova que ela vai procurar, e a camada de dados é o último ponto por
 * onde tudo passa.
 */
async function registrarRdo(id, { aprovado, observacao, por, temComprovante }) {
  const impedimento = fluxo.impedimentoParaRdo({ aprovado, temComprovante, observacao });
  if (impedimento) return { ok: false, erro: impedimento };

  const agora = await agoraDoBanco();
  const s = await buscarPorId(id);
  if (!s) return { ok: false, erro: 'Solicitação não encontrada.' };

  const situacao = fluxo.situacaoDe({
    rdoAprovado: aprovado,
    clientes: s.clientes,
    decisoes: s.decisoes,
  });

  await db
    .prepare(
      `UPDATE solicitacoes
          SET rdo_aprovado = ?, rdo_por = ?, rdo_em = ?, rdo_obs = ?,
              status = ?, revisado_por = ?, revisado_em = ?,
              -- Reprovar no RDO encerra o cadastro; aprovar apenas libera a
              -- etapa seguinte, então o fim volta a ser nulo.
              finalizado_em = CASE WHEN ? THEN COALESCE(finalizado_em, ?) ELSE NULL END
        WHERE id = ?`
    )
    .run(
      aprovado ? 1 : 0,
      por || null,
      agora,
      observacao || null,
      fluxo.statusLegadoDe(situacao.situacao),
      por || null,
      agora,
      situacao.finalizado,
      agora,
      id
    );

  // RDO reprovado encerra o cadastro: fecha os atendimentos abertos.
  if (situacao.finalizado) {
    await require('./atendimentos').encerrarDaSolicitacao('terceiro', id);
  }
  await porEmDia(id, { quem: por, motivo: aprovado ? 'RDO aprovado' : 'reprovado no RDO' });

  return { ok: true, solicitacao: await buscarPorId(id) };
}

/**
 * Apaga a resposta da pesquisa RDO, devolvendo o cadastro para "Aguardando RDO".
 *
 * Existe porque "RDO aprovado?" é um par de botões que grava no primeiro
 * clique: errar o botão é fácil, e até aqui o erro não tinha conserto pela
 * tela — o cadastro seguia liberado (ou encerrado) sem que ninguém pudesse
 * voltar atrás.
 *
 * O QUE NÃO É APAGADO: as decisões por cliente. Enquanto o RDO estiver sem
 * resposta elas ficam fora do caminho (situacaoDe barra a etapa), e voltam a
 * valer se o RDO for aprovado de novo. Apagá-las destruiria o registro de quem
 * decidiu o quê — e quem desfaz quer corrigir um clique, não jogar o trabalho
 * dos outros fora. O comprovante anexado também permanece: ele é a prova da
 * consulta que foi feita, independente da resposta registrada.
 */
async function desfazerRdo(id, { por } = {}) {
  const s = await buscarPorId(id);
  if (!s) return { ok: false, erro: 'Solicitação não encontrada.' };

  if (s.rdo.aprovado === null || s.rdo.aprovado === undefined) {
    return { ok: false, erro: 'A pesquisa do RDO ainda não foi respondida.' };
  }

  const agora = await agoraDoBanco();

  // Sem resposta do RDO a situação volta a ser "aguardando", que no status
  // legado é "pendente" — e um cadastro pendente não tem data de conclusão.
  const situacao = fluxo.situacaoDe({
    rdoAprovado: null,
    clientes: s.clientes,
    decisoes: s.decisoes,
  });

  await db
    .prepare(
      `UPDATE solicitacoes
          SET rdo_aprovado = NULL, rdo_por = NULL, rdo_em = NULL, rdo_obs = NULL,
              status = ?, revisado_por = ?, revisado_em = ?, finalizado_em = NULL
        WHERE id = ?`
    )
    .run(fluxo.statusLegadoDe(situacao.situacao), por || null, agora, id);

  return { ok: true, solicitacao: await buscarPorId(id) };
}

/**
 * "Impressão digital" da lista, para o painel saber se algo mudou sem baixar
 * tudo de novo.
 *
 * Uma consulta agregada só, contra a lista inteira que traz as 52 linhas com
 * detalhes e anexos. O painel consulta isto a cada poucos segundos e só busca
 * a lista completa quando o valor muda.
 *
 * Os três campos cobrem as mudanças que importam:
 *   total        -> entrou ou saiu solicitação
 *   maxId        -> chegou solicitação nova
 *   maxRevisado  -> alguém aprovou/reprovou (revisado_em é reescrito a cada decisão)
 */
async function versao() {
  const r = await db
    .prepare(
      `SELECT count(*)::int              AS total,
              COALESCE(max(id), 0)       AS max_id,
              COALESCE(max(revisado_em), '') AS max_revisado
         FROM solicitacoes`
    )
    .get();
  return {
    total: r ? r.total : 0,
    maxId: r ? Number(r.max_id) : 0,
    maxRevisado: r ? r.max_revisado : '',
  };
}

/** Horário atual do banco ("AAAA-MM-DD HH:MM:SS"), p/ carimbar as decisões. */
async function agoraDoBanco() {
  const r = await db.prepare("SELECT datetime('now', 'localtime') AS agora").get();
  return r ? r.agora : null;
}

/**
 * Motivo para NÃO deixar decidir cliente, ou null quando pode.
 * A ordem do processo é RDO primeiro, gerenciadoras depois.
 */
function barrarPeloRdo(s) {
  if (s.rdo.aprovado === null) {
    return 'Responda a pesquisa do RDO antes de decidir os clientes.';
  }
  if (s.rdo.aprovado === false) {
    return 'Cadastro reprovado no RDO — não segue para as gerenciadoras.';
  }
  return null;
}

/** Grava a coluna decisoes e sincroniza o status legado com o status geral. */
async function salvarDecisoes(id, clientes, decisoes, revisadoPor, agora) {
  const sg = statusGeral(clientes, decisoes, 'pendente');

  // Carimba o fim assim que todos os clientes têm decisão. Não dá para usar
  // "revisado_em": ele muda a cada clique, então marcaria a última alteração
  // e não o encerramento. E só grava uma vez — reabrir e mexer de novo não
  // deve reescrever o momento em que o cadastro fechou.
  const terminou = ['aprovado', 'reprovado', 'parcial'].includes(sg);
  // A coluna "status" só aceita pendente/aprovado/reprovado (CHECK). Para o
  // caso "parcial", guardamos "pendente" na coluna legada — o status geral
  // real é recalculado a partir de "decisoes" na leitura.
  const statusLegado = ['aprovado', 'reprovado'].includes(sg) ? sg : 'pendente';
  await db
    .prepare(
      `UPDATE solicitacoes
          SET decisoes      = ?,
              status        = ?,
              revisado_por  = ?,
              revisado_em   = ?,
              finalizado_em = CASE WHEN ? THEN COALESCE(finalizado_em, ?) ELSE NULL END
        WHERE id = ?`
    )
    .run(JSON.stringify(decisoes), statusLegado, revisadoPor || null, agora, terminou, agora, id);

  // Desfecho: quando o cadastro fecha (todos os clientes decididos), encerra os
  // atendimentos abertos — senão a linha fica "aberta para sempre". Idempotente.
  if (terminou) {
    await require('./atendimentos').encerrarDaSolicitacao('terceiro', id);
    await ajustarSituacaoDatapar(id, statusLegado);
  }
  await porEmDia(id, { quem: revisadoPor, motivo: 'decisão por cliente' });
  return buscarPorId(id);
}

/**
 * Registra a decisão de UM cliente/operação da solicitação.
 * Retorna a solicitação atualizada, ou null se o id/cliente não existir.
 */
async function registrarDecisaoCliente(id, { cliente, status, observacao, revisadoPor }) {
  const s = await buscarPorId(id);
  if (!s) return null;

  // O RDO é portão: sem ele respondido (ou reprovado), as gerenciadoras nem
  // deveriam ter sido acionadas. Barrar aqui, e não só na tela, porque a tela
  // é uma cópia da regra e esta é a original.
  const barrado = barrarPeloRdo(s);
  if (barrado) return { erro: barrado };

  const alvo = (s.clientes || []).find((c) => c.toUpperCase() === String(cliente || '').toUpperCase());
  if (!alvo) return null;

  const decisoes = { ...(s.decisoes || {}) };
  const agora = await agoraDoBanco();

  // "pendente" DESFAZ a decisão em vez de gravar um terceiro estado: pendente
  // é a ausência de decisão, e é assim que o resto do sistema já o entende
  // (statusGeral conta quem não tem status, e a tela mostra o badge cinza).
  // Guardar { status: 'pendente' } criaria dois jeitos de dizer a mesma coisa.
  if (status === 'pendente') delete decisoes[alvo];
  else decisoes[alvo] = { status, obs: observacao || '', por: revisadoPor || '', em: agora };

  return salvarDecisoes(id, s.clientes, decisoes, revisadoPor, agora);
}

/**
 * Aplica a MESMA decisão a todos os clientes da solicitação (Aprovar/Reprovar
 * todos). Retorna a solicitação atualizada, ou null se o id não existir.
 */
async function registrarDecisaoTodos(id, { status, observacao, revisadoPor }) {
  const s = await buscarPorId(id);
  if (!s) return null;

  const barrado = barrarPeloRdo(s);
  if (barrado) return { erro: barrado };

  const agora = await agoraDoBanco();
  const decisoes = { ...(s.decisoes || {}) };
  for (const c of s.clientes || []) {
    decisoes[c] = { status, obs: observacao || '', por: revisadoPor || '', em: agora };
  }
  return salvarDecisoes(id, s.clientes, decisoes, revisadoPor, agora);
}

module.exports = {
  porEmDia,
  registrarFormalizacao,
  desfazerFormalizacao,
  listar,
  registrarRdo,
  desfazerRdo,
  barrarPeloRdo,
  listarPorEmail,
  buscarPorId,
  buscarPorOrigemId,
  registrarDecisao,
  registrarDecisaoCliente,
  registrarDecisaoTodos,
  criar,
  registrarDoForms,
  importar,
  excluir,
  normalizarAnexos,
  contarPorStatus,
  versao,
};
