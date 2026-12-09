-- Bucket privado para certificados, ASOs e laudos.
-- Caminho dos arquivos: <empresa_id ou 'interno'>/<uuid>.<ext>
insert into storage.buckets (id, name, public)
values ('anexos', 'anexos', false)
on conflict (id) do nothing;

-- Equipe interna: lê e envia qualquer anexo.
create policy anexos_interna_ler on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and public.eh_equipe_interna());
create policy anexos_interna_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.eh_equipe_interna());

-- Contratada: só a pasta da própria empresa.
create policy anexos_contratada_ler on storage.objects for select to authenticated
  using (bucket_id = 'anexos'
         and (storage.foldername(name))[1] = public.minha_empresa()::text);
create policy anexos_contratada_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos'
              and (storage.foldername(name))[1] = public.minha_empresa()::text);

-- Apagar anexos: só admin.
create policy anexos_admin_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and public.meu_papel() = 'admin');
