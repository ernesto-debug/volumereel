#!/usr/bin/env python3
"""Turns finished reaction clips into what the site serves.

  python3 scripts/build-reactions.py ["~/Desktop/VolumeReel Reactions/clips/site"]

For every <persona>-<emotion>.mp4 in the source folder:
  private/previews/<id>.mp4   small, silent preview, 540x960 (NOT public: scripts/build-free.mjs copies the
  private/previews/<id>.jpg   free ones to public/free, scripts/upload-originals.mjs puts all of them in the
                              private Blob store, where /api/reactions/[id]/preview reads them for license holders)
  public/blur/<id>.jpg        36x64 blobs of colour, the only thing the public gets of a locked clip
  private/reactions/<id>.mp4  the clean 1080x1920 original (license holders only,
                              served by /api/reactions/[id]/download from the private Blob store)
and src/lib/reactions.json, the list the pages read.

This script never writes a face into public/. Run scripts/build-groups.py and then scripts/build-free.mjs after it.
"""
import json, re, shutil, subprocess, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else '~/Desktop/VolumeReel Reactions/clips/site').expanduser()
PREV, PRIV, BLUR, FREE = ROOT / 'private/previews', ROOT / 'private/reactions', ROOT / 'public/blur', ROOT / 'public/free'
W, H = 540, 960


def probe(f: Path) -> float:
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)])
    return round(float(out), 1)


def run(*args: str) -> None:
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', *args], check=True)


def blur(poster: Path, out: Path) -> None:
    """9 x 16 pixels of the poster, drawn back up to 36 x 64: colour and light, no face. The page blurs it more."""
    im = Image.open(poster).convert('RGB').resize((9, 16), Image.BOX).resize((36, 64), Image.BICUBIC)
    im.save(out, 'JPEG', quality=60, optimize=True)


def build_one(f):
    enc = ['-an', '-c:v', 'libx264', '-crf', '31', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    run('-i', str(f), '-vf', f'scale={W}:{H}', *enc, str(PREV / f'{f.stem}.mp4'))
    run('-ss', '1.2', '-i', str(f), '-vf', f'scale={W}:{H}', '-frames:v', '1', '-q:v', '5', str(PREV / f'{f.stem}.jpg'))
    blur(PREV / f'{f.stem}.jpg', BLUR / f'{f.stem}.jpg')
    # A free clip that was made again: drop the old public copy now, build-free.mjs puts the new one back.
    for old in FREE.glob(f'{f.stem}.*'):
        old.unlink()
    shutil.copyfile(f, PRIV / f.name)


def spread(clips):
    """Most-common face first, never the same face twice in a row."""
    groups = {}
    for c in clips:
        groups.setdefault(c['persona'], []).append(c)
    out, last = [], None
    while any(groups.values()):
        pick = max((k for k in groups if groups[k] and k != last), key=lambda k: len(groups[k]), default=None)
        if pick is None:
            pick = next(k for k in groups if groups[k])
        out.append(groups[pick].pop(0))
        last = pick
    return out


def main() -> None:
    for d in (PREV, PRIV, BLUR):
        d.mkdir(parents=True, exist_ok=True)
    clips = []
    for f in sorted(SRC.glob('*.mp4')):
        persona, _, emotion = f.stem.partition('-')
        emotion = re.sub(r'-\d+$', '', emotion)  # mina-shock-02 -> Shock (the number only keeps ids unique)
        priv = PRIV / f.name
        # New, or the source was made again since the last build.
        if not (PREV / f'{f.stem}.jpg').exists() or not (PREV / f'{f.stem}.mp4').exists() or not priv.exists() or priv.stat().st_mtime < f.stat().st_mtime:
            build_one(f)
        elif not (BLUR / f'{f.stem}.jpg').exists():
            blur(PREV / f'{f.stem}.jpg', BLUR / f'{f.stem}.jpg')
        clips.append({
            'id': f.stem,
            'persona': persona.capitalize(),
            'emotion': emotion.replace('-', ' ').capitalize(),
            'seconds': probe(f),
            'bytes': f.stat().st_size,
        })
        print('ok', f.stem)
    # Clips that left the source folder leave the site: their files move to private/pruned/ (not deployed).
    ids = {c['id'] for c in clips}
    pruned = ROOT / 'private/pruned'
    gone = {o.stem for o in PREV.glob('*.mp4')} - ids
    if not clips or len(gone) > 15:
        sys.exit(f'{len(gone)} published clips are missing from {SRC}: that looks wrong, nothing was changed')
    for old in [*PREV.glob('*'), *PRIV.glob('*.mp4'), *BLUR.glob('*'), *FREE.glob('*')]:
        if old.is_file() and old.suffix in ('.mp4', '.jpg') and old.stem not in ids:
            pruned.mkdir(parents=True, exist_ok=True)
            old.rename(pruned / f'{old.parent.name}-{old.name}')
            print('pruned', old.name)
    clips = spread(clips)
    (ROOT / 'src/lib/reactions.json').write_text(json.dumps(clips, indent=2) + '\n')
    print(len(clips), 'clips')


main()
