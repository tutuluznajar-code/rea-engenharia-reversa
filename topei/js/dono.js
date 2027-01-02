import { avisar, confirmar, copiar, dia } from './ui.js';
import { novoPar, emitir, conferir } from './licenca.js';
import { foneBr } from './pix.js';
const $ = (i) => document.getElementById(i);
const CHAVE = 'topei:dono';
let par = null;
try { par = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* vazio */ }
const guardar = (p) => { par = p; try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { avisar('Não deu para salvar aqui. Copie a chave secreta agora.'); } pintar(); };
function pintar() {
  $('estado').textContent = par ? 'Chave criada neste navegador.' : 'Você ainda não tem uma chave.';
  $('pronta').hidden = !par; $('emitir').disabled = !par;
  $('criar').textContent = par ? 'Criar outra chave' : 'Criar chave'; $('criar').classList.toggle('leve', !!par);
}
$('criar').onclick = async () => {
  if (par && !(await confirmar('Criar outra chave?', 'Os códigos já emitidos param de valer quando você trocar a chave em config.js.', 'Criar outra'))) return;
  guardar(await novoPar()); avisar('Chave criada. Agora copie as duas partes.');
};
$('cp-pub').onclick = () => copiar(`Chave pública do Topei: ${par.publica}`, 'Parte pública copiada. Essa pode mandar.');
$('cp-priv').onclick = () => copiar(`CHAVE SECRETA DO TOPEI, não mande para ninguém: ${JSON.stringify(par)}`, 'Parte secreta copiada. Guarde e não mande para ninguém.');
$('restaurar').onclick = async () => {
  try {
    const p = JSON.parse($('volta').value.match(/\{[^]*\}/)[0]);
    if (!(await conferir(p.publica, await emitir(p.privada, 'x', '2999-01-01'), 'x'))) throw 0;
    guardar({ publica: p.publica, privada: p.privada }); $('volta').value = ''; avisar('Chave restaurada');
  } catch { avisar('Esse texto não é uma chave do Topei.'); }
};
$('emitir').onclick = async () => {
  const f = foneBr($('fone').value), m = Number($('meses').value);
  if (!f) { avisar('Confira o WhatsApp, com DDD.'); return $('fone').focus(); }
  if (!Number.isInteger(m) || m < 1 || m > 24) { avisar('Use de 1 a 24 meses.'); return $('meses').focus(); }
  const d = new Date(); d.setDate(d.getDate() + 31 * m);
  const ate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  $('codigo').value = await emitir(par.privada, f, ate); $('ate').textContent = `Vale até ${dia(ate)}, só para ${f}.`; $('saida').hidden = false;
};
$('cp-cod').onclick = () => copiar($('codigo').value, 'Código copiado');
pintar();
