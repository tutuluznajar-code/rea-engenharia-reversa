// Todo texto entra por textContent: nada vindo de link vira HTML.
export function h(tag, props, ...filhos) {
  const [nome, ...cls] = tag.split('.');
  const el = document.createElement(nome || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...filhos.flat(9).filter((f) => f != null && f !== false));
  return el;
}
export const tela = document.getElementById('tela');
export function mostrar(classe, ...filhos) {
  document.body.className = classe;
  tela.replaceChildren(...filhos.flat(9).filter(Boolean));
}

let relogio;
export function avisar(t) {
  const a = document.getElementById('aviso');
  a.textContent = t; a.classList.add('on');
  clearTimeout(relogio); relogio = setTimeout(() => a.classList.remove('on'), 3500);
}

export function janela(titulo, corpo) {
  const d = h('dialog', { 'aria-label': titulo }, h('div.cab', null, h('h2', null, titulo), h('button.fechar', { type: 'button', 'aria-label': 'Fechar', onclick: () => d.close() }, '×')), corpo);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  return d;
}
export function confirmar(titulo, texto, acao) {
  return new Promise((ok) => {
    let r = false;
    const d = janela(titulo, [h('p', null, texto), h('div.botoes', null,
      h('button.bt', { type: 'button', onclick: () => { r = true; d.close(); } }, acao),
      h('button.bt.leve', { type: 'button', onclick: () => d.close() }, 'Voltar'))]);
    d.addEventListener('close', () => ok(r));
  });
}

export async function copiar(texto, dito = 'Copiado') {
  try { await navigator.clipboard.writeText(texto); avisar(dito); return true; } catch { /* tenta do jeito antigo */ }
  const alvo = document.querySelector('dialog[open]') || document.body;
  const t = h('textarea', { value: texto, class: 'fora', readonly: true });
  alvo.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* sem suporte */ }
  t.remove();
  avisar(ok ? dito : 'Não deu para copiar. Segure o texto para selecionar.');
  return ok;
}

export const naMoldura = (() => { try { return window.top !== window; } catch { return true; } })();
export const dia = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export function hojeIso(mais = 0) {
  const d = new Date(); d.setDate(d.getDate() + mais);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function marca(href) { return h('a.marca', { href, 'aria-label': 'Topei' }, 'Topei'); }
