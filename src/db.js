/* ============================================================================
   Banco de dados (PostgreSQL / Supabase)

   Usa o driver "pg" (100% JavaScript, sem dependência nativa) para falar com o
   PostgreSQL do Supabase. Antes o projeto usava SQLite/Turso; a camada de
   consulta continua com a MESMA cara ("prepare(sql).get/all/run"), então
   usuarios.js, solicitacoes.js e session-store.js praticamente não mudaram.

     • A conexão é OBRIGATÓRIA (não existe mais o modo "arquivo local"):
       defina DATABASE_URL no .env (local) e nas Environment Variables do
       Vercel (produção). Pegue a string no Supabase em
       "Connect" > "Connection string" > aba ORMs/Node.js.

     • Em ambiente serverless (Vercel), use a URL do POOLER do Supabase
       (host ...pooler.supabase.com, porta 6543 — modo transaction). Cada
       instância da função abre pouquíssimas conexões e o pooler protege o
       banco de estourar o limite.

   DIFERENÇAS DE DIALETO que este módulo resolve automaticamente, para o resto
   do código continuar escrevendo SQL no estilo antigo:

     ?  ............................ vira  $1, $2, $3...
     datetime('now', 'localtime') .. vira  to_char(now() ..., 'YYYY-MM-DD HH24:MI:SS')
     datetime(coluna) .............. vira  coluna  (o texto já ordena certo)

   O cliente é ASSÍNCRONO: as funções da camada de dados usam await.
   ========================================================================== */

require('dotenv').config();

const { Pool, types } = require('pg');
const { MODULOS } = require('./modulos');
const { NOMES_PAPEIS } = require('./papeis');
const { NOMES_TIPOS_CAMPO } = require('./tipos-campo');
const { ESCOPOS } = require('./pesquisas');
// A ficha do teste prático, para gerar a visão de leitura (uma coluna por
// critério). src/ficha-teste.js não importa nada, então não fecha ciclo com o db.
const fichaTeste = require('./ficha-teste');

// --------------------------------------------------------------------------
// Tipos: BIGINT (int8) chega como string por padrão no "pg", porque pode
// passar de 2^53. Aqui os únicos bigints são milissegundos de data
// (sessoes.expira_em), muito abaixo desse limite — então convertemos para
// Number e o código JS segue comparando número com número.
// --------------------------------------------------------------------------
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

// --------------------------------------------------------------------------
// Fuso horário dos carimbos de data/hora
//
// As datas são guardadas como TEXTO "AAAA-MM-DD HH:MM:SS" (mesmo formato do
// SQLite antigo, que o front-end já sabe exibir). O Turso rodava em UTC, então
// mantemos UTC para as linhas novas ficarem coerentes com as 51 já existentes.
// Para passar a gravar no horário de Brasília, troque 'UTC' por
// 'America/Sao_Paulo' na linha abaixo (afeta só os registros futuros).
// --------------------------------------------------------------------------
const FUSO = 'UTC';
const AGORA_SQL = `to_char(now() AT TIME ZONE '${FUSO}', 'YYYY-MM-DD HH24:MI:SS')`;

// --------------------------------------------------------------------------
// Conexão
// --------------------------------------------------------------------------
const connectionString =
  process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL;

if (!connectionString) {
  throw new Error(
    'DATABASE_URL não definida.\n' +
      'Coloque a connection string do Supabase no .env (local) e nas Environment\n' +
      'Variables do Vercel (produção). Veja docs/MIGRACAO-SUPABASE.md.'
  );
}

// --------------------------------------------------------------------------
// TLS da conexão com o banco
//
// Antes era `ssl: { rejectUnauthorized: false }`: a conexão era criptografada,
// mas o Node NÃO conferia com quem estava falando — o que não protege de um
// intermediário que apresente o próprio certificado. O motivo original era
// real (o pooler é assinado pela CA da Supabase, que não vem no bundle do
// Node), e a solução é fornecer essa CA em vez de desligar a checagem.
//
// Ordem de preferência, para o caso de a Supabase trocar a CA:
//   DATABASE_CA        PEM inteiro numa variável de ambiente
//   DATABASE_CA_FILE   caminho de um arquivo .crt
//   src/supabase-ca.js CA oficial embutida no projeto (padrão)
//
// DATABASE_SSL_STRICT=0 volta ao comportamento antigo. É a válvula de escape
// para o dia em que o certificado mudar e o sistema não puder ficar fora do ar
// esperando o arquivo novo — com o custo de segurança que isso tem.
// --------------------------------------------------------------------------
function configurarTls() {
  if (process.env.DATABASE_SSL_STRICT === '0') {
    console.warn('[db] ATENÇÃO: DATABASE_SSL_STRICT=0 — certificado do banco NÃO será validado.');
    return { rejectUnauthorized: false };
  }

  let ca = process.env.DATABASE_CA || null;
  if (!ca && process.env.DATABASE_CA_FILE) {
    ca = require('fs').readFileSync(process.env.DATABASE_CA_FILE, 'utf8');
  }
  if (!ca) ca = require('./supabase-ca');

  return { ca, rejectUnauthorized: true };
}

const pool = new Pool({
  connectionString,
  ssl: configurarTls(),
  // Serverless: poucas conexões por instância e ocioso curto, para a função
  // não segurar conexões do pooler entre requisições.
  max: 3,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 15_000,
});

// Um erro em conexão ociosa não deve derrubar o processo.
pool.on('error', (err) => {
  console.error('[db] erro em conexão ociosa:', err.message);
});

// --------------------------------------------------------------------------
// Tradução do SQL estilo SQLite -> PostgreSQL
// --------------------------------------------------------------------------

/**
 * Troca os "?" por "$1, $2, ..." (numeração posicional do PostgreSQL),
 * ignorando "?" que estejam dentro de literais entre aspas simples.
 */
function numerarParametros(sql) {
  let saida = '';
  let n = 0;
  let dentroDeTexto = false;

  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];

    if (c === "'") {
      // '' dentro de um literal é um apóstrofo escapado, não o fim do texto.
      if (dentroDeTexto && sql[i + 1] === "'") {
        saida += "''";
        i++;
        continue;
      }
      dentroDeTexto = !dentroDeTexto;
      saida += c;
      continue;
    }

    if (c === '?' && !dentroDeTexto) {
      saida += `$${++n}`;
      continue;
    }

    saida += c;
  }

  return saida;
}

/** Converte as funções de data do SQLite para o equivalente no PostgreSQL. */
function traduzirDatas(sql) {
  return (
    sql
      // datetime('now', 'localtime')  ->  to_char(now() ...)
      .replace(/datetime\(\s*'now'\s*,\s*'localtime'\s*\)/gi, AGORA_SQL)
      .replace(/datetime\(\s*'now'\s*\)/gi, AGORA_SQL)
      // datetime(criado_em)  ->  criado_em
      // (o texto "AAAA-MM-DD HH:MM:SS" já ordena cronologicamente)
      .replace(/datetime\(\s*([a-z_][a-z0-9_.]*)\s*\)/gi, '$1')
  );
}

function traduzir(sql) {
  return numerarParametros(traduzirDatas(sql));
}

// --------------------------------------------------------------------------
// Inicialização do schema (idempotente)
//
// Tudo em UMA instrução de múltiplos comandos = uma só ida ao banco, o que
// importa em serverless (cada cold start passa por aqui uma vez).
// --------------------------------------------------------------------------
// Lista de papéis aceitos, gerada de src/papeis.js — assim acrescentar um papel
// lá não exige mexer no SQL daqui.
const PAPEIS_SQL = NOMES_PAPEIS.map((p) => `'${p}'`).join(', ');

// Mesma ideia para os tipos de campo: a lista mora em src/tipos-campo.js.
const TIPOS_CAMPO_SQL = NOMES_TIPOS_CAMPO.map((t) => `'${t}'`).join(', ');

// Mesma ideia dos tipos de campo: a lista viva em um módulo, e o CHECK sai
// dela. src/pesquisas.js não importa nada, então não fecha ciclo com o db.
const ESCOPOS_SQL = ESCOPOS.map((e) => `'${e.id}'`).join(', ');

/**
 * Visão de leitura das fichas do teste prático, uma coluna por critério.
 *
 * POR QUE EXISTE: as respostas são gravadas em JSON, que é o formato certo
 * para GUARDAR (acrescentar um critério não pede migração de schema) e o
 * formato errado para LER — no editor de tabelas do Supabase, uma coluna
 * "avaliacoes" com {"baliza_re":"regular",...} não responde nenhuma pergunta
 * sem alguém decifrar o JSON linha a linha.
 *
 * A visão resolve as duas coisas: a tabela continua flexível e existe uma
 * grade legível ao lado, com o nome do candidato, a nota e cada critério em
 * sua coluna, pelo rótulo que o avaliador viu na tela.
 *
 * DERRUBADA E RECRIADA a cada inicialização, de propósito: as colunas saem da
 * lista de critérios em src/ficha-teste.js, e um critério acrescentado lá tem
 * de virar coluna aqui sem ninguém lembrar de mexer no banco. É a mesma
 * técnica que as restrições de papel e de escopo já usam acima — barata, e
 * mantém o banco alinhado com o código.
 */
const VISAO_TESTE_SQL = (() => {
  const colunas = fichaTeste.TODOS_CRITERIOS.map((c) => {
    // O rótulo vira nome de coluna: "Baliza / manobra de ré" -> "baliza_manobra_de_re".
    // Entre aspas porque o identificador é gerado, e sem elas um rótulo com
    // acento ou espaço quebraria a instrução inteira.
    const nome = c.rotulo
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 55);
    // O id é o que está gravado no JSON; o rótulo é só o nome da coluna.
    const casos = fichaTeste.CONCEITOS.map(
      (k) => `WHEN '${k.id}' THEN '${k.rotulo.replace(/'/g, "''")}'`
    ).join(' ');
    return `CASE t.avaliacoes::jsonb ->> '${c.id}' ${casos} ELSE NULL END AS "${nome}"`;
  }).join(', ');

  return `
  DROP VIEW IF EXISTS vw_teste_pratico_respostas;
  CREATE VIEW vw_teste_pratico_respostas
    WITH (security_invoker = true) AS
    SELECT t.id,
           t.solicitacao_id,
           t.candidato_nome,
           t.candidato_cpf,
           t.tentativa,
           t.status,
           t.pontuacao,
           t.resultado,
           ${colunas},
           t.observacoes,
           t.justificativa,
           t.veiculo,
           t.data_teste,
           t.avaliador_nome,
           t.criado_em,
           t.finalizado_em
      FROM testes_praticos t
     ORDER BY t.id DESC;
`;
})();

/**
 * Tabela de um módulo de cadastro (agregado, candidato, e os futuros).
 *
 * Mesma forma da tabela "solicitacoes" do módulo terceiro, de propósito: assim
 * a camada de dados genérica (src/modulo-dados.js) serve a todos sem condicional.
 * A coluna "dados" (JSON) guarda os campos específicos de cada módulo, que serão
 * definidos depois — sem exigir migração de schema a cada campo novo.
 */
function tabelaDeModulo(tabela) {
  return `
  CREATE TABLE IF NOT EXISTS ${tabela} (
    id                integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    solicitante_nome  text NOT NULL,
    solicitante_email text NOT NULL,
    assunto           text NOT NULL,
    detalhes          text,
    anexo             text,
    anexos            text,
    decisoes          text,
    status            text NOT NULL DEFAULT 'pendente'
                           CHECK (status IN ('pendente', 'aprovado', 'reprovado')),
    observacao        text,
    revisado_por      text,
    revisado_em       text,
    origem            text,
    origem_id         text,
    dados             text,
    criado_em         text NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- Pesquisa RDO: a etapa que vem ANTES da decisão. Nem todo módulo passa
  -- por ela (ver temRdo em src/modulos.js); as colunas existem em todos
  -- mesmo assim, porque mantê-las iguais é o que permite a src/modulo-dados.js
  -- servir os módulos sem condicional. Ficam nulas onde não se aplica, o que
  -- custa nada, e evita uma migração no dia em que um módulo passar a usá-las.
  --
  -- rdo_aprovado é integer (1/0/NULL) por simetria com a tabela solicitacoes,
  -- onde a coluna nasceu antes de o schema ter boolean.
  ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS rdo_aprovado integer;
  ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS rdo_por      text;
  ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS rdo_em       text;
  ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS rdo_obs      text;

  -- Proposta 010 (P2.A), aplicada em producao em 23/12/2026. Versao do formato
  -- da linha. Serve para ler dado antigo sem adivinhar: quando o significado de
  -- uma coluna mudar, a versao diz por qual regra aquela linha foi escrita.
  ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;

  CREATE UNIQUE INDEX IF NOT EXISTS idx_${tabela}_origem_id
    ON ${tabela} (origem_id) WHERE origem_id IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_${tabela}_email_lower
    ON ${tabela} (lower(solicitante_email));
`;
}

// Tabelas dos módulos que ainda não têm uma. O módulo "terceiro" reaproveita a
// tabela "solicitacoes", que já existe com os registros de produção.
const TABELAS_DOS_MODULOS = MODULOS.filter((m) => m.tabela !== 'solicitacoes')
  .map((m) => tabelaDeModulo(m.tabela))
  .join('\n');

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS usuarios (
    id          integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome        text    NOT NULL,
    email       text    NOT NULL,
    senha_hash  text    NOT NULL,
    papel       text    NOT NULL CHECK (papel IN (${PAPEIS_SQL})),
    ativo       smallint NOT NULL DEFAULT 1,
    criado_em   text    NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- Atualiza a lista de papéis aceitos em bancos criados antes dos módulos
  -- novos. Idempotente: derruba e recria a restrição a cada inicialização, o
  -- que é barato e mantém o banco alinhado com src/papeis.js.
  ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_papel_check;
  ALTER TABLE usuarios ADD  CONSTRAINT usuarios_papel_check CHECK (papel IN (${PAPEIS_SQL}));

  -- E-mail único ignorando maiúsculas/minúsculas (equivale ao COLLATE NOCASE
  -- do SQLite, sem precisar da extensão citext).
  CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_email_lower
    ON usuarios (lower(email));

  CREATE TABLE IF NOT EXISTS sessoes (
    sid        text   PRIMARY KEY,
    dados      text   NOT NULL,
    expira_em  bigint NOT NULL
  );

  CREATE TABLE IF NOT EXISTS solicitacoes (
    id                integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    solicitante_nome  text NOT NULL,
    solicitante_email text NOT NULL,
    assunto           text NOT NULL,
    detalhes          text,
    anexo             text,
    status            text NOT NULL DEFAULT 'pendente'
                           CHECK (status IN ('pendente', 'aprovado', 'reprovado')),
    observacao        text,
    revisado_por      text,
    revisado_em       text,
    criado_em         text NOT NULL DEFAULT ${AGORA_SQL},
    origem            text,
    origem_id         text,
    anexos            text,
    decisoes          text
  );

  -- Colunas acrescentadas depois (bancos criados antes destas versões).
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS origem    text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS origem_id text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS anexos    text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS decisoes  text;

  -- Índice único parcial: cada resposta do Forms entra uma só vez.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_solic_origem_id
    ON solicitacoes (origem_id) WHERE origem_id IS NOT NULL;

  -- Busca por e-mail do solicitante (área do solicitante), sem case.
  CREATE INDEX IF NOT EXISTS idx_solic_email_lower
    ON solicitacoes (lower(solicitante_email));

  -- Limpeza de sessões expiradas por varredura, se um dia for preciso.
  CREATE INDEX IF NOT EXISTS idx_sessoes_expira_em
    ON sessoes (expira_em);

  -- ======================================================================
  -- CADASTRO ESTRUTURADO (formulário nativo do Portal)
  --
  -- As tabelas abaixo são ADITIVAS: a tabela "solicitacoes" continua sendo o
  -- registro central que o painel do responsável lê, e o webhook do Forms
  -- continua gravando nela do jeito antigo. O formulário nativo grava nas
  -- duas formas — estruturada (aqui) e legada (assunto/detalhes em texto) —
  -- para o painel funcionar sem alteração durante a transição.
  --
  -- O ganho da forma estruturada é poder consultar de verdade: "quais CNHs
  -- vencem em 30 dias?" é uma query, não um parsing de string.
  -- ======================================================================

  CREATE TABLE IF NOT EXISTS condutores (
    id             integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cpf            text NOT NULL UNIQUE,          -- só dígitos
    nome           text NOT NULL,
    email          text,
    telefone       text,                          -- só dígitos
    cnh_numero     text,
    cnh_categoria  text,
    cnh_validade   text,                          -- AAAA-MM-DD
    criado_em      text NOT NULL DEFAULT ${AGORA_SQL},
    atualizado_em  text NOT NULL DEFAULT ${AGORA_SQL}
  );

  CREATE TABLE IF NOT EXISTS proprietarios (
    id             integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    documento      text UNIQUE,                   -- CPF ou CNPJ, só dígitos
    nome           text NOT NULL,
    telefone       text,
    criado_em      text NOT NULL DEFAULT ${AGORA_SQL},
    atualizado_em  text NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- PIS do proprietário pessoa física. Fica no proprietário, não no cadastro:
  -- é um dado DA PESSOA, e o mesmo proprietário aparece em vários cadastros.
  ALTER TABLE proprietarios ADD COLUMN IF NOT EXISTS pis text;

  -- ------------------------------------------------------------------------
  -- Pesquisa RDO — a etapa que vem ANTES das gerenciadoras
  --
  -- Guardada na própria solicitação, e não numa tabela de etapas: hoje é uma
  -- pergunta só, por cadastro. Vira tabela no dia em que houver mais de uma
  -- pesquisa prévia, e não antes — tabela vazia de generalidade custa mais
  -- que a migração que ela evita.
  --
  -- Três estados, e o nulo importa: NULL = ainda não pesquisaram (o cadastro
  -- está esperando), 1 = liberado para as gerenciadoras, 0 = reprovado no RDO
  -- e o processo para aqui.
  -- ------------------------------------------------------------------------
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS rdo_aprovado  integer;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS rdo_por       text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS rdo_em        text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS rdo_obs       text;

  -- Quando o cadastro FECHOU. "assumido_em" nao precisa de coluna: sai do
  -- primeiro atendimento (atendimentos.entrou_em). Ja o fim nao esta em lugar
  -- nenhum — revisado_em muda a cada decisao por cliente, entao carimbaria o
  -- ultimo clique e nao o encerramento.
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS finalizado_em text;

  -- Grau de importancia informado por quem envia. Sem DEFAULT: o cadastro
  -- antigo fica nulo e a tela o trata como "pode aguardar", em vez de fingir
  -- que alguem escolheu.
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS prioridade text;

  -- Modalidade da pesquisa (completo, motorista, veiculo, carreta, renovacao) e,
  -- na renovacao, o que esta sendo renovado. Sem DEFAULT de proposito: as
  -- solicitacoes antigas ficam nulas, e nulo significa "veio de antes da
  -- modalidade existir" — diferente de alguem ter escolhido "completo".
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS tipo_pesquisa   text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS alvo_renovacao  text;

  -- ------------------------------------------------------------------------
  -- ESPELHO DAS PROPOSTAS APLICADAS EM PRODUCAO (Etapa 5, 23/12/2026)
  --
  -- Estes blocos ja foram aplicados a mao no Supabase. Chegam aqui para que um
  -- banco NOVO nasca igual ao de producao - sem o espelho, so o banco atual
  -- teria as colunas. Como tudo e IF NOT EXISTS, em producao nao fazem nada.
  -- ------------------------------------------------------------------------

  -- Proposta 001 (P1.1) - deduplicacao idempotente do webhook do Forms.
  -- origem_id e nulo em 100% das solicitacoes porque o Power Automate nao
  -- envia o campo; sem valor, o dedup nunca dispara e reenvio vira linha nova.
  -- chave_dedup e a rede de seguranca: hash deterministico calculado no
  -- servidor, com indice unico PARCIAL (so indexa quem tem valor).
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS chave_dedup text;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_solic_chave_dedup
    ON solicitacoes (chave_dedup) WHERE chave_dedup IS NOT NULL;

  -- Proposta 003 (P1.6) - formalizacao no Datapar. Ate aqui nao havia onde
  -- registrar que o cadastro foi de fato criado no Datapar: a solicitacao era
  -- "aprovada" e acabava. datapar_situacao nasce 'nao_no_datapar' para todo
  -- mundo, e 'nao_aplicavel' para quem foi reprovado - reprovado nao vai para
  -- o Datapar, e dizer "pendente" ali seria fila que nunca anda.
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_id text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS formalizado_em text;
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_situacao text DEFAULT 'nao_no_datapar';
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_origem text;

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solic_datapar_situacao_chk') THEN
      ALTER TABLE solicitacoes
        ADD CONSTRAINT solic_datapar_situacao_chk
        CHECK (datapar_situacao IS NULL OR datapar_situacao IN ('no_datapar','nao_no_datapar','nao_aplicavel'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solic_datapar_origem_chk') THEN
      ALTER TABLE solicitacoes
        ADD CONSTRAINT solic_datapar_origem_chk
        CHECK (datapar_origem IS NULL OR datapar_origem IN ('manual','lote-WR'));
    END IF;
  END $$;

  -- Proposta 010 (P2.A) - versao do formato da linha.
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;

  -- ------------------------------------------------------------------------
  -- ESTADOS E HISTORICO - proposta 011 (P2.B), aplicada em 23/12/2026
  --
  -- NAO cria uma segunda verdade: src/estados.js DERIVA o estado dos mesmos
  -- dados de hoje (RDO, decisoes, formalizacao no Datapar) e so grava evento
  -- quando ele muda. Dois estados sao excecao, porque nao tem fonte no dado e
  -- so existem por ato humano: pendencia_documento e cancelada.
  --
  -- A solicitacao nasce "enviada", sem rascunho (decisao (b) da Entrevista).
  -- ------------------------------------------------------------------------
  ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'enviada';

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solic_estado_chk') THEN
      ALTER TABLE solicitacoes
        ADD CONSTRAINT solic_estado_chk CHECK (estado IN (
          'enviada','em_analise','pendencia_documento','aprovada_para_cadastro',
          'em_cadastro','formalizada_no_datapar','rejeitada','cancelada'));
    END IF;
  END $$;

  -- APPEND ONLY. O gatilho abaixo recusa UPDATE e DELETE: historico que pode
  -- ser reescrito nao serve de historico. "de = para" e anotacao (uma decisao
  -- registrada), nao transicao - ver src/memoria/anotacoes.js.
  CREATE TABLE IF NOT EXISTS evento_solicitacao (
    id             integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    modulo         text NOT NULL,
    solicitacao_id integer NOT NULL,
    de             text,
    para           text NOT NULL,
    motivo         text,
    origem         text NOT NULL DEFAULT 'sistema' CHECK (origem IN ('humano','sistema')),
    quem           text,
    em             timestamptz NOT NULL DEFAULT now(),
    chave          text
  );

  CREATE INDEX IF NOT EXISTS idx_evento_solic
    ON evento_solicitacao (modulo, solicitacao_id, em);

  -- Idempotencia: a mesma transicao, com a mesma chave, entra uma vez so.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_evento_chave
    ON evento_solicitacao (chave) WHERE chave IS NOT NULL;

  CREATE OR REPLACE FUNCTION evento_solicitacao_imutavel() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'evento_solicitacao é append only: % não é permitido', TG_OP;
  END $$ LANGUAGE plpgsql;

  DROP TRIGGER IF EXISTS trg_evento_solicitacao_imutavel ON evento_solicitacao;
  CREATE TRIGGER trg_evento_solicitacao_imutavel
    BEFORE UPDATE OR DELETE ON evento_solicitacao
    FOR EACH ROW EXECUTE FUNCTION evento_solicitacao_imutavel();

  -- ------------------------------------------------------------------------
  -- DESTINOS - propostas 020 e 021 (P3.C e P3.E), aplicadas em 23/12/2026
  --
  -- Uma linha por destino de cada solicitacao, e uma fila que nasce DORMINDO:
  -- nao ha despachante ligado. A fila existe pronta para o dia em que o envio
  -- automatico for decidido - ate la, as duas tabelas ficam vazias.
  -- ------------------------------------------------------------------------
  -- Tipo serial, e nao identity como o resto do schema: e assim que a tabela
  -- foi criada em producao, e o espelho existe para um banco novo nascer
  -- IGUAL ao de producao, nao parecido.
  CREATE TABLE IF NOT EXISTS execucao_destino (
    id              serial PRIMARY KEY,
    modulo          text    NOT NULL,
    solicitacao_id  integer NOT NULL,
    destino         text    NOT NULL,
    situacao        text    NOT NULL DEFAULT 'pendente',
    id_externo      text,
    modo            text,
    versao_mapa     text,
    quem            text,
    em              timestamptz,
    erro            text,
    tentativas      integer NOT NULL DEFAULT 0,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    atualizado_em   timestamptz NOT NULL DEFAULT now()
  );

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'execucao_destino_situacao_ck') THEN
      ALTER TABLE execucao_destino ADD CONSTRAINT execucao_destino_situacao_ck
        CHECK (situacao IN ('nao_aplicavel','pendente','em_andamento','cadastrado','erro','rejeitado'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'execucao_destino_modo_ck') THEN
      ALTER TABLE execucao_destino ADD CONSTRAINT execucao_destino_modo_ck
        CHECK (modo IS NULL OR modo IN ('desligado','assistido','automatico_com_aprovacao','automatico'));
    END IF;
    -- "Cadastrado" SEM id externo e cadastro que ninguem consegue achar depois:
    -- o banco recusa, em vez de deixar a mentira entrar.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'execucao_destino_id_externo_ck') THEN
      ALTER TABLE execucao_destino ADD CONSTRAINT execucao_destino_id_externo_ck
        CHECK (situacao <> 'cadastrado' OR (id_externo IS NOT NULL AND length(trim(id_externo)) > 0));
    END IF;
  END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS execucao_destino_unica
    ON execucao_destino (modulo, solicitacao_id, destino);
  CREATE INDEX IF NOT EXISTS execucao_destino_por_situacao
    ON execucao_destino (destino, situacao);

  -- Tipo serial, e nao identity como o resto do schema: e assim que a tabela
  -- foi criada em producao, e o espelho existe para um banco novo nascer
  -- IGUAL ao de producao, nao parecido.
  CREATE TABLE IF NOT EXISTS outbox_execucao (
    id              serial PRIMARY KEY,
    modulo          text    NOT NULL,
    solicitacao_id  integer NOT NULL,
    destino         text    NOT NULL,
    versao_mapa     text    NOT NULL,
    chave           text    NOT NULL,
    situacao        text    NOT NULL DEFAULT 'na_fila',
    tentativas      integer NOT NULL DEFAULT 0,
    max_tentativas  integer NOT NULL DEFAULT 5,
    proxima_em      timestamptz NOT NULL DEFAULT now(),
    travada_em      timestamptz,
    travada_por     text,
    ultimo_erro     text,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    atualizado_em   timestamptz NOT NULL DEFAULT now()
  );

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'outbox_execucao_situacao_ck') THEN
      ALTER TABLE outbox_execucao ADD CONSTRAINT outbox_execucao_situacao_ck
        CHECK (situacao IN ('na_fila','em_andamento','concluida','falhou','dead_letter','cancelada'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'outbox_execucao_tentativas_ck') THEN
      ALTER TABLE outbox_execucao ADD CONSTRAINT outbox_execucao_tentativas_ck
        CHECK (tentativas >= 0 AND max_tentativas > 0);
    END IF;
  END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS outbox_execucao_chave_unica ON outbox_execucao (chave);
  CREATE INDEX IF NOT EXISTS outbox_execucao_proxima ON outbox_execucao (situacao, proxima_em);

  CREATE TABLE IF NOT EXISTS veiculos (
    id             integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    placa          text NOT NULL UNIQUE,          -- normalizada, sem hífen
    tipo           text NOT NULL DEFAULT 'indefinido'
                        CHECK (tipo IN ('cavalo', 'carreta', 'indefinido')),
    criado_em      text NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- ------------------------------------------------------------------------
  -- PROVENIENCIA - proposta 040 (P5.3), aplicada em producao em 23/12/2026
  --
  -- De onde veio cada valor: escolhido do espelho do Datapar ou digitado a
  -- mao. wr_id guarda o identificador do lado de la quando houve casamento.
  --
  -- O DEFAULT E 'digitado', e isso e deliberado: tudo o que ja existia foi
  -- digitado mesmo, e marcar como espelho o que ninguem conferiu seria
  -- inventar procedencia. O indice e PARCIAL - so quem casou tem wr_id.
  -- ------------------------------------------------------------------------
  ALTER TABLE condutores     ADD COLUMN IF NOT EXISTS wr_id        text;
  ALTER TABLE condutores     ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';
  ALTER TABLE veiculos       ADD COLUMN IF NOT EXISTS wr_id        text;
  ALTER TABLE veiculos       ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';
  ALTER TABLE proprietarios  ADD COLUMN IF NOT EXISTS wr_id        text;
  ALTER TABLE proprietarios  ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'condutores_origem_valor_ck') THEN
      ALTER TABLE condutores ADD CONSTRAINT condutores_origem_valor_ck
        CHECK (origem_valor IN ('espelho', 'digitado'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'veiculos_origem_valor_ck') THEN
      ALTER TABLE veiculos ADD CONSTRAINT veiculos_origem_valor_ck
        CHECK (origem_valor IN ('espelho', 'digitado'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'proprietarios_origem_valor_ck') THEN
      ALTER TABLE proprietarios ADD CONSTRAINT proprietarios_origem_valor_ck
        CHECK (origem_valor IN ('espelho', 'digitado'));
    END IF;
  END $$;

  CREATE INDEX IF NOT EXISTS idx_condutores_wr_id    ON condutores    (wr_id) WHERE wr_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_veiculos_wr_id      ON veiculos      (wr_id) WHERE wr_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_proprietarios_wr_id ON proprietarios (wr_id) WHERE wr_id IS NOT NULL;

  -- Dados do cadastro, 1 por solicitação. ON DELETE CASCADE para a exclusão
  -- pelo admin continuar funcionando com um só DELETE em solicitacoes.
  CREATE TABLE IF NOT EXISTS solicitacao_cadastro (
    solicitacao_id   integer PRIMARY KEY REFERENCES solicitacoes(id) ON DELETE CASCADE,
    condutor_id      integer REFERENCES condutores(id),
    proprietario_id  integer REFERENCES proprietarios(id),
    placa_cavalo     text,
    placa_carreta    text,
    tag              text,
    rastreador_id    text,
    obs              text,
    criado_em        text NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- Quem fornece o rastreador (SASCAR, AUTOTRAC...). Coluna separada do
  -- rastreador_id: o id é o número do equipamento, e misturar os dois num
  -- campo só é o que impede agrupar a frota por fornecedor.
  ALTER TABLE solicitacao_cadastro ADD COLUMN IF NOT EXISTS rastreador text;

  -- Documentos no SharePoint. Guardamos drive_id + item_id (estáveis a
  -- renomear/mover), NUNCA a URL — que quebra na primeira reorganização de
  -- pasta. A URL de exibição é obtida na hora, via Graph.
  CREATE TABLE IF NOT EXISTS documentos (
    id              integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    solicitacao_id  integer NOT NULL REFERENCES solicitacoes(id) ON DELETE CASCADE,
    tipo            text NOT NULL,                -- CNH, ANTT, CRLV-CAVALO, ...
    nome_arquivo    text NOT NULL,
    drive_id        text,
    item_id         text,
    tamanho         bigint,
    content_type    text,
    validade        text,                         -- AAAA-MM-DD, quando aplicável
    enviado_em      text NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- Documentos passam a servir os TRÊS módulos, não só o terceiro.
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS modulo   text NOT NULL DEFAULT 'terceiro';
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS caminho  text;   -- caminho no storage
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS provedor text;   -- supabase | sharepoint | memoria
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS nome_original text;

  -- A chave estrangeira apontava só para "solicitacoes", o que impedia
  -- documento de agregado e de candidato. Como não dá para uma FK apontar para
  -- três tabelas, ela sai e a exclusão em cascata passa a ser feita em código
  -- (ver excluir() em src/modulo-dados.js e src/solicitacoes.js).
  ALTER TABLE documentos DROP CONSTRAINT IF EXISTS documentos_solicitacao_id_fkey;

  CREATE INDEX IF NOT EXISTS idx_documentos_solicitacao
    ON documentos (modulo, solicitacao_id);

  -- Um arquivo por caminho: reenviar o mesmo tipo substitui em vez de duplicar.
  DROP INDEX IF EXISTS idx_documentos_caminho;
  CREATE UNIQUE INDEX idx_documentos_caminho ON documentos (caminho) WHERE caminho IS NOT NULL;

  -- ------------------------------------------------------------------------
  -- Documentos, segunda rodada: o que faltava para o arquivo ser RASTREÁVEL
  -- (espelho de sql/migrations/001_documentos_anexos.sql)
  --
  -- O balanço do que existia: a tabela já era a "tabela de anexos" — tinha
  -- solicitacao_id, modulo, tipo, caminho, provedor, tamanho, content_type.
  -- Faltavam três coisas, e cada uma por um motivo concreto:
  --
  --   bucket      "caminho" sozinho não localiza nada. O provedor diz o
  --               SERVIÇO (supabase), não o CONTÊINER. Hoje o bucket vem de
  --               uma variável de ambiente lida na hora da leitura — trocar
  --               SUPABASE_BUCKET tornaria ilegível todo arquivo antigo, sem
  --               aviso. Gravado junto com o arquivo, o registro continua
  --               apontando para onde o arquivo REALMENTE está.
  --
  --   criado_por  "quem anexou a CNH errada neste cadastro?" não tinha
  --               resposta. Documento com CPF e endereço de terceiro precisa
  --               de autoria. Nullable porque as 12 linhas que já existem não
  --               têm como saber — e inventar seria pior que admitir.
  --
  --   origem      prepara a vinda do OneDrive. 399 solicitações guardam anexo
  --               do Forms em solicitacoes.anexos (JSON de links), fora desta
  --               tabela. Quando forem migrados, precisam ser distinguíveis
  --               do que nasceu nativo — para conferir a migração e para
  --               saber o que ainda depende do OneDrive.
  -- ------------------------------------------------------------------------
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS bucket text;

  -- Sem FK: usuário excluído não deve levar junto o registro do documento nem
  -- travar a exclusão. A autoria vira nula e o arquivo continua lá, que é o
  -- comportamento correto para trilha de auditoria.
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS criado_por integer;

  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS atualizado_em text;

  -- nativo   enviado pelo portal, direto ao storage
  -- forms    veio do Microsoft Forms; o arquivo ainda está no OneDrive
  -- migrado  nasceu no OneDrive e foi copiado para o storage
  ALTER TABLE documentos DROP CONSTRAINT IF EXISTS documentos_origem_check;
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'nativo';
  ALTER TABLE documentos ADD CONSTRAINT documentos_origem_check
    CHECK (origem IN ('nativo', 'forms', 'migrado'));

  -- A quem o anexo pertence (motorista, veiculo, carreta, geral). Copiado de
  -- cfg_documentos no momento do envio: a configuração MUDA, e o documento
  -- guardado no ano passado pertence a quem pertencia naquele dia.
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS escopo text;

  -- ------------------------------------------------------------------------
  -- Dono ALTERNATIVO: documento que não é de uma solicitação
  --
  -- Estas três colunas NÃO são cópia de solicitacao_cadastro, e a diferença
  -- importa. Copiar seria inútil: das 401 solicitações, 2 têm condutor e
  -- proprietário vinculados — as outras 399 vieram do Forms e não têm
  -- entidade nenhuma. Coluna copiada nasceria nula em 99,5% das linhas.
  --
  -- O que elas resolvem é outro caso: a CNH é DA PESSOA, não do cadastro. Na
  -- renovação, hoje, ela é reenviada e guardada de novo — o mesmo arquivo em
  -- duas solicitações. Com condutor_id preenchido e solicitacao_id nulo, o
  -- documento passa a ser do condutor e vale para todos os cadastros dele.
  --
  -- Para o caso normal (documento DE uma solicitação), a resposta a "quais
  -- documentos são deste motorista?" sai da view vw_documentos, por join —
  -- não de coluna duplicada.
  -- ------------------------------------------------------------------------
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS condutor_id     integer REFERENCES condutores(id)     ON DELETE SET NULL;
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS proprietario_id integer REFERENCES proprietarios(id) ON DELETE SET NULL;
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS veiculo_id      integer REFERENCES veiculos(id)      ON DELETE SET NULL;

  -- solicitacao_id nasceu NOT NULL (a tabela só servia o terceiro). Documento
  -- de condutor não tem solicitação, então a obrigatoriedade sai — e passa a
  -- ser a regra abaixo: todo documento precisa de PELO MENOS UM dono.
  ALTER TABLE documentos ALTER COLUMN solicitacao_id DROP NOT NULL;

  -- Proposta 004 (P1.7), aplicada em producao em 23/12/2026 - onde o anexo
  -- vive. Ponto de encaixe da retencao: permite marcar a origem SEM mover
  -- arquivo nenhum do SharePoint (decisao (c) da Entrevista).
  --   sharepoint -> link do Forms (padrao dos anexos atuais)
  --   supabase   -> objeto no bucket privado
  --   migrado    -> copiado do SharePoint para o Supabase
  --
  -- TEM QUE FICAR ANTES DA VIEW vw_documentos, logo abaixo: a view e
  -- "SELECT d.*", entao a coluna precisa existir quando ela for criada.
  ALTER TABLE documentos ADD COLUMN IF NOT EXISTS origem_anexo text;

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'documentos_origem_anexo_chk') THEN
      ALTER TABLE documentos
        ADD CONSTRAINT documentos_origem_anexo_chk
        CHECK (origem_anexo IS NULL OR origem_anexo IN ('sharepoint','supabase','migrado'));
    END IF;
  END $$;

  -- Proposta 005 (P1.3), aplicada em producao em 23/12/2026 - intencao de
  -- upload. O portal grava a linha ANTES de subir o arquivo; a conciliacao
  -- compara esta tabela com o bucket e acha o que ficou pelo caminho. Sem
  -- nome e sem CPF no caminho: a chave e o caminho do objeto.
  CREATE TABLE IF NOT EXISTS upload_pendente (
    caminho        text PRIMARY KEY,
    modulo         text NOT NULL,
    solicitacao_id integer,
    tipo           text,
    content_type   text,
    tamanho        bigint,
    provedor       text,
    bucket         text,
    criado_por     integer,
    criado_em      timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS idx_upload_pendente_criado_em ON upload_pendente (criado_em);

  ALTER TABLE documentos DROP CONSTRAINT IF EXISTS documentos_tem_dono;
  ALTER TABLE documentos ADD CONSTRAINT documentos_tem_dono CHECK (
    solicitacao_id IS NOT NULL OR condutor_id IS NOT NULL
    OR proprietario_id IS NOT NULL OR veiculo_id IS NOT NULL
  );

  -- Índices parciais: só indexam a linha que TEM aquele dono. Como a grande
  -- maioria é de solicitação, um índice cheio seria quase todo nulo.
  CREATE INDEX IF NOT EXISTS idx_documentos_condutor
    ON documentos (condutor_id) WHERE condutor_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_documentos_proprietario
    ON documentos (proprietario_id) WHERE proprietario_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_documentos_veiculo
    ON documentos (veiculo_id) WHERE veiculo_id IS NOT NULL;

  -- "Quais cadastros já têm a CNH?" percorria a tabela inteira (idsComTipo).
  CREATE INDEX IF NOT EXISTS idx_documentos_modulo_tipo
    ON documentos (modulo, tipo);

  -- ------------------------------------------------------------------------
  -- vw_documentos — o documento COM o seu contexto, sem duplicar nada
  --
  -- É aqui que "quais documentos são deste motorista?" é respondido: pelo
  -- join com solicitacao_cadastro, que já guarda o vínculo. A view resolve os
  -- dois caminhos de uma vez — o dono direto (condutor_id na linha) e o dono
  -- pela solicitação — com COALESCE, para quem consulta não precisar saber
  -- qual dos dois é o caso.
  --
  -- Só o terceiro tem solicitacao_cadastro; agregado e candidato guardam o
  -- condutor no JSON "dados". Por isso o LEFT JOIN, e por isso as colunas
  -- vêm nulas nesses módulos — o que é a verdade, não uma falha da view.
  -- ------------------------------------------------------------------------
  CREATE OR REPLACE VIEW vw_documentos
    WITH (security_invoker = true) AS
    SELECT d.*,
           COALESCE(d.condutor_id,     sc.condutor_id)     AS condutor_efetivo,
           COALESCE(d.proprietario_id, sc.proprietario_id) AS proprietario_efetivo,
           c.nome  AS condutor_nome,
           c.cpf   AS condutor_cpf,
           p.nome  AS proprietario_nome,
           p.documento AS proprietario_documento,
           sc.placa_cavalo,
           sc.placa_carreta
      FROM documentos d
      LEFT JOIN solicitacao_cadastro sc
             ON d.modulo = 'terceiro' AND sc.solicitacao_id = d.solicitacao_id
      LEFT JOIN condutores    c ON c.id = COALESCE(d.condutor_id,     sc.condutor_id)
      LEFT JOIN proprietarios p ON p.id = COALESCE(d.proprietario_id, sc.proprietario_id);

  -- ------------------------------------------------------------------------
  -- Quem está cuidando de cada cadastro
  --
  -- Serve os três módulos, então o par (modulo, solicitacao_id) identifica —
  -- mesma razão da tabela documentos, e sem chave estrangeira pelo mesmo
  -- motivo: não dá para uma FK apontar para três tabelas.
  --
  -- Saída é registrada com "saiu_em", não apagando a linha: a pergunta "quem
  -- mexeu neste cadastro" precisa de resposta depois que a pessoa sai.
  -- ------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS atendimentos (
    id             integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    modulo         text NOT NULL,
    solicitacao_id integer NOT NULL,
    usuario_id     integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    usuario_nome   text NOT NULL,
    usuario_email  text NOT NULL,
    papel          text NOT NULL CHECK (papel IN ('responsavel', 'colaborador')),
    entrou_em      text NOT NULL DEFAULT ${AGORA_SQL},
    atualizado_em  text NOT NULL DEFAULT ${AGORA_SQL},
    saiu_em        text
  );

  CREATE INDEX IF NOT EXISTS idx_atendimentos_solicitacao
    ON atendimentos (modulo, solicitacao_id) WHERE saiu_em IS NULL;

  -- UM responsável por cadastro. A regra vive no banco, não só no código:
  -- duas pessoas clicando ao mesmo tempo passariam por qualquer verificação
  -- feita antes do INSERT, e o banco é o único ponto que vê as duas.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_atendimentos_um_responsavel
    ON atendimentos (modulo, solicitacao_id)
    WHERE papel = 'responsavel' AND saiu_em IS NULL;

  -- E uma participação ativa por pessoa: quem já é colaborador e assume o
  -- atendimento é PROMOVIDO, não duplicado.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_atendimentos_uma_por_pessoa
    ON atendimentos (modulo, solicitacao_id, usuario_id)
    WHERE saiu_em IS NULL;

  -- ------------------------------------------------------------------------
  -- Teste prático de direção (hoje: só do módulo candidato)
  --
  -- Mesmo par (modulo, solicitacao_id) de documentos/atendimentos, e sem chave
  -- estrangeira pelo mesmo motivo: ela teria de apontar para três tabelas. A
  -- cascata na exclusão é feita em código (ver excluir() em modulo-dados.js).
  --
  -- "tentativa" existe desde o primeiro dia para o RETESTE não exigir migração
  -- depois: hoje o sistema só mexe na tentativa mais alta, mas as anteriores
  -- continuam lá inteiras — um teste refeito não apaga o que motivou refazer.
  --
  -- As notas vão em JSON ("avaliacoes") e não em uma coluna por critério: os
  -- critérios são configuração do processo de seleção, não estrutura do banco,
  -- e acrescentar um não deve pedir deploy de schema.
  -- ------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS testes_praticos (
    id              integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    modulo          text    NOT NULL,
    solicitacao_id  integer NOT NULL,
    tentativa       integer NOT NULL DEFAULT 1,
    status          text    NOT NULL DEFAULT 'rascunho'
                            CHECK (status IN ('rascunho', 'finalizado')),
    avaliacoes      text,
    observacoes     text,
    resultado       text    CHECK (resultado IN ('aprovado', 'aprovado_ressalvas', 'reprovado')),
    justificativa   text,
    veiculo         text,
    data_teste      text,
    avaliador_id    integer REFERENCES usuarios(id) ON DELETE SET NULL,
    avaliador_nome  text,
    avaliador_email text,
    criado_em       text NOT NULL DEFAULT ${AGORA_SQL},
    atualizado_em   text NOT NULL DEFAULT ${AGORA_SQL},
    finalizado_em   text
  );

  -- Uma linha por tentativa. Dois avaliadores clicando junto no mesmo cadastro
  -- passariam por qualquer verificação feita antes do INSERT — o banco é o
  -- único ponto que enxerga os dois.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_testes_praticos_tentativa
    ON testes_praticos (modulo, solicitacao_id, tentativa);

  CREATE INDEX IF NOT EXISTS idx_testes_praticos_solicitacao
    ON testes_praticos (modulo, solicitacao_id);

  -- A NOTA, de 0 a 10, gravada e não recalculada na leitura. É o que permite
  -- perguntar "quem tirou abaixo de 6?" direto no Supabase, e é o que preserva
  -- a nota com que cada candidato foi julgado se o peso de um conceito mudar.
  ALTER TABLE testes_praticos ADD COLUMN IF NOT EXISTS pontuacao numeric(4,1);

  -- De QUEM é esta avaliação. Copiado da solicitação de propósito: sem o nome,
  -- ler a tabela no Supabase exigiria um join a cada consulta.
  ALTER TABLE testes_praticos ADD COLUMN IF NOT EXISTS candidato_nome text;
  ALTER TABLE testes_praticos ADD COLUMN IF NOT EXISTS candidato_cpf  text;

  -- Fila por nota, para "os melhores candidatos do mês" não varrer a tabela.
  CREATE INDEX IF NOT EXISTS idx_testes_praticos_pontuacao
    ON testes_praticos (pontuacao DESC NULLS LAST) WHERE status = 'finalizado';

  ${VISAO_TESTE_SQL}

  -- ======================================================================
  -- CONFIGURAÇÃO DO FORMULÁRIO (editável pelo admin, sem deploy)
  --
  -- Antes, a lista de operações e a matriz "que documento cada cliente exige"
  -- viviam como constantes em src/validacao.js — mudar uma exigência pedia um
  -- deploy. Agora vivem aqui, e o admin edita pela tela.
  --
  -- Os valores iniciais são semeados a partir das constantes (ver
  -- src/config-formulario.js), então o comportamento no primeiro dia é
  -- idêntico ao que já existia.
  -- ======================================================================

  CREATE TABLE IF NOT EXISTS cfg_operacoes (
    id         integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    nome       text    NOT NULL UNIQUE,
    ordem      integer NOT NULL DEFAULT 0,
    ativo      smallint NOT NULL DEFAULT 1,
    criado_em  text    NOT NULL DEFAULT ${AGORA_SQL}
  );

  CREATE TABLE IF NOT EXISTS cfg_documentos (
    id               integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    codigo           text    NOT NULL,          -- CNH, ANTT, CRLV_CAVALO...
    rotulo           text    NOT NULL,
    ordem            integer NOT NULL DEFAULT 0,
    tem_validade     smallint NOT NULL DEFAULT 0,
    ativo            smallint NOT NULL DEFAULT 1,
    -- 1 = exigido por TODAS as operações (as linhas de cfg_documento_operacao
    -- são ignoradas). 0 = exigido só pelas operações vinculadas.
    todas_operacoes  smallint NOT NULL DEFAULT 1,
    criado_em        text    NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- Cada módulo tem a SUA lista de documentos: agregado pede curso de acidente
  -- em rodovia, candidato pede MOPP, terceiro pede ANTT. Antes a tabela era
  -- global (só existia o módulo terceiro).
  ALTER TABLE cfg_documentos ADD COLUMN IF NOT EXISTS modulo text NOT NULL DEFAULT 'terceiro';

  -- O código é único DENTRO do módulo, não no sistema: "CNH" existe nos três.
  -- Derruba o índice antigo (global) antes de criar o novo, por módulo.
  ALTER TABLE cfg_documentos DROP CONSTRAINT IF EXISTS cfg_documentos_codigo_key;
  DROP INDEX IF EXISTS idx_cfg_doc_modulo_codigo;
  CREATE UNIQUE INDEX idx_cfg_doc_modulo_codigo ON cfg_documentos (modulo, codigo);

  -- Documento obrigatório ou opcional. Enquanto o upload não estiver ligado
  -- serve de indicação na tela; quando ligar, vira validação de envio.
  ALTER TABLE cfg_documentos ADD COLUMN IF NOT EXISTS obrigatorio smallint NOT NULL DEFAULT 1;

  -- Documento exigido só QUANDO um campo do formulário estiver preenchido.
  -- Existe por um caso concreto: no agregado a placa da carreta é opcional, mas
  -- o CRLV da carreta é obrigatório — o que só faz sentido se houver carreta.
  -- Guarda o id do campo (ex.: 'placa_carreta'); NULL = sem condição.
  ALTER TABLE cfg_documentos ADD COLUMN IF NOT EXISTS condicionado_a text;

  -- A que o anexo pertence: motorista, veiculo, carreta ou geral. E o que
  -- permite a pesquisa "so do motorista" nao pedir o CRLV da carreta.
  ALTER TABLE cfg_documentos ADD COLUMN IF NOT EXISTS escopo text NOT NULL DEFAULT 'geral';
  ALTER TABLE cfg_documentos DROP CONSTRAINT IF EXISTS cfg_documentos_escopo_check;
  ALTER TABLE cfg_documentos ADD CONSTRAINT cfg_documentos_escopo_check
    CHECK (escopo IN (${ESCOPOS_SQL}));

  -- ------------------------------------------------------------------------
  -- Código canônico dos tipos de documento
  -- (espelho de sql/migrations/002_tipos_documento_canonicos.sql)
  --
  -- O mesmo documento tinha um código por módulo, porque cada lista de
  -- documentosIniciais foi escrita numa semana diferente:
  --
  --   Direção Segura  CERT_DIRECAO_SEGURA | CURSO_DIRECAO_SEGURA
  --                    | CERTIFICADO_DE_DIRECAO_SEGURA
  --   Acidente rodovia CERTIFICADO_DE_COMO_EVITAR_ACIDENTE_NAS_RODOVIAS
  --                    | CURSO_ACIDENTE_RODOVIA
  --
  -- Isso só incomoda na pergunta que cruza módulos — "este motorista já
  -- entregou o curso?" — que com três códigos responde "não" três vezes. E na
  -- renovação, que procura o documento já enviado pelo código do módulo atual
  -- e não acha o que veio do outro.
  --
  -- O NOT EXISTS não é zelo: (modulo, codigo) é único, e renomear para um
  -- código que o módulo já tem derrubaria a inicialização inteira. Hoje não
  -- há colisão; a guarda é para o dia em que alguém criar o canônico à mão
  -- pela tela de admin antes de isto rodar.
  -- ------------------------------------------------------------------------
  UPDATE cfg_documentos c SET codigo = 'CERT_DIRECAO_SEGURA'
   WHERE codigo IN ('CURSO_DIRECAO_SEGURA', 'CERTIFICADO_DE_DIRECAO_SEGURA')
     AND NOT EXISTS (SELECT 1 FROM cfg_documentos x
                      WHERE x.modulo = c.modulo AND x.codigo = 'CERT_DIRECAO_SEGURA');

  UPDATE cfg_documentos c SET codigo = 'CERT_ACIDENTE_RODOVIA'
   WHERE codigo IN ('CURSO_ACIDENTE_RODOVIA',
                    'CERTIFICADO_DE_COMO_EVITAR_ACIDENTE_NAS_RODOVIAS')
     AND NOT EXISTS (SELECT 1 FROM cfg_documentos x
                      WHERE x.modulo = c.modulo AND x.codigo = 'CERT_ACIDENTE_RODOVIA');

  -- Os documentos JÁ ANEXADOS acompanham o código. Sem isto, o anexo antigo
  -- ficaria órfão do tipo renomeado: a tela procura pelo código novo, não
  -- acha, e pede de novo um documento que a pessoa já entregou.
  UPDATE documentos SET tipo = 'CERT_DIRECAO_SEGURA'
   WHERE tipo IN ('CURSO_DIRECAO_SEGURA', 'CERTIFICADO_DE_DIRECAO_SEGURA');

  UPDATE documentos SET tipo = 'CERT_ACIDENTE_RODOVIA'
   WHERE tipo IN ('CURSO_ACIDENTE_RODOVIA',
                  'CERTIFICADO_DE_COMO_EVITAR_ACIDENTE_NAS_RODOVIAS');

  -- O RESULTADO RDO, com espaço: o único código do sistema fora da convenção,
  -- e o único documento nativo que existia. O nome do ARQUIVO já saía
  -- "RESULTADO_RDO.pdf" (higienizar() trocava o espaço); era o código no banco
  -- que discordava do arquivo.
  UPDATE documentos SET tipo = 'RESULTADO_RDO' WHERE tipo = 'RESULTADO RDO';

  -- Regra geral para o que escapar: espaço e hífen viram "_". Não cobre
  -- acento (que o Postgres normalizaria diferente do Node); nenhum código em
  -- uso tem acento, e canonico() cuida dos que chegarem.
  UPDATE documentos
     SET tipo = upper(regexp_replace(trim(tipo), '[^A-Za-z0-9]+', '_', 'g'))
   WHERE tipo <> upper(regexp_replace(trim(tipo), '[^A-Za-z0-9]+', '_', 'g'));

  -- Matriz documento x operação. Chave composta impede vínculo duplicado, e o
  -- CASCADE limpa os vínculos quando um documento ou operação é excluído.
  CREATE TABLE IF NOT EXISTS cfg_documento_operacao (
    documento_id  integer NOT NULL REFERENCES cfg_documentos(id) ON DELETE CASCADE,
    operacao_id   integer NOT NULL REFERENCES cfg_operacoes(id)  ON DELETE CASCADE,
    PRIMARY KEY (documento_id, operacao_id)
  );

  -- PERGUNTAS (campos) de cada formulário.
  --
  -- Antes viviam só em src/campos.js: acrescentar uma pergunta exigia deploy.
  -- Agora a especificação mora aqui e o admin edita pela tela; o código
  -- continua dono das REGRAS de cada tipo (como se valida um CPF), que é
  -- lógica, não configuração.
  CREATE TABLE IF NOT EXISTS cfg_campos (
    id           integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    modulo       text    NOT NULL,
    campo_id     text    NOT NULL,   -- identificador técnico: condutor_cpf, placa_cavalo...
    rotulo       text    NOT NULL,
    tipo         text    NOT NULL DEFAULT 'texto'
                      CHECK (tipo IN (${TIPOS_CAMPO_SQL})),
    secao        text    NOT NULL DEFAULT 'Dados',
    icone        text,
    obrigatorio  smallint NOT NULL DEFAULT 0,
    ativo        smallint NOT NULL DEFAULT 1,
    ordem        integer NOT NULL DEFAULT 0,
    largura      text,                -- 'larga' ocupa a linha inteira
    dica         text,
    placeholder  text,
    opcoes       text,                -- JSON com a lista, quando tipo = 'selecao'
    max_tamanho  integer,
    criado_em    text    NOT NULL DEFAULT ${AGORA_SQL}
  );

  -- O identificador é único DENTRO do módulo: "cpf" pode existir em vários.
  DROP INDEX IF EXISTS idx_cfg_campos_modulo_campo;
  CREATE UNIQUE INDEX idx_cfg_campos_modulo_campo ON cfg_campos (modulo, campo_id);

  -- Colunas e CHECKs acrescentados depois. Ficam DEPOIS do CREATE TABLE:
  -- antes estavam ~400 linhas acima, o que quebrava o boot num banco vazio
  -- (ALTER em tabela que ainda nao existia). Em banco existente nada muda:
  -- tudo aqui e idempotente. (18/12/2026)
  -- Campo do qual OUTRA COISA depende: alimenta tabela estruturada, nomeia
  -- pasta de anexo ou entra numa regra. Continua editavel em tudo; so nao pode
  -- ser excluido. Apagar um desses nao daria erro na hora — daria dado
  -- faltando semanas depois, sem ninguem ligar uma coisa a outra.
  ALTER TABLE cfg_campos ADD COLUMN IF NOT EXISTS sistema integer NOT NULL DEFAULT 0;

  -- O CHECK do tipo foi criado com a lista curta e nao acompanha ALTER de
  -- coluna: precisa ser derrubado e recriado a partir da lista atual.
  ALTER TABLE cfg_campos DROP CONSTRAINT IF EXISTS cfg_campos_tipo_check;
  ALTER TABLE cfg_campos ADD CONSTRAINT cfg_campos_tipo_check
    CHECK (tipo IN (${TIPOS_CAMPO_SQL}));

  -- A que a pergunta pertence: motorista, veiculo, carreta ou geral. E o que
  -- permite a pesquisa "so do motorista" nao perguntar a placa da carreta.
  -- O padrao e "geral" (aparece sempre), que e o comportamento de antes.
  ALTER TABLE cfg_campos ADD COLUMN IF NOT EXISTS escopo text NOT NULL DEFAULT 'geral';
  ALTER TABLE cfg_campos DROP CONSTRAINT IF EXISTS cfg_campos_escopo_check;
  ALTER TABLE cfg_campos ADD CONSTRAINT cfg_campos_escopo_check
    CHECK (escopo IN (${ESCOPOS_SQL}));

  -- ======================================================================
  -- TABELAS DOS MÓDULOS DE CADASTRO
  --
  -- Uma por módulo, geradas a partir de src/modulos.js. Acrescentar um módulo
  -- lá cria a tabela aqui automaticamente, na próxima inicialização.
  -- ======================================================================
  ${TABELAS_DOS_MODULOS}
  CREATE INDEX IF NOT EXISTS idx_condutores_cnh_validade
    ON condutores (cnh_validade);
  CREATE INDEX IF NOT EXISTS idx_solic_cadastro_condutor
    ON solicitacao_cadastro (condutor_id);

  -- ======================================================================
  -- TENTATIVAS DE LOGIN — freio de força bruta (ver src/limite-login.js)
  --
  -- Uma linha por chave ("login:email:<e-mail>" ou "login:ip:<ip>"). Não é
  -- histórico: o próprio módulo apaga a linha no login certo e varre o que
  -- passou da janela. Precisa ficar no banco porque no Vercel cada requisição
  -- pode cair numa instância diferente — contador em memória não contaria.
  -- ======================================================================
  CREATE TABLE IF NOT EXISTS login_tentativas (
    chave         text PRIMARY KEY,
    tentativas    integer NOT NULL DEFAULT 0,
    janela_em     text NOT NULL DEFAULT ${AGORA_SQL},
    bloqueado_ate text
  );

  -- ======================================================================
  -- BLACKLIST JOMED — proprietários que a diretoria recusou
  --
  -- Tabela PRÓPRIA, e não uma coluna "bloqueado" em proprietarios: o bloqueio
  -- chega ANTES do cadastro. A diretoria manda bloquear um CPF que nunca foi
  -- cadastrado — justamente para que não seja. Uma coluna exigiria inventar
  -- um proprietário sem nome, sem telefone e sem cadastro nenhum só para ter
  -- onde marcar o bit.
  --
  -- O documento é guardado SÓ COM DÍGITOS, porque é assim que ele é
  -- comparado: o mesmo CNPJ chega "12.345.678/0001-95" de um lado e
  -- "12345678000195" do outro, e um bloqueio que falha por causa de pontuação
  -- é pior do que bloqueio nenhum.
  -- ======================================================================
  CREATE TABLE IF NOT EXISTS blacklist (
    id              integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    documento       text NOT NULL,        -- CPF ou CNPJ do proprietário, só dígitos
    nome            text,                 -- como a pessoa é conhecida (ajuda a conferir)
    bloqueado_por   text NOT NULL,        -- quem DECIDIU (lista de src/blacklist.js)
    motivo          text NOT NULL,
    criado_por      text,                 -- e-mail de quem DIGITOU no Portal
    criado_em       text NOT NULL DEFAULT ${AGORA_SQL},
    liberado_em     text,                 -- preenchido no desbloqueio; a linha fica
    liberado_por    text,
    liberado_motivo text
  );

  -- Um bloqueio ATIVO por documento. Parcial de propósito: o mesmo CPF pode
  -- ter sido bloqueado, liberado e bloqueado de novo — o histórico são várias
  -- linhas, e só a atual conta.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_blacklist_ativo
    ON blacklist (documento) WHERE liberado_em IS NULL;

  -- O histórico de um documento (as linhas já liberadas), para a tela.
  CREATE INDEX IF NOT EXISTS idx_blacklist_documento
    ON blacklist (documento);

  -- ======================================================================
  -- PESQUISA BRK — o que a BrasilRisk respondeu sobre cada motorista
  --
  -- Espelho de sql/migrations/004_pesquisa_brk.sql (leia lá o porquê de cada
  -- decisão). Resumo: pesquisa_brk é o CACHE (uma linha por CPF, a última
  -- resposta real); pesquisa_brk_chamadas conta as chamadas para o freio de
  -- ritmo valer em serverless, onde contador em memória não conta nada.
  -- Sem chave estrangeira para condutores, de propósito. "apto" anulável:
  -- sem dado nunca vira "reprovado".
  -- ======================================================================
  CREATE TABLE IF NOT EXISTS pesquisa_brk (
    id              integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cpf             text NOT NULL UNIQUE,   -- só dígitos
    apto            boolean,
    mensagem        text,
    codigo_retorno  text,
    codigo_pesquisa text,
    data_pesquisa   text,                   -- AAAA-MM-DD
    data_validade   text,                   -- AAAA-MM-DD
    consultado_em   text NOT NULL DEFAULT ${AGORA_SQL},
    consultado_por  text
  );

  CREATE TABLE IF NOT EXISTS pesquisa_brk_chamadas (
    id         integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    em         text NOT NULL,
    por        text,
    resultado  text
  );

  CREATE INDEX IF NOT EXISTS idx_pesquisa_brk_chamadas_em
    ON pesquisa_brk_chamadas (em);

  CREATE INDEX IF NOT EXISTS idx_pesquisa_brk_validade
    ON pesquisa_brk (data_validade);

  -- ======================================================================
  -- PESQUISA OPENTECH — validade da PESQUISA de motorista na OpenTech (2ª
  -- gerenciadora da tela Pesquisa GR), por CPF. Irmã da pesquisa_brk.
  --
  -- Espelho de sql/migrations/005_pesquisa_opentech.sql. A OpenTech responde
  -- via sgrConsultarMotoristaVeiculos (CPF + placa) e devolve situação
  -- (DSSITUACAO) e validade (DTEXPIRACAO). O coletor da VM grava aqui; a tela
  -- lê (cache). SEM dado pessoal além do CPF: nada de nome nem do campo SENHA.
  -- "apto"/"situacao" anuláveis: sem dado nunca vira reprovado.
  -- ======================================================================
  CREATE TABLE IF NOT EXISTS pesquisa_opentech (
    id                 integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    cpf                text NOT NULL UNIQUE,   -- só dígitos
    situacao           text,                   -- DSSITUACAO, ex.: "Validado"
    fl_situacao        text,                   -- FLSITPF (código)
    apto               boolean,
    placa_consultada   text,                   -- a pesquisa é CPF+placa
    situacao_veiculo   text,                   -- FLSITVEIC
    qt_viagens         text,
    qt_viagens_cliente text,
    motivo             text,
    data_pesquisa      text,                   -- DTCONSULTA, AAAA-MM-DD
    data_validade      text,                   -- DTEXPIRACAO, AAAA-MM-DD
    return_id          text,
    mensagem           text,
    consultado_em      text NOT NULL DEFAULT ${AGORA_SQL},
    consultado_por     text
  );

  CREATE TABLE IF NOT EXISTS pesquisa_opentech_chamadas (
    id         integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    em         text NOT NULL,
    por        text,
    resultado  text
  );

  CREATE INDEX IF NOT EXISTS idx_pesquisa_opentech_chamadas_em
    ON pesquisa_opentech_chamadas (em);

  CREATE INDEX IF NOT EXISTS idx_pesquisa_opentech_validade
    ON pesquisa_opentech (data_validade);
`;

// --------------------------------------------------------------------------
// Row Level Security (RLS) — fecha o schema "public" para a API HTTP
//
// O Supabase expõe o schema "public" por HTTP (PostgREST), e todo papel "anon"
// / "authenticated" nasce com permissão sobre a tabela criada ali. Este sistema
// NÃO usa essa API — fala com o banco por TCP como o papel "postgres" — mas a
// porta ficava aberta: com a anon key do projeto dava para ler "usuarios"
// (hash de senha) e "sessoes".
//
// Duas travas, nesta ordem: RLS ligada SEM política nenhuma (quem entra pelo
// PostgREST não lê nem escreve nada) e as permissões revogadas (para o caso de
// alguém criar política depois sem medir o alcance).
//
// A aplicação não sente: o papel "postgres" tem BYPASSRLS, e o "service_role"
// que o Storage usa também.
//
// Roda a cada inicialização, junto do schema, de propósito: tabela nova entra
// já protegida — sem isso o alerta do Advisor voltava a cada módulo novo.
// --------------------------------------------------------------------------
const RLS_SQL = `
  DO $rls$
  DECLARE
    t record;
  BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);

      -- Revogar de papel inexistente é erro, e num PostgreSQL comum (fora do
      -- Supabase) esses dois não existem: o schema não deve falhar por isso.
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', t.tablename);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t.tablename);
      END IF;
    END LOOP;

    -- Views do schema public: o DROP+CREATE / CREATE OR REPLACE das views roda no
    -- SCHEMA_SQL (antes deste bloco) e as recria abertas — o Supabase reconcede a
    -- anon/authenticated no objeto novo. Aqui elas são fechadas a cada boot:
    -- SECURITY INVOKER (respeitam as permissões de quem consulta, não as do dono)
    -- e sem grant para anon/authenticated. Cobre também qualquer view futura.
    FOR t IN SELECT viewname FROM pg_views WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', t.viewname);
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', t.viewname);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t.viewname);
      END IF;
    END LOOP;
  END
  $rls$;
`;

let readyPromise = null;

function ensureReady() {
  if (!readyPromise) {
    readyPromise = pool.query(SCHEMA_SQL + RLS_SQL).catch((err) => {
      // Se falhar, não memoriza o erro: a próxima consulta tenta de novo.
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

// --------------------------------------------------------------------------
// Wrapper estilo "prepared statement", assíncrono.
//
//   await prepare(sql).get(a, b)   -> primeira linha (objeto) ou undefined
//   await prepare(sql).all(a, b)   -> array de linhas (objetos)
//   await prepare(sql).run(a, b)   -> { changes, lastInsertRowid }
//
// Em "run", lastInsertRowid vem do "RETURNING id" quando a consulta o pede
// (os INSERTs de usuarios/solicitacoes pedem); caso contrário é null.
// --------------------------------------------------------------------------
/**
 * A falha foi ao CONSEGUIR a conexão, antes de a consulta ser enviada?
 *
 * Essa distinção decide se dá para tentar de novo. Aqui o banco nunca viu a
 * consulta, então repetir é seguro até para INSERT. Já "Connection terminated
 * unexpectedly" no meio de uma consulta é outra coisa: o INSERT pode ter sido
 * aplicado, e repetir duplicaria — por isso não entra nesta lista.
 */
function falhaAoConectar(err) {
  const m = String((err && err.message) || '');
  return (
    /timeout exceeded when trying to connect/i.test(m) ||
    /Connection terminated due to connection timeout/i.test(m) ||
    /ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(m)
  );
}

const TENTATIVAS = 3;

function prepare(sql) {
  const texto = traduzir(sql);

  /**
   * O pooler do Supabase às vezes demora a entregar conexão — no plano free ele
   * hiberna, e a primeira conexão depois disso estoura o tempo. Sem repetir, a
   * tela mostra "Erro interno" numa falha que passa sozinha em um segundo.
   */
  async function executar(args) {
    await ensureReady();

    let ultimo;
    for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
      try {
        return await pool.query(texto, args);
      } catch (err) {
        if (!falhaAoConectar(err) || tentativa === TENTATIVAS) throw err;
        ultimo = err;
        // Espera crescente: 300ms, 900ms. Curto o bastante para o usuário não
        // perceber, longo o bastante para o pooler acordar.
        await new Promise((r) => setTimeout(r, 300 * Math.pow(3, tentativa - 1)));
        console.warn(`[db] reconectando (tentativa ${tentativa + 1}/${TENTATIVAS}): ${ultimo.message}`);
      }
    }
  }

  return {
    async get(...args) {
      const rs = await executar(args);
      return rs.rows.length ? rs.rows[0] : undefined;
    },
    async all(...args) {
      const rs = await executar(args);
      return rs.rows;
    },
    async run(...args) {
      const rs = await executar(args);
      const primeira = rs.rows && rs.rows.length ? rs.rows[0] : null;
      return {
        changes: rs.rowCount,
        lastInsertRowid: primeira && primeira.id != null ? Number(primeira.id) : null,
      };
    },
  };
}

/**
 * Executa várias consultas numa TRANSAÇÃO, na mesma conexão.
 *
 *   const id = await transacao(async (q) => {
 *     const r = await q('INSERT INTO ... RETURNING id', [a, b]);
 *     await q('INSERT INTO outra ...', [r.rows[0].id]);
 *     return r.rows[0].id;
 *   });
 *
 * COMMIT ao terminar sem erro, ROLLBACK em qualquer exceção. A função "q"
 * recebe SQL no estilo antigo (com "?") e o traduz, igual ao prepare().
 *
 * Necessário porque o cadastro grava em 5 tabelas: se uma falhar, não pode
 * sobrar solicitação órfã sem condutor nem documento.
 */
async function transacao(fn) {
  await ensureReady();
  const cliente = await pool.connect();

  const q = (sql, args = []) => cliente.query(traduzir(sql), args);

  try {
    await cliente.query('BEGIN');
    const resultado = await fn(q);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    cliente.release();
  }
}

/** Encerra o pool (usado pelos scripts de linha de comando). */
async function fechar() {
  await pool.end();
}

module.exports = { prepare, ensureReady, transacao, pool, fechar, AGORA_SQL, traduzir };
