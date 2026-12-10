-- Registro dos aceites dos textos legais (Termos de Uso, Política de Privacidade, Acordo LGPD).
--  tipo 'termos'            → o administrador aceitou Termos + Privacidade + Acordo LGPD daquela versão
--                             (no cadastro, pela função criar-conta, ou no app quando a versão muda)
--  tipo 'aviso_privacidade' → cada usuário viu o aviso de privacidade no primeiro acesso
-- Ninguém edita nem apaga pelo app; só entra pela função registrar_aceite (ou pelo servidor).

create table public.aceites (
  id         bigint generated always as identity primary key,
  conta_id   uuid not null default public.minha_conta() references public.contas(id) on delete cascade,
  usuario_id uuid references auth.users(id) on delete set null,
  email      text,
  tipo       text not null check (tipo in ('termos', 'aviso_privacidade')),
  versao     text not null,
  aceito_em  timestamptz not null default now()
);
create index aceites_conta on public.aceites (conta_id, tipo, versao);

alter table public.aceites enable row level security;
create policy conta_isolada on public.aceites as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
-- Todos da conta sabem se os Termos foram aceitos; o aviso de privacidade, só o próprio usuário e o admin.
create policy aceites_ler on public.aceites for select to authenticated
  using (tipo = 'termos' or usuario_id = auth.uid() or public.meu_papel() = 'admin');

revoke all on public.aceites from anon, authenticated;
grant select on public.aceites to authenticated;

create or replace function public.registrar_aceite(p_tipo text, p_versao text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login para continuar.'; end if;
  if p_tipo not in ('termos', 'aviso_privacidade') or coalesce(trim(p_versao), '') = '' then
    raise exception 'Aceite inválido.';
  end if;
  if p_tipo = 'termos' and public.meu_papel() is distinct from 'admin' then
    raise exception 'Só o administrador da conta aceita os Termos.';
  end if;
  insert into public.aceites (conta_id, usuario_id, email, tipo, versao)
  select p.conta_id, p.id, p.email, p_tipo, left(trim(p_versao), 20)
    from public.profiles p
   where p.id = auth.uid() and p.ativo and p.conta_id is not null;
  if not found then raise exception 'Usuário sem conta ativa.'; end if;
end $$;

revoke all on function public.registrar_aceite(text, text) from public, anon;
grant execute on function public.registrar_aceite(text, text) to authenticated;
