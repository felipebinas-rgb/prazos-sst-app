-- =====================================================================
-- "N/A" (não se aplica): a equipe interna marca que um documento não se
-- aplica a um item (empresa, colaborador, obra, equipamento). Ele aparece
-- como "Não se aplica", sai das contagens e dos avisos, e pode ser desfeito.
-- =====================================================================
create table public.nao_aplica (
  conta_id   uuid not null default public.minha_conta() references public.contas(id) on delete cascade,
  tipo_id    text not null,
  ref_id     uuid not null,
  motivo     text,
  criado_por uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em  timestamptz not null default now(),
  primary key (conta_id, tipo_id, ref_id),
  foreign key (conta_id, tipo_id) references public.tipos_documento(conta_id, id) on delete cascade
);
alter table public.nao_aplica enable row level security;
create policy conta_isolada on public.nao_aplica as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
create policy na_ler on public.nao_aplica for select to authenticated using (true);
create policy na_interna_marcar on public.nao_aplica for insert to authenticated with check (public.eh_equipe_interna());
create policy na_interna_desfazer on public.nao_aplica for delete to authenticated using (public.eh_equipe_interna());
grant select, insert, delete on public.nao_aplica to authenticated;
grant select, insert, update, delete on public.nao_aplica to service_role;

create or replace view public.obrigacoes with (security_invoker = true) as
with base as (
  select m.tipo_id, 'colaborador'::text as alvo, c.id as ref_id, c.nome as ref_nome,
         c.obra_id, c.empresa_id, c.conta_id
    from public.colaboradores c
    join public.matriz m on m.funcao_id = c.funcao_id and m.conta_id = c.conta_id
   where c.ativo
  union all
  select ot.tipo_id, 'obra', o.id, o.nome, o.id, null::uuid, o.conta_id
    from public.obras o
    join public.obra_tipos ot on ot.obra_id = o.id and ot.conta_id = o.conta_id
   where o.ativa and public.eh_equipe_interna()
  union all
  select et.tipo_id, 'equipamento', e.id, e.nome, e.obra_id, null::uuid, e.conta_id
    from public.equipamentos e
    join public.equipamento_tipos et on et.equipamento_id = e.id and et.conta_id = e.conta_id
   where e.ativo
  union all
  select t.id, 'empresa', em.id, em.nome, null::uuid, em.id, em.conta_id
    from public.empresas em
    join public.tipos_documento t on t.conta_id = em.conta_id
   where t.alvo = 'empresa' and not em.propria and em.ativa  -- contratadas
  union all
  -- Empresa própria: sempre a mesma lista dos documentos de obra
  select t.id, 'empresa', em.id, em.nome, null::uuid, em.id, em.conta_id
    from public.empresas em
    join public.tipos_documento t on t.conta_id = em.conta_id
   where t.alvo = 'obra' and em.propria and em.ativa and public.eh_equipe_interna()
),
ultimo as (
  select distinct on (r.conta_id, r.tipo_id, r.ref_id) r.*
    from public.registros r
   order by r.conta_id, r.tipo_id, r.ref_id, r.emissao desc, r.criado_em desc
)
select b.tipo_id, b.alvo, b.ref_id, b.ref_nome, b.obra_id, b.empresa_id,
       t.nome as tipo_nome, t.base_legal, t.meses,
       u.id as registro_id, u.emissao, u.vencimento, u.responsavel, u.anexo_path,
       (u.vencimento - current_date) as dias,
       case
         when na.tipo_id is not null               then 'na'
         when u.id is null                         then 'pend'
         when u.vencimento < current_date          then 'venc'
         when u.vencimento - current_date <= 30    then 'crit'
         when u.vencimento - current_date <= 90    then 'aten'
         else 'ok'
       end as situacao,
       t.aviso1, t.aviso2, t.aviso3
  from base b
  join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
  left join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id
  left join public.nao_aplica na on na.conta_id = b.conta_id and na.tipo_id = b.tipo_id and na.ref_id = b.ref_id;

grant select on public.obrigacoes to authenticated;

create or replace function public.alertas_do_dia()
returns table (conta_id uuid, registro_id uuid, nivel int, alvo text, ref_id uuid, ref_nome text,
               tipo_nome text, vencimento date, dias int, empresa_id uuid, obra_nome text)
language sql stable security definer set search_path = public as $$
  with base as (
    select m.tipo_id, 'colaborador'::text as alvo, c.id as ref_id, c.nome as ref_nome, c.obra_id, c.empresa_id, c.conta_id
      from public.colaboradores c
      join public.matriz m on m.funcao_id = c.funcao_id and m.conta_id = c.conta_id
     where c.ativo
    union all
    select ot.tipo_id, 'obra', o.id, o.nome, o.id, null::uuid, o.conta_id
      from public.obras o
      join public.obra_tipos ot on ot.obra_id = o.id and ot.conta_id = o.conta_id
     where o.ativa
    union all
    select et.tipo_id, 'equipamento', e.id, e.nome, e.obra_id, null::uuid, e.conta_id
      from public.equipamentos e
      join public.equipamento_tipos et on et.equipamento_id = e.id and et.conta_id = e.conta_id
     where e.ativo
    union all
    select t.id, 'empresa', em.id, em.nome, null::uuid, em.id, em.conta_id
      from public.empresas em
      join public.tipos_documento t on t.conta_id = em.conta_id
     where t.alvo = 'empresa' and not em.propria and em.ativa
    union all
    select t.id, 'empresa', em.id, em.nome, null::uuid, em.id, em.conta_id
      from public.empresas em
      join public.tipos_documento t on t.conta_id = em.conta_id
     where t.alvo = 'obra' and em.propria and em.ativa
  ),
  ultimo as (
    select distinct on (r.conta_id, r.tipo_id, r.ref_id) r.*
      from public.registros r
     order by r.conta_id, r.tipo_id, r.ref_id, r.emissao desc, r.criado_em desc
  ),
  itens as (
    select b.*, t.nome as tipo_nome, u.id as registro_id, u.vencimento,
           (u.vencimento - current_date) as dias,
           case when u.vencimento < current_date then 4
                else (case when t.aviso1 is not null and u.vencimento - current_date <= t.aviso1 then 1 else 0 end
                    + case when t.aviso2 is not null and u.vencimento - current_date <= t.aviso2 then 1 else 0 end
                    + case when t.aviso3 is not null and u.vencimento - current_date <= t.aviso3 then 1 else 0 end)
           end as nivel
      from base b
      join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
      join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id
  )
  select i.conta_id, i.registro_id, i.nivel, i.alvo, i.ref_id, i.ref_nome, i.tipo_nome, i.vencimento, i.dias,
         i.empresa_id, o.nome
    from itens i
    join public.contas c on c.id = i.conta_id
    left join public.obras o on o.id = i.obra_id
    left join public.alertas_enviados a on a.registro_id = i.registro_id
   where i.nivel > coalesce(a.nivel, 0)
     and not exists (select 1 from public.nao_aplica n
                      where n.conta_id = i.conta_id and n.tipo_id = i.tipo_id and n.ref_id = i.ref_id)
     and (c.situacao = 'ativa' or (c.situacao = 'teste' and c.teste_ate >= current_date))
   order by i.conta_id, i.dias;
$$;
revoke all on function public.alertas_do_dia() from public, anon, authenticated;
grant execute on function public.alertas_do_dia() to service_role;
