// Um orçamento: itens [{d, q, u, p, o}], desconto e sinal {t: 'p' | 'v', n}
// t 'p' = porcentagem inteira, t 'v' = valor em centavos.
export const linha = (i) => Math.round((Math.round(i.q * 1000) * (i.p || 0)) / 1000);

const parte = (regra, base) => {
  if (!regra?.n) return 0;
  const v = regra.t === 'p' ? Math.round((base * regra.n) / 100) : regra.n;
  return Math.min(base, Math.max(0, v));
};

// extras: índices dos itens opcionais escolhidos
export function somar(orc, extras = []) {
  const subtotal = orc.itens.reduce((s, i, n) => s + (!i.o || extras.includes(n) ? linha(i) : 0), 0);
  const desconto = parte(orc.desconto, subtotal);
  const total = subtotal - desconto;
  const sinal = parte(orc.sinal, total);
  return { subtotal, desconto, total, sinal, resto: total - sinal };
}
