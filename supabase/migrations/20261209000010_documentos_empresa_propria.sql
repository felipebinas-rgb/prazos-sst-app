-- =====================================================================
-- Documentos de empresa (PGR, PCMSO, seguro...) também para a empresa própria.
-- Antes eram cobrados só das contratadas.
-- =====================================================================

-- Nomes padrão deixam de dizer "da contratada" (só onde o cliente não renomeou)
update public.tipos_documento set nome = 'PGR da empresa'   where id = 'pgrc'   and nome = 'PGR da contratada';
update public.tipos_documento set nome = 'PCMSO da empresa' where id = 'pcmsoc' and nome = 'PCMSO da contratada';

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
       end as situacao
  from base b
  join public.tipos_documento t on t.conta_id = b.conta_id and t.id = b.tipo_id and t.ativo
  left join ultimo u on u.conta_id = b.conta_id and u.tipo_id = b.tipo_id and u.ref_id = b.ref_id;

grant select on public.obrigacoes to authenticated;

-- Catálogo de contas novas com os nomes novos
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
    (p_conta, 'pgrc',   'PGR da empresa',                         'NR-1',        'empresa',     24),
    (p_conta, 'pcmsoc', 'PCMSO da empresa',                       'NR-7',        'empresa',     12),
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
