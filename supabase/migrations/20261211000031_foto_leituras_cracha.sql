-- Crachá, segunda etapa (11/12): foto do colaborador e registro das leituras do QR code.
--  · Foto: bucket público 'fotos' (endereço aleatório, como o código do crachá), até 200 KB, pasta por conta.
--    A equipe interna envia/troca/apaga; a contratada, só dos colaboradores da própria empresa.
--  · Leituras: cada leitura do QR grava data/hora, colaborador, resultado e quem leu (se logado).
--    Guardadas 12 meses (tarefa semanal apaga as mais antigas). Ninguém edita nem apaga pelo app.

-- 1) Foto
alter table public.colaboradores add column foto_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 204800, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.pode_editar_foto(p_nome text) returns boolean
language sql stable security definer set search_path = public as $$
  select (storage.foldername(p_nome))[1] = public.minha_conta()::text
     and (public.eh_equipe_interna()
          or exists (select 1 from public.colaboradores k
                      where k.conta_id = public.minha_conta()
                        and k.id::text = left(storage.filename(p_nome), 36)
                        and k.empresa_id = public.minha_empresa()))
$$;
grant execute on function public.pode_editar_foto(text) to authenticated;

create policy fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.minha_conta()::text);
create policy fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.pode_editar_foto(name));
create policy fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.pode_editar_foto(name));

-- 2) Leituras do crachá
create table public.leituras_cracha (
  id             bigint generated always as identity primary key,
  conta_id       uuid not null references public.contas(id) on delete cascade,
  colaborador_id uuid references public.colaboradores(id) on delete set null,
  nome           text not null,
  empresa_id     uuid references public.empresas(id) on delete set null,
  obra_id        uuid references public.obras(id) on delete set null,
  resultado      text not null check (resultado in ('liberado', 'impedido')),
  lido_por       uuid,
  lido_por_nome  text,
  quando         timestamptz not null default now()
);
create index leituras_cracha_conta on public.leituras_cracha (conta_id, quando desc);
create index leituras_cracha_colab on public.leituras_cracha (colaborador_id, quando desc);

alter table public.leituras_cracha enable row level security;
create policy conta_isolada on public.leituras_cracha as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
create policy leituras_ler on public.leituras_cracha for select to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
revoke all on public.leituras_cracha from anon, authenticated;
grant select on public.leituras_cracha to authenticated;

create or replace function public.limpar_leituras_cracha()
returns integer language sql security definer set search_path = public as $$
  with x as (delete from public.leituras_cracha where quando < now() - interval '12 months' returning 1)
  select count(*)::int from x
$$;
revoke all on function public.limpar_leituras_cracha() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('limpar-leituras-cracha', '27 4 * * 0', 'select public.limpar_leituras_cracha()');
  end if;
end $$;

-- 3) Consulta do crachá: devolve a foto e registra a leitura
create or replace function public.consulta_cracha(p_codigo text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_exig jsonb;
  v_impedido boolean;
  v_detalhe boolean := false;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if coalesce(length(p_codigo), 0) < 16 then return jsonb_build_object('situacao', 'invalido'); end if;

  select k.id, k.nome, k.conta_id, k.funcao_id, k.empresa_id, k.obra_id, k.ativo, k.foto_path,
         f.nome as funcao, e.nome as empresa, o.nome as obra,
         coalesce(ct.nome_fantasia, ct.razao_social) as conta_nome, ct.logo_path
    into c
    from public.colaboradores k
    join public.contas ct on ct.id = k.conta_id
    left join public.funcoes f on f.id = k.funcao_id
    left join public.empresas e on e.id = k.empresa_id
    left join public.obras o on o.id = k.obra_id
   where k.cracha_codigo = p_codigo;

  if not found or not c.ativo then return jsonb_build_object('situacao', 'invalido'); end if;
  if not public.tem_modulo(c.conta_id, 'cracha') then return jsonb_build_object('situacao', 'indisponivel'); end if;

  -- Detalhe só para usuário logado da mesma conta que enxerga esse colaborador
  if auth.uid() is not null then
    select true into v_detalhe from public.profiles p
     where p.id = auth.uid() and p.ativo and p.conta_id = c.conta_id
       and (p.papel in ('admin', 'tecnico', 'operador') or (p.papel = 'terceirizada' and p.empresa_id = c.empresa_id));
    v_detalhe := coalesce(v_detalhe, false);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'documento', x.nome, 'impede', x.impede, 'vencimento', x.vencimento, 'situacao', x.situacao, 'em_analise', x.em_analise)
           order by x.impede desc, x.ordem, x.nome), '[]'::jsonb),
         coalesce(bool_or(x.impede and x.situacao in ('venc', 'pend')), false)
    into v_exig, v_impedido
    from (
      select t.nome, t.impede, coalesce(t.ordem, 1000) as ordem, u.vencimento,
             case when u.id is null then 'pend'
                  when u.vencimento < hoje then 'venc'
                  when u.vencimento <= hoje + 30 then 'crit'
                  else 'ok' end as situacao,
             exists (select 1 from public.registros r2 where r2.conta_id = c.conta_id and r2.tipo_id = t.id
                        and r2.ref_id = c.id and r2.status = 'pendente') as em_analise
        from public.matriz m
        join public.tipos_documento t on t.conta_id = m.conta_id and t.id = m.tipo_id and t.ativo
        left join lateral (
          select r.id, r.vencimento from public.registros r
           where r.conta_id = c.conta_id and r.tipo_id = t.id and r.ref_id = c.id and r.status = 'aprovado'
           order by r.emissao desc, r.criado_em desc limit 1) u on true
       where m.conta_id = c.conta_id and m.funcao_id = c.funcao_id
         and not exists (select 1 from public.nao_aplica n where n.conta_id = c.conta_id and n.tipo_id = t.id and n.ref_id = c.id)
    ) x;

  -- Registro da leitura (uma por colaborador e resultado a cada 2 minutos, para não repetir leituras seguidas)
  if not exists (select 1 from public.leituras_cracha l
                  where l.colaborador_id = c.id and l.quando > now() - interval '2 minutes'
                    and l.resultado = case when v_impedido then 'impedido' else 'liberado' end) then
    insert into public.leituras_cracha (conta_id, colaborador_id, nome, empresa_id, obra_id, resultado, lido_por, lido_por_nome)
    values (c.conta_id, c.id, c.nome, c.empresa_id, c.obra_id, case when v_impedido then 'impedido' else 'liberado' end,
            (select p.id from public.profiles p where p.id = auth.uid() and p.conta_id = c.conta_id),
            (select coalesce(nullif(p.nome, ''), p.email) from public.profiles p where p.id = auth.uid() and p.conta_id = c.conta_id));
  end if;

  return jsonb_build_object(
    'situacao', case when v_impedido then 'impedido' else 'liberado' end,
    'foto_path', c.foto_path,
    'nome', c.nome, 'funcao', c.funcao, 'empresa', c.empresa, 'obra', c.obra,
    'conta', c.conta_nome, 'logo_path', c.logo_path,
    'consultado_em', now(),
    'detalhe', case when v_detalhe then v_exig end);
end $$;
revoke all on function public.consulta_cracha(text) from public;
grant execute on function public.consulta_cracha(text) to anon, authenticated;
