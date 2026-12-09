# Modelos de e-mail do Supabase Auth

Colados em Authentication › Emails › Templates (exige SMTP próprio, já configurado com naoresponda@docupdate.com.br via mail.docupdate.com.br:465).

| Modelo no Supabase | Arquivo | Assunto |
|---|---|---|
| Invite user | `convite.html` | Seu acesso ao Prazos SST · Obras |
| Reset password | `redefinir-senha.html` | Redefinir sua senha · Prazos SST |

Os links usam `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=...`. A tela `/definir-senha` só valida o código quando a pessoa clica em "Continuar", para o antivírus do e-mail não gastar o link.
