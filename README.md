# Prazos SST · Obras

App web (funciona no celular) para controlar o vencimento de documentos de SST em
obras de construção civil, com **login por e-mail e senha** e três perfis de acesso.

- **Front-end:** React + Vite
- **Back-end:** Supabase (autenticação, banco PostgreSQL, arquivos, Edge Functions)
- **Segurança:** as regras de quem vê o quê ficam no banco (RLS), não só nas telas

## Perfis

| Perfil | O que vê | O que faz |
|---|---|---|
| **Administrador** | Tudo | Convida e desativa usuários, edita a matriz, prazos, obras e empresas, corrige registros |
| **Técnico de segurança** | Tudo | Registra e renova documentos, cadastra colaboradores e equipamentos |
| **Contratada** | Só os colaboradores e documentos da própria empresa, nas obras em que atua | Cadastra os próprios colaboradores e envia ASOs, certificados, PGR e seguro |

Regras importantes:

- **Ninguém se cadastra sozinho.** O acesso é só por convite do administrador: a pessoa recebe um e-mail e cria a senha.
- **Um usuário que se cadastrar por fora fica sem acesso.** Se alguém conseguir criar conta sem convite, ela fica *inativa* e não vê nada.
- **Renovar não apaga nada.** Cada renovação cria um registro novo e o histórico é mantido. Só o administrador pode alterar ou apagar um registro.
- **Anexos ficam num armazenamento privado.** Os arquivos abrem por link temporário de 5 minutos. A contratada só acessa a pasta da própria empresa.

## Estrutura

```
supabase/
  migrations/
    20261207000001_esquema.sql    tabelas, RLS por perfil, view "obrigacoes"
    20261207000002_anexos.sql     bucket privado de anexos + regras
    20261207000003_catalogo.sql   documentos, funções e matriz de construção civil
  seed.sql                        dados de exemplo (opcional, só para teste)
  functions/convidar-usuario/     envia convite e define o perfil (só admin)
src/
  App.jsx                         rotas e controle de acesso por perfil
  auth.jsx                        sessão e perfil do usuário
  paginas/                        Entrar, senha, Painel, Documentos, Equipe,
                                  Cadastros, Matriz e prazos, Usuários
```

## Como colocar no ar

### 1. Criar o projeto no Supabase
Crie uma conta em supabase.com e um projeto novo (região **South America – São Paulo**).
Guarde a senha do banco.

### 2. Criar o banco
No painel do projeto, abra o **SQL Editor** e execute, **nesta ordem**, o conteúdo de:

1. `supabase/migrations/20261207000001_esquema.sql`
2. `supabase/migrations/20261207000002_anexos.sql`
3. `supabase/migrations/20261207000003_catalogo.sql`
4. (opcional, para testar) `supabase/seed.sql`

Quem usa a CLI do Supabase pode fazer tudo com `supabase link` e depois `supabase db push`.

### 3. Configurar o login
Em **Authentication**:

- **Desligue o cadastro aberto.** Desative a opção que permite novos usuários se cadastrarem sozinhos ("Allow new users to sign up"). O convite feito pelo admin continua funcionando.
- **Cadastre as URLs.** Em URL Configuration, preencha:
  - **Site URL:** o endereço do app (ex.: `https://prazos.suaempresa.com.br`).
  - **Redirect URLs:** `http://localhost:5173/**` e `https://prazos.suaempresa.com.br/**`.
- **Configure um SMTP próprio** (Resend, SendGrid, Amazon SES ou o e-mail da empresa). O envio de e-mail que vem embutido no Supabase serve só para testes e tem limite baixo de mensagens.
- **Traduza os modelos de e-mail.** Em Email Templates, passe para português pelo menos os de **Invite user** e **Reset password**.

### 4. Publicar a função de convite
Pela CLI:

```bash
supabase functions deploy convidar-usuario
supabase secrets set SITE_URL=https://prazos.suaempresa.com.br
```

Sem a CLI, crie no painel, em **Edge Functions**, uma função chamada `convidar-usuario`.
Cole nela o conteúdo de `supabase/functions/convidar-usuario/index.ts` e cadastre o segredo `SITE_URL`.

### 5. Criar o primeiro administrador
1. Em **Authentication › Users**, adicione o seu usuário com e-mail e senha.
2. No **SQL Editor**, rode:

```sql
update public.profiles
   set papel = 'admin', ativo = true, nome = 'Seu Nome'
 where email = 'seu@email.com.br';
```

Daí em diante, os outros usuários são convidados pela tela **Usuários** do app.

### 6. Rodar no computador

```bash
npm install
cp .env.example .env    # preencha URL e chave anon (Project Settings › API)
npm run dev             # abre em http://localhost:5173
```

### 7. Publicar
Envie a pasta para a Vercel ou para a Netlify. Os arquivos `vercel.json` e `public/_redirects` já estão prontos para as rotas funcionarem.

Na hospedagem, cadastre as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
Depois, coloque o domínio final na **Site URL**, nas **Redirect URLs** e no segredo `SITE_URL`.

No celular, basta abrir o endereço e usar **Adicionar à tela inicial**: o app abre como aplicativo.
Para publicar nas lojas (Play Store e App Store), o caminho é empacotar com Capacitor.

## Fluxo de uso
1. **O admin monta a base.** Cadastra obras e empresas (marcando onde cada contratada atua), ajusta a matriz e os prazos, e convida os técnicos e as contratadas.
2. **O app gera as obrigações.** Técnicos e contratadas cadastram colaboradores, e o app cria automaticamente os ASOs e treinamentos que a função exige.
3. **Os documentos são registrados e renovados.** Cada um entra com data e anexo, e o painel mostra o que está vencido, o que vence em até 30 e em até 90 dias, e o que ainda não tem registro.

## Atenção
- **Valide os prazos antes de usar em produção.** As periodicidades do catálogo são padrões editáveis. Confira com o SESMT e o médico coordenador, porque onde a NR não fixa prazo vale o que a empresa definir no PGR.
- **O "hoje" é calculado em UTC.** A situação de cada documento é calculada pelo banco no fuso UTC. Perto da meia-noite, isso pode deslocar a contagem em um dia.

## Próximos passos sugeridos
- **Alertas automáticos.** Uma Edge Function agendada (pg_cron) que envia e-mail ou push 90/60/30/7 dias antes de cada vencimento.
- **Log de auditoria.** Registrar quem registrou ou alterou o quê.
- **Mais segurança para administradores.** Verificação em duas etapas (MFA) para quem tem perfil admin.
