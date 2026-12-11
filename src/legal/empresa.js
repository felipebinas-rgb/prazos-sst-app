// Dados da DocUpdate usados nos textos legais (Termos, Privacidade, Acordo LGPD).
// Campo vazio (null) aparece como "[a preencher]" e a página mostra o aviso de versão preliminar.
// Ao mudar o TEXTO de algum documento, troque VERSAO: o administrador de cada conta aceita de novo.
export const EMPRESA = {
  nome: 'DocUpdate',
  razaoSocial: null, // ex.: 'DocUpdate Tecnologia Ltda.'
  cnpj: null,
  endereco: null, // rua, número, bairro, cidade/UF, CEP
  foro: null, // cidade/UF da sede
  emailPrivacidade: 'privacidade@docupdate.com.br',
  site: 'docupdate.com.br',
  app: 'app.docupdate.com.br',
  diasRetencao: 90, // dias que os dados ficam guardados depois do cancelamento
  regiaoDados: 'Estados Unidos (Virgínia do Norte)', // região do servidor do Supabase (conferida em 10/12)
}

export const VERSAO = '1.2' // 1.1 (11/12): adicionais e crachá; 1.2 (11/12): foto e leituras do crachá
export const VIGENCIA = '11/12/2026'

export const completo = ['razaoSocial', 'cnpj', 'endereco', 'foro'].every((k) => EMPRESA[k])
