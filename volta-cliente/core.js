// Regras do VoltaCliente, sem tela. Usado pelo index.html e pelos testes.
(function (root) {
  const DIA = 86400000;
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / DIA);
  const addDays = (s, n) => new Date(utc(s) + n * DIA).toISOString().slice(0, 10);

  function makeDate(y, m, d) {
    const t = new Date(Date.UTC(y, m - 1, d));
    if (y < 1990 || y > 2100 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function parseDate(v) {
    const s = String(v ?? '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
    if (m) return makeDate(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s.*)?$/);
    if (m) return makeDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    if (/^\d{5}$/.test(s) && +s > 36000 && +s < 73000) return addDays('1899-12-30', +s); // data do Excel
    return null;
  }
  function addMonths(s, n) {
    const [y, m, d] = s.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
  }
  function parseMoney(v) {
    let s = String(v ?? '').replace(/[^\d.,-]/g, '');
    if (!/\d/.test(s)) return null;
    if (s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(/,/g, '');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }
  function normPhone(v) {
    let d = String(v ?? '').replace(/\D/g, '').replace(/^0+/, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    if (d.length === 10 && /[6-9]/.test(d[2])) d = d.slice(0, 2) + '9' + d.slice(2); // celular antigo
    if (!/^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(d)) return null;
    return '55' + d;
  }

  function splitRows(text) {
    text = String(text).replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/).find(l => l.trim()) || '';
    const sep = ['\t', ';', ','].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (c === '"' && cell === '') q = true;
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    row.push(cell.trim()); rows.push(row);
    return rows.filter(r => r.some(Boolean));
  }
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const HEAD = {
    phone: /fone|celular|whats|contato|^tel/, last: /data|ultim|visita/, value: /valor|preco|total|ticket/,
    service: /servico|produto|descricao|aparelho/, name: /nome|cliente|razao/
  };
  // Devolve clientes válidos e as linhas recusadas com o motivo.
  function importTable(text) {
    const rows = splitRows(text), clients = [], rejected = [];
    if (!rows.length) return { clients, rejected };
    const col = {}, used = new Set();
    const header = !rows[0].some(c => normPhone(c) || parseDate(c));
    if (header) for (const k in HEAD) {
      const i = rows[0].findIndex((h, n) => !used.has(n) && HEAD[k].test(plain(h)));
      if (i >= 0) { col[k] = i; used.add(i); }
    }
    const body = header ? rows.slice(1) : rows;
    if (!header) {
      const width = Math.max(...body.map(r => r.length));
      const guess = (k, test) => {
        let best = 0;
        for (let i = 0; i < width; i++) {
          const n = used.has(i) ? 0 : body.filter(r => r[i] && test(r[i])).length;
          if (n > best) { best = n; col[k] = i; }
        }
        if (best) used.add(col[k]);
      };
      guess('phone', normPhone); guess('last', parseDate);
      guess('value', c => /^(r\$)?\s*[\d.,]+$/i.test(c));
      guess('name', c => /[a-zà-ú]/i.test(c)); guess('service', c => /[a-zà-ú]/i.test(c));
    }
    body.forEach((r, n) => {
      const get = k => col[k] === undefined ? '' : r[col[k]] || '';
      const line = n + (header ? 2 : 1), phone = normPhone(get('phone')), last = parseDate(get('last'));
      if (!phone) return rejected.push({ line, why: 'telefone com DDD não reconhecido', text: r.join(' | ') });
      if (get('last') && !last) return rejected.push({ line, why: 'data não reconhecida', text: r.join(' | ') });
      clients.push({ name: get('name'), phone, last, service: get('service'), value: parseMoney(get('value')) });
    });
    return { clients, rejected };
  }
  // Mesmo telefone = mesma pessoa. Fica a visita mais recente; o histórico e o "não quero" são preservados.
  function merge(list, incoming, newId) {
    const out = list.map(c => ({ ...c })), by = new Map(out.map(c => [c.phone, c]));
    let added = 0;
    for (const c of incoming) {
      const old = by.get(c.phone);
      if (!old) {
        const n = { ...c, id: newId(), status: 'novo', attempts: 0, contact: null, pause: null };
        out.push(n); by.set(c.phone, n); added++;
      } else if (c.last && (!old.last || c.last > old.last)) {
        old.last = c.last;
        if (old.status !== 'sair') Object.assign(old, { status: 'novo', attempts: 0, pause: null }); // contato fica, para a comissão
        if (c.service) old.service = c.service;
        if (c.value !== null) old.value = c.value;
      } else {
        if (!old.service) old.service = c.service;
        if (old.value === null) old.value = c.value;
      }
      if (old && !old.name) old.name = c.name;
    }
    return { list: out, added };
  }

  const due = (c, co) => c.last ? addMonths(c.last, co.cycle) : null;
  const worth = (c, co) => c.value ?? co.ticket;
  function diagnose(co, today) {
    const r = { total: co.clients.length, overdue: 0, soon: 0, ok: 0, noDate: 0, out: 0, potential: 0, bands: [0, 0, 0] };
    for (const c of co.clients) {
      if (c.status === 'sair') { r.out++; continue; }
      const d = due(c, co);
      if (!d) { r.noDate++; continue; }
      const late = diffDays(d, today);
      if (late < 0) { if (late >= -30) r.soon++; else r.ok++; continue; }
      r.overdue++; r.potential += worth(c, co);
      r.bands[late <= 90 ? 0 : late <= 365 ? 1 : 2]++;
    }
    r.expected = r.potential * co.rate / 100;
    return r;
  }
  // Quem chamar hoje: segundo contato primeiro, depois quem venceu há menos tempo.
  function queue(co, today) {
    const sent = co.log.filter(l => l.date === today).length;
    const left = Math.max(0, co.limit - sent);
    const all = co.clients.filter(c => {
      const d = due(c, co);
      if (!d || d > today || (c.pause && c.pause > today)) return false;
      if (c.status === 'novo') return true;
      return c.status === 'contatado' && c.attempts < 2 && diffDays(c.contact, today) >= 4;
    }).sort((a, b) => (b.attempts - a.attempts) || due(b, co).localeCompare(due(a, co)) || worth(b, co) - worth(a, co));
    return { sent, waiting: all.length, list: all.slice(0, left) };
  }
  function message(co, c, today) {
    const months = c.last ? Math.max(1, Math.floor(diffDays(c.last, today) / 30.44)) : 0;
    const v = {
      nome: (c.name || '').trim().split(/\s+/)[0] || 'tudo bem', empresa: co.name,
      servico: c.service || co.service, tempo: months === 1 ? '1 mês' : months + ' meses'
    };
    return (c.attempts ? co.msg2 : co.msg1).replace(/\{(nome|empresa|servico|tempo)\}/g, (_, k) => v[k]);
  }

  const reset = { status: 'novo', attempts: 0, contact: null, pause: null };
  // Toda mudança devolve uma empresa nova, para o "Desfazer" só precisar guardar a anterior.
  function act(co, id, what, today, value, newId) {
    const co2 = { ...co, clients: co.clients.map(c => ({ ...c })), log: [...co.log], wins: [...co.wins] };
    const c = co2.clients.find(x => x.id === id);
    if (what === 'enviei') {
      if (c.status === 'sair') throw new Error('Esta pessoa pediu para não receber mensagens.');
      c.status = 'contatado'; c.contact = today; c.attempts++; co2.log.push({ id, date: today });
    } else if (what === 'agendou') c.status = 'agendado';
    else if (what === 'agora-nao') Object.assign(c, reset, { pause: addMonths(today, co.cycle) });
    else if (what === 'sair') c.status = 'sair';
    else if (what === 'pagou') {
      const days = c.contact ? diffDays(c.contact, today) : null;
      co2.wins.push({
        id: newId(), name: c.name, date: today, contact: c.contact, value,
        counts: days !== null && days <= co.window, fee: co.fee
      });
      const out = c.status === 'sair';
      Object.assign(c, reset, { last: today }); if (out) c.status = 'sair';
    }
    return co2;
  }
  function closing(co, month) {
    const wins = co.wins.filter(w => w.date.startsWith(month)), ok = wins.filter(w => w.counts);
    const cents = ok.reduce((s, w) => s + Math.round(w.value * 100), 0);
    const fee = ok.reduce((s, w) => s + Math.round(w.value * w.fee), 0); // valor*100*taxa/100
    return { wins, sent: co.log.filter(l => l.date.startsWith(month)).length, count: ok.length, recovered: cents / 100, fee: fee / 100 };
  }

  const api = { iso, diffDays, addDays, addMonths, parseDate, parseMoney, normPhone, importTable, merge, due, worth, diagnose, queue, message, act, closing };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(globalThis);
