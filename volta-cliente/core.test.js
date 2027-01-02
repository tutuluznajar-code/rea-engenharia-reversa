const t = require('node:test'), a = require('node:assert/strict'), C = require('./core.js');
let n = 0; const id = () => 'i' + ++n, H = '2027-01-02';
const co = (clients = [], x = {}) => ({ name: 'Clima', service: 'limpeza', cycle: 6, ticket: 200, rate: 5, limit: 20, fee: 15, window: 30,
  msg1: 'Oi {nome}, {servico} faz {tempo}. {empresa}', msg2: 'De novo, {nome}', clients, log: [], wins: [], ...x });
const cl = x => ({ id: id(), name: 'Ana Lima', phone: '5511987654321', last: '2026-05-01', service: '', value: null, status: 'novo', attempts: 0, contact: null, pause: null, ...x });

t('telefones', () => {
  for (const p of ['(11) 98765-4321', '+55 11 98765-4321', '011987654321', '11 8765-4321']) a.equal(C.normPhone(p), '5511987654321');
  a.equal(C.normPhone('(55) 98765-4321'), '5555987654321'); // 55 também é DDD
  a.equal(C.normPhone('(55) 99876-5432'), '5555998765432');
  a.equal(C.normPhone('98765-4321'), null); a.equal(C.normPhone('1133334444'), '551133334444');
});
t('datas', () => {
  a.equal(C.parseDate('5/3/2026'), '2026-03-05'); a.equal(C.parseDate('05/03/26 14:00'), '2026-03-05');
  a.equal(C.parseDate('31/02/2026'), null); a.equal(C.parseDate('46023'), '2026-01-01');
  a.equal(C.addMonths('2026-08-31', 6), '2027-02-28');
});
t('dinheiro', () => {
  a.equal(C.parseMoney('R$ 1.200,50'), 1200.5); a.equal(C.parseMoney('1.200'), 1200); a.equal(C.parseMoney('180.50'), 180.5);
  a.equal(C.parseMoney('1,200.50'), 1200.5); a.equal(C.parseMoney('a combinar'), null);
});
t('importa com e sem cabeçalho, e explica o que recusou', () => {
  const r = C.importTable('Nome;Telefone;Data última visita;Serviço;Valor\n"Silva; Ana";11987654321;01/05/2026;Limpeza;R$ 250,00\nBia;123;01/05/2026;;\nCaio;11912345678;99/99/2026;;');
  a.deepEqual(r.clients, [{ name: 'Silva; Ana', phone: '5511987654321', last: '2026-05-01', service: 'Limpeza', value: 250 }]);
  a.deepEqual(r.rejected.map(x => x.line), [3, 4]);
  const s = C.importTable('Ana\t11987654321\t01/05/2026\t250');
  a.equal(s.clients[0].name, 'Ana'); a.equal(s.clients[0].value, 250);
});
t('cabeçalho "Data do serviço" não vira serviço; "Telefone do cliente" não vira nome', () => {
  const r = C.importTable('Telefone do cliente,Nome do cliente,Data do serviço,Serviço\n11987654321,Ana,01/05/2026,Óleo').clients[0];
  a.deepEqual([r.name, r.last, r.service], ['Ana', '2026-05-01', 'Óleo']);
});
t('reimportar não duplica nem apaga o pedido de saída', () => {
  const r = C.merge([cl({ status: 'sair' })], [{ name: 'Ana', phone: '5511987654321', last: '2026-06-01', service: 'X', value: 90 }], id);
  a.equal(r.added, 0); a.equal(r.list.length, 1); a.equal(r.list[0].status, 'sair'); a.equal(r.list[0].last, '2026-06-01');
});
t('visita nova na reimportação abre um ciclo novo', () => {
  const r = C.merge([cl({ status: 'contatado', attempts: 2, contact: '2026-12-20' })], [{ name: '', phone: '5511987654321', last: '2026-12-22', service: '', value: null }], id).list[0];
  a.deepEqual([r.status, r.attempts, r.contact], ['novo', 0, '2026-12-20']);
});
t('diagnóstico', () => {
  const d = C.diagnose(co([cl(), cl({ value: 300, last: '2025-01-01' }), cl({ last: '2026-07-20' }), cl({ last: '2026-12-01' }), cl({ last: null }), cl({ status: 'sair' })]), H);
  a.deepEqual([d.overdue, d.soon, d.ok, d.noDate, d.out, d.potential, d.expected], [2, 1, 1, 1, 1, 500, 25]);
});
t('fila: limite diário, retorno após 4 dias, no máximo 2 contatos, nunca quem saiu', () => {
  const s = C.queue(co([cl({ id: 'novo' }), cl({ id: 'cedo', status: 'contatado', attempts: 1, contact: '2026-12-31' }),
    cl({ id: 'retorno', status: 'contatado', attempts: 1, contact: '2026-12-29' }), cl({ id: 'dois', status: 'contatado', attempts: 2, contact: '2026-11-01' }),
    cl({ status: 'sair' }), cl({ status: 'agendado' })]), H);
  a.deepEqual(s.list.map(c => c.id), ['retorno', 'novo']);
  const e = co([cl({ id: 'a' }), cl({ id: 'b' })], { limit: 1 });
  a.equal(C.queue(C.act(e, 'a', 'enviei', H), H).list.length, 0);
});
t('mensagem', () => a.equal(C.message(co(), cl(), H), 'Oi Ana, limpeza faz 8 meses. Clima'));
t('comissão só dentro do prazo e só com contato', () => {
  let c = co([cl({ id: 'a' }), cl({ id: 'b' }), cl({ id: 'c' })]);
  c = C.act(c, 'a', 'enviei', '2027-01-01'); c = C.act(c, 'b', 'enviei', '2026-12-01');
  c = C.act(c, 'a', 'pagou', '2027-01-31', 199.9, id); // 30 dias: conta
  c = C.act(c, 'b', 'pagou', '2027-01-01', 500, id);   // 31 dias: não conta
  c = C.act(c, 'c', 'pagou', '2027-01-10', 500, id);   // sem contato: não conta
  const f = C.closing(c, '2027-01');
  a.deepEqual([f.wins.length, f.count, f.recovered, f.fee, f.sent], [3, 1, 199.9, 29.99, 1]);
  a.equal(c.clients[0].last, '2027-01-31'); a.equal(c.clients[0].status, 'novo');
  a.equal(C.closing({ ...c, fee: 50 }, '2027-01').fee, 29.99); // mudar a taxa não altera o que já foi fechado
});
t('agora não pausa; quem saiu não recebe', () => {
  const c = C.act(co([cl({ id: 'a' })]), 'a', 'agora-nao', H);
  a.equal(C.queue(c, '2027-07-01').list.length, 0); a.equal(C.queue(c, '2027-07-02').list.length, 1);
  a.throws(() => C.act(C.act(c, 'a', 'sair', H), 'a', 'enviei', H));
});
