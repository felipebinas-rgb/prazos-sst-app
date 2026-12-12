-- Modelos salvos (11/12): cópia fixa das matrizes da conta modelo, para clientes novos.
-- Escolha no painel Plataforma: "Polican Engenharia (atual)" = copia a conta modelo ao vivo (como antes)
-- ou "Piloto" = copia sempre a foto salva aqui, mesmo que a conta modelo mude depois.
create table public.modelos_salvos (
  id        text primary key,
  nome      text not null,
  criado_em timestamptz not null default now(),
  tipos     jsonb not null,   -- [{id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem, impede}]
  funcoes   jsonb not null,   -- ["Pedreiro", ...]
  matriz    jsonb not null    -- [{funcao, tipo}]
);
alter table public.modelos_salvos enable row level security;
create policy modelos_dono_ler on public.modelos_salvos for select to authenticated using (public.eh_dono_plataforma());
grant select on public.modelos_salvos to authenticated;
grant select, insert, update, delete on public.modelos_salvos to service_role;

alter table public.plataforma_config
  add column modelo_salvo text references public.modelos_salvos(id) on delete set null;

-- Foto "Piloto" da conta modelo agora
insert into public.modelos_salvos (id, nome, tipos, funcoes, matriz)
select 'piloto', 'Piloto',
  coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'base_legal', t.base_legal, 'alvo', t.alvo, 'meses', t.meses,
                    'ativo', t.ativo, 'aviso1', t.aviso1, 'aviso2', t.aviso2, 'aviso3', t.aviso3, 'ordem', t.ordem, 'impede', t.impede) order by t.ordem, t.id)
              from public.tipos_documento t where t.conta_id = c.conta_modelo), '[]'),
  coalesce((select jsonb_agg(f.nome order by f.nome) from public.funcoes f where f.conta_id = c.conta_modelo), '[]'),
  coalesce((select jsonb_agg(jsonb_build_object('funcao', f.nome, 'tipo', m.tipo_id) order by f.nome, m.tipo_id)
              from public.matriz m join public.funcoes f on f.id = m.funcao_id where m.conta_id = c.conta_modelo), '[]')
  from public.plataforma_config c
 where c.conta_modelo is not null;

create or replace function public.semear_conta(p_conta uuid, p_empresa text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_modelo uuid := (select conta_modelo from public.plataforma_config limit 1);
  s public.modelos_salvos;
begin
  select m.* into s from public.modelos_salvos m join public.plataforma_config c on c.modelo_salvo = m.id limit 1;

  if s.id is not null and jsonb_array_length(s.tipos) > 0 then
    insert into public.tipos_documento (conta_id, id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem, impede)
    select p_conta, x.id, x.nome, x.base_legal, x.alvo, x.meses, coalesce(x.ativo, true), x.aviso1, x.aviso2, x.aviso3, coalesce(x.ordem, 1000), coalesce(x.impede, true)
      from jsonb_to_recordset(s.tipos) as x(id text, nome text, base_legal text, alvo text, meses int, ativo boolean,
                                            aviso1 int, aviso2 int, aviso3 int, ordem int, impede boolean)
    on conflict do nothing;

    insert into public.funcoes (conta_id, nome)
    select p_conta, f from jsonb_array_elements_text(s.funcoes) f
    on conflict do nothing;

    insert into public.matriz (conta_id, funcao_id, tipo_id)
    select p_conta, fn.id, x.tipo
      from jsonb_to_recordset(s.matriz) as x(funcao text, tipo text)
      join public.funcoes fn on fn.conta_id = p_conta and fn.nome = x.funcao
    on conflict do nothing;

  elsif v_modelo is not null and v_modelo <> p_conta
     and exists (select 1 from public.tipos_documento where conta_id = v_modelo) then
    insert into public.tipos_documento (conta_id, id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem, impede)
    select p_conta, id, nome, base_legal, alvo, meses, ativo, aviso1, aviso2, aviso3, ordem, impede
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

  if not exists (select 1 from public.empresas where conta_id = p_conta and propria) then
    insert into public.empresas (conta_id, nome, propria) values (p_conta, p_empresa, true);
  end if;
end $$;
revoke all on function public.semear_conta(uuid, text) from public, anon, authenticated;
grant execute on function public.semear_conta(uuid, text) to service_role;
