// Página de entrada: a demonstração é o próprio leitor do app funcionando.
import { h, mostrar, marca, hojeIso } from './ui.js';
import { lerPedido } from './leitor.js';
import { folha } from './folha.js';
import { dados } from './dados.js';
import { reais } from './dinheiro.js';
import { novo } from './app.js';
import { config } from '../config.js';

const EX = {
  Eletricista: 'Pra dona Marta trocar 3 tomadas a 45 cada, instalar chuveiro 120, opcional: trocar o disjuntor 90. Prazo 1 dia, sinal 50%, garantia 90 dias',
  Pintura: 'Pro Carlos pintar a sala 32 m2 a 28 o metro, massa corrida cento e oitenta, opcional: pintar o teto 240. Sinal 40%, prazo 4 dias, tinta por conta do cliente',
  Festa: 'Pra Renata 100 salgados a 1,20 cada, bolo de 3 kg 210, opcional: entrega 35 reais. Entrada de metade, desconto 5%',
};

export function capa() {
  document.title = 'Topei: orçamento que o cliente aceita pelo celular';
  let texto = EX.Eletricista, extras = [];
  const lugar = h('div.lugar');
  const pintar = () => {
    const r = lerPedido(texto);
    lugar.replaceChildren(folha({ ...r, n: 1, vence: hojeIso(r.validade || 7), sinal: r.sinal }, { extras, perfil: { nome: 'Seu nome', oficio: 'Seu ofício' }, aoTrocar: (n, on) => { extras = on ? [...extras, n] : extras.filter((x) => x !== n); pintar(); document.getElementById(`extra-${n}`)?.focus({ preventScroll: true }); } }));
  };
  const campo = h('textarea', { id: 'demo', rows: 4, maxlength: 2000, value: texto, 'aria-label': 'Serviço', oninput: (e) => { texto = e.target.value; extras = []; pintar(); } });
  let botoes = [];
  const usar = (k) => { texto = campo.value = EX[k]; extras = []; botoes.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === k))); pintar(); };
  botoes = Object.keys(EX).map((k) => h('button', { type: 'button', 'aria-pressed': String(texto === EX[k]), onclick: () => usar(k) }, k));
  const temGente = dados().orcamentos.length > 0;
  pintar();
  const cobra = !!config.chavePublica;
  mostrar('azul capa',
    h('header.topo', null, marca('#'), h('nav', null, h('a', { href: '#lista' }, temGente ? 'Meus orçamentos' : 'Entrar no app'))),
    h('main', null,
      h('section.heroi', null,
        h('div.esq', null, h('h1', null, 'Seu orçamento pronto em uma frase'),
          h('p.sobre', null, 'Escreva o serviço e o preço. O cliente aceita pelo celular e já paga o sinal no Pix.'),
          campo, h('div.exemplos', null, botoes),
          h('button.bt', { type: 'button', onclick: () => novo(texto) }, 'Fazer o meu'),
          h('p.miudo', null, 'Sem cadastro e sem instalar nada.')),
        lugar),
      h('section.passos', null, h('div', null, h('h2', null, 'Do recado ao sinal no Pix'), h('ol', null,
        h('li', null, h('div.cena.a', { 'aria-hidden': 'true' }, h('div.balao', null, 'Trocar 3 tomadas 45 cada, chuveiro 120')), h('h3', null, 'Você escreve'), h('p', null, 'Do jeito que mandaria no WhatsApp. O Topei separa os itens e soma.')),
        h('li', null, h('div.cena.b', { 'aria-hidden': 'true' }, h('div.falso', null, 'Topei por R$ 255,00')), h('h3', null, 'O cliente aceita'), h('p', null, 'Ele abre o link, escolhe os opcionais e responde. Não precisa baixar nada.')),
        h('li', null, h('div.cena.c', { 'aria-hidden': 'true' }, h('div.caiu', null, 'Sinal no Pix', h('b', null, 'R$ 127,50'))), h('h3', null, 'O sinal vai direto para você'), h('p', null, 'O Pix já sai com o valor certo e cai na sua conta. O Topei não fica com nada.'))))),
      h('section.duvidas', null, h('h2', null, 'Dúvidas'),
        [['Quanto custa?', cobra ? `Até ${config.gratisPorMes} envios por mês é grátis. Sem limite, ${reais(config.precoMensal)} por mês, pago por Pix e sem renovação automática.` : 'Nada, por enquanto. Todas as funções estão liberadas.'],
          ['Onde ficam meus orçamentos?', 'No navegador do seu aparelho. Não existe cadastro nem banco de dados. Faça o backup em "Meus dados" para não perder nada ao trocar de celular.'],
          ['Alguém pode mudar o preço no link?', 'Se mudar, a conta não fecha: quando a resposta volta, o Topei compara com o orçamento salvo no seu aparelho e avisa.'],
          ['O Topei sabe se o Pix caiu?', 'Não. Ele gera o código com o valor certo, e você confere no app do seu banco antes de marcar como recebido.'],
          ['O aceite vale como contrato?', 'É um registro do que foi combinado, com nome, data e valor. Para obras grandes, faça também um contrato assinado.'],
        ].map(([p, r]) => h('details', null, h('summary', null, p), h('p', null, r))))),
    h('footer.pe', null, h('a', { href: '#lista' }, 'Abrir o Topei')));
}
