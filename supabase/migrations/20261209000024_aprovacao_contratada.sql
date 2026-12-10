-- =====================================================================
-- Aprovação dos documentos enviados pela contratada.
-- O registro da contratada entra como 'pendente'; o administrador ou o técnico
-- aprova ou reprova (com motivo) pela função analisar_registro(). O da equipe
-- interna já entra 'aprovado'. Enquanto não aprovado, o documento NÃO conta:
-- a situação vem só do último registro aprovado (view obrigacoes e avisos).
-- =====================================================================
alter table public.registros
  add column status text not null default 'aprovado' check (status in ('pendente', 'aprovado', 'reprovado')),
  add column motivo_reprovacao text,
  add column analisado_por uuid references auth.users(id) on delete set null,
  add column analisado_em timestamptz;
create index registros_pendentes on public.registros (conta_id) where status = 'pendente';

create or replace function public.registros_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if public.meu_papel() = 'terceirizada' then
      new.status := 'pendente'; new.motivo_reprovacao := null; new.analisado_por := null; new.analisado_em := null;
    elsif auth.uid() is not null then
      new.status := 'aprovado'; new.motivo_reprovacao := null; new.analisado_por := auth.uid(); new.analisado_em := now();
    end if;
  elsif (new.status, new.motivo_reprovacao, new.analisado_por, new.analisado_em)
        is distinct from (old.status, old.motivo_reprovacao, old.analisado_por, old.analisado_em)
        and coalesce(current_setting('app.analisando', true), '') <> '1' then
    raise exception 'A aprovação de documentos é feita pela tela Aprovações.';
  end if;
  return new;
end $$;
create trigger registros_status before insert or update on public.registros
  for each row execute function public.registros_status();

create or replace function public.analisar_registro(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.meu_papel()::text, '') not in ('admin', 'tecnico') then
    raise exception 'Só o administrador ou o técnico de segurança aprova documentos.';
  end if;
  if not p_aprovar and coalesce(trim(p_motivo), '') = '' then
    raise exception 'Informe o motivo da reprovação.';
  end if;
  perform set_config('app.analisando', '1', true);
  update public.registros
     set status = case when p_aprovar then 'aprovado' else 'reprovado' end,
         motivo_reprovacao = case when p_aprovar then null else trim(p_motivo) end,
         analisado_por = auth.uid(), analisado_em = now()
   where id = p_id and conta_id = public.minha_conta() and status = 'pendente';
  if not found then raise exception 'Documento não encontrado ou já analisado.'; end if;
  perform set_config('app.analisando', '', true);
end $$;
revoke all on function public.analisar_registro(uuid, boolean, text) from public, anon;
grant execute on function public.analisar_registro(uuid, boolean, text) to authenticated;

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
   where r.status = 'aprovado'
   order by r.conta_id, r.tipo_id, r.ref_id, r.emissao desc, r.criado_em desc
),
envio as (  -- último envio (aprovado ou não): mostra o que está em análise ou foi reprovado
  select distinct on (r.conta_id, r.tipo_id, r.ref_id) r.id, r.conta_id, r.tipo_id, r.ref_id, r.status, r.motivo_reprovacao
    from public.registros r
   order by r.conta_id, r.tipo_id, r.ref_id, r.criado_em desc, (r.status = 'aprovado') desc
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
       t.aviso1, t.aviso2, t.aviso3,
       case when e.status <> 'aprovado' then e.status end as analise,
       case when e.status <> 'aprovado' then e.id end as analise_registro_id,
       case when e.status = 'reprovado' then e.motivo_reprovacao end as analise_motivo
  from base b
  join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
  left join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id
  left join envio e on e.conta_id = b.conta_id and e.tipo_id = b.tipo_id and e.ref_id = b.ref_id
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
     where r.status = 'aprovado'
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
