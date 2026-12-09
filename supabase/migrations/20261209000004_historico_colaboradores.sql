-- Histórico de movimentações dos colaboradores (entrada, troca de obra, desligamento).
-- Alimenta o gráfico "colaboradores por obra, mês a mês" do painel.
create table if not exists public.colaborador_eventos (
  id             bigint generated always as identity primary key,
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  obra_id        uuid,            -- sem FK: excluir uma obra não pode ser bloqueado pelo histórico
  ativo          boolean not null,
  em             timestamptz not null default now()
);
create index if not exists colaborador_eventos_idx on public.colaborador_eventos (colaborador_id, em);

-- Grava um evento no cadastro e sempre que a obra ou a situação mudar.
create or replace function public.registrar_evento_colaborador() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT'
     or new.obra_id is distinct from old.obra_id
     or new.ativo is distinct from old.ativo then
    insert into public.colaborador_eventos (colaborador_id, obra_id, ativo)
    values (new.id, new.obra_id, new.ativo);
  end if;
  return new;
end $$;

drop trigger if exists colaborador_evento on public.colaboradores;
create trigger colaborador_evento after insert or update on public.colaboradores
  for each row execute function public.registrar_evento_colaborador();

-- Ponto de partida para quem já existia: entrada na data do cadastro.
-- Desligados antes desta migração não têm data de saída conhecida: conta-se hoje.
insert into public.colaborador_eventos (colaborador_id, obra_id, ativo, em)
select c.id, c.obra_id, true, c.criado_em
  from public.colaboradores c
 where not exists (select 1 from public.colaborador_eventos e where e.colaborador_id = c.id);
insert into public.colaborador_eventos (colaborador_id, obra_id, ativo, em)
select c.id, c.obra_id, false, now()
  from public.colaboradores c
 where not c.ativo
   and not exists (select 1 from public.colaborador_eventos e where e.colaborador_id = c.id and not e.ativo);

-- Quem pode ver o colaborador pode ver o histórico dele (a RLS de colaboradores vale no exists).
alter table public.colaborador_eventos enable row level security;
drop policy if exists eventos_ler on public.colaborador_eventos;
create policy eventos_ler on public.colaborador_eventos for select to authenticated
  using (exists (select 1 from public.colaboradores c where c.id = colaborador_id));

grant select on public.colaborador_eventos to authenticated;
grant select, insert, update, delete on public.colaborador_eventos to service_role;
