-- Catálogo inicial para construção civil.
-- As periodicidades são PADRÕES EDITÁVEIS (tela Matriz e prazos, perfil admin).
-- Valide com o SESMT e o médico coordenador antes de usar em produção:
-- onde a NR não fixa prazo, vale o que a empresa definir no PGR.
insert into public.tipos_documento (id, nome, base_legal, alvo, meses) values
  ('aso',    'ASO periódico',                          'NR-7',        'colaborador', 12),
  ('audio',  'Audiometria',                            'NR-7',        'colaborador', 12),
  ('nr18',   'Treinamento NR-18 (periódico)',          'NR-18',       'colaborador', 24),
  ('nr35',   'Trabalho em altura',                     'NR-35',       'colaborador', 24),
  ('nr10',   'NR-10 Básico',                           'NR-10',       'colaborador', 24),
  ('nr33',   'Espaço confinado',                       'NR-33',       'colaborador', 12),
  ('nr12',   'Operação de máquinas',                   'NR-12',       'colaborador', 24),
  ('nr11',   'Operador de grua/guincho',               'NR-11',       'colaborador', 12),
  ('brig',   'Brigada de incêndio',                    'NR-23',       'colaborador', 12),
  ('cipa',   'CIPA / designado',                       'NR-5',        'colaborador', 12),
  ('pgr',    'PGR da obra (revisão)',                  'NR-1/NR-18',  'obra',        24),
  ('pcmso',  'PCMSO – relatório analítico',            'NR-7',        'obra',        12),
  ('ext',    'Extintores – recarga',                   'NR-23',       'obra',        12),
  ('spda',   'Laudo SPDA / aterramento',               'NR-10',       'obra',        12),
  ('pae',    'Plano de emergência',                    'NR-18',       'obra',        12),
  ('laudo',  'Laudo de inspeção do equipamento',       'NR-18',       'equipamento', 12),
  ('manut',  'Manutenção preventiva',                  'NR-12/NR-18', 'equipamento', 1),
  ('spiq',   'Inspeção periódica de cintos/talabartes','NR-35',       'equipamento', 6),
  ('pgrc',   'PGR da contratada',                      'NR-1',        'empresa',     24),
  ('pcmsoc', 'PCMSO da contratada',                    'NR-7',        'empresa',     12),
  ('seg',    'Seguro de vida em grupo',                'Convenção coletiva', 'empresa', 12)
on conflict (id) do nothing;

insert into public.funcoes (nome) values
  ('Pedreiro'), ('Servente'), ('Carpinteiro'), ('Armador'), ('Eletricista'),
  ('Operador de grua'), ('Encarregado'), ('Técnico de segurança')
on conflict (nome) do nothing;

insert into public.matriz (funcao_id, tipo_id)
select f.id, t.tipo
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
on conflict do nothing;
