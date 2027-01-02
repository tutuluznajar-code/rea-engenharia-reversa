// Servidor do Topei Pro (Cloudflare Workers). Não guarda nada:
// cria o Pix no Mercado Pago e, quando o app pergunta, confere lá se foi pago.
// Precisa de um segredo: MP_TOKEN, o Access Token de produção do Mercado Pago.
const PRECO = 19.9;
const DIAS = 31;
const ORIGENS = ['https://tutuluznajar-code.github.io'];
const API = 'https://api.mercadopago.com/v1/payments';

const diaBr = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const somar = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ehDia = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

async function criar(req, env) {
  let b; try { b = await req.json(); } catch { b = null; }
  const fone = String(b?.fone ?? ''), email = String(b?.email ?? '').trim();
  if (!/^\d{10,11}$/.test(fone)) return [400, { erro: 'WhatsApp inválido.' }];
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return [400, { erro: 'E-mail inválido.' }];
  // Quem renova até 5 dias antes não perde os dias que faltam
  const hoje = diaBr(new Date()), inicio = ehDia(b.ate) && b.ate > hoje && b.ate <= somar(hoje, 5) ? b.ate : hoje;
  const r = await fetch(API, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.MP_TOKEN}`, 'content-type': 'application/json', 'x-idempotency-key': crypto.randomUUID() },
    body: JSON.stringify({ transaction_amount: PRECO, description: 'Topei Pro, 1 mês', payment_method_id: 'pix', payer: { email }, external_reference: `topei-${fone}-${inicio}` }),
  });
  const p = await r.json().catch(() => null), codigo = p?.point_of_interaction?.transaction_data?.qr_code;
  if (!r.ok || !p?.id || !codigo) {
    console.error('Mercado Pago recusou', r.status, p?.message);
    return [502, { erro: 'O Mercado Pago não gerou o Pix. Tente de novo em alguns minutos.' }];
  }
  return [200, { id: String(p.id), codigo, centavos: Math.round(PRECO * 100) }];
}

async function conferir(id, fone, env) {
  const r = await fetch(`${API}/${id}`, { headers: { authorization: `Bearer ${env.MP_TOKEN}` } });
  if (r.status === 404) return [404, { erro: 'Pagamento não encontrado.' }];
  const p = await r.json().catch(() => null);
  if (!r.ok || !p) return [502, { erro: 'O Mercado Pago não respondeu.' }];
  const ref = String(p.external_reference ?? '').match(/^topei-(\d{10,11})-(\d{4}-\d{2}-\d{2})$/);
  if (!ref || ref[1] !== fone) return [404, { erro: 'Pagamento não encontrado.' }];
  if (p.status === 'approved') {
    if (p.currency_id !== 'BRL' || p.transaction_amount < PRECO || p.transaction_amount_refunded > 0) return [200, { estado: 'cancelado' }];
    const pago = diaBr(new Date(p.date_approved || Date.now()));
    return [200, { estado: 'pago', ate: somar(ref[2] > pago ? ref[2] : pago, DIAS) }];
  }
  return [200, { estado: ['pending', 'in_process', 'authorized'].includes(p.status) ? 'esperando' : 'cancelado' }];
}

export default {
  async fetch(req, env) {
    const origem = req.headers.get('origin'), u = new URL(req.url);
    const cab = { 'cache-control': 'no-store', vary: 'Origin' };
    if (ORIGENS.includes(origem)) Object.assign(cab, { 'access-control-allow-origin': origem, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cab });
    let r = [404, { erro: 'Endereço não existe.' }];
    try {
      const id = u.pathname.match(/^\/pagamento\/(\d{1,20})$/);
      if (u.pathname === '/') r = [200, { topei: 'no ar', token: env.MP_TOKEN ? 'configurado' : 'falta configurar MP_TOKEN' }];
      else if (!env.MP_TOKEN) r = [503, { erro: 'O pagamento ainda não foi configurado.' }];
      else if (u.pathname === '/pagar' && req.method === 'POST') r = ORIGENS.includes(origem) ? await criar(req, env) : [403, { erro: 'Origem não permitida.' }];
      else if (id && req.method === 'GET') r = await conferir(id[1], u.searchParams.get('fone') || '', env);
    } catch (e) { console.error(e); r = [502, { erro: 'O pagamento está fora do ar. Tente de novo em alguns minutos.' }]; }
    return Response.json(r[1], { status: r[0], headers: cab });
  },
};
