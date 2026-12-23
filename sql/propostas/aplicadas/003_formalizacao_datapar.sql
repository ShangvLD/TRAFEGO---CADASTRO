-- Proposta 003 — Estado "formalizada no Datapar" (P1.6)
-- Espelho futuro: src/db.js, bloco "SOLICITAÇÕES".
--
-- Decisão de produto (Victor): o Datapar é a base mestre. Nem toda solicitação vai
-- pro Datapar — as REPROVADAS não têm segmento de cadastro. Três grupos explícitos:
--   no_datapar     -> cadastro existe no Datapar (datapar_id preenchido ou lote WR)
--   nao_no_datapar -> elegível, ainda não formalizada (conferir)
--   nao_aplicavel  -> status reprovado, sem segmento de cadastro
--
-- "Formalizada no Datapar" = datapar_situacao='no_datapar'. Não mexe no CHECK de
-- status (continua pendente/aprovado/reprovado). Forward idempotente.

ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_id text;
ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS formalizado_em text;
-- DEFAULT para a solicitação NOVA já nascer em um dos três grupos: sem ele,
-- toda entrada do webhook ficaria NULL e os grupos não fechariam com o total.
-- Reprovar depois move para 'nao_aplicavel' (src/solicitacoes.js).
ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_situacao text DEFAULT 'nao_no_datapar';
-- Como a formalização foi registrada: 'manual' (cadastrador digitou o id) ou
-- 'lote-WR' (casamento automático com motoristas_wr — prova INDIRETA, sem id).
ALTER TABLE solicitacoes ADD COLUMN IF NOT EXISTS datapar_origem text;

-- CHECKs só se ainda não existirem (idempotente).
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

-- Preenchimento inicial do estado (idempotente: só preenche o que está nulo):
--   reprovado -> nao_aplicavel ; demais -> nao_no_datapar
UPDATE solicitacoes
   SET datapar_situacao = CASE WHEN status = 'reprovado' THEN 'nao_aplicavel' ELSE 'nao_no_datapar' END
 WHERE datapar_situacao IS NULL;

-- @@ROLLBACK@@
ALTER TABLE solicitacoes DROP CONSTRAINT IF EXISTS solic_datapar_origem_chk;
ALTER TABLE solicitacoes DROP CONSTRAINT IF EXISTS solic_datapar_situacao_chk;
ALTER TABLE solicitacoes DROP COLUMN IF EXISTS datapar_origem;
ALTER TABLE solicitacoes DROP COLUMN IF EXISTS datapar_situacao;
ALTER TABLE solicitacoes DROP COLUMN IF EXISTS formalizado_em;
ALTER TABLE solicitacoes DROP COLUMN IF EXISTS datapar_id;
