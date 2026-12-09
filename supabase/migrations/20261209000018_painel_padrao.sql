-- Painel: para usuários novos, Obras e Empresas terceiras começam desligados
alter table public.profiles alter column painel set default '{"ocultos": ["obras", "terceiras"]}'::jsonb;
