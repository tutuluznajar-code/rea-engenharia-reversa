// Configuração do dono do Topei. Preencha para começar a cobrar.
// Enquanto chavePublica estiver vazia, o app fica liberado e sem limite.
export const config = {
  // Endereço público do app, com barra no final.
  endereco: 'https://tutuluznajar-code.github.io/rea-engenharia-reversa/topei/',
  precoMensal: 1990, // em centavos
  gratisPorMes: 5,
  chavePublica: '', // gerada em dono.html
  dono: { nome: '', whatsapp: '', cidade: '', pixTipo: '', pixChave: '' },
};
