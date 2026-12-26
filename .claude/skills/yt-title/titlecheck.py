#!/usr/bin/env python3
"""titlecheck.py - list the thirty title formulas, and check titles the way YouTube and a phone show them.

  python3 titlecheck.py formulas            the thirty formulas, with an example each
  python3 titlecheck.py check titles.txt    one title a line (or - for stdin)
  python3 titlecheck.py check "My Title"    a single title

Checks: YouTube refuses titles over 100 characters and the characters < and >. Phones cut a title
at around 60 characters, so anything longer loses its end in search and suggested. More than two
words in capitals reads as shouting. The same title twice is flagged.
Plain Python 3, no installs. Sends nothing anywhere.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LIMIT = 100       # YouTube's own limit
PHONE = 60        # about where a phone cuts the title off


def formulas():
    with open(os.path.join(HERE, 'titles.json'), encoding='utf-8') as f:
        return json.load(f)


def check(title):
    notes, ok = [], True
    n = len(title)
    if n == 0:
        return False, ['empty']
    if n > LIMIT:
        ok = False
        notes.append(f'{n} characters: YouTube takes {LIMIT} at most')
    elif n > PHONE:
        notes.append(f'{n} characters: a phone cuts it near {PHONE} ("{title[:PHONE - 3].rstrip()}...")')
    if '<' in title or '>' in title:
        ok = False
        notes.append('YouTube does not allow < or > in a title')
    caps = [w for w in re.findall(r"[A-Za-z']+", title) if len(w) > 2 and w.isupper()]
    if len(caps) > 2:
        notes.append(f'{len(caps)} words in capitals reads as shouting: {" ".join(caps)}')
    if title != title.strip():
        notes.append('spaces at the start or end')
    if re.search(r'[!?]{2,}', title):
        notes.append('repeated ! or ?')
    return ok, notes


def read_titles(args):
    if len(args) == 1 and args[0] == '-':
        return [l.strip('\n') for l in sys.stdin if l.strip()]
    if len(args) == 1 and os.path.isfile(args[0]):
        with open(args[0], encoding='utf-8') as f:
            return [l.rstrip('\n') for l in f if l.strip()]
    return [' '.join(args)]


def main(argv):
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__.strip())
        return 0
    cmd, rest = argv[0], argv[1:]
    if cmd == 'formulas':
        for f in formulas():
            print(f'{f["id"]:>2}  {f["name"]:<34} e.g. {f["example"]}')
        return 0
    if cmd == 'check':
        titles = read_titles(rest)
        if not titles:
            print('no titles given')
            return 2
        seen, bad = {}, 0
        for i, t in enumerate(titles, 1):
            ok, notes = check(t)
            key = t.strip().lower()
            if key in seen:
                notes.append(f'same as title {seen[key]}')
            seen.setdefault(key, i)
            mark = 'ok ' if ok and not notes else ('!! ' if not ok else '-- ')
            bad += 0 if ok else 1
            print(f'{mark}{i:>2}. {t}  ({len(t)})')
            for n in notes:
                print(f'       {n}')
        print(f'\n{len(titles)} titles, {bad} YouTube would refuse, '
              f'{sum(1 for t in titles if PHONE < len(t) <= LIMIT)} cut on a phone')
        return 1 if bad else 0
    print(f'unknown command: {cmd}\n')
    print(__doc__.strip())
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
