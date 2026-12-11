-- Módulos adicionais da assinatura (11/12) e módulo Crachá com QR code.
--  · contas.modulos: adicionais contratados ('cracha', 'leitura'). Só o dono da plataforma altera.
--  · Em teste grátis válido, todos os módulos ficam ligados.
--  · Crachá: cada colaborador tem um código aleatório; a consulta pública mostra o mínimo
--    (liberado/impedido, nome, função, empresa, obra) e, para usuário logado da mesma conta
--    com acesso ao colaborador, o detalhe de cada exigência.

-- 1) Módulos por conta
alter table public.contas add column modulos text[] not null default '{}';
alter table public.contas add constraint contas_modulos_validos check (modulos <@ array['cracha', 'leitura']::text[]);

create or replace function public.contas_proteger_assinatura() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and not public.eh_dono_plataforma() then
    new.situacao  := old.situacao;
    new.plano     := old.plano;
    new.teste_ate := old.teste_ate;
    new.modulos   := old.modulos;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

create or replace function public.tem_modulo(p_conta uuid, p_modulo text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (c.situacao = 'teste' and c.teste_ate >= current_date)
        or (c.situacao = 'ativa' and p_modulo = any(c.modulos))
      from public.contas c where c.id = p_conta), false)
$$;
grant execute on function public.tem_modulo(uuid, text) to authenticated;

drop function public.plataforma_contas();
create function public.plataforma_contas()
returns table (
  id uuid, razao_social text, nome_fantasia text, cnpj text, cidade text, uf text,
  responsavel_nome text, responsavel_email text, telefone text,
  situacao text, plano text, teste_ate date, criado_em timestamptz,
  usuarios bigint, obras bigint, colaboradores bigint, ultimo_acesso timestamptz, modulos text[])
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.eh_dono_plataforma() then
    raise exception 'Acesso restrito ao administrador da plataforma';
  end if;
  return query
  select c.id, c.razao_social, c.nome_fantasia, c.cnpj, c.cidade, c.uf,
         c.responsavel_nome, c.responsavel_email, c.telefone,
         c.situacao, c.plano, c.teste_ate, c.criado_em,
         (select count(*) from public.profiles p where p.conta_id = c.id and p.ativo),
         (select count(*) from public.obras o where o.conta_id = c.id and o.ativa),
         (select count(*) from public.colaboradores k where k.conta_id = c.id and k.ativo),
         (select max(u.last_sign_in_at) from auth.users u join public.profiles p on p.id = u.id where p.conta_id = c.id),
         c.modulos
    from public.contas c
   order by c.criado_em desc;
end $$;
revoke all on function public.plataforma_contas() from public, anon;
grant execute on function public.plataforma_contas() to authenticated;

-- 2) Código do crachá (32 caracteres aleatórios; trocar invalida o crachá antigo)
alter table public.colaboradores add column cracha_codigo text not null default replace(gen_random_uuid()::text, '-', '');
create unique index colaboradores_cracha on public.colaboradores (cracha_codigo);

-- 3) Consulta do crachá (pública). Situação calculada só com as exigências marcadas "impede o trabalho".
create or replace function public.consulta_cracha(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  v_exig jsonb;
  v_impedido boolean;
  v_detalhe boolean := false;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if coalesce(length(p_codigo), 0) < 16 then return jsonb_build_object('situacao', 'invalido'); end if;

  select k.id, k.nome, k.conta_id, k.funcao_id, k.empresa_id, k.ativo,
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

  return jsonb_build_object(
    'situacao', case when v_impedido then 'impedido' else 'liberado' end,
    'nome', c.nome, 'funcao', c.funcao, 'empresa', c.empresa, 'obra', c.obra,
    'conta', c.conta_nome, 'logo_path', c.logo_path,
    'consultado_em', now(),
    'detalhe', case when v_detalhe then v_exig end);
end $$;
revoke all on function public.consulta_cracha(text) from public;
grant execute on function public.consulta_cracha(text) to anon, authenticated;
