-- Anexos: só PDF, JPG e PNG, teto de 10 MB por arquivo no servidor.
-- No app: PDF até 10 MB para documentos de obra e de empresa (programas e laudos),
-- até 2 MB para colaboradores e equipamentos; fotos sempre reduzidas para até 2 MB;
-- HEIC do iPhone convertido para JPG antes do envio.
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
 where id = 'anexos';
