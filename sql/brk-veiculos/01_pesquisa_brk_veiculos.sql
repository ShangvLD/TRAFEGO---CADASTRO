-- ============================================================================
-- BRK (BrasilRisk) — VEÍCULOS. Irmão de pesquisa_opentech_veiculos.
-- A BRK tem a operação ConsultarVeiculo (por placa), que devolve o mesmo
-- RetornoConsulta da ConsultarMotorista (Status/CodigoRetorno/DataValidade...).
-- Esta tabela é o cache da validade da pesquisa de VEÍCULO na BRK, chaveado por
-- placa normalizada. Espelha pesquisa_brk (motorista), trocando cpf -> placa e
-- somando a classe (cavalo/carreta).
--
-- Coleta: Edge Function coletor-brk-veiculos (IP do Supabase) + pg_cron.
-- ATENÇÃO: a BRK costuma liberar acesso por IP fixo (é por isso que a carga de
-- MOTORISTA roda na VM, cujo IP é liberado). Validar se o Edge alcança a BRK
-- antes de ligar o cron; se recusar por IP, a coleta migra para a VM.
-- ============================================================================

create table if not exists public.pesquisa_brk_veiculos (
  id              bigint generated always as identity primary key,
  placa           text not null unique,
  classe          text,
  apto            boolean,
  mensagem        text,
  codigo_retorno  text,
  codigo_pesquisa text,
  data_pesquisa   text,
  data_validade   text,
  consultado_em   text,
  consultado_por  text
);

alter table public.pesquisa_brk_veiculos enable row level security;
-- Sem policy: só o service_role (Edge/coletor e o backend) enxerga. Igual às
-- demais tabelas de pesquisa.

-- Token de guarda do coletor (header x-coletor-token). Gerado aqui, aleatório;
-- o backend nunca precisa lê-lo. Não sobrescreve se já existir.
insert into public.app_config (chave, valor)
select 'coletor_brk_token', replace(gen_random_uuid()::text, '-', '')
where not exists (select 1 from public.app_config where chave = 'coletor_brk_token');
