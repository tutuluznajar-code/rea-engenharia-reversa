// Pix copia e cola estático (padrão BR Code do Banco Central).
import qrcode from '../vendor/qrcode.js';

const digitos = (s) => String(s || '').replace(/\D/g, '');

export function cpfValido(v) {
  const d = digitos(v);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}

// Aceita também o CNPJ com letras, em uso desde julho de 2026.
export function cnpjValido(v) {
  const c = String(v || '').toUpperCase().replace(/[.\-/\s]/g, '');
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false;
  const dv = (n) => {
    let s = 0, peso = 2;
    for (let i = n - 1; i >= 0; i--) { s += (c.charCodeAt(i) - 48) * peso; peso = peso === 9 ? 2 : peso + 1; }
    const r = s % 11; return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === +c[12] && dv(13) === +c[13];
}

export function foneBr(v) {
  let d = digitos(v);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  // só DDD que existe
  return /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(9\d{8}|[2-5]\d{7})$/.test(d) ? d : null;
}

// Devolve a chave no formato do banco, ou null se estiver errada.
export function normalizarChave(tipo, valor) {
  const v = String(valor || '').trim();
  switch (tipo) {
    case 'cpf': return cpfValido(v) ? digitos(v) : null;
    case 'cnpj': return cnpjValido(v) ? v.toUpperCase().replace(/[.\-/\s]/g, '') : null;
    case 'celular': { const f = foneBr(v); return f && f.length === 11 ? `+55${f}` : null; }
    case 'email': return v.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
    case 'aleatoria': return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : null;
    default: return null;
  }
}

export function crc16(s) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
const ascii = (s, max) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();

export function pixCopiaCola({ tipo, chave, nome, cidade, centavos, id }) {
  const k = normalizarChave(tipo, chave);
  if (!k) throw new Error('Chave Pix inválida');
  if (!Number.isInteger(centavos) || centavos <= 0) throw new Error('Valor inválido');
  const txid = String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const s = campo('00', '01')
    + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', k))
    + campo('52', '0000') + campo('53', '986')
    + campo('54', `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`)
    + campo('58', 'BR') + campo('59', ascii(nome, 25) || 'RECEBEDOR') + campo('60', ascii(cidade, 15) || 'BRASIL')
    + campo('62', campo('05', txid)) + '6304';
  return s + crc16(s);
}

export function qrMatriz(texto) {
  const q = qrcode(0, 'M');
  q.addData(texto); q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
}
