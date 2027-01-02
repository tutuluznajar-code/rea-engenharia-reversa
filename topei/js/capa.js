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
  const campo = h('textarea', { id: 'demo', rows: 6, maxlength: 2000, value: texto, oninput: (e) => { texto = e.target.value; extras = []; pintar(); } });
  const temGente = dados().orcamentos.length > 0;
  pintar();
  const cobra = !!config.chavePublica;
  mostrar('azul capa',
    h('header.topo', null, marca('#'), h('nav', null, h('a', { href: '#lista' }, temGente ? 'Meus orçamentos' : 'Entrar no app'))),
    h('main', null,
      h('section.heroi', null,
        h('div.esq', null, h('h1', null, 'Escreva o serviço do seu jeito. O orçamento sai pronto.'),
          h('label', { for: 'demo' }, 'Mude o texto e veja a folha mudar'), campo,
          h('div.exemplos', null, Object.keys(EX).map((k) => h('button', { type: 'button', onclick: () => { texto = campo.value = EX[k]; extras = []; pintar(); } }, k))),
          h('button.bt', { type: 'button', onclick: () => novo(texto) }, 'Usar este orçamento'),
          h('p.miudo', null, 'Sem cadastro. Abre direto no navegador do celular.')),
        lugar),
      h('section.campo-amarelo', null, h('div', null, h('h2', null, 'O cliente topa e já vê o Pix do sinal'),
        h('p', null, 'Ele abre o link, marca os opcionais que quer, vê o total mudar e escreve o nome. A resposta volta pronta no seu WhatsApp, e o QR Code do sinal aparece com o valor certo.'),
        h('p', null, 'O dinheiro cai direto na sua chave Pix. O Topei não recebe, não segura e não cobra porcentagem.'))),
      h('section.campo-rosa', null, h('div', null, h('h2', null, 'Quem sumiu aparece na sua lista'),
        h('p', null, 'Depois de dois dias sem resposta, o cliente sobe para o topo com um botão para chamar de novo. Serviço terminado, o Pix do que falta vai em um toque, e o recibo também.'))),
      h('section.duvidas', null, h('h2', null, 'Perguntas que você faria'),
        [['Quanto custa?', cobra ? `Até ${config.gratisPorMes} envios por mês é grátis. Sem limite, ${reais(config.precoMensal)} por mês, pago por Pix e sem renovação automática.` : 'Nada, por enquanto. Todas as funções estão liberadas.'],
          ['Onde ficam meus orçamentos?', 'No navegador do seu aparelho. Não existe cadastro nem banco de dados. Faça o backup em "Meus dados" para não perder nada ao trocar de celular.'],
          ['Alguém pode mudar o preço no link?', 'Se mudar, a conta não fecha: quando a resposta volta, o Topei compara com o orçamento salvo no seu aparelho e avisa.'],
          ['O Topei sabe se o Pix caiu?', 'Não. Ele gera o código com o valor certo, e você confere no app do seu banco antes de marcar como recebido.'],
          ['O aceite vale como contrato?', 'É um registro do que foi combinado, com nome, data e valor. Para obras grandes, faça também um contrato assinado.'],
        ].map(([p, r]) => h('details', null, h('summary', null, p), h('p', null, r))))),
    h('footer.pe', null, h('a', { href: '#lista' }, 'Abrir o Topei')));
}
