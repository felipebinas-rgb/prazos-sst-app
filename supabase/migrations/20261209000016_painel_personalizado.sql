-- =====================================================================
-- Painel personalizável: cada usuário escolhe quais painéis aparecem.
-- Guarda só os painéis ESCONDIDOS, assim um painel novo já nasce visível.
-- =====================================================================
alter table public.profiles add column painel jsonb not null default '{"ocultos": []}'::jsonb;

-- Cada um salva só a própria escolha (sem abrir update geral no perfil)
create or replace function public.salvar_painel(p_ocultos text[]) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set painel = jsonb_build_object('ocultos', to_jsonb(coalesce(p_ocultos, '{}'::text[])))
   where id = auth.uid();
$$;
revoke all on function public.salvar_painel(text[]) from public, anon;
grant execute on function public.salvar_painel(text[]) to authenticated;
