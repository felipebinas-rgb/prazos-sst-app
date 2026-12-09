-- Agendamento do e-mail de avisos (rodar uma vez no SQL Editor do Supabase).
-- O segredo fica no Vault com o nome 'cron_alertas' e é o mesmo valor do
-- secret CRON_SECRET das Edge Functions. Não versionar o valor.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- select vault.create_secret('<mesmo valor do CRON_SECRET>', 'cron_alertas');

-- Todo dia às 10:07 UTC (07:07 em Brasília)
select cron.schedule('enviar-alertas-diario', '7 10 * * *', $$
  select net.http_post(
    url := 'https://syxedgsgypzphlzpfgck.supabase.co/functions/v1/enviar-alertas',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_alertas')),
    body := '{}'::jsonb)
$$);
