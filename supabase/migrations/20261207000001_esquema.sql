-- =====================================================================
-- Prazos SST · Obras — esquema do banco (Supabase / PostgreSQL 15+)
-- Perfis: admin, tecnico, terceirizada. Toda regra de acesso fica no
-- banco (RLS), então vale para o app web, para o celular e para a API.
-- =====================================================================

create extension if not exists pgcrypto;

create type public.papel as enum ('admin', 'tecnico', 'terceirizada');

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------
create table public.empresas (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  cnpj      text,
  propria   boolean not null default false,  -- a construtora (true) ou contratada (false)
  ativa     boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.obras (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  endereco  text,
  ativa     boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Em quais obras cada contratada atua
create table public.empresa_obras (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id    uuid not null references public.obras(id) on delete cascade,
  primary key (empresa_id, obra_id)
);

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  nome       text,
  papel      public.papel not null default 'terceirizada',
  empresa_id uuid references public.empresas(id),
  ativo      boolean not null default false,  -- só fica ativo quando um admin convida/aprova
  criado_em  timestamptz not null default now(),
  constraint terceirizada_tem_empresa check (papel <> 'terceirizada' or empresa_id is not null or not ativo)
);

create table public.tipos_documento (
  id         text primary key,                -- ex.: 'aso', 'nr35'
  nome       text not null,
  base_legal text,
  alvo       text not null check (alvo in ('colaborador', 'obra', 'equipamento', 'empresa')),
  meses      int  not null check (meses between 1 and 120),
  ativo      boolean not null default true
);

create table public.funcoes (
  id   uuid primary key default gen_random_uuid(),
  nome text not null unique
);

-- Matriz função × documento exigido
create table public.matriz (
  funcao_id uuid not null references public.funcoes(id) on delete cascade,
  tipo_id   text not null references public.tipos_documento(id) on delete cascade,
  primary key (funcao_id, tipo_id)
);

create table public.colaboradores (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  cpf        text,
  funcao_id  uuid not null references public.funcoes(id),
  empresa_id uuid not null references public.empresas(id),
  obra_id    uuid references public.obras(id),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table public.equipamentos (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  obra_id   uuid references public.obras(id),
  ativo     boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.equipamento_tipos (
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  tipo_id        text not null references public.tipos_documento(id) on delete cascade,
  primary key (equipamento_id, tipo_id)
);

-- Cada emissão/renovação vira um registro novo: o histórico nunca se perde.
create table public.registros (
  id          uuid primary key default gen_random_uuid(),
  tipo_id     text not null references public.tipos_documento(id),
  alvo        text not null check (alvo in ('colaborador', 'obra', 'equipamento', 'empresa')),
  ref_id      uuid not null,                 -- id do colaborador, obra, equipamento ou empresa
  empresa_id  uuid references public.empresas(id),  -- preenchido pelo gatilho; base da RLS das contratadas
  emissao     date not null,
  vencimento  date not null,
  responsavel text,
  anexo_path  text,                          -- caminho no bucket 'anexos'
  observacao  text,
  criado_por  uuid default auth.uid() references auth.users(id),
  criado_em   timestamptz not null default now(),
  constraint vencimento_depois_emissao check (vencimento >= emissao)
);
create index registros_ref_idx on public.registros (tipo_id, ref_id, emissao desc);
create index colaboradores_empresa_idx on public.colaboradores (empresa_id);

-- ---------------------------------------------------------------------
-- Funções auxiliares (security definer: leem profiles sem passar pela RLS)
-- ---------------------------------------------------------------------
create or replace function public.meu_papel() returns public.papel
language sql stable security definer set search_path = public as $$
  select papel from public.profiles where id = auth.uid() and ativo
$$;

create or replace function public.minha_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from public.profiles where id = auth.uid() and ativo
$$;

create or replace function public.eh_equipe_interna() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('admin', 'tecnico'), false)
$$;

-- Novo usuário em auth.users => perfil INATIVO e sem privilégios.
-- O papel nunca vem do que o próprio usuário manda no cadastro:
-- quem ativa e define o papel é a função convidar-usuario (service role).
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, nome, papel, ativo)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nome', new.email), 'terceirizada', false)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Preenche empresa_id do registro a partir do que ele referencia
create or replace function public.registro_definir_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.empresa_id := case new.alvo
    when 'colaborador' then (select empresa_id from public.colaboradores where id = new.ref_id)
    when 'empresa'     then new.ref_id
    else null
  end;
  if new.alvo = 'colaborador' and new.empresa_id is null then
    raise exception 'Colaborador % não encontrado', new.ref_id;
  end if;
  new.criado_por := coalesce(auth.uid(), new.criado_por);
  return new;
end $$;

create trigger registro_empresa before insert or update on public.registros
  for each row execute function public.registro_definir_empresa();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.empresas          enable row level security;
alter table public.obras             enable row level security;
alter table public.empresa_obras     enable row level security;
alter table public.profiles          enable row level security;
alter table public.tipos_documento   enable row level security;
alter table public.funcoes           enable row level security;
alter table public.matriz            enable row level security;
alter table public.colaboradores     enable row level security;
alter table public.equipamentos      enable row level security;
alter table public.equipamento_tipos enable row level security;
alter table public.registros         enable row level security;

-- Perfis: cada um vê o seu; admin vê e altera todos.
create policy perfil_ler on public.profiles for select to authenticated
  using (id = auth.uid() or public.meu_papel() = 'admin');
create policy perfil_admin on public.profiles for update to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');

-- Empresas: interna vê todas; contratada vê só a própria. Admin escreve.
create policy empresas_ler on public.empresas for select to authenticated
  using (public.eh_equipe_interna() or id = public.minha_empresa());
create policy empresas_admin on public.empresas for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');

-- Obras: interna vê todas; contratada vê aquelas em que atua.
create policy obras_ler on public.obras for select to authenticated
  using (public.eh_equipe_interna()
         or exists (select 1 from public.empresa_obras eo
                    where eo.obra_id = obras.id and eo.empresa_id = public.minha_empresa()));
create policy obras_admin on public.obras for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');

create policy eo_ler on public.empresa_obras for select to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
create policy eo_admin on public.empresa_obras for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');

-- Catálogos (tipos, funções, matriz): todos os ativos leem; admin edita.
create policy tipos_ler on public.tipos_documento for select to authenticated using (public.meu_papel() is not null);
create policy tipos_admin on public.tipos_documento for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');
create policy funcoes_ler on public.funcoes for select to authenticated using (public.meu_papel() is not null);
create policy funcoes_admin on public.funcoes for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');
create policy matriz_ler on public.matriz for select to authenticated using (public.meu_papel() is not null);
create policy matriz_admin on public.matriz for all to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');

-- Colaboradores: interna gerencia todos; contratada só os da própria empresa.
create policy colab_ler on public.colaboradores for select to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
create policy colab_inserir on public.colaboradores for insert to authenticated
  with check (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
create policy colab_alterar on public.colaboradores for update to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa())
  with check (public.eh_equipe_interna() or empresa_id = public.minha_empresa());

-- Equipamentos: só equipe interna.
create policy equip_interna on public.equipamentos for all to authenticated
  using (public.eh_equipe_interna()) with check (public.eh_equipe_interna());
create policy equip_tipos_interna on public.equipamento_tipos for all to authenticated
  using (public.eh_equipe_interna()) with check (public.eh_equipe_interna());

-- Registros: interna lê e insere tudo; contratada só o que é da própria empresa.
-- Alterar ou apagar: só admin (renovar = inserir um registro novo).
create policy reg_ler on public.registros for select to authenticated
  using (public.eh_equipe_interna() or empresa_id = public.minha_empresa());
create policy reg_inserir on public.registros for insert to authenticated
  with check (public.eh_equipe_interna()
              or (empresa_id = public.minha_empresa() and alvo in ('colaborador', 'empresa')));
create policy reg_admin_alterar on public.registros for update to authenticated
  using (public.meu_papel() = 'admin') with check (public.meu_papel() = 'admin');
create policy reg_admin_apagar on public.registros for delete to authenticated
  using (public.meu_papel() = 'admin');

-- ---------------------------------------------------------------------
-- View de obrigações: tudo que precisa existir × o último registro de cada
-- security_invoker => respeita a RLS de quem consulta
-- ---------------------------------------------------------------------
create or replace view public.obrigacoes with (security_invoker = true) as
with base as (
  select m.tipo_id, 'colaborador'::text as alvo, c.id as ref_id, c.nome as ref_nome,
         c.obra_id, c.empresa_id
    from public.colaboradores c
    join public.matriz m on m.funcao_id = c.funcao_id
   where c.ativo
  union all
  select t.id, 'obra', o.id, o.nome, o.id, null::uuid
    from public.obras o cross join public.tipos_documento t
   where t.alvo = 'obra' and o.ativa and public.eh_equipe_interna()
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
