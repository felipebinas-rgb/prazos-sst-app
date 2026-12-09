-- =====================================================================
-- Etapa 2 do produto: planos, dono da plataforma, catálogo padrão por conta
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Dono da plataforma (DocUpdate): reconhecido pelo e-mail de login
-- ---------------------------------------------------------------------
create table public.plataforma_admins (
  email     text primary key check (email = lower(email)),
  criado_em timestamptz not null default now()
);
insert into public.plataforma_admins (email) values ('master@docupdate.com.br');
alter table public.plataforma_admins enable row level security;  -- ninguém lê pela API

create or replace function public.eh_dono_plataforma() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.plataforma_admins pa
      join auth.users u on lower(u.email) = pa.email
     where u.id = auth.uid())
$$;
grant execute on function public.eh_dono_plataforma() to authenticated;

-- Configurações gerais da plataforma (uma linha só)
create table public.plataforma_config (
  id         boolean primary key default true check (id),
  dias_teste int not null default 7 check (dias_teste between 0 and 90)
);
insert into public.plataforma_config default values;
alter table public.plataforma_config enable row level security;
create policy config_ler on public.plataforma_config for select to anon, authenticated using (true);
create policy config_dono on public.plataforma_config for update to authenticated
  using (public.eh_dono_plataforma()) with check (public.eh_dono_plataforma());
grant select on public.plataforma_config to anon, authenticated;
grant update on public.plataforma_config to authenticated;
grant select, insert, update, delete on public.plataforma_config, public.plataforma_admins to service_role;

-- ---------------------------------------------------------------------
-- 2) Planos (editáveis pelo dono; os ativos aparecem para qualquer um)
-- ---------------------------------------------------------------------
create table public.planos (
  id              text primary key check (id ~ '^[a-z0-9-]+$'),
  nome            text not null,
  descricao       text,
  preco_centavos  int  not null default 0 check (preco_centavos >= 0),
  periodicidade   text not null default 'mensal' check (periodicidade in ('mensal', 'anual')),
  limite_obras    int  check (limite_obras is null or limite_obras > 0),
  limite_usuarios int  check (limite_usuarios is null or limite_usuarios > 0),
  ativo           boolean not null default true,
  ordem           int  not null default 0,
  pagarme_plano_id text,             -- preenchido na etapa 3 (Pagar.me)
  criado_em       timestamptz not null default now()
);
alter table public.planos enable row level security;
create policy planos_ler on public.planos for select to anon, authenticated
  using (ativo or public.eh_dono_plataforma());
create policy planos_dono on public.planos for all to authenticated
  using (public.eh_dono_plataforma()) with check (public.eh_dono_plataforma());
grant select on public.planos to anon, authenticated;
grant insert, update, delete on public.planos to authenticated;
grant select, insert, update, delete on public.planos to service_role;

alter table public.contas add constraint contas_plano_fk
  foreign key (plano) references public.planos(id) on update cascade on delete set null;

-- ---------------------------------------------------------------------
-- 3) Contas: o dono vê e altera todas (situação, plano, teste)
-- ---------------------------------------------------------------------
create policy contas_dono_ler on public.contas for select to authenticated
  using (public.eh_dono_plataforma());
create policy contas_dono_alterar on public.contas for update to authenticated
  using (public.eh_dono_plataforma()) with check (public.eh_dono_plataforma());

-- O admin da conta não muda a própria assinatura; o dono da plataforma e o servidor podem
create or replace function public.contas_proteger_assinatura() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and not public.eh_dono_plataforma() then
    new.situacao  := old.situacao;
    new.plano     := old.plano;
    new.teste_ate := old.teste_ate;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

-- Painel do dono: contas com números de uso (sem expor os dados internos delas)
create or replace function public.plataforma_contas()
returns table (
  id uuid, razao_social text, nome_fantasia text, cnpj text, cidade text, uf text,
  responsavel_nome text, responsavel_email text, telefone text,
  situacao text, plano text, teste_ate date, criado_em timestamptz,
  usuarios bigint, obras bigint, colaboradores bigint, ultimo_acesso timestamptz)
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
         (select max(u.last_sign_in_at) from auth.users u join public.profiles p on p.id = u.id where p.conta_id = c.id)
    from public.contas c
   order by c.criado_em desc;
end $$;
grant execute on function public.plataforma_contas() to authenticated;

-- ---------------------------------------------------------------------
-- 4) Catálogo padrão de uma conta nova (cópia do catálogo inicial do app)
-- ---------------------------------------------------------------------
create or replace function public.semear_conta(p_conta uuid, p_empresa text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.tipos_documento (conta_id, id, nome, base_legal, alvo, meses) values
    (p_conta, 'aso',    'ASO periódico',                          'NR-7',        'colaborador', 12),
    (p_conta, 'audio',  'Audiometria',                            'NR-7',        'colaborador', 12),
    (p_conta, 'nr18',   'Treinamento NR-18 (periódico)',          'NR-18',       'colaborador', 24),
    (p_conta, 'nr35',   'Trabalho em altura',                     'NR-35',       'colaborador', 24),
    (p_conta, 'nr10',   'NR-10 Básico',                           'NR-10',       'colaborador', 24),
    (p_conta, 'nr33',   'Espaço confinado',                       'NR-33',       'colaborador', 12),
    (p_conta, 'nr12',   'Operação de máquinas',                   'NR-12',       'colaborador', 24),
    (p_conta, 'nr11',   'Operador de grua/guincho',               'NR-11',       'colaborador', 12),
    (p_conta, 'brig',   'Brigada de incêndio',                    'NR-23',       'colaborador', 12),
    (p_conta, 'cipa',   'CIPA / designado',                       'NR-5',        'colaborador', 12),
    (p_conta, 'pgr',    'PGR da obra (revisão)',                  'NR-1/NR-18',  'obra',        24),
    (p_conta, 'pcmso',  'PCMSO – relatório analítico',            'NR-7',        'obra',        12),
    (p_conta, 'ext',    'Extintores – recarga',                   'NR-23',       'obra',        12),
    (p_conta, 'spda',   'Laudo SPDA / aterramento',               'NR-10',       'obra',        12),
    (p_conta, 'pae',    'Plano de emergência',                    'NR-18',       'obra',        12),
    (p_conta, 'laudo',  'Laudo de inspeção do equipamento',       'NR-18',       'equipamento', 12),
    (p_conta, 'manut',  'Manutenção preventiva',                  'NR-12/NR-18', 'equipamento', 1),
    (p_conta, 'spiq',   'Inspeção periódica de cintos/talabartes','NR-35',       'equipamento', 6),
    (p_conta, 'pgrc',   'PGR da contratada',                      'NR-1',        'empresa',     24),
    (p_conta, 'pcmsoc', 'PCMSO da contratada',                    'NR-7',        'empresa',     12),
    (p_conta, 'seg',    'Seguro de vida em grupo',                'Convenção coletiva', 'empresa', 12)
  on conflict do nothing;

  insert into public.funcoes (conta_id, nome)
  select p_conta, f from unnest(array['Pedreiro','Servente','Carpinteiro','Armador','Eletricista',
                                      'Operador de grua','Encarregado','Técnico de segurança']) f
  on conflict do nothing;

  insert into public.matriz (conta_id, funcao_id, tipo_id)
  select p_conta, f.id, t.tipo
    from public.funcoes f
    join (values
      ('Pedreiro','aso'),('Pedreiro','audio'),('Pedreiro','nr18'),('Pedreiro','nr35'),
      ('Servente','aso'),('Servente','audio'),('Servente','nr18'),('Servente','nr35'),
      ('Carpinteiro','aso'),('Carpinteiro','audio'),('Carpinteiro','nr18'),('Carpinteiro','nr35'),('Carpinteiro','nr12'),
      ('Armador','aso'),('Armador','audio'),('Armador','nr18'),('Armador','nr12'),
      ('Eletricista','aso'),('Eletricista','audio'),('Eletricista','nr18'),('Eletricista','nr10'),('Eletricista','nr35'),
      ('Operador de grua','aso'),('Operador de grua','audio'),('Operador de grua','nr18'),('Operador de grua','nr11'),('Operador de grua','nr35'),
      ('Encarregado','aso'),('Encarregado','nr18'),('Encarregado','nr35'),('Encarregado','cipa'),('Encarregado','brig'),
      ('Técnico de segurança','aso'),('Técnico de segurança','nr18'),('Técnico de segurança','nr35'),('Técnico de segurança','nr33'),('Técnico de segurança','brig')
    ) as t(funcao, tipo) on t.funcao = f.nome
   where f.conta_id = p_conta
  on conflict do nothing;

  -- A própria construtora, para os colaboradores da equipe interna
  insert into public.empresas (conta_id, nome, propria) values (p_conta, p_empresa, true);
end $$;
revoke all on function public.semear_conta(uuid, text) from public, anon, authenticated;
grant execute on function public.semear_conta(uuid, text) to service_role;
