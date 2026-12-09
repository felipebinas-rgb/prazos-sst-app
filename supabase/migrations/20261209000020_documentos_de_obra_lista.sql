-- =====================================================================
-- "Matriz obra × documentos" vira uma lista única: toda obra exige todos os
-- documentos de obra. Exceções passam a ser N/A na própria obra.
-- Cada desmarcação que existia vira um N/A, para nada mudar no que é cobrado.
-- =====================================================================
insert into public.nao_aplica (conta_id, tipo_id, ref_id, motivo)
select o.conta_id, t.id, o.id, 'Desmarcado na antiga matriz obra × documentos'
  from public.obras o
  join public.tipos_documento t on t.conta_id = o.conta_id and t.alvo = 'obra'
 where not exists (select 1 from public.obra_tipos ot
                    where ot.conta_id = o.conta_id and ot.obra_id = o.id and ot.tipo_id = t.id)
on conflict do nothing;

insert into public.obra_tipos (conta_id, obra_id, tipo_id)
select o.conta_id, o.id, t.id
  from public.obras o
  join public.tipos_documento t on t.conta_id = o.conta_id and t.alvo = 'obra'
on conflict do nothing;
