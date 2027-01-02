// Telas do prestador.
import { h, mostrar, avisar, janela, confirmar, copiar, naMoldura, dia, hojeIso, marca } from './ui.js';
import { dados, salvar, trocarTudo, novoId, achar } from './dados.js';
import { lerPedido } from './leitor.js';
import { reais, semCifra, lerDinheiro, lerQtd, qtdTexto } from './dinheiro.js';
import { somar, linha } from './conta.js';
import { folha, blocoPix } from './folha.js';
import { normalizarChave, foneBr, cpfValido, cnpjValido } from './pix.js';
import { linkOrcamento, abrirAceite, linkCobranca, resumo, zap } from './link.js';
import { conferir, acharLicenca, doLink, foneDaLicenca } from './licenca.js';
import { config } from '../config.js';

const DIA = 864e5;
const NOMES = { rascunho: 'Rascunho', enviado: 'Esperando resposta', topou: 'Topou', sinal: 'Em andamento', pago: 'Pago', perdido: 'Não fechou' };
const VIA = { rascunho: 'branca', enviado: 'branca', topou: 'amarela', sinal: 'amarela', pago: 'rosa', perdido: 'cinza' };
const base = () => (naMoldura || !/^https?:$/.test(location.protocol) ? config.endereco : location.href.split('#')[0].replace(/index\.html$/, ''));
const ir = (r) => { location.hash = r; };
const guardar = () => { if (!salvar()) avisar('O aparelho não deixou salvar. Libere espaço ou saia da aba anônima.'); };
const perfilPronto = (p = dados().perfil) => !!(p.nome.trim() && foneBr(p.fone) && normalizarChave(p.pixTipo, p.pixChave));
const perfilLimpo = () => { const p = dados().perfil; return { ...p, fone: foneBr(p.fone) }; };
const dias = (ms) => Math.floor((Date.now() - ms) / DIA);
const contar = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
const extrasDe = (o) => o.aceite?.extras || [];
const fora = { target: '_blank', rel: 'noopener' };

function moldura(onde, ...conteudo) {
  const [aba, largo] = onde.split(' ');
  const it = (id, t) => h('a', { href: `#${id}`, 'aria-current': aba === id ? 'page' : null }, t);
  mostrar('papel', h('header.topo', null, marca('#lista'), h('nav', null, it('lista', 'Orçamentos'), it('dados', 'Meus dados'))), h(largo ? 'main.largo' : 'main', null, ...conteudo));
  document.title = 'Topei';
}

/* Licença */
const mes = () => hojeIso().slice(0, 7);
async function servidor(caminho, corpo) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(config.servidor.replace(/\/$/, '') + caminho, { signal: c.signal, ...(corpo && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }) });
    return await r.json();
  } catch { return { erro: 'Sem conexão com o pagamento. Confira a internet e tente de novo.' }; } finally { clearTimeout(t); }
}
// Pergunta ao servidor se o Pix caiu. Só o servidor pode dizer que sim.
async function conferirPix() {
  const p = dados().pagando;
  if (!p || !config.servidor) return '';
  const r = await servidor(`/pagamento/${p.id}?fone=${p.fone}`), d = dados();
  if (d.pagando?.id !== p.id) return '';
  if (r.estado === 'pago' && /^\d{4}-\d{2}-\d{2}$/.test(r.ate)) { d.assinatura = { ate: r.ate, fone: p.fone }; d.pagando = null; guardar(); }
  if (r.estado === 'cancelado') { d.pagando = null; guardar(); }
  return r.estado || '';
}
async function pode() {
  if (!config.chavePublica) return { livre: true };
  const assinada = await conferir(config.chavePublica, dados().licenca, foneBr(dados().perfil.fone)) || '', meu = foneBr(dados().perfil.fone);
  const paga = () => (dados().assinatura?.fone === meu ? dados().assinatura.ate : '');
  if (dados().pagando && !(paga() >= hojeIso())) await conferirPix();
  const ate = assinada > paga() ? assinada : paga();
  if (ate && ate >= hojeIso()) return { livre: true, ate };
  return { livre: false, usados: dados().envios[mes()] || 0, vencida: ate };
}

/* Lista */
export function novo(fala = '', emBranco = false) {
  const d = dados(), r = lerPedido(fala);
  const o = { id: novoId(), n: d.proximo++, cliente: r.cliente, fone: r.fone, itens: r.itens, desconto: r.desconto, sinal: r.sinal || { t: 'p', n: 50 }, prazo: r.prazo, garantia: r.garantia, obs: r.obs, validade: r.validade || 7, vence: '', criado: new Date().toISOString(), fala, status: 'rascunho', enviadoEm: 0, lembradoEm: 0, mudouEm: Date.now(), link: '', aceite: null };
  if (emBranco) o.itens.push({ d: '', q: 1, u: 'un', p: null, o: false });
  d.orcamentos.unshift(o); guardar(); ir(`e-${o.id}`);
}

let filtro = '', busca = '';
export function lista() {
  const d = dados(), t = d.orcamentos;
  const totalDe = (x) => x.reduce((s, o) => s + somar(o, extrasDe(o)).total, 0);
  const esperando = t.filter((o) => o.status === 'enviado');
  const sumidos = esperando.filter((o) => dias(Math.max(o.enviadoEm, o.lembradoEm)) >= 2);
  const receber = t.filter((o) => o.status === 'topou' || o.status === 'sinal')
    .reduce((s, o) => { const c = somar(o, extrasDe(o)); return s + (o.status === 'sinal' ? c.resto : c.total); }, 0);
  const pagos = t.filter((o) => o.status === 'pago' && hojeDe(o.mudouEm) === mes());
  const bloco = (k, titulo, valor) => h('button.via', { type: 'button', 'aria-pressed': filtro === k ? 'true' : 'false', onclick: () => { filtro = filtro === k ? '' : k; lista(); } }, h('span', null, titulo), h('b', null, reais(valor)));
  const grupos = { esperando: ['enviado'], receber: ['topou', 'sinal'], pagos: ['pago'] };
  const itens = h('ul.lista');
  const encher = () => {
    const q = busca.trim().toLowerCase();
    const v = t.filter((o) => (!filtro || grupos[filtro].includes(o.status)) && (!q || `${o.cliente} ${o.n} ${o.itens.map((i) => i.d).join(' ')}`.toLowerCase().includes(q)));
    itens.replaceChildren(...v.map((o) => h('li', null, h(`a.tira.${VIA[o.status]}`, { href: o.status === 'rascunho' ? `#e-${o.id}` : `#v-${o.id}` },
      h('span.quem', null, h('b', null, o.cliente || 'Sem nome'), h('small', null, o.itens[0]?.d || 'Sem itens ainda')),
      h('span.quanto', null, h('b', null, reais(somar(o, extrasDe(o)).total)), h('small', null, NOMES[o.status]))))));
    if (!v.length) itens.append(h('li.nada', null, 'Nenhum orçamento aqui com esse filtro.'));
  };
  encher();

  moldura('lista',
    caixaDitar({ valor: textoNovo, mudou: (v) => { textoNovo = v; }, ler: () => { if (!lerPedido(textoNovo).itens.length) return avisar(SEM_ITEM); const x = textoNovo; textoNovo = ''; novo(x); }, naMao: () => novo('', true) }),
    sumidos.slice(0, 3).map((o) => h('div.chamar', null, h('span', null, h('b', null, o.cliente), ` não respondeu há ${contar(dias(o.enviadoEm), 'dia', 'dias')}`),
      h('a.bt.peq', { href: lembrete(o), ...fora, onclick: () => { o.lembradoEm = Date.now(); guardar(); setTimeout(lista, 300); } }, 'Chamar'))),
    t.length > 0 && [
      h('div.titulo', null, h('h1', null, 'Seus orçamentos')),
      t.some((o) => o.status !== 'rascunho') && h('div.numeros', null, bloco('esperando', 'Esperando', totalDe(esperando)), bloco('receber', 'A receber', receber), bloco('pagos', 'Recebido', totalDe(pagos))),
      t.length > 5 && h('input.busca', { id: 'busca', type: 'search', placeholder: 'Buscar por cliente ou serviço', 'aria-label': 'Buscar', value: busca, oninput: (e) => { busca = e.target.value; encher(); } }),
      itens],
    esperando.length > 0 && colarResposta());
}
const SEM_ITEM = 'Escreva o serviço e o preço, como "trocar torneira 80".';
let textoNovo = '';
function caixaDitar({ valor, mudou, ler, naMao }) {
  const fala = h('textarea', { id: 'fala', rows: 4, maxlength: 4000, value: valor, placeholder: 'Pra dona Marta trocar 3 tomadas 45 cada, instalar chuveiro 120, sinal 50%', oninput: (e) => mudou(e.target.value) });
  return h('section.ditar', null, h('label', { for: 'fala' }, 'O que você vai fazer e por quanto?'), fala,
    h('div.botoes', null, h('button.bt', { type: 'button', onclick: ler }, 'Montar orçamento'), botaoVoz(fala)),
    naMao && h('button.solto', { type: 'button', onclick: naMao }, 'Preencher item por item'));
}
const hojeDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const lembrete = (o) => zap(o.fone, `Oi, ${o.cliente}! Conseguiu ver o orçamento nº ${o.n}? ${o.vence >= hojeIso() ? `Ele vale até ${dia(o.vence)}.` : 'Se ainda tiver interesse, eu atualizo para você.'}\n${base()}#o-${o.link}`);

function colarResposta() {
  const campo = h('textarea', { id: 'resposta', rows: 2, placeholder: 'Cole aqui a mensagem do cliente' });
  return h('details.colar', null, h('summary', null, 'O cliente topou e o link abriu em outro navegador?'),
    h('p', null, 'Copie a mensagem inteira do WhatsApp e cole aqui para registrar.'), h('label.fora', { for: 'resposta' }, 'Mensagem do cliente'), campo,
    h('button.bt.leve', { type: 'button', onclick: () => {
      const m = campo.value.match(/#a-([\w.-]+)/);
      if (m) ir(`a-${m[1]}`); else avisar('Não achei o link da resposta nesse texto.');
    } }, 'Registrar resposta'));
}

/* Aceite que volta do cliente */
export function aceite(pacote) {
  const recado = (t, p) => moldura('', h('section.comeco', null, h('h1', null, t), h('p', null, p), h('a.bt', { href: '#lista' }, 'Ver orçamentos')));
  let a;
  try { a = abrirAceite(pacote); } catch { return recado('Resposta incompleta', 'O link chegou cortado. Peça para o cliente tocar em "Enviar a resposta de novo".'); }
  const o = achar(a.id);
  if (!o) return recado('Este orçamento não está neste navegador', 'Abra o Topei onde você criou o orçamento, desça até "O cliente topou" e cole a mensagem lá.');
  if (['topou', 'sinal', 'pago'].includes(o.status)) { avisar('Essa resposta já estava registrada.'); return history.replaceState(null, '', `#v-${o.id}`), ver(o.id); }
  if (!o.link || resumo(o.link) !== a.versao) return recado('O cliente aceitou uma versão antiga', `Você mudou o orçamento nº ${o.n} depois de mandar. Envie a versão nova para ele confirmar.`);
  const extras = a.extras.filter((n) => o.itens[n]?.o), total = somar(o, extras).total;
  if (total !== a.total) return recado('Os valores não batem', `A resposta diz ${reais(a.total)}, mas o seu orçamento nº ${o.n} dá ${reais(total)}. O link pode ter sido alterado. Fale com o cliente antes de começar.`);
  const agora = Date.now();
  o.aceite = { nome: a.nome, em: a.em > 0 && a.em <= agora ? a.em : agora, extras };
  o.status = 'topou'; o.mudouEm = agora; guardar();
  avisar(`${a.nome} topou!`);
  history.replaceState(null, '', `#v-${o.id}`); ver(o.id);
}

/* Detalhe */
export function ver(id) {
  const o = achar(id);
  if (!o) return semOrcamento();
  if (o.status === 'rascunho') return history.replaceState(null, '', `#e-${id}`), editar(id);
  const c = somar(o, extrasDe(o));
  const mudar = (s, t) => () => { o.status = s; o.mudouEm = Date.now(); guardar(); avisar(t); ver(id); };
  const bt = (t, f, cls = '') => h(`button.bt${cls}`, { type: 'button', onclick: f }, t);
  const perfil = perfilLimpo();
  const cobrar = (centavos, motivo) => zap(o.fone, `Oi, ${o.cliente}! Segue o Pix de ${reais(centavos)} (${motivo.toLowerCase()} do serviço nº ${o.n}):\n${base()}#c-${linkCobranca({ id: o.id, n: o.n, perfil, cliente: o.cliente, centavos, motivo })}`);
  const recibo = () => zap(o.fone, `Recibo do serviço nº ${o.n}\nRecebi de ${o.cliente} ${reais(c.total)} por:\n${o.itens.filter((i, n) => !i.o || extrasDe(o).includes(n)).map((i) => `- ${i.d}`).join('\n')}${o.garantia ? `\nGarantia: ${o.garantia}` : ''}\n${perfil.nome}, ${dia(hojeDia(o.mudouEm))}`);
  const textos = {
    enviado: ['Esperando o cliente', `Enviado ${dias(o.enviadoEm) ? `há ${contar(dias(o.enviadoEm), 'dia', 'dias')}` : 'hoje'}. Quando ele responder, toque no link da mensagem para registrar.`],
    topou: [o.aceite?.em ? `${o.aceite.nome} topou` : 'Cliente topou', c.sinal ? `Confira no seu banco se o sinal de ${reais(c.sinal)} caiu. O Topei não enxerga a sua conta.` : 'Sem sinal combinado. Receba tudo no final.'],
    sinal: ['Em andamento', `Sinal recebido. Faltam ${reais(c.resto)}.`],
    pago: ['Pago', `Você recebeu ${reais(c.total)} em ${dia(hojeDia(o.mudouEm))}.`],
    perdido: ['Não fechou', 'Se o cliente voltar, duplique e mande um novo.'],
  }[o.status];
  const acoes = {
    enviado: () => [h('a.bt', { href: lembrete(o), ...fora, onclick: () => { o.lembradoEm = Date.now(); guardar(); } }, 'Chamar no WhatsApp'),
      bt('O cliente já topou', () => marcarNaMao(o), '.leve'), h('a.bt.leve', { href: `#ver-${id}` }, 'Ver como o cliente vê'),
      bt('Copiar link', () => copiar(`${base()}#o-${o.link}`, 'Link copiado'), '.leve'), bt('Mudar o orçamento', async () => { if (await confirmar('Mudar o orçamento?', 'O link que o cliente já tem deixa de valer. Você vai mandar um novo.', 'Mudar')) { o.status = 'rascunho'; o.link = ''; guardar(); ir(`e-${id}`); } }, '.leve'),
      bt('Não fechou', mudar('perdido', 'Marcado como não fechado'), '.leve')],
    topou: () => [c.sinal ? bt('O sinal caiu', mudar('sinal', 'Sinal registrado')) : bt('Recebi tudo', mudar('pago', 'Serviço pago')),
      c.sinal > 0 && h('a.bt.leve', { href: cobrar(c.sinal, 'Sinal'), ...fora }, 'Cobrar o sinal'), c.sinal > 0 && bt('Recebi tudo de uma vez', mudar('pago', 'Serviço pago'), '.leve'), bt('Cliente desistiu', mudar('perdido', 'Marcado como não fechado'), '.leve')],
    sinal: () => [c.resto > 0 && h('a.bt', { href: cobrar(c.resto, 'Restante'), ...fora }, `Cobrar ${reais(c.resto)}`), bt('Recebi tudo', mudar('pago', 'Serviço pago'), c.resto > 0 ? '.leve' : ''), bt('Desfazer: o sinal não caiu', mudar('topou', 'Desfeito'), '.leve')],
    pago: () => [h('a.bt', { href: recibo(), ...fora }, 'Mandar recibo'), bt('Desfazer pagamento', mudar(c.sinal ? 'sinal' : 'topou', 'Desfeito'), '.leve')],
    perdido: () => [bt('Reabrir', mudar(o.aceite ? 'topou' : 'enviado', 'Reaberto'), '.leve')],
  }[o.status]();
  const visiveis = acoes.filter(Boolean), quantas = o.status === 'enviado' || o.status === 'topou' || o.status === 'sinal' ? 2 : 1;
  const principais = visiveis.slice(0, quantas), outras = visiveis.slice(quantas);
  moldura('lista largo', h('div.dupla', null,
    folha(o, { extras: extrasDe(o), perfil, via: VIA[o.status], rotuloVia: NOMES[o.status] }),
    h('section.painel', null, h('h1', null, textos[0]), h('p', null, textos[1]), h('div.botoes.pilha', null, principais, h('details.mais', null, h('summary', null, 'Mais opções'), h('div.botoes.pilha', null, outras, bt('Duplicar', () => duplicar(o), '.leve'), bt('Apagar', () => apagar(o), '.leve.perigo')))))));
}
const hojeDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const semOrcamento = () => moldura('', h('section.comeco', null, h('h1', null, 'Orçamento não encontrado'), h('p', null, 'Ele pode ter sido apagado ou criado em outro navegador.'), h('a.bt', { href: '#lista' }, 'Ver orçamentos')));

function marcarNaMao(o) {
  const marcados = new Set();
  const d = janela('O que o cliente topou?', [
    h('p', null, 'Registre o que foi combinado por ligação ou pessoalmente.'),
    o.itens.map((i, n) => i.o && h('label.linha', null, h('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? marcados.add(n) : marcados.delete(n)) }), `Incluir ${i.d} (${reais(linha(i))})`)),
    h('div.botoes', null, h('button.bt', { type: 'button', onclick: () => {
      const extras = [...marcados].sort((a, b) => a - b);
      if (somar(o, extras).total <= 0) return avisar('Marque pelo menos um item.');
      o.aceite = { nome: o.cliente, em: 0, extras }; o.status = 'topou'; o.mudouEm = Date.now(); guardar(); d.close(); ver(o.id);
    } }, 'Registrar'))]);
}
function duplicar(o) {
  const d = dados(), c = { ...structuredCopia(o), id: novoId(), n: d.proximo++, status: 'rascunho', aceite: null, link: '', vence: '', enviadoEm: 0, lembradoEm: 0, mudouEm: Date.now(), criado: new Date().toISOString() };
  d.orcamentos.unshift(c); guardar(); avisar('Cópia criada'); ir(`e-${c.id}`);
}
const structuredCopia = (o) => JSON.parse(JSON.stringify(o));
async function apagar(o) {
  if (!(await confirmar('Apagar este orçamento?', `O nº ${o.n} de ${o.cliente || 'cliente sem nome'} some deste aparelho. Não dá para desfazer.`, 'Apagar'))) return;
  const d = dados(); d.orcamentos = d.orcamentos.filter((x) => x.id !== o.id); guardar(); avisar('Apagado'); ir('lista');
}

export async function previa(id) {
  const o = achar(id);
  if (!o || !perfilPronto()) return semOrcamento();
  const m = await import('./cliente.js');
  m.orcamento(o.link || linkOrcamento({ ...o, itens: o.itens.map((i) => ({ ...i, p: i.p || 0 })), vence: hojeIso(o.validade) }, perfilLimpo()), o.status === 'rascunho' ? `#e-${id}` : `#v-${id}`);
}

/* Editor */
export function editar(id) {
  const o = achar(id);
  if (!o) return semOrcamento();
  if (o.status !== 'rascunho') return history.replaceState(null, '', `#v-${id}`), ver(id);
  const resumoEl = h('div.conta', { 'aria-live': 'polite' }), itensEl = h('div.editaveis'), combinados = h('small');
  const conta = () => {
    const c = somar(o), cheio = somar(o, o.itens.map((_, n) => n));
    resumoEl.replaceChildren(h('span', null, 'Total'), h('b', null, reais(c.total)), h('small', null, c.total ? (c.sinal > 0 ? `sinal ${reais(c.sinal)}` : 'sem sinal') : cheio.total ? 'só opcionais' : ''));
    const r = (x) => (x.t === 'v' ? reais(x.n) : `${x.n}%`);
    combinados.textContent = [o.sinal?.n ? `sinal de ${r(o.sinal)}` : 'sem sinal', o.desconto?.n && `desconto de ${r(o.desconto)}`, o.prazo && `prazo ${o.prazo}`, o.garantia && `garantia ${o.garantia}`, `vale ${contar(o.validade, 'dia', 'dias')}`].filter(Boolean).join(', ');
    o.mudouEm = Date.now(); guardar();
  };
  const campo = (idc, rotulo, props, aoDigitar) => h('div.campo', null, h('label', { for: idc }, rotulo), h('input', { id: idc, type: 'text', autocomplete: 'off', ...props, oninput: (e) => { aoDigitar(e.target.value, e.target); conta(); } }));
  // Campo numérico: guarda o valor quando entende, marca quando não entende
  const numero = (ler, usar) => (v, el) => { const n = ler(v); const vazio = !v.trim(); el.setAttribute('aria-invalid', String(!vazio && n == null)); usar(n); };

  const desenharItens = () => itensEl.replaceChildren(...o.itens.map((i, n) => {
    const sub = h('b'), titulo = h('span.desc');
    const mexeu = () => {
      titulo.replaceChildren(i.d || 'Novo item', h('small', null, i.q !== 1 || i.u !== 'un' ? `${qtdTexto(i.q)} ${i.u}` : '', i.o ? ' (o cliente escolhe)' : ''));
      sub.textContent = i.p ? reais(linha(i)) : 'Falta o preço';
    };
    mexeu();
    return h('details.item', { open: !i.p || !i.d.trim() }, h('summary', null, titulo, sub, h('span.mudar', { 'aria-hidden': 'true' }, 'Mudar')),
      campo(`d${n}`, 'Serviço', { value: i.d, maxlength: 120 }, (v) => { i.d = v; mexeu(); }),
      h('div.trio', null,
        campo(`q${n}`, 'Quantidade', { value: qtdTexto(i.q), inputmode: 'decimal' }, numero(lerQtd, (x) => { i.q = x ?? 1; mexeu(); })),
        h('div.campo', null, h('label', { for: `u${n}` }, 'Medida'), h('select', { id: `u${n}`, onchange: (e) => { i.u = e.target.value; mexeu(); conta(); } }, [...new Set(['un', 'm²', 'm', 'h', 'diária', i.u])].map((u) => h('option', { value: u, selected: u === i.u }, u)))),
        campo(`p${n}`, 'Preço de cada', { value: semCifra(i.p), inputmode: 'decimal', placeholder: '0,00', 'aria-invalid': i.p == null ? 'true' : null }, numero(lerDinheiro, (x) => { i.p = x; mexeu(); }))),
      h('div.base', null,
        h('label.linha', null, h('input', { type: 'checkbox', id: `o${n}`, checked: i.o, onchange: (e) => { i.o = e.target.checked; mexeu(); conta(); } }), 'Cliente escolhe se quer'),
        h('button.tirar', { type: 'button', 'aria-label': `Tirar ${i.d || 'item'}`, onclick: () => { o.itens.splice(n, 1); desenharItens(); conta(); } }, 'Tirar')));
  }));

  const ler = async () => {
    const r = lerPedido(o.fala);
    if (!r.itens.length) return avisar(SEM_ITEM);
    if (o.itens.length && !(await confirmar('Trocar os itens?', 'Os itens atuais saem e entram os que estão no texto.', 'Trocar'))) return;
    o.itens = r.itens;
    for (const k of ['cliente', 'fone', 'prazo', 'garantia', 'obs', 'desconto', 'sinal', 'validade']) if (r[k] != null && r[k] !== '') o[k] = r[k];
    guardar(); editar(id); avisar(`${contar(r.itens.length, 'item montado', 'itens montados')}. Confira os valores.`);
  };
  const regra = (k, rotulo) => {
    const ehV = o[k]?.t === 'v';
    return h('div.campo', null, h('label', { for: k }, rotulo), h('div.junto', null,
      h('input', { id: k, type: 'text', inputmode: 'decimal', value: o[k]?.n ? (ehV ? semCifra(o[k].n) : String(o[k].n)) : '', placeholder: '0', oninput: (e) => {
        const v = o[k]?.t === 'v', n = v ? lerDinheiro(e.target.value) : /^\d{1,3}$/.test(e.target.value.trim()) && +e.target.value <= 100 ? +e.target.value : null;
        e.target.setAttribute('aria-invalid', String(!!e.target.value.trim() && n == null)); o[k] = { t: v ? 'v' : 'p', n: n || 0 }; conta();
      } }),
      h('select', { id: `${k}-t`, 'aria-label': `${rotulo} em`, onchange: (e) => { o[k] = { t: e.target.value, n: 0 }; conta(); const i = document.getElementById(k); i.value = ''; i.focus(); } }, h('option', { value: 'p', selected: !ehV }, '%'), h('option', { value: 'v', selected: ehV }, 'R$'))));
  };
  const ditar = caixaDitar({ valor: o.fala, mudou: (v) => { o.fala = v; guardar(); }, ler,
    naMao: o.itens.length ? null : () => { o.itens.push({ d: '', q: 1, u: 'un', p: null, o: false }); guardar(); editar(id); } });
  desenharItens(); conta();

  moldura('lista',
    h('div.titulo', null, h('h1', null, 'Confira e mande'), h('button.tirar', { type: 'button', onclick: () => apagar(o) }, 'Apagar')),
    o.itens.length ? h('details.refazer', null, h('summary', null, 'Mudar o texto'), ditar) : ditar,
    o.itens.length > 0 && [h('section', null, h('h2', null, 'Cliente'), h('div.par', null,
      campo('cliente', 'Nome', { value: o.cliente, maxlength: 60 }, (v) => { o.cliente = v; }),
      campo('fone', 'WhatsApp (se tiver)', { value: o.fone, inputmode: 'tel', maxlength: 20 }, (v, el) => { const f = foneBr(v); el.setAttribute('aria-invalid', String(!!v.trim() && !f)); o.fone = f || ''; }))),
    h('section', null, h('h2', null, 'Itens'), itensEl, h('button.bt.leve', { type: 'button', onclick: () => {
      if (o.itens.length >= 40) return avisar('O limite é de 40 itens por orçamento.');
      o.itens.push({ d: '', q: 1, u: 'un', p: null, o: false }); desenharItens(); conta(); document.getElementById(`d${o.itens.length - 1}`).focus();
    } }, 'Adicionar item')),
    h('details.combinados', null, h('summary', null, h('span.desc', null, 'Sinal, prazo e garantia', combinados), h('span.mudar', { 'aria-hidden': 'true' }, 'Mudar')), h('div.par', null, regra('sinal', 'Sinal'), regra('desconto', 'Desconto'),
      campo('prazo', 'Prazo', { value: o.prazo, maxlength: 60, placeholder: '3 dias' }, (v) => { o.prazo = v; }), campo('garantia', 'Garantia', { value: o.garantia, maxlength: 60, placeholder: '90 dias' }, (v) => { o.garantia = v; }),
      campo('validade', 'Vale por quantos dias', { value: String(o.validade), inputmode: 'numeric' }, (v, el) => { const n = Number(v); const ok = Number.isInteger(n) && n >= 1 && n <= 365; el.setAttribute('aria-invalid', String(!ok)); o.validade = ok ? n : 7; })),
    h('div.campo', null, h('label', { for: 'obs' }, 'Observações'), h('textarea', { id: 'obs', rows: 2, maxlength: 400, value: o.obs, oninput: (e) => { o.obs = e.target.value; guardar(); } }))),
    h('div.barra', null, resumoEl, h('button.bt', { type: 'button', onclick: () => enviar(o) }, 'Mandar pro cliente'))]);
}

function botaoVoz(alvo) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R || naMoldura) return null;
  let rec = null;
  const bt = h('button.bt.leve', { type: 'button', onclick: () => {
    if (rec) return rec.stop();
    rec = new R(); rec.lang = 'pt-BR'; rec.interimResults = false; rec.continuous = true;
    rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) alvo.value = `${alvo.value.trim()}${alvo.value.trim() ? ', ' : ''}${e.results[i][0].transcript.trim()}`; alvo.dispatchEvent(new Event('input')); };
    rec.onerror = (e) => avisar(e.error === 'not-allowed' ? 'Libere o microfone no navegador para ditar.' : 'Não consegui ouvir. Use o microfone do teclado.');
    rec.onend = () => { rec = null; bt.textContent = 'Ditar'; };
    try { rec.start(); bt.textContent = 'Parar de ouvir'; } catch { rec = null; }
  } }, 'Ditar');
  return bt;
}

async function enviar(o) {
  const focar = (idc, t) => { avisar(t); const el = document.getElementById(idc); const d = el?.closest('details'); if (d) d.open = true; el?.focus(); };
  if (!o.cliente.trim()) return focar('cliente', 'Coloque o nome do cliente.');
  if (!o.itens.length) return focar('fala', 'Adicione pelo menos um item.');
  const ruim = document.querySelector('main [aria-invalid=true]');
  for (const [n, i] of o.itens.entries()) {
    if (!i.d.trim()) return focar(`d${n}`, `Diga qual é o serviço do item ${n + 1}.`);
    if (!i.p) return focar(`p${n}`, `Falta o preço de "${i.d}".`);
  }
  if (ruim) return focar(ruim.id, 'Este campo está com um valor que não entendi.');
  if (somar(o, o.itens.map((_, n) => n)).total <= 0) return focar('desconto', 'O desconto zerou o orçamento.');
  if (!perfilPronto()) { voltarPara = `e-${o.id}`; ir('dados'); return undefined; }
  const p = await pode();
  if (!p.livre && p.usados >= config.gratisPorMes) return ir('pro');

  o.itens.forEach((i) => { i.d = i.d.trim(); }); o.cliente = o.cliente.trim();
  o.vence = hojeIso(o.validade); o.link = linkOrcamento(o, perfilLimpo());
  o.status = 'enviado'; o.enviadoEm = Date.now(); o.lembradoEm = 0; o.mudouEm = Date.now();
  const d = dados(); d.envios[mes()] = (d.envios[mes()] || 0) + 1; guardar();
  navigator.storage?.persist?.().catch(() => {});
  const url = `${base()}#o-${o.link}`, c = somar(o);
  const msg = `Oi, ${o.cliente}! Aqui está o orçamento nº ${o.n}${c.total ? `, no total de ${reais(c.total)}` : ''}. Dá para ver os itens${o.itens.some((i) => i.o) ? ', escolher os opcionais' : ''} e responder pelo link:\n${url}`;
  ir(`v-${o.id}`);
  setTimeout(() => janela('Pronto para mandar', [h('p', null, `O link vale até ${dia(o.vence)}. ${o.cliente} não precisa instalar nada.`),
    h('div.botoes.pilha', null, h('a.bt', { href: zap(o.fone, msg), ...fora }, 'Abrir o WhatsApp'), h('button.bt.leve', { type: 'button', onclick: () => copiar(msg, 'Mensagem copiada') }, 'Copiar mensagem'), h('a.bt.leve', { href: `#ver-${o.id}` }, 'Ver como o cliente vê'))]), 120);
}

/* Meus dados */
let voltarPara = '';
export async function perfil() {
  const p = dados().perfil, volta = voltarPara, erros = {};
  const ok = {
    nome: (v) => (v.trim() ? '' : 'Escreva o nome que o cliente conhece.'), fone: (v) => (foneBr(v) ? '' : 'Use o DDD e o número, como 11 98765-4321.'),
    pixChave: (v) => (normalizarChave(el.pixTipo.value, v) ? '' : 'Essa chave Pix não parece certa. Confira no app do banco.'),
  };
  const el = {};
  let tipoEl;
  const dica = h('p.miudo', { 'aria-live': 'polite' });
  const campo = (k, rotulo, props) => h('div.campo', null, h('label', { for: k }, rotulo), el[k] = h('input', { id: k, type: 'text', value: p[k], 'aria-describedby': `${k}-e`, ...props, oninput: () => { erros[k].textContent = ''; el[k].removeAttribute('aria-invalid'); if (k === 'pixChave') adivinhar(); } }), erros[k] = h('p.erro', { id: `${k}-e` }));
  const adivinhar = () => {
    const v = el.pixChave.value.trim(), comoCpf = /^\d{3}\.\d{3}\.\d{3}-?\d{2}$/.test(v), fone = !comoCpf && !!normalizarChave('celular', v), cpf = !comoCpf && cpfValido(v);
    tipoEl.hidden = !(fone && cpf && !v.startsWith('+'));
    const t = /@/.test(v) ? 'email' : /^[0-9a-f]{8}-/i.test(v) ? 'aleatoria' : cnpjValido(v) ? 'cnpj' : v.startsWith('+') ? 'celular' : cpfValido(v) ? 'cpf' : comoCpf ? 'cpf' : fone ? 'celular' : '';
    if (t) el.pixTipo.value = t;
    dica.textContent = tipoEl.hidden && normalizarChave(el.pixTipo.value, v) ? `Entendi como ${{ cpf: 'CPF', cnpj: 'CNPJ', celular: 'celular', email: 'e-mail', aleatoria: 'chave aleatória' }[el.pixTipo.value]}.` : '';
  };
  const tipos = { cpf: 'CPF', cnpj: 'CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Aleatória' };
  // Sem submit de verdade: molduras como a do claude.ai podem bloquear formulários
  const salvarPerfil = () => {
    let primeiro = null;
    for (const k of Object.keys(ok)) { const m = ok[k](el[k].value); erros[k].textContent = m; el[k].setAttribute('aria-invalid', String(!!m)); if (m && !primeiro) primeiro = el[k]; }
    if (primeiro) return primeiro.focus();
    for (const k of Object.keys(el)) p[k] = el[k].value.trim();
    p.fone = foneBr(p.fone); guardar(); avisar('Dados salvos'); voltarPara = ''; if (volta) ir(volta);
  };
  const form = h('div', { onkeydown: (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') salvarPerfil(); } },
  h('div.par', null, campo('nome', 'Seu nome', { maxlength: 60, autocomplete: 'name' }), campo('fone', 'Seu WhatsApp', { inputmode: 'tel', autocomplete: 'tel' }),
    campo('pixChave', 'Sua chave Pix', { maxlength: 80, autocapitalize: 'off', spellcheck: 'false', placeholder: 'CPF, celular, e-mail ou aleatória' }),
    dica, tipoEl = h('div.campo', { hidden: true }, h('label', { for: 'pixTipo' }, 'Essa chave é CPF ou celular?'), el.pixTipo = h('select', { id: 'pixTipo' }, Object.entries(tipos).map(([v, t]) => h('option', { value: v, selected: v === p.pixTipo }, t)))),
    !volta && [campo('oficio', 'O que você faz (se quiser)', { maxlength: 60, placeholder: 'Eletricista' }), campo('cidade', 'Cidade (se quiser)', { maxlength: 40 })]),
  h('button.bt', { type: 'button', onclick: salvarPerfil }, volta ? 'Salvar e continuar' : 'Salvar'),
  h('p.miudo', null, 'Seu cliente vê esses dados no link. Use a chave Pix que você já passa para clientes.'));

  const colado = h('textarea', { id: 'backup', rows: 3, placeholder: 'Cole aqui o texto do backup' });
  const restaurar = async (t) => {
    let d; try { d = JSON.parse(t); if (!Array.isArray(d.orcamentos) || !d.perfil) throw 0; } catch { return avisar('Este não é um backup do Topei.'); }
    if (!(await confirmar('Restaurar o backup?', `Entram ${contar(d.orcamentos.length, 'orçamento', 'orçamentos')} e sai tudo que está neste aparelho.`, 'Restaurar'))) return;
    try { trocarTudo(d); avisar('Backup restaurado'); ir('lista'); } catch (e) { avisar(e.message); }
  };
  const s = await pode();
  moldura('dados', h('div.titulo', null, h('h1', null, volta ? 'Só falta isto, e é uma vez só' : 'Meus dados')), h('section.cartao', null, form),
    !volta && [
    config.chavePublica && h('section', null, h('h2', null, 'Plano'), h('p', null, s.livre ? `Pro até ${dia(s.ate)}.` : `Grátis: ${s.usados} de ${config.gratisPorMes} envios usados neste mês.`), h('a.bt.leve', { href: '#pro' }, s.livre ? 'Renovar' : 'Conhecer o Pro')),
    h('details.combinados', null, h('summary', null, h('span.desc', null, 'Backup', h('small', null, 'Para não perder nada ao trocar de celular'))), h('p', null, 'Seus orçamentos ficam só neste navegador. Se trocar de celular ou limpar o navegador, eles somem. Guarde uma cópia de vez em quando.'),
      h('div.botoes', null,
        !naMoldura && h('button.bt.leve', { type: 'button', onclick: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(dados())], { type: 'application/json' })); h('a', { href: u, download: `topei-${hojeIso()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 1000); } }, 'Baixar backup'),
        h('button.bt.leve', { type: 'button', onclick: () => copiar(JSON.stringify(dados()), 'Backup copiado. Cole em uma conversa com você mesmo.') }, 'Copiar backup')),
      h('details', null, h('summary', null, 'Restaurar um backup'), h('label', { for: 'arquivo' }, 'Arquivo'), h('input', { id: 'arquivo', type: 'file', accept: '.json,application/json', onchange: async (e) => { const a = e.target.files[0]; if (a) await restaurar(await a.text()); e.target.value = ''; } }),
        h('label', { for: 'backup' }, 'Ou o texto copiado'), colado, h('button.bt.leve', { type: 'button', onclick: () => restaurar(colado.value) }, 'Restaurar')))]);
}

/* Pro */
// Devolve o texto do erro, ou nada se deu certo
async function usarLicenca(l) {
  const p = dados().perfil, meu = foneBr(p.fone), dela = foneDaLicenca(l);
  const ate = await conferir(config.chavePublica, l, dela);
  if (!ate) return 'Essa liberação não é válida. Peça para mandarem de novo.';
  if (ate < hojeIso()) return 'Essa liberação já venceu.';
  if (meu && meu !== dela) return `Essa liberação é para o WhatsApp ${dela}, e nos seus dados está ${meu}.`;
  if (!meu) p.fone = dela;
  dados().licenca = l; guardar();
  return '';
}
export async function liberar(pacote) {
  const erro = await usarLicenca(doLink(pacote));
  if (!erro) { history.replaceState(null, '', '#pro'); return pronto(); }
  moldura('', h('section.comeco', null, h('h1', null, 'Não deu para liberar'), h('p', null, erro), h('a.bt', { href: '#dados' }, 'Ver meus dados')));
}
export async function pro() {
  if (!config.chavePublica) return ir('lista');
  const s = await pode(), fone = foneBr(dados().perfil.fone), d = config.dono;
  const perto = !s.livre || s.ate <= hojeIso(5), cheio = !s.livre && s.usados >= config.gratisPorMes;
  const passo = fone ? h('a.bt', { href: zap(foneBr(d.whatsapp), `Oi! Paguei o Topei Pro. Meu WhatsApp no app é ${fone}. Segue o comprovante.\n\nPara liberar: ${base()}dono.html#${fone}`), ...fora }, 'Enviar comprovante') : h('a.bt', { href: '#dados' }, 'Preencha seu WhatsApp antes');
  const campo = h('textarea', { id: 'licenca', rows: 3, autocapitalize: 'off', spellcheck: 'false' });
  moldura('dados', h('div.titulo', null, h('h1', null, s.livre ? `Pro até ${dia(s.ate)}` : cheio ? 'Seus envios grátis do mês acabaram' : 'Topei Pro')),
    h('p', null, perto ? `${cheio ? 'O rascunho está salvo. ' : ''}Com o Pro você manda quantos quiser por ${reais(config.precoMensal)} ao mês. Não renova sozinho.` : 'Orçamentos sem limite. Perto do fim, você renova por aqui.'),
    perto && config.servidor && pagarAqui(s, fone),
    perto && !config.servidor && [blocoPix({ perfil: d, centavos: config.precoMensal, id: 'TOPEIPRO', titulo: 'Topei Pro, 1 mês', nota: `O Pix é para ${d.nome}.` }), h('div.botoes.pilha', null, passo)],
    !config.servidor && h('details.colar', null, h('summary', null, 'O link de liberação abriu em outro navegador?'), h('div.campo', null, h('label', { for: 'licenca' }, 'Cole aqui a mensagem que você recebeu'), campo), h('button.bt.leve', { type: 'button', onclick: async () => {
      const erro = await usarLicenca(acharLicenca(campo.value));
      if (erro) avisar(erro); else pronto();
    } }, 'Liberar')));
}
// Gera o Pix no servidor e fica conferindo até o dinheiro cair
function pagarAqui(s, fone) {
  const caixa = h('div');
  const esperar = () => {
    const p = dados().pagando;
    const recado = h('p.esperando', { role: 'status' }, 'Esperando o pagamento. Assim que cair, o Pro liga sozinho.');
    caixa.replaceChildren(blocoPix({ codigo: p.codigo, centavos: p.centavos, titulo: 'Topei Pro, 1 mês', nota: 'Pode sair para pagar no app do banco e voltar.' }), recado);
    const olhar = async () => {
      if (!recado.isConnected) return;
      const e = await conferirPix();
      if (!recado.isConnected) return;
      if (e === 'pago') return pronto();
      if (e === 'cancelado') { avisar('Esse Pix venceu. Gere outro.'); return pedir(); }
      setTimeout(olhar, 4000);
    };
    setTimeout(olhar, 3000);
  };
  const pedir = () => {
    const erro = h('p.erro', { id: 'email-e', role: 'alert' }), p = dados().perfil;
    const email = h('input', { id: 'email', type: 'text', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', maxlength: 120, value: p.email || (p.pixTipo === 'email' ? p.pixChave : ''), 'aria-describedby': 'email-e' });
    const bt = h('button.bt', { type: 'button', onclick: async () => {
      if (!fone) return ir('dados');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { erro.textContent = 'Confira o e-mail.'; return email.focus(); }
      erro.textContent = ''; bt.disabled = true; bt.textContent = 'Gerando…';
      const r = await servidor('/pagar', { fone, email: email.value.trim(), ate: s.ate || '' });
      bt.disabled = false; bt.textContent = 'Gerar Pix';
      if (!r.codigo || !/^\d+$/.test(r.id)) { erro.textContent = r.erro || 'Não deu para gerar o Pix. Tente de novo.'; return; }
      dados().perfil.email = email.value.trim(); dados().pagando = { id: r.id, fone, codigo: r.codigo, centavos: r.centavos }; guardar(); esperar();
    } }, 'Gerar Pix');
    caixa.replaceChildren(h('section.cartao', null, h('div.campo', null, h('label', { for: 'email' }, 'Seu e-mail'), email, erro), bt, h('p.miudo', null, 'O Mercado Pago pede o e-mail para registrar o pagamento.')));
  };
  if (dados().pagando) esperar(); else pedir();
  return caixa;
}
async function pronto() {
  const s = await pode(), parado = dados().orcamentos.find((o) => o.status === 'rascunho' && o.itens.length);
  moldura('', h('section.comeco', null, h('h1', null, 'Pro liberado'), h('p', null, `Orçamentos sem limite até ${dia(s.ate)}.`),
    h('a.bt', { href: parado ? `#e-${parado.id}` : '#lista' }, parado ? 'Voltar ao orçamento' : 'Ir para os orçamentos')));
}
