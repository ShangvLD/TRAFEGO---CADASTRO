-- Proposta 010 — Versão do formulário gravada junto com a resposta (P2.A)
-- Espelho futuro: src/db.js, blocos "SOLICITAÇÕES" e das tabelas de módulo.
--
-- POR QUE. O conteúdo das respostas muda com o tempo: campo novo, campo que sai,
-- rótulo que troca de nome. Hoje nada registra COM QUAL formulário a resposta foi
-- preenchida, então uma leitura futura não sabe se a ausência de um campo é
-- "a pessoa não preencheu" ou "o campo nem existia ainda". `schema_version` é o
-- que permite ler o histórico sem adivinhar — e é o que o modelo canônico
-- (src/canonico.js) carimba em toda gravação nova.
--
-- Começa em 1 para tudo que já existe: a primeira versão é a de hoje.
-- Forward idempotente, nenhum dado perdido.

ALTER TABLE solicitacoes            ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;
ALTER TABLE solicitacoes_agregado   ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;
ALTER TABLE solicitacoes_candidato  ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;

-- @@ROLLBACK@@
ALTER TABLE solicitacoes_candidato  DROP COLUMN IF EXISTS schema_version;
ALTER TABLE solicitacoes_agregado   DROP COLUMN IF EXISTS schema_version;
ALTER TABLE solicitacoes            DROP COLUMN IF EXISTS schema_version;
