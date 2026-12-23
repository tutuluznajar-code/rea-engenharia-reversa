#!/usr/bin/env python3
"""as1.py: leitor dos arquivos de dados do Alien Shooter (2003).

Escrito do zero a partir da descrição em ../FORMATOS.md. Só usa a biblioteca
padrão. Precisa dos arquivos da SUA cópia do jogo; nada do jogo vem junto.

  as1.py info     ARQUIVO              árvore de seções de .res/.map/.vid/.men
  as1.py objetos  objects.res [-o J]   tabela de objetos, armas, sons (JSON)
  as1.py mapa     FASE.map    [-o J] [--relevo P.png]
  as1.py menu     TELA.men    [-o J]
  as1.py quadros  SPRITE.vid  -o PASTA extrai os quadros em PNG
"""
import argparse
import json
import os
import struct
import sys
import zlib
from bisect import bisect_right


class ErroFormato(Exception):
    """Arquivo fora do formato esperado ou variante sem suporte."""


# ---------------------------------------------------------------- contêiner

class Secao:
    def __init__(self, tipo, opcoes, economia, blocos):
        self.tipo = tipo            # FourCC, ex.: "HEAD"
        self.opcoes = opcoes
        self.economia = economia    # bytes poupados pela compressão
        self.blocos = blocos        # lista de bytes


class Res:
    """Contêiner 'RES ': parecido com RIFF, com sub-blocos em cada seção."""

    def __init__(self, dados):
        if len(dados) < 12 or dados[:4] != b"RES ":
            raise ErroFormato("assinatura 'RES ' ausente")
        tam, = struct.unpack_from("<I", dados, 4)
        fim = tam + 8
        if fim > len(dados):
            raise ErroFormato("arquivo truncado: declara %d bytes, tem %d"
                              % (fim, len(dados)))
        self.tipo = dados[8:12].decode("latin-1")
        self.secoes = []
        pos, folga = 12, 0      # o jogo não soma o alinhamento ao tamanho
        while pos < fim:
            if pos + 12 > fim:
                raise ErroFormato("cabeçalho de seção truncado em 0x%X" % pos)
            tipo = dados[pos:pos + 4].decode("latin-1")
            tam, opcoes = struct.unpack_from("<II", dados, pos + 4)
            fim_secao = pos + 8 + tam
            if fim_secao > min(fim + folga, len(dados)):
                raise ErroFormato("seção %r em 0x%X passa do fim" % (tipo, pos))
            if opcoes & 0x80000000:
                if tam < 12:
                    raise ErroFormato("seção %r curta demais" % tipo)
                economia, n = struct.unpack_from("<iI", dados, pos + 12)
                p = pos + 20
            else:                   # cabeçalho antigo: só a contagem
                economia, n, opcoes = 0, opcoes, 0
                p = pos + 12
            blocos = []
            while p < fim_secao:
                if p + 4 > fim_secao:
                    raise ErroFormato("sub-bloco truncado em 0x%X" % p)
                t, = struct.unpack_from("<I", dados, p)
                if p + 4 + t > fim_secao:
                    raise ErroFormato("sub-bloco em 0x%X passa da seção" % p)
                blocos.append(dados[p + 4:p + 4 + t])
                p += 4 + t
            if len(blocos) != n:
                raise ErroFormato("seção %r declara %d blocos, tem %d"
                                  % (tipo, n, len(blocos)))
            self.secoes.append(Secao(tipo, opcoes, economia, blocos))
            folga += tam & 1                # alinhamento de 2 bytes
            pos += 8 + tam + (tam & 1)

    def blocos(self, tipo):
        return [b for s in self.secoes if s.tipo == tipo for b in s.blocos]

    def bloco(self, tipo):
        b = self.blocos(tipo)
        if not b:
            raise ErroFormato("seção %r ausente" % tipo)
        return b[0]


def abrir(caminho, tipo=None):
    with open(caminho, "rb") as f:
        r = Res(f.read())
    if tipo and r.tipo != tipo:
        raise ErroFormato("esperava arquivo %r, veio %r" % (tipo, r.tipo))
    return r


class Cursor:
    def __init__(self, dados, pos=0):
        self.d, self.p = dados, pos

    def ler(self, fmt):
        fmt = "<" + fmt
        n = struct.calcsize(fmt)
        if self.p + n > len(self.d):
            raise ErroFormato("registro truncado em 0x%X" % self.p)
        v = struct.unpack_from(fmt, self.d, self.p)
        self.p += n
        return v if len(v) > 1 else v[0]

    def bytes(self, n):
        if self.p + n > len(self.d):
            raise ErroFormato("registro truncado em 0x%X" % self.p)
        self.p += n
        return self.d[self.p - n:self.p]

    def texto(self):
        f = self.d.find(b"\0", self.p)
        if f < 0:
            raise ErroFormato("texto sem terminador em 0x%X" % self.p)
        t = self.d[self.p:f]
        self.p = f + 1
        return t.decode("cp1251", "replace")


# -------------------------------------------------- compressão (range coder)

class Modelo:
    """Modelo adaptativo de 257 símbolos (byte + fim), total fixo 4096."""

    __slots__ = ("cum", "freq", "falta", "resto", "passo", "inc")
    N, TOTAL, PASSO_MAX = 257, 4096, 2000

    def __init__(self):
        q, r = divmod(self.TOTAL, self.N)
        self.freq = [q + 1] * r + [q] * (self.N - r)
        self.cum = [0] * self.N + [self.TOTAL]
        self.resto = self.inc = self.falta = 0
        self.passo = (self.N | 0x20) >> 4
        self.reescalar()

    def reescalar(self):
        if self.resto:
            self.falta, self.resto = self.resto, 0
            self.inc += 1
            return
        self.passo = min(self.passo * 2, self.PASSO_MAX)
        soma, freq, cum = 0, self.freq, self.cum
        sobra = self.TOTAL
        for i, f in enumerate(freq):
            cum[i] = soma
            soma += f
            freq[i] = f = (f | 2) >> 1
            sobra -= f
        self.inc, self.resto = divmod(sobra, self.passo)
        self.falta = self.passo - self.resto

    def contar(self, s):
        if self.falta <= 0:
            self.reescalar()
        self.falta -= 1
        self.freq[s] += self.inc


class Codec:
    """Descompressor de ordem 1: um modelo por byte anterior.

    Os modelos NÃO são zerados entre quadros: o mesmo objeto tem de ler todos
    os blocos de um .vid, na ordem.
    """

    def __init__(self, intercalado=False):
        self.intercalado = intercalado
        self.modelos = [None] * 256

    def modelo(self, i):
        m = self.modelos[i]
        if m is None:
            m = self.modelos[i] = Modelo()
        return m

    def ler(self, cur, n):
        """Lê n bytes descomprimidos e deixa o cursor após o fluxo."""
        if n < 10:                          # blocos curtos vão crus
            return cur.bytes(n)
        d, p, lim = cur.d, cur.p, len(cur.d)
        if p + 2 > lim or d[p] != 0:
            raise ErroFormato("início de fluxo comprimido inválido")
        byte = d[p + 1]
        p += 2
        low, rng = byte >> 1, 0x80
        saida = bytearray()
        ant = 0
        while True:
            while rng <= 0x800000:
                if p >= lim:
                    raise ErroFormato("fluxo comprimido truncado")
                low = (((low << 1) | (byte & 1)) << 7) & 0xFFFFFFFF
                byte = d[p]
                p += 1
                low |= byte >> 1
                rng <<= 8
            m = self.modelo(ant)
            passo = rng >> 12
            alvo = min(low // passo, 4095)
            s = bisect_right(m.cum, alvo) - 1
            base, topo = m.cum[s], m.cum[s + 1]
            low -= base * passo
            rng = rng - base * passo if topo >= 4096 else (topo - base) * passo
            if s == 256:
                break
            if len(saida) >= n:
                raise ErroFormato("fluxo maior que o tamanho declarado")
            m.contar(s)
            saida.append(s)
            ant = s
        while rng <= 0x800000:              # o codificador fecha com 3 bytes
            p += 1
            rng <<= 8
        if len(saida) != n:
            raise ErroFormato("fluxo rendeu %d de %d bytes" % (len(saida), n))
        if p > lim:
            raise ErroFormato("fluxo comprimido truncado")
        cur.p = p
        if self.intercalado:                # 1a metade: bytes pares; 2a: ímpares
            meio = (n + 1) // 2
            orig = bytearray(n)
            orig[0::2] = saida[:meio]
            orig[1::2] = saida[meio:]
            saida = orig
        return bytes(saida)


# ------------------------------------------------------------- sprites .vid

F_TEXTURA, F_ALFA, F_Z, F_PALETA = 0x1, 0x2, 0x4, 0x8
F_NOVA, F_HARDWARE, F_LUZ, F_COMPR = 0x10, 0x20, 0x80, 0x100
F_DXT, F_MALHA, F_FONTE = 0x800, 0x1000, 0x4000
NOMES_F = {0x1: "textura", 0x2: "alfa", 0x4: "zbuffer", 0x8: "paleta",
           0x10: "nova_versao", 0x20: "hardware", 0x40: "pseudo3d",
           0x80: "luz", 0x100: "comprimido", 0x200: "linkxyz", 0x400: "3d",
           0x800: "dxt", 0x1000: "malha", 0x2000: "normais",
           0x4000: "fonte", 0x8000: "material"}

_5 = [v * 255 // 31 for v in range(32)]
_6 = [v * 255 // 63 for v in range(64)]


def rgb565(v):
    return bytes((_5[v >> 11], _6[(v >> 5) & 63], _5[v & 31], 255))


def rgb565_vazado(v):
    """Nas páginas de textura o fundo é 0; aqui vira transparente."""
    return rgb565(v) if v else b"\0\0\0\0"


def argb4444(v):
    return bytes(((v >> 8 & 15) * 17, (v >> 4 & 15) * 17, (v & 15) * 17,
                  (v >> 12) * 17))


def rgb444(v):
    return argb4444(v | 0xF000)


class Quadro:
    def __init__(self, larg, alt):
        self.larg, self.alt = larg, alt
        self.rgba = bytearray(larg * alt * 4)
        self.z = None           # lista de profundidades, se houver

    def por(self, x, y, px):
        if 0 <= x < self.larg and 0 <= y < self.alt:
            i = (y * self.larg + x) * 4
            self.rgba[i:i + 4] = px


class Vid:
    def __init__(self, res):
        if res.tipo != "VID ":
            raise ErroFormato("esperava arquivo 'VID ', veio %r" % res.tipo)
        c = Cursor(res.bloco("HEAD"))
        self.flags, self.velocidade, self.n, self.larg, self.alt = c.ler("5H")
        self.res = res

    def nomes_flags(self):
        return [n for b, n in NOMES_F.items() if self.flags & b]

    def quadros(self):
        """Gera um Quadro por imagem."""
        f = self.flags
        if f & (F_MALHA | F_FONTE):
            raise ErroFormato("variante sem suporte: flags 0x%04X (%s)"
                              % (f, ", ".join(self.nomes_flags())))
        if f & F_LUZ:
            return self._luz()
        if f & F_HARDWARE and not (f & F_ALFA and f & F_Z):
            return self._paginas()
        return self._rle()

    def _luz(self):
        c = Cursor(self.res.bloco("DATA"))
        for _ in range(self.n):
            b, g, r, a = c.ler("4B")
            q = Quadro(1, 1)
            q.por(0, 0, bytes((r, g, b, a)))
            yield q

    def _paleta(self):
        c = Cursor(self.res.bloco("PAL "))
        if self.flags & F_NOVA:             # B G R A
            alfa = self.flags & F_ALFA
            cores = [c.ler("4B") for _ in range(256)]
            return [bytes((r, g, b, a if alfa else 255))
                    for b, g, r, a in cores]
        return [c.bytes(3) + b"\xff" for _ in range(256)]

    def _rle(self):
        f = self.flags
        codec = Codec() if f & F_COMPR else None
        if f & F_PALETA:
            pal = self._paleta()
        elif f & F_ALFA:
            pal = argb4444 if f & F_TEXTURA else rgb444
            if not f & F_TEXTURA and not f & F_Z:
                pal = rgb565
        else:
            pal = rgb565
        blocos = self.res.blocos("DATA")
        if len(blocos) < self.n:
            raise ErroFormato("%d quadros declarados, %d blocos"
                              % (self.n, len(blocos)))
        prontos = []
        for bloco in blocos[:self.n]:
            c = Cursor(bloco)
            n = c.ler("I")
            dados = codec.ler(c, n) if codec else c.bytes(n)
            if n == 2:                      # repetição de um quadro anterior
                i, = struct.unpack("<H", dados)
                if i >= len(prontos):
                    raise ErroFormato("quadro repetido aponta para a frente")
                q = prontos[i]
            else:
                q = self._quadro_rle(Cursor(dados), pal)
            prontos.append(q)
            yield q

    def _quadro_rle(self, c, pal):
        f = self.flags
        q = Quadro(self.larg, self.alt)
        if f & F_Z:
            q.z = [None] * (self.larg * self.alt)
        c.bytes(6 * c.ler("H"))             # contorno da sombra, 3 u16 cada
        y0, linhas = c.ler("HH")
        for y in range(y0, y0 + linhas):
            x = 0
            while True:
                pula, n = c.ler("BB")
                if not pula and not n:
                    break
                x += pula
                if f & F_Z:
                    for i, z in enumerate(struct.unpack(
                            "<%dH" % n, c.bytes(2 * n))):
                        if x + i < self.larg and y < self.alt:
                            q.z[y * self.larg + x + i] = z - 1024
                if f & F_PALETA:
                    for i, v in enumerate(c.bytes(n)):
                        q.por(x + i, y, pal[v])
                else:
                    for i, v in enumerate(struct.unpack(
                            "<%dH" % n, c.bytes(2 * n))):
                        q.por(x + i, y, pal(v))
                x += n
        return q

    def _paginas(self):
        """Variante hardware: páginas de textura + lista de recortes."""
        f = self.flags
        dois = f & F_TEXTURA and f & F_ALFA
        c = Cursor(self.res.bloco("SURF"))
        cor = prof = None
        if f & F_COMPR:
            cor, prof = Codec(not f & F_DXT), Codec(True)
        total, i, pags = c.ler("H"), 0, {}
        while i < total:
            w, h = c.ler("HH")
            pal = None
            if f & F_PALETA:
                pal = [c.bytes(3) + b"\xff" for _ in range(256)]
            n = c.ler("I")
            d = cor.ler(c, n) if cor else c.bytes(n)
            if pal:
                px = [pal[v] for v in d]
            elif n < w * h * 2:
                px = dxt(d, w, h, bool(dois))
            else:
                conv = argb4444 if dois else rgb565_vazado
                px = [conv(v) for v in struct.unpack("<%dH" % (w * h),
                                                     d[:w * h * 2])]
            if len(px) < w * h:
                raise ErroFormato("página de textura curta")
            z = None
            if f & F_Z:
                n = c.ler("I")
                d = prof.ler(c, n) if prof else c.bytes(n)
                if n != w * h * 2:
                    raise ErroFormato("página de profundidade com tamanho errado")
                z = struct.unpack("<%dH" % (w * h), d)
            pags[i] = (w, h, px, z)
            i += 2 if f & F_Z else 1

        d = self.res.bloco("DATA") if self.n else b""
        fmt = "<9i" if f & F_NOVA else "<i8h"
        t = struct.calcsize(fmt)
        recs = [struct.unpack_from(fmt, d, k * t) for k in range(len(d) // t)]
        for k in range(self.n):
            q = Quadro(self.larg, self.alt)
            if f & F_Z:
                q.z = [None] * (self.larg * self.alt)
            vistos = set()
            while True:
                if k in vistos or not 0 <= k < len(recs):
                    raise ErroFormato("lista de recortes inválida")
                vistos.add(k)
                _, pag, sx, sy, w, h, dx, dy, prox = recs[k]
                if h == 0:
                    break
                if pag not in pags:
                    raise ErroFormato("recorte usa página inexistente %d" % pag)
                pw, ph, px, z = pags[pag]
                if sx < 0 or sy < 0 or sx + w > pw or sy + h > ph:
                    raise ErroFormato("recorte fora da página")
                for y in range(h):
                    for x in range(w):
                        o = (sy + y) * pw + sx + x
                        if z is not None:
                            if z[o] == 0:   # 0 = pixel vazio
                                continue
                            if (0 <= dx + x < self.larg
                                    and 0 <= dy + y < self.alt):
                                q.z[(dy + y) * self.larg + dx + x] = z[o] - 1024
                        q.por(dx + x, dy + y, px[o])
                if prox == 0:
                    break
                k = prox
            yield q


def dxt(d, w, h, dxt3):
    """DXT1/DXT3 para lista de pixels RGBA."""
    px = [b"\0\0\0\0"] * (w * h)
    t = 16 if dxt3 else 8
    if len(d) < ((w + 3) // 4) * ((h + 3) // 4) * t:
        raise ErroFormato("textura DXT curta")
    p = 0
    for by in range(0, h, 4):
        for bx in range(0, w, 4):
            alfa = int.from_bytes(d[p:p + 8], "little") if dxt3 else 0
            c0, c1, ind = struct.unpack_from("<HHI", d, p + t - 8)
            p += t
            a, b = rgb565(c0), rgb565(c1)
            if dxt3 or c0 > c1:
                cs = [a, b, bytes((2 * i + j) // 3 for i, j in zip(a, b)),
                      bytes((i + 2 * j) // 3 for i, j in zip(a, b))]
            else:
                cs = [a, b, bytes((i + j) // 2 for i, j in zip(a, b)), bytes(4)]
            for i in range(16):
                x, y = bx + i % 4, by + i // 4
                if x < w and y < h:
                    c = cs[ind >> 2 * i & 3]
                    if dxt3:
                        c = c[:3] + bytes(((alfa >> 4 * i & 15) * 17,))
                    px[y * w + x] = c
    return px


# --------------------------------------------------- objects.res, .map, .men

CLASSES = {0: "terreno", 1: "objeto", 2: "unidade", 3: "construcao",
           4: "aviacao", 5: "canhao", 6: "primitiva", 8: "terreno_construido",
           9: "sprite", 10: "moldura", 12: "ligador", 19: "texto",
           20: "robo_civil", 21: "locomotiva", 22: "trilho", 23: "regiao",
           24: "deposito", 25: "criatura", 26: "balao", 27: "missil"}

CAMPOS_ARMA = [("mascara_alvo", "i", 0x00), ("flags", "I", 0x04),
               ("raio", "f", 0x08), ("alcance_deteccao", "f", 0x14),
               ("alcance_combate", "f", 0x18), ("mira", "f", 0x1C),
               ("tempo_construcao", "i", 0x24), ("municao", "i", 0x28),
               ("exercito_padrao", "i", 0x2C),
               ("comportamento_padrao", "i", 0x30),
               ("prioridade_inimigo", "i", 0x38), ("alcance_minimo", "f", 0x3C)]
N_ANIM = 17


def ler_objeto(bloco):
    c = Cursor(bloco)
    o = {"nvid": c.ler("i"), "nome": c.texto()}
    o["tipo"], classe, o["propriedades"], o["mascara_movimento"] = c.ler("4I")
    o["classe"] = CLASSES.get(classe, classe)
    o["tamanho"] = c.ler("3f")
    o["vida"] = c.ler("i")
    (o["velocidade"], o["velocidade_z"], o["aceleracao"], o["frenagem"],
     o["rotacao"]) = c.ler("5f")
    o["arma"], o["raio_morte"], o["dano_morte"] = c.ler("iff")
    o["ligacao_xyz"] = c.ler("3f")
    o["nvid_ligado"] = c.ler("i")
    o["topo_z"], o["sobe_z"], o["desce_z"] = c.ler("3f")
    o["tempo_vida"] = c.ler("i")
    c.bytes(16)                             # o motor pula sem ler
    o["direcoes"] = c.ler("i")
    for nome, t in (("quadros_por_animacao", "i"), ("sons", "i"),
                    ("tempo_quadro", "i"), ("filho_x", "f"), ("filho_y", "f"),
                    ("filho_z", "f"), ("filho_nvid", "i"), ("filho_qtd", "i")):
        o[nome] = c.ler("%d%s" % (N_ANIM, t))
    o["gama_rgba"] = c.ler("4i")
    o["escala"] = c.ler("3f")
    o["arquivo"] = c.texto()
    return o


def ler_arma(b):
    c = {}
    if len(b) < 0x264:
        raise ErroFormato("arma com %d bytes, esperava 612" % len(b))
    for nome, t, p in CAMPOS_ARMA:
        c[nome], = struct.unpack_from("<" + t, b, p)
    return c


def ler_som(b):
    return {"controle": b[0] if b else 0,
            "arquivos": [t.decode("cp1251", "replace")
                         for t in b[1:].split(b"\0") if t]}


def ler_objetos(res):
    return {"armas": [ler_arma(b) for b in res.blocos("WEAP")],
            "sons": [ler_som(b) for b in res.blocos("SFX ")],
            "objetos": [ler_objeto(b) for b in res.blocos("OBJ ")]}


def ler_sprite(c, versao):
    """Um registro de sprite; None no terminador -1."""
    ident = c.ler("I")
    if ident == 0xFFFFFFFF:
        return None
    s = {"id": ident, "nvid": c.ler("i")}
    s["pos"] = c.ler("3f" if versao > 9 else "3i")
    s["direcao"] = c.ler("i") & 0xFF
    s["exercito"] = c.ler("i")
    return s


def ler_sprite_antigo(c):
    ident = c.ler("I")
    if ident == 0xFFFFFFFF:
        return None
    nvid, x, y, z, direcao, _ = c.ler("4h2B")
    return {"id": ident, "nvid": nvid, "pos": (x, y, z), "direcao": direcao,
            "exercito": None}


def ler_mapa(res):
    if res.tipo != "MAP ":
        raise ErroFormato("esperava arquivo 'MAP ', veio %r" % res.tipo)
    m = {}
    antigo = not res.blocos("GRPH")
    c = Cursor(res.bloco("HEAD"))
    if antigo:                              # antes da seção GRPH existir
        m["tamanho"], m["camera"] = c.ler("2i"), c.ler("2h")
        m["relogio"], m["versao"] = c.ler("Ii")
    else:
        inicio = c.p
        c.bytes(16)
        m["relogio"], m["versao"] = c.ler("Ii")
        v = Cursor(c.d, inicio).ler("4f" if m["versao"] > 9 else "4i")
        m["tamanho"], m["camera"] = v[:2], v[2:]
        g = Cursor(res.bloco("GRPH"))
        flags, soma, subtrai, vento, veloc = g.ler("4If")
        m["graficos"] = {"flags": flags, "gama": [soma, subtrai],
                         "vento_direcao": vento & 0xFF,
                         "vento_velocidade": veloc}
    gx, gy = (int(v + 7) // 8 for v in m["tamanho"])
    m["grade"] = {"colunas": gx, "linhas": gy}
    b = res.blocos("GRID")
    m["_relevo"] = None
    if b and len(b[0]) == gx * gy * 2:      # tamanho errado: o motor zera
        m["_relevo"] = struct.unpack("<%dh" % (gx * gy), b[0])
        m["grade"]["z_min"] = min(m["_relevo"], default=0)
        m["grade"]["z_max"] = max(m["_relevo"], default=0)
    m["sprites"] = []
    c = Cursor(res.bloco("SPR "))
    while True:
        s = ler_sprite_antigo(c) if antigo else ler_sprite(c, m["versao"])
        if s is None:
            break
        m["sprites"].append(s)
    m["estados"] = []
    for b in res.blocos("SPRD"):
        c = Cursor(b)
        ident = c.ler("I")
        if ident == 0xFFFFFFFF:
            break
        m["estados"].append({"id": ident, "bruto": b[4:].hex()})
    b = res.blocos("PLAY")
    m["jogadores"] = list(Cursor(b[0]).ler("4I")) if b else []
    m["grupos"] = []
    b = res.blocos("GROU")
    if b:
        c = Cursor(b[0])
        while True:
            grupo = []
            while (v := c.ler("I")) != 0xFFFFFFFF:
                grupo.append(v)
            if not grupo:
                break
            m["grupos"].append(grupo)
    return m


def ler_menu(res):
    if res.tipo != "MENU":
        raise ErroFormato("esperava arquivo 'MENU', veio %r" % res.tipo)
    c = Cursor(res.bloco("HEAD"))
    m = {"versao": c.ler("i"), "tamanho": c.ler("2i"), "origem": c.ler("2i"),
         "sprites": []}
    for b in res.blocos("SPR "):            # um por bloco, estado no fim
        c = Cursor(b)
        s = ler_sprite(c, m["versao"])
        if s is None:
            break
        s["estado_bruto"] = b[c.p:].hex()
        m["sprites"].append(s)
    if not res.blocos("SPR "):              # variante SPRI: lista corrida
        c = Cursor(res.bloco("SPRI"))
        while (s := ler_sprite(c, m["versao"])) is not None:
            m["sprites"].append(s)
    return m


# ------------------------------------------------------------------- saída

def png(caminho, larg, alt, dados, canais=4):
    linha = larg * canais
    cru = b"".join(b"\0" + bytes(dados[y * linha:(y + 1) * linha])
                   for y in range(alt))

    def parte(t, d):
        return (struct.pack(">I", len(d)) + t + d
                + struct.pack(">I", zlib.crc32(t + d)))
    with open(caminho, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n"
                + parte(b"IHDR", struct.pack(">IIBBBBB", larg, alt, 8,
                                             {1: 0, 4: 6}[canais], 0, 0, 0))
                + parte(b"IDAT", zlib.compress(cru)) + parte(b"IEND", b""))


def gravar_json(obj, destino):
    txt = json.dumps(obj, ensure_ascii=False, indent=1)
    if destino:
        with open(destino, "w", encoding="utf-8") as f:
            f.write(txt + "\n")
    else:
        print(txt)


def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Leitor dos arquivos de dados do Alien Shooter (2003).")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for nome in ("info", "objetos", "mapa", "menu", "quadros"):
        p = sub.add_parser(nome)
        p.add_argument("arquivo")
        if nome != "info":
            p.add_argument("-o", "--saida", required=nome == "quadros")
        if nome == "mapa":
            p.add_argument("--relevo", help="grava a grade de altura em PNG")
    a = ap.parse_args(argv)
    if a.cmd == "info":
        r = abrir(a.arquivo)
        print("%s: contêiner RES, tipo %r" % (a.arquivo, r.tipo))
        for s in r.secoes:
            print("  %-4s %6d bloco(s) %10d bytes" % (
                s.tipo, len(s.blocos), sum(map(len, s.blocos))))
        if r.tipo == "VID ":
            v = Vid(r)
            print("  sprite %dx%d, %d quadro(s), %s ms por quadro, flags "
                  "0x%04X (%s)" % (v.larg, v.alt, v.n, v.velocidade, v.flags,
                                   ", ".join(v.nomes_flags())))
    elif a.cmd == "objetos":
        gravar_json(ler_objetos(abrir(a.arquivo, "DATA")), a.saida)
    elif a.cmd == "menu":
        gravar_json(ler_menu(abrir(a.arquivo)), a.saida)
    elif a.cmd == "mapa":
        m = ler_mapa(abrir(a.arquivo))
        z = m.pop("_relevo")
        gravar_json(m, a.saida)
        if a.relevo:
            if not z:
                raise ErroFormato("mapa sem grade de altura válida")
            lo, faixa = min(z), max(max(z) - min(z), 1)
            png(a.relevo, m["grade"]["colunas"], m["grade"]["linhas"],
                bytes((v - lo) * 255 // faixa for v in z), 1)
    elif a.cmd == "quadros":
        v = Vid(abrir(a.arquivo))
        os.makedirs(a.saida, exist_ok=True)
        n = 0
        for n, q in enumerate(v.quadros(), 1):
            png(os.path.join(a.saida, "%04d.png" % (n - 1)),
                q.larg, q.alt, q.rgba)
        print("%d quadro(s) em %s" % (n, a.saida))


if __name__ == "__main__":
    try:
        main()
    except (ErroFormato, OSError) as e:
        sys.exit("erro: %s" % e)
