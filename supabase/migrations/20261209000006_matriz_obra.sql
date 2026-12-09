-- Matriz obra × documentos (PCMSO, PGR, extintores...).
-- Antes, todo tipo de documento "obra" valia para todas as obras.
-- Agora cada obra tem a sua lista; uma obra nova já nasce com todos marcados.
create table if not exists public.obra_tipos (
  obra_id uuid not null references public.obras(id) on delete cascade,
  tipo_id text not null references public.tipos_documento(id) on delete cascade,
  primary key (obra_id, tipo_id)
);

-- Mantém o comportamento atual: toda obra existente exige todos os documentos de obra
insert into public.obra_tipos (obra_id, tipo_id)
select o.id, t.id from public.obras o cross join public.tipos_documento t
 where t.alvo = 'obra'
on conflict do nothing;

-- Obra nova: já entra com todos os documentos de obra ativos
create or replace function public.obra_tipos_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.obra_tipos (obra_id, tipo_id)
  select new.id, t.id from public.tipos_documento t where t.alvo = 'obra' and t.ativo
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists obra_nova_tipos on public.obras;
create trigger obra_nova_tipos after insert on public.obras
  for each row execute function public.obra_tipos_padrao();

-- Novo tipo de documento de obra: já entra marcado em todas as obras
create or replace function public.tipo_obra_em_todas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.alvo = 'obra' then
    insert into public.obra_tipos (obra_id, tipo_id)
    select o.id, new.id from public.obras o
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists tipo_novo_obras on public.tipos_documento;
create trigger tipo_novo_obras after insert on public.tipos_documento
  for each row execute function public.tipo_obra_em_todas();

alter table public.obra_tipos enable row level security;
drop policy if exists obra_tipos_ler on public.obra_tipos;
create policy obra_tipos_ler on public.obra_tipos for select to authenticated
  using (public.eh_equipe_interna());
drop policy if exists obra_tipos_admin on public.obra_tipos;
create policy obra_tipos_admin on public.obra_tipos for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');
grant select, insert, update, delete on public.obra_tipos to authenticated;
grant select, insert, update, delete on public.obra_tipos to service_role;

-- Obrigações: documentos de obra passam a vir da matriz obra_tipos
create or replace view public.obrigacoes with (security_invoker = true) as
with base as (
  select m.tipo_id, 'colaborador'::text as alvo, c.id as ref_id, c.nome as ref_nome,
         c.obra_id, c.empresa_id
    from public.colaboradores c
    join public.matriz m on m.funcao_id = c.funcao_id
   where c.ativo
  union all
  select ot.tipo_id, 'obra', o.id, o.nome, o.id, null::uuid
    from public.obras o
    join public.obra_tipos ot on ot.obra_id = o.id
   where o.ativa and public.eh_equipe_interna()
  union all
  select et.tipo_id, 'equipamento', e.id, e.nome, e.obra_id, null::uuid
    from public.equipamentos e
    join public.equipamento_tipos et on et.equipamento_id = e.id
   where e.ativo
  union all
  select t.id, 'empresa', em.id, em.nome, null::uuid, em.id
    from public.empresas em cross join public.tipos_documento t
   where t.alvo = 'empresa' and not em.propria and em.ativa
),
ultimo as (
  select distinct on (r.tipo_id, r.ref_id) r.*
    from public.registros r
   order by r.tipo_id, r.ref_id, r.emissao desc, r.criado_em desc
)
select b.tipo_id, b.alvo, b.ref_id, b.ref_nome, b.obra_id, b.empresa_id,
       t.nome as tipo_nome, t.base_legal, t.meses,
       u.id as registro_id, u.emissao, u.vencimento, u.responsavel, u.anexo_path,
       (u.vencimento - current_date) as dias,
       case
         when u.id is null                         then 'pend'
         when u.vencimento < current_date          then 'venc'
         when u.vencimento - current_date <= 30    then 'crit'
         when u.vencimento - current_date <= 90    then 'aten'
         else 'ok'
       end as situacao
  from base b
  join public.tipos_documento t on t.id = b.tipo_id and t.ativo
  left join ultimo u on u.tipo_id = b.tipo_id and u.ref_id = b.ref_id;

grant select on public.obrigacoes to authenticated;
