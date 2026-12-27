const C = window.OGANDO || {}, T = window.TEXTOS, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const guarda = { ler(k) { try { return localStorage.getItem(k); } catch { return null; } }, por(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const ITENS = { p300: '300 g', p750: '750 g', p1: '1 kg', p2: '2 kg', band: 0, cusp: 0 };
const pedido = Object.fromEntries(Object.keys(ITENS).map(k => [k, 0]));
let t = T.pt;
const nome = k => ITENS[k] ? `${t.pote} ${ITENS[k]}` : k === 'band' ? t.band1 : t.cusp;
const total = () => Object.values(pedido).reduce((a, b) => a + b, 0);
const mensagem = () => total() ? `${t.ola}\n${Object.keys(ITENS).filter(k => pedido[k]).map(k => `${pedido[k]} × ${nome(k)}`).join('\n')}` : t.vazio;

// Controle de quantidade: menos, número, mais (zero = fora do orçamento)
function montar(caixa) {
  const k = caixa.dataset.item;
  caixa.innerHTML = '<span class="rotulo" aria-hidden="true"></span><span class="conta"><button type="button" class="menos">−</button><input type="number" min="0" max="99999" inputmode="numeric"><button type="button" class="mais">+</button></span>';
  const campo = caixa.querySelector('input');
  const por = n => { pedido[k] = Math.min(99999, Math.max(0, Math.floor(+n || 0))); atualizar(); };
  caixa.querySelector('.menos').onclick = () => por(pedido[k] - 1);
  caixa.querySelector('.mais').onclick = () => por(pedido[k] + 1);
  campo.onchange = () => por(campo.value);
}
function atualizar() {
  const lista = $('#lista');
  const tem = Object.keys(ITENS).filter(k => pedido[k]);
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
    const k = c.dataset.item, n = pedido[k];
    c.classList.toggle('tem', n > 0);
    c.querySelector('.rotulo').textContent = t.qtd;
    c.querySelector('.menos').setAttribute('aria-disabled', !n);
    c.querySelector('.menos').setAttribute('aria-label', `${t.menos}: ${nome(k)}`);
    c.querySelector('.mais').setAttribute('aria-label', `${t.mais}: ${nome(k)}`);
    const i = c.querySelector('input'); i.value = n; i.setAttribute('aria-label', `${t.qtd}: ${nome(k)}`);
  });
  $('#texto').textContent = tem.length ? '' : t.vz;
  const p = $('.pilula'); p.hidden = !tem.length; p.textContent = `${t.pil} (${total()})`;
  const m = mensagem(), a = $('#enviar');
  const z = $('#fale');
  z.href = C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(t.oi)}` : '#pedido';
  if (C.whatsapp || C.email) {
    a.hidden = false; a.textContent = C.whatsapp ? t.wpp : t.porMail;
    a.href = C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(m)}`
      : `mailto:${C.email}?subject=${encodeURIComponent(t.assunto)}&body=${encodeURIComponent(m)}`;
  }
}
function idioma(l) {
  t = T[l]; document.documentElement.lang = t.lang; document.title = t.title;
  $$('[data-t]').forEach(e => { e.textContent = t[e.dataset.t]; });
  $$('[data-ta]').forEach(e => e.setAttribute('aria-label', t[e.dataset.ta]));
  $$('[data-alt]').forEach(e => { e.alt = t[e.dataset.alt]; });
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
  $$('.estado').forEach(e => { e.textContent = ''; });
  // cada palavra acende conforme a leitura avança
  const ps = t.tese.split(' ');
  $('#tese').replaceChildren(...ps.flatMap((p, i) => { const s = document.createElement('span'); s.textContent = p; s.style.setProperty('--i', i / ps.length); return [s, ' ']; }));
  guarda.por('ogando-idioma', l); atualizar();
}
$$('.passo').forEach(montar);
$$('[data-lang]').forEach(b => b.addEventListener('click', () => idioma(b.dataset.lang)));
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

// Chuva de grãos: toca uma vez e termina na foto parada
const v = $('.palco video');
if (matchMedia('(prefers-reduced-motion: reduce)').matches) v.remove();
else {
  const fim = () => v.classList.remove('toca');
  v.addEventListener('playing', () => v.classList.add('toca'));
  v.addEventListener('ended', fim); v.addEventListener('error', fim);
  v.play().catch(fim);
}
// A pílula some quando o orçamento já está na tela
new IntersectionObserver(([e]) => $('.pilula').classList.toggle('some', e.isIntersecting)).observe($('.pedido'));

const pref = guarda.ler('ogando-idioma') || (navigator.language || 'pt').slice(0, 2);
idioma(T[pref] ? pref : 'pt');
