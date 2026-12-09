-- =====================================================================
-- Trilha de auditoria: quem incluiu, alterou ou excluiu o quê, e quando.
-- Gravada por gatilho no banco (não depende das telas). Ninguém edita nem
-- apaga pelo app. Em alterações guarda só os campos que mudaram.
-- Leitura: administrador e técnico da própria conta.
-- =====================================================================
create table public.auditoria (
  id           bigint generated always as identity primary key,
  conta_id     uuid not null,          -- sem FK: o histórico é limpo junto com a conta (gatilho abaixo)
  quando       timestamptz not null default now(),
  usuario_id   uuid,
  usuario_nome text not null default 'Sistema',
  tabela       text not null,
  acao         text not null check (acao in ('incluiu', 'alterou', 'excluiu')),
  chave        text,                   -- id do registro (ou chave composta)
  resumo       text,                   -- nome legível do item
  mudancas     jsonb                   -- alterou: {campo: [antes, depois]}; incluiu/excluiu: {campo: valor}
);
create index auditoria_conta_quando on public.auditoria (conta_id, quando desc);

alter table public.auditoria enable row level security;
create policy conta_isolada on public.auditoria as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
create policy auditoria_ler on public.auditoria for select to authenticated
  using (public.meu_papel() in ('admin', 'tecnico'));
grant select on public.auditoria to authenticated;
grant select on public.auditoria to service_role;

-- Nome legível de um id (colaborador, obra, equipamento, empresa, função ou usuário)
create or replace function public.aud_nome(t text) returns text
language sql stable security definer set search_path = public as $$
  with x as (select case when t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then t::uuid end as p)
  select coalesce(
    (select nome from public.colaboradores where id = p),
    (select nome from public.obras where id = p),
    (select nome from public.equipamentos where id = p),
    (select nome from public.empresas where id = p),
    (select nome from public.funcoes where id = p),
    (select coalesce(nome, email) from public.profiles where id = p))
  from x
$$;

create or replace function public.aud_tipo(c uuid, t text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nome from public.tipos_documento where conta_id = c and id = t), t)
$$;

create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  novo  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  velho jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  linha jsonb := coalesce(novo, velho);
  conta uuid;
  ignorar text[] := array['id', 'conta_id', 'criado_em', 'criado_por', 'painel', 'anexo_path'];
  mud   jsonb := '{}';
  k     text;
  v1    jsonb;
  v2    jsonb;
  quem  uuid := auth.uid();
  res   text;
begin
  conta := case when tg_table_name = 'contas' then (linha->>'id')::uuid else (linha->>'conta_id')::uuid end;
  if conta is null then return null; end if;

  if tg_table_name = 'contas' and tg_op = 'DELETE' then
    delete from public.auditoria where conta_id = conta;
    return null;
  end if;
  -- conta sendo excluída (exclusão em cascata): não registra
  if not exists (select 1 from public.contas where id = conta) then return null; end if;

  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(novo) loop
      continue when k = any(ignorar);
      v1 := velho->k; v2 := novo->k;
      if v1 is distinct from v2 then
        if k like '%\_id' and k <> 'tipo_id' then
          v1 := to_jsonb(coalesce(public.aud_nome(v1#>>'{}'), v1#>>'{}'));
          v2 := to_jsonb(coalesce(public.aud_nome(v2#>>'{}'), v2#>>'{}'));
        end if;
        mud := mud || jsonb_build_object(k, jsonb_build_array(v1, v2));
      end if;
    end loop;
    if (novo->>'anexo_path') is distinct from (velho->>'anexo_path') then
      mud := mud || jsonb_build_object('anexo', jsonb_build_array(velho->>'anexo_path' is not null, novo->>'anexo_path' is not null));
    end if;
    if mud = '{}' then return null; end if;  -- nada relevante mudou (ex.: só o painel)
  else
    for k in select jsonb_object_keys(linha) loop
      continue when k = any(ignorar) or linha->k = 'null'::jsonb;
      v1 := linha->k;
      if k like '%\_id' and k <> 'tipo_id' then
        v1 := to_jsonb(coalesce(public.aud_nome(v1#>>'{}'), v1#>>'{}'));
      end if;
      mud := mud || jsonb_build_object(k, v1);
    end loop;
    if linha->>'anexo_path' is not null then mud := mud || '{"anexo": true}'; end if;
  end if;

  res := case tg_table_name
    when 'registros'         then public.aud_tipo(conta, linha->>'tipo_id') || ' · ' || coalesce(public.aud_nome(linha->>'ref_id'), '')
    when 'nao_aplica'        then public.aud_tipo(conta, linha->>'tipo_id') || ' · ' || coalesce(public.aud_nome(linha->>'ref_id'), '')
    when 'matriz'            then coalesce(public.aud_nome(linha->>'funcao_id'), '') || ' · ' || public.aud_tipo(conta, linha->>'tipo_id')
    when 'obra_tipos'        then coalesce(public.aud_nome(linha->>'obra_id'), '') || ' · ' || public.aud_tipo(conta, linha->>'tipo_id')
    when 'equipamento_tipos' then coalesce(public.aud_nome(linha->>'equipamento_id'), '') || ' · ' || public.aud_tipo(conta, linha->>'tipo_id')
    when 'empresa_obras'     then coalesce(public.aud_nome(linha->>'empresa_id'), '') || ' · ' || coalesce(public.aud_nome(linha->>'obra_id'), '')
    when 'contas'            then coalesce(linha->>'nome_fantasia', linha->>'razao_social')
    when 'profiles'          then coalesce(linha->>'nome', linha->>'email')
    else coalesce(linha->>'nome', linha->>'id')
  end;

  insert into public.auditoria (conta_id, usuario_id, usuario_nome, tabela, acao, chave, resumo, mudancas)
  values (conta, quem,
          coalesce((select coalesce(nome, email) from public.profiles where id = quem), 'Sistema'),
          tg_table_name,
          case tg_op when 'INSERT' then 'incluiu' when 'UPDATE' then 'alterou' else 'excluiu' end,
          coalesce(linha->>'id', concat_ws(':', linha->>'funcao_id', linha->>'obra_id', linha->>'equipamento_id',
                                               linha->>'empresa_id', linha->>'tipo_id', linha->>'ref_id')),
          res, mud);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['registros','colaboradores','empresas','obras','equipamentos','tipos_documento',
                           'funcoes','matriz','obra_tipos','equipamento_tipos','empresa_obras','nao_aplica',
                           'profiles','contas'] loop
    execute format('create trigger auditar after insert or update or delete on public.%I
                    for each row execute function public.auditar()', t);
  end loop;
end $$;
