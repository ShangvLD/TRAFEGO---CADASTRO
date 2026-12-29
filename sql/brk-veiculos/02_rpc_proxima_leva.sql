-- ============================================================================
-- Fila da coleta BRK de veículo: a próxima leva de placas a consultar.
-- Mesma lógica da opentech_proxima_leva_veiculos: placas da FROTA ATIVA do WR
-- (robô de veículos), cavalo antes de carreta; primeiro as nunca consultadas
-- (novos), depois as que precisam revalidar (sem validade, vencidas/vencendo em
-- 30 dias, e consultadas há mais de 20h). Placa que saiu da frota ativa não
-- volta para a fila.
-- ============================================================================

create or replace function public.brk_proxima_leva_veiculos(lote integer)
returns table(placa text, classe text, motivo text)
language sql
stable
as $function$
  with base as (
    select regexp_replace(upper(v.placa),'[^A-Z0-9]','','g') as placa,
           case when v.tipo_veiculo ~* 'reboque|carreta|conjunto|container|semi'
                then 'carreta' else 'cavalo' end as classe
    from veiculos_wr v
    where upper(trim(v.situacao)) = 'ATIVA'
      and v.placa is not null
      and regexp_replace(upper(v.placa),'[^A-Z0-9]','','g') ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'
  ),
  novos as (
    select b.placa, b.classe
    from base b
    where not exists (select 1 from pesquisa_brk_veiculos p where p.placa = b.placa)
    order by (b.classe = 'carreta'), b.placa   -- cavalo (false) antes de carreta (true)
    limit lote
  ),
  reval as (
    select p.placa, b.classe
    from pesquisa_brk_veiculos p
    join base b on b.placa = p.placa            -- só placas ainda ativas na frota
    where (p.data_validade is null
           or (p.data_validade ~ '^\d{4}-\d{2}-\d{2}'
               and p.data_validade <= to_char(now() + interval '30 days','YYYY-MM-DD')))
      and (p.consultado_em is null
           or p.consultado_em < to_char(now() - interval '20 hours','YYYY-MM-DD HH24:MI:SS'))
    order by coalesce(nullif(p.data_validade,''),'0000-00-00'), p.consultado_em
    limit greatest(lote - (select count(*) from novos), 0)
  )
  select placa, classe, 'novo'::text     as motivo from novos
  union all
  select placa, classe, 'revalida'::text as motivo from reval;
$function$;
