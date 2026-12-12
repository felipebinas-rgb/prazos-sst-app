-- =====================================================================
-- Testes das regras de acesso do DocUpdate SST (rodar num banco montado
-- por montar.sh). Cada teste grava OK ou FALHOU; no fim, se algum falhou,
-- o script termina com erro.
-- Uso: psql -d docupdate_teste -f testes/banco/testes.sql
-- =====================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create schema testes;
create table testes.resultado (n serial, nome text, ok boolean, detalhe text);
grant usage on schema testes to authenticated, service_role;
grant all on all tables in schema testes to authenticated, service_role;
grant all on all sequences in schema testes to authenticated, service_role;

-- Confere uma condição
create function testes.ok(cond boolean, nome text) returns void language sql as
$$ insert into testes.resultado (nome, ok, detalhe) values (nome, coalesce(cond, false), case when cond then null else 'condição falsa' end) $$;
-- Espera que o comando dê erro (sem gravar nada)
create function testes.erro(cmd text, nome text) returns void language plpgsql as $$
begin
  begin
    execute cmd;
  exception when others then
    insert into testes.resultado (nome, ok) values (nome, true);
    return;
  end;
  insert into testes.resultado (nome, ok, detalhe) values (nome, false, 'deveria ter dado erro');
end $$;
-- Quantas linhas um comando altera (0 = bloqueado pela regra de acesso)
create function testes.linhas(cmd text) returns int language plpgsql as $$
declare n int; begin execute cmd; get diagnostics n = row_count; return n; end $$;
grant execute on all functions in schema testes to authenticated, service_role;

-- Entrar como um usuário
create function testes.como(uid uuid) returns void language sql as
$$ select set_config('request.jwt.claim.sub', uid::text, false) $$;
grant execute on function testes.como(uuid) to authenticated;
-- id da conta A, lido sem passar pelas regras de acesso
create function testes.conta_a() returns uuid language sql security definer as $$ select id from public.contas order by criado_em limit 1 $$;
grant execute on function testes.conta_a() to authenticated;

-- ---------------------------------------------------------------------
-- Dados: conta A (a que o banco já cria) e conta B (cliente novo)
-- ---------------------------------------------------------------------
\set A '(select id from public.contas order by criado_em limit 1)'
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1', 'admin@a.com'),
 ('00000000-0000-0000-0000-0000000000a2', 'tecnico@a.com'),
 ('00000000-0000-0000-0000-0000000000a3', 'operador@a.com'),
 ('00000000-0000-0000-0000-0000000000a4', 'contratada@a.com'),
 ('00000000-0000-0000-0000-0000000000b1', 'admin@b.com');

insert into public.empresas (id, conta_id, nome, propria) values ('e0000000-0000-0000-0000-0000000000a9', :A, 'Terceira A Ltda', false);
update public.profiles set conta_id = :A, ativo = true, papel = 'admin'        where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set conta_id = :A, ativo = true, papel = 'tecnico'      where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set conta_id = :A, ativo = true, papel = 'operador'     where id = '00000000-0000-0000-0000-0000000000a3';
update public.profiles set conta_id = :A, ativo = true, papel = 'terceirizada', empresa_id = 'e0000000-0000-0000-0000-0000000000a9'
 where id = '00000000-0000-0000-0000-0000000000a4';

insert into public.obras (id, conta_id, nome) values ('0b000000-0000-0000-0000-0000000000a1', :A, 'Obra A');
insert into public.empresa_obras (conta_id, empresa_id, obra_id) values (:A, 'e0000000-0000-0000-0000-0000000000a9', '0b000000-0000-0000-0000-0000000000a1');
insert into public.colaboradores (id, conta_id, nome, funcao_id, empresa_id, obra_id)
 select '00c00000-0000-0000-0000-0000000000a1', :A, 'Pedro Próprio', f.id, (select id from public.empresas where conta_id = :A and propria), '0b000000-0000-0000-0000-0000000000a1'
   from public.funcoes f where f.conta_id = :A and f.nome = 'Pedreiro';
insert into public.colaboradores (id, conta_id, nome, funcao_id, empresa_id, obra_id)
 select '00c00000-0000-0000-0000-0000000000a2', :A, 'Tiago Terceiro', f.id, 'e0000000-0000-0000-0000-0000000000a9', '0b000000-0000-0000-0000-0000000000a1'
   from public.funcoes f where f.conta_id = :A and f.nome = 'Pedreiro';

insert into public.contas (id, razao_social, cnpj, situacao) values ('c0000000-0000-0000-0000-0000000000b0', 'Construtora B', '22.333.444/0001-55', 'teste');
select public.semear_conta('c0000000-0000-0000-0000-0000000000b0', 'Construtora B');
update public.profiles set conta_id = 'c0000000-0000-0000-0000-0000000000b0', ativo = true, papel = 'admin' where id = '00000000-0000-0000-0000-0000000000b1';
insert into public.obras (id, conta_id, nome) values ('0b000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000b0', 'Obra B');
insert into storage.objects (bucket_id, name) values ('anexos', (select id::text from public.contas order by criado_em limit 1) || '/interno/a.pdf');

-- =====================================================================
-- 1. Isolamento entre contas
-- =====================================================================
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((select count(*) from public.obras) = 1, 'B vê só a própria obra');
select testes.ok((select count(*) from public.colaboradores) = 0, 'B não vê colaboradores da A');
select testes.ok((select count(*) from public.contas) = 1, 'B vê só a própria conta');
select testes.ok((select count(*) from public.profiles where conta_id <> 'c0000000-0000-0000-0000-0000000000b0') = 0, 'B não vê usuários da A');
select testes.ok((select count(*) from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a1') = 0, 'B não vê obrigações da A');
select testes.ok((select count(*) from storage.objects) = 0, 'B não vê anexos da A');
select testes.ok(testes.linhas($$update public.obras set nome = 'x' where id = '0b000000-0000-0000-0000-0000000000a1'$$) = 0, 'B não altera obra da A');
select testes.erro($$insert into public.obras (conta_id, nome) values (testes.conta_a(), 'invasão')$$, 'B não insere na conta da A');
select testes.ok(testes.linhas($$update public.contas set situacao = 'ativa'$$) = 0
  or (select situacao from public.contas) = 'teste', 'Admin não muda a própria assinatura');

-- =====================================================================
-- 2. Contratada
-- =====================================================================
select testes.como('00000000-0000-0000-0000-0000000000a4');
select testes.ok((select count(*) from public.colaboradores) = 1, 'Contratada vê só os próprios colaboradores');
select testes.ok((select count(*) from public.obrigacoes where alvo = 'empresa' and empresa_id <> 'e0000000-0000-0000-0000-0000000000a9') = 0, 'Contratada não vê documentos da empresa própria');
select testes.ok((select count(*) from public.auditoria) = 0, 'Contratada não vê o histórico');
insert into public.registros (tipo_id, alvo, ref_id, emissao, vencimento)
  values ('aso', 'colaborador', '00c00000-0000-0000-0000-0000000000a2', current_date, current_date + 300);
select testes.ok((select status from public.registros where ref_id = '00c00000-0000-0000-0000-0000000000a2' order by criado_em desc limit 1) = 'pendente', 'Documento da contratada entra pendente');
select testes.ok((select situacao = 'pend' and analise = 'pendente' from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a2' and tipo_id = 'aso'), 'Pendente não conta: segue sem registro e aguardando aprovação');
select testes.erro($$select public.analisar_registro((select id from public.registros where status = 'pendente' limit 1), true)$$, 'Contratada não aprova');
select testes.erro($$insert into public.registros (tipo_id, alvo, ref_id, emissao, vencimento) values ('aso','colaborador','00c00000-0000-0000-0000-0000000000a1', current_date, current_date + 300)$$, 'Contratada não registra para colaborador de outra empresa');
select testes.erro($$insert into storage.objects (bucket_id, name) values ('anexos', 'c0000000-0000-0000-0000-0000000000b0/x.pdf')$$, 'Contratada não envia anexo para a pasta de outra conta');

-- =====================================================================
-- 3. Operador de documentos
-- =====================================================================
select testes.como('00000000-0000-0000-0000-0000000000a3');
select testes.erro($$select public.analisar_registro((select id from public.registros where status = 'pendente' limit 1), true)$$, 'Operador não aprova');
insert into public.registros (tipo_id, alvo, ref_id, emissao, vencimento)
  values ('aso', 'colaborador', '00c00000-0000-0000-0000-0000000000a1', current_date, current_date + 300);
select testes.ok((select status from public.registros where ref_id = '00c00000-0000-0000-0000-0000000000a1' order by criado_em desc limit 1) = 'aprovado', 'Registro do operador já entra aprovado');
select testes.ok((select situacao from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a1' and tipo_id = 'aso') = 'ok', 'Registro aprovado conta na hora');
insert into public.nao_aplica (tipo_id, ref_id, motivo) values ('nr18', '00c00000-0000-0000-0000-0000000000a1', 'teste');
select testes.ok((select situacao from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a1' and tipo_id = 'nr18') = 'na', 'Operador usa N/A');
select testes.erro($$insert into public.tipos_documento (id, nome, alvo, meses) values ('t_op', 'Teste', 'colaborador', 12)$$, 'Operador não mexe na matriz');
select testes.ok((select count(*) from public.auditoria) = 0, 'Operador não vê o histórico');

-- =====================================================================
-- 4. Técnico de segurança
-- =====================================================================
select testes.como('00000000-0000-0000-0000-0000000000a2');
select testes.erro($$select public.analisar_registro((select id from public.registros where status = 'pendente' limit 1), false, '  ')$$, 'Reprovar exige motivo');
select public.analisar_registro((select id from public.registros where status = 'pendente' limit 1), false, 'Anexo ilegível');
select testes.ok((select analise = 'reprovado' and analise_motivo = 'Anexo ilegível' and situacao = 'pend' from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a2' and tipo_id = 'aso'), 'Reprovado mostra o motivo e não conta');
insert into public.tipos_documento (id, nome, alvo, meses) values ('t_tec', 'Teste técnico', 'colaborador', 12);
select testes.ok(exists (select 1 from public.tipos_documento where id = 't_tec'), 'Técnico mexe na matriz');
select testes.ok((select count(*) from public.auditoria) > 0, 'Técnico vê o histórico');
select testes.ok(testes.linhas($$update public.profiles set papel = 'admin' where id = '00000000-0000-0000-0000-0000000000a3'$$) = 0, 'Técnico não muda perfil de usuário');

-- Contratada reenvia e o técnico aprova
select testes.como('00000000-0000-0000-0000-0000000000a4');
insert into public.registros (tipo_id, alvo, ref_id, emissao, vencimento)
  values ('aso', 'colaborador', '00c00000-0000-0000-0000-0000000000a2', current_date, current_date + 300);
select testes.como('00000000-0000-0000-0000-0000000000a2');
select public.analisar_registro((select id from public.registros where status = 'pendente' limit 1), true);
select testes.ok((select situacao = 'ok' and analise is null from public.obrigacoes where ref_id = '00c00000-0000-0000-0000-0000000000a2' and tipo_id = 'aso'), 'Aprovado passa a contar');

-- =====================================================================
-- 5. Administrador
-- =====================================================================
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.erro($$update public.registros set status = 'aprovado' where status = 'reprovado'$$, 'Nem o admin muda o status fora da tela Aprovações');
select testes.erro($$delete from public.auditoria$$, 'Ninguém apaga o histórico');
select testes.erro($$update public.auditoria set resumo = 'x'$$, 'Ninguém edita o histórico');
select testes.ok((select count(*) from public.auditoria) > 0, 'Admin lê o histórico');
select testes.erro($$insert into public.auditoria (conta_id, tabela, acao) values (testes.conta_a(), 'x', 'incluiu')$$, 'Ninguém grava no histórico pelo app');
select testes.ok((select count(*) from public.auditoria where conta_id <> (select id from public.contas)) = 0, 'Histórico só da própria conta');
select testes.ok(testes.linhas($$update public.profiles set papel = 'tecnico' where id = '00000000-0000-0000-0000-0000000000a3'$$) = 1, 'Admin muda perfil de usuário');
reset role;

-- =====================================================================
-- 6. Servidor: avisos por e-mail
-- =====================================================================
select testes.ok(not exists (select 1 from public.alertas_do_dia() a join public.registros r on r.id = a.registro_id where r.status <> 'aprovado'), 'Avisos usam só documentos aprovados');
select testes.ok((select file_size_limit = 10485760 and allowed_mime_types = array['application/pdf','image/jpeg','image/png'] from storage.buckets where id = 'anexos'), 'Anexos: 10 MB e só PDF, JPG e PNG no servidor');

-- =====================================================================
-- 8. Aceite dos textos legais
-- =====================================================================
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a3');
select testes.erro($$select public.registrar_aceite('termos', '1.0')$$, 'Só o admin aceita os Termos');
select public.registrar_aceite('aviso_privacidade', '1.0');
select testes.ok((select count(*) from public.aceites where tipo = 'aviso_privacidade') = 1, 'Usuário registra que viu o aviso de privacidade');
select testes.erro($$insert into public.aceites (tipo, versao) values ('termos', '1.0')$$, 'Ninguém grava aceite direto na tabela');
select testes.como('00000000-0000-0000-0000-0000000000a4');
select testes.ok((select count(*) from public.aceites where tipo = 'aviso_privacidade') = 0, 'Usuário não vê o aviso dos outros');
select testes.como('00000000-0000-0000-0000-0000000000a1');
select public.registrar_aceite('termos', '1.0');
select testes.ok((select count(*) from public.aceites) = 2, 'Admin aceita os Termos e vê os aceites da conta');
select testes.erro($$delete from public.aceites$$, 'Ninguém apaga aceites');
select testes.erro($$update public.aceites set versao = 'x'$$, 'Ninguém altera aceites');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((select count(*) from public.aceites) = 0, 'Outra conta não vê os aceites da A');
reset role;

-- =====================================================================
-- 9. Segurança extra: histórico só leitura e registro de acessos
-- =====================================================================
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.erro($$insert into public.auditoria (conta_id, tabela, acao) values (testes.conta_a(), 'x', 'incluiu')$$, 'Histórico: ninguém grava direto (permissão da tabela)');
select set_config('request.jwt.claims', '{"session_id":"s-a1"}', false);
select set_config('request.headers', '{"x-forwarded-for":"200.1.2.3, 10.0.0.1","user-agent":"x"}', false);
select public.registrar_acesso('Teste/1.0');
select public.registrar_acesso('Teste/1.0');
select testes.ok((select count(*) = 1 and min(ip) = '200.1.2.3' from public.acessos), 'Acesso registrado uma vez por sessão, com o IP');
select testes.erro($$insert into public.acessos (conta_id, usuario_id) values (testes.conta_a(), auth.uid())$$, 'Ninguém grava acesso direto na tabela');
select testes.erro($$delete from public.acessos$$, 'Ninguém apaga o registro de acessos');
select testes.como('00000000-0000-0000-0000-0000000000a2');
select set_config('request.jwt.claims', '{"session_id":"s-a2"}', false);
select public.registrar_acesso(null);
select testes.ok((select count(*) from public.acessos) = 1, 'Técnico vê só os próprios acessos');
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select count(*) from public.acessos) = 2, 'Admin vê os acessos da conta');
select testes.erro($$select public.limpar_acessos()$$, 'Usuário não roda a limpeza de acessos');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((select count(*) from public.acessos) = 0, 'Outra conta não vê os acessos da A');
select set_config('request.headers', '', false);
reset role;

-- =====================================================================
-- 10. Evolução diária do percentual em dia
-- =====================================================================
reset role;
select set_config('request.jwt.claim.sub', '', false);
select public.fotografar_situacao();
select public.fotografar_situacao(); -- repetir no mesmo dia não duplica
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select count(*) from public.situacao_diaria where empresa_id is null) = 1, 'Uma foto por dia da conta (repetir não duplica)');
select testes.ok((select total from public.situacao_diaria where empresa_id is null) = (select count(*) from public.obrigacoes where situacao <> 'na'), 'Foto da conta bate com o painel do admin');
select testes.ok((select em_dia + vencidos + sem_registro <= total from public.situacao_diaria where empresa_id is null), 'Contagens da foto coerentes');
select testes.como('00000000-0000-0000-0000-0000000000a4');
select testes.ok((select count(*) from public.situacao_diaria where empresa_id is null) = 0
  and (select count(*) from public.situacao_diaria) = (select count(*) from public.situacao_diaria where empresa_id = public.minha_empresa()), 'Contratada vê só a foto da própria empresa');
select testes.ok(coalesce((select total from public.situacao_diaria), 0) = (select count(*) from public.obrigacoes where situacao <> 'na'), 'Foto da contratada bate com o painel dela');
select testes.erro($$select public.fotografar_situacao()$$, 'Usuário não dispara a foto');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((select count(*) from public.situacao_diaria where conta_id = testes.conta_a()) = 0, 'Outra conta não vê a evolução da A');
reset role;

-- =====================================================================
-- 11. Impede o trabalho
-- =====================================================================
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select bool_and(impede) from public.tipos_documento), 'Exigências começam marcadas como impeditivas');
select testes.ok(testes.linhas($$update public.tipos_documento set impede = false where id = 'aso'$$) > 0, 'Admin desmarca "impede o trabalho"');
select testes.como('00000000-0000-0000-0000-0000000000a4');
select testes.ok(testes.linhas($$update public.tipos_documento set impede = true where id = 'aso'$$) = 0, 'Contratada não altera a marcação');
select testes.como('00000000-0000-0000-0000-0000000000a1');
update public.tipos_documento set impede = true where id = 'aso';
reset role;

-- =====================================================================
-- 12. Módulos e crachá com QR code
-- =====================================================================
reset role;
create function testes.codigo_de(p_nome text) returns text language sql security definer as
  $$ select cracha_codigo from public.colaboradores where nome = p_nome and conta_id = testes.conta_a() limit 1 $$;
create function testes.algum_codigo() returns text language sql security definer as
  $$ select cracha_codigo from public.colaboradores where ativo and conta_id = testes.conta_a() order by nome limit 1 $$;
grant execute on function testes.codigo_de(text), testes.algum_codigo() to anon, authenticated;
select set_config('request.jwt.claim.sub', '', false); -- visitante sem login
update public.contas set situacao = 'ativa', modulos = '{}' where id = testes.conta_a();
grant usage on schema testes to anon;
grant execute on function testes.ok(boolean, text), testes.erro(text, text) to anon;
grant insert on testes.resultado to anon;
grant usage on sequence testes.resultado_n_seq to anon;

set role anon;
select testes.ok((public.consulta_cracha(testes.algum_codigo()))->>'situacao' = 'indisponivel', 'Crachá: módulo desligado não mostra nada');
reset role;
update public.contas set modulos = '{cracha}' where id = testes.conta_a();
set role anon;
select testes.ok((public.consulta_cracha(testes.algum_codigo()))->>'situacao' in ('liberado', 'impedido'), 'Crachá: com o módulo, a consulta pública responde a situação');
select testes.ok((public.consulta_cracha(testes.algum_codigo()))->'detalhe' = 'null'::jsonb, 'Crachá: consulta pública não mostra o detalhe dos documentos');
select testes.ok((public.consulta_cracha('codigo-que-nao-existe-123'))->>'situacao' = 'invalido', 'Crachá: código inexistente é inválido');
select testes.ok((public.consulta_cracha('abc'))->>'situacao' = 'invalido', 'Crachá: código curto é inválido');
reset role;
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok(jsonb_typeof((public.consulta_cracha(testes.algum_codigo()))->'detalhe') = 'array', 'Crachá: admin da conta vê o detalhe');
select testes.ok(testes.linhas($$update public.contas set modulos = '{cracha,leitura}'$$) >= 0
  and (select modulos from public.contas) = '{cracha}', 'Admin do cliente não liga módulos sozinho');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((public.consulta_cracha(testes.algum_codigo()))->'detalhe' = 'null'::jsonb, 'Crachá: usuário de outra conta não vê o detalhe');
reset role;
-- Teste grátis válido liga todos os módulos
update public.contas set situacao = 'teste', teste_ate = current_date + 3, modulos = '{}' where id = testes.conta_a();
select testes.ok(public.tem_modulo(testes.conta_a(), 'cracha') and public.tem_modulo(testes.conta_a(), 'leitura'), 'Teste grátis: todos os módulos ligados');
update public.contas set teste_ate = current_date - 1 where id = testes.conta_a();
select testes.ok(not public.tem_modulo(testes.conta_a(), 'cracha'), 'Teste vencido: módulos desligados');
-- Exigência que não impede não deixa impedido
update public.contas set situacao = 'ativa', modulos = '{cracha}' where id = testes.conta_a();
update public.tipos_documento set impede = false where conta_id = testes.conta_a();
select testes.ok((public.consulta_cracha(testes.algum_codigo()))->>'situacao' = 'liberado', 'Crachá: sem exigência impeditiva, colaborador liberado');
update public.tipos_documento set impede = true where conta_id = testes.conta_a();
select testes.ok(length(testes.algum_codigo()) = 32, 'Todo colaborador tem código de crachá de 32 caracteres');

-- =====================================================================
-- 13. Foto do colaborador e leituras do crachá
-- =====================================================================
reset role;
create function testes.colab_de_empresa(p_empresa_outra boolean) returns uuid language sql security definer as
  $$ select k.id from public.colaboradores k where k.conta_id = testes.conta_a() and k.ativo
       and (k.empresa_id is not distinct from (select empresa_id from public.profiles where id = '00000000-0000-0000-0000-0000000000a4')) <> p_empresa_outra
     order by k.nome limit 1 $$;
grant execute on function testes.colab_de_empresa(boolean) to authenticated;
create function testes.n_leituras() returns bigint language sql security definer as $$ select count(*) from public.leituras_cracha $$;
grant execute on function testes.n_leituras() to anon, authenticated;
delete from public.leituras_cracha; -- as leituras das seções anteriores não entram nesta conta
update public.contas set situacao = 'ativa', modulos = '{cracha}' where id = testes.conta_a();
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select public.consulta_cracha(testes.algum_codigo());
select public.consulta_cracha(testes.algum_codigo());
select testes.ok(testes.n_leituras() = 1, 'Leitura do crachá registrada (leituras seguidas não duplicam)');
reset role;
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select count(*) from public.leituras_cracha) = 1 and (select lido_por is null from public.leituras_cracha limit 1), 'Admin vê as leituras; leitura sem login fica sem leitor');
select testes.erro($$delete from public.leituras_cracha$$, 'Ninguém apaga leituras');
select testes.erro($$insert into public.leituras_cracha (conta_id, nome, resultado) values (testes.conta_a(), 'x', 'liberado')$$, 'Ninguém grava leitura direto');
-- Foto: equipe interna envia; contratada só da própria empresa; ninguém em outra conta
insert into storage.objects (bucket_id, name) values ('fotos', testes.conta_a() || '/' || testes.colab_de_empresa(true) || '-a1.jpg');
select testes.ok(true, 'Foto: equipe interna envia foto de colaborador');
select testes.como('00000000-0000-0000-0000-0000000000a4');
insert into storage.objects (bucket_id, name) values ('fotos', testes.conta_a() || '/' || testes.colab_de_empresa(false) || '-a4.jpg');
select testes.ok(true, 'Foto: contratada envia foto de colaborador da própria empresa');
select testes.erro(format($$insert into storage.objects (bucket_id, name) values ('fotos', %L)$$, testes.conta_a() || '/' || testes.colab_de_empresa(true) || '-x.jpg'), 'Foto: contratada não envia foto de colaborador de outra empresa');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.erro(format($$insert into storage.objects (bucket_id, name) values ('fotos', %L)$$, testes.conta_a() || '/' || testes.colab_de_empresa(true) || '-b.jpg'), 'Foto: outra conta não envia para a pasta da A');
select testes.ok((select count(*) from public.leituras_cracha) = 0, 'Outra conta não vê as leituras da A');
reset role;
select testes.ok((select public and file_size_limit = 204800 from storage.buckets where id = 'fotos'), 'Fotos: bucket com limite de 200 KB');

-- =====================================================================
-- 14. Convites pendentes
-- =====================================================================
reset role;
update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-0000000000a1';
update auth.users set last_sign_in_at = null, invited_at = now() where id = '00000000-0000-0000-0000-0000000000a2';
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select count(*) from public.convites_pendentes() where id = '00000000-0000-0000-0000-0000000000a2') = 1
  and (select count(*) from public.convites_pendentes() where id = '00000000-0000-0000-0000-0000000000a1') = 0, 'Convites pendentes: admin vê quem ainda não entrou');
select testes.como('00000000-0000-0000-0000-0000000000a3');
select testes.ok((select count(*) from public.convites_pendentes()) = 0, 'Convites pendentes: só o admin vê');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.ok((select count(*) from public.convites_pendentes() where id = '00000000-0000-0000-0000-0000000000a2') = 0, 'Convites pendentes: outra conta não vê');
reset role;

-- =====================================================================
-- 15. Dados da contratada
-- =====================================================================
select set_config('request.jwt.claim.sub', '', false);
update public.empresas set cnpj = '11.222.333/0001-81' where id = 'e0000000-0000-0000-0000-0000000000a9';
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a4');
select testes.ok(testes.linhas($$update public.empresas set telefone = '(41) 99999-0000', responsavel = 'Fulano', nome = 'Outro nome', cnpj = '00.000.000/0001-00' where id = public.minha_empresa()$$) = 1, 'Contratada atualiza os dados da própria empresa');
select testes.ok((select telefone = '(41) 99999-0000' and nome <> 'Outro nome' and cnpj is distinct from '00.000.000/0001-00' from public.empresas where id = public.minha_empresa()), 'Contratada não muda nome nem CNPJ');
select testes.ok(testes.linhas($$update public.empresas set telefone = 'x' where id <> public.minha_empresa()$$) = 0, 'Contratada não altera outra empresa');
reset role;
update public.empresas set cnpj = '11.222.333/0001-81' where id = 'e0000000-0000-0000-0000-0000000000a9';
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.erro($$insert into public.empresas (nome, cnpj) select 'Cópia', cnpj from public.empresas where id = 'e0000000-0000-0000-0000-0000000000a9'$$, 'CNPJ de contratada não repete na conta');
reset role;

-- =====================================================================
-- 16. Contratada informa o CNPJ quando vazio
-- =====================================================================
reset role;
select set_config('request.jwt.claim.sub', '', false);
update public.empresas set cnpj = null where id = 'e0000000-0000-0000-0000-0000000000a9';
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a4');
update public.empresas set cnpj = '45.723.174/0001-10' where id = public.minha_empresa();
update public.empresas set cnpj = '11.222.333/0001-81' where id = public.minha_empresa();
select testes.ok((select cnpj from public.empresas where id = public.minha_empresa()) = '45.723.174/0001-10', 'Contratada informa o CNPJ vazio; depois de preenchido fica travado');
reset role;

-- =====================================================================
-- 17. Exclusão definitiva de colaborador
-- =====================================================================
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into public.colaboradores (id, conta_id, nome, funcao_id, empresa_id, obra_id)
 select '00c00000-0000-0000-0000-0000000000e1', :A, 'Erro Cadastro', f.id, (select id from public.empresas where conta_id = :A and propria), '0b000000-0000-0000-0000-0000000000a1'
   from public.funcoes f where f.conta_id = :A and f.nome = 'Pedreiro';
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
insert into public.registros (tipo_id, alvo, ref_id, emissao, vencimento, anexo_path)
  values ('aso', 'colaborador', '00c00000-0000-0000-0000-0000000000e1', current_date, current_date + 300, 'x/y/z.pdf');
select testes.erro($$select public.excluir_colaborador('00c00000-0000-0000-0000-0000000000e1')$$, 'Não exclui colaborador ativo');
update public.colaboradores set ativo = false where id = '00c00000-0000-0000-0000-0000000000e1';
select testes.como('00000000-0000-0000-0000-0000000000a2');
select testes.erro($$select public.excluir_colaborador('00c00000-0000-0000-0000-0000000000e1')$$, 'Técnico não exclui colaborador');
select testes.como('00000000-0000-0000-0000-0000000000b1');
select testes.erro($$select public.excluir_colaborador('00c00000-0000-0000-0000-0000000000e1')$$, 'Admin de outra conta não exclui');
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select public.excluir_colaborador('00c00000-0000-0000-0000-0000000000e1') -> 'anexos' ? 'x/y/z.pdf'), 'Admin exclui o desligado e recebe os anexos para apagar');
reset role;
select testes.ok(not exists (select 1 from public.colaboradores where id = '00c00000-0000-0000-0000-0000000000e1')
             and not exists (select 1 from public.registros where ref_id = '00c00000-0000-0000-0000-0000000000e1'), 'Colaborador e documentos apagados');
select testes.ok(exists (select 1 from public.auditoria where tabela = 'colaboradores' and acao = 'excluiu' and chave = '00c00000-0000-0000-0000-0000000000e1'), 'Exclusão fica na trilha de auditoria');

-- =====================================================================
-- 18. Ordem do painel
-- =====================================================================
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a2');
select public.salvar_painel(array['obras'], array['g_meses','impedidos']);
select public.salvar_painel(array['pendentes']);
select testes.ok((select painel->'ordem' = '["g_meses","impedidos"]'::jsonb and painel->'ocultos' = '["pendentes"]'::jsonb from public.profiles where id = auth.uid()), 'Ordem do painel salva e preservada ao salvar só os ocultos');
reset role;

-- =====================================================================
-- 19. Modelo salvo (Piloto)
-- =====================================================================
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into public.modelos_salvos (id, nome, tipos, funcoes, matriz) values ('teste', 'Teste',
  '[{"id":"aso","nome":"ASO","base_legal":"NR-7","alvo":"colaborador","meses":12,"ativo":true,"ordem":1,"impede":false}]',
  '["Soldador"]', '[{"funcao":"Soldador","tipo":"aso"}]');
update public.plataforma_config set modelo_salvo = 'teste';
insert into public.contas (id, razao_social, cnpj, situacao) values ('c0000000-0000-0000-0000-0000000000c0', 'Construtora C', '33.444.555/0001-66', 'teste');
select public.semear_conta('c0000000-0000-0000-0000-0000000000c0', 'Construtora C');
select testes.ok((select count(*) from public.tipos_documento where conta_id = 'c0000000-0000-0000-0000-0000000000c0') = 1
             and (select impede = false from public.tipos_documento where conta_id = 'c0000000-0000-0000-0000-0000000000c0')
             and (select count(*) from public.matriz where conta_id = 'c0000000-0000-0000-0000-0000000000c0') = 1, 'Conta nova recebe o modelo salvo');
update public.plataforma_config set modelo_salvo = null;
set role authenticated;
select testes.como('00000000-0000-0000-0000-0000000000a1');
select testes.ok((select count(*) from public.modelos_salvos) = 0, 'Admin de cliente não vê os modelos salvos');
reset role;

-- =====================================================================
-- Resultado
-- =====================================================================
\echo
select case when ok then 'OK      ' else 'FALHOU  ' end || nome || coalesce(' (' || detalhe || ')', '') as resultado from testes.resultado order by n;
select count(*) filter (where ok) || ' de ' || count(*) || ' testes passaram' as resumo from testes.resultado;
do $$ begin if exists (select 1 from testes.resultado where not ok) then raise exception 'Há testes que falharam'; end if; end $$;
