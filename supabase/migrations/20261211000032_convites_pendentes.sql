-- Usuários com convite pendente (nunca entraram): o admin vê na tela Usuários e pode reenviar o convite.
create or replace function public.convites_pendentes()
returns table (id uuid, convidado_em timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select p.id, u.invited_at
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.conta_id = public.minha_conta()
     and public.meu_papel() = 'admin'
     and u.last_sign_in_at is null
$$;
revoke all on function public.convites_pendentes() from public, anon;
grant execute on function public.convites_pendentes() to authenticated;
