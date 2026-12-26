#!/usr/bin/env python3
"""thumbs.py - YouTube thumbnails from your own video: pick frames, add a few big words, check the file.

  python3 thumbs.py frames video.mp4 [--count 12] [--out frames]
      Pulls frames from across the video at 1280x720, drops dark and blurry ones, keeps the best
      --count, and names each by its time (frame-02m14s.jpg).

  python3 thumbs.py make frame.jpg "FOUR WORDS AT MOST" -o thumb-a.jpg [--color "#FFD60A"] [--side left|right]
      Puts the words on the frame in big outlined letters and saves a 1280x720 JPEG under 2 MB.

  python3 thumbs.py check thumb-a.jpg [thumb-b.jpg ...]
      Checks size, shape and file weight against YouTube's rules (16:9, at least 640 wide, under 2 MB).

Needs ffmpeg and ffprobe. For the words, it draws with Chrome, Edge or Chromium in the background
(a blank profile, nothing of yours is opened); with no such browser it uses ffmpeg's drawtext if
your ffmpeg has it. Plain Python 3 otherwise. Sends nothing anywhere.
"""
import argparse
import base64
import glob
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile

W, H = 1280, 720
MAX_BYTES = 2 * 1024 * 1024
MAX_WORDS = 4


def need(tool):
    if not shutil.which(tool):
        sys.exit(f'{tool} not found. Install ffmpeg first (Mac: brew install ffmpeg; Windows: winget install ffmpeg; '
                 f'Linux: your package manager), then run this again.')


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def probe(path):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_type',
             '-of', 'json', path])
    if r.returncode:
        sys.exit(f'cannot read {path}: {r.stderr.strip()[:200]}')
    return json.loads(r.stdout)


def has_filter(name):
    r = run(['ffmpeg', '-hide_banner', '-filters'])
    return re.search(rf'^\s*\S+\s+{re.escape(name)}\s', r.stdout, re.M) is not None


def stamp(t):
    t = int(round(t))
    return f'{t // 60:02d}m{t % 60:02d}s'


# ---------------------------------------------------------------------------------------------- frames

def frames(video, count, out):
    need('ffmpeg'); need('ffprobe')
    info = probe(video)
    dur = float(info.get('format', {}).get('duration') or 0)
    if dur <= 0:
        sys.exit('could not read the video length')
    os.makedirs(out, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='thumbs-')
    n = max(count * 3, 12)
    lo, hi = dur * 0.03, dur * 0.97
    step = (hi - lo) / n
    fit = f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}'
    stats = has_filter('blurdetect') and has_filter('signalstats')
    cands = []
    for i in range(n):
        t = lo + step * (i + 0.5)
        dst = os.path.join(tmp, f'c{i:03d}.jpg')
        vf = fit + (',blurdetect,signalstats,metadata=print:file=-' if stats else '')
        r = run(['ffmpeg', '-v', 'error', '-ss', f'{t:.2f}', '-i', video, '-frames:v', '1', '-vf', vf,
                 '-q:v', '2', '-y', dst])
        if r.returncode or not os.path.exists(dst):
            continue
        blur = re.search(r'lavfi\.blur=([\d.]+)', r.stdout)
        luma = re.search(r'lavfi\.signalstats\.YAVG=([\d.]+)', r.stdout)
        cands.append({'t': t, 'path': dst,
                      'blur': float(blur.group(1)) if blur else 0.0,
                      'luma': float(luma.group(1)) if luma else 128.0})
    if not cands:
        sys.exit('no frames could be read from the video')

    def score(c):
        dark = max(0.0, 60 - c['luma']) / 60       # very dark frames make poor thumbnails
        bright = max(0.0, c['luma'] - 215) / 40    # so do washed-out ones
        return -c['blur'] - 4 * dark - 2 * bright  # lower blur is sharper

    keep = sorted(cands, key=score, reverse=True)[:count]
    keep.sort(key=lambda c: c['t'])
    for c in keep:
        dst = os.path.join(out, f'frame-{stamp(c["t"])}.jpg')
        shutil.move(c['path'], dst)
        print(f'{dst}   at {stamp(c["t"])}' + (f'   sharpness {max(0, 10 - c["blur"]):.1f}  brightness {c["luma"]:.0f}' if stats else ''))
    shutil.rmtree(tmp, ignore_errors=True)
    print(f'\n{len(keep)} frames in {out}/ from {len(cands)} looked at. Pick ones with a clear face or moment.')


# ---------------------------------------------------------------------------------------------- make

def find_browser():
    env = os.environ.get('CHROME')
    if env and os.path.exists(env):
        return env
    system = platform.system()
    paths = []
    if system == 'Darwin':
        for app in ('Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'):
            paths.append(f'/Applications/{app}.app/Contents/MacOS/{app}')
            paths.append(os.path.expanduser(f'~/Applications/{app}.app/Contents/MacOS/{app}'))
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
        p = shutil.which(name)
        if p:
            return p
    return None


def page(frame_path, words, color, side):
    with open(frame_path, 'rb') as f:
        data = base64.b64encode(f.read()).decode()
    mime = 'image/png' if frame_path.lower().endswith('.png') else 'image/jpeg'
    ws = words.upper().split()
    lines = ws
    if len(ws) > 2:  # two lines, split where they come out closest in length
        cut = min(range(1, len(ws)), key=lambda k: max(len(' '.join(ws[:k])), len(' '.join(ws[k:]))))
        lines = [' '.join(ws[:cut]), ' '.join(ws[cut:])]
    longest = max(len(l) for l in lines)
    size = max(90, min(190, int(1150 / max(longest, 1) * 1.55)))
    html_lines = ''.join(f'<div>{l.replace("&", "&amp;").replace("<", "&lt;")}</div>' for l in lines)
    align = 'flex-start' if side == 'left' else 'flex-end'
    shade = 'to right' if side == 'left' else 'to left'
    return f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;width:{W}px;height:{H}px;overflow:hidden;background:#000}}
.f{{position:absolute;inset:0;background:url(data:{mime};base64,{data}) center/cover}}
.s{{position:absolute;inset:0;background:linear-gradient({shade},rgba(0,0,0,.55),rgba(0,0,0,0) 60%)}}
.t{{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:{align};
padding:0 64px;font-family:Impact,"Arial Black","Anton","Helvetica Neue",Arial,sans-serif;font-weight:900;
font-size:{size}px;line-height:.98;color:{color};text-align:{side};letter-spacing:1px;
-webkit-text-stroke:{max(6, size // 16)}px #000;paint-order:stroke fill;text-shadow:0 8px 24px rgba(0,0,0,.6)}}
</style></head><body><div class="f"></div><div class="s"></div><div class="t">{html_lines}</div></body></html>'''


def to_jpeg(src, dst):
    for q in (2, 4, 6, 9, 12):
        r = run(['ffmpeg', '-v', 'error', '-i', src, '-vf', f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}',
                 '-q:v', str(q), '-y', dst])
        if r.returncode:
            sys.exit(f'ffmpeg could not write {dst}: {r.stderr.strip()[:200]}')
        if os.path.getsize(dst) < MAX_BYTES:
            return
    sys.exit(f'{dst} is still over 2 MB')


def make(frame_path, words, out, color, side):
    need('ffmpeg'); need('ffprobe')
    if not os.path.isfile(frame_path):
        sys.exit(f'no such frame: {frame_path}')
    n = len(words.split())
    if n == 0:
        sys.exit('give the words to put on it')
    if n > MAX_WORDS:
        sys.exit(f'{n} words: a thumbnail is read in a second on a phone, keep it to {MAX_WORDS} or fewer')
    tmp = tempfile.mkdtemp(prefix='thumb-')
    try:
        browser = find_browser()
        if browser:
            html = os.path.join(tmp, 'thumb.html')
            with open(html, 'w', encoding='utf-8') as f:
                f.write(page(frame_path, words, color, side))
            png = os.path.join(tmp, 'thumb.png')
            cmd = [browser, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
                   '--no-default-browser-check', f'--user-data-dir={os.path.join(tmp, "profile")}',
                   f'--window-size={W},{H}', f'--screenshot={png}', 'file://' + os.path.abspath(html).replace(os.sep, '/')]
            run(cmd, timeout=90)
            if not os.path.exists(png):
                cmd[1] = '--headless'
                run(cmd, timeout=90)
            if os.path.exists(png):
                to_jpeg(png, out)
                print(f'{out}  ({os.path.getsize(out) // 1024} KB, {W}x{H})')
                return
        if has_filter('drawtext'):
            text = words.upper().replace('\\', '\\\\').replace(':', '\\:').replace("'", "’")
            x = '64' if side == 'left' else 'w-tw-64'
            vf = (f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},'
                  f"drawtext=text='{text}':fontsize=150:fontcolor={color}:borderw=10:bordercolor=black:x={x}:y=(h-th)/2")
            r = run(['ffmpeg', '-v', 'error', '-i', frame_path, '-vf', vf, '-q:v', '2', '-y', out])
            if r.returncode == 0:
                print(f'{out}  ({os.path.getsize(out) // 1024} KB, {W}x{H}, drawn by ffmpeg)')
                return
        sys.exit('could not draw the words: install Google Chrome (or set CHROME to its path), '
                 'or an ffmpeg built with drawtext')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------------------------------------- check

def check(paths):
    need('ffprobe')
    bad = 0
    for p in paths:
        notes = []
        if not os.path.isfile(p):
            print(f'!! {p}: not found'); bad += 1; continue
        if os.path.splitext(p)[1].lower() not in ('.jpg', '.jpeg', '.png', '.gif', '.bmp'):
            notes.append('YouTube takes JPG, PNG, GIF or BMP')
        size = os.path.getsize(p)
        if size >= MAX_BYTES:
            notes.append(f'{size / 1048576:.1f} MB: YouTube takes under 2 MB')
        s = [x for x in probe(p).get('streams', []) if x.get('width')]
        if s:
            w, h = s[0]['width'], s[0]['height']
            if w < 640:
                notes.append(f'{w} wide: YouTube wants at least 640')
            if abs(w / h - 16 / 9) > 0.02:
                notes.append(f'{w}x{h} is not 16:9: it gets black bars')
            dims = f'{w}x{h}'
        else:
            notes.append('not an image ffprobe can read'); dims = '?'
        bad += 1 if notes else 0
        print(('ok ' if not notes else '!! ') + f'{p}  {dims}, {size // 1024} KB')
        for n in notes:
            print(f'     {n}')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description='YouTube thumbnails from your own video.', add_help=True)
    sub = ap.add_subparsers(dest='cmd')
    a = sub.add_parser('frames'); a.add_argument('video'); a.add_argument('--count', type=int, default=12)
    a.add_argument('--out', default='frames')
    b = sub.add_parser('make'); b.add_argument('frame'); b.add_argument('words'); b.add_argument('-o', '--out', required=True)
    b.add_argument('--color', default='#FFD60A'); b.add_argument('--side', choices=['left', 'right'], default='left')
    c = sub.add_parser('check'); c.add_argument('images', nargs='+')
    args = ap.parse_args()
    if args.cmd == 'frames':
        frames(args.video, args.count, args.out)
    elif args.cmd == 'make':
        make(args.frame, args.words, args.out, args.color, args.side)
    elif args.cmd == 'check':
        sys.exit(check([p for g in args.images for p in (glob.glob(g) or [g])]))
    else:
        print(__doc__.strip())


if __name__ == '__main__':
    main()
