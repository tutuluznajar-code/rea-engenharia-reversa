#!/usr/bin/env python3
"""retention.py - find the exact seconds people stop watching, and what was being said right then.

  python3 retention.py drops curve.txt [--srt video.srt] [--top 3]
      curve.txt is the audience retention graph as points, one a line: a time and the percent still
      watching, like "0:42 61%" or "42,61". It ranks the steepest drops (the intro's normal slide
      included, marked), the spikes where people rewatch, and prints the transcript at each.

  python3 retention.py note "Video title" 0:42 "why they left" "the fix"
      Adds one finding to ~/.claude/youtube/retention-notes.md, which yt-script reads before writing.

Plain Python 3, no installs. Sends nothing anywhere.
"""
import argparse
import datetime
import os
import re
import sys

NOTES = os.path.join(os.path.expanduser('~'), '.claude', 'youtube', 'retention-notes.md')
INTRO = 30  # seconds: every video loses people at the start; drops in here are compared, not alarmed on


def secs(s):
    s = s.strip().replace(',', '.')
    v = 0.0
    for p in s.split(':'):
        v = v * 60 + float(p)
    return v


def clock(t):
    t = int(round(t))
    return f'{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}' if t >= 3600 else f'{t // 60}:{t % 60:02d}'


def read_curve(path):
    pts = []
    with open(path, encoding='utf-8-sig') as f:
        for line in f:
            m = re.match(r'\s*([\d:.]+)\s*[,;\t ]\s*([\d.]+)\s*%?', line)
            if m:
                pts.append((secs(m.group(1)), float(m.group(2))))
    pts.sort()
    out = []
    for t, p in pts:
        if out and t == out[-1][0]:
            continue
        out.append((t, p))
    return out


def read_plain(text):
    """A transcript copied from YouTube's "Show transcript": a time, then its words (same line or next)."""
    starts, pending = [], None
    for line in text.split('\n'):
        line = line.strip()
        if not line:
            continue
        m = re.match(r'^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*(.*)$', line)
        if m:
            pending = secs(m.group(1))
            if m.group(2):
                starts.append((pending, m.group(2))); pending = None
        elif pending is not None:
            starts.append((pending, line)); pending = None
        elif starts:
            starts[-1] = (starts[-1][0], starts[-1][1] + ' ' + line)
    return [(t, min(starts[i + 1][0], t + 10) if i + 1 < len(starts) else t + 5, w) for i, (t, w) in enumerate(starts)]


def read_srt(path):
    with open(path, encoding='utf-8-sig') as f:
        text = f.read().replace('\r\n', '\n')
    if '-->' not in text:
        return read_plain(text)
    cues = []
    for block in re.split(r'\n\s*\n', text.strip()):
        lines = block.strip().split('\n')
        for i, line in enumerate(lines):
            m = re.match(r'\s*([\d:.,]+)\s*-->\s*([\d:.,]+)', line)
            if m:
                words = re.sub(r'<[^>]+>', '', ' '.join(l.strip() for l in lines[i + 1:] if l.strip()))
                cues.append((secs(m.group(1)), secs(m.group(2)), words))
                break
    return cues


def said_at(cues, a, b):
    """What was said from a little before the drop to its end: people leave on what they just heard."""
    lo = max(0.0, a - 4)
    return ' '.join(w for s, e, w in cues if e > lo and s < b + 0.5)


def drops(curve, cues, top):
    if len(curve) < 3:
        sys.exit('need at least three points on the curve')
    steps = []
    for (t0, p0), (t1, p1) in zip(curve, curve[1:]):
        dt = max(t1 - t0, 0.001)
        steps.append({'a': t0, 'b': t1, 'from': p0, 'to': p1, 'rate': (p0 - p1) / dt * 10})
    # the video's usual slide: the median fall per 10 s after the start
    body = sorted(s['rate'] for s in steps if s['a'] >= INTRO and s['rate'] > 0) or [0.0]
    typical = body[len(body) // 2]
    steep = max(3 * typical, 1.5)
    # a drop is a run of steps falling much faster than that; neighbours join into one
    falls, cur = [], None
    for i, s in enumerate(steps):
        if s['a'] >= INTRO and s['rate'] >= steep:
            if cur and abs(cur['b'] - s['a']) < 1e-6:
                cur.update(b=s['b'], to=s['to'])
            else:
                cur = dict(s, rose=0.0)
                # right after a rewatch spike, falling back to the old level is not people leaving
                j = i - 1
                while j >= 0 and steps[j]['to'] > steps[j]['from']:
                    cur['rose'] += steps[j]['to'] - steps[j]['from']; j -= 1
                falls.append(cur)
        else:
            cur = None
    for f in falls:
        f['lost'] = f['from'] - f['to'] - f['rose']
        f['rate'] = (f['from'] - f['to']) / max(f['b'] - f['a'], 0.001) * 10
    later = [f for f in falls if f['lost'] >= 1.0]
    intro = [s for s in steps if s['a'] < INTRO]
    ranked = sorted(later, key=lambda f: f['lost'] * f['rate'], reverse=True)[:top]
    spikes, up = [], None
    for st in steps:
        if st['to'] > st['from']:
            if up and abs(up['b'] - st['a']) < 1e-6:
                up.update(b=st['b'], to=st['to'])
            else:
                up = dict(st); spikes.append(up)
        else:
            up = None
    spikes = sorted((x for x in spikes if x['to'] - x['from'] >= 1.0), key=lambda x: x['to'] - x['from'], reverse=True)

    end = curve[-1]
    print(f'{len(curve)} points, {clock(curve[0][0])} to {clock(end[0])}; '
          f'{end[1]:.0f}% still watching at the end')
    if intro:
        lost = curve[0][1] - min(p for t, p in curve if t <= INTRO)
        print(f'\nFirst {INTRO} s: {lost:.0f} points gone (every video loses people here; the hook decides how many)')
    print('\nSteepest drops after the start:' if ranked else '\nNo sharp drops after the start: a smooth slide.')
    for i, f in enumerate(ranked, 1):
        sharp = f['rate'] / typical if typical > 0 else 0
        print(f'\n{i}. {clock(f["a"])} to {clock(f["b"])}: {f["from"]:.0f}% to {f["to"]:.0f}% '
              f'(-{f["lost"]:.0f} points' + (f', {sharp:.1f}x the usual slide' if sharp >= 1.5 else '') + ')')
        if cues:
            print(f'   said: "{said_at(cues, f["a"], f["b"]) or "(nothing in the transcript here)"}"')
    if spikes:
        print('\nRewatched (the line goes up: people skipped back to see it again):')
        for s in spikes[:3]:
            line = f'   {clock(s["a"])} to {clock(s["b"])}: +{s["to"] - s["from"]:.0f} point{"s" if round(s["to"] - s["from"]) != 1 else ""}'
            if cues:
                line += f'  "{said_at(cues, s["a"], s["b"])}"'
            print(line)


def note(title, at, why, fix):
    os.makedirs(os.path.dirname(NOTES), exist_ok=True)
    new = not os.path.exists(NOTES)
    with open(NOTES, 'a', encoding='utf-8') as f:
        if new:
            f.write('# Retention notes\n\nWhere viewers left, why, and the fix. yt-script reads this before every script.\n')
        f.write(f'\n- **{datetime.date.today().isoformat()}, {title}, {at}:** {why}. Fix: {fix}.\n')
    print(f'added to {NOTES}')


def main():
    ap = argparse.ArgumentParser(description='Find where people stop watching.')
    sub = ap.add_subparsers(dest='cmd')
    d = sub.add_parser('drops'); d.add_argument('curve'); d.add_argument('--srt'); d.add_argument('--top', type=int, default=3)
    n = sub.add_parser('note'); n.add_argument('title'); n.add_argument('at'); n.add_argument('why'); n.add_argument('fix')
    args = ap.parse_args()
    if args.cmd == 'drops':
        drops(read_curve(args.curve), read_srt(args.srt) if args.srt else [], args.top)
    elif args.cmd == 'note':
        note(args.title, args.at, args.why.rstrip('.'), args.fix.rstrip('.'))
    else:
        print(__doc__.strip())


if __name__ == '__main__':
    main()
