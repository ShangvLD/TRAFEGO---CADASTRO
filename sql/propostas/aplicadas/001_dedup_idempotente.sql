-- Proposta 001 — Deduplicação idempotente do webhook do Forms (P1.1)
-- Espelho futuro: src/db.js, bloco "SOLICITAÇÕES".
--
-- Problema (Etapa 1): origem_id é nulo em 100% das solicitações porque o Power
-- Automate não envia o campo. Sem valor, o dedup por origem_id nunca dispara e
-- reenvios entram como linhas novas.
-- Correção: uma chave determinística (hash no servidor) com índice único parcial,
-- como rede de segurança quando origem_id faltar. origem_id continua prioritário.
--
-- Forward é idempotente (roda 2x sem erro). Nenhum dado é alterado.

ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS chave_dedup text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_solic_chave_dedup
  ON solicitacoes (chave_dedup) WHERE chave_dedup IS NOT NULL;

-- @@ROLLBACK@@
DROP INDEX IF EXISTS idx_solic_chave_dedup;
ALTER TABLE solicitacoes DROP COLUMN IF EXISTS chave_dedup;
