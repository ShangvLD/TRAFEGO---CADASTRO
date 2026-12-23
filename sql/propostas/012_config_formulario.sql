-- Proposta 012 — Limpeza da configuração dos formulários (P2.C)
-- NÃO tem espelho em src/db.js: isto é CONFIGURAÇÃO (linha de tabela), não schema.
-- Dá para fazer tudo isto pela tela /admin/formulario; o arquivo existe para a
-- mudança ser conferida antes e aplicada de uma vez, e para ficar registrada.
--
-- Duas correções levantadas na auditoria do formulário nativo:
--
-- 1. NÚMERO DA CNH, no terceiro, está DESATIVADO (`cfg_campos.ativo = 0`). Por
--    isso `condutores.cnh_numero` sai sempre nulo: o formulário não pergunta.
--    BRK e Rodopar usam o número da CNH — sem ele, alguém digita à mão depois,
--    lendo do anexo. Entra como campo OPCIONAL: tornar obrigatório de uma vez
--    travaria o envio de quem não tem a CNH em mãos, e isso é decisão sua.
--
-- 2. AGREGADO tem DOIS códigos de documento para o mesmo papel, ambos ativos e
--    na mesma ordem — o formulário mostra dois campos de upload para a mesma
--    coisa:
--       CERT_DIRECAO_SEGURA  e  CURSO_DIRECAO_SEGURA   (ordem 4)
--       CERT_ACIDENTE_RODOVIA e CURSO_ACIDENTE_RODOVIA (ordem 5)
--    Mantemos o `CERT_*`, que é o código que o terceiro e o candidato já usam
--    (um código por documento em todos os módulos), e DESATIVAMOS o `CURSO_*`.
--
-- POR QUE DESATIVAR EM VEZ DE APAGAR. Se algum anexo já foi gravado com o
-- código `CURSO_*`, apagar a configuração deixaria o documento órfão de rótulo
-- na tela. Desativado, ele some do formulário e continua legível no histórico.
-- A query de conferência abaixo diz se existe algum.
--
-- Forward idempotente; nenhum documento é tocado.

-- Conferência (rode antes, só leitura — deve voltar 0 para apagar com segurança):
--   SELECT tipo, count(*) FROM documentos
--    WHERE tipo IN ('CURSO_DIRECAO_SEGURA','CURSO_ACIDENTE_RODOVIA') GROUP BY tipo;

-- 1. Número da CNH volta ao formulário do terceiro, como opcional.
UPDATE cfg_campos
   SET ativo = 1, obrigatorio = 0
 WHERE modulo = 'terceiro' AND campo_id = 'cnh_numero' AND ativo = 0;

-- 2. Os códigos duplicados do agregado saem do formulário.
UPDATE cfg_documentos
   SET ativo = 0
 WHERE modulo = 'agregado'
   AND codigo IN ('CURSO_DIRECAO_SEGURA', 'CURSO_ACIDENTE_RODOVIA')
   AND ativo = 1;

-- @@ROLLBACK@@
UPDATE cfg_campos
   SET ativo = 0
 WHERE modulo = 'terceiro' AND campo_id = 'cnh_numero';

UPDATE cfg_documentos
   SET ativo = 1
 WHERE modulo = 'agregado'
   AND codigo IN ('CURSO_DIRECAO_SEGURA', 'CURSO_ACIDENTE_RODOVIA');
