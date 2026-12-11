-- Exclusão definitiva de colaborador (só admin, só desligado).
-- Apaga o colaborador e o que é dele: documentos registrados, marcações de "não se aplica",
-- histórico (cascata) e desvincula as leituras de crachá (set null).
-- A trilha de auditoria registra as exclusões pelos gatilhos existentes e não é apagada.
-- Devolve os caminhos dos arquivos (anexos e foto) para o app apagá-los do armazenamento,
-- porque o Supabase não permite apagar arquivos direto pelas tabelas de storage.
create or replace function public.excluir_colaborador(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k public.colaboradores;
  v_anexos text[];
  v_docs int;
begin
  if public.meu_papel() is distinct from 'admin' then
    raise exception 'Só o administrador pode excluir colaboradores.' using errcode = '42501';
  end if;
  select * into k from public.colaboradores where id = p_id and conta_id = public.minha_conta() for update;
  if not found then
    raise exception 'Colaborador não encontrado.' using errcode = 'P0002';
  end if;
  if k.ativo then
    raise exception 'Desligue o colaborador antes de excluir.' using errcode = '22023';
  end if;

  select coalesce(array_agg(anexo_path) filter (where anexo_path is not null), '{}'), count(*)
    into v_anexos, v_docs
    from public.registros where alvo = 'colaborador' and ref_id = p_id;

  delete from public.registros where alvo = 'colaborador' and ref_id = p_id;
  delete from public.nao_aplica where ref_id = p_id;
  delete from public.colaboradores where id = p_id;

  return jsonb_build_object('documentos', v_docs, 'anexos', to_jsonb(v_anexos), 'foto', k.foto_path);
end $$;
revoke all on function public.excluir_colaborador(uuid) from public, anon;
grant execute on function public.excluir_colaborador(uuid) to authenticated;
