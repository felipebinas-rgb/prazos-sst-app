# Acordo de Tratamento de Dados (LGPD)

Versão {{VERSAO}} · vigente desde {{VIGENCIA}}

Este Acordo faz parte dos [Termos de Uso](/termos) e regula o tratamento de dados pessoais que o **Cliente** (a empresa que contrata o DocUpdate) cadastra no sistema. De um lado está o Cliente, como **controlador**; do outro, **{{RAZAO}}**, CNPJ {{CNPJ}} ("DocUpdate"), como **operador**, nos termos da Lei 13.709/2018 ("LGPD").

## 1. Objeto

1.1. O DocUpdate trata dados pessoais em nome do Cliente exclusivamente para prestar o serviço descrito nos Termos de Uso: guardar cadastros e documentos de SST, calcular vencimentos, enviar avisos, registrar aprovações e histórico e emitir relatórios.

1.2. **Titulares:** colaboradores do Cliente, colaboradores de empresas contratadas pelo Cliente e usuários indicados pelo Cliente.

1.3. **Dados tratados:** nome, CPF, foto (opcional, para o crachá), função, empresa, obra, situação (ativo ou inativo), histórico de movimentações, datas de realização e vencimento de documentos e os arquivos anexados, que podem incluir **dados de saúde** (por exemplo, ASO) e outros documentos de SST, como certificados de treinamento e fichas de EPI.

1.4. **Crachá com QR code (adicional):** quando o Cliente contrata esse adicional e imprime os crachás, ele instrui o DocUpdate a mostrar, a quem ler o QR code do crachá, o nome, a foto (quando cadastrada), a função, a empresa, a obra e se o colaborador está liberado ou impedido, e a registrar cada leitura (data, hora, resultado e, se houver login, quem leu), guardando esse registro por 12 meses. O detalhe de cada documento só aparece para usuários logados do próprio Cliente. Cabe ao Cliente informar os colaboradores e recolher os crachás de quem sair; o DocUpdate desativa o código de colaborador desligado e gera código novo quando o Cliente pedir.

1.5. **Duração:** enquanto durar a assinatura e o prazo de exportação previsto na cláusula 8.

## 2. Responsabilidades do Cliente (controlador)

O Cliente:

- define as finalidades do tratamento e é responsável por ter base legal para tratar os dados que cadastra, em especial os dados de saúde;
- informa aos seus colaboradores e às empresas contratadas que os dados serão tratados em sistema de terceiro;
- cadastra apenas os dados necessários e mantém os dados corretos e atualizados;
- concede e retira acessos de usuários e escolhe o perfil de cada um;
- responde aos pedidos dos titulares, com o apoio do DocUpdate quando necessário.

## 3. Obrigações do DocUpdate (operador)

O DocUpdate:

- trata os dados somente conforme as instruções do Cliente, expressas nos Termos, neste Acordo e nas configurações que o Cliente faz no sistema;
- não usa os dados para finalidade própria, não os vende e não os compartilha, salvo com os suboperadores da cláusula 5 ou por exigência legal;
- garante que as pessoas autorizadas a acessar os dados estão obrigadas a sigilo e só acessam o necessário, por exemplo para suporte solicitado pelo Cliente ou para manutenção;
- adota as medidas de segurança da cláusula 4;
- avisa o Cliente se receber instrução que considere contrária à LGPD.

## 4. Medidas de segurança

- Conexão criptografada (HTTPS) entre o navegador e o sistema.
- Isolamento dos dados de cada Cliente no banco de dados, com regras de acesso que impedem uma conta de ler ou alterar dados de outra.
- Perfis de acesso: administrador, técnico de segurança, operador de documentos e contratada; a contratada acessa somente os dados da própria empresa.
- Arquivos em armazenamento privado, abertos apenas por links temporários gerados para usuários autorizados.
- Limite de formato e tamanho dos arquivos enviados.
- Senhas guardadas de forma cifrada pelo provedor de login; o DocUpdate não tem acesso a elas.
- Histórico de alterações (quem fez o quê e quando), que os usuários não podem editar nem apagar.
- Registro de acessos (data, hora, IP e navegador), guardado por 12 meses e visível ao administrador da conta.
- Aprovação, pelo Cliente, dos documentos enviados por contratadas antes de contarem como válidos.

## 5. Suboperadores

5.1. O Cliente autoriza o uso dos seguintes fornecedores: **Supabase** (banco de dados, login e arquivos; servidor: {{REGIAO}}), **Homehost** (envio de e-mails) e, para a parte de pagamento, o intermediador de pagamento contratado. O GitHub hospeda apenas os arquivos das telas do aplicativo e não recebe os dados cadastrados.

5.2. O DocUpdate exige dos suboperadores obrigações de proteção de dados compatíveis com este Acordo e responde por eles perante o Cliente, nos limites da lei.

5.3. A troca ou inclusão de suboperador será informada na [Política de Privacidade](/privacidade). O Cliente que discordar de forma fundamentada pode encerrar o contrato sem multa.

## 6. Transferência internacional

Quando um suboperador tratar dados fora do Brasil, o DocUpdate adotará os mecanismos previstos no art. 33 da LGPD e na regulamentação da ANPD, como cláusulas-padrão contratuais.

## 7. Incidentes de segurança

7.1. O DocUpdate avisará o Cliente, pelo e-mail do administrador da conta, sobre incidente de segurança que envolva os dados do Cliente e possa causar risco ou dano relevante aos titulares, **em até 48 horas** depois de tomar conhecimento.

7.2. O aviso informará, no que for possível: o que aconteceu, quais dados e quantos titulares foram afetados, as medidas tomadas e as recomendações. O DocUpdate apoiará o Cliente na comunicação à ANPD e aos titulares, que cabe ao Cliente como controlador.

## 8. Fim do contrato

8.1. Encerrado o contrato, o Cliente terá **{{DIAS}} dias** para exportar listas, relatórios e documentos.

8.2. Depois desse prazo, o DocUpdate excluirá os dados do Cliente de forma definitiva, inclusive os arquivos anexados, salvo o que a lei obrigar a manter. Cópias de segurança dos fornecedores são apagadas no ciclo normal de renovação delas.

## 9. Apoio ao Cliente e auditoria

9.1. O DocUpdate ajudará o Cliente a atender pedidos de titulares e da ANPD, fornecendo as informações disponíveis no sistema, como exportações e o histórico de alterações.

9.2. O Cliente pode pedir, até uma vez por ano, informações escritas sobre as medidas de segurança e os suboperadores. Verificações presenciais ou técnicas dependem de acordo prévio sobre data, escopo, sigilo e custos.

## 10. Responsabilidade

Cada parte responde pelos danos que causar por descumprir a LGPD ou este Acordo, na forma dos artigos 42 a 45 da LGPD. Para tudo o mais, vale a cláusula de responsabilidades dos Termos de Uso.

## 11. Contato

Assuntos de proteção de dados: **{{EMAIL}}**.
