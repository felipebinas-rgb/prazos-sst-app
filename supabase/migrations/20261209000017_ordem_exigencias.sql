-- =====================================================================
-- Ordem das exigências (colunas da matriz de função), definida pelo admin.
-- Começa pela ordem alfabética atual; documentos novos entram no fim (1000).
-- =====================================================================
alter table public.tipos_documento add column ordem int not null default 1000;

update public.tipos_documento t
   set ordem = x.n
  from (select conta_id, id, row_number() over (partition by conta_id, alvo order by nome) as n
          from public.tipos_documento) x
 where x.conta_id = t.conta_id and x.id = t.id;
