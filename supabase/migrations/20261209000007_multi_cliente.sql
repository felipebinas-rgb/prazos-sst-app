-- =====================================================================
-- Multi-cliente (etapa 1 do produto)
-- Cada contratante é uma "conta". Todas as tabelas ganham conta_id e uma
-- política RESTRITIVA que só deixa ver e gravar dentro da própria conta.
-- As políticas antigas (papéis admin/técnico/contratada) continuam valendo
-- dentro da conta: restritiva + permissiva = as duas precisam passar.
-- Os dados que já existem viram a primeira conta.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Contas (dados cadastrais do contratante)
-- ---------------------------------------------------------------------
create table public.contas (
  id                   uuid primary key default gen_random_uuid(),
  razao_social         text not null,
  nome_fantasia        text,
  cnpj                 text,
  inscricao_estadual   text,
  inscricao_municipal  text,
  cep                  text,
  logradouro           text,
  numero               text,
  complemento          text,
  bairro               text,
  cidade               text,
  uf                   text check (uf is null or uf ~ '^[A-Z]{2}$'),
  telefone             text,
  email_financeiro     text,
  responsavel_nome     text,
  responsavel_cpf      text,
  responsavel_cargo    text,
  responsavel_email    text,
  responsavel_telefone text,
  -- assinatura (usada nas etapas 2 e 3)
  situacao             text not null default 'teste'
                       check (situacao in ('teste', 'ativa', 'inadimplente', 'cancelada')),
  plano                text,
  teste_ate            date,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now()
);
create unique index contas_cnpj_unico on public.contas (regexp_replace(cnpj, '\D', '', 'g'))
  where cnpj is not null and cnpj <> '';

-- Primeira conta: a empresa que já usa o app (a "própria" cadastrada em Empresas)
insert into public.contas (razao_social, cnpj, situacao)
select coalesce((select nome from public.empresas where propria order by criado_em limit 1), 'Minha empresa'),
       (select cnpj from public.empresas where propria order by criado_em limit 1),
       'ativa';

-- ---------------------------------------------------------------------
-- 2) conta_id em todas as tabelas, preenchido com a primeira conta
-- ---------------------------------------------------------------------
do $$
declare
  c uuid := (select id from public.contas order by criado_em limit 1);
  t text;
begin
  foreach t in array array['empresas','obras','empresa_obras','profiles','tipos_documento','funcoes',
                           'matriz','colaboradores','equipamentos','equipamento_tipos','registros',
                           'obra_tipos','colaborador_eventos'] loop
    execute format('alter table public.%I add column conta_id uuid references public.contas(id) on delete cascade', t);
    execute format('update public.%I set conta_id = %L', t, c);
  end loop;
end $$;

-- Conta do usuário logado (security definer: lê profiles sem passar pela RLS)
create or replace function public.minha_conta() returns uuid
language sql stable security definer set search_path = public as $$
  select conta_id from public.profiles where id = auth.uid()
$$;

-- Obrigatório e com valor padrão = conta de quem grava (exceto profiles, que
-- nasce sem conta pelo gatilho do auth e recebe a conta no convite)
do $$
declare t text;
begin
  foreach t in array array['empresas','obras','empresa_obras','tipos_documento','funcoes','matriz',
                           'colaboradores','equipamentos','equipamento_tipos','registros',
                           'obra_tipos','colaborador_eventos'] loop
    execute format('alter table public.%I alter column conta_id set default public.minha_conta()', t);
    execute format('alter table public.%I alter column conta_id set not null', t);
    execute format('create index if not exists %I on public.%I (conta_id)', t || '_conta_idx', t);
  end loop;
end $$;
create index profiles_conta_idx on public.profiles (conta_id);

-- ---------------------------------------------------------------------
-- 3) Tipos de documento passam a ser por conta: chave (conta_id, id)
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  -- remove as FKs que apontam para tipos_documento(id)
  for r in select conrelid::regclass as tabela, conname from pg_constraint
            where contype = 'f' and confrelid = 'public.tipos_documento'::regclass loop
    execute format('alter table %s drop constraint %I', r.tabela, r.conname);
  end loop;
end $$;
alter table public.tipos_documento drop constraint tipos_documento_pkey;
alter table public.tipos_documento add primary key (conta_id, id);
alter table public.matriz            add foreign key (conta_id, tipo_id) references public.tipos_documento (conta_id, id) on delete cascade;
alter table public.equipamento_tipos add foreign key (conta_id, tipo_id) references public.tipos_documento (conta_id, id) on delete cascade;
alter table public.obra_tipos        add foreign key (conta_id, tipo_id) references public.tipos_documento (conta_id, id) on delete cascade;
alter table public.registros         add foreign key (conta_id, tipo_id) references public.tipos_documento (conta_id, id);

-- Nome de função único dentro da conta (não mais no app inteiro)
alter table public.funcoes drop constraint if exists funcoes_nome_key;
alter table public.funcoes add constraint funcoes_conta_nome_key unique (conta_id, nome);

-- ---------------------------------------------------------------------
-- 4) Isolamento: política restritiva em todas as tabelas
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['empresas','obras','empresa_obras','tipos_documento','funcoes','matriz',
                           'colaboradores','equipamentos','equipamento_tipos','registros',
                           'obra_tipos','colaborador_eventos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists conta_isolada on public.%I', t);
    execute format('create policy conta_isolada on public.%I as restrictive for all to authenticated
                      using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta())', t);
  end loop;
end $$;
-- Perfis: só da mesma conta (o próprio perfil sempre, mesmo antes de ter conta)
create policy conta_isolada on public.profiles as restrictive for all to authenticated
  using (id = auth.uid() or conta_id = public.minha_conta())
  with check (conta_id = public.minha_conta());

-- Contas: cada um vê a própria; só o admin dela altera. Criar e apagar: só pelo servidor.
alter table public.contas enable row level security;
create policy contas_ler on public.contas for select to authenticated
  using (id = public.minha_conta());
create policy contas_admin_alterar on public.contas for update to authenticated
  using (id = public.minha_conta() and public.meu_papel() = 'admin')
  with check (id = public.minha_conta() and public.meu_papel() = 'admin');
grant select, update on public.contas to authenticated;
grant select, insert, update, delete on public.contas to service_role;

-- O admin não pode mudar sozinho a situação/plano da assinatura (isso vem do pagamento)
create or replace function public.contas_proteger_assinatura() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    new.situacao  := old.situacao;
    new.plano     := old.plano;
    new.teste_ate := old.teste_ate;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger contas_assinatura before update on public.contas
  for each row execute function public.contas_proteger_assinatura();

-- ---------------------------------------------------------------------
-- 5) Gatilhos que inserem em outras tabelas: levar a conta junto
-- ---------------------------------------------------------------------
create or replace function public.obra_tipos_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.obra_tipos (conta_id, obra_id, tipo_id)
  select new.conta_id, new.id, t.id from public.tipos_documento t
   where t.conta_id = new.conta_id and t.alvo = 'obra' and t.ativo
  on conflict do nothing;
  return new;
end $$;

create or replace function public.tipo_obra_em_todas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.alvo = 'obra' then
    insert into public.obra_tipos (conta_id, obra_id, tipo_id)
    select new.conta_id, o.id, new.id from public.obras o
     where o.conta_id = new.conta_id
    on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public.registrar_evento_colaborador() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT'
     or new.obra_id is distinct from old.obra_id
     or new.ativo is distinct from old.ativo then
    insert into public.colaborador_eventos (conta_id, colaborador_id, obra_id, ativo)
    values (new.conta_id, new.id, new.obra_id, new.ativo);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 6) Obrigações: junções também pela conta
-- ---------------------------------------------------------------------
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
   where t.alvo = 'empresa' and not em.propria and em.ativa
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
       end as situacao
  from base b
  join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
  left join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id;

grant select on public.obrigacoes to authenticated;

-- ---------------------------------------------------------------------
-- 7) Anexos: pasta da conta na frente do caminho  <conta_id>/<empresa ou interno>/<arquivo>
--    Arquivos antigos (sem a pasta da conta) continuam acessíveis por quem
--    enxerga o registro que aponta para eles.
-- ---------------------------------------------------------------------
drop policy if exists anexos_contratada_ler on storage.objects;
drop policy if exists anexos_contratada_enviar on storage.objects;
create policy anexos_contratada_ler on storage.objects for select to authenticated
  using (bucket_id = 'anexos'
         and ((storage.foldername(name))[2] = public.minha_empresa()::text
              or (storage.foldername(name))[1] = public.minha_empresa()::text));
create policy anexos_contratada_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos'
              and (storage.foldername(name))[2] = public.minha_empresa()::text);
create policy anexos_conta_isolada on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'anexos'
         or (storage.foldername(name))[1] = public.minha_conta()::text
         or exists (select 1 from public.registros r where r.anexo_path = storage.objects.name))
  with check (bucket_id <> 'anexos'
              or (storage.foldername(name))[1] = public.minha_conta()::text);

-- ---------------------------------------------------------------------
-- 8) Permissões das tabelas novas e funções
-- ---------------------------------------------------------------------
grant execute on function public.minha_conta() to authenticated, service_role;
