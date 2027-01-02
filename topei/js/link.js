// O orçamento viaja inteiro dentro do link, depois do "#".
// O navegador não manda essa parte para servidor nenhum.
import { deflateSync, inflateSync, strToU8, strFromU8 } from '../vendor/fflate.js';
import { normalizarChave, foneBr } from './pix.js';
import { MAX_CENTAVOS } from './dinheiro.js';

// Resumo de 53 bits para achar link cortado e versão trocada. Não é segurança:
// quem manda no valor é sempre o orçamento salvo no aparelho do prestador.
export function resumo(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// "_" e "~" formatam texto no WhatsApp, por isso usamos "." no lugar.
export const paraB64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '.').replace(/=+$/, ''); };
export const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/\./g, '/')), (c) => c.charCodeAt(0));

export function empacotar(dados) {
  const corpo = paraB64(deflateSync(strToU8(JSON.stringify(dados)), { level: 9 }));
  return corpo + resumo(corpo).slice(-4).padStart(4, '0');
}
export function desempacotar(s) {
  if (typeof s !== 'string' || s.length < 8 || s.length > 16000 || !/^[\w.-]+$/.test(s)) throw new Error('Link incompleto');
  const corpo = s.slice(0, -4);
  if (resumo(corpo).slice(-4).padStart(4, '0') !== s.slice(-4)) throw new Error('Link incompleto');
  return JSON.parse(strFromU8(inflateSync(deB64(corpo), { out: new Uint8Array(200_000) })));
}

const txt = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
const regraP = (r) => (r?.n ? [r.t, r.n] : 0);
const regraD = (a) => (Array.isArray(a) && (a[0] === 'p' || a[0] === 'v') ? { t: a[0], n: int(a[1], a[0] === 'p' ? 100 : MAX_CENTAVOS) } : null);
const perfilP = (p) => [p.nome, p.fone, p.oficio, p.cidade, p.pixTipo, p.pixChave];
const perfilD = (a) => {
  if (!Array.isArray(a)) throw new Error('Link inválido');
  const p = { nome: txt(a[0], 60), fone: foneBr(a[1]), oficio: txt(a[2], 60), cidade: txt(a[3], 40), pixTipo: txt(a[4], 12), pixChave: txt(a[5], 80) };
  if (!p.nome || !p.fone || !normalizarChave(p.pixTipo, p.pixChave)) throw new Error('Link inválido');
  return p;
};
const idOk = (v) => { if (typeof v !== 'string' || !/^[a-z0-9]{6,16}$/.test(v)) throw new Error('Link inválido'); return v; };

export function linkOrcamento(orc, perfil) {
  return empacotar([1, orc.id, orc.n, perfilP(perfil), orc.cliente,
    orc.itens.map((i) => [i.d, i.q, i.u, i.p, i.o ? 1 : 0]),
    regraP(orc.desconto), regraP(orc.sinal), orc.prazo, orc.garantia, orc.obs, orc.vence, orc.criado.slice(0, 10)]);
}
export function abrirOrcamento(s) {
  const a = desempacotar(s);
  if (!Array.isArray(a) || a[0] !== 1 || !Array.isArray(a[5]) || !a[5].length || a[5].length > 40) throw new Error('Link inválido');
  const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  return {
    id: idOk(a[1]), n: int(a[2], 1e6), perfil: perfilD(a[3]), cliente: txt(a[4], 60),
    itens: a[5].map((i) => ({ d: txt(i[0], 120), q: typeof i[1] === 'number' && i[1] > 0 && i[1] < 1e5 ? i[1] : 1, u: txt(i[2], 10), p: int(i[3], MAX_CENTAVOS), o: i[4] === 1 })),
    desconto: regraD(a[6]), sinal: regraD(a[7]), prazo: txt(a[8], 60), garantia: txt(a[9], 60), obs: txt(a[10], 400),
    vence: data(a[11]), criado: data(a[12]), versao: resumo(s),
  };
}

export const linkAceite = (x) => empacotar([1, x.id, x.versao, x.nome, x.em, x.extras, x.total]);
export function abrirAceite(s) {
  const a = desempacotar(s);
  if (!Array.isArray(a) || a[0] !== 1) throw new Error('Link inválido');
  return { id: idOk(a[1]), versao: txt(a[2], 20), nome: txt(a[3], 60), em: int(a[4], 8e15), extras: (Array.isArray(a[5]) ? a[5] : []).filter((n) => Number.isInteger(n) && n >= 0 && n < 40), total: int(a[6], 1e12) };
}

// Cobrança do que falta: [1, id, n, perfil, cliente, centavos, motivo]
export const linkCobranca = (x) => empacotar([1, x.id, x.n, perfilP(x.perfil), x.cliente, x.centavos, x.motivo]);
export function abrirCobranca(s) {
  const a = desempacotar(s);
  if (!Array.isArray(a) || a[0] !== 1) throw new Error('Link inválido');
  const c = { id: idOk(a[1]), n: int(a[2], 1e6), perfil: perfilD(a[3]), cliente: txt(a[4], 60), centavos: int(a[5], 1e10), motivo: txt(a[6], 60) };
  if (!c.centavos) throw new Error('Link inválido');
  return c;
}

export const zap = (fone, texto) => `https://wa.me/${fone ? `55${fone}` : ''}?text=${encodeURIComponent(texto)}`;
