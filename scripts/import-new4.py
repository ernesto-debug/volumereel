#!/usr/bin/env python3
"""Copies the finished reactions of the Dec 2 personas (Soren, Jae, Yuna, Freya) into the site's source folder,
upscaled to 1080x1920 the same way as scripts/import-car-girls.py (the Kling files are 720p). Then run
build-reactions.py, build-groups.py and upload-originals.mjs. Do NOT run build-free.mjs for this: every one of
these clips is locked (reaction-pick.ts keeps these personas out of the free set anyway).

  python3 scripts/import-new4.py            import what is new, take off what he rejected since
  python3 scripts/import-new4.py --dry      only say what it would do
  python3 scripts/import-new4.py --before <unix time>   leave out clips written after that moment (a remake run not checked yet)

Names stay as the batch wrote them: <persona>-<emotion>-<nnn>.mp4 (the batch's emotion names are the library's).
Only the four persona folders are read: "_failed QA" and "_tests" never are.
His review (reactions-db/cast/review_new4/decisions.json): a clip marked rejected is left out, and taken off the
source folder if it was imported before (it moves to clips/off-site-rejected/, build-reactions.py drops the rest).
A decision only counts while the clip file is the one he looked at (same modified time), like the review tool.
Writes private/new4-manifest.json: every clip added, with its source file and where it sits in the Blob store.
"""
import json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path('~/Desktop/Claude Videos/Reactions - Soren, Jae, Yuna, Freya, 100 each (Dec 2)').expanduser()
DST = Path('~/Desktop/VolumeReel Reactions/clips/site').expanduser()
OFF = DST.parent / 'off-site-rejected'
DECISIONS = Path('~/Projects/reactions-db/cast/review_new4/decisions.json').expanduser()
PERSONAS = ['Soren', 'Jae', 'Yuna', 'Freya']
EMOTIONS = {'annoyed', 'bored', 'confused', 'disgust', 'excited', 'happy', 'laugh', 'sad', 'shock', 'surprise', 'tired'}  # all already in the library
SETTLE = 90  # seconds a file must sit untouched, so a clip the batch is still writing is left for the next run
DRY = '--dry' in sys.argv
# --before <unix time>: leave out source clips written after that moment (clips of a remake run that nobody has looked at yet).
BEFORE = float(sys.argv[sys.argv.index('--before') + 1]) if '--before' in sys.argv else None

decisions = json.loads(DECISIONS.read_text()) if DECISIONS.exists() else {}
others = {p.stem for p in DST.glob('*.mp4') if p.stem.split('-')[0].capitalize() not in PERSONAS}

sources, rejected, approved, odd, late = {}, [], [], [], []
for persona in PERSONAS:
    for f in sorted((SRC / persona).glob('*.mp4')):
        m = re.fullmatch(rf'{persona.lower()}-([a-z]+)-(\d{{3}})', f.stem)
        if not m or m[1] not in EMOTIONS:
            odd.append(f.name)
            continue
        if BEFORE is not None and f.stat().st_mtime > BEFORE:
            late.append(f.stem)
            continue
        d = decisions.get(f.stem)
        counts = bool(d) and d.get('m') == int(f.stat().st_mtime)
        if counts and d.get('decision') == 'rejected':
            rejected.append(f.stem)
            continue
        if counts and d.get('decision') == 'approved':
            approved.append(f.stem)
        sources[f.stem] = f
if odd:
    sys.exit(f'names that do not fit <persona>-<emotion>-<nnn> or a new emotion, nothing was changed: {odd}')
clash = sorted(set(sources) & others)
if clash:
    sys.exit(f'ids already used by another persona, nothing was changed: {clash}')

# 1. Take off clips that are in the site folder but no longer wanted (rejected, or gone from the batch folder).
off = []
for s in sorted(DST.glob('*.mp4')):
    if s.stem.split('-')[0].capitalize() in PERSONAS and s.stem not in sources:
        off.append(s.stem)
        if not DRY:
            OFF.mkdir(exist_ok=True)
            s.rename(OFF / s.name)


# 2. Bring in the new ones (and ones made again after an import).
def encode(item):
    stem, f = item
    out = DST / f'{stem}.mp4'
    st = f.stat()
    if out.exists() and out.stat().st_mtime >= st.st_mtime:
        return 'have'
    if time.time() - st.st_mtime < SETTLE or st.st_size < 50_000:
        return 'writing'
    if DRY:
        return 'new'
    tmp = out.with_suffix('.part.mp4.tmp')
    r = subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', str(f), '-vf', 'scale=1080:1920:flags=lanczos', '-an', '-c:v', 'libx264',
                        '-crf', '25', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4', str(tmp)])
    if r.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 50_000:
        tmp.unlink(missing_ok=True)
        return 'failed'
    tmp.rename(out)
    return 'new'


with ThreadPoolExecutor(4) as pool:
    results = dict(zip(sources, pool.map(encode, sources.items())))
tally = {k: sum(1 for v in results.values() if v == k) for k in ('new', 'have', 'writing', 'failed')}

live = sorted(k for k, v in results.items() if v in ('new', 'have'))
if not DRY:
    manifest = {
        'made': time.strftime('%Y-%m-%d %H:%M:%S'),
        'source_folder': str(SRC),
        'rejected_left_out': sorted(rejected),
        'left_for_later_not_checked_yet': sorted(late),
        'approved': sorted(approved),
        'clips': [
            {
                'id': k,
                'persona': k.split('-')[0].capitalize(),
                'emotion': k.split('-')[1].capitalize(),
                'source': str(sources[k]),
                'site_source': str(DST / f'{k}.mp4'),
                'local': {'original': f'private/reactions/{k}.mp4', 'preview': f'private/previews/{k}.mp4', 'poster': f'private/previews/{k}.jpg', 'blur': f'public/blur/{k}.jpg'},
                'blob': {'original': f'originals/{k}.mp4', 'preview': f'previews/{k}.mp4', 'poster': f'previews/{k}.jpg'},
            }
            for k in live
        ],
    }
    (ROOT / 'private/new4-manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')
per = {p: sum(1 for k in live if k.startswith(p.lower() + '-')) for p in PERSONAS}
print(('DRY RUN | ' if DRY else '') + f'imported {tally["new"]} | already there {tally["have"]} | still being written {tally["writing"]} | unreadable {tally["failed"]}')
print(f'in the site folder now: {per} = {sum(per.values())} | rejected, left out: {sorted(rejected)} | approved: {len(approved)} | not reviewed yet: {len(live) - len(approved)}')
if off:
    print('took off:', off)
if late:
    print(f'left for a later run (written after --before): {len(late)}', sorted(late))
