-- =====================================================================
-- Documentos de obra padrão: PCMSO, PGR e LTCAT (nesta ordem).
-- 1) Conta modelo: cria o LTCAT e ajusta a ordem.
-- 2) Lista padrão do app (usada sem conta modelo) com os mesmos três.
-- =====================================================================
insert into public.tipos_documento (conta_id, id, nome, base_legal, alvo, meses, ordem)
select conta_modelo, 'ltcat', 'LTCAT', 'Lei 8.213/91, art. 58', 'obra', 12, 3
  from public.plataforma_config where conta_modelo is not null
on conflict do nothing;
update public.tipos_documento t set ordem = case t.id when 'pcmso' then 1 when 'pgr' then 2 when 'ltcat' then 3 end
  from public.plataforma_config p
 where t.conta_id = p.conta_modelo and t.alvo = 'obra' and t.id in ('pcmso', 'pgr', 'ltcat');
update public.tipos_documento t set ordem = t.ordem + 10
  from public.plataforma_config p
 where t.conta_id = p.conta_modelo and t.alvo = 'obra' and t.id not in ('pcmso', 'pgr', 'ltcat') and t.ordem < 10;

create or replace function public.semear_conta(p_conta uuid, p_empresa text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_modelo uuid := (select conta_modelo from public.plataforma_config limit 1);
begin
  if v_modelo is not null and v_modelo <> p_conta
     and exists (select 1 from public.tipos_documento where conta_id = v_modelo) then
    insert into public.tipos_documento (conta_id, id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem)
    select p_conta, id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem
      from public.tipos_documento where conta_id = v_modelo
    on conflict do nothing;

    insert into public.funcoes (conta_id, nome)
    select p_conta, nome from public.funcoes where conta_id = v_modelo
    on conflict do nothing;

    insert into public.matriz (conta_id, funcao_id, tipo_id)
    select p_conta, fn.id, m.tipo_id
      from public.matriz m
      join public.funcoes fo on fo.id = m.funcao_id
      join public.funcoes fn on fn.conta_id = p_conta and fn.nome = fo.nome
     where m.conta_id = v_modelo
    on conflict do nothing;
  else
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
      (p_conta, 'pcmso',  'PCMSO',                                  'NR-7',        'obra',        12),
      (p_conta, 'pgr',    'PGR',                                    'NR-1/NR-18',  'obra',        24),
      (p_conta, 'ltcat',  'LTCAT',                                  'Lei 8.213/91, art. 58', 'obra', 12),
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
  end if;

  -- Garante a empresa própria (caso a conta tenha sido criada antes do gatilho)
  if not exists (select 1 from public.empresas where conta_id = p_conta and propria) then
    insert into public.empresas (conta_id, nome, propria) values (p_conta, p_empresa, true);
  end if;
end $$;
revoke all on function public.semear_conta(uuid, text) from public, anon, authenticated;
grant execute on function public.semear_conta(uuid, text) to service_role;
