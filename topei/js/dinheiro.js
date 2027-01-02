// Dinheiro é sempre inteiro em centavos.
export const MAX_CENTAVOS = 99_999_999;

export function lerDinheiro(txt) {
  let s = String(txt ?? '').replace(/R\$|\s/gi, '');
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+([.,]\d{1,2})?$/.test(s)) s = s.replace(',', '.');
  else return null;
  const [r, c = ''] = s.split('.');
  const v = Number(r) * 100 + Number(c.padEnd(2, '0'));
  return v <= MAX_CENTAVOS ? v : null;
}

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = (c) => fmt.format((c || 0) / 100).replace(/\u00a0/g, ' ');
export const semCifra = (c) => (c == null ? '' : reais(c).replace('R$ ', ''));

export function lerQtd(txt) {
  const s = String(txt ?? '').trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(s)) return null;
  return Number(s) || null;
}
export const qtdTexto = (q) => String(q).replace('.', ',');
