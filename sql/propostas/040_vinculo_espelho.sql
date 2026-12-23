-- Proposta 040 — Proveniência: de onde veio cada valor do cadastro (P5.3)
-- Espelho futuro: src/db.js, bloco "CADASTRO ESTRUTURADO".
--
-- POR QUE. Hoje o cadastro guarda o valor e esquece a origem. Com a memória do
-- P5, o mesmo campo pode chegar por dois caminhos muito diferentes: escolhido
-- de uma lista do Datapar, ou digitado à mão porque o espelho não sabia. São
-- coisas distintas — a primeira tem a grafia canônica e um identificador do
-- outro lado; a segunda é um palpite do usuário, por melhor que seja.
--
-- Sem estas colunas não há como responder duas perguntas que vão ser feitas:
-- "quanto do cadastro já entra pela lista?" (a medida de sucesso do P5.8) e
-- "este proprietário é o mesmo do Datapar ou alguém escreveu parecido?".
--
-- `wr_id` é o identificador do registro no Portal WR/Datapar: `codigo_veiculo`
-- para veículo, `cpf` para condutor, `codigo` do parceiro para proprietário.
-- Fica como texto porque é código de sistema de terceiro, não número nosso —
-- e código de terceiro muda de formato sem avisar.
--
-- `origem_valor` tem DEFAULT 'digitado' de propósito: tudo que já está gravado
-- foi digitado, e essa é a verdade histórica. "Sem dado" não vira 'espelho'.
--
-- Forward idempotente, nenhum dado perdido, nenhuma coluna existente alterada.

ALTER TABLE condutores     ADD COLUMN IF NOT EXISTS wr_id        text;
ALTER TABLE condutores     ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';

ALTER TABLE veiculos       ADD COLUMN IF NOT EXISTS wr_id        text;
ALTER TABLE veiculos       ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';

ALTER TABLE proprietarios  ADD COLUMN IF NOT EXISTS wr_id        text;
ALTER TABLE proprietarios  ADD COLUMN IF NOT EXISTS origem_valor text NOT NULL DEFAULT 'digitado';

-- Só dois valores, e o banco é quem garante. Um terceiro valor entrando por
-- engano (vazio, 'espelho ', 'ESPELHO') arruinaria a medida do P5.8 em
-- silêncio. Os CHECKs são criados fora do ALTER para o arquivo poder rodar
-- duas vezes sem erro.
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

-- Quem veio do espelho tem identificador; quem foi digitado não tem. O índice
-- serve para a conferência do P5.8 e para achar o cadastro pelo lado do WR.
CREATE INDEX IF NOT EXISTS idx_condutores_wr_id    ON condutores    (wr_id) WHERE wr_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_veiculos_wr_id      ON veiculos      (wr_id) WHERE wr_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proprietarios_wr_id ON proprietarios (wr_id) WHERE wr_id IS NOT NULL;

-- @@ROLLBACK@@
DROP INDEX IF EXISTS idx_proprietarios_wr_id;
DROP INDEX IF EXISTS idx_veiculos_wr_id;
DROP INDEX IF EXISTS idx_condutores_wr_id;

ALTER TABLE proprietarios DROP CONSTRAINT IF EXISTS proprietarios_origem_valor_ck;
ALTER TABLE veiculos      DROP CONSTRAINT IF EXISTS veiculos_origem_valor_ck;
ALTER TABLE condutores    DROP CONSTRAINT IF EXISTS condutores_origem_valor_ck;

ALTER TABLE proprietarios DROP COLUMN IF EXISTS origem_valor;
ALTER TABLE proprietarios DROP COLUMN IF EXISTS wr_id;
ALTER TABLE veiculos      DROP COLUMN IF EXISTS origem_valor;
ALTER TABLE veiculos      DROP COLUMN IF EXISTS wr_id;
ALTER TABLE condutores    DROP COLUMN IF EXISTS origem_valor;
ALTER TABLE condutores    DROP COLUMN IF EXISTS wr_id;
