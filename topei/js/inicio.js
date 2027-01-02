// Cada tela só carrega o que usa. O link do cliente precisa abrir até em celular velho.
import { h, mostrar, marca } from './ui.js';

const rotas = [
  [/^o-(.+)$/, () => import('./cliente.js'), 'orcamento'],
  [/^c-(.+)$/, () => import('./cliente.js'), 'cobranca'],
  [/^a-(.+)$/, () => import('./app.js'), 'aceite'],
  [/^l-(.+)$/, () => import('./app.js'), 'liberar'],
  [/^ver-(.+)$/, () => import('./app.js'), 'previa'],
  [/^v-(.+)$/, () => import('./app.js'), 'ver'],
  [/^e-(.+)$/, () => import('./app.js'), 'editar'],
  [/^(lista)$/, () => import('./app.js'), 'lista'],
  [/^(dados)$/, () => import('./app.js'), 'perfil'],
  [/^(pro)$/, () => import('./app.js'), 'pro'],
];
let vez = 0, anterior = null;
async function abrir(rola = true) {
  const minha = ++vez, r = location.hash.slice(1);
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  try {
    const rota = rotas.find(([rx]) => rx.test(r));
    const m = rota ? await rota[1]() : await import('./capa.js');
    if (minha !== vez) return;
    await m[rota ? rota[2] : 'capa'](rota ? r.match(rota[0])[1] : undefined);
  } catch (e) {
    console.error(e);
    mostrar('azul', h('main.vazio', null, marca('#'), h('h1', null, 'Esta página não abriu'),
      h('p', null, 'Recarregue a página. Se continuar, atualize o navegador do celular.'),
      h('button.bt', { type: 'button', onclick: () => location.reload() }, 'Recarregar')));
  }
  if (rola && r !== anterior) scrollTo(0, 0);
  anterior = r;
}
addEventListener('hashchange', () => abrir());
addEventListener('topei:mudou', () => { if (/^(lista|v-.+)$/.test(location.hash.slice(1))) abrir(false); });
abrir();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
