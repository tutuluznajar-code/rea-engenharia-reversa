// Painel do dono: confere o pagamento no banco, toca em liberar, manda o link.
import { h, avisar, confirmar, copiar, dia, hojeIso } from './ui.js';
import { novoPar, emitir, conferir, paraLink } from './licenca.js';
import { foneBr } from './pix.js';
import { zap } from './link.js';
import { config } from '../config.js';

const $ = (i) => document.getElementById(i);
const CHAVE = 'topei:dono', GENTE = 'topei:assinantes';
const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let par = ler(CHAVE, null);
const gente = ler(GENTE, {}); // telefone: data final
const bonito = (f) => f.replace(/^(..)(.+)(....)$/, '$1 $2-$3');

function pintar() {
  const certa = par?.publica === config.chavePublica;
  $('estado').textContent = !par ? 'Nenhuma chave neste navegador' : certa ? 'Tudo certo' : 'Diferente da que está configurada no app';
  $('pronta').hidden = !par; $('assina').hidden = !par; $('sem').hidden = !!par; $('chave').open = !par;
  const l = Object.entries(gente).sort((a, b) => a[1].localeCompare(b[1]));
  $('gente').hidden = !l.length;
  $('lista').replaceChildren(...l.map(([f, ate]) => {
    const venceu = ate < hojeIso();
    return h('li', null, h('div.tira', { class: `tira ${venceu ? 'cinza' : 'branca'}` },
      h('span.quem', null, h('b', null, bonito(f)), h('small', null, `${venceu ? 'Venceu em' : 'Vale até'} ${dia(ate)}`)),
      h('a.bt.peq.leve', { href: zap(f, `Oi! Seu Topei Pro ${venceu ? 'venceu' : 'vale até'} ${venceu ? 'em ' : ''}${dia(ate)}. Para renovar, pague pelo app: ${config.endereco}#pro`), target: '_blank', rel: 'noopener' }, 'Cobrar')));
  }));
}
const guardar = (p) => { par = p; if (!gravar(CHAVE, p)) avisar('Não deu para salvar aqui. Copie a parte secreta agora.'); pintar(); };

async function liberar() {
  const f = foneBr($('fone').value), m = Number($('meses').value);
  if (!f) { avisar('Confira o WhatsApp, com DDD.'); return $('fone').focus(); }
  if (par.publica !== config.chavePublica) return avisar('Esta chave não é a que está no app. Restaure a parte secreta certa.');
  // Quem renova antes do fim não perde os dias que sobraram
  const inicio = gente[f] > hojeIso() ? gente[f] : hojeIso(), [a, me, d] = inicio.split('-').map(Number), x = new Date(a, me - 1, d + 31 * m);
  const ate = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const link = `${location.href.split('#')[0].replace(/dono\.html$/, '')}#l-${paraLink(await emitir(par.privada, f, ate))}`;
  gente[f] = ate; gravar(GENTE, gente); pintar();
  $('ate').textContent = `Liberado para ${bonito(f)} até ${dia(ate)}.`;
  $('mandar').href = zap(f, `Seu Topei Pro está liberado até ${dia(ate)}. Toque aqui para ativar:\n${link}`);
  $('saida').hidden = false; $('emitir').hidden = true;
}
function lerEndereco() { const f = foneBr(location.hash.slice(1)); if (f) { $('fone').value = bonito(f); recomecar(); } }
function recomecar() { $('saida').hidden = true; $('emitir').hidden = false; }

$('emitir').onclick = async () => { $('emitir').disabled = true; try { await liberar(); } finally { $('emitir').disabled = false; } };
$('fone').oninput = recomecar; $('meses').onchange = recomecar;
$('criar').onclick = async () => {
  if (par && !(await confirmar('Criar outra chave?', 'Todos os assinantes perdem o acesso quando a chave nova entrar no app.', 'Criar outra'))) return;
  guardar(await novoPar()); $('chave').open = true; avisar('Chave criada. Copie as duas partes.');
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
addEventListener('hashchange', lerEndereco);
pintar(); lerEndereco();
