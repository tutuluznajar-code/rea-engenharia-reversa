#!/usr/bin/env python3
"""seocheck.py - check a YouTube description, its chapters and tags against YouTube's own rules.

  python3 seocheck.py description description.txt [--length 12:48] [--words "editing, beginners"]
      The whole description: length, what shows before "...more", hashtags, and the chapters in it.

  python3 seocheck.py chapters description.txt [--length 12:48]
      Only the chapters: first at 0:00, at least three, each ten seconds or longer, in order.

  python3 seocheck.py tags tags.txt          (or: tags "video editing, capcut, beginners")
      Tags: 500 characters in all at most.

Plain Python 3, no installs. Sends nothing anywhere.
"""
import argparse
import os
import re
import sys

DESC_MAX = 5000      # YouTube's description limit
PREVIEW = 150        # roughly what search and the watch page show before "...more"
TAGS_MAX = 500       # YouTube's limit for all tags together
CHAPTER_MIN = 10     # seconds
HASHTAGS_SHOWN = 3   # the first three appear above the title
HASHTAGS_MAX = 60    # past this YouTube ignores every hashtag on the video

STAMP = re.compile(r'^\s*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|.)]?\s*(.*)$')


def secs(s):
    v = 0
    for p in s.split(':'):
        v = v * 60 + int(p)
    return v


def clock(t):
    return f'{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}' if t >= 3600 else f'{t // 60}:{t % 60:02d}'


def read(arg):
    if os.path.isfile(arg):
        with open(arg, encoding='utf-8-sig') as f:
            return f.read()
    return arg


def chapters(text, length=None):
    found = []
    for line in text.splitlines():
        m = STAMP.match(line)
        if m:
            found.append((secs(m.group(1)), m.group(2).strip() or '(no name)'))
    problems = []
    if not found:
        return found, ['no chapters: lines that start with a time, like "0:00 Intro"']
    if found[0][0] != 0:
        problems.append(f'the first chapter starts at {clock(found[0][0])}: it has to be 0:00')
    if len(found) < 3:
        problems.append(f'{len(found)} chapters: YouTube needs at least 3')
    for (a, name), (b, _) in zip(found, found[1:]):
        if b <= a:
            problems.append(f'{clock(b)} comes after {clock(a)}: chapters must go in order')
        elif b - a < CHAPTER_MIN:
            problems.append(f'"{name}" is {b - a} s long: each chapter needs {CHAPTER_MIN} s or more')
    if length is not None:
        last, name = found[-1]
        if last >= length:
            problems.append(f'"{name}" starts at {clock(last)}, after the video ends ({clock(length)})')
        elif length - last < CHAPTER_MIN:
            problems.append(f'"{name}" is {length - last} s long: each chapter needs {CHAPTER_MIN} s or more')
    return found, problems


def report_chapters(text, length):
    found, problems = chapters(text, length)
    for t, name in found:
        print(f'   {clock(t):>7}  {name}')
    for p in problems:
        print(f'!! {p}')
    if not problems:
        print(f'ok {len(found)} chapters, YouTube will show them')
    return problems


def description(text, length, words):
    bad = []
    n = len(text)
    print(f'{n} characters' + (f' (YouTube takes {DESC_MAX} at most)' if n > DESC_MAX else ''))
    if n > DESC_MAX:
        bad.append('too long')
    if '<' in text or '>' in text:
        print('!! YouTube does not allow < or > in a description')
        bad.append('angle brackets')
    preview = ' '.join(text.strip().split())[:PREVIEW]
    print(f'\nShown before "...more":\n   {preview}...')
    if words:
        missing = [w for w in words if w.lower() not in preview.lower()]
        for w in missing:
            print(f'-- "{w}" is not in the first {PREVIEW} characters, where search and viewers see it')
        if not missing:
            print(f'ok all {len(words)} search words are in the first {PREVIEW} characters')
    tags = re.findall(r'(?<![\w#])#(\w+)', text)
    print(f'\n{len(tags)} hashtags' + (f': the first {HASHTAGS_SHOWN} show above the title ({", ".join("#" + t for t in tags[:HASHTAGS_SHOWN])})' if tags else ''))
    if len(tags) > HASHTAGS_MAX:
        print(f'!! over {HASHTAGS_MAX}: YouTube ignores every hashtag on the video')
        bad.append('hashtags')
    elif len(tags) > 15:
        print('-- more than 15 reads as spam; 3 is plenty')
    print('\nChapters:')
    found, _ = chapters(text)
    if found:
        bad += report_chapters(text, length)
    else:
        print('-- no chapters (lines like "0:00 Intro"); videos with chapters can show them in search')
    return 1 if bad else 0


def tags(arg):
    raw = read(arg)
    items = [t.strip() for t in re.split(r'[,\n]', raw) if t.strip()]
    total = sum(len(t) + (2 if ' ' in t else 0) for t in items) + max(0, len(items) - 1)
    print(f'{len(items)} tags, {total} characters as YouTube counts them (limit {TAGS_MAX})')
    if total > TAGS_MAX:
        print(f'!! {total - TAGS_MAX} characters over: cut the weakest tags')
        return 1
    print('ok')
    return 0


def main():
    ap = argparse.ArgumentParser(description="Check a YouTube description, chapters and tags.")
    sub = ap.add_subparsers(dest='cmd')
    d = sub.add_parser('description'); d.add_argument('file'); d.add_argument('--length'); d.add_argument('--words')
    c = sub.add_parser('chapters'); c.add_argument('file'); c.add_argument('--length')
    t = sub.add_parser('tags'); t.add_argument('tags')
    args = ap.parse_args()
    length = secs(args.length) if getattr(args, 'length', None) else None
    if args.cmd == 'description':
        words = [w.strip() for w in args.words.split(',') if w.strip()] if args.words else []
        sys.exit(description(read(args.file), length, words))
    if args.cmd == 'chapters':
        sys.exit(1 if report_chapters(read(args.file), length) else 0)
    if args.cmd == 'tags':
        sys.exit(tags(args.tags))
    print(__doc__.strip())


if __name__ == '__main__':
    main()
