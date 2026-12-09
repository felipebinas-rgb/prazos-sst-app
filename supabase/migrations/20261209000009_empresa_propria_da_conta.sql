-- =====================================================================
-- A empresa própria de cada conta sai dos dados de "Minha conta".
-- Quem só cuida da própria equipe não precisa cadastrar empresa nenhuma:
-- nome (fantasia ou razão social) e CNPJ ficam sempre iguais aos da conta.
-- =====================================================================

-- Se alguma conta tiver mais de uma empresa própria, as extras viram contratadas
update public.empresas e set propria = false
 where propria
   and id <> (select id from public.empresas x
               where x.conta_id = e.conta_id and x.propria
               order by x.criado_em limit 1);

-- Uma empresa própria por conta
create unique index empresas_uma_propria on public.empresas (conta_id) where propria;

-- Mantém a empresa própria igual aos dados da conta (cria se não existir)
create or replace function public.contas_sincronizar_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nome text := coalesce(nullif(trim(new.nome_fantasia), ''), new.razao_social);
begin
  update public.empresas
     set nome = v_nome, cnpj = new.cnpj, ativa = true
   where conta_id = new.id and propria;
  if not found then
    insert into public.empresas (conta_id, nome, cnpj, propria) values (new.id, v_nome, new.cnpj, true);
  end if;
  return new;
end $$;

create trigger contas_empresa_propria
  after insert or update of razao_social, nome_fantasia, cnpj on public.contas
  for each row execute function public.contas_sincronizar_empresa();

-- Pelo app, a empresa própria não é excluída, inativada nem renomeada
-- (muda-se em Minha conta); também não se cria outra empresa "própria".
create or replace function public.empresas_proteger_propria() returns trigger
language plpgsql as $$
begin
  if current_user <> 'authenticated' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.propria then
      raise exception 'A empresa própria vem de Minha conta e não pode ser excluída.';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.propria := false;
    return new;
  end if;
  -- UPDATE
  if old.propria then
    new.nome := old.nome; new.cnpj := old.cnpj; new.ativa := true;
  end if;
  new.propria := old.propria;
  return new;
end $$;

create trigger empresas_propria_protegida
  before insert or update or delete on public.empresas
  for each row execute function public.empresas_proteger_propria();

-- Contas novas: a empresa própria agora vem do gatilho acima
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

  -- Garante a empresa própria (caso a conta tenha sido criada antes do gatilho)
  if not exists (select 1 from public.empresas where conta_id = p_conta and propria) then
    insert into public.empresas (conta_id, nome, propria) values (p_conta, p_empresa, true);
  end if;
end $$;
revoke all on function public.semear_conta(uuid, text) from public, anon, authenticated;
grant execute on function public.semear_conta(uuid, text) to service_role;

-- Contas que já existem: cria ou atualiza a empresa própria a partir da conta
update public.contas set razao_social = razao_social;
