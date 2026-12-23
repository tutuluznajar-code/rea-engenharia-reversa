"""Testes do as1.py com arquivos sintéticos montados aqui mesmo.

Limite: o codificador e o decodificador seguem a mesma leitura do formato, então
isto só prova coerência interna. A conferência com arquivos reais (a demo de 2003)
foi feita à parte e está no README; os arquivos do jogo não vêm no repositório.

Uso: python3 -m unittest -v   (dentro desta pasta)
"""
import contextlib
import io
import os
import random
import struct
import tempfile
import unittest

import as1

P = struct.pack


def res(tipo, *secoes):
    corpo = b""
    for t, blocos in secoes:
        s = b"".join(P("<I", len(b)) + b for b in blocos)
        corpo += t + P("<IIiI", 12 + len(s), 0x80000000, 0, len(blocos)) + s
        corpo += b"\0" * (len(s) & 1)
    return b"RES " + P("<I", 4 + len(corpo)) + tipo + corpo


class Codificador:
    """Inverso de as1.Codec; também guarda os modelos entre blocos."""

    def __init__(self, intercalado=False):
        self.i, self.m = intercalado, {}

    def __call__(self, d):
        if len(d) < 10:
            return d
        if self.i:
            d = d[0::2] + d[1::2]
        out, low, rng, ant = bytearray(1), 0, 1 << 31, 0

        def emitir(v):
            if v > 255:                     # vai-um
                k = len(out) - 1
                while out[k] == 255:
                    out[k] = 0
                    k -= 1
                out[k] += 1
            out.append(v & 255)
        for s in list(d) + [256, None]:
            while rng <= 1 << 23:
                emitir(low >> 23)
                low, rng = (low & 0x7FFFFF) << 8, rng << 8
            if s is None:
                break
            m = self.m.setdefault(ant, as1.Modelo())
            passo, b, t = rng >> 12, m.cum[s], m.cum[s + 1]
            low += b * passo
            rng = rng - b * passo if t == 4096 else (t - b) * passo
            if s < 256:
                m.contar(s)
                ant = s
        emitir((low >> 23) + 1)
        return bytes(out) + b"\0\0\0"


def rle(px, larg, alt, z=None, paleta=False):
    """px: valores (None = vazio)."""
    b = bytearray(P("<HHH", 0, 0, alt))
    for y in range(alt):
        x = 0
        while x < larg:
            i = x
            while x < larg and px[y * larg + x] is None:
                x += 1
            if x == larg:
                break
            pula, j = x - i, x
            while x < larg and x - j < 255 and px[y * larg + x] is not None:
                x += 1
            while pula > 255:
                b += b"\xff\0"
                pula -= 255
            b += bytes((pula, x - j))
            if z:
                b += P("<%dH" % (x - j), *(v + 1024 for v in
                                           z[y * larg + j:y * larg + x]))
            tr = px[y * larg + j:y * larg + x]
            b += bytes(tr) if paleta else P("<%dH" % len(tr), *tr)
        b += b"\0\0"
    return bytes(b)


def cabeca(flags, n, w, h):
    return (b"HEAD", [P("<5H", flags | 0x10, 50, n, w, h)])


class TesteContainer(unittest.TestCase):
    def test_alinhamento_e_blocos(self):
        r = as1.Res(res(b"DATA", (b"AAAA", [b"xyz", b""]), (b"BBBB", [b"1"])))
        self.assertEqual([(s.tipo, s.blocos) for s in r.secoes],
                         [("AAAA", [b"xyz", b""]), ("BBBB", [b"1"])])

    def test_tamanho_sem_alinhamento(self):
        # visto em 12 .vid da demo: o tamanho ignora o byte de alinhamento
        d = bytearray(res(b"DATA", (b"AAAA", [b"xyz"]), (b"BBBB", [b"1234"])))
        struct.pack_into("<I", d, 4, len(d) - 9)
        self.assertEqual(as1.Res(bytes(d)).bloco("BBBB"), b"1234")

    def test_cabecalho_antigo(self):
        corpo = b"AAAA" + P("<III", 10, 1, 2) + b"hi"
        r = as1.Res(b"RES " + P("<I", 4 + len(corpo)) + b"MAP " + corpo)
        self.assertEqual(r.bloco("AAAA"), b"hi")

    def test_corrompidos(self):
        bom = res(b"DATA", (b"AAAA", [b"xy"]))
        for ruim in (b"", b"RIFF" + bom[4:], bom[:-1]):
            with self.assertRaises(as1.ErroFormato):
                as1.Res(ruim)
        # qualquer byte trocado: abre ou dá ErroFormato, nunca outra exceção
        rnd = random.Random(1)
        for _ in range(3000):
            d = bytearray(bom)
            d[rnd.randrange(len(d))] = rnd.randrange(256)
            with contextlib.suppress(as1.ErroFormato):
                as1.Res(bytes(d))


class TesteCodec(unittest.TestCase):
    def test_ida_e_volta(self):
        r = random.Random(3)
        casos = []
        for n in (1, 9, 10, 11, 257, 5000, 30001):
            casos += [bytes(r.randrange(256) for _ in range(n)), bytes(n),
                      b"\xff" * n, bytes((i // 7) % 5 for i in range(n))]
        for inter in (False, True):
            cod, dec = Codificador(inter), as1.Codec(inter)
            fluxo = b"".join(map(cod, casos))
            c = as1.Cursor(fluxo)
            for d in casos:                 # mesmo codec: estado preservado
                self.assertEqual(dec.ler(c, len(d)), d)
            self.assertEqual(c.p, len(fluxo))

    def test_modelo_mantem_total(self):
        m, r = as1.Modelo(), random.Random(5)
        for _ in range(20000):
            m.contar(int(r.gauss(100, 20)) & 255)
            if m.falta == m.passo - m.resto:
                self.assertEqual(m.cum[-1], 4096)
                self.assertTrue(all(a < b for a, b in zip(m.cum, m.cum[1:])))

    def test_truncado(self):
        f = Codificador()(bytes(range(200)))
        with self.assertRaises(as1.ErroFormato):
            as1.Codec().ler(as1.Cursor(f[:50]), 200)


class TesteVid(unittest.TestCase):
    W, H = 300, 6

    def px(self, sem, teto):
        r = random.Random(sem)
        return [r.randrange(1, teto) if (i % self.W) > 270 or i % 97 < 9
                else None for i in range(self.W * self.H)]

    def conferir(self, flags):
        w, h, pal = self.W, self.H, flags & 8
        quadros = [self.px(s, 256 if pal else 65536) for s in (1, 2)]
        z = [i % 500 - 100 for i in range(w * h)] if flags & 4 else None
        cod = Codificador() if flags & 0x100 else bytes
        blocos = []
        for q in quadros + [None]:
            d = P("<H", 0) if q is None else rle(q, w, h, z, pal)
            blocos.append(P("<I", len(d)) + cod(d))
        sec = [cabeca(flags, 3, w, h)]
        cores = [((i * 7) & 255, i, 255 - i, 255) for i in range(256)]
        if pal:
            sec.append((b"PAL ", [b"".join(bytes(c) for c in cores)]))
        v = as1.Vid(as1.Res(res(b"VID ", *sec, (b"DATA", blocos))))
        saida = list(v.quadros())
        self.assertEqual(len(saida), 3)
        self.assertEqual(saida[2].rgba, saida[0].rgba)
        for q, orig in zip(saida, quadros):
            for i, o in enumerate(orig):
                g = tuple(q.rgba[i * 4:i * 4 + 4])
                if o is None:
                    self.assertEqual(g, (0, 0, 0, 0))
                elif pal:
                    b, gg, r, a = cores[o]
                    self.assertEqual(g, (r, gg, b, a))
                elif flags & 3 == 3:
                    self.assertEqual(g, tuple((o >> k & 15) * 17
                                              for k in (8, 4, 0, 12)))
                else:
                    self.assertEqual((g[0] >> 3, g[1] >> 2, g[2] >> 3, g[3]),
                                     (o >> 11, o >> 5 & 63, o & 31, 255))
                if z and o is not None:
                    self.assertEqual(q.z[i], z[i])

    def test_rle(self):
        for base in (0x1, 0x3, 0x9, 0xB):
            for extra in (0, 0x4, 0x100, 0x104):
                with self.subTest(flags=hex(base | extra)):
                    self.conferir(base | extra)

    def paginas(self, flags, proximo=1):
        w = h = 8
        cor = P("<64H", *(i * 1000 + 1 for i in range(64)))
        prof = P("<64H", *([1024 + 5] * 64))
        k1, k2 = ((Codificador(True), Codificador(True)) if flags & 0x100
                  else (bytes, bytes))
        s = P("<HHHI", 2 if flags & 4 else 1, w, h, 128) + k1(cor)
        if flags & 4:
            s += P("<I", 128) + k2(prof)
        recs = [(0, 0, 0, 0, 4, 4, 1, 2, proximo), (0, 0, 4, 4, 2, 2, 10, 9, 0)]
        d = b"".join(P("<9i", *r) for r in recs)
        return as1.Vid(as1.Res(res(b"VID ", cabeca(flags | 0x20, 1, 16, 16),
                                   (b"SURF", [s]), (b"DATA", [d]))))

    def test_paginas(self):
        for f in (0x1, 0x3, 0x5, 0x101, 0x105):
            with self.subTest(flags=hex(f)):
                q, = self.paginas(f).quadros()
                conv = as1.argb4444 if f & 2 else as1.rgb565
                for x, y, o in ((1, 2, 0), (4, 5, 27), (10, 9, 36), (11, 10, 45)):
                    i = (y * 16 + x) * 4
                    self.assertEqual(bytes(q.rgba[i:i + 4]), conv(o * 1000 + 1))
                self.assertEqual(q.rgba[:4], bytes(4))
                if f & 4:
                    self.assertEqual(q.z[2 * 16 + 1], 5)

    def test_lista_circular(self):
        with self.assertRaises(as1.ErroFormato):
            list(self.paginas(1, proximo=7).quadros())

    def test_dxt1(self):
        d = P("<HHI", 0xF800, 0x001F, 0b11100100)
        px = as1.dxt(d, 4, 4, False)
        self.assertEqual(px[0], b"\xff\0\0\xff")
        self.assertEqual(px[1], b"\0\0\xff\xff")
        self.assertEqual(px[2], b"\xaa\0\x55\xff")

    def test_luz(self):
        v = as1.Vid(as1.Res(res(b"VID ", cabeca(0x80, 1, 2, 2),
                                (b"DATA", [b"\1\2\3\4"]))))
        self.assertEqual(next(v.quadros()).rgba, b"\3\2\1\4")

    def test_malha_recusada(self):
        v = as1.Vid(as1.Res(res(b"VID ", cabeca(0x1000, 1, 2, 2))))
        with self.assertRaises(as1.ErroFormato):
            v.quadros()


class TesteDados(unittest.TestCase):
    def test_objetos(self):
        nums = P("<4I3fi5fiff3fi3fi", 4, 25, 0x41, 7, 32, 32, 40, 60,
                 90, 0, 0, 0, 500, 3, 8, 10, 0, 0, 0, -1, 1, 2, 3, 0)
        nums += b"\xee" * 16 + P("<i", 8)
        for t in "iiifffii":
            nums += P("<17" + t, *range(17))
        nums += P("<4i3f", 1, 2, 3, 4, 1, 1, 1)
        obj = P("<i", 77) + b"Bicho\0" + nums + b"vid\\bicho.vid\0"
        arma = bytearray(0x264)
        struct.pack_into("<f", arma, 0x18, 350.0)
        struct.pack_into("<i", arma, 0x28, 40)
        d = as1.ler_objetos(as1.Res(res(
            b"DATA", (b"WEAP", [bytes(arma)]),
            (b"SFX ", [b"\1wav\\a.wav\0wav\\b.wav\0"]), (b"OBJ ", [obj]))))
        o, = d["objetos"]
        self.assertEqual((o["nvid"], o["nome"], o["dano_morte"], o["classe"], o["vida"],
                          o["direcoes"], o["arquivo"], o["gama_rgba"]),
                         (77, "Bicho", 10.0, "criatura", 60, 8, "vid\\bicho.vid",
                          (1, 2, 3, 4)))
        self.assertEqual(o["filho_qtd"], tuple(range(17)))
        self.assertEqual((d["armas"][0]["alcance_combate"],
                          d["armas"][0]["municao"]), (350.0, 40))
        self.assertEqual(d["sons"][0]["arquivos"], ["wav\\a.wav", "wav\\b.wav"])

    def mapa(self, versao=10):
        t = "f" if versao > 9 else "i"
        return res(
            b"MAP ", (b"GRPH", [P("<4If", 1, 0, 0, 64, 0.5)]),
            (b"HEAD", [P("<4%sIi" % t, 20, 9, 0, 0, 123, versao)]),
            (b"GRID", [P("<6h", 0, 8, 16, -4, 0, 1)]),
            (b"SPR ", [P("<Ii3%sii" % t, 0xAA, 5, 10, 8, 0, 300, 1)
                       + P("<I", 0xFFFFFFFF)]),
            (b"SPRD", [P("<II", 0xAA, 9), P("<I", 0xFFFFFFFF)]),
            (b"PLAY", [P("<4I", 0xAA, 0, 0, 0)]),
            (b"GROU", [P("<4I", 0xAA, 0xBB, 0xFFFFFFFF, 0xFFFFFFFF)]))

    def test_mapa(self):
        for v in (9, 10):
            m = as1.ler_mapa(as1.Res(self.mapa(v)))
            self.assertEqual(m["tamanho"], (20, 9))
            self.assertEqual(m["grade"], {"colunas": 3, "linhas": 2,
                                          "z_min": -4, "z_max": 16})
            self.assertEqual(m["sprites"], [{"id": 0xAA, "nvid": 5,
                                             "pos": (10, 8, 0), "direcao": 44,
                                             "exercito": 1}])
            self.assertEqual(m["estados"], [{"id": 0xAA, "bruto": "09000000"}])
            self.assertEqual(m["grupos"], [[0xAA, 0xBB]])

    def test_mapa_antigo(self):
        m = as1.ler_mapa(as1.Res(res(
            b"MAP ", (b"HEAD", [P("<iihhIi", 16, 8, 1, 2, 5, 3)]),
            (b"SPR ", [P("<I4hBB", 7, 2, 3, 4, 5, 6, 0)
                       + P("<I", 0xFFFFFFFF)]))))
        self.assertEqual(m["sprites"][0]["pos"], (3, 4, 5))
        self.assertEqual(m["versao"], 3)

    def test_menu(self):
        s = P("<Ii3fii", 1, 9, 5, 6, 0, 0, 0)
        m = as1.ler_menu(as1.Res(res(
            b"MENU", (b"HEAD", [P("<5i", 10, 800, 600, 0, 0)]),
            (b"SPR ", [s + b"\7", P("<I", 0xFFFFFFFF)]))))
        self.assertEqual(m["sprites"][0]["estado_bruto"], "07")
        self.assertEqual(m["tamanho"], (800, 600))

    def test_linha_de_comando(self):
        with tempfile.TemporaryDirectory() as t:
            mapa, vid = os.path.join(t, "a.map"), os.path.join(t, "a.vid")
            with open(mapa, "wb") as f:
                f.write(self.mapa())
            with open(vid, "wb") as f:
                d = rle([5, None, None, 6], 2, 2)
                f.write(res(b"VID ", cabeca(1, 1, 2, 2),
                            (b"DATA", [P("<I", len(d)) + d])))
            with contextlib.redirect_stdout(io.StringIO()) as s:
                as1.main(["info", vid])
                as1.main(["mapa", mapa, "--relevo", os.path.join(t, "r.png")])
                as1.main(["quadros", vid, "-o", os.path.join(t, "q")])
            self.assertIn("sprite 2x2, 1 quadro(s)", s.getvalue())
            for p in ("r.png", "q/0000.png"):
                with open(os.path.join(t, p), "rb") as f:
                    self.assertEqual(f.read(8), b"\x89PNG\r\n\x1a\n")


if __name__ == "__main__":
    unittest.main()
