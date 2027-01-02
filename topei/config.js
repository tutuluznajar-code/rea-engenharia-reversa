// Configuração do dono do Topei. Preencha para começar a cobrar.
// Enquanto chavePublica estiver vazia, o app fica liberado e sem limite.
export const config = {
  // Endereço público do app, com barra no final.
  endereco: 'https://tutuluznajar-code.github.io/rea-engenharia-reversa/topei/',
  precoMensal: 1990, // em centavos
  gratisPorMes: 5,
  // true: o Pro liga quando a pessoa toca em "Já paguei", sem ninguém conferir.
  // false: só liga depois que o dono libera em dono.html.
  liberarSozinho: true,
  chavePublica: 'BINq1Pb7Q1kgYze6.M28BbVW4UiCz22lCgRnTy8K0ymodeohXUsqN.dPX2xGPovvca3FFfPzWiqz4Q44rcLYbSE', // gerada em dono.html
  dono: { nome: 'Artur', whatsapp: '13974237428', cidade: 'Andradina', pixTipo: 'celular', pixChave: '13974237428' },
};
