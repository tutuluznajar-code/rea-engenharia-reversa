import test from 'node:test';
import assert from 'node:assert/strict';
import w from '../servidor/worker.js';

const env = { MP_TOKEN: 'segredo' }, O = 'https://tutuluznajar-code.github.io';
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const mais = (iso, n) => new Date(Date.parse(`${iso}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
const comMp = async (resposta, f) => { const velho = globalThis.fetch, pedidos = []; globalThis.fetch = async (u, o) => { pedidos.push([u, o]); return Response.json(...resposta); }; try { return [await f(), pedidos]; } finally { globalThis.fetch = velho; } };
const pagar = (b, origem = O) => w.fetch(new Request('https://s/pagar', { method: 'POST', headers: { origin: origem }, body: JSON.stringify(b) }), env);
const ver = (fone = '13911112222') => w.fetch(new Request(`https://s/pagamento/77?fone=${fone}`, { headers: { origin: O } }), env);
const pg = (x) => [{ id: 77, status: 'approved', currency_id: 'BRL', transaction_amount: 19.9, transaction_amount_refunded: 0, date_approved: new Date().toISOString(), external_reference: `topei-13911112222-${hoje}`, ...x }];
const criado = [{ id: 77, status: 'pending', point_of_interaction: { transaction_data: { qr_code: '000201X' } } }, { status: 201 }];

test('cria o Pix com o preço do servidor', async () => {
  const [r, p] = await comMp(criado, () => pagar({ fone: '13911112222', email: 'a@b.co', valor: 0.01, ate: '2099-01-01' }));
  assert.deepEqual(await r.json(), { id: '77', codigo: '000201X', centavos: 1990 });
  const b = JSON.parse(p[0][1].body); assert.equal(b.transaction_amount, 19.9); assert.equal(b.external_reference, `topei-13911112222-${hoje}`);
  assert.equal(r.headers.get('access-control-allow-origin'), O); assert.equal(p[0][1].headers.authorization, 'Bearer segredo');
  const [, q] = await comMp(criado, () => pagar({ fone: '13911112222', email: 'a@b.co', ate: mais(hoje, 3) })); assert.ok(q[0][1].body.includes(mais(hoje, 3)));
});
test('recusa pedido ruim', async () => {
  for (const [b, o, s] of [[{ fone: '1', email: 'a@b.co' }, O, 400], [{ fone: '13911112222', email: 'x' }, O, 400], [null, O, 400], [{ fone: '13911112222', email: 'a@b.co' }, 'https://outro.com', 403]]) {
    const [r, p] = await comMp(criado, () => pagar(b, o)); assert.equal(r.status, s); assert.equal(p.length, 0);
  }
  const [r] = await comMp([{ message: 'segredo interno' }, { status: 401 }], () => pagar({ fone: '13911112222', email: 'a@b.co' })); assert.equal(r.status, 502); assert.ok(!(await r.text()).includes('segredo'));
  assert.equal((await w.fetch(new Request('https://s/pagamento/1'), {})).status, 503);
});
test('só libera pagamento aprovado, do valor certo e da pessoa certa', async () => {
  const e = async (x, f) => { const [r] = await comMp(pg(x), () => ver(f)); return r.json(); };
  assert.deepEqual(await e({}), { estado: 'pago', ate: mais(hoje, 31) });
  assert.deepEqual(await e({ external_reference: `topei-13911112222-${mais(hoje, 4)}` }), { estado: 'pago', ate: mais(hoje, 35) });
  assert.equal((await e({ status: 'pending' })).estado, 'esperando');
  for (const x of [{ status: 'cancelled' }, { status: 'refunded' }, { status: 'rejected' }, { transaction_amount: 1 }, { transaction_amount_refunded: 19.9 }, { currency_id: 'ARS' }]) assert.equal((await e(x)).estado, 'cancelado', JSON.stringify(x));
  assert.ok((await e({}, '11999998888')).erro); assert.ok((await e({ external_reference: 'outra-venda' })).erro);
});
