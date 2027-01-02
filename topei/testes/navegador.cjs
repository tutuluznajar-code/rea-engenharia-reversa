// Teste do fluxo inteiro em navegador: node testes/navegador.cjs [pasta-de-fotos]
// Precisa do Playwright. Com jsqr e pngjs no NODE_PATH, também lê o QR Code pela imagem.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const raiz = path.join(__dirname, '..'), fotos = process.argv[2];
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let configTrocada = null;
const mp = { status: 'pending', fora: false, ref: '' };
const servidor = async (q, r) => {
  const w = (await import('../servidor/worker.js')).default, partes = []; for await (const c of q) partes.push(c);
  const velho = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (mp.fora) return Response.json({}, { status: 500 });
    if (o.method === 'POST') { mp.ref = JSON.parse(o.body).external_reference; return Response.json({ id: 55, point_of_interaction: { transaction_data: { qr_code: '00020126PIXDETESTE6304ABCD' } } }, { status: 201 }); }
    return Response.json({ id: 55, status: mp.status, currency_id: 'BRL', transaction_amount: 19.9, date_approved: new Date().toISOString(), external_reference: mp.ref });
  };
  try {
    const x = await w.fetch(new Request(`https://s${q.url.replace('/servidor', '')}`, { method: q.method, headers: { origin: 'https://tutuluznajar-code.github.io' }, ...(partes.length && { body: Buffer.concat(partes) }) }), { MP_TOKEN: 't' });
    r.writeHead(x.status, { 'content-type': 'application/json' }); r.end(await x.text());
  } finally { globalThis.fetch = velho; }
};
const srv = http.createServer((q, r) => {
  if (/^\/servidor\/(pagar|pagamento)/.test(q.url)) return servidor(q, r);
  if (q.url === '/moldura') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<iframe sandbox="allow-scripts allow-same-origin allow-popups" width="700" height="800" src="/"></iframe>'); }
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(raiz, p);
  if (p === '/config.js' && configTrocada) { r.writeHead(200, { 'content-type': TIPO['.js'] }); return r.end(configTrocada); }
  if (!f.startsWith(raiz) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
const ok = (t) => console.log('ok  ', t);

(async () => {
  await new Promise((r) => srv.listen(0, r));
  const U = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), erros = [];
  const contexto = async (o = {}) => {
    const c = await b.newContext({ locale: 'pt-BR', serviceWorkers: 'block', ...o });
    c.setDefaultTimeout(6000);
    await c.route(/wa\.me/, (r) => r.fulfill({ body: 'zap', contentType: 'text/html' }));
    c.on('page', (p) => { p.on('pageerror', (e) => erros.push(String(e))); p.on('console', (m) => m.type() === 'error' && erros.push(m.text())); });
    return c;
  };
  const foto = async (p, n) => { await p.evaluate(() => document.fonts.ready); if (fotos) await p.screenshot({ path: `${fotos}/${n}.png`, fullPage: true }); const l = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(l <= 0, `${n}: passou ${l}px da largura`); };
  const zapDe = async (p, acao) => { const [n] = await Promise.all([p.context().waitForEvent('page'), acao()]); await n.waitForLoadState(); const t = new URL(n.url()); await n.close(); return { texto: t.searchParams.get('text'), fone: t.pathname.slice(1) }; };
  const linkDe = (t) => t.match(/https?:\S+/)[0];

  const celular = { viewport: { width: 375, height: 720 }, hasTouch: true, isMobile: true };
  const A = await contexto(celular), p = await A.newPage();
  await p.goto(U); await p.waitForSelector('.folha'); await foto(p, '01-capa');
  const d = await (await contexto({ viewport: { width: 1280, height: 800 } })).newPage(); await d.goto(U); await d.waitForSelector('.folha'); await foto(d, '02-capa-larga');
  await d.click('text=Pintura'); assert.match(await d.textContent('.folha'), /32 m² × R\$ 28,00/); ok('capa monta a folha ao vivo');

  await p.click('text=Entrar no app'); await p.waitForSelector('#fala'); await foto(p, '03-vazio');
  await p.click('text=Montar orçamento'); assert.match(await p.textContent('#aviso'), /serviço e o preço/);
  await p.fill('#fala', 'Pra dona Marta (11) 91234-5678 trocar três tomadas a 45 cada, instalar chuveiro 120, opcional: trocar disjuntor 90, prazo 1 dia, sinal 50%, garantia 90 dias <img src=x onerror=alert(1)> 10');
  await p.click('text=Montar orçamento'); await p.waitForSelector('.item:nth-child(3)');
  assert.equal(await p.inputValue('#cliente'), 'Dona Marta'); assert.equal(await p.inputValue('#p0'), '45,00'); assert.ok(await p.isChecked('#o2'));
  assert.match(await p.textContent('.barra'), /R\$ 255,00/); await foto(p, '04-editor'); ok('texto vira orçamento');

  await p.click('.item:nth-child(2) summary'); await p.fill('#p1', 'abc'); await p.click('text=Mandar pro cliente'); assert.match(await p.textContent('#aviso'), /Falta o preço/);
  await p.fill('#p1', '120,50'); await p.click('text=Mandar pro cliente'); await p.waitForSelector('#nome');
  await p.click('text=Salvar e continuar'); assert.match(await p.textContent('#nome-e'), /Escreva/);
  for (const [k, v] of Object.entries({ nome: 'José da Silva Elétrica', fone: '11 98765-4321', pixChave: '529.982.247-24' })) await p.fill(`#${k}`, v);
  await p.click('text=Salvar e continuar'); assert.match(await p.textContent('#pixChave-e'), /não parece certa/);
  await p.fill('#pixChave', '13974237400'); assert.match(await p.textContent('main'), /Entendi como celular/);
  await p.fill('#pixChave', '529.982.247-25'); assert.match(await p.textContent('main'), /Entendi como CPF/); await foto(p, '05-dados'); await p.click('text=Salvar e continuar');
  await p.waitForSelector('.barra'); await p.reload(); await p.waitForSelector('.barra'); assert.equal(await p.inputValue('#p1'), '120,50'); ok('validações e rascunho guardado');

  await p.click('text=Mandar pro cliente'); await p.waitForSelector('dialog');
  const env = await zapDe(p, () => p.click('dialog >> text=Abrir o WhatsApp'));
  assert.equal(env.fone, '5511912345678'); const link = linkDe(env.texto); assert.ok(link.startsWith(U)); console.log('     link:', link.length, 'caracteres');
  await p.click('.fechar'); await foto(p, '06-enviado'); ok('envio pelo WhatsApp');

  const C = await contexto(celular), c = await C.newPage();
  await c.goto(link); await c.waitForSelector('.folha'); await foto(c, '07-cliente'); assert.equal(await c.$('img'), null);
  await c.check('#extra-2'); assert.match(await c.textContent('.topar'), /345,50/);
  await c.click('.topar'); assert.match(await c.textContent('.erro'), /nome/);
  await c.fill('#nome', 'Marta Lima'); const resp = await zapDe(c, () => c.click('.topar')); assert.equal(resp.fone, '5511987654321');
  await c.waitForSelector('.qr'); assert.match(await c.textContent('.pix'), /172,75/); await foto(c, '08-topou');
  try {
    const { PNG } = require('pngjs'), jsQR = require('jsqr'); const g = PNG.sync.read(await c.locator('.qr').screenshot({ scale: 'device' }));
    const q = jsQR(new Uint8ClampedArray(g.data), g.width, g.height); assert.match(q.data, /^000201.*5406172\.755802BR5922Jose da Silva Eletrica6006BRASIL.*6304[0-9A-F]{4}$/); ok('QR do Pix lido pela imagem');
  } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  await c.reload(); await c.waitForSelector('.qr'); ok('cliente escolhe extra, topa e vê o Pix');
  await c.goto(link.slice(0, -5)); await c.waitForSelector('text=chegou incompleto'); ok('link cortado explica o problema');

  // aceite adulterado, em outro aparelho, e o certo
  const aceite = linkDe(resp.texto);
  await c.goto(aceite); await c.waitForSelector('text=não está neste navegador');
  const falso = await p.evaluate(async (h) => { const L = await import(`${location.origin}/js/link.js`); return L.linkAceite({ ...L.abrirAceite(h), total: 100 }); }, aceite.split('#a-')[1]);
  await p.goto(`${U}#a-${falso}`); await p.waitForSelector('text=valores não batem');
  await p.goto(`${U}#lista`); await p.click('.colar summary'); await p.fill('#resposta', resp.texto); await p.click('text=Registrar resposta');
  await p.waitForSelector('text=Marta Lima topou'); await foto(p, '09-aceito'); ok('aceite conferido contra o valor salvo');
  await p.goto(`${U}#lista`); await p.waitForSelector('.numeros'); await p.goto(aceite); await p.waitForSelector('text=Marta Lima topou');

  await p.click('text=O sinal caiu'); const cob = await zapDe(p, () => p.click('text=/^Cobrar R/')); await c.goto(linkDe(cob.texto)); await c.waitForSelector('.qr'); assert.match(await c.textContent('.pix'), /172,75/); await foto(c, '10-cobranca');
  await p.click('text=Recebi tudo'); const rec = await zapDe(p, () => p.click('text=Mandar recibo')); assert.match(rec.texto, /345,50[\s\S]*disjuntor/i); ok('sinal, cobrança do resto e recibo');

  // sumidos, apagar, duplicar, backup
  await p.click('text=Mais opções'); await p.click('text=Duplicar'); await p.waitForSelector('.barra'); await p.click('text=Mandar pro cliente'); await p.waitForSelector('dialog');
  await p.evaluate(() => { const k = 'topei:1', x = JSON.parse(localStorage[k]); x.orcamentos[0].enviadoEm -= 3 * 864e5; localStorage[k] = JSON.stringify(x); });
  await p.goto(`${U}#lista`); await p.reload(); await p.waitForSelector('.chamar'); await foto(p, '11-lista');
  await zapDe(p, () => p.click('.chamar .bt')); await p.waitForSelector('.chamar', { state: 'detached' }); ok('cliente sumido volta para a lista');
  await p.goto(`${U}#dados`); await p.click('text=Para não perder'); await p.waitForSelector('text=Baixar backup');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Baixar backup')]); const arq = await dl.path();
  await c.goto(`${U}#dados`); await c.click('text=Para não perder'); await c.click('text=Restaurar um backup'); await c.setInputFiles('#arquivo', { name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(arq) });
  await c.click('dialog .bt:text-is("Restaurar")'); await c.waitForSelector('.tira'); assert.equal(await c.locator('.tira').count(), 2); ok('backup e restauração');
  await c.locator('.tira').first().click(); await c.click('text=Mais opções'); await c.click('text=Ver como o cliente vê'); await c.waitForSelector('.faixa'); await c.fill('#nome', 'x y'); await c.click('.topar'); await c.click('text=Voltar'); await c.waitForSelector('.painel');
  await c.click('text=Mais opções'); await c.click('.painel .perigo'); await c.click('dialog .bt:text-is("Apagar")'); await c.waitForSelector('.lista'); assert.equal(await c.locator('.tira').count(), 1); ok('prévia e apagar');

  // plano pago
  await d.goto(`${U}dono.html`); await d.waitForSelector('#criar'); await foto(d, '12-dono-sem-chave'); await d.click('#criar'); await d.waitForSelector('#pronta'); const par = await d.evaluate(() => JSON.parse(localStorage['topei:dono']));
  await d.evaluate(() => { window.guardada = `CHAVE SECRETA: ${localStorage['topei:dono']}`; }); await d.fill('#volta', await d.evaluate(() => window.guardada)); await d.click('#restaurar'); await d.waitForSelector('text=Chave restaurada');
  assert.equal(await d.evaluate(() => JSON.parse(localStorage['topei:dono']).publica), par.publica); ok('painel do dono cria e restaura a chave');
  configTrocada = fs.readFileSync(`${raiz}/config.js`, 'utf8').replace(/chavePublica: '.*?'/, `chavePublica: '${par.publica}'`).replace('gratisPorMes: 5', 'gratisPorMes: 2')
    .replace(/dono: \{.*\}/, "dono: { nome: 'Dono', whatsapp: '11955554444', cidade: 'Recife', pixTipo: 'email', pixChave: 'a@b.co' }");
  await p.goto(`${U}#lista`); await p.reload(); await p.locator('.tira').first().click(); await p.click('text=Mais opções'); await p.click('text=Duplicar'); await p.waitForSelector('.barra'); await p.click('text=Mandar pro cliente');
  await p.waitForSelector('.pix'); assert.match(await p.textContent('main'), /19,90/); await foto(p, '13-pro');
  const comp = await zapDe(p, () => p.click('text=Enviar comprovante')); assert.equal(comp.fone, '5511955554444');
  // o dono toca no link da mensagem, libera e devolve outro link
  const D = d.context(); await d.close(); const e = await D.newPage(); await e.setViewportSize({ width: 375, height: 720 });
  const ld = comp.texto.match(/https?:\S+dono\S+/)[0]; await e.goto(ld); assert.equal(await e.inputValue('#fone'), '11 98765-4321'); await foto(e, '12-dono');
  await e.click('#emitir'); await e.waitForSelector('#saida'); await foto(e, '12-dono-liberado'); const lib = await zapDe(e, () => e.click('#mandar')); assert.equal(lib.fone, '5511987654321');
  const um = await e.textContent('#ate'); await e.fill('#fone', '11987654321'); await e.click('#emitir'); await e.waitForSelector('#saida'); assert.notEqual(await e.textContent('#ate'), um);
  await p.click('.colar summary'); await p.fill('#licenca', 'errado'); await p.click('text=/^Liberar$/'); assert.match(await p.textContent('#aviso'), /não é válida/);
  await p.goto(linkDe(lib.texto)); await p.waitForSelector('text=Pro liberado');
  await c.goto(linkDe(lib.texto).slice(0, -3)); await c.waitForSelector('text=Não deu para liberar');
  await c.goto(`${U}#dados`); await c.fill('#fone', '11900000000'); await c.click('text=/^Salvar$/'); await c.goto(linkDe(lib.texto)); await c.reload(); await c.waitForSelector('text=é para o WhatsApp');
  await p.click('.comeco .bt'); await p.goto(`${U}#lista`); await p.fill('#fala', 'pia 90'); await p.click('text=Montar orçamento'); await p.fill('#cliente', 'Ana'); await p.click('text=Mandar pro cliente'); await p.waitForSelector('dialog'); ok('limite grátis, comprovante e liberação por link');


  // cobrança automática, com o servidor de verdade e um Mercado Pago de mentira
  const A2 = await contexto(celular), a2 = await A2.newPage(); const manual = configTrocada;
  configTrocada = manual.replace("servidor: ''", `servidor: '${U}servidor/'`).replace('gratisPorMes: 2', 'gratisPorMes: 0');
  await a2.goto(`${U}#lista`); await a2.fill('#fala', 'Pra Ana pia 90'); await a2.click('text=Montar orçamento'); await a2.click('text=Mandar pro cliente');
  for (const [k, v] of Object.entries({ nome: 'Zé', fone: '11987654321', pixChave: '529.982.247-25' })) await a2.fill(`#${k}`, v);
  await a2.click('text=Salvar e continuar'); await a2.click('text=Mandar pro cliente'); await a2.click('text=Gerar Pix'); assert.match(await a2.textContent('#email-e'), /e-mail/);
  await a2.fill('#email', 'ze@b.co'); mp.fora = true; await a2.click('text=Gerar Pix'); await a2.waitForSelector('text=não gerou o Pix'); mp.fora = false;
  await a2.click('text=Gerar Pix'); await a2.waitForSelector('.qr'); await foto(a2, '17-esperando'); await a2.waitForTimeout(3500); assert.equal(await a2.locator('text=Pro liberado').count(), 0);
  await a2.goto(`${U}#lista`); await a2.reload(); await a2.locator('.tira').first().click(); await a2.click('text=Mandar pro cliente'); await a2.waitForSelector('.qr'); ok('sem pagar, o Pro não liga');
  mp.status = 'approved'; await a2.waitForSelector('text=Pro liberado'); await a2.click('text=Voltar ao orçamento'); await a2.click('text=Mandar pro cliente'); await a2.waitForSelector('dialog'); ok('Pix confirmado liga o Pro sozinho');
  configTrocada = manual;

  // dentro de moldura sem permissão de formulário
  const M = await contexto(), mf = await M.newPage(); await mf.goto(`${U}moldura`); const m = mf.frames()[1];
  await m.click('text=Fazer o meu'); await m.click('text=Mandar pro cliente');
  for (const [k, v] of Object.entries({ nome: 'Zé', fone: '11987654321', pixChave: 'a@b.co' })) await m.fill(`#${k}`, v);
  await m.press('#pixChave', 'Enter'); await m.click('text=Mandar pro cliente');
  assert.match(await m.getAttribute('dialog a.bt', 'href'), /tutuluznajar-code\.github\.io/); await m.click('dialog >> text=Ver como'); await m.waitForSelector('.faixa'); ok('funciona dentro de moldura');

  // vencido, offline e largura mínima
  const V = await contexto({ viewport: { width: 320, height: 640 } }), v = await V.newPage();
  await v.clock.setFixedTime(Date.now() + 40 * 864e5); await v.goto(link); await v.waitForSelector('text=valia até'); await foto(v, '14-vencido');
  await v.goto(U); await v.waitForSelector('.folha'); await foto(v, '15-capa-320'); ok('orçamento vencido e tela de 320px');
  const O = await contexto({ serviceWorkers: 'allow' }), o = await O.newPage(); await o.goto(U); await o.evaluate(() => navigator.serviceWorker.ready); await o.reload(); await O.setOffline(true);
  await o.goto(`${U}#lista`); await o.reload(); await o.waitForSelector('#fala'); ok('abre sem internet');

  assert.deepEqual(erros.filter((e) => !/ERR_INTERNET_DISCONNECTED|status of 502|allow-scripts and allow-same-origin/.test(e)), []); ok('nenhum erro no console');
  await b.close(); srv.close();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
