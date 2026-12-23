-- Proposta 021 — Outbox de execução (P3.E) — NASCE DORMINDO
-- Espelho futuro: src/db.js, bloco novo "DESTINOS".
--
-- POR QUE. Quando o portal passar a mandar cadastro para fora, a pergunta que
-- importa não é "deu certo?", é "o que acontece quando der errado?". Sem fila,
-- uma falha de rede vira cadastro perdido em silêncio, e um clique duplo vira
-- cadastro duplicado no destino. A outbox resolve os dois: a intenção de enviar
-- é gravada ANTES da tentativa, cada tentativa é contada, e a chave de
-- idempotência impede que o mesmo envio entre duas vezes.
--
-- NASCE DORMINDO, e isso é decisão, não preguiça. Nesta rodada nenhum destino
-- real é chamado: o único executor é o conector Fake. O modo padrão de todo
-- destino é `assistido` (uma pessoa digita no sistema de destino e marca o que
-- fez) — ver `config/destinos.json`. Nada aqui liga rede sozinho.
--
-- IDEMPOTÊNCIA por (solicitação, destino, versão do mapa): mudou o mapa, é um
-- envio novo e legítimo; não mudou, é a mesma coisa de novo e não entra.
--
-- LGPD: a outbox NÃO guarda o payload. Guarda a chave de quem enviar, e o
-- conteúdo é remontado na hora a partir da solicitação. Fila é lugar onde dado
-- fica parado muito tempo; dado pessoal não fica parado aqui. `ultimo_erro` é
-- mensagem sanitizada.
--
-- Forward idempotente.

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
  -- Trava contra dois workers pegando a mesma linha. Quem pega carimba aqui;
  -- linha travada há muito tempo é worker que morreu, e volta para a fila.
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

-- A idempotência de verdade: a mesma chave não entra duas vezes.
CREATE UNIQUE INDEX IF NOT EXISTS outbox_execucao_chave_unica
  ON outbox_execucao (chave);

-- O índice que o worker usa para achar o que fazer agora.
CREATE INDEX IF NOT EXISTS outbox_execucao_proxima
  ON outbox_execucao (situacao, proxima_em);

-- @@ROLLBACK@@
DROP INDEX IF EXISTS outbox_execucao_proxima;
DROP INDEX IF EXISTS outbox_execucao_chave_unica;
DROP TABLE IF EXISTS outbox_execucao;
