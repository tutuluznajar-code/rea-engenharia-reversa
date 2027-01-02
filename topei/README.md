# Topei

Orçamento para prestador de serviço. A pessoa escreve ou dita o serviço como falaria, o app monta a folha, e o cliente abre um link, marca os opcionais, aceita e vê o Pix do sinal. Funciona no navegador do celular, sem cadastro e sem servidor.

## Colocar no ar

O site é servido pelo branch `gh-pages`, que também guarda o site da Ogando na raiz. O Topei fica na pasta `topei/` desse branch, sem `testes/`, `package.json` e `README.md`. Para atualizar, copie os arquivos para lá e não mexa no resto.

Endereço: https://tutuluznajar-code.github.io/rea-engenharia-reversa/topei/. Se mudar de domínio, troque `endereco` em `config.js`.

## Cobrança

Ligada em `config.js`: preço, envios grátis, Pix do dono e chave pública. A parte secreta da chave fica só com o dono e nunca entra no repositório.

**Automática:** com `servidor` preenchido, o app gera o Pix pelo Mercado Pago, confere se caiu e liga o Pro por 31 dias. O código está em `servidor/` e roda no Cloudflare Workers. Ele não guarda dados e só precisa do segredo `MP_TOKEN` (Access Token de produção). O token nunca entra no repositório nem no app. Não há webhook: o app pergunta, o servidor consulta o Mercado Pago.

**Manual:** com `servidor` vazio:

1. O assinante toca em "Enviar comprovante". A mensagem traz um link para `dono.html` com o número preenchido.
2. O dono confere o dinheiro no banco, toca em "O dinheiro caiu, liberar" e manda a liberação.
3. O assinante toca no link que recebeu.

A lista de assinantes fica só no navegador do dono.

## O que ele não faz

- Não confirma se o Pix caiu. O prestador confere no banco.
- Os dados ficam só no navegador de quem usa. Sem backup, limpar o navegador apaga tudo.
- O limite grátis é contado no aparelho, então alguém com conhecimento técnico consegue burlar.
- O aceite é um registro do combinado, não uma assinatura digital certificada.
- A leitura do texto é feita por regras. Ela erra em frases confusas, e por isso o prestador revisa antes de mandar.

## Testes

```
npm test                                   # contas, leitura do texto, Pix, links, licença
node testes/navegador.cjs [pasta-de-fotos] # fluxo inteiro, precisa do Playwright
```

## Arquivos

- `js/leitor.js`: texto para itens
- `js/conta.js`, `js/dinheiro.js`: valores, sempre em centavos
- `js/pix.js`: Pix copia e cola e QR Code
- `js/link.js`: orçamento, aceite e cobrança dentro do link
- `js/app.js`, `js/cliente.js`, `js/capa.js`: telas

Terceiros: qrcode-generator e fflate (MIT), fonte Archivo (OFL).
