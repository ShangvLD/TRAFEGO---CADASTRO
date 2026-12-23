-- =============================================================================
-- F_06min — F-MÍNIMO para a rota-prova /api/v1/motoristas
-- =============================================================================
-- NÃO APLICADO. NÃO entra no src/db.js. Vai a produção só com o OK do Victor E
-- do Saulo (Bloco B). Enquanto isso é só proposta.
--
-- POR QUE "MÍNIMO": a rota-prova lê public.motoristas_wr pela conexão que o app
-- já usa (pg, papel com BYPASSRLS) e calcula cpf_hash/cnh_situacao no Node. Por
-- isso NÃO precisa de B (public_id: wr_id já é id estável), C (coluna cpf_hash:
-- hash é no Node), D (carimbos: atualizado_em já serve + snapshot por wr_id) nem
-- do schema de views E. A única coisa que falta no banco é ONDE guardar a chave
-- de API (só o hash) e a trilha de acesso. É só isto.
--
-- O QUE FICA DE FORA, de propósito (é o HARDENING = Bloco B, condição de "pronto"
-- para consumo real, ver F_06 completo):
--   - papel sem-login api_cadastro_leitura + grants
--   - view api_cadastro.v1_motoristas sem PII + papel de login só-leitura
-- Enquanto a rota roda pela conexão privilegiada do app, a lista de permissão de
-- campos (src/api-v1.js, mapearMotorista) é a barreira de PII. O hardening troca
-- isso por uma barreira no banco antes de cliente real.
--
-- IMPACTO NO APP: nenhum (schema e tabelas novos, vazios).
-- IDEMPOTENTE: roda 2x sem erro.
-- ROLLBACK: no fim.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS api_cadastro;

-- Garantir que anon/authenticated nunca peguem nada aqui (a chave de API não é
-- a anon key; o acesso é por Bearer validado no Node).
REVOKE ALL ON SCHEMA api_cadastro FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA api_cadastro REVOKE ALL ON TABLES FROM anon, authenticated;

-- Clientes da API. A chave crua NUNCA é guardada; só o hash (sha256 hex).
CREATE TABLE IF NOT EXISTS api_cadastro.api_clientes (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id   uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  nome        text NOT NULL,
  chave_hash  text NOT NULL UNIQUE,     -- sha256 hex da chave de API
  escopos     jsonb NOT NULL DEFAULT '[]'::jsonb,  -- ex.: ["motoristas"] ou ["*"]
  ativo       boolean NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  ultimo_uso  timestamptz
);

-- Trilha de acesso. Sem dado pessoal: filtros guardam cursor/cpf_hash, nunca CPF.
CREATE TABLE IF NOT EXISTS api_cadastro.api_acessos (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id  integer REFERENCES api_cadastro.api_clientes(id),
  rota        text NOT NULL,
  filtros     jsonb,
  linhas      integer,
  http_status integer,
  em          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_api_acessos_em ON api_cadastro.api_acessos(em);

-- Expurgo de retenção (90 dias) — chamável por pg_cron quando houver volume.
CREATE OR REPLACE FUNCTION api_cadastro.expurga_acessos(dias integer DEFAULT 90)
RETURNS integer LANGUAGE sql AS $$
  WITH del AS (
    DELETE FROM api_cadastro.api_acessos
    WHERE em < now() - make_interval(days => dias) RETURNING 1)
  SELECT count(*)::int FROM del;
$$;

COMMIT;

-- -----------------------------------------------------------------------------
-- COMO EMITIR A CHAVE DO PAINEL (Bloco B, fora do repositório):
--   1) gerar uma chave aleatória forte NO CLIENTE/fora de banda (ex.: 32 bytes):
--        node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
--   2) calcular o hash (sha256 hex) dessa chave:
--        node -e "console.log(require('crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" <CHAVE>
--   3) inserir SÓ o hash (a chave crua nunca entra no banco):
--        INSERT INTO api_cadastro.api_clientes (nome, chave_hash, escopos)
--        VALUES ('Painel JOMED', '<HASH_SHA256_HEX>', '["motoristas"]'::jsonb);
--   4) entregar a CHAVE CRUA ao Painel fora de banda (não por commit, não por log).
-- REVOGAR:   UPDATE api_cadastro.api_clientes SET ativo=false WHERE nome='Painel JOMED';
-- TROCAR:    inserir nova linha com novo hash, depois desativar a antiga (rotação
--            sem janela sem chave). A chave crua antiga deixa de valer na hora.
-- -----------------------------------------------------------------------------

-- ROLLBACK:
--   DROP FUNCTION IF EXISTS api_cadastro.expurga_acessos(integer);
--   DROP TABLE IF EXISTS api_cadastro.api_acessos;
--   DROP TABLE IF EXISTS api_cadastro.api_clientes;
--   DROP SCHEMA IF EXISTS api_cadastro;  -- só se o hardening (F_06) ainda não entrou
