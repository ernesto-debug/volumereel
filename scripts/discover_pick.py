"""Shared by build-discover.py: the real posts we have a live copy of, most viewed first.
Run it on its own to see the next posts worth adding to IDEAS in build-discover.py (capped per app and creator for variety)."""
import json, os, re, collections
DB = os.path.expanduser('~/Projects/reactions-db')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PER_APP, PER_CREATOR, TOTAL = 16, 2, 60


def site_ids(live, girl, num):
    """import-car-girls.py naming: <girl>-<emotion>-<nnn>; the first ones were published with 2 digits."""
    n = int(num)
    out = [i for i in live if re.fullmatch(rf'{girl}-.+-{n:03d}', i)]
    if not out and n < 100: out = [i for i in live if re.fullmatch(rf'{girl}-.+-{n:02d}', i)]
    return out


def pick(total=TOTAL, per_app=PER_APP, per_creator=PER_CREATOR):
    live = [r['id'] for r in json.load(open(f'{ROOT}/src/lib/reactions.json'))]
    vt = {v['id']: v for v in json.load(open(f'{DB}/viewtrack_reactions.json'))}
    s2 = json.load(open(f'{DB}/stage2.json')); s3 = json.load(open(f'{DB}/stage3.json'))
    # The last "ok" line for a clip name wins (a clip that was made again has a new source).
    made = {}
    for line in open(f'{DB}/cast/batch_car.log', errors='ignore'):
        m = re.match(r'ugc_(\w+?)-(\d+) src=([0-9a-f-]{36}) \| ok', line)
        if m and m[1] != 'kiara': made[(m[1], m[2])] = m[3]  # Kiara left the library on Dec 1 (Bruna has her reactions)
    copies = collections.defaultdict(list)
    for (girl, num), src in sorted(made.items()): copies[src].append([girl, num])
    rows = []
    for src, cl in copies.items():
        if src not in vt or src not in s2 or src not in s3 or not os.path.exists(f'{DB}/clips/{src}.mp4'): continue
        if not any(site_ids(live, g, n) for g, n in cl): continue
        rows.append((int(vt[src]['views']), src))
    rows.sort(reverse=True)
    apps, creators, out = collections.Counter(), collections.Counter(), []
    for views, src in rows:
        v = vt[src]
        if apps[v['app_name']] >= per_app or creators[v['creator']] >= per_creator: continue
        apps[v['app_name']] += 1; creators[v['creator']] += 1
        out.append({'src': src, 'views': views, 'v': v, 's2': s2[src], 's3': s3[src], 'copies': copies[src], 'live': [i for g, n in copies[src] for i in site_ids(live, g, n)]})
        if len(out) >= total: break
    return out


if __name__ == '__main__':
    for r in pick():
        print(r['src'][:8], r['views'], '|', r['v']['app_name'], '| @' + r['v']['creator'], '|', r['s2']['emotion'], '/', r['s2']['label'], '|', ','.join(r['live']), '|', r['v']['hook'][:150].replace('\n', ' '))
