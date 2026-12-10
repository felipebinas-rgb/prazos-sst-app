-- Anexos: só PDF, JPG e PNG, no máximo 2 MB por arquivo, travado também no servidor.
-- (O app já converte HEIC para JPG e reduz fotos antes de enviar.)
update storage.buckets
   set file_size_limit = 2097152,
       allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
 where id = 'anexos';
