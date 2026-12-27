// Seletor de tipo de app. Sem JavaScript, todas as respostas ficam visíveis.
const artigos = [...document.querySelectorAll('[data-tipo]')];
const mostrar = () => {
  const tipo = document.querySelector('input[name=tipo]:checked').value;
  artigos.forEach(a => { a.hidden = a.dataset.tipo !== tipo; });
};
document.querySelector('.tipos').addEventListener('change', mostrar);
mostrar();

// Pedido pronto
const form = document.getElementById('form-pedido');
const saida = document.getElementById('saida');
const montar = () => {
  const app = document.getElementById('f-app').value.trim() || '[app]';
  const func = document.getElementById('f-func').value.trim() || '[função]';
  const fim = form.elements.fim.value === 'versao'
    ? 'Depois construa a minha versão, com código meu, e teste contra o original.'
    : 'Explique em português simples. Não construa nada ainda.';
  saida.textContent = `Use o REA para entender como funciona ${func} no app ${app}.\nResumo primeiro. Rastreie só essa função.\nMarque cada achado como visto, inferido ou desconhecido.\n${fim}`;
};
form.addEventListener('input', montar);
form.addEventListener('submit', e => e.preventDefault());
montar();

// Copiar
const aviso = document.getElementById('aviso');
let relogio;
const avisar = texto => {
  aviso.textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { aviso.textContent = ''; }, 3500);
};
document.querySelectorAll('[data-copia]').forEach(botao => botao.addEventListener('click', async () => {
  const alvo = botao.dataset.copia
    ? document.getElementById(botao.dataset.copia)
    : botao.parentElement.querySelector('code');
  try {
    await navigator.clipboard.writeText(alvo.textContent);
    avisar('Copiado');
  } catch {
    getSelection().selectAllChildren(alvo);
    avisar('Não deu para copiar. O texto está selecionado: use Ctrl+C.');
  }
}));
