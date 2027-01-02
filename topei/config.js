// Configuração do dono do Topei. Preencha para começar a cobrar.
// Enquanto chavePublica estiver vazia, o app fica liberado e sem limite.
export const config = {
  // Endereço público do app, com barra no final.
  endereco: 'https://tutuluznajar-code.github.io/rea-engenharia-reversa/topei/',
  precoMensal: 1990, // em centavos
  gratisPorMes: 5,
  // Endereço do servidor que confere o Pix (pasta servidor/). Com ele, o Pro liga
  // sozinho quando o dinheiro cai. Vazio: o dono confere e libera em dono.html.
  servidor: '',
  chavePublica: 'BINq1Pb7Q1kgYze6.M28BbVW4UiCz22lCgRnTy8K0ymodeohXUsqN.dPX2xGPovvca3FFfPzWiqz4Q44rcLYbSE', // gerada em dono.html
  dono: { nome: 'Artur', whatsapp: '13974237428', cidade: 'Andradina', pixTipo: 'celular', pixChave: '13974237428' },
};
