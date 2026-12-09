-- Permite colaborador sem empresa (ex.: a empresa dele foi excluída).
alter table public.colaboradores alter column empresa_id drop not null;

-- Registro de colaborador sem empresa: grava empresa_id nulo em vez de dar erro.
-- Só dá erro se o colaborador não existir.
create or replace function public.registro_definir_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.empresa_id := case new.alvo
    when 'colaborador' then (select empresa_id from public.colaboradores where id = new.ref_id)
    when 'empresa'     then new.ref_id
    else null
  end;
  if new.alvo = 'colaborador' and not exists (select 1 from public.colaboradores where id = new.ref_id) then
    raise exception 'Colaborador % não encontrado', new.ref_id;
  end if;
  new.criado_por := coalesce(auth.uid(), new.criado_por);
  return new;
end $$;
