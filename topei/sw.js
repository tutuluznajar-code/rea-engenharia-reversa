// Rede primeiro; sem sinal, usa a última cópia.
const CACHE = 'topei-1';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'config.js', 'manifest.webmanifest', 'fontes/archivo.woff2', 'icones/icone-192.png', 'vendor/qrcode.js', 'vendor/fflate.js',
  ...['inicio', 'ui', 'app', 'capa', 'cliente', 'folha', 'dados', 'leitor', 'dinheiro', 'conta', 'pix', 'link', 'licenca'].map((n) => `js/${n}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('topei-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
