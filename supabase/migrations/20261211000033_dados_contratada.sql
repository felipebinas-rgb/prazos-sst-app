-- Cadastro completo das contratadas (11/12): telefone, e-mail, endereço e responsável.
-- O formulário do app exige tudo (menos o complemento) para contratadas novas; as antigas
-- aparecem como "cadastro incompleto" até alguém completar. O usuário da contratada pode
-- atualizar os dados da própria empresa, menos nome, CNPJ e situação (travados por gatilho).

alter table public.empresas
  add column telefone    text,
  add column email       text,
  add column cep         text,
  add column logradouro  text,
  add column numero      text,
  add column complemento text,
  add column bairro      text,
  add column cidade      text,
  add column uf          text,
  add column responsavel text;

-- CNPJ não repete entre as contratadas da mesma conta (compara só os dígitos)
create unique index empresas_cnpj_por_conta on public.empresas (conta_id, regexp_replace(cnpj, '\D', '', 'g'))
  where not propria and cnpj is not null and regexp_replace(cnpj, '\D', '', 'g') <> '';

-- A contratada atualiza a própria empresa
create policy empresas_contratada_atualiza on public.empresas for update to authenticated
  using (public.meu_papel() = 'terceirizada' and id = public.minha_empresa())
  with check (public.meu_papel() = 'terceirizada' and id = public.minha_empresa());

create or replace function public.empresas_proteger_contratada() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and public.meu_papel() = 'terceirizada' then
    new.nome     := old.nome;
    new.cnpj     := old.cnpj;
    new.ativa    := old.ativa;
    new.propria  := old.propria;
    new.conta_id := old.conta_id;
  end if;
  return new;
end $$;
create trigger empresas_proteger_contratada before update on public.empresas
  for each row execute function public.empresas_proteger_contratada();
