-- Ordem dos blocos do painel por usuário: profiles.painel = { ocultos: [...], ordem: [...] }
-- A versão de 1 parâmetro passa a preservar a ordem já salva.
create or replace function public.salvar_painel(p_ocultos text[]) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set painel = coalesce(painel, '{}'::jsonb) || jsonb_build_object('ocultos', to_jsonb(coalesce(p_ocultos, '{}'::text[])))
   where id = auth.uid();
$$;

create or replace function public.salvar_painel(p_ocultos text[], p_ordem text[]) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set painel = jsonb_build_object('ocultos', to_jsonb(coalesce(p_ocultos, '{}'::text[])),
                                     'ordem',   to_jsonb(coalesce(p_ordem,   '{}'::text[])))
   where id = auth.uid();
$$;
revoke all on function public.salvar_painel(text[], text[]) from public, anon;
grant execute on function public.salvar_painel(text[], text[]) to authenticated;
