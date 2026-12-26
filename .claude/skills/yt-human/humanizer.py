#!/usr/bin/env python3
"""humanizer.py - take the AI tells out of a YouTube script, description or reply, then score how human it reads.

  python3 humanizer.py clean draft.txt              cleaned text on screen, what changed underneath
  python3 humanizer.py clean draft.txt -o post.txt  cleaned text saved to post.txt
  python3 humanizer.py score post.txt               the five checks and a verdict
  python3 humanizer.py score draft.txt post.txt     both, and how much it moved

Use - instead of a file name to read from stdin. Plain Python 3, no installs, nothing leaves the machine.
The word lists live in words.json next to this file: edit them.
"""

import difflib
import json
import math
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))

ODD_SPACES = set('            　')
LINE_BREAKS = set('  ')
CURLY_SINGLE = '‘’‚‛′'
CURLY_DOUBLE = '“”„‟″'
EM, EN, ELLIPSIS = '—', '–', '…'
URL = re.compile(r"(?:https?://|www\.)\S+|\b[\w-]+(?:\.[\w-]+)+/\S*")
WORD = re.compile(r"[A-Za-z0-9][\w'-]*")
MASK_OPEN, MASK_CLOSE, CAP = '', '', ''


# ---------------------------------------------------------------- helpers

def read(path):
    if path == '-':
        return sys.stdin.read()
    with open(path, encoding='utf-8') as f:
        return f.read()


def load_words():
    with open(os.path.join(HERE, 'words.json'), encoding='utf-8') as f:
        data = json.load(f)
    return data.get('swap', {}), data.get('cut', []), data.get('watch', [])


def phrase_re(phrase):
    body = r'\s+'.join(re.escape(p) for p in phrase.split())
    return r"(?<![\w'])" + body + r"(?![\w'])"


def line_of(text, pos):
    return text.count('\n', 0, pos) + 1


def mask_urls(text):
    found = []

    def keep(m):
        found.append(m.group(0))
        return f'{MASK_OPEN}{len(found) - 1}{MASK_CLOSE}'

    return URL.sub(keep, text), found


def unmask(text, found):
    return re.sub(MASK_OPEN + r'(\d+)' + MASK_CLOSE, lambda m: found[int(m.group(1))], text)


def is_emoji_side(ch):
    return ord(ch) >= 0x2190 and not ch.isalnum()


def hidden_chars(text):
    """Positions of format characters a keyboard doesn't type. A joiner inside an emoji sequence is kept."""
    out = []
    for i, ch in enumerate(text):
        if unicodedata.category(ch) != 'Cf':
            continue
        if ch == '‍' and 0 < i < len(text) - 1 and is_emoji_side(text[i - 1]) and is_emoji_side(text[i + 1]):
            continue
        out.append(i)
    return out


def match_case(src, rep):
    if len(src) > 1 and src.isupper():
        return rep.upper()
    if src[:1].isupper():
        return rep[:1].upper() + rep[1:]
    return rep


# ---------------------------------------------------------------- the checks a person has to make

def flags(text):
    """Shapes that read as written by a model. Reported, never rewritten: fixing them needs judgement."""
    found = []
    lines = text.split('\n')
    rules = [  # (group, pattern, why): one finding per group per line
        ('contrast', r"\b(?:not|isn't|aren't|wasn't|weren't)\s+(?:just|only|merely|simply)\b", 'says what it isn\'t before what it is ("not just")'),
        ('contrast', r"\b(?:it's|this is|that's|this isn't|it isn't)\s+not\b[^.!?\n]{1,60}[.!?]\s+(?:it's|this is|that's)\b", 'a "this isn\'t X. It\'s Y." pair'),
        ('question', r"^\s*(?:thoughts|agree|agreed|who else|anyone else|am i wrong|what do you think|right)\?\s*$", 'a reflex closer that asks for engagement'),
        ('question', r"^\s*(?:the\s+)?[\w'-]+(?:\s+[\w'-]+)?\?\s*$", 'a one-line question used as a reveal ("The result?")'),
        ('announce', r"\bhere'?s\s+(?:the\s+(?:thing|kicker|truth|catch|secret|deal|twist)|why\b|what\s+(?:happened|i\s+learned))", 'announces the point instead of making it'),
        ('announce', r"\b(?:i'm|i am)\s+(?:thrilled|excited|humbled|honored|honoured|delighted)\s+to\s+(?:share|announce)", 'a stock announcement opener'),
        ('preamble', r"\b(?:in (?:this|today'?s) (?:video|episode)|without further ado|watch (?:till|until|to) the end|wait for it|make sure to (?:like|subscribe)|smash (?:that|the) like)\b", 'a stock video preamble: say the thing instead of announcing it'),
        ('three', r"\b\w+,\s+\w+,?\s+(?:and|or)\s+\w+\b[.!]?\s*$", 'ends on a list of three, check it isn\'t there for rhythm'),
    ]
    for n, line in enumerate(lines, 1):
        done = set()
        for group, pattern, why in rules:
            if group not in done and re.search(pattern, line, re.I):
                found.append((n, why))
                done.add(group)
    tags = re.findall(r'(?<![\w#])#\w+', text)
    if len(tags) > 15:
        found.append((0, f'{len(tags)} hashtags: YouTube shows three above the title, and over 15 reads as spam'))
    loud = re.findall('[\U0001F680\U0001F525\U0001F4A1✨\U0001F3AF\U0001F447✅\U0001F4C8\U0001F64C\U0001F4AF]', text)
    if loud:
        found.append((0, f'{len(loud)} stock emoji (rocket, fire, bulb, sparkles and the like)'))
    lengths = [len(l.strip()) for l in lines if len(l.strip()) > 20]
    if len(lengths) >= 5:
        mean = sum(lengths) / len(lengths)
        sd = math.sqrt(sum((x - mean) ** 2 for x in lengths) / len(lengths))
        if mean and sd / mean < 0.22:
            found.append((0, 'every line is about the same length'))
    return found


# ---------------------------------------------------------------- clean

def clean(text):
    swap, cut, _ = load_words()
    report = {'hidden': 0, 'spaces': 0, 'dashes': 0, 'quotes': 0, 'other': 0, 'swaps': [], 'cuts': []}

    # 1. characters nobody types
    drop = set(hidden_chars(text))
    out = []
    for i, ch in enumerate(text):
        if i in drop:
            report['hidden'] += 1
        elif ch in ODD_SPACES:
            out.append(' ')
            report['spaces'] += 1
        elif ch in LINE_BREAKS:
            out.append('\n')
            report['spaces'] += 1
        else:
            out.append(ch)
    text = ''.join(out)

    # 2. punctuation a keyboard doesn't make
    text, n = re.subn(r'^([ \t]*)[' + EM + EN + r'•●▪◦‣][ \t]*', r'\1- ', text, flags=re.M)
    report['other'] += n
    text, n = re.subn(r'[ \t]*' + EM + r'[ \t]*|[ \t]+' + EN + r'[ \t]+', ', ', text)
    report['dashes'] += n
    text, n = re.subn(EN, '-', text)
    report['other'] += n
    text, n = re.subn('[' + CURLY_SINGLE + ']', "'", text)
    report['quotes'] += n
    text, n = re.subn('[' + CURLY_DOUBLE + ']', '"', text)
    report['quotes'] += n
    text, n = re.subn(ELLIPSIS, '...', text)
    report['other'] += n

    # 3. words and filler, with links left alone
    text, urls = mask_urls(text)
    for key in sorted(swap, key=len, reverse=True):
        rep = swap[key]

        def do_swap(m, rep=rep):
            new = match_case(m.group(0), rep)
            report['swaps'].append((line_of(m.string, m.start()), m.group(0), new))
            return new

        text = re.sub(phrase_re(key), do_swap, text, flags=re.I)

    for phrase in sorted(cut, key=len, reverse=True):
        pattern = r'(,[ \t]*)?' + phrase_re(phrase) + r'[ \t]*([,:;.!]?)[ \t]*'

        def do_cut(m):
            report['cuts'].append((line_of(m.string, m.start()), m.group(0).strip(' ,:;.!')))
            before, after = m.group(1), m.group(2)
            cap = CAP if m.group(0).lstrip(', \t')[:1].isupper() else ''
            prev = m.string[:m.start()].rstrip(' \t')
            sentence_start = not prev or prev[-1] in '.!?\n' or prev.endswith(MASK_CLOSE)
            if before:
                if after == ',':
                    return ' '          # "Teams, at the end of the day, need" -> "Teams need"
                if after in ('.', '!', ':', ';'):
                    return after + ' '  # ", let that sink in." -> "."
                return ', '             # "Also, it is important to note that we" -> "Also, we"
            if after in ('.', '!'):
                return cap if sentence_start else after + ' '
            return cap if sentence_start else ''

        text = re.sub(pattern, do_cut, text, flags=re.I)
    text = unmask(text, urls)

    # 4. tidy what the cuts and swaps left behind
    text = re.sub(r'[ \t]+([,.;:!?])', r'\1', text)
    text = re.sub(r',[ \t]*([,.;:!?])', r'\1', text)
    text = re.sub(r'([.!?])[ \t]*,', r'\1', text)
    text = re.sub(r'(?<=\S)[ \t]{2,}', ' ', text)

    def capitalise(m):
        return m.group(1) + m.group(2).upper()

    text = re.sub(r'((?:^|[.!?]\s+|\n)[ \t]*)' + CAP + r'[ \t]*([^\W\d_])', capitalise, text)
    text = text.replace(CAP, '')
    text = '\n'.join(l.rstrip() for l in text.split('\n'))
    text = re.sub(r'\n{3,}', '\n\n', text).strip('\n') + '\n'
    return text, report


def print_report(name, before, after, report, out=sys.stderr):
    p = lambda s='': print(s, file=out)
    p(f'CLEANED  {name}')
    bits = [f"{report['hidden']} hidden characters removed", f"{report['spaces']} odd spaces fixed",
            f"{report['dashes']} em dashes to commas", f"{report['quotes']} curly quotes straightened",
            f"{report['other']} other marks (bullets, en dashes, ellipses)"]
    for b in bits:
        if not b.startswith('0 '):
            p('  ' + b)
    if report['swaps']:
        p(f"  words swapped ({len(report['swaps'])}):")
        for line, old, new in sorted(report['swaps']):
            p(f'    line {line:<3} {old} -> {new}')
    if report['cuts']:
        p(f"  filler cut ({len(report['cuts'])}):")
        for line, old in sorted(report['cuts']):
            p(f'    line {line:<3} "{old}"')
    found = flags(after)
    if found:
        p(f'  rewrite these yourself ({len(found)}):')
        for line, why in found:
            p(f"    {'line ' + str(line) if line else 'whole post':<9} {why}")
    a, b = before.splitlines(), after.splitlines()
    changed = sum(1 for d in difflib.ndiff(a, b) if d.startswith('+ '))
    p(f'  lines changed: {changed} of {len(b)}')
    if report['swaps'] or report['cuts']:
        p('  Read every swap and cut in its sentence: the script matches words, it does not read meaning.')


# ---------------------------------------------------------------- score

SPELLED = re.compile(r"\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|"
                     r"sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|dozen|twice)\b", re.I)
WHEN = re.compile(r"\b(?:january|february|march|april|june|july|august|september|october|november|december|"
                  r"monday|tuesday|wednesday|thursday|friday|saturday|sunday|yesterday|today|tonight)\b", re.I)
CONTRACTION = re.compile(r"\b(?:i'm|i've|i'll|i'd|you're|you've|you'll|we're|we've|we'll|they're|it's|that's|there's|"
                         r"here's|what's|who's|let's|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|can't|couldn't|"
                         r"won't|wouldn't|shouldn't|haven't|hasn't|hadn't)\b", re.I)
SPELLED_OUT = re.compile(r"\b(?:i am|i have|i will|you are|we are|they are|it is|that is|there is|do not|does not|"
                         r"did not|is not|are not|was not|were not|cannot|could not|will not|would not|should not|"
                         r"have not|has not|had not|let us)\b", re.I)
PERSON = re.compile(r"\b(?:i|me|my|we|our|us|you|your)\b", re.I)


def clamp(x):
    return max(0.0, min(100.0, x))


def sentence_lengths(text):
    out = []
    for line in text.split('\n'):
        for s in re.split(r'(?<=[.!?])\s+', line.strip()):
            n = len(WORD.findall(s))
            if n:
                out.append(n)
    return out


def score(text):
    swap, cut, watch = load_words()
    raw = text
    plain, _ = mask_urls(text.replace('’', "'").replace('‘', "'"))
    words = WORD.findall(plain)
    nw = max(len(words), 1)
    checks = {}

    # BURSTINESS: people mix long and short sentences, models keep them even
    lens = sentence_lengths(plain)
    if len(lens) < 4:
        checks['BURSTINESS'] = (50.0, 'too few sentences to judge')
    else:
        mean = sum(lens) / len(lens)
        cv = math.sqrt(sum((x - mean) ** 2 for x in lens) / len(lens)) / mean
        checks['BURSTINESS'] = (clamp((cv - 0.2) / 0.5 * 100), 'sentence lengths too even' if cv < 0.45 else '')

    # SPECIFICITY: numbers, names, days, things you could check
    specifics = len(re.findall(r'\b\d', plain)) + len(SPELLED.findall(plain)) + len(WHEN.findall(plain))
    for line in plain.split('\n'):
        for s in re.split(r'(?<=[.!?])\s+', line.strip()):
            toks = re.findall(r"(?<![#\w])[A-Za-z][\w'-]*", s)
            for i, tok in enumerate(toks):
                inner_caps = any(c.isupper() for c in tok[1:])
                if tok == 'I' or tok.lower() in ('i', "i'm", "i've", "i'll", "i'd"):
                    continue
                if inner_caps or (i > 0 and tok[0].isupper()):
                    specifics += 1
    rate = specifics / nw * 100
    if nw < 25:
        checks['SPECIFICITY'] = (50.0, 'too few words to judge')
    else:
        checks['SPECIFICITY'] = (clamp(rate / 6 * 100), 'few numbers or names' if rate < 3 else '')

    # SLOP DENSITY: the stock words and filler from words.json
    terms = sorted(list(swap) + list(cut) + list(watch), key=len, reverse=True)
    hits = []
    if terms:
        combined = re.compile('|'.join(phrase_re(t) for t in terms), re.I)
        hits = [m.group(0).lower() for m in combined.finditer(plain)]
    per100 = len(hits) / nw * 100
    note = ''
    if hits:
        shown = ', '.join(dict.fromkeys(hits))
        note = f"{len(hits)} AI word{'s' if len(hits) > 1 else ''}: {shown[:60]}{'...' if len(shown) > 60 else ''}"
    checks['SLOP DENSITY'] = (clamp(100 - per100 * 30), note)

    # FINGERPRINT: marks a keyboard doesn't make
    hidden = len(hidden_chars(raw)) + sum(ch in ODD_SPACES or ch in LINE_BREAKS for ch in raw)
    dashes = raw.count(EM) + len(re.findall(r'\s' + EN + r'\s', raw))
    curly = sum(raw.count(c) for c in CURLY_SINGLE + CURLY_DOUBLE)
    dots = raw.count(ELLIPSIS)
    marks = hidden * 3 + dashes + curly + dots
    fp = clamp(100 - marks / max(len(raw), 1) * 1000 * 12)
    if hidden:
        fp = min(fp, 25.0)
    parts = [f'{n} {w}' for n, w in ((hidden, 'hidden'), (dashes, 'em dash' + ('es' if dashes != 1 else '')),
                                       (curly, 'curly quote' + ('s' if curly != 1 else '')), (dots, 'ellipsis char')) if n]
    checks['FINGERPRINT'] = (fp, ', '.join(parts))

    # VOICE: contractions, a person in the text, no staged shapes
    c, f = len(CONTRACTION.findall(plain)), len(SPELLED_OUT.findall(plain))
    ratio = c / (c + f) if c + f else 0.6
    person = 1.0 if PERSON.search(plain) else 0.0
    shapes = len(flags(text))
    voice = clamp(30 + 45 * ratio + 25 * person - 10 * shapes)
    vnote = []
    if f > c:
        vnote.append('more "do not" than "don\'t"')
    if not person:
        vnote.append('no I, we or you')
    if shapes:
        vnote.append(f"{shapes} shape{'s' if shapes > 1 else ''} to rewrite")
    checks['VOICE'] = (voice, ', '.join(vnote))

    values = [v for v, _ in checks.values()]
    overall = sum(values) / len(values)
    weakest = min(checks, key=lambda k: checks[k][0])
    low = checks[weakest][0]
    if nw < 25:
        verdict = 'TOO SHORT TO SCORE: go by the notes'
    elif overall >= 75 and low >= 60:
        verdict = 'PASS'
    elif overall < 55 or low < 30:
        verdict = 'FLAGGED'
    else:
        verdict = 'REVIEW'
    return checks, overall, weakest, verdict


def bar(v, width=20):
    full = int(round(v / 100 * width))
    return '[' + '#' * full + '-' * (width - full) + ']'


def print_score(name, result):
    checks, overall, weakest, verdict = result
    print(f'HUMAN SCORE  {name}')
    for k, (v, note) in checks.items():
        print(f'  {k:<13} {bar(v)} {v:5.0f}   {note}'.rstrip())
    print('  ' + '-' * 52)
    print(f'  OVERALL {overall:.0f}   weakest: {weakest}   {verdict}')


# ---------------------------------------------------------------- main

def main(argv):
    if len(argv) < 2 or argv[0] not in ('clean', 'score'):
        print(__doc__.strip())
        return 2
    cmd, args = argv[0], argv[1:]
    if cmd == 'clean':
        out_path = None
        if '-o' in args:
            i = args.index('-o')
            out_path = args[i + 1]
            args = args[:i] + args[i + 2:]
        before = read(args[0])
        after, report = clean(before)
        if out_path:
            with open(out_path, 'w', encoding='utf-8') as f:
                f.write(after)
        else:
            sys.stdout.write(after)
        print_report(args[0], before, after, report, out=sys.stdout if out_path else sys.stderr)
        if out_path:
            print(f'  saved to {out_path}')
        return 0
    results = [(a, score(read(a))) for a in args[:2]]
    for i, (name, res) in enumerate(results):
        if i:
            print()
        print_score(name, res)
    if len(results) == 2:
        a, b = results[0][1][1], results[1][1][1]
        print(f'\n  CHANGE  {a:.0f} -> {b:.0f}  ({b - a:+.0f})')
    print('\nThese are five checks run on this machine. They are not GPTZero or any other detector,')
    print('and no score can promise a post will never be flagged.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
