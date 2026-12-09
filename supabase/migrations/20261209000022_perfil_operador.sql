-- =====================================================================
-- Perfis: entra o "operador de documentos" (o que o técnico fazia até aqui:
-- registra e renova documentos, cadastra colaboradores e equipamentos, N/A)
-- e o técnico de segurança passa a gerir também Matrizes e prazos.
-- Obs.: o "add value" precisa rodar fora de transação (antes do resto).
-- =====================================================================
alter type public.papel add value if not exists 'operador';

-- Equipe interna = administrador, técnico e operador
create or replace function public.eh_equipe_interna() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel()::text in ('admin', 'tecnico', 'operador'), false)
$$;

-- Quem gerencia matrizes, documentos e prazos: administrador e técnico
create or replace function public.pode_gerir_matrizes() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel()::text in ('admin', 'tecnico'), false)
$$;
grant execute on function public.pode_gerir_matrizes() to authenticated;

drop policy if exists tipos_admin on public.tipos_documento;
create policy tipos_admin on public.tipos_documento for all to authenticated
  using (public.pode_gerir_matrizes()) with check (public.pode_gerir_matrizes());
drop policy if exists funcoes_admin on public.funcoes;
create policy funcoes_admin on public.funcoes for all to authenticated
  using (public.pode_gerir_matrizes()) with check (public.pode_gerir_matrizes());
drop policy if exists matriz_admin on public.matriz;
create policy matriz_admin on public.matriz for all to authenticated
  using (public.pode_gerir_matrizes()) with check (public.pode_gerir_matrizes());
drop policy if exists obra_tipos_admin on public.obra_tipos;
create policy obra_tipos_admin on public.obra_tipos for all to authenticated
  using (public.pode_gerir_matrizes()) with check (public.pode_gerir_matrizes());
