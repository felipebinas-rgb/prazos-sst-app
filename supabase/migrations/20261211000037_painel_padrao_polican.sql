-- Painel inicial de usuários novos = layout de felipe@polican.com.br em 11/12/2026 (cópia fixa, não acompanha mudanças).
-- Usuários existentes não mudam. Para a contratada os gráficos seguem começando desligados (regra no app).
alter table public.profiles alter column painel set default
  '{"ordem": ["g_tipos", "g_situacao", "g_meses", "aprovacoes", "propria", "impedidos", "terceiras", "obras", "pendentes"], "ocultos": ["terceiras", "obras"]}'::jsonb;
