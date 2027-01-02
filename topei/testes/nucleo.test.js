import test from 'node:test';
import assert from 'node:assert/strict';
import { lerDinheiro, reais, lerQtd } from '../js/dinheiro.js';
import { somar } from '../js/conta.js';
import { lerPedido, numerosPorExtenso } from '../js/leitor.js';
import { crc16, pixCopiaCola, normalizarChave, cpfValido, cnpjValido } from '../js/pix.js';
import * as L from '../js/link.js';
import { novoPar, emitir, conferir, paraLink, acharLicenca, foneDaLicenca } from '../js/licenca.js';

const itens = (t) => lerPedido(t).itens.map((i) => [i.d, i.q, i.u, i.p, i.o]);

test('dinheiro', () => {
  for (const [a, b] of [['45', 4500], ['1.200,50', 120050], ['1200.5', 120050], ['R$ 0,99', 99], ['1.200', 120000], ['abc', null], ['', null], ['1,234', null], ['99999999', null]]) assert.equal(lerDinheiro(a), b, a);
  assert.equal(reais(120050), 'R$ 1.200,50');
  assert.equal(lerQtd('2,5'), 2.5); assert.equal(lerQtd('0'), null); assert.equal(lerQtd('-1'), null);
});

test('números por extenso', () => {
  for (const [a, b] of [
    ['cento e vinte', '120'], ['dois mil e quinhentos reais', '2500 reais'], ['mil e duzentos', '1200'], ['2 mil', '2000'], ['1,5 mil', '1500'],
    ['trocar três tomadas', 'trocar 3 tomadas'], ['uma tomada', 'uma tomada'], ['trinta e cinco e vinte', '35 e 20'], ['2 mil e 500', '2500'],
    ['quinze e dois', '15 e 2'], ['cem reais', '100 reais'], ['10 mil e 50', '10050'], ['mil', '1000'], ['1.200 reais', '1.200 reais'], ['12 e 30', '12 e 30'], ['vinte e um mil', '21000'],
  ]) assert.equal(numerosPorExtenso(a), b, a);
});

test('pedido completo', () => {
  const r = lerPedido('Pra dona Marta Lima (11) 98765-4321 trocar 3 tomadas 45 cada, instalar chuveiro 220 volts 120, pintar a sala 12,5 m2 a 35 o metro, opcional: limpeza depois da obra 80 reais. Prazo 3 dias, sinal de 50%, garantia de 90 dias, válido por 10 dias, material por conta da cliente');
  assert.equal(r.cliente, 'Dona Marta Lima'); assert.equal(r.fone, '11987654321');
  assert.deepEqual(r.itens.map((i) => [i.d, i.q, i.u, i.p, i.o]), [
    ['Trocar tomadas', 3, 'un', 4500, false], ['Instalar chuveiro 220 volts', 1, 'un', 12000, false],
    ['Pintar a sala', 12.5, 'm²', 3500, false], ['Limpeza depois da obra', 1, 'un', 8000, true]]);
  assert.equal(r.prazo, '3 dias'); assert.deepEqual(r.sinal, { t: 'p', n: 50 }); assert.equal(r.garantia, '90 dias');
  assert.equal(r.validade, 10); assert.equal(r.obs, 'Material por conta da cliente');
});

test('itens falados de vários jeitos', () => {
  const casos = {
    'trocar três tomadas a quarenta e cinco reais cada': [['Trocar tomadas', 3, 'un', 4500, false]],
    'pintura por mil e duzentos reais': [['Pintura', 1, 'un', 120000, false]],
    '3 tomadas 150': [['3 tomadas', 1, 'un', 15000, false]],
    '3 diárias de 250': [['Diária', 3, 'diária', 25000, false]],
    'limpar sala 302 a 90 cada': [['Limpar sala 302', 1, 'un', 9000, false]],
    'trocar tomada 45 e instalar ventilador 120': [['Trocar tomada', 1, 'un', 4500, false], ['Instalar ventilador', 1, 'un', 12000, false]],
    'montar guarda-roupa R$ 1.250,50': [['Montar guarda-roupa', 1, 'un', 125050, false]],
    'revisar quadro de luz': [['Revisar quadro de luz', 1, 'un', null, false]],
    'chuveiro 5500w 90 reais e 50 centavos': [['Chuveiro 5500w', 1, 'un', 9050, false]],
    'bolo de chocolate 2 kg 180': [['Bolo de chocolate 2 kg', 1, 'un', 18000, false]],
    '100 salgados a 1,20 cada': [['Salgados', 100, 'un', 120, false]],
    'pintar a entrada 300': [['Pintar a entrada', 1, 'un', 30000, false]],
    'passar 20 metros de fio a 8 reais o metro': [['Passar fio', 20, 'm', 800, false]],
  };
  for (const [t, e] of Object.entries(casos)) assert.deepEqual(itens(t), e, t);
  assert.deepEqual(lerPedido('desconto de 10%, entrada 200 reais'), { ...lerPedido(''), desconto: { t: 'p', n: 10 }, sinal: { t: 'v', n: 20000 } });
  assert.equal(lerPedido('para joão da silva\npia 90').cliente, 'João da Silva');
});

test('leitor não quebra com lixo', () => {
  const pal = ['3', '45', 'cada', 'R$', '%', ',', '.', ';', 'e', 'mil', 'cento', 'pra', 'Ana', 'sinal', 'opcional', 'm2', 'a', 'de', '\n', 'desconto', '1.200,50', '🙂', '(', 'garantia', 'prazo', 'dias'];
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const t = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => pal[Math.floor(rnd() * pal.length)]).join(rnd() > 0.2 ? ' ' : '');
    for (const x of lerPedido(t).itens) { assert.ok(x.d && x.q > 0 && Number.isFinite(x.q)); assert.ok(x.p === null || Number.isInteger(x.p), t); }
  }
});

test('contas', () => {
  const o = { itens: [{ q: 3, p: 4500 }, { q: 12.5, p: 3333 }, { q: 1, p: 8000, o: true }], desconto: { t: 'p', n: 10 }, sinal: { t: 'p', n: 50 } };
  assert.deepEqual(somar(o), { subtotal: 55163, desconto: 5516, total: 49647, sinal: 24824, resto: 24823 });
  assert.equal(somar(o, [2]).subtotal, 63163);
  assert.equal(somar({ ...o, desconto: { t: 'v', n: 9999999 } }).total, 0);
});

test('pix', () => {
  assert.equal(crc16('123456789'), '29B1');
  // Exemplo do manual do Banco Central
  const ex = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  assert.equal(crc16(ex), '1D3D');
  assert.equal(pixCopiaCola({ tipo: 'aleatoria', chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'Brasília', centavos: 1005, id: 'ab-1' }).slice(0, -4),
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000520400005303986540510.055802BR5913Fulano de Tal6008Brasilia62070503ab16304');
  assert.ok(cpfValido('529.982.247-25')); assert.ok(!cpfValido('52998224724')); assert.ok(!cpfValido('11111111111'));
  assert.ok(cnpjValido('11.222.333/0001-81')); assert.ok(cnpjValido('12.ABC.345/01DE-35')); assert.ok(!cnpjValido('12ABC34501DE36'));
  assert.equal(normalizarChave('celular', '(11) 98765-4321'), '+5511987654321'); assert.equal(normalizarChave('celular', '123'), null); assert.equal(normalizarChave('celular', '52998224724'), null);
  assert.throws(() => pixCopiaCola({ tipo: 'cpf', chave: '1', centavos: 1 }));
});

const perfil = { nome: 'José Elétrica', fone: '11987654321', oficio: 'Eletricista', cidade: 'São Paulo', pixTipo: 'cpf', pixChave: '529.982.247-25' };
const orc = { id: 'abc12345', n: 3, cliente: 'Dona Marta 🙂', itens: [{ d: 'Trocar tomadas', q: 3, u: 'un', p: 4500, o: false }, { d: 'Limpeza', q: 1, u: 'un', p: 8000, o: true }], desconto: null, sinal: { t: 'p', n: 50 }, prazo: '3 dias', garantia: '', obs: 'Açaí', vence: '2027-02-01', criado: '2027-01-02T10:00:00Z' };

test('links vão e voltam', () => {
  const s = L.linkOrcamento(orc, perfil), a = L.abrirOrcamento(s);
  assert.match(s, /^[A-Za-z0-9.-]+$/);
  assert.deepEqual(a.itens, orc.itens); assert.deepEqual(a.perfil, perfil); assert.equal(a.cliente, orc.cliente); assert.deepEqual(a.sinal, orc.sinal);
  for (const ruim of [s.slice(0, -1), s.slice(0, 40), s.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')), '', '<script>', L.empacotar({ a: 1 }), L.empacotar([1, 'abc12345', 1, null, '', [[]]])]) assert.throws(() => L.abrirOrcamento(ruim));
  const ac = { id: 'abc12345', versao: a.versao, nome: 'Marta', em: 1767350000000, extras: [1], total: 21500 };
  assert.deepEqual(L.abrirAceite(L.linkAceite(ac)), ac);
  assert.equal(L.abrirCobranca(L.linkCobranca({ ...orc, perfil, centavos: 500, motivo: 'Restante' })).centavos, 500);
});

test('licença assinada', async () => {
  const k = await novoPar(), outro = await novoPar();
  const l = await emitir(k.privada, '11987654321', '2027-02-02');
  assert.equal(await conferir(k.publica, l, '11987654321'), '2027-02-02');
  assert.equal(acharLicenca(`Toque: https://x.y/#l-${paraLink(l)}`), l); assert.equal(acharLicenca(` ${l} `), l); assert.equal(foneDaLicenca(l), '11987654321');
  assert.equal(await conferir(k.publica, l, '11900000000'), null);
  assert.equal(await conferir(outro.publica, l, '11987654321'), null);
  assert.equal(await conferir(k.publica, 'lixo', '11987654321'), null);
});
