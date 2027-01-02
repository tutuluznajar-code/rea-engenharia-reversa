// Gera os PNG do ícone: node testes/icones.cjs
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const r = path.join(__dirname, '..'), b = await chromium.launch(), f = fs.readFileSync(`${r}/fontes/archivo.woff2`).toString('base64');
  for (const s of [192, 512]) {
    const p = await b.newPage({ viewport: { width: s, height: s } });
    await p.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${f});font-weight:100 900;font-stretch:62% 125%}body{margin:0;background:#1f3a93;height:100vh;display:grid;place-items:center}div{font:900 ${s * .5}px/1 A;font-stretch:80%;color:#16245c;background:#ffe26a;width:${s * .56}px;height:${s * .6}px;display:grid;place-items:center;transform:rotate(-6deg);box-shadow:${s * .035}px ${s * .035}px 0 #ffb9cf}</style><div>T</div>`);
    await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${r}/icones/icone-${s}.png` });
  }
  await b.close();
})();
