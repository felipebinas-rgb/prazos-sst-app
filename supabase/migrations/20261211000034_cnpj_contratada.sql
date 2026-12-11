-- Contratada pode informar o CNPJ da própria empresa quando ele ainda está vazio.
-- Depois de preenchido, só a construtora altera (como antes). Nome continua travado.
create or replace function public.empresas_proteger_contratada() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and public.meu_papel() = 'terceirizada' then
    new.nome     := old.nome;
    if coalesce(regexp_replace(old.cnpj, '\D', '', 'g'), '') <> '' then
      new.cnpj := old.cnpj;
    end if;
    new.ativa    := old.ativa;
    new.propria  := old.propria;
    new.conta_id := old.conta_id;
  end if;
  return new;
end $$;
