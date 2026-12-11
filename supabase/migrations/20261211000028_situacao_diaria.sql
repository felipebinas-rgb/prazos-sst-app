-- Evolução do percentual de documentos em dia (painel): uma "foto" por dia de cada conta
-- e de cada empresa (a contratada vê a da própria empresa). Tirada todo dia por pg_cron.

create table public.situacao_diaria (
  id           bigint generated always as identity primary key,
  conta_id     uuid not null references public.contas(id) on delete cascade,
  dia          date not null,
  empresa_id   uuid references public.empresas(id) on delete cascade, -- null = conta inteira
  total        int not null,
  em_dia       int not null,
  vencidos     int not null,
  ate_30_dias  int not null,
  sem_registro int not null
);
create unique index situacao_diaria_unica
  on public.situacao_diaria (conta_id, dia, coalesce(empresa_id, '00000000-0000-0000-0000-000000000000'::uuid));

alter table public.situacao_diaria enable row level security;
create policy conta_isolada on public.situacao_diaria as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
create policy situacao_ler on public.situacao_diaria for select to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
revoke all on public.situacao_diaria from anon, authenticated;
grant select on public.situacao_diaria to authenticated;

-- Calcula pela própria view obrigacoes (mesma regra do painel), vendo cada conta
-- como um administrador ativo dela. Refazer no mesmo dia substitui a foto do dia.
create or replace function public.fotografar_situacao()
returns integer language plpgsql security definer set search_path = public as $$
declare
  c record;
  n integer := 0;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  for c in
    select distinct on (p.conta_id) p.conta_id, p.id as admin_id
      from public.profiles p
      join public.contas ct on ct.id = p.conta_id
     where p.papel = 'admin' and p.ativo
     order by p.conta_id, p.id
  loop
    perform set_config('request.jwt.claim.sub', c.admin_id::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', c.admin_id, 'role', 'authenticated')::text, true);
    delete from public.situacao_diaria s where s.conta_id = c.conta_id and s.dia = hoje;
    insert into public.situacao_diaria (conta_id, dia, empresa_id, total, em_dia, vencidos, ate_30_dias, sem_registro)
    select c.conta_id, hoje, x.empresa_id, count(*),
           count(*) filter (where x.situacao not in ('venc', 'pend')),
           count(*) filter (where x.situacao = 'venc'),
           count(*) filter (where x.situacao = 'crit'),
           count(*) filter (where x.situacao = 'pend')
      from (
        select o.situacao, g.empresa_id
          from public.obrigacoes o
          cross join lateral (select null::uuid union all select o.empresa_id where o.empresa_id is not null) g(empresa_id)
         where o.situacao <> 'na'
           and o.ref_id in (select id from public.colaboradores where conta_id = c.conta_id
                            union all select id from public.obras where conta_id = c.conta_id
                            union all select id from public.equipamentos where conta_id = c.conta_id
                            union all select id from public.empresas where conta_id = c.conta_id)
      ) x
     group by x.empresa_id;
    n := n + 1;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  return n;
end $$;
revoke all on function public.fotografar_situacao() from public, anon, authenticated;

-- Todo dia às 06:37 (Brasília) = 09:37 UTC; e a primeira foto já agora.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('fotografar-situacao', '37 9 * * *', 'select public.fotografar_situacao()');
  end if;
end $$;
select public.fotografar_situacao();
