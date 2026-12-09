-- =====================================================================
-- Logo da empresa cliente (Minha conta), mostrado no topo do app.
-- Bucket público 'logos', uma pasta por conta: <conta_id>/<arquivo>
-- =====================================================================
alter table public.contas add column logo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Só o admin da conta envia, troca ou apaga o logo dela; leitura é pública (bucket público)
create policy logos_ler on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = public.minha_conta()::text);
create policy logos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = public.minha_conta()::text
              and public.meu_papel() = 'admin');
create policy logos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = public.minha_conta()::text
         and public.meu_papel() = 'admin');
