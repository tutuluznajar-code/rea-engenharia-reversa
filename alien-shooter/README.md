# Alien Shooter (2003): engenharia reversa

Como o jogo da Sigma Team funciona por dentro: motor, formatos de arquivo e linguagem de script, com um leitor em Python para abrir os dados da sua cópia.

| Arquivo | O que é |
|---|---|
| [FORMATOS.md](FORMATOS.md) | Os formatos `.res`, `.map`, `.vid` e `.men`, byte a byte |
| [ferramentas/as1.py](ferramentas/as1.py) | Leitor: exporta sprites em PNG e mapas, objetos, armas e menus em JSON |
| [ferramentas/test_as1.py](ferramentas/test_as1.py) | Testes com arquivos sintéticos |

## De onde veio cada conclusão

Duas fontes, nesta ordem:

1. **Leitura de uma reconstrução pública do motor** (versão Steam 1.22): [Romalu86/AlienShooterEngineSteam](https://github.com/Romalu86/AlienShooterEngineSteam), commit `7ce8d6c`, feita por terceiros sob licença não comercial. Nenhum código dela foi copiado para cá.
2. **Conferência com os dados da demo gratuita de 2003**, do [archive.org](https://archive.org/details/AlienShooterDemo) (`AlienShooterDemo.exe`, MD5 `fa44524a59f85f5a26a24f1142f9f0ea`). O instalador foi só extraído; nada foi executado.

O executável do jogo **não foi descompilado**. Os formatos foram conferidos com arquivos reais; o comportamento do motor (partida, quadro, combate) vem só da fonte 1. O que é dedução está marcado como *inferido*, e o que falta saber está no fim.

### Resultado na demo

| Arquivos | Abriram | Conferência |
|---|---|---|
| 167 `.vid` | 167 | todos os quadros decodificados; uma amostra foi vista a olho e está correta |
| 7 `.map` | 7 | nas fases `Level_01` (13.051 sprites) e `survive_01` (580), todo sprite usa um tipo que existe no catálogo |
| 13 `.men` | 13 | |
| `objects.res` | 1 | 470 objetos lidos sem sobrar byte, 43 armas de 612 bytes, 49 sons |

Isso inclui 22 sprites comprimidos, o que confirma a descrição do compressor. A demo não tem amostras de textura DXT, de malha, do cabeçalho antigo nem do mapa sem `GRPH`: esses casos seguem sem conferência.

## Usar

Precisa só de Python 3.8+ e dos arquivos do jogo (a demo serve).

```bash
cd alien-shooter/ferramentas
python3 as1.py info    "/jogo/objects.res"
python3 as1.py objetos "/jogo/objects.res" -o objetos.json
python3 as1.py mapa    "/jogo/maps/FASE.map" -o fase.json --relevo relevo.png
python3 as1.py quadros "/jogo/SPRITE.vid" -o quadros/
python3 -m unittest            # testes
```

Se um arquivo real der erro, a saída de `info` é o primeiro dado a olhar.

## Mapa do motor

Programa Win32 de 32 bits em C++, com Direct3D 8 e áudio Ogg Vorbis. O motor é genérico: traz classes de trem, trilho, depósito e aviação, que um jogo de tiro não usa. *Inferido:* a base é compartilhada com outros jogos da Sigma Team.

| Peça | Papel |
|---|---|
| `objects.res` | Catálogo: armas, sons, constantes e todos os tipos de objeto |
| `.vid` | Quadros de um sprite, com cor, transparência e profundidade |
| `.map` | Fase: câmera, relevo, sprites, jogadores e grupos. O jogo salvo usa o mesmo formato |
| `.lgc` / `.lgd` | Script da fase, em texto, com o mesmo nome do mapa. O `.lgd` só é usado se faltar o `.lgc` |
| `.men` | Telas de menu e painel |
| `saves\options.ini`, `saves\save.ini` | Opções e progresso, em INI (Steam). *Inferido:* em 2003 iam para o registro do Windows |

**Três níveis de objeto.** `WEAPON` guarda alcance e munição. `VID` é o tipo (vida, velocidade, arma, animações). `SPRITE` é cada exemplar na fase. O número do tipo (`nvid`) liga tudo: mapa → objeto → arma e arquivo `.vid`.

### Partida

1. Lê a configuração e abre `objects.res`.
2. Carrega armas, sons, constantes e tipos de objeto; cada tipo abre o seu `.vid`.
3. Abre o mapa inicial, por padrão `maps\logo.map`.
4. Carrega relevo, sprites, estados, jogadores e grupos.
5. Compila o script e chama a função de nascimento de cada sprite.

### Um quadro

1. Atualiza o relógio e trata as mensagens do Windows. O passo de tempo é limitado a **71 ms**: abaixo de uns 14 quadros por segundo, o jogo fica mais lento em vez de dar saltos.
2. Roda a lógica e os comandos de movimento.
3. Desenha e atualiza os sprites, divididos em **17 camadas** (terreno, objetos, luz, texto e outras).
4. Trata a entrada do jogador, apresenta a imagem e atualiza o som.

### Falso 3D

O mundo tem X, Y e Z, mas a tela é 2D: `tela_x = x - camera_x` e `tela_y = y - z - camera_y`. Cada pixel do sprite pode ter uma profundidade própria, comparada com um buffer de 16 bits. É assim que um monstro passa por trás de uma parede sem haver modelo 3D. O relevo é uma grade com uma altura a cada 8×8 pixels.

### Combate

- A distância é aproximada, sem raiz quadrada: `maior + menor / 2`, com `|dx|` e `|dy|`. O resultado fica até 12% acima da distância real.
- Cada arma tem alcance de detecção, de combate e mínimo, e uma máscara dos tipos que pode atingir.
- As direções usam 256 passos por volta. O sprite arredonda para as direções que tem desenhadas.
- São 17 animações por tipo: parado, andar, lutar, ferido, nascer, morrer e outras. Cada uma pode tocar um som e criar objetos filhos (*inferido:* é daí que saem efeitos como sangue e explosão).

### Linguagem de script

Os `.lgc` são texto numa linguagem parecida com C, compilada ao carregar para uma máquina virtual de pilha.

- Tipos: `int`, `string` e vetores.
- Controle: `if`/`else`, `iff`, `while`, `for`, `break`, `goto`, `return`.
- Pré-processador: `#define`, `#undef`, `#include`, `#ifdef`, `#ifndef`.
- As funções do motor são declaradas pelo próprio script com um número, no formato `extern Nome(int a, string b) 65;`. Na demo elas ficam em `Maps\EXPORT.LGC`, com 140 funções.

| Nº | Função | Nº | Função |
|---|---|---|---|
| 65 | CreateSprite | 132 | PlaySfx |
| 72 | FindNearestSprite | 136 | PlayMusicFile |
| 79 | Action | 155 | Random |
| 84 | Destroy | 162 / 163 | GetVidData / SetVidData |
| 98 / 99 | Load / Save | 186 / 187 | FSaveData / FLoadData (só Steam) |
| 111 | GetKey | 210 | StoreSetAchievement (só Steam) |

**A tabela mudou entre as versões.** Um script de uma pode não funcionar na outra:

| Nº | Demo de 2003 | Steam 1.22 |
|---|---|---|
| 182 a 185 | GetReg, SetReg, DelReg, GetDefaultRegPath (registro do Windows) | não constam |
| 186 e 187 | não constam | FSaveData, FLoadData (arquivos INI) |
| 192 a 197 | GetNetInfo, Send, Receive, SetNet e outras (rede) | não constam |
| 210 a 212 | GetStatistics, CalcStatistics, TrainProperty | conquistas da Steam |

*Inferido:* como o script é texto e pode alterar vida, velocidade e alcance com `SetVidData`, dá para mudar regras do jogo sem tocar no executável.

## Desconhecido

- Se os arquivos da versão completa e da Steam têm variantes que a demo não mostra.
- A classe de objeto 7, que aparece 3 vezes no catálogo da demo.
- `.vid` com malha (flag `0x1000`): o leitor e o gravador da reconstrução discordam entre si, e o `as1.py` recusa o arquivo.
- 16 bytes de cada objeto, que o motor pula, e boa parte dos 612 bytes de cada arma.
- O significado do estado salvo de cada sprite (`SPRD`): sai em hexadecimal.
- As regras de cada fase, que estão nos `.lgc` do jogo.

## Cuidados

Use só com uma cópia sua. Não publique imagens, sons, mapas ou scripts extraídos: são da Sigma Team. Veja os [Cuidados no README principal](../README.md#cuidados).
