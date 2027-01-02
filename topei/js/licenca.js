// Licença Pro: um texto assinado pelo dono do app, conferido sem servidor.
import { paraB64, deB64 } from './link.js';
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
const ASS = { name: 'ECDSA', hash: 'SHA-256' };
const bytes = (s) => new TextEncoder().encode(s);

export async function novoPar() {
  const par = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  return {
    publica: paraB64(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))),
    privada: paraB64(new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey))),
  };
}
export async function emitir(privada, fone, ate) {
  const k = await crypto.subtle.importKey('pkcs8', deB64(privada), ALG, false, ['sign']);
  const corpo = paraB64(bytes(JSON.stringify([fone, ate])));
  return `${corpo}*${paraB64(new Uint8Array(await crypto.subtle.sign(ASS, k, bytes(corpo))))}`;
}
// Devolve a data final (AAAA-MM-DD) ou null
export async function conferir(publica, licenca, fone) {
  try {
    const [corpo, ass] = String(licenca).trim().split('*');
    const k = await crypto.subtle.importKey('raw', deB64(publica), ALG, false, ['verify']);
    if (!(await crypto.subtle.verify(ASS, k, deB64(ass), bytes(corpo)))) return null;
    const [f, ate] = JSON.parse(new TextDecoder().decode(deB64(corpo)));
    return f === fone && /^\d{4}-\d{2}-\d{2}$/.test(ate) ? ate : null;
  } catch { return null; }
}
