#!/usr/bin/env python3
"""Writes src/lib/reaction-groups.json: site clip id -> a small number naming the ORIGINAL reaction it was copied from.
Clips with the same number are the same reaction on different personas; the library uses it to keep them far apart
in the grid. The numbers are arbitrary (no source ids leave this machine). Run after build-reactions.py.

  python3 scripts/build-groups.py
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGS = [Path('~/Projects/reactions-db/cast/batch_car.log').expanduser(), Path('~/Projects/reactions-db/cast/batch_pack.log').expanduser(),
        Path('~/Projects/reactions-db/cast/batch_new4/run.log').expanduser()]  # Dec 2: Soren, Jae, Yuna, Freya (same source names)
OUT = ROOT / 'src/lib/reaction-groups.json'
live = {c['id'] for c in json.loads((ROOT / 'src/lib/reactions.json').read_text())}
by_number = {}  # (persona, nnn) -> source, the last "| ok" line wins
for log in LOGS:
    if not log.exists():
        continue
    for line in log.read_text().splitlines():
        # "ugc_mina-601 src=pack_lib067 | ok"  or (Dec 2 batch)  "14:56:05 yuna-097 confused src=pack_lib080 st=0.0 | ok"
        m = re.match(r'ugc_(\w+?)-(\d+) src=(\S+) \| ok', line) or re.match(r'\d\d:\d\d:\d\d ([a-z]+)-(\d{3}) [a-z]+ src=(\S+) .*\| ok$', line)
        if m:
            by_number[(m[1], m[2])] = m[3]
src_no, groups = {}, {}
# A reaction keeps the number it already has, so adding clips does not reshuffle the library; new reactions count on from the top.
old = json.loads(OUT.read_text()) if OUT.exists() else {}
for cid, no in old.items():
    m = re.match(r'([a-z]+)-(.+)-(\d+)$', cid)
    src = by_number.get((m[1], m[3].zfill(3))) if m else None
    if src is not None:
        src_no.setdefault(src, no)
for cid in sorted(live):
    m = re.match(r'([a-z]+)-(.+)-(\d+)$', cid)
    if not m:
        continue
    girl, num = m[1], m[3]
    src = by_number.get((girl, num.zfill(3)))
    if src is None or int(num) >= 900:  # 9xx = clips restored by hand, their original is not in the log
        continue
    groups[cid] = src_no.setdefault(src, max(src_no.values(), default=0) + 1)
OUT.write_text(json.dumps(groups, separators=(',', ':')) + '\n')
sizes = {}
for g in groups.values():
    sizes[g] = sizes.get(g, 0) + 1
print(len(groups), 'clips in', len(sizes), 'reactions; biggest group', max(sizes.values()) if sizes else 0, '; no group:', len(live) - len(groups))
