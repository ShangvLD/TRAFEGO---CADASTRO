-- Proposta 005 — Intenção de upload (P1.3, atomicidade e conciliação)
-- Espelho futuro: src/db.js, bloco "Documentos".
--
-- O PROBLEMA. Enviar um anexo são DUAS requisições HTTP independentes: o
-- navegador pede a URL assinada e manda o arquivo direto ao Supabase, e só
-- DEPOIS chama /registrar, que grava a linha em `documentos`. Se a segunda não
-- acontece (aba fechada, rede cai, erro de JS), o objeto fica no bucket sem
-- registro — invisível ao portal, pago, e com dado pessoal dentro. Hoje há 12
-- objetos assim, todos do formato legado.
--
-- POR QUE UMA TABELA SEPARADA, e não uma coluna em `documentos`. Uma coluna
-- `situacao='pendente'` obrigaria TODA leitura de documento (em documentos.js,
-- cadastros.js, db.js, migrar-storage.js, sincronizar-canal.js) a filtrar a
-- linha pendente; esquecer um lugar mostraria um anexo que talvez nem exista.
-- Uma tabela à parte é estritamente aditiva: nenhuma consulta de hoje muda.
--
-- COMO FUNCIONA. `prepararEnvio` grava a intenção aqui antes de devolver a URL
-- assinada; `registrar` apaga a linha quando o documento entra de verdade. O
-- que sobra é exatamente a lista de uploads que não fecharam — com metadados
-- suficientes para o script de conciliação ADOTAR o arquivo (criar o registro)
-- em vez de só apontar o órfão.
--
-- Sem dado pessoal: guarda caminho, tipo e ids, nunca nome nem CPF (o nome da
-- pessoa ainda aparece no caminho antigo; é o P1 do caminho opaco que resolve).
-- Forward idempotente, nenhum dado alterado.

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

-- @@ROLLBACK@@
DROP INDEX IF EXISTS idx_upload_pendente_criado_em;
DROP TABLE IF EXISTS upload_pendente;
