#!/usr/bin/env python3
"""Copies the finished car-girl reactions into the site's source folder, upscaled to 1080x1920
(the Kling files are 720p). Skips clips already there. Then run build-reactions.py.

Names: ugc_<persona>-<nnn>-<emotion>.mp4 -> <persona>-<emotion>-<nnn>.mp4 (3 digits).
The first ~75 were published with only the last 2 digits (mina-shock-01); those ids stay as they
are, so a clip numbered under 100 whose 2-digit name exists counts as already imported.

Also: a published clip whose source has since been moved to _rejected (and not made again) is
taken off: its site file moves to clips/off-site-rejected/ and build-reactions.py drops the rest.
"""
import re, subprocess, time
from pathlib import Path
SRC = Path('~/Desktop/Claude Videos/Reactions - 100 car girls (Nov 30)').expanduser()
DST = Path('~/Desktop/VolumeReel Reactions/clips/site').expanduser()
OFF = DST.parent / 'off-site-rejected'
SKIP = {'ugc_sadie-001'}  # he said this one looks fake. Anything in _rejected is skipped too (the glob only reads persona folders).
SETTLE = 90  # seconds a file must sit untouched, so a clip the batch is still writing is left for the next run


def site_file(persona: str, num: str, emotion: str):
    """(path to write, path that already holds this clip or None)."""
    new = DST / f'{persona}-{emotion}-{int(num):03d}.mp4'
    old = DST / f'{persona}-{emotion}-{num[-2:]}.mp4'
    if new.exists(): return new, new
    if int(num) < 100 and old.exists(): return new, old
    return new, None


sources = {}
for f in sorted(SRC.glob('[a-z]*/*.mp4')):
    m = re.match(r'ugc_(\w+?)-(\d+)-(.+)$', f.stem)
    if m and f'ugc_{m[1]}-{m[2]}' not in SKIP: sources[f.name] = (f, m)

# 1. Take rejected clips off the site.
rejected = {f.name for f in (SRC / '_rejected').glob('*.mp4')} - set(sources)
personas = {d.name for d in SRC.iterdir() if d.is_dir() and not d.name.startswith('_')}
off = 0
for s in sorted(DST.glob('*.mp4')):
    m = re.match(r'([a-z]+)-(.+)-(\d{2,3})$', s.stem)
    if not m or m[1] not in personas: continue
    if f'ugc_{m[1]}-{int(m[3]):03d}-{m[2]}.mp4' in rejected:
        OFF.mkdir(exist_ok=True)
        s.rename(OFF / s.name)
        off += 1
        print('took off (rejected)', s.stem)

# 2. Bring in the new ones (and ones made again after an import).
n = skipped = failed = 0
for name, (f, m) in sources.items():
    out, have = site_file(m[1], m[2], m[3])
    st = f.stat()
    if have and have.stat().st_mtime >= st.st_mtime: continue
    if time.time() - st.st_mtime < SETTLE or st.st_size < 50_000:
        skipped += 1
        continue
    out = have or out
    tmp = out.with_suffix('.part.mp4.tmp')
    r = subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', str(f), '-vf', 'scale=1080:1920:flags=lanczos', '-an', '-c:v', 'libx264',
                        '-crf', '25', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4', str(tmp)])
    if r.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 50_000:
        tmp.unlink(missing_ok=True)
        failed += 1
        print('could not read', name, '(left for the next run)')
        continue
    tmp.rename(out)
    n += 1
print('imported', n, '| took off', off, '| still being written', skipped, '| unreadable', failed, '| total in site folder', len(list(DST.glob('*.mp4'))))
