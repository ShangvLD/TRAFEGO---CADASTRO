-- Proposta 020 — Execução por destino (P3.C)
-- Espelho futuro: src/db.js, bloco novo "DESTINOS" (depois de "SOLICITAÇÕES").
--
-- POR QUE. Hoje o portal sabe se a solicitação foi aprovada, mas não sabe o que
-- aconteceu em CADA sistema de destino. "Cadastrado" é uma palavra só para
-- coisas diferentes: existe no Datapar, foi enviado para a BRK, a OpenTech
-- respondeu. A proposta 003 (P1) resolveu o Datapar com três colunas porque era
-- o único destino; com três destinos, coluna por destino vira bagunça e cada
-- novo cliente exigiria migração. Uma linha por (solicitação, destino) resolve
-- isso sem tocar em `solicitacoes`.
--
-- O QUE NÃO ESTÁ AQUI. Quais destinos se aplicam a cada tipo e vínculo NÃO é
-- dado de banco: é configuração declarativa em `config/destinos.json`, que o
-- Tráfego pode ajustar sem migração. A tabela guarda o que ACONTECEU, não a
-- regra.
--
-- RELAÇÃO COM A PROPOSTA 003. Elas convivem: `solicitacoes.datapar_id` continua
-- sendo a marcação rápida que a tela do responsável já usa, e a linha de destino
-- 'datapar' é o registro completo (quem, quando, erro). Enquanto o P3 não
-- estiver ligado, só a 003 é escrita — nada quebra.
--
-- LGPD: `erro` guarda mensagem SANITIZADA. Nenhum CPF, nome, telefone, endereço
-- ou conteúdo de anexo entra nesta tabela. `id_externo` é o identificador que o
-- destino devolveu (protocolo/ID), não dado pessoal.
--
-- Forward idempotente.

CREATE TABLE IF NOT EXISTS execucao_destino (
  id              serial PRIMARY KEY,
  modulo          text    NOT NULL,
  solicitacao_id  integer NOT NULL,
  destino         text    NOT NULL,
  -- nao_aplicavel: a regra diz que este destino não entra neste cadastro.
  -- Existe de propósito: "não se aplica" e "ainda não foi feito" são coisas
  -- diferentes, e sem a distinção o total nunca fecha.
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
  -- Cadastrado sem identificador não dá para conferir depois: é a mesma regra
  -- que a tela da formalização já aplica no Datapar (P1.6).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'execucao_destino_id_externo_ck') THEN
    ALTER TABLE execucao_destino ADD CONSTRAINT execucao_destino_id_externo_ck
      CHECK (situacao <> 'cadastrado' OR (id_externo IS NOT NULL AND length(trim(id_externo)) > 0));
  END IF;
END $$;

-- Uma linha por (módulo, solicitação, destino). É a trava contra executar duas
-- vezes o mesmo destino para o mesmo cadastro.
CREATE UNIQUE INDEX IF NOT EXISTS execucao_destino_unica
  ON execucao_destino (modulo, solicitacao_id, destino);

CREATE INDEX IF NOT EXISTS execucao_destino_por_situacao
  ON execucao_destino (destino, situacao);

-- @@ROLLBACK@@
DROP INDEX IF EXISTS execucao_destino_por_situacao;
DROP INDEX IF EXISTS execucao_destino_unica;
DROP TABLE IF EXISTS execucao_destino;
