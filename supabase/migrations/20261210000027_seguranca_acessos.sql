-- Segurança extra (10/12):
--  1) Histórico de alterações só para leitura também na permissão da tabela (segunda camada;
--     a gravação continua sendo feita pelo gatilho auditar(), que roda como dono do banco).
--  2) Registro de acessos: quem entrou, quando, IP e navegador (Marco Civil, art. 15: mínimo 6 meses).
--     Guardado por 12 meses e apagado depois por uma tarefa semanal.

-- 1) Histórico
revoke insert, update, delete, truncate, references, trigger on public.auditoria from anon, authenticated;
revoke all on public.auditoria from anon;

-- 2) Acessos
create table public.acessos (
  id         bigint generated always as identity primary key,
  conta_id   uuid not null references public.contas(id) on delete cascade,
  usuario_id uuid references auth.users(id) on delete set null,
  email      text,
  sessao     text,
  ip         text,
  navegador  text,
  quando     timestamptz not null default now()
);
create unique index acessos_sessao on public.acessos (usuario_id, sessao) where sessao is not null;
create index acessos_conta_quando on public.acessos (conta_id, quando desc);

alter table public.acessos enable row level security;
create policy conta_isolada on public.acessos as restrictive for all to authenticated
  using (conta_id = public.minha_conta()) with check (conta_id = public.minha_conta());
-- O admin vê os acessos da conta; cada usuário vê os próprios.
create policy acessos_ler on public.acessos for select to authenticated
  using (public.meu_papel() = 'admin' or usuario_id = auth.uid());
revoke all on public.acessos from anon, authenticated;
grant select on public.acessos to authenticated;

-- Chamada pelo app ao entrar. Uma linha por sessão de login (repetir não duplica).
-- O IP vem dos cabeçalhos da requisição repassados pelo Supabase.
create or replace function public.registrar_acesso(p_navegador text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  h json;
  v_ip text;
begin
  if auth.uid() is null then return; end if;
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
  v_ip := coalesce(h->>'cf-connecting-ip', nullif(trim(split_part(h->>'x-forwarded-for', ',', 1)), ''), h->>'x-real-ip');
  insert into public.acessos (conta_id, usuario_id, email, sessao, ip, navegador)
  select p.conta_id, p.id, p.email, auth.jwt()->>'session_id', left(v_ip, 64), left(p_navegador, 300)
    from public.profiles p
   where p.id = auth.uid() and p.conta_id is not null
  on conflict (usuario_id, sessao) where sessao is not null do nothing;
end $$;
revoke all on function public.registrar_acesso(text) from public, anon;
grant execute on function public.registrar_acesso(text) to authenticated;

create or replace function public.limpar_acessos()
returns integer language sql security definer set search_path = public as $$
  with x as (delete from public.acessos where quando < now() - interval '12 months' returning 1)
  select count(*)::int from x
$$;
revoke all on function public.limpar_acessos() from public, anon, authenticated;

-- Tarefa semanal (domingo, 04:17 UTC), se o pg_cron estiver ligado (no Supabase está).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('limpar-acessos', '17 4 * * 0', 'select public.limpar_acessos()');
  end if;
end $$;
