-- =============================================================================
-- F_07 — Hardening da rota /api/v1: papel de login só-leitura (defesa em profundidade)
-- =============================================================================
-- NÃO APLICADO. Proposta. Condição de CONSUMO REAL (não para a prova). Vai a prod
-- só com o OK do Victor E do Saulo. PRECISA DE TESTE antes (ver ressalva no fim).
--
-- POR QUE NÃO É "VIEW SEM PII"
--   A rota calcula cpf_hash no Node, e para isso LÊ o CPF cru de motoristas_wr. Uma
--   view sem CPF não serve de única fonte: sem CPF não há hash, e o hash não pode
--   sair do banco (o segredo não mora aqui). Então o CPF cru é necessário à rota.
--   O que dá, e vale, é cercar a CONEXÃO: um papel que enxerga SÓ motoristas_wr + as
--   tabelas da API, e nada mais. Se a conexão da rota vazasse, o alcance dela não
--   chega em blacklist, condutores, solicitacoes.detalhes, teste prático, etc.
--   A barreira de PII na SAÍDA continua sendo a lista de permissão no Node
--   (mapearMotorista em src/api-v1.js) — esta proposta reduz o BLAST RADIUS da
--   conexão, que é a outra metade.
--
-- COMO A ROTA USA: o app passa a abrir uma conexão SEPARADA com este papel (env
--   API_V1_DATABASE_URL), em vez da conexão BYPASSRLS do portal, só para /api/v1.
--   A senha do papel vive fora do repo (na connection string, no Secret da Vercel).
-- =============================================================================

BEGIN;

-- Papel de LOGIN só-leitura. A senha é definida FORA daqui (troque o placeholder
-- por um ALTER ROLE ... PASSWORD rodado à parte, ou crie já com a senha e NÃO
-- deixe a senha em commit/arquivo). Aqui fica sem senha utilizável.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'api_cadastro_rota') THEN
    CREATE ROLE api_cadastro_rota LOGIN;
  END IF;
END $$;

-- Parte de zero: nada por herança.
GRANT USAGE ON SCHEMA public, api_cadastro TO api_cadastro_rota;

-- Só o que a rota /api/v1/motoristas realmente toca:
GRANT SELECT ON public.motoristas_wr          TO api_cadastro_rota;  -- fonte da rota
GRANT SELECT ON api_cadastro.api_clientes      TO api_cadastro_rota;  -- validar a chave
GRANT SELECT, INSERT ON api_cadastro.api_acessos TO api_cadastro_rota; -- trilha de acesso
GRANT USAGE ON ALL SEQUENCES IN SCHEMA api_cadastro TO api_cadastro_rota; -- id do insert

-- Garantir que ele NÃO pegue mais nada por default no futuro:
ALTER DEFAULT PRIVILEGES IN SCHEMA public       REVOKE ALL ON TABLES FROM api_cadastro_rota;
ALTER DEFAULT PRIVILEGES IN SCHEMA api_cadastro  REVOKE ALL ON TABLES FROM api_cadastro_rota;

COMMIT;

-- DEFINIR A SENHA (fora de banda, não em commit):
--   ALTER ROLE api_cadastro_rota PASSWORD '<senha-forte>';
-- Depois, montar a connection string dessa role como env API_V1_DATABASE_URL na Vercel.

-- ROLLBACK:
--   REVOKE ALL ON public.motoristas_wr, api_cadastro.api_clientes, api_cadastro.api_acessos
--     FROM api_cadastro_rota;
--   REVOKE USAGE ON SCHEMA public, api_cadastro FROM api_cadastro_rota;
--   DROP ROLE IF EXISTS api_cadastro_rota;

-- -----------------------------------------------------------------------------
-- RESSALVA (ler antes de aplicar): papel de login próprio + Supabase tem detalhe
-- de conexão (pooler x conexão direta, e o papel precisa poder autenticar pelo
-- caminho escolhido). ISSO PRECISA SER TESTADO num banco efêmero/branch antes de
-- produção, junto com a mudança de código que abre a conexão separada
-- (API_V1_DATABASE_URL). Não aplicar no improviso: uma conexão mal configurada
-- derruba a rota. É o próximo passo, com teste — não entra no mesmo empurrão que
-- monta a rota.
-- -----------------------------------------------------------------------------
