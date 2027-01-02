// O que o cliente vê ao abrir o link.
import { h, mostrar, dia, hojeIso, avisar } from './ui.js';
import { abrirOrcamento, abrirCobranca, linkAceite, zap } from './link.js';
import { folha, blocoPix } from './folha.js';
import { somar } from './conta.js';
import { reais } from './dinheiro.js';

const rodape = () => h('footer.pe', null, h('a', { href: '#' }, 'Feito no Topei. Monte o seu orçamento também.'));
const quebrado = () => mostrar('azul', h('main.vazio', null, h('h1', null, 'Este link chegou incompleto'),
  h('p', null, 'Um pedaço do endereço se perdeu no caminho. Volte na conversa e toque no link inteiro, ou peça para mandarem de novo.')));

const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navegação anônima */ } };

export function orcamento(pacote, previa) {
  let o;
  try { o = abrirOrcamento(pacote); } catch { return quebrado(); }
  const chave = `topei:aceite:${o.id}:${o.versao}`;
  let aceite = previa ? null : ler(chave);
  if (!aceite || typeof aceite.nome !== 'string' || !Array.isArray(aceite.extras)) aceite = null;
  let extras = aceite ? aceite.extras : [];
  let nome = '';
  const vencido = !aceite && o.vence && o.vence < hojeIso();
  const { perfil } = o;

  const textoAceite = (a) => {
    const c = somar(o, a.extras), nomes = a.extras.map((n) => o.itens[n]?.d).filter(Boolean);
    const link = `${location.href.split('#')[0]}#a-${linkAceite({ id: o.id, versao: o.versao, nome: a.nome, em: a.em, extras: a.extras, total: c.total })}`;
    return `Topei o orçamento nº ${o.n}.\nTotal: ${reais(c.total)}${nomes.length ? `\nCom: ${nomes.join(', ')}` : ''}${c.sinal ? `\nSinal: ${reais(c.sinal)}` : ''}\nAssinado: ${a.nome}\n\nToque para registrar: ${link}`;
  };

  function pintar() {
    const c = somar(o, extras);
    const f = folha(o, { extras, perfil, via: aceite ? 'amarela' : 'branca', rotuloVia: aceite ? 'Aceito' : 'Orçamento',
      aoTrocar: aceite || vencido ? null : (n, on) => {
        extras = on ? [...extras, n].sort((a, b) => a - b) : extras.filter((x) => x !== n);
        pintar(); document.getElementById(`extra-${n}`)?.focus({ preventScroll: true });
      } });
    let acao;
    if (vencido) {
      acao = h('section.acao', null, h('h2', null, `Este orçamento valia até ${dia(o.vence)}`), h('p', null, 'O preço pode ter mudado. Peça um novo.'),
        h('a.bt', { href: zap(perfil.fone, `Oi! O orçamento nº ${o.n} venceu. Pode atualizar para mim?`), target: '_blank', rel: 'noopener' }, 'Pedir orçamento atualizado'));
    } else if (aceite) {
      acao = [h('section.acao', null, h('h2', null, `Combinado, ${aceite.nome.split(' ')[0]}`),
        h('p', null, `${perfil.nome} só fica sabendo quando a mensagem chega no WhatsApp. Confira se ela foi enviada.`),
        h('a.bt.leve', { href: zap(perfil.fone, textoAceite(aceite)), target: '_blank', rel: 'noopener' }, 'Enviar a resposta de novo')),
      c.sinal > 0 && blocoPix({ perfil, centavos: c.sinal, id: `${o.id}S`, titulo: 'Pague o sinal para garantir a data' })];
    } else if (c.total <= 0) {
      acao = h('section.acao', null, h('p', null, 'Escolha pelo menos um item acima para responder.'));
    } else {
      const erro = h('p.erro', { id: 'nome-erro', role: 'alert' });
      const campo = h('input', { id: 'nome', type: 'text', maxlength: 60, autocomplete: 'name', value: nome, 'aria-describedby': 'nome-erro', oninput: (e) => { nome = e.target.value; erro.textContent = ''; } });
      const bt = h('a.bt.topar', { href: '#', role: 'button', target: '_blank', rel: 'noopener', onclick: (e) => {
        if (previa) { e.preventDefault(); avisar('Isto é uma prévia. Só o cliente pode topar.'); return; }
        const limpo = nome.trim().replace(/\s+/g, ' ');
        if (limpo.length < 2) { e.preventDefault(); erro.textContent = 'Escreva seu nome para topar.'; campo.focus(); return; }
        aceite = { nome: limpo, em: Date.now(), extras };
        bt.href = zap(perfil.fone, textoAceite(aceite));
        gravar(chave, aceite);
        setTimeout(() => { pintar(); scrollTo(0, 0); }, 300);
      } }, `Topei por ${reais(c.total)}`);
      acao = h('section.acao', null,
        h('label', { for: 'nome' }, 'Seu nome'), campo, erro, bt,
        h('p.miudo', null, `Abre o WhatsApp com a resposta pronta para ${perfil.nome}.${c.sinal ? ' Depois aparece o Pix do sinal.' : ''}`),
        h('a.link', { href: zap(perfil.fone, `Oi! Tenho uma dúvida sobre o orçamento nº ${o.n}: `), target: '_blank', rel: 'noopener' }, 'Tirar uma dúvida antes'));
    }
    mostrar(aceite ? 'azul publico aceito' : 'azul publico',
      previa && h('div.faixa', null, 'É assim que o cliente vê.', h('a', { href: previa }, 'Voltar')),
      h('main', null, h('h1.fora', null, `Orçamento de ${perfil.nome}`), f, h('div.lado', null, acao)), !previa && rodape());
    document.title = `Orçamento de ${perfil.nome}`;
  }
  pintar();
}

export function cobranca(pacote) {
  let c;
  try { c = abrirCobranca(pacote); } catch { return quebrado(); }
  mostrar('azul publico cobranca', h('main', null, h('div.lado', null,
    h('section.acao', null, h('h1', null, `${c.motivo} do serviço nº ${c.n}`), h('p', null, `${c.perfil.nome} para ${c.cliente}`)),
    blocoPix({ perfil: c.perfil, centavos: c.centavos, id: `${c.id}R`, titulo: 'Pague por Pix' }),
    h('a.bt.leve', { href: zap(c.perfil.fone, `Oi! Paguei o Pix de ${reais(c.centavos)} do serviço nº ${c.n}. Segue o comprovante.`), target: '_blank', rel: 'noopener' }, 'Já paguei, enviar comprovante'))), rodape());
  document.title = `Pix para ${c.perfil.nome}`;
}
