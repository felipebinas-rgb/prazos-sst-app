-- =====================================================================
-- Avisos de vencimento: 3 avisos configuráveis por tipo de documento
-- (dias antes do vencimento), e-mail diário para os usuários da conta e
-- controle do que já foi avisado para não repetir.
-- =====================================================================

alter table public.tipos_documento
  add column aviso1 int default 60 check (aviso1 between 1 and 365),
  add column aviso2 int default 30 check (aviso2 between 1 and 365),
  add column aviso3 int default 7  check (aviso3 between 1 and 365);
comment on column public.tipos_documento.aviso1 is '1º aviso: dias antes do vencimento (vazio = sem aviso)';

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
   where t.alvo = 'empresa' and em.ativa  -- inclui a empresa própria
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
         when u.id is null                         then 'pend'
         when u.vencimento < current_date          then 'venc'
         when u.vencimento - current_date <= 30    then 'crit'
         when u.vencimento - current_date <= 90    then 'aten'
         else 'ok'
       end as situacao,
       t.aviso1, t.aviso2, t.aviso3
  from base b
  join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
  left join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id;

grant select on public.obrigacoes to authenticated;

-- O que já foi avisado (nível mais alto enviado por registro).
-- nível 1, 2, 3 = 1º, 2º, 3º aviso; 4 = vencido
create table public.alertas_enviados (
  registro_id uuid primary key references public.registros(id) on delete cascade,
  conta_id    uuid not null references public.contas(id) on delete cascade,
  nivel       smallint not null check (nivel between 1 and 4),
  enviado_em  timestamptz not null default now()
);
alter table public.alertas_enviados enable row level security;  -- só o servidor usa
revoke all on public.alertas_enviados from anon, authenticated;
grant select, insert, update, delete on public.alertas_enviados to service_role;

-- Avisos a enviar hoje: documentos registrados que atingiram um nível novo,
-- em contas com acesso liberado. Inclui obras (a view acima as esconde de quem não é da equipe interna).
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
     where t.alvo = 'empresa' and em.ativa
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
     and (c.situacao = 'ativa' or (c.situacao = 'teste' and c.teste_ate >= current_date))
   order by i.conta_id, i.dias;
$$;
revoke all on function public.alertas_do_dia() from public, anon, authenticated;
grant execute on function public.alertas_do_dia() to service_role;
