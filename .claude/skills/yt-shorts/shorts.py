#!/usr/bin/env python3
"""shorts.py - cut Shorts out of a long video: vertical 1080x1920, with captions burned in.

  python3 shorts.py lines talk.srt
      The transcript with times, one caption a line, to find the strongest moments.

  python3 shorts.py cut long.mp4 --start 4:12 --end 4:58 -o short-1.mp4 [--srt talk.srt] [--x 0.5]
      Cuts 4:12 to 4:58, crops it to 9:16 (--x 0 = left edge of the frame, 1 = right edge, 0.5 = middle),
      scales it to 1080x1920 and burns in the captions for those seconds from --srt. It also writes
      short-1.srt next to it, already moved to start at 0:00.

  python3 shorts.py check short-1.mp4 [short-2.mp4 ...]
      Checks shape, length and size.

Times can be 75, 1:15, 01:15 or 00:01:15.5. Needs ffmpeg and ffprobe. Captions are drawn with Chrome,
Edge or Chromium in the background (a blank profile, nothing of yours is opened), or with ffmpeg's
subtitles filter if your ffmpeg has one. Plain Python 3 otherwise. Sends nothing anywhere.
"""
import argparse
import html
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile

W, H = 1080, 1920
SLOT = 240          # height of one caption picture
CAP_Y = 1300        # where captions sit: above the Shorts buttons and title at the bottom
SHORT_MIN, SHORT_MAX = 15, 60


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def need(tool):
    if not shutil.which(tool):
        sys.exit(f'{tool} not found. Install ffmpeg first (Mac: brew install ffmpeg; Windows: winget install ffmpeg; '
                 f'Linux: your package manager), then run this again.')


def secs(s):
    s = str(s).strip().replace(',', '.')
    parts = s.split(':')
    try:
        v = 0.0
        for p in parts:
            v = v * 60 + float(p)
        return v
    except ValueError:
        sys.exit(f'not a time: {s}')


def clock(t, ms=False):
    t = max(0.0, t)
    h, m, s = int(t // 3600), int(t % 3600 // 60), t % 60
    if ms:
        return f'{h:02d}:{m:02d}:{int(s):02d},{int(round((s - int(s)) * 1000)) % 1000:03d}'
    return f'{h}:{m:02d}:{int(s):02d}' if h else f'{m}:{int(s):02d}'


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
                words = ' '.join(l.strip() for l in lines[i + 1:] if l.strip())
                words = re.sub(r'<[^>]+>', '', words)
                if words:
                    cues.append((secs(m.group(1)), secs(m.group(2)), words))
                break
    return cues


def clip_cues(cues, start, end):
    out = []
    for a, b, words in cues:
        if b <= start or a >= end:
            continue
        out.append((max(a, start) - start, min(b, end) - start, words))
    return out


def write_srt(cues, path):
    with open(path, 'w', encoding='utf-8') as f:
        for i, (a, b, words) in enumerate(cues, 1):
            f.write(f'{i}\n{clock(a, True)} --> {clock(b, True)}\n{words}\n\n')


def has_filter(name):
    r = run(['ffmpeg', '-hide_banner', '-filters'])
    return re.search(rf'^\s*\S+\s+{re.escape(name)}\s', r.stdout, re.M) is not None


def find_browser():
    env = os.environ.get('CHROME')
    if env and os.path.exists(env):
        return env
    system, paths = platform.system(), []
    if system == 'Darwin':
        for app in ('Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'):
            paths += [f'/Applications/{app}.app/Contents/MacOS/{app}',
                      os.path.expanduser(f'~/Applications/{app}.app/Contents/MacOS/{app}')]
    elif system == 'Windows':
        for base in (os.environ.get('PROGRAMFILES', ''), os.environ.get('PROGRAMFILES(X86)', ''),
                     os.environ.get('LOCALAPPDATA', '')):
            if base:
                paths += [os.path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'),
                          os.path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]
    for p in paths:
        if os.path.exists(p):
            return p
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'chrome'):
        if shutil.which(name):
            return shutil.which(name)
    return None


def caption_sheet(cues, tmp, browser):
    """All captions on one transparent picture, one SLOT-high strip each, drawn by the browser."""
    rows = ''.join(f'<div class="r"><span>{html.escape(w)}</span></div>' for _, _, w in cues)
    page = os.path.join(tmp, 'captions.html')
    with open(page, 'w', encoding='utf-8') as f:
        f.write(f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;background:transparent;width:{W}px}}
.r{{height:{SLOT}px;display:flex;align-items:center;justify-content:center;padding:0 70px;box-sizing:border-box}}
span{{font-family:"Arial Black","Helvetica Neue",Arial,sans-serif;font-weight:900;font-size:62px;line-height:1.12;
color:#fff;text-align:center;-webkit-text-stroke:10px #000;paint-order:stroke fill;
display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}}
</style></head><body>{rows}</body></html>''')
    png = os.path.join(tmp, 'captions.png')
    cmd = [browser, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
           '--no-default-browser-check', f'--user-data-dir={os.path.join(tmp, "profile")}',
           '--default-background-color=00000000', f'--window-size={W},{SLOT * len(cues)}',
           f'--screenshot={png}', 'file://' + os.path.abspath(page).replace(os.sep, '/')]
    run(cmd, timeout=120)
    if not os.path.exists(png):
        cmd[1] = '--headless'
        run(cmd, timeout=120)
    return png if os.path.exists(png) else None


def cut(video, start, end, out, srt, x):
    need('ffmpeg'); need('ffprobe')
    if not os.path.isfile(video):
        sys.exit(f'no such video: {video}')
    a, b = secs(start), secs(end)
    if b <= a:
        sys.exit('--end has to come after --start')
    length = b - a
    if length < SHORT_MIN or length > SHORT_MAX:
        print(f'note: {length:.0f} s long; this pack aims for {SHORT_MIN} to {SHORT_MAX} s '
              f'(YouTube takes Shorts up to 3 minutes)')
    x = min(1.0, max(0.0, x))
    frame = (f'crop=w=min(iw\\,ih*9/16):h=min(ih\\,iw*16/9):x=(iw-min(iw\\,ih*9/16))*{x:.3f}:y=(ih-min(ih\\,iw*16/9))/2,'
             f'scale={W}:{H},setsar=1')
    cues = clip_cues(read_srt(srt), a, b) if srt else []
    base = os.path.splitext(out)[0]
    if srt:
        write_srt(cues, base + '.srt')
    tmp = tempfile.mkdtemp(prefix='short-')
    try:
        inputs = ['-ss', f'{a:.3f}', '-t', f'{length:.3f}', '-i', video]
        graph, how = f'[0:v]{frame}[v]', 'no captions'
        if cues:
            browser = find_browser()
            sheet = caption_sheet(cues, tmp, browser) if browser else None
            if sheet:
                inputs += ['-loop', '1', '-t', f'{length:.3f}', '-i', sheet]
                n = len(cues)
                parts = [f'[0:v]{frame}[v0]', f'[1:v]format=rgba,split={n}' + ''.join(f'[s{i}]' for i in range(n))]
                for i, (ca, cb, _) in enumerate(cues):
                    parts.append(f'[s{i}]crop={W}:{SLOT}:0:{i * SLOT}[c{i}]')
                    parts.append(f"[v{i}][c{i}]overlay=0:{CAP_Y}:enable='between(t,{ca:.3f},{cb:.3f})'"
                                 + (f'[v{i + 1}]' if i < n - 1 else '[v]'))
                graph, how = ';'.join(parts), f'{n} captions burned in'
            elif has_filter('subtitles'):
                clip = os.path.join(tmp, 'clip.srt')
                write_srt(cues, clip)
                esc = clip.replace('\\', '/').replace(':', '\\:').replace("'", "\\'")
                graph = (f"[0:v]{frame},subtitles='{esc}':force_style='Fontname=Arial Black,Fontsize=16,Outline=3,"
                         f"MarginV=110,Alignment=2'[v]")
                how = f'{len(cues)} captions burned in by ffmpeg'
            else:
                how = f'captions NOT burned in (no Chrome and no ffmpeg subtitles filter): upload {base}.srt in Studio'
        cmd = ['ffmpeg', '-v', 'error', *inputs, '-filter_complex', graph, '-map', '[v]', '-map', '0:a?',
               '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
               '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', '-y', out]
        r = run(cmd)
        if r.returncode:
            sys.exit(f'ffmpeg failed: {r.stderr.strip()[-400:]}')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f'{out}  {clock(a)} to {clock(b)}, {length:.0f} s, {W}x{H}, {how}')


def check(paths):
    need('ffprobe')
    bad = 0
    for p in paths:
        r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height',
                 '-of', 'json', p])
        if r.returncode:
            print(f'!! {p}: cannot read'); bad += 1; continue
        info = json.loads(r.stdout)
        v = next((s for s in info.get('streams', []) if s.get('codec_type') == 'video'), None)
        has_audio = any(s.get('codec_type') == 'audio' for s in info.get('streams', []))
        dur = float(info['format'].get('duration', 0))
        notes = []
        if not v:
            notes.append('no video stream')
        else:
            if v['width'] >= v['height']:
                notes.append(f'{v["width"]}x{v["height"]} is not vertical')
            elif abs(v['width'] / v['height'] - 9 / 16) > 0.02:
                notes.append(f'{v["width"]}x{v["height"]} is not 9:16')
        if dur > 180:
            notes.append(f'{dur:.0f} s: over 3 minutes is not a Short')
        elif not (SHORT_MIN <= dur <= SHORT_MAX):
            notes.append(f'{dur:.0f} s: outside {SHORT_MIN} to {SHORT_MAX} s')
        if not has_audio:
            notes.append('no sound')
        bad += 1 if any('not' in n or 'no video' in n or 'over 3' in n for n in notes) else 0
        dims = f'{v["width"]}x{v["height"]}' if v else '?'
        print(('ok ' if not notes else '-- ') + f'{p}  {dims}, {dur:.1f} s')
        for n in notes:
            print(f'     {n}')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description='Cut Shorts out of a long video.')
    sub = ap.add_subparsers(dest='cmd')
    l = sub.add_parser('lines'); l.add_argument('srt')
    c = sub.add_parser('cut'); c.add_argument('video'); c.add_argument('--start', required=True)
    c.add_argument('--end', required=True); c.add_argument('-o', '--out', required=True)
    c.add_argument('--srt'); c.add_argument('--x', type=float, default=0.5)
    k = sub.add_parser('check'); k.add_argument('videos', nargs='+')
    args = ap.parse_args()
    if args.cmd == 'lines':
        for a, b, w in read_srt(args.srt):
            print(f'{clock(a):>7}  {w}')
    elif args.cmd == 'cut':
        cut(args.video, args.start, args.end, args.out, args.srt, args.x)
    elif args.cmd == 'check':
        sys.exit(check(args.videos))
    else:
        print(__doc__.strip())


if __name__ == '__main__':
    main()
