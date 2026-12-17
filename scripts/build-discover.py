#!/usr/bin/env python3
"""Builds the /discover page data: viral reaction posts from the research export, a short preview of each,
a hook idea in our own words, and the app behind each post with its estimated revenue.

  python3 scripts/build-discover.py

Reads ~/Projects/reactions-db (read-only), the project's `apps` table (scripts/discover-apps.mjs) and the
free iTunes lookup API (app icons, at build time only). Writes:
  src/lib/discover.json        the posts
  src/lib/discover-apps.json   the apps (short name, revenue, icon, store link)
  public/discover/<id>.mp4|jpg 360x640, 3 s, silent previews
  public/discover/apps/<store id>.jpg  app icons
The strict screen (his Nov 30 ask "they're not reactions, they're people talking"): a post is listed only if it is
in scripts/discover_screen.json. That file holds the posts that passed BOTH checks: (a) the first 3 s are one person
silently reacting with the face (no talking, no green screen, no split screen, no screenshot over the person) and
(b) the rest of the video shows an app demo or a product. On Nov 30 Gemini's free quota was used up, so both checks
were done by eye on contact sheets. When ~/Projects/reactions-db/stage4.json exists (python3 stage4.py there, the
Gemini pass), any listed post it calls talking, not a reaction, or without an app demo is dropped here too.
scripts/discover_wide.json = posts found outside category "reaction" in the same source table (the reaction export schema
plus a category field); their 6 s clips are in ~/Projects/reactions-db/clips like the others.
The 3 s preview is the first 3 s of the post: the part that was screened, so it always shows the face reacting.
"""
import json, os, re, subprocess, sys, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from discover_pick import pick, DB, ROOT

APP = {'Learn a Language: Pingo AI': 'Pingo AI', 'Couple360-Relationship App': 'Couple360'}
# src id (first 8) -> (what the real post's hook is, in our words; a short hook to write on your own video)
IDEAS = {
    '0c69cd44': ('Shock at a fact about her cycle that the app just showed her', 'wait, WHAT?? nobody told me this'),
    '90bc357c': ('Reaction to a pregnancy tip nobody had told her about', 'nobody told me about this part'),
    'fb15b94b': ('Bored stare after the AI tutor corrects her', 'what did I say wrong'),
    '7feecd1a': ('Shock at something new she learned in the app', 'I was today years old when I learned this'),
    '5de1f7fb': ('Hands over mouth at something about her cycle', 'the app just called me out'),
    'd29d521d': ('Asking others when they found out about a pregnancy fact', 'when did you find out about this??'),
    '937991e5': ('Laughing at a wild tip about a city', 'this app is unhinged'),
    '74870d0f': ('Looking away, bored, while the AI tutor talks', 'me pretending I understood that'),
    'e0cd2d60': ('Confused that she never knew a basic fact', "why didn't I know that??"),
    '0f92d8ff': ('Chin on hand after the AI tutor laughs at her accent', 'why is it laughing at me'),
    '98d1d1a5': ('Laughing at how good the AI result came out', 'ok this is actually insane'),
    '4ce0fe60': ('Shock at what people post in the app for a city', 'people are crazy on here'),
    '4719acc3': ('Shock at a fact that explains how she has been feeling', 'no wonder I feel like this'),
    'bc6f3c96': ('Wide eyes at a symptom fact she did not know', 'ummm I did not know this'),
    '66bb93d8': ('Telling other women to read what the app just showed her', 'girls, read this'),
    '035f1fcd': ('Confused by a grammar rule the app just used', 'I NEED someone to explain this'),
    '607019a8': ('Hands over mouth at a first trimester fact', 'nobody warned me about this'),
    '919c08e0': ('Shock, then laughing at what the app showed her', "I can't with this app"),
    '39bb0368': ('Confused by a local tip she does not get', 'what does this even mean'),
    '66dbc1f1': ('Hands over mouth, she cannot believe what she saw', "I actually can't believe it"),
    '8119f3b5': ('Confused look at a pregnancy fact', 'omg wait'),
    '75fc347e': ('Hands over mouth at something a friend shared in the app', 'look what my best friend sent me'),
    '94fd3e02': ('Sad face at something in her Spanish lesson', 'the app did not have to do me like that'),
    'a5292714': ('Laughing at how wild the tips for a city are', 'this city is a little unhinged'),
    'da7beda0': ('Tired, glad the app says she is not the only one', "glad I'm not the only one"),
    '56b39e77': ('Raised eyebrows at a cycle fact', 'like, what??'),
    '176b0bb5': ('Shock at the result the app gave her', 'wait, is that who I think it is??'),
    'eae242b0': ('Disgust at how far other users take it', "y'all are too deep in this"),
    'f8ae61ee': ('Hands over mouth at a pregnancy fact', 'I was not ready for this'),
    '5d18ab1c': ('Hands over mouth at a hormone fact', 'omg, this explains everything'),
    'aad545c5': ('Asking if everyone else already knew this trick', 'tell me you knew this'),
    'a014f1c1': ('Face in hands, cannot pick what to cook', 'BRO what do I even pick'),
    '8ccc892a': ('Asking if she is late to something everyone uses', 'am I late to this??'),
    '7eac9c53': ('Shock at how late she found this', "there's no way I'm this late"),
    '06a4d68b': ('Shock after changing one setting in the app', 'I turned it off and now look'),
    '69a563c9': ('Laughing, begging the app not to go there', 'oh girl, please no'),
    '1c8b5250': ('Hand over mouth, calling the app hilarious', 'this app is hilarious'),
    '186ec225': ('Hand over mouth at what is going on in her city', 'this is getting out of hand'),
    '383afe55': ('Wide eyes, cannot believe a symptom fact', 'no way this is real'),
    '722d0d74': ('Surprise that this even exists', 'since when does this exist'),
    '9c6472ef': ('Hands over mouth at how cute the app is', 'this is literally beautiful'),
    'b65365a0': ('Laughing at what the AI tutor just said to her', "I don't know why it said this to me"),
    '417179ea': ('Laughing, asking viewers to tell her the truth', 'tell me the truth, am I??'),
    '7aef3f61': ('Shock, then says she is never deleting the app', 'never deleting this app'),
    '521f9746': ('Wide eyes and open mouth at a cooking trick', 'no wayyyy'),
    '23f9488b': ('Laughing at what is going on in a city', 'what is going on in here'),
    'ebccab34': ('Shock at how cool a feature is', 'this is so cool, WHAT'),
    '2af92661': ('Excited, sharing the app like a secret', "shhh, don't tell anyone about this app"),
    'd2c15e0f': ('Laughing in shock at something in the app', "I'll be happy to help I guess"),
    '10e24da8': ('Hand on forehead, asking native speakers to correct her', 'someone correct me please'),
    '440b60a3': ('Confused at her phone, the lesson is harder than she thought', 'I thought I could handle this'),
    '0d2e081b': ('Hands over mouth, asking since when this was a thing', 'since when was this a thing??'),
    '2385a1fc': ('Shock that a big app copied a feature', 'no way they just copied this'),
    'edec91af': ('Laughing at an answer that makes no sense', 'wdym?? how do you even do that'),
    '9abf22dd': ('Happy wave at something sweet her partner did in the app', 'who raised this man'),
    '6810f9de': ('Annoyed, not sure if the AI tutor laughed at her', 'was it laughing at me or'),
    '5ce6c1b2': ('Wide eyes at what other users posted', 'are you guys okay??'),
    'd4fcedb3': ('Hand on chin, shocked and laughing', 'what did I just read'),
    '0656e484': ('Hand on forehead, how did the app get it this right', 'how is this even possible'),
    '891577a9': ('Hand on forehead after the app roasts her', 'why you gotta do me like that'),
    '7b6a3ee1': ('Wide eyes at a labor fact she only just learned', 'why am I just now learning this'),
    'd97126bd': ('Hands over mouth at an AI room makeover', 'I let AI redo my room'),
    '1f927e1a': ('Squinting, confused by what the AI tutor yelled at her', 'did it really just say that'),
    'dd465682': ('Surprised and happy about something random the app led her to', 'I love this side quest'),
    '3aa439d1': ('Hands over mouth at a match the app showed', 'they really are meant for each other'),
    '768cffd3': ('Confused, touching her face at a pregnancy fact', 'wait, is this normal??'),
    'b9730da0': ('Laughing at what people say about her favorite city', 'but I love this place'),
    '205f13f3': ('Frowning after the app roasts her', 'I just got roasted by an app'),
}
OUT = f'{ROOT}/public/discover'
ICONS = f'{OUT}/apps'
os.makedirs(ICONS, exist_ok=True)
# Short names shown on the page, where cutting at the first ":" or " - " is not enough.
APP.update({'August, Your 24/7 Health AI': 'August', 'Deepsearch AI Search Assistant': 'Deepsearch', 'LooksMax Rating AI, Face Rater': 'LooksMax Rating AI',
            'Poppo Live- Live Stream': 'Poppo Live', 'stats.fm for Spotify Music App': 'stats.fm', 'AI Song Generator - Mozart': 'Mozart AI',
            'Chatbot AI Assistant - Genie': 'Genie', 'Stardust Period Tracker': 'Stardust', 'Partiful Invites': 'Partiful',
            'Retro — Photos with Friends': 'Retro'})
# stage2 emotion -> the reaction type shown on the page (the same names the library uses, where it has one).
EMOTION = {'surprised': 'Surprise', 'crying': 'Crying'}
NEW = json.load(open(f'{ROOT}/scripts/discover_ideas.json'))
dupes = set(NEW) & set(IDEAS)
if dupes: sys.exit(f'ideas listed twice: {sorted(dupes)}')
IDEAS.update({k: tuple(v) for k, v in NEW.items()})


def dur(p):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout.strip() or 0)


def short(name):
    return APP.get(name) or re.sub(r'[^\w .&+!\'-]', '', name.replace(' – ', ': ').replace(' - ', ': ').split(':')[0]).strip()


def clean(text):
    """No em or en dashes in anything the page shows."""
    return re.sub(r'\s*[—–]\s*', ', ', text).strip()


vt = {v['id'][:8]: v for v in json.load(open(f'{DB}/viewtrack_reactions.json'))}
WIDE = {v['id'][:8]: v for v in json.load(open(f'{ROOT}/scripts/discover_wide.json'))}
if set(WIDE) & set(vt): sys.exit('build-discover: a wide post shares an id with a reaction post')
vt.update(WIDE)
SCREEN = json.load(open(f'{ROOT}/scripts/discover_screen.json'))
GEMINI = {k[:8]: v for k, v in json.load(open(f'{DB}/stage4.json')).items()} if os.path.exists(f'{DB}/stage4.json') else {}
gemini_no = sorted(k for k in SCREEN if k in GEMINI and (GEMINI[k].get('talks') or GEMINI[k].get('talks_later') or not GEMINI[k].get('pass') or GEMINI[k].get('demo') is False))
if gemini_no: print('dropped, Gemini says talking, not a reaction, or no app demo:', ' '.join(gemini_no))
no_idea = sorted(k for k in SCREEN if k not in IDEAS)
if no_idea: print('passed the screen but have no idea line yet (not listed):', ' '.join(no_idea))
s1 = json.load(open(f'{DB}/stage1.json')); s2 = json.load(open(f'{DB}/stage2.json')); s3 = json.load(open(f'{DB}/stage3.json'))
copies = {r['src'][:8]: r['copies'] for r in pick(10**6, 10**6, 10**6)}

items, keep, problems = [], set(), []
for sid, (idea, caption) in IDEAS.items():
    if sid not in SCREEN or sid in gemini_no: continue
    scr = SCREEN[sid]
    v = vt.get(sid)
    if not v: problems.append(f'{sid}: not in viewtrack_reactions.json'); continue
    src = v['id']; clip = f'{DB}/clips/{src}.mp4'
    a, b = s2.get(src) or {}, s3.get(src) or {}
    # stage2's "usable" tag is not asked for any more: the strict screen (discover_screen.json) decides.
    if not re.match(r'https://(www\.)?(tiktok|instagram)\.com/', v['url']): problems.append(f'{sid}: odd post link'); continue
    mp4, jpg = f'{OUT}/{sid}.mp4', f'{OUT}/{sid}.jpg'
    if not os.path.exists(mp4) or not os.path.exists(jpg):
        if not os.path.exists(clip): problems.append(f'{sid}: no local clip'); continue
        subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', clip, '-t', '3', '-an', '-vf', 'scale=360:640:flags=lanczos',
                        '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], check=True)
        subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', mp4, '-frames:v', '1', '-q:v', '5', jpg], check=True)
    keep |= {f'{sid}.mp4', f'{sid}.jpg'}
    e = (scr.get('emotion') or a.get('emotion') or 'shock').lower()
    items.append({'id': sid, 'views': int(v['views']), 'likes': int(v.get('likes') or 0), 'shares': int(v.get('shares') or 0), 'posted': (v.get('posted_at') or '')[:10],
                  'creator': v['creator'], 'url': v['url'], 'platform': v['platform'], 'app': short(v['app_name']), 'appFull': v['app_name'],
                  'emotion': EMOTION.get(e, e.capitalize()), 'idea': clean(idea), 'caption': clean(caption), 'copies': copies.get(sid, []),
                  'gender': s1.get(src) or scr.get('gender') or ''})
if problems: sys.exit('build-discover: fix these first:\n  ' + '\n  '.join(problems))

# Depth per app without one app or one account taking over the page (his Dec 1 ask "a lot more ... most apps only have 1").
PER_APP, PER_CREATOR = 60, 10
items.sort(key=lambda p: -p['views'])
n_app, n_creator, capped = {}, {}, []
for p in items:
    if n_app.get(p['appFull'], 0) >= PER_APP or n_creator.get(p['creator'], 0) >= PER_CREATOR: continue
    n_app[p['appFull']] = n_app.get(p['appFull'], 0) + 1; n_creator[p['creator']] = n_creator.get(p['creator'], 0) + 1; capped.append(p)
keep = {f"{p['id']}.{e}" for p in capped for e in ('mp4', 'jpg')}
print(len(items) - len(capped), 'verified posts held back by the caps (60 per app, 10 per creator)')
items = capped

# Apps: revenue and store id come from the project's apps table, icons from the iTunes lookup API.
rows = {r['name']: r for r in json.loads(subprocess.run(['node', f'{ROOT}/scripts/discover-apps.mjs'], capture_output=True, text=True, check=True).stdout)}
used = {}
for p in items: used.setdefault(p['appFull'], p['app'])
if len(set(used.values())) != len(used): sys.exit('build-discover: two apps share a short name')
ids = [rows[n]['store_id'] for n in used if rows.get(n) and rows[n]['store_id']]
store = {}
for i in range(0, len(ids), 100):
    with urllib.request.urlopen(f"https://itunes.apple.com/lookup?id={','.join(ids[i:i + 100])}&country=us", timeout=30) as r:
        for x in json.load(r).get('results', []): store[str(x.get('trackId'))] = x


def same_app(short_name, track):
    """The store id in the table is sometimes another app's. Trust it only when the store name has the app's name in it."""
    key = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())
    first = key(re.split(r'[ .]', short_name)[0])
    return (len(first) >= 3 and first in key(track)) or key(short_name) in key(track)


REVENUE = json.load(open(f'{ROOT}/scripts/discover_revenue.json'))
apps = []
for full, name in used.items():
    r = rows.get(full) or {}
    x = store.get(r.get('store_id') or '')
    known = bool(x) and same_app(name, x.get('trackName', ''))
    icon = None
    if known:
        icon = f"{r['store_id']}.jpg"
        if not os.path.exists(f'{ICONS}/{icon}'):
            tmp = f'{ICONS}/{icon}.src'
            urllib.request.urlretrieve(x['artworkUrl100'], tmp)
            subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', tmp, '-vf', 'scale=96:96:flags=lanczos', '-frames:v', '1', '-q:v', '4', f'{ICONS}/{icon}'], check=True)
            os.remove(tmp)
    # Revenue is shown only for a row whose store id checks out, or one that has no store id to check.
    trusted = known or not r.get('store_id')
    rev = int(r['revenue_month']) if trusted and r.get('revenue_month') else None
    checked = r.get('checked') if rev else None
    # scripts/discover_revenue.json wins over the apps table: a sourced number (with its URL and month), or null to show none.
    o = REVENUE.get(full)
    if o is not None: rev = int(o['revenue']) if o.get('revenue') else None; checked = o.get('checked') if rev else None
    apps.append({'name': name, 'full': clean(full), 'niche': r.get('niche'), 'revenue': rev, 'checked': checked, 'source': (o or {}).get('source') if rev else None,
                 'icon': icon, 'store': x.get('trackViewUrl', '').split('?')[0] if known else None})
apps.sort(key=lambda a: (-(a['revenue'] or 0), a['name'].lower()))
for p in items: del p['appFull']

for f in os.listdir(OUT):
    if f not in ('apps', 'blur') and f not in keep: os.remove(f'{OUT}/{f}')
# The locked tiles a visitor with no license sees: tiny stills of ranks 11 to 30 by views, named by position, no post id.
icons = {a['icon'] for a in apps if a['icon']}
for f in os.listdir(ICONS):
    if f not in icons: os.remove(f'{ICONS}/{f}')
json.dump(items, open(f'{ROOT}/src/lib/discover.json', 'w'), indent=1, ensure_ascii=False)
json.dump(apps, open(f'{ROOT}/src/lib/discover-apps.json', 'w'), indent=1, ensure_ascii=False)
size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs) // 1024
print(len(items), 'posts |', len(apps), 'apps,', sum(1 for a in apps if a['revenue']), 'with revenue,', len(icons), 'icons |',
      sum(1 for p in items if p['gender'] == 'man'), 'by men |', size, 'KB in public/discover')
