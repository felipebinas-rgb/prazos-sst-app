-- Dados de EXEMPLO (fictícios) para testar o app. Não rode em produção.
insert into public.empresas (id, nome, propria) values
  ('00000000-0000-0000-0000-0000000000e0', 'Construtora (própria)', true),
  ('00000000-0000-0000-0000-0000000000e1', 'Elétrica Volt Ltda', false),
  ('00000000-0000-0000-0000-0000000000e2', 'Andaimes Prumo', false);

insert into public.obras (id, nome) values
  ('00000000-0000-0000-0000-0000000000a1', 'Residencial Ipê – Torre A'),
  ('00000000-0000-0000-0000-0000000000a2', 'Edifício Aurora'),
  ('00000000-0000-0000-0000-0000000000a3', 'Galpão Logístico Km 32');

insert into public.empresa_obras values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a3');

insert into public.colaboradores (nome, funcao_id, empresa_id, obra_id)
select c.nome, f.id, c.empresa::uuid, c.obra::uuid
  from (values
    ('Antônio Ribeiro',  'Pedreiro',             '00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000a1'),
    ('Cícero Alves',     'Operador de grua',     '00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000a1'),
    ('Diego Farias',     'Eletricista',          '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1'),
    ('Marcos Teixeira',  'Encarregado',          '00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000a2'),
    ('Luan Costa',       'Eletricista',          '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a2'),
    ('Wesley Prado',     'Servente',             '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a2'),
    ('Marina Lopes',     'Técnico de segurança', '00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000a3'),
    ('José Carlos Brito','Carpinteiro',          '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a3')
  ) as c(nome, funcao, empresa, obra)
  join public.funcoes f on f.nome = c.funcao;

with e as (
  insert into public.equipamentos (nome, obra_id) values
    ('Grua torre GT-01',            '00000000-0000-0000-0000-0000000000a1'),
    ('Elevador cremalheira EC-02',  '00000000-0000-0000-0000-0000000000a1'),
    ('Lote de cintos paraquedista', '00000000-0000-0000-0000-0000000000a3')
  returning id, nome
)
insert into public.equipamento_tipos (equipamento_id, tipo_id)
select e.id, t.tipo from e
  join (values ('Grua torre GT-01','laudo'),('Grua torre GT-01','manut'),
               ('Elevador cremalheira EC-02','laudo'),('Elevador cremalheira EC-02','manut'),
               ('Lote de cintos paraquedista','spiq')) as t(nome, tipo) on t.nome = e.nome;
