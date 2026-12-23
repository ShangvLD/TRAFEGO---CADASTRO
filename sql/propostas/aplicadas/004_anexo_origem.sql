-- Proposta 004 — Origem do anexo (P1.7, encaixe de retenção)
-- Espelho futuro: src/db.js, bloco "Documentos".
--
-- Decisão (Etapa 2, item c): por ora só o ponto de encaixe; não copiar nada do
-- SharePoint. Esta coluna permite marcar onde o anexo vive, sem mover arquivos.
--   sharepoint -> link do Forms (padrão dos anexos atuais)
--   supabase   -> objeto no bucket privado
--   migrado    -> copiado do SharePoint para o Supabase
-- Forward idempotente, nenhum dado alterado.

--
-- ATENCAO - ARMADILHA ENCONTRADA NO TESTE (22/12/2026). A view `vw_documentos`
-- e `SELECT d.*, ...` sobre `documentos`. Acrescentar QUALQUER coluna a tabela
-- muda a ordem das colunas da view, e `CREATE OR REPLACE VIEW` nao aceita isso
-- ("cannot change name of view column"). Como o `db.js` recria essa view a cada
-- boot, aplicar so o ALTER faria o aplicativo PARAR DE SUBIR no proximo deploy.
-- Por isso a view e derrubada e recriada aqui, com a mesma definicao do db.js.
-- Nenhuma rota do portal le essa view - ela existe para consulta no SQL Editor.

DROP VIEW IF EXISTS vw_documentos;

ALTER TABLE documentos ADD COLUMN IF NOT EXISTS origem_anexo text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'documentos_origem_anexo_chk'
  ) THEN
    ALTER TABLE documentos
      ADD CONSTRAINT documentos_origem_anexo_chk
      CHECK (origem_anexo IS NULL OR origem_anexo IN ('sharepoint','supabase','migrado'));
  END IF;
END $$;

-- Mesma definicao de src/db.js (bloco vw_documentos). Se la mudar, muda aqui.
CREATE VIEW vw_documentos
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

-- @@ROLLBACK@@
DROP VIEW IF EXISTS vw_documentos;
ALTER TABLE documentos DROP CONSTRAINT IF EXISTS documentos_origem_anexo_chk;
ALTER TABLE documentos DROP COLUMN IF EXISTS origem_anexo;
CREATE VIEW vw_documentos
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
