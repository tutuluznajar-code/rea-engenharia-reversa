// A folha do talão e o bloco de Pix, usados pelo prestador e pelo cliente.
import { h, copiar, dia } from './ui.js';
import { reais, qtdTexto } from './dinheiro.js';
import { linha, somar } from './conta.js';
import { pixCopiaCola, qrMatriz } from './pix.js';

const SVG = 'http://www.w3.org/2000/svg';
export function qrSvg(texto) {
  const m = qrMatriz(texto), n = m.length + 8;
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', `0 0 ${n} ${n}`); s.setAttribute('class', 'qr'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'QR Code do Pix');
  s.setAttribute('shape-rendering', 'crispEdges');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', m.flatMap((l, y) => l.map((b, x) => (b ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join(''));
  s.append(p); return s;
}

export function blocoPix({ perfil, centavos, id, titulo, nota, codigo: pronto }) {
  const codigo = pronto || pixCopiaCola({ tipo: perfil.pixTipo, chave: perfil.pixChave, nome: perfil.nome, cidade: perfil.cidade, centavos, id });
  return h('section.pix', null,
    h('h2', null, titulo), h('p.valor', null, reais(centavos)),
    qrSvg(codigo),
    h('button.bt', { type: 'button', onclick: () => copiar(codigo, 'Código Pix copiado. Cole no app do banco.') }, 'Copiar código Pix'),
    h('p.miudo', null, nota || `Antes de confirmar, veja no banco se o nome que aparece é de quem você contratou. Chave: ${perfil.pixChave}`));
}

// aoTrocar(indice, ligado) liga as caixas dos opcionais
export function folha(orc, { extras = [], aoTrocar, via = 'branca', rotuloVia, perfil } = {}) {
  const c = somar(orc, extras), temExtra = orc.itens.some((i) => i.o);
  const item = (i, n) => {
    const ligado = !i.o || extras.includes(n);
    const conta = i.q !== 1 || i.u !== 'un' ? `${qtdTexto(i.q)} ${i.u} × ${reais(i.p)}` : '';
    const miolo = [h('span.desc', null, i.d, conta && h('small', null, conta)), h('span.preco', null, i.p == null ? 'sem preço' : reais(linha(i)))];
    if (!i.o) return h('li', null, miolo);
    return h('li.extra', { class: `extra${ligado ? ' on' : ''}` }, aoTrocar
      ? h('label', null, h('input', { type: 'checkbox', id: `extra-${n}`, checked: ligado, onchange: (e) => aoTrocar(n, e.target.checked) }), miolo)
      : [h('span.caixa', { 'aria-label': ligado ? 'escolhido' : 'não escolhido' }, ligado ? '✓' : ''), miolo]);
  };
  const par = (a, b) => b && h('div', null, h('dt', null, a), h('dd', null, b));
  return h(`article.folha.${via}`, null,
    h('header', null,
      h('div', null, h('strong', null, perfil?.nome || 'Seu nome aqui'), perfil?.oficio && h('span', null, perfil.oficio)),
      h('div.num', null, h('span', null, rotuloVia || 'Orçamento'), h('b', null, `Nº ${String(orc.n || 0).padStart(4, '0')}`))),
    h('p.para', null, h('span', null, 'Para'), h('b', null, orc.cliente || '—')),
    h('ul.itens', null, orc.itens.map((i, n) => !i.o && item(i, n))),
    temExtra && [h('p.sub', null, aoTrocar ? 'Quer incluir?' : 'Opcionais'), h('ul.itens', null, orc.itens.map((i, n) => i.o && item(i, n)))],
    h('div.soma', null,
      c.desconto > 0 && [h('p', null, h('span', null, 'Soma'), reais(c.subtotal)), h('p', null, h('span', null, 'Desconto'), `− ${reais(c.desconto)}`)],
      h('p.total', null, h('span', null, 'Total'), h('b', null, reais(c.total))),
      c.sinal > 0 && h('p', null, h('span', null, 'Sinal para começar'), reais(c.sinal))),
    h('dl', null, par('Prazo', orc.prazo), par('Garantia', orc.garantia), par('Vale até', dia(orc.vence)), par('Observações', orc.obs)));
}
