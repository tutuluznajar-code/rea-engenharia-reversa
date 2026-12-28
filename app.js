const C = window.OGANDO || {}, T = window.TEXTOS, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const RAIZ = document.documentElement.dataset.raiz || '';
const guarda = { ler(k) { try { return localStorage.getItem(k); } catch { return null; } }, por(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const ITENS = { p300: '300 g', p750: '750 g', p1: '1 kg', p2: '2 kg', band: 0, cusp: 0 };
// Cores: m = marrom, b = branco, t = transparente. A cuspideira tem cor única.
const CORES = ['m', 'b', 't'], escolha = { p300: 't', p750: 'm', p1: 'b', p2: 'b', band: 'b' };
const CHAVES = Object.keys(ITENS).flatMap(k => escolha[k] ? CORES.map(c => `${k}-${c}`) : [k]);
const pedido = Object.fromEntries(CHAVES.map(k => [k, 0]));
// O orçamento fica guardado no aparelho da própria pessoa: só itens, cores e quantidades, nunca os dados dela
const limite = n => Math.min(99999, Math.max(0, Math.floor(+n || 0)));
function lerPedido() {
  let g = {}; try { g = JSON.parse(guarda.ler('ogando-pedido')) || {}; } catch {}
  CHAVES.forEach(k => { pedido[k] = limite(g[k]); });
}
const guardarPedido = () => { const s = JSON.stringify(Object.fromEntries(CHAVES.filter(k => pedido[k]).map(k => [k, pedido[k]]))); if (s !== (guarda.ler('ogando-pedido') || '{}')) guarda.por('ogando-pedido', s); };
const chave = k => escolha[k] ? `${k}-${escolha[k]}` : k;
let t = T.pt, lingua = 'pt';
const textos = () => t;
const nome = (k, t = textos()) => {
  const [i, c] = k.split('-'), n = ITENS[i] ? `${t.pote} ${ITENS[i]}` : i === 'band' ? t.band1 : t.cusp;
  return c ? `${n}, ${t['c' + c]}` : n;
};
const total = () => Object.values(pedido).reduce((a, b) => a + b, 0);
// Dados da pessoa: só entram na mensagem; o site não guarda
const dados = t => [['nomeC', '#d-nome'], ['empresa', '#d-empresa'], ['cidade', '#d-cidade']].map(([k, s]) => [t[k], $(s).value.trim()]).filter(x => x[1]).map(x => x.join(': '))
  .concat($$('.uso input:checked').map(i => t[i.value]));
const pedir = t => { const d = dados(t); return itens(t) + (d.length ? `\n\n${d.join('\n')}` : ''); };
const itens = t => total() ? `${t.ola}\n${CHAVES.filter(k => pedido[k]).map(k => `${pedido[k]} × ${nome(k, t)}`).join('\n')}` : t.vazio;
// Fora de português, inglês e espanhol, a mensagem leva também a versão em português, para a Ogando entender
const dupla = f => ['pt', 'en', 'es'].includes(lingua) ? f(t) : `${f(t)}\n\n[${T.pt.idioma}: ${IDIOMAS[lingua]}]\n${f(T.pt)}`;
const mensagem = () => dupla(pedir);

// Controle de quantidade: menos, número, mais (zero = fora do orçamento)
function montar(caixa) {
  const item = caixa.dataset.item, k = () => chave(item);
  caixa.innerHTML = (escolha[item] ? `<span class="cor"></span><div class="cores" role="group">${CORES.map(c => `<button type="button" class="c-${c}" data-cor="${c}"><i></i><b></b></button>`).join('')}</div>` : '') + '<span class="rotulo" aria-hidden="true"></span><span class="conta"><button type="button" class="menos">−</button><input type="number" min="0" max="99999" inputmode="numeric"><button type="button" class="mais">+</button></span>';
  if (!caixa.parentElement.dataset.k) caixa.insertAdjacentHTML('beforeend', '<dl class="ficha" hidden></dl><a class="perguntar" target="_blank" rel="noopener"></a>');
  const campo = caixa.querySelector('input');
  const por = n => { pedido[k()] = limite(n); atualizar(); };
  caixa.querySelector('.menos').onclick = () => por(pedido[k()] - 1);
  caixa.querySelector('.mais').onclick = () => por(pedido[k()] + 1);
  campo.onchange = () => por(campo.value);
  caixa.querySelectorAll('[data-cor]').forEach(b => { b.onclick = () => { escolha[item] = b.dataset.cor; trocarFoto(item); atualizar(); }; });
}
// A foto só troca depois de carregada, para não piscar
function trocarFoto(item) {
  const foto = $(`[data-foto=${item}]`), src = `${RAIZ}img/${chave(item)}.webp`, nova = new Image();
  nova.onload = () => { if (src === `${RAIZ}img/${chave(item)}.webp`) foto.src = src; };
  nova.src = src;
}
function atualizar() {
  guardarPedido();
  const lista = $('#lista');
  const tem = CHAVES.filter(k => pedido[k]);
  const atuais = [...lista.children].map(l => l.dataset.k).join();
  if (atuais !== tem.join()) {
    const foco = document.activeElement?.closest?.('#lista [data-item]')?.dataset.item;
    lista.replaceChildren(...tem.map(k => {
      const l = document.createElement('li'); l.dataset.k = k;
      l.innerHTML = `<span></span><div class="passo" data-item="${k}"></div>`;
      montar(l.lastChild); return l;
    }));
    if (foco) (lista.querySelector(`[data-item=${foco}] .menos`) || lista.querySelector('.menos') || $('#copiar')).focus({ preventScroll: true });
  }
  [...lista.children].forEach(l => { l.firstChild.textContent = nome(l.dataset.k); });
  $$('.passo').forEach(c => {
    const item = c.dataset.item, k = chave(item), n = pedido[k];
    if (escolha[item]) {
      c.querySelector('.cor').textContent = `${t.cor}: ${t['c' + escolha[item]]}`;
      c.querySelector('.cores').setAttribute('aria-label', `${t.cor}: ${nome(item)}`);
      c.querySelectorAll('[data-cor]').forEach(b => {
        const q = pedido[`${item}-${b.dataset.cor}`];
        b.setAttribute('aria-pressed', b.dataset.cor === escolha[item]);
        b.setAttribute('aria-label', t['c' + b.dataset.cor] + (q ? `, ${t.qtd}: ${q}` : ''));
        b.lastChild.textContent = q || '';
      });
      $(`[data-foto=${item}]`).alt = nome(k);
    }
    c.classList.toggle('tem', n > 0);
    c.querySelector('.rotulo').textContent = t.qtd;
    c.querySelector('.menos').setAttribute('aria-disabled', !n);
    c.querySelector('.menos').setAttribute('aria-label', `${t.menos}: ${nome(k)}`);
    c.querySelector('.mais').setAttribute('aria-label', `${t.mais}: ${nome(k)}`);
    const ficha = c.querySelector('.ficha');
    if (ficha) {
      const info = Object.entries(C.produtos?.[item] || {}).filter(x => x[1]);
      ficha.hidden = !info.length;
      ficha.replaceChildren(...info.map(([q, v]) => { const l = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t[q]; b.textContent = v; l.append(a, b); return l; }));
      const link = c.querySelector('.perguntar'); link.hidden = !C.whatsapp; link.textContent = t.perg; link.setAttribute('aria-label', `${t.perg}: ${nome(k)}`);
      link.href = `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(dupla(x => `${x.oi.split(/[!！。]/)[0]}! ${nome(k, x)}. ${x.preco}? ${x.medidas}? ${x.prazo}?`))}`;
    }
    const i = c.querySelector('input'); i.value = n; i.setAttribute('aria-label', `${t.qtd}: ${nome(k)}`);
  });
  $('#limpar').hidden = !tem.length;
  $('#texto').textContent = tem.length ? '' : t.vz;
  const p = $('.pilula'); p.hidden = !tem.length; p.textContent = `${t.pil} (${total()})`;
  const m = mensagem(), a = $('#enviar'), fixo = $('#zapfixo');
  // o botão fixo já leva o orçamento quando a pessoa escolheu algo
  fixo.hidden = !C.whatsapp; fixo.href = `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(total() ? m : dupla(x => x.oi))}`; fixo.setAttribute('aria-label', `${t.fale}: WhatsApp`);
  const z = $('#fale');
  z.href = C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(dupla(x => x.oi))}` : '#pedido';
  if (C.email) {
    const carta = (assunto, corpo) => `mailto:${C.email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo.replace(/\n/g, '\r\n'))}`;
    $('#falemail').href = carta(t.contatoMail, dupla(x => x.oi)); $('#mail').href = carta(t.assunto, m); $('#mail').hidden = !C.whatsapp;
  }
  if (C.whatsapp || C.email) {
    a.hidden = false; a.textContent = C.whatsapp ? t.wpp : t.porMail;
    a.href = C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(m)}`
      : `mailto:${C.email}?subject=${encodeURIComponent(t.assunto)}&body=${encodeURIComponent(m)}`;
  }
}
function idioma(l, guardar = true) {
  t = T[l]; lingua = l;
  t.fr3 = `${Object.values(ITENS).filter(Boolean).join(' / ')}: ${CORES.map(c => t['c' + c]).join(' / ')}`;
  const raiz = document.documentElement;
  raiz.dir = t.rtl ? 'rtl' : 'ltr'; raiz.classList.toggle('sis', !!t.sis); raiz.classList.toggle('alta', !!t.alta);
  $$('.link-dicas').forEach(a => { a.href = `${RAIZ}${l === 'pt' ? '' : l === 'es' ? 'es/' : 'en/'}dicas/`; });
  $('#idioma-atual').textContent = IDIOMAS[l]; $('#abre-idioma').setAttribute('aria-label', `${t.idioma}: ${IDIOMAS[l]}`);
  raiz.lang = t.lang; document.title = t.title;
  $$('[data-t]').forEach(e => { e.textContent = t[e.dataset.t]; });
  $$('[data-ta]').forEach(e => e.setAttribute('aria-label', t[e.dataset.ta]));
  $$('[data-alt]').forEach(e => { e.alt = t[e.dataset.alt]; });
  $$('.estado').forEach(e => { e.textContent = ''; });
  // cada palavra acende conforme a leitura avança
  const semEspaco = ['zh-CN', 'zh-TW', 'ja', 'th'].includes(l), ps = semEspaco && Intl.Segmenter ? [...new Intl.Segmenter(l, { granularity: 'word' }).segment(t.tese)].map(x => x.segment) : t.tese.split(' ');
  $('#tese').replaceChildren(...ps.flatMap((p, i) => { const s = document.createElement('span'); s.textContent = p; s.style.setProperty('--i', i / ps.length); return semEspaco ? [s] : [s, ' ']; }));
  if (guardar) guarda.por('ogando-idioma', l); atualizar(); ajustar(); dispatchEvent(new Event('idioma'));
}
$$('.passo').forEach(montar);
// Quem volta encontra a lista como deixou, com a cor que escolheu
lerPedido();
for (const i in escolha) { const c = CORES.find(c => pedido[`${i}-${c}`]); if (c && !pedido[chave(i)]) { escolha[i] = c; trocarFoto(i); } }
addEventListener('storage', e => { if (e.key === 'ogando-pedido' || e.key === null) { lerPedido(); atualizar(); } });
$('#limpar').onclick = () => { CHAVES.forEach(k => { pedido[k] = 0; }); atualizar(); const p = $('#texto'); p.tabIndex = -1; p.focus({ preventScroll: true }); };

// "Qual pote é o ideal para mim?": três perguntas, uma de cada vez
const aj = { passo: 1, item: 'p300', cor: 't', n: 1, posto: false }, painel = $('.ajuda-painel'), abreAj = $('.ajuda-abre'), q = s => painel.querySelector(s);
function sugerir() {
  const k = `${aj.item}-${aj.cor}`;
  painel.querySelectorAll('[data-passo]').forEach(d => { d.hidden = +d.dataset.passo !== aj.passo; });
  q('.aj-volta').hidden = aj.passo === 1; q('.aj-denovo').hidden = aj.passo !== 4; q('.ajuda-pe').hidden = aj.passo === 1;
  q('[data-resp=item]').replaceChildren(...Object.keys(ITENS).filter(i => ITENS[i]).map(i => opcao(i, t.ajAte.replace('{n}', `\u2066${ITENS[i]}\u2069`))));
  q('[data-resp=n]').replaceChildren(...[1, 5, 10, 20, 50, 100].map(n => opcao(n, n)));
  if (aj.passo !== 4) return;
  const f = `${RAIZ}img/${k}.webp`, foto = q('img'); if (foto.getAttribute('src') !== f) foto.src = f; foto.alt = nome(k);
  q('#aj-nome').textContent = nome(k).replace(ITENS[aj.item], `\u2066${ITENS[aj.item].replace(' ', '\u00a0')}\u2069`);
  q('.cores').replaceChildren(...CORES.map(c => { const b = opcao(c, ''); b.className = `c-${c}`; b.append(document.createElement('i')); b.setAttribute('aria-label', t['c' + c]); b.setAttribute('aria-pressed', c === aj.cor); return b; }));
  const i = q('input'); i.value = aj.n; i.setAttribute('aria-label', t.qtd); q('.aj-menos').setAttribute('aria-label', t.menos); q('.aj-mais').setAttribute('aria-label', t.mais); q('.aj-menos').setAttribute('aria-disabled', aj.n === 1);
  const b = q('.aj-inclui'); b.dataset.t = aj.posto ? 'pil' : 'incluir'; b.textContent = t[b.dataset.t]; q('.estado').textContent = aj.posto ? `${pedido[k]} × ${nome(k)}` : '';
}
function opcao(v, texto) { const b = document.createElement('button'); b.type = 'button'; b.value = v; b.textContent = texto; return b; }
const irPara = p => { aj.passo = p; aj.posto = false; sugerir(); q(`[data-passo="${p}"] h3`).focus({ preventScroll: true }); if (painel.getBoundingClientRect().top < 0) painel.scrollIntoView({ block: 'start' }); };
const abrirAj = sim => { painel.hidden = !sim; abreAj.hidden = sim; abreAj.setAttribute('aria-expanded', sim); if (sim) irPara(1); else abreAj.focus({ preventScroll: true }); };
abreAj.onclick = () => abrirAj(true); q('.ajuda-fecha').onclick = () => abrirAj(false);
painel.onkeydown = e => { if (e.key === 'Escape') abrirAj(false); };
painel.querySelectorAll('[data-resp]').forEach(d => { d.onclick = e => { const b = e.target.closest('button'); if (!b) return; aj[d.dataset.resp] = d.dataset.resp === 'n' ? +b.value : b.value; irPara(aj.passo + 1); }; });
q('.cores').onclick = e => { const b = e.target.closest('button'); if (!b) return; aj.cor = b.value; aj.posto = false; sugerir(); q(`.cores [value=${aj.cor}]`).focus({ preventScroll: true }); };
const quantos = n => { aj.n = Math.max(1, limite(n)); aj.posto = false; sugerir(); };
q('.aj-menos').onclick = () => quantos(aj.n - 1); q('.aj-mais').onclick = () => quantos(aj.n + 1); q('input').onchange = e => quantos(e.target.value);
q('.aj-volta').onclick = () => irPara(aj.passo - 1); q('.aj-denovo').onclick = () => irPara(1);
q('.aj-inclui').onclick = () => {
  if (aj.posto) { const d = $('#pedido'); d.scrollIntoView({ block: 'start' }); d.tabIndex = -1; d.focus({ preventScroll: true }); return; }
  const k = `${aj.item}-${aj.cor}`; pedido[k] = limite(pedido[k] + aj.n); aj.posto = true; if (escolha[aj.item] !== aj.cor) { escolha[aj.item] = aj.cor; trocarFoto(aj.item); }
  atualizar(); sugerir();
};
addEventListener('idioma', sugerir);
$('.dados').addEventListener('input', e => {
  if (e.target.checked) $$('.uso input').forEach(i => { if (i !== e.target) i.checked = false; });
  atualizar();
});

// Títulos enormes: cada idioma tem palavras de tamanho diferente, então a letra diminui só o necessário para caber
function ajustar() {
  const largura = document.documentElement.clientWidth, lado = parseFloat(getComputedStyle($('.tese')).paddingLeft) || 20, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const cheia = largura - 2 * lado, celular = largura <= 800;
  const caber = (e, max) => {
    e.style.fontSize = ''; e.style.cssText += ';width:min-content;max-width:none;overflow-wrap:normal';
    const w = e.getBoundingClientRect().width; e.style.width = e.style.maxWidth = e.style.overflowWrap = '';
    if (w > max) e.style.fontSize = `${parseFloat(getComputedStyle(e).fontSize) * max / w * .985}px`;
  };
  caber($('.cusp h2'), cheia * 1.02); caber($('.potes h2'), celular ? cheia : largura * .52); caber($('.contato h2'), cheia); caber($('.tres h2'), cheia); caber($('.faq h2'), celular ? cheia : largura * .36);
  caber($('.bandeja h2'), celular ? cheia : cheia - 26 * rem);
  const h = $('.frase h1'); caber(h, celular ? cheia : largura * .5);
  // no celular o título ocupa no máximo três linhas, para a bandeja caber na primeira tela
  if (celular && rem <= 20) for (let n = 0; n < 12; n++) {
    const s = getComputedStyle(h), f = parseFloat(s.fontSize);
    if (h.offsetHeight <= parseFloat(s.lineHeight) * 3.2 || f < 25) break;
    h.style.fontSize = `${f * .96}px`;
  }
  dispatchEvent(new Event('medir'));
}
addEventListener('resize', ajustar); document.fonts?.ready.then(ajustar);

// Escolha de idioma: lista com busca. O texto de cada idioma só é baixado quando alguém escolhe
const caixa = $('.idiomas'), busca = $('#busca-idioma');
let pedida = 0;
const trocar = (l, guardar = true) => new Promise(ok => {
  const n = ++pedida, usar = () => { if (n === pedida) idioma(l, guardar); ok(true); };
  if (T[l]) return usar();
  const s = document.createElement('script'); s.src = `${RAIZ}idiomas/${l}.js?v=19`; s.onload = usar; s.onerror = () => { s.remove(); ok(false); }; document.head.append(s);
});
const simples = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
const nomeEm = (l, em) => { try { return new Intl.DisplayNames([em], { type: 'language' }).of(l === 'fil' ? 'tl' : l) || ''; } catch { return ''; } };
function listar() {
  const q = simples(busca.value.trim()), [a, b, c, ...resto] = Object.keys(IDIOMAS);
  resto.sort((x, y) => IDIOMAS[x].localeCompare(IDIOMAS[y]));
  const achados = [a, b, c, ...resto].filter(l => !q || simples([l, IDIOMAS[l], nomeEm(l, lingua), nomeEm(l, 'pt'), nomeEm(l, 'en'), nomeEm(l, 'es')].join(' ')).includes(q));
  caixa.querySelector('ul').replaceChildren(...achados.map(l => {
    const li = document.createElement('li'), bt = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), d = nomeEm(l, lingua);
    n.textContent = IDIOMAS[l]; n.lang = l; n.dir = 'auto'; s.textContent = simples(d) === simples(IDIOMAS[l]) ? '' : d;
    bt.type = 'button'; bt.dataset.idioma = l; bt.append(n, s); if (l === lingua) bt.setAttribute('aria-current', 'true');
    bt.onclick = async () => { bt.classList.add('indo'); if (await trocar(l)) caixa.close(); else bt.classList.remove('indo'); };
    li.append(bt); return li;
  }));
  caixa.querySelector('[role=status]').textContent = achados.length ? '' : t.nenhum;
}
$('#abre-idioma').onclick = () => { busca.value = ''; busca.placeholder = t.buscar; busca.setAttribute('aria-label', t.buscar); listar(); caixa.showModal(); caixa.querySelector('ul').scrollTop = 0; };
busca.oninput = listar;
busca.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (busca.value.trim()) caixa.querySelector('li button')?.click(); } };
caixa.querySelector('.fecha').onclick = () => caixa.close();
caixa.onclick = e => { if (e.target === caixa) caixa.close(); };
$('#copiar').addEventListener('click', async () => {
  const s = $('.pedido .estado');
  let ok = false;
  try { await navigator.clipboard.writeText(mensagem()); ok = true; }
  catch {
    const c = document.createElement('textarea'); c.value = mensagem(); c.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(c);
    c.select(); try { ok = document.execCommand('copy'); } catch {} c.remove(); $('#copiar').focus({ preventScroll: true });
  }
  if (ok) s.textContent = t.copiado;
  else { $('#texto').textContent = mensagem(); getSelection().selectAllChildren($('#texto')); s.textContent = t.naoCopiou; }
});
if (C.whatsapp) ['#fale', '#enviar'].forEach(s => { $(s).target = '_blank'; $(s).rel = 'noopener'; });
$$('[data-rede]').forEach(a => { a.hidden = !C[a.dataset.rede]; if (C[a.dataset.rede]) { a.href = C[a.dataset.rede]; a.target = '_blank'; a.rel = 'noopener'; } });

// Links internos rolam pela própria página, sem depender do endereço
document.addEventListener('click', e => {
  const l = e.target.closest('a[href^="#"]'); if (!l || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const d = document.getElementById(l.getAttribute('href').slice(1)); if (!d) return;
  e.preventDefault();
  d.scrollIntoView({ block: 'start' });
  if (!d.hasAttribute('tabindex')) d.setAttribute('tabindex', '-1');
  d.focus({ preventScroll: true });
});

// Setas dos potes (celular): somem quando não há mais para onde ir
const fila = $('.fila'), potes = [...fila.children];
const atual = () => { const m = fila.scrollLeft + fila.clientWidth / 2; return potes.reduce((b, l, i) => Math.abs(l.offsetLeft + l.offsetWidth / 2 - m) < Math.abs(potes[b].offsetLeft + potes[b].offsetWidth / 2 - m) ? i : b, 0); };
const setas = () => {
  $('.volta').setAttribute('aria-disabled', atual() === 0); $('.vai').setAttribute('aria-disabled', atual() === potes.length - 1);
};
let alvo = null;
const andar = n => {
  alvo = Math.min(potes.length - 1, Math.max(0, (alvo ?? atual()) + n)); const l = potes[alvo];
  fila.scrollTo({ left: l.offsetLeft + l.offsetWidth / 2 - fila.clientWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  setTimeout(() => { alvo = null; }, 600);
};
$('.volta').onclick = () => andar(-1); $('.vai').onclick = () => andar(1);
fila.addEventListener('scroll', setas, { passive: true }); addEventListener('resize', setas); setas();

// Queda dos grãos: a página desce normalmente e o café cai junto com a rolagem
if (document.documentElement.classList.contains('anima')) {
  const N = 67, palco = $('.palco'), tela = $('.palco canvas'), g = tela.getContext('2d'), quadros = [];
  let fim = 1, visto = 0, desenhado = null, rodando = false;
  const parar = () => document.documentElement.classList.remove('anima');
  const meta = () => Math.min(1, Math.max(0, scrollY / fim));
  const pintar = () => {
    const n = Math.round(visto * (N - 1));
    // enquanto carrega, usa o quadro pronto mais próximo
    let q = null; for (let d = 0; d < N && !q; d++) q = quadros[n - d] || quadros[n + d];
    if (!q || q === desenhado) return;
    g.clearRect(0, 0, tela.width, tela.height); g.drawImage(q, 0, 0, tela.width, tela.height); desenhado = q;
  };
  const passo = () => {
    const m = meta(); visto += (m - visto) * .1;
    if (Math.abs(m - visto) < .002) visto = m;
    pintar();
    if (visto !== m) requestAnimationFrame(passo); else rodando = false;
  };
  const andarCena = () => { if (!rodando) { rodando = true; requestAnimationFrame(passo); } };
  // termina de cair quando a bandeja (a 63% da imagem) ainda está bem visível, a 20% do topo da tela
  const medir = () => { const p = palco.getBoundingClientRect(); fim = Math.max(200, p.top + scrollY + p.height * .63 - innerHeight * .2); andarCena(); };
  const carregar = async k => {
    const i = new Image(); i.src = `${RAIZ}img/queda/${String(k).padStart(2, '0')}.webp`;
    await i.decode(); quadros[k] = i; desenhado = null; andarCena();
  };
  addEventListener('scroll', andarCena, { passive: true }); addEventListener('resize', medir); addEventListener('medir', medir); medir(); visto = meta();
  (async () => {
    try { await carregar(Math.round(visto * (N - 1))); } catch { parar(); return; }
    // primeiro um em cada seis, depois os que faltam
    const ordem = [...Array(N).keys()].sort((a, b) => (a % 6 ? 1 : 0) - (b % 6 ? 1 : 0) || a - b).filter(k => !quadros[k]);
    const puxar = async () => { while (ordem.length) await carregar(ordem.shift()).catch(() => {}); };
    await Promise.all([1, 2, 3, 4].map(puxar));
  })();
}
// Aparelho sem 3D: fica a foto dos quatro tamanhos
function semTres() { const h = $('.tres h2'); h.dataset.t = 'comparar'; h.textContent = textos().comparar; $('.tres').classList.add('sem3d'); }
// O 3D só é baixado quando a pessoa chega perto dele
new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return; o.disconnect();
  const s = document.createElement('script'); s.src = `${RAIZ}tres.js?v=19`; s.onerror = semTres; document.head.append(s);
}, { rootMargin: '700px' }).observe($('.tres'));
// A pílula some quando o orçamento já está na tela
new IntersectionObserver(([e]) => $('.pilula').classList.toggle('some', e.isIntersecting)).observe($('.pedido'));

// Começa no idioma escolhido antes ou, na primeira visita, no idioma do aparelho
const achar = x => {
  const l = String(x || '').toLowerCase(), base = l.split('-')[0];
  if (base === 'zh') return /tw|hk|mo|hant/.test(l) ? 'zh-TW' : 'zh-CN';
  const b = { nb: 'no', nn: 'no', tl: 'fil', iw: 'he', in: 'id' }[base] || base;
  return Object.hasOwn(IDIOMAS, b) ? b : null;
};
// Cada idioma tem a sua página (en/, es/...). Buscadores recebem sempre o idioma da própria página
const daPagina = document.documentElement.dataset.idioma, robo = /bot|crawl|spider|slurp|facebookexternalhit/i.test(navigator.userAgent);
const inicio = robo ? daPagina || 'pt' : achar(guarda.ler('ogando-idioma')) || daPagina || (navigator.languages || [navigator.language]).map(achar).find(Boolean) || 'pt';
if (T[inicio]) idioma(inicio, false); else { idioma('pt', false); trocar(inicio, false); }
