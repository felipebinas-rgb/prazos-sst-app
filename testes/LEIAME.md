# Testes do DocUpdate SST

Rodam sozinhos no GitHub a cada envio para `main` (aba **Actions › Testes**). Para rodar à mão:

## Regras de acesso (banco)
`npm run testar:banco` — monta do zero um banco local (`docupdate_teste`) com todas as migrações de
`supabase/migrations` e confere 37 regras: isolamento entre contas, o que cada perfil vê e faz,
aprovação da contratada, histórico que ninguém apaga, avisos só com documentos aprovados e limite dos anexos.
Precisa de PostgreSQL 16 e de um usuário que crie bancos (variáveis `PGHOST`, `PGUSER`, `PGPASSWORD` se preciso).

## Telas (4 perfis)
`npm run testar:telas` — gera o app com um Supabase simulado (`testes/telas/supabase-simulado.js`,
dados fictícios da "Construtora Exemplo"), abre cada tela como administrador, técnico, operador e
contratada, confere menus, bloqueios de acesso, janelas principais e se alguma tela estoura no celular.
Na primeira vez: `npx playwright install chromium`.

## Ao mudar o app
- Mudou permissão ou tabela? Acrescente o caso em `testes/banco/testes.sql`.
- Tela nova? Acrescente a rota e o texto esperado em `testes/telas/roteiro.mjs`.
- O mesmo Supabase simulado gera as imagens do tutorial (`public/tutorial/`).
