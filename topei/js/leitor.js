// Lê a fala de um prestador ("trocar 3 tomadas 45 cada, prazo 2 dias...")
// e monta um orçamento. São só regras: roda no aparelho, sem internet.
import { lerDinheiro } from './dinheiro.js';

const UNI = { um: 1, uma: 1, dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const DEZ = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const DEZENA = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const CEM = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };

const classe = (w) => {
  w = w.toLowerCase();
  for (const [nivel, mapa] of [[1, UNI], [1.5, DEZ], [2, DEZENA], [3, CEM]]) {
    if (Object.hasOwn(mapa, w)) return { nivel, v: mapa[w] };
  }
  if (w === 'mil') return { nivel: 4, v: 1000 };
  if (/^\d{1,3}$/.test(w)) return { nivel: w.length === 3 ? 3 : w.length === 2 ? 1.5 : 1, v: Number(w), digito: true };
  return null;
};

// "cento e vinte" vira 120, "2 mil e 500" vira 2500
export function numerosPorExtenso(txt) {
  txt = txt.replace(/(\d+),(\d)\s+mil\b/gi, (_, a, b) => String(Number(a) * 1000 + Number(b) * 100));
  const t = txt.split(/([^\p{L}\d]+)/u);
  const sai = [];
  for (let i = 0; i < t.length; i++) {
    const c = classe(t[i]);
    const colado = c?.digito && /[.,/]$/.test(t[i - 1] || '') && /\d/.test(t[i - 2] || '');
    if (!c || colado) { sai.push(t[i]); continue; }
    let milhar = 0, grupo = 0, nivel = 5, fim = i, k = i, palavras = 0;
    for (;;) {
      const x = classe(t[k]);
      if (!x) break;
      if (x.nivel === 4) {
        if (milhar) break;
        milhar = (grupo || 1) * 1000; grupo = 0; nivel = 4;
      } else {
        // número em algarismo só entra na composição junto de "mil"
        if (x.digito && k !== i && !(milhar && nivel === 4)) break;
        // "dez" a "dezenove" não aceitam unidade depois
        if (x.nivel >= nivel || (nivel === 1.5 && x.nivel === 1)) break;
        grupo += x.v; nivel = x.nivel;
        if (x.digito) nivel = 1;
      }
      palavras++; fim = k;
      const sep = t[k + 1] || '';
      if (/^\s+$/.test(sep) && /^e$/i.test(t[k + 2] || '') && /^\s+$/.test(t[k + 3] || '')) k += 4;
      else if (/^\s+$/.test(sep) && (classe(t[k + 2] || '')?.nivel === 4 || t[k].toLowerCase() === 'mil')) k += 2;
      else break;
    }
    const sozinho = palavras === 1 && (c.digito || /^uma?$/i.test(t[i]));
    sai.push(sozinho ? t[i] : String(milhar + grupo));
    i = fim;
  }
  return sai.join('');
}

const NUM = String.raw`(?<![\p{L}\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\p{L}\d%]|[.,]\d)`;
const POR_UNIDADE = String.raw`(?:cada(?:\s+uma?)?|(?:a|por)\s+unidade|(?:o|por|a|\/)\s*(metro\s+quadrado|metro|m2|m²|m|horas?|h|di[áa]ria|dia|ponto|pe[çc]a|un)(?![\p{L}\d]))`;
const RX = {
  unitario: new RegExp(String.raw`(?:\b(?:a|por|de|sai|fica|custa)\s+)?(?:R\$\s*)?${NUM}\s*(?:reais|real|contos?)?\s*${POR_UNIDADE}`, 'iu'),
  cifra: new RegExp(String.raw`(?:\b(?:a|por|de|sai|fica|custa)\s+)?R\$\s*${NUM}`.replace('(?<![\\p{L}\\d.,])', ''), 'iu'),
  reais: new RegExp(String.raw`(?:\b(?:a|por|de|sai|fica|custa)\s+)?${NUM}\s*(?:reais|real|contos?)(?!\p{L})`, 'iu'),
  final: new RegExp(String.raw`(?:\b(?:a|por|de|sai|fica|custa)\s+)?${NUM}\s*$`, 'iu'),
};
const UNIDADE = (s) => {
  s = (s || '').toLowerCase().replace(/\s+/g, ' ');
  if (/^(m2|m²|metros? quadrados?)$/.test(s)) return 'm²';
  if (/^(m|metros?)$/.test(s)) return 'm';
  if (/^(h|horas?)$/.test(s)) return 'h';
  if (/^(di[áa]rias?|dias?)$/.test(s)) return 'diária';
  return 'un';
};
const QTD = /(?<![\p{L}\d.,])(\d+(?:[.,]\d{1,2})?)\s*(metros?\s+quadrados?|m2|m²|metros?|m|horas?|h|di[áa]rias?|dias?)?(?=\s|$)(?!\s*(?:volts?|v|w|watts?|amp\w*|a|mm|cm|btus?|litros?|l|kg|quilos?|polegadas?|andar)(?:\s|$))/iu;

const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const limpar = (s) => {
  s = s.replace(/\s+/g, ' ').trim();
  let antes;
  do {
    antes = s;
    s = s.replace(/^(?:e|mais|também|aí|[-:–•*])\s+/iu, '').replace(/\s+(?:por|a|de|e|com|sai|fica|custa|cada|um|uma)$/iu, '').replace(/[\s\-:–=.,(]+$/, '').trim();
  } while (s !== antes);
  return s;
};

function lerItem(c) {
  let o = false;
  c = c.replace(/\(?\s*(?:,\s*)?(?<!\p{L})(?:opcional(?:mente)?|se (?:você |o cliente |a cliente |ele |ela )?quiser)(?!\p{L})\s*\)?\s*[:\-–]?/iu, () => { o = true; return ' '; }).trim();
  let p = null, u = 'un', unitario = false, achou = null;
  for (const tipo of ['unitario', 'cifra', 'reais', 'final']) {
    const m = c.match(RX[tipo]);
    if (!m) continue;
    achou = m; p = lerDinheiro(m[1]);
    unitario = tipo === 'unitario' || /^(a|de)\s/i.test(m[0]);
    if (tipo === 'unitario' && m[2]) u = UNIDADE(m[2]);
    break;
  }
  let resto = achou ? `${c.slice(0, achou.index)} ${c.slice(achou.index + achou[0].length)}` : c;
  if (/(?<!\p{L})cada(?!\p{L})/iu.test(resto)) { unitario = true; resto = resto.replace(/(?<!\p{L})cada(?!\p{L})/iu, ' '); }
  let q = 1;
  if (p != null && unitario) {
    const m = resto.match(QTD);
    const endereco = m && !m[2] && /(?:casa|apto|apartamento|n[úu]mero|nº|bloco|sala)\s*$/iu.test(resto.slice(0, m.index));
    if (m && !endereco && Number(m[1].replace(',', '.')) > 0) {
      q = Number(m[1].replace(',', '.'));
      if (m[2]) u = UNIDADE(m[2]);
      resto = resto.slice(0, m.index) + resto.slice(m.index + m[0].length).replace(/^\s+de\s+/i, ' ');
    }
  }
  const d = maiuscula(limpar(resto)) || (u === 'un' ? '' : { 'm²': 'Metro quadrado', m: 'Metro', h: 'Hora', diária: 'Diária' }[u]);
  return d ? { d: d.slice(0, 120), q, u, p, o } : null;
}

const regra = (c) => {
  const pc = c.match(/(\d{1,3})\s*(?:%|por cento)/i);
  if (pc) return { t: 'p', n: Math.min(100, Number(pc[1])) };
  if (/metade/i.test(c)) return { t: 'p', n: 50 };
  const m = c.match(RX.cifra) || c.match(RX.reais) || c.match(new RegExp(NUM, 'iu'));
  return m ? { t: 'v', n: lerDinheiro(m[1]) || 0 } : null;
};

export function lerPedido(texto) {
  const r = { cliente: '', fone: '', itens: [], desconto: null, sinal: null, prazo: '', garantia: '', validade: null, obs: '' };
  let t = String(texto || '').slice(0, 4000).replace(/\u00a0/g, ' ');
  t = t.replace(/(?<!\d)(?:\+?55\s*)?\(?(\d{2})\)?\s*(9\d{4})[-\s.]?(\d{4})(?!\d)/, (_, a, b, c) => { r.fone = a + b + c; return ', '; });
  t = numerosPorExtenso(t).replace(/(\d+)\s*reais\s+e\s+(\d{1,2})\s*centavos/gi, (_, a, b) => `${a},${b.padStart(2, '0')} reais`);

  const clausulas = t
    .replace(/\b(sra?|dra?)\.\s/gi, '$1 ')
    .split(/\n|;|,(?!\d{1,2}(?!\d))|(?<!\d)[.!]\s|(?<=\d)\.\s|[.!]$|\s+mais\s+(?=\p{L}+.*\d)/u)
    .flatMap((c) => c.split(/(?<=(?:\d|reais|cada|metro|hora|unidade|%|dias))\s+e\s+(?=\p{L}.*\d)/iu))
    .map((c) => c.trim()).filter(Boolean);
  const obs = [];

  for (let c of clausulas) {
    if (!r.cliente) {
      const m = c.match(/^(?:[Oo]rçamento\s+|[Ss]erviço\s+)?(?:[Pp]ara|[Pp]ra|[Pp]ro|[Cc]liente:?)\s+(?:[ao]\s+)?((?:(?:[Dd]ona|[Ss]eu|[Ss]ra?|[Dd]ra?)\s+)?\p{Lu}\p{L}+(?:\s+(?:d[aeo]s?\s+)?\p{Lu}\p{L}+)*)(?!\p{L})[:\s-]*/u)
        || (!/\d/.test(c) && c.match(/^(?:orçamento\s+)?(?:para|pra|pro|cliente:?)\s+(?:[ao]\s+)?(\p{L}+(?:\s+\p{L}+){0,2})$/iu));
      if (m) {
        r.cliente = m[1].replace(/\p{L}+/gu, (w) => (/^(d[aeo]s?)$/i.test(w) ? w.toLowerCase() : maiuscula(w)));
        c = c.slice(m[0].length).trim();
        if (!c) continue;
      }
    }
    if (/^sem\s+(sinal|entrada)/i.test(c)) { r.sinal = { t: 'p', n: 0 }; continue; }
    if (/^(?:com\s+|e\s+)?(?:o\s+)?(?:sinal|entrada)(?!\p{L})/iu.test(c) || /(?:%|metade|reais|\d)\s*(?:de|como|na)\s+(?:sinal|entrada)$/i.test(c)) {
      const v = regra(c); if (v) { r.sinal = v; continue; }
    }
    if (/^(?:com\s+|dou\s+|e\s+)?(?:\S+\s+(?:reais\s+)?de\s+)?desconto/i.test(c)) {
      const v = regra(c); if (v) { r.desconto = v; continue; }
    }
    let m = c.match(/garantia\s*(?:de|é|:)?\s*(.*)$/i);
    if (m && (/^(com\s+|e\s+|dou\s+)?garantia/i.test(c) || /de garantia$/i.test(c))) {
      r.garantia = (m[1] || c.replace(/^(?:com|dou)\s+/i, '').replace(/\s*de garantia$/i, '')).trim().slice(0, 60); continue;
    }
    m = c.match(/^(?:or[çc]amento\s+)?(?:v[áa]lid[oa]|validade|vale)\D*(\d{1,3})\s*dias?/i);
    if (m) { r.validade = Math.min(365, Math.max(1, Number(m[1]))); continue; }
    m = c.match(/^(?:com\s+|e\s+)?(?:o\s+)?(?:prazo|entrego|fica pronto|termino|leva|faço|pronto)\s*(?:de|é|em|:)?\s*(?:em\s+)?(.*(?:dias?|semanas?|horas?|m[êe]s|meses|amanhã|hoje|feira|s[áa]bado|domingo).*)$/iu);
    if (m) { r.prazo = m[1].trim().slice(0, 60); continue; }
    const item = lerItem(c);
    if (!item) continue;
    if (item.p == null && /por (?:minha )?conta|inclu[sí]|material d[oa]|parcel|cart[ãa]o|vezes|pagamento|n[ãa]o /iu.test(c)) { obs.push(maiuscula(c)); continue; }
    r.itens.push(item);
  }
  r.itens = r.itens.slice(0, 40);
  r.obs = obs.join('. ').slice(0, 400);
  return r;
}
