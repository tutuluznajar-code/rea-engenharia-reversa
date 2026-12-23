# Formatos de arquivo do Alien Shooter

Tudo em *little-endian*. `u16`/`i32` = inteiro sem/com sinal; `f32` = real de 32 bits; `texto` = termina em byte zero (o leitor assume CP1251). A origem e os limites destas conclusões estão no [README](README.md).

## 1. Contêiner `RES `

`.res`, `.map`, `.vid` e `.men` usam o mesmo contêiner, parecido com o RIFF.

| Posição | Tipo | Campo |
|---|---|---|
| 0 | 4 letras | `RES ` |
| 4 | u32 | tamanho do arquivo − 8 |
| 8 | 4 letras | tipo: `DATA`, `MAP `, `VID `, `MENU` ou `DEMO` |
| 12 | | seções, alinhadas em 2 bytes |

Cada seção:

| Posição | Tipo | Campo |
|---|---|---|
| 0 | 4 letras | nome |
| 4 | u32 | tamanho do que vem depois deste campo |
| 8 | u32 | opções; o bit 31 indica o cabeçalho novo |
| 12 | i32 | bytes poupados pela compressão |
| 16 | u32 | número de sub-blocos |
| 20 | | sub-blocos: `u32 tamanho` + dados |

**Cuidado:** o gravador do jogo não soma ao campo em 4 o byte de alinhamento das seções de tamanho ímpar. Em 12 sprites da demo a última seção termina 1 byte depois do fim declarado.

Sem o bit 31 o cabeçalho é antigo: o campo em 8 já é o número de sub-blocos, e eles começam em 12.

## 2. `objects.res` (tipo `DATA`)

**`WEAP`**: um bloco de 612 (0x264) bytes por arma. Posições conhecidas:

| Pos. | Tipo | Campo | Pos. | Tipo | Campo |
|---|---|---|---|---|---|
| 0x00 | u32 | máscara de alvos | 0x24 | i32 | tempo de construção |
| 0x04 | u32 | flags | 0x28 | i32 | munição |
| 0x08 | f32 | raio | 0x2C | i32 | exército padrão |
| 0x14 | f32 | alcance de detecção | 0x30 | i32 | comportamento padrão |
| 0x18 | f32 | alcance de combate | 0x38 | i32 | prioridade do inimigo |
| 0x1C | f32 | mira | 0x3C | f32 | alcance mínimo |

De 0x224 em diante há 16 valores `f32` que o motor divide por 1000 ao carregar.

**`SFX `**: um byte de controle e um ou mais textos com caminhos de som.

**`CNST`**: 26 valores de 32 bits, constantes gerais. Os significados não foram levantados.

**`OBJ `**: um bloco por tipo de objeto, nesta ordem:

| Tipo | Campo |
|---|---|
| i32, texto | `nvid`, nome |
| 4 × u32 | tipo, classe, propriedades, máscara de movimento |
| 3 × f32 | tamanho X, Y, Z |
| i32 | vida |
| 5 × f32 | velocidade, velocidade Z, aceleração, frenagem, rotação |
| i32, f32, f32 | arma, raio da explosão ao morrer, dano ao morrer |
| 3 × f32, i32 | posição e `nvid` do objeto ligado |
| 3 × f32 | Z do topo, subida e descida máximas |
| i32 | tempo de vida (999999 = sem limite) |
| 16 bytes | pulados pelo motor |
| i32 | número de direções |
| 17 × i32 (três vezes) | quadros, som e tempo de quadro por animação |
| 17 × f32 (três vezes) | X, Y e Z do filho por animação |
| 17 × i32 (duas vezes) | `nvid` e quantidade de filhos |
| 4 × i32 | gama R, G, B, A |
| 3 × f32 | escala |
| texto | arquivo `.vid`, `.tga`, `.bmp`, `.flc`, `.fon` ou `.ttf` |

O motor converte ao carregar: velocidade ÷ 1000 e aceleração ÷ 1 000 000, ou seja, de segundos para milissegundos. A exceção é o valor especial "ilimitado".

Classes: 0 terreno, 1 objeto, 2 unidade, 3 construção, 4 aviação, 5 canhão, 6 primitiva, 8 terreno construído, 9 sprite, 10 moldura, 12 ligador, 19 texto, 20 robô civil, 21 locomotiva, 22 trilho, 23 região, 24 depósito, 25 criatura, 26 balão, 27 míssil.

## 3. Mapa (tipo `MAP `)

| Seção | Conteúdo |
|---|---|
| `WEAP`, `OBJ ` | opcionais: tipos próprios da fase, como em `objects.res` |
| `GRPH` | flags u32, gama 2 × u32, direção do vento u32, velocidade do vento f32 |
| `HEAD` | largura, altura, câmera X, câmera Y, relógio u32, versão i32 |
| `GRID` | opcional; falta nas duas fases da demo. Alturas i16, `teto(largura/8) × teto(altura/8)`, linha por linha |
| `SPR ` | sprites, até um identificador `-1` |
| `SPRD` | um bloco por sprite: identificador e estado; termina em `-1` |
| `PLAY` | 4 identificadores: o sprite de cada jogador |
| `GROU` | grupos: identificadores até `-1`; um grupo vazio encerra |

Cada sprite: identificador u32, `nvid` i32, X, Y, Z, direção i32 (só o byte baixo vale), exército i32.

O identificador é o **endereço de memória** que o sprite tinha ao salvar. Ao carregar, o motor monta uma tabela do endereço antigo para o objeto novo.

- **Versão 10 em diante** (as fases da demo usam a 12): tamanho, câmera e posições em `f32`. **Até a 9:** em `i32`.
- **Sem `GRPH`:** variante antiga. `HEAD` = largura i32, altura i32, câmera 2 × i16, relógio, versão, e depois os dados gráficos. Sprite = identificador u32, `nvid`, X, Y, Z em i16, direção u8 e um byte ignorado.

## 4. Menu (tipo `MENU`)

`HEAD`: versão, largura, altura, origem X e origem Y (i32). Depois `SPR `, com um sprite por bloco no formato do mapa seguido do seu estado, ou `SPRI`, uma lista corrida até `-1`.

## 5. Sprite (tipo `VID `)

`HEAD`: flags, tempo de quadro em ms, número de quadros, largura e altura (5 × u16).

| Bit | Significado | Bit | Significado |
|---|---|---|---|
| 0x0001 | tem cor | 0x0020 | páginas de textura (hardware) |
| 0x0002 | tem transparência | 0x0080 | fonte de luz |
| 0x0004 | tem profundidade | 0x0100 | comprimido |
| 0x0008 | tem paleta | 0x0800 | textura DXT |
| 0x0010 | versão nova | 0x1000 | malha (sem suporte) |

**Cor de 16 bits:** RGB565. Com cor e transparência é ARGB4444. Com transparência e profundidade, mas sem cor, são 4 bits por canal sem alfa.

**Paleta (`PAL `):** na versão nova, 256 × B, G, R, A. Na antiga, 256 × R, G, B.

**Profundidade:** u16 com valor `z + 1024`; 0 é pixel vazio.

### 5.1 Quadros em RLE

É o caso geral, e também o de hardware + transparência + profundidade. Há um bloco `DATA` por quadro: `u32 tamanho` descomprimido e os dados. Se o tamanho for 2, os dados são o número de um quadro anterior igual. Senão:

1. `u16 n` e `n` registros de 3 × u16, usados no contorno da sombra;
2. `u16` primeira linha e `u16` número de linhas;
3. em cada linha, pares `u8 pular`, `u8 contar`, seguidos das profundidades (se houver) e dos pixels; `0, 0` encerra a linha e `255, 0` pula 255 e continua.

### 5.2 Páginas de textura

`SURF`: `u16` número de páginas (com profundidade, cada página conta duas vezes). Para cada uma: largura u16, altura u16, paleta de 256 × RGB (se houver), `u32 tamanho` e cor, e depois `u32 tamanho` e profundidade (se houver).

`DATA`: registros de recorte com marcador, página, X e Y na página, largura, altura, X e Y no quadro, e próximo. São 9 × i32 na versão nova; na antiga, i32 + 8 × i16. O quadro *k* começa no registro *k* e segue `próximo` até 0.

*Inferido:* em páginas RGB565, o valor 0 é fundo. O leitor o exporta como transparente, então partes pretas do desenho também ficam vazadas.

### 5.3 Luz

`DATA`: uma cor B, G, R, A por quadro. Não há imagem.

## 6. Compressão

Compressor estatístico por faixas (*range coder*) com contexto de ordem 1: o byte anterior escolhe um entre 256 modelos.

- Cada modelo tem 257 símbolos (256 bytes e o fim), total fixo 4096 e frequências iniciais iguais.
- A cada recálculo, as frequências caem à metade (`(f | 2) >> 1`) e a sobra é repartida pelos símbolos lidos em seguida. O intervalo entre recálculos dobra até 2000.
- O fluxo começa com um byte 0, a faixa é de 31 bits e o fim traz 3 bytes extras.
- Blocos com menos de 10 bytes vão sem compressão.
- **Os modelos não são zerados entre quadros.** Para abrir o quadro 20, é preciso ler os 19 anteriores.
- Nas páginas de textura, os bytes são reordenados antes: primeiro os de posição par, depois os de posição ímpar. A exceção é a cor em DXT.
