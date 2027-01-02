// Guarda tudo neste aparelho.
const CHAVE = 'topei:1';
const vazio = () => ({ perfil: { nome: '', fone: '', oficio: '', cidade: '', pixTipo: 'cpf', pixChave: '', email: '' }, orcamentos: [], proximo: 1, licenca: '', assinatura: null, pagando: null, envios: {} });
let memoria = null;

const texto = (v, m) => (typeof v === 'string' ? v.slice(0, m) : '');
const regra = (r) => (r && (r.t === 'p' || r.t === 'v') && Number.isInteger(r.n) && r.n >= 0 ? { t: r.t, n: r.n } : null);
const STATUS = ['rascunho', 'enviado', 'topou', 'sinal', 'pago', 'perdido'];

// Aceita só o que o app entende (serve para o que está salvo e para backup importado)
export function validar(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.orcamentos) || !d.perfil) throw new Error('Este não é um backup do Topei.');
  const r = vazio(), vistos = new Set();
  for (const k of Object.keys(r.perfil)) r.perfil[k] = texto(d.perfil[k], 80) || r.perfil[k];
  for (const o of d.orcamentos) {
    if (!o || !/^[a-z0-9]{6,16}$/.test(o.id) || vistos.has(o.id) || !Array.isArray(o.itens)) continue;
    vistos.add(o.id);
    const criado = Number.isNaN(Date.parse(o.criado)) ? new Date().toISOString() : o.criado;
    r.orcamentos.push({
      id: o.id, n: Number.isInteger(o.n) ? o.n : 0, cliente: texto(o.cliente, 60), fone: texto(o.fone, 11),
      itens: o.itens.slice(0, 40).map((i) => ({ d: texto(i?.d, 120), q: i?.q > 0 && i.q < 1e5 ? Number(i.q) : 1, u: texto(i?.u, 10) || 'un', p: Number.isInteger(i?.p) && i.p >= 0 ? i.p : null, o: !!i?.o })),
      desconto: regra(o.desconto), sinal: regra(o.sinal), prazo: texto(o.prazo, 60), garantia: texto(o.garantia, 60), obs: texto(o.obs, 400),
      validade: Number.isInteger(o.validade) ? o.validade : 7, vence: texto(o.vence, 10), criado, fala: texto(o.fala, 4000),
      status: STATUS.includes(o.status) ? o.status : 'rascunho', enviadoEm: Number(o.enviadoEm) || 0, lembradoEm: Number(o.lembradoEm) || 0, mudouEm: Number(o.mudouEm) || 0,
      link: texto(o.link, 16000), aceite: o.aceite && typeof o.aceite === 'object' ? { nome: texto(o.aceite.nome, 60), em: Number(o.aceite.em) || 0, extras: (Array.isArray(o.aceite.extras) ? o.aceite.extras : []).filter(Number.isInteger) } : null,
    });
  }
  r.proximo = Math.max(1, Number.isInteger(d.proximo) ? d.proximo : 1, ...r.orcamentos.map((o) => o.n + 1));
  r.licenca = texto(d.licenca, 600); 
  const a = d.assinatura, p = d.pagando;
  if (a && /^\d{4}-\d{2}-\d{2}$/.test(a.ate) && /^\d{10,11}$/.test(a.fone)) r.assinatura = { ate: a.ate, fone: a.fone };
  if (p && /^\d{1,20}$/.test(p.id) && /^\d{10,11}$/.test(p.fone) && texto(p.codigo, 1000)) r.pagando = { id: p.id, fone: p.fone, codigo: texto(p.codigo, 1000), centavos: Number(p.centavos) || 0 };
  for (const [k, v] of Object.entries(d.envios || {})) if (/^\d{4}-\d{2}$/.test(k) && Number.isInteger(v)) r.envios[k] = v;
  return r;
}

export function dados() {
  if (memoria) return memoria;
  try { const s = localStorage.getItem(CHAVE); memoria = s ? validar(JSON.parse(s)) : vazio(); } catch { memoria = vazio(); }
  return memoria;
}
export function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(memoria)); return true; } catch { return false; }
}
export function trocarTudo(d) { memoria = validar(d); return salvar(); }
// Outra aba mudou algo: relê na próxima leitura
addEventListener('storage', (e) => { if (e.key === CHAVE || e.key === null) { memoria = null; dispatchEvent(new Event('topei:mudou')); } });

export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
export const achar = (id) => dados().orcamentos.find((o) => o.id === id);
