#!/usr/bin/env python3
"""
Builds the hook bank: src/lib/hooks.json.

A hook is the line of text that goes on top of a reaction clip ("WAIT you can scroll the Bible like tiktok??").
Every hook here is real wording from a real post, with that post's views and link. Nothing is written by us,
except that the app's own name is swapped for [app] so the line can be reused.

The output is read on the server only (src/lib/hooks.ts, `import 'server-only'`). It must never be copied to
public/ or imported by a client component: without a license the page gets the free sample and the counts.

Sources (all read only):
  1. On-screen text of viral reaction posts from the research export, read from their cover frames with Apple Vision
     (scripts/hooks-ocr.swift). Frames: ~/Projects/reaction-library/site/v/*.jpg (1,697), the covers of the other
     exported reaction posts (1,952), and public/discover/*.jpg (644). The OCR output is kept in private/hooks.
     The emotion is the labelled reaction of that post.
  2. Social Growth Engineers' public hook sheet (on-screen hooks of app brand TikToks, OCR'd by them):
     ~/Downloads/sge-hooks/sge-46606-hooks.csv. Only reaction-shaped lines (POV, WAIT, nobody told me...).
  3. Our own posts: the Prayer Lock UGC covers (src/lib/prayerlock.json, OCR'd) and the 31 Bible FYP reaction
     hooks posted Dec 2-3 2026 (the table in the Bible FYP analysis.md).

Review: private/hooks/review.json holds what a read-through rejected ("reject": {key: reason}), OCR slips it
fixed ("fix": {key: text}, accepted only when the fix is a small edit of the OCR text) and emotion corrections
("emotion": {key: Emotion}). `--dump-review DIR` writes the candidates as TSV files for that read-through.

Usage: python3 scripts/build-hooks.py [--dump-review private/hooks/review-input]
"""
import csv
import difflib
import hashlib
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
HOME = os.path.expanduser('~')
PRIV = os.path.join(ROOT, 'private', 'hooks')
OUT = os.path.join(ROOT, 'src', 'lib', 'hooks.json')

COPY = f'{HOME}/Projects/reaction-library/site/copy.json'
CANDS = f'{HOME}/Projects/reactions-db/motions/candidates.jsonl'
SOURCES = f'{HOME}/Projects/reactions-db/motions/volumereel_sources.json'
SGE = f'{HOME}/Downloads/sge-hooks/sge-46606-hooks.csv'
BIBLE = f'{HOME}/Desktop/Claude Videos/Bible FYP - 16 reaction hooks for Dec 4, doubled down/analysis.md'

MAX_WORDS = 15
MIN_WORDS = 3
SGE_MIN_VIEWS = 30_000
PER_APP_CAP = 70  # one app (Musa) has 700+ posts; keep the bank about more than one niche

# ---------------------------------------------------------------- words

WORDS = {w.strip().lower() for w in open('/usr/share/dict/words')}
SLANG = set('''pov lol lmao omg wtf wdym idk rn tbh ngl fr bro bruh tiktok tiktoks fyp gen z genz app apps ai chatgpt
ok okay yall y'all im i'm dont don't cant can't wont won't didnt didn't isnt isn't doesnt doesn't wasnt wasn't aren't arent
youre you're theyre they're thats that's whats what's hows how's its it's ive i've ill i'll id i'd we're were weren't
gonna wanna gotta kinda sorta lowkey lowk highkey literally obsessed unhinged vibe vibes iphone instagram insta
youtube snapchat online wifi selfie selfies emoji emojis bestie besties girlie girlies gf bf bff hubby wifey
screenshot screenshots scroll scrolling doomscrolling doomscroll texting texted ex exes situationship
delulu slay rizz aesthetic bday meme memes crashout crashing glowup glow skincare workout workouts gym
streak streaks lockscreen fomo diy hack hacks smh tho thru ur u r ya yea yeah yup nah nope ugh omw
cuz bc coz pls plz thx bible chatbot chatbots podcast vlog vlogs google uber airbnb netflix spotify
amazon venmo paypal reels reel stan grwm ootd irl dm dms caption captions wildddd wilddd wildd crazyy
whatsapp facetime android ios mogs mog looksmax looksmaxxing ai's apps' ldr bereal locket duolingo
okayyy okayy omgg omggg sooo soooo sooooo noo nooo noooo yesss yess whyyy whyy pleaseee pleasee girlies
coworker coworkers roommate roommates hotspot vibecoding tradwife boyfriend's girlfriend's mom's dad's
playlist playlists spam spammed photoshoot photodump dump selfcare self-care unbothered gatekeep gatekeeping'''.split())

STOP_BRAND = {'app', 'ai', 'the', 'my', 'a', 'an', 'and', 'for', 'with', 'of', 'to', 'by', 'in', 'on', '&', 'plus', 'pro', 'lite'}


def word_ok(t):
    t = t.lower().strip("'")
    if not t or t.isdigit() or re.fullmatch(r'\d+(st|nd|rd|th|s|am|pm|k|m|x|yrs?|hrs?|min|mins)?', t):
        return True
    if t in WORDS or t in SLANG:
        return True
    for suf in ("'s", "s'", 's', 'es', 'ed', 'd', 'ing', 'ly', 'er', 'ers', 'est', 'ies', "n't"):
        if t.endswith(suf) and len(t) > len(suf) + 1:
            base = t[: -len(suf)]
            if base in WORDS or base in SLANG:
                return True
            if suf == 'ies' and base + 'y' in WORDS:
                return True
            if suf in ('ing', 'ed', 'er', 'est') and (base + 'e' in WORDS or (len(base) > 2 and base[-1] == base[-2] and base[:-1] in WORDS)):
                return True
    if re.fullmatch(r'([a-z])\1{2,}|(.+?)\2{2,}', t):  # "sooo", "hahaha"
        return True
    return False


def english(text):
    if any(ord(c) > 127 for c in text):
        return False
    toks = re.findall(r"[A-Za-z][A-Za-z']*", text)
    if len(toks) < MIN_WORDS:
        return False
    ok = sum(1 for x in toks if word_ok(x) or x == '[app]')
    return ok / len(toks) >= 0.85


# ---------------------------------------------------------------- cleaning

EMOJI_RE = re.compile('[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍⌀-⏿←-⇿〰〽㊗㊙©®™ℹ▪-◾•·]+')


def clean(text, ocr=False):
    t = unicodedata.normalize('NFKC', text or '')
    t = re.sub(r'https?://\S+', ' ', t)
    t = re.sub(r'(?<!\w)#\S*', ' ', t)
    t = re.sub(r'(?<!\w)@[\w.]+', ' ', t)
    t = EMOJI_RE.sub(' ', t)
    t = t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...')
    t = re.sub(r'\s*[—–]\s*', ', ', t)  # no em or en dashes in the bank
    t = re.sub(r'\s+-\s+', ', ', t)
    if ocr:
        t = re.sub(r'\bAl\b', 'AI', t)  # Vision reads a capital I as a small l
        t = re.sub(r'(?<![A-Za-z])\|(?![A-Za-z])', 'I', t)
        t = re.sub(r'\bIm\b', "I'm", t)
    t = re.sub(r'\s+([?!.,])', r'\1', t)
    t = re.sub(r'\s+', ' ', t).strip(' -|,;:_*~')
    t = trim_junk(t)
    return t


def junk_token(tok, last):
    core = tok.strip('?!.,"\')(')
    if not core:
        return False
    if re.search(r'[^A-Za-z0-9\'&$%/:+-]', core) or re.search(r'\d[A-Za-z]|[A-Za-z]\d', core) and not re.fullmatch(r'\d+(st|nd|rd|th|s|am|pm|k|m|x)', core.lower()):
        return True
    if last and re.fullmatch(r'\d', core) and not tok.endswith(('am', 'pm')):
        return True  # an emoji read as a digit at the end ("this can happen 8?")
    if last and len(core) == 1 and core.lower() not in ('i', 'a'):
        return True
    return False


def trim_junk(t):
    toks = t.split()
    while toks and junk_token(toks[-1], True):
        tail = re.sub(r'^[^?!.]*', '', toks[-1])  # keep the "???" a junk token carried
        toks.pop()
        if toks and tail and not toks[-1].endswith(('?', '!', '.')):
            toks[-1] += tail
    while toks and junk_token(toks[0], False):
        toks.pop(0)
    return ' '.join(toks).strip(' ,;:')


def norm_key(t):
    t = t.lower().replace('[app]', 'app')
    return re.sub(r'[^a-z0-9 ]+', '', re.sub(r'\s+', ' ', t)).strip()


# ---------------------------------------------------------------- safety

BLOCK = re.compile(r'''\b(
sex|sexy|sexual|sexting|nude|nudes|naked|porn|onlyfans|horny|boobs?|tits|nipples?|dick|penis|vagina|pussy|cum|orgasm|erotica?|lust|kinky?|
thong|lingerie|condoms?|plan\ b|getting\ laid|hookups?|virgin|stripper|
f+u+c+k\w*|f\*+c?k\w*|fck|fk|sh[i\*]t\w*|bitch\w*|b\*tch|asshole|cunt|whore|slut|hoe|dumbass|
n[i1]gg\w*|fag\w*|retard\w*|tranny|kys|kill\ yourself|suicid\w*|self\ harm|rape\w*|murder\w*|gun|guns|shooting|terroris\w*|nazi|hitler|
trump|biden|kamala|obama|liberal|conservative|democrats?|republicans?|maga|israel|palestin\w*|gaza|election|
weed|cocaine|vape|vaping|drunk|xanax|molly|stoned|
kid|kids|kiddo|child|children|childhood|son|daughter|toddlers?|baby|babies|newborn|infant|teen|teens|teenager|teenagers|minor|minors|
years?\ old|\d+\ ?yo|middle\ school|high\ school|highschool|elementary|preschool|kindergarten|\d+(st|nd|rd|th)\ grade|grader|
little\ (sister|brother|sis|bro)|school|schools|classmates?|
cancer|tumou?r|covid|died|death|dead\ body|funeral|abortion|miscarriage
)\b''', re.I | re.X)
SCHOOL_OK = re.compile(r'\b(grad|law|med|medical|nursing|business)\ school\b', re.I)

# Apps whose posts are about children, or adult topics, are left out whole.
BLOCK_APPS = re.compile(r'unchaind|games for couples|totsy|wyndy|reading\.com|brush jjaemu|ai girl|hiwaifu|crushie|taimi|0metv|ometv|ohme tv|kick - live|poppo|mellow: live|jungle: live|zeus network|polymarket|kalshi', re.I)
BLOCK_SGE_USERS = re.compile(r'kid|baby|toddler|speech_?blubs|tocaboca|lingokids|khan|roblox|prizepicks|draftkings|fanduel|underdog|tryquinn|grindr|girlfriendgpt|cloneai', re.I)

PROMO = re.compile(r'''^(replying\ to|reply\ to|follow|watch\ me|link\ in|download|use\ code|comment|dm\ me|check\ out|subscribe|official|free\ |get\ your|sponsored|ad\b|part\ \d|pt\.?\ \d|ep\.?\ \d|episode)|
\b(link\ in\ bio|use\ code|promo\ code|discount\ code|%\ off|giveaway|sound\ on|s\d+\ episode|episode\ \d+|available\ now|out\ now|app\ store|google\ play|download\ now|swipe\ up)\b''', re.I | re.X)
DANGLING = re.compile(r'\b(with|from|by|on|at|the|a|an|of|to|for|using|in|and|my|your|our|their|his|her|is|are|was|that|this|these|but|or|if|so|as|like|just|when|than)$', re.I)


def safe(t):
    if BLOCK.search(SCHOOL_OK.sub('', t)):
        return False
    return True


# ---------------------------------------------------------------- tags

EMOTIONS = ['Shock', 'Surprise', 'Confused', 'Laugh', 'Happy', 'Excited', 'Sad', 'Tired', 'Bored', 'Annoyed', 'Disgust', 'Embarrassed']
LABEL = {'shock': 'Shock', 'surprise': 'Surprise', 'surprised': 'Surprise', 'confused': 'Confused', 'laugh': 'Laugh', 'happy': 'Happy',
         'excited': 'Excited', 'crying': 'Sad', 'sad': 'Sad', 'tired': 'Tired', 'bored': 'Bored', 'annoyed': 'Annoyed', 'disgust': 'Disgust',
         'embarrassed': 'Embarrassed', 'scared': 'Shock', 'giggling': 'Laugh', 'pain': 'Sad', 'smug': 'Happy'}

EMO_RULES = [
    ('Sad', r"\b(cry|crying|cried|sad|sobbing|miss (you|him|her|them)|lonely|heartbroken|broke my heart|hurts|giving up|give up|tears|depressed)\b"),
    ('Tired', r"\b(tired|exhausted|sleep|asleep|sleepy|[1-4] ?am|insomnia|burn(ed|t)? ?out|all[- ]nighter|no energy)\b"),
    ('Disgust', r"\b(ew+|gross|disgusting|nasty|yuck)\b"),
    ('Embarrassed', r"\b(accidentally|embarrass\w*|awkward|cringe|caught me|got caught)\b"),
    ('Annoyed', r"\b(annoying|annoyed|hate when|i hate|so done|sick of|tired of|ugh+|paid full price|scam(med)?|why do (they|people)|stop (asking|saying))\b"),
    ('Laugh', r"\b(lol|lmao|haha\w*|funny|hilarious|joke|roast(ed|ing)?|unhinged|i'?m dead|dying|bullying|clowns?)\b|^me (when|trying|after|at|explaining|telling|showing|watching)\b|^(pov|me):? me\b"),
    ('Confused', r"\b(confused|huh|make it make sense|how does|what does|what is (this|that|happening)|am i the only one|is it just me|what did i|wait what)\b"),
    ('Happy', r"\b(obsessed|love (this|it|him|her)|in love|finally|cute|so happy|yay|dream|blessed|grateful|best (app|thing|decision|feeling))\b"),
    ('Excited', r"\b(can'?t wait|excited|let'?s go|so ready|hyped)\b"),
    ('Shock', r"\b(since when|wait|hold on|excuse me|no way|just found out|just learned|just realized|just now|nobody told me|no one told me|why did no ?one|how did i not know|illegal|where has this been|wdym|what\?|what!|how is this|i can'?t believe|there'?s no way)\b"),
]


def guess_emotion(t):
    low = t.lower()
    for emo, rx in EMO_RULES:
        if re.search(rx, low):
            return emo
    if low.startswith(('pov', 'me ', 'me:', 'when ', 'my ')):
        return 'Laugh'
    return 'Shock' if ('?' in t or '!' in t) else 'Laugh'


FORMATS = [
    ('POV', r'^pov\b|\bpov:'),
    ('NOT me', r'^not me\b|^not the\b|^no bc|^no because'),
    ('WAIT', r'^(wait|waitt+|hold on|hold up|excuse me|sorry what|i\'?m sorry,? what|umm+|hello\??)\b'),
    ('Nobody told me', r"nobody('?s)? (told|talk|talks|talking|warned|tells|mentions)|no one('?s)? (told|talk|talks|talking|warned|tells|mentions)|why did no ?one|why didn'?t (anyone|nobody)|why did nobody|why is no ?one|not one person|no one ever"),
    ('Just found out', r"since when|how did i not know|how am i just|why am i (just|only)|why did i not know|(just|now) (now )?(found out|finding out|learned|learning|realized|discovered|see(ing)? this)|where has this been|is this new|am i late|i never knew|didn'?t know (this|that|you)|had no idea|now i know|feels illegal to know"),
    ('WDYM', r'\bwdym\b|what do you mean'),
    ('WHAT?!', None),  # "you can do WHAT in Seoul?!", "born with HOW many eggs" (checked on the original case below)
    ('No way', r"^(no way|nah+|there'?s no way|this can'?t be real|how is this (even )?legal|bro what|what the)"),
    ('Just landed', r'^just landed\b'),
    ('Me when', r'^me (when|after|trying|realizing|finding|telling|showing|explaining|watching|at|every|vs|:)|^me:|^my (mom|dad|bf|gf|boyfriend|girlfriend|husband|wife|friend|friends|roommate|bestie|boss|partner|man|fianc\w*)\b|^(him|her|them|he|she)\b|^my honest reaction'),
    ('When you', r'^when (you|your|u|ur|the|someone|people|they|he|she|my|i|bro|everything)\b|^the way\b|^that (moment|feeling)\b'),
    ('Storytime', r'^(so )?(i|we) (just|finally|tried|asked|deleted|downloaded|found|told|showed|got|made|accidentally|literally|really|actually|spent|paid|leave|left|used|started|quit|stopped|turned)\b|^(pranking|turned|turning|telling|asking|testing)\b|storytime|story time'),
    ('Day X', r'^day \d+'),
    ('List', r'^\d+ (apps|things|signs|reasons|ways|websites|tips)|^(things|apps|signs|reasons|ways|websites)\b'),
    ('Question', r"\?\s*[.!]*$|^(why|how|what|who|where)('?s| (is|are|was|were|do|does|did|can|could|would|should|has|have|many|much|come|the hell|tf))\b|^(is|are|can|does|do|did|should|would) (it|this|that|there|i|you|we|they|he|she|anyone|anybody)\b"),
]
CAPS_WHAT = re.compile(r"\b(do|does|did|is|are|was|were|has|have|had|with|to|can|of)\s+(WHAT|HOW MANY|HOW MUCH|WHERE|WHO)\b|\bHOW MANY\b")


def guess_format(t):
    low = t.lower().strip(' "\'')
    for name, rx in FORMATS:
        if rx is None:
            if CAPS_WHAT.search(t):
                return name
            continue
        if re.search(rx, low):
            return name
    return 'Statement'


NICHES = ['Faith', 'AI', 'Language', 'Study', 'Fitness', 'Health', 'Dating', 'Social', 'Money', 'Travel', 'Music', 'Food', 'Looks', 'Photo & video', 'Productivity', 'Entertainment', 'Books', 'Lifestyle']

APP_NICHE = [
    ('Faith', r'bible|prayer|pray|namaz|athan|chosen|church|hallow|glorify|soulway|holy|faith|jesus|christ|god\b|verse'),
    ('Language', r'language|lingo|pingo|airlearn|hellotalk|issen|praktika|speak|parrot|kalam|emma: learn|duolingo|busuu|babbel|lingotok|airlearn|mondly|memrise'),
    ('Study', r'study|notes|flashcard|gauth|solvely|knowunity|coursicle|focus town|turbo ai|word of the day|befreed|studley|homework|quiz|chegg|math|exam|tutor'),
    ('Music', r'music|song|suno|shoom|mozart|piano|guitar|strum|artie|singing|spotify|soundcloud|stats\.fm|rhyme|superstar|reverse audio|equals'),
    ('Fitness', r'\bgym|workout|liftoff|gymdex|setgraph|lyfta|hevy|sweat|fitness|step counter|calorie|kalo|foodvisor|nutron|macro'),
    ('Health', r'period|cycle|musa|lively|stardust|pregnan|health|juno|lotus|stresswatch|august|recall|scanner|exposr|ivy: processed|sleep|meditat|mental|therapy|journal'),
    ('Food', r'meal|recipe|zest|clove|food|cook'),
    ('Dating', r'dating|couple|loverzz|hinge|amora|soulmate|luv or pop|rizz|candle|widgetable|pookie|hoppy|lovora|relationship|bumble|tinder'),
    ('Travel', r'travel|trip|roamy|atlas photo|flightradar|nomadtable|hostel|flight'),
    ('Money', r'deal|dupe|coupon|koupon|budget|invest|bloom|settlemate|payme|phia|vigorbuy|shoppin|whop|relay|kale|depop|whatnot|everydollar|money|bank|cash|finance'),
    ('Looks', r'looksmax|psl|umax|taller|gotall|height|glowup|glow up|thea|lookslab|skan|skincare|cosmo|alta daily|closet|beauty|makeup'),
    ('Photo & video', r'photo|photoroom|halo|citrus|video gen|clipping|medal|opusclip|retroto|editor|camera|aireel|ai studio'),
    ('AI', r'\bai\b|gpt|chatbot|chaton|genie|deepsearch|lovable|base44|amigo|plug ai|polybuzz|swerve|zeta|shapes|tolan|enjoy|voice\.ai|granola|playbacks|grai|aippy|eco ?gpt'),
    ('Social', r'friend|bump|globi|locket|qsmp|ngl|luma|meetme|monkeycool|talkings|status|pdb|retro|yope|pinned|howbout|partiful|kudos|niteclub|picme|seraph|social|chat|community|bereal'),
    ('Entertainment', r'\btv\b|movie|drama|qtoon|manhwa|teleparty|flick|dead by daylight|game|gaming|builda|brickify|prank|live stream|patreon|stanclickin|festiverse|stories|show'),
    ('Productivity', r'vpn|alarm|brainrot|screen time|calendar|focus|meeting|bolt|indrive|rove|liven|productiv|habit|todo|planner'),
]

SGE_NICHE = {
    'Education': 'Study', 'Health & Fitness': 'Fitness', 'Social Networking': 'Social', 'Lifestyle': 'Lifestyle', 'Photo & Video': 'Photo & video',
    'Entertainment': 'Entertainment', 'Travel': 'Travel', 'Navigation': 'Travel', 'Shopping': 'Money', 'Finance': 'Money', 'Productivity': 'Productivity',
    'Utilities': 'Productivity', 'Business': 'Productivity', 'Food & Drink': 'Food', 'Games': 'Entertainment', 'Music': 'Music', 'Sports': 'Fitness',
    'Books': 'Books', 'Medical': 'Health', 'Reference': 'Study',
}
SGE_SUB = [
    ('Language', r'language'),
    ('Dating', r'dating|relationship|couple'),
    ('Health', r'menstrual|pregnan|period|meditat|mindful|sleep|mental|self-care|chronic|therapy|journal'),
    ('Fitness', r'fitness|workout|step|diet|nutrition|calorie|running|yoga'),
    ('AI', r'\bai\b|chatbot|meme generator|fan communit'),
    ('Faith', r'relig|bible|faith|prayer|church'),
    ('Money', r'finan|budget|invest|bank|coupon|deal|shopping|e-commerce|stock'),
]


def app_niche(app):
    low = (app or '').lower()
    for niche, rx in APP_NICHE:
        if re.search(rx, low):
            return niche
    return None


def text_niche(t):
    low = t.lower()
    if re.search(r'\b(bible|pray|prayer|church|jesus|god|verse|faith|christian|scripture|genesis|romans|devil)\b', low):
        return 'Faith'
    if re.search(r'\b(ai|chatgpt|gpt|chatbot)\b', low):
        return 'AI'
    return None


# ---------------------------------------------------------------- [app]

def brand_segments(name):
    """The parts of an App Store name that are the brand, in order: 'Learn a Language: Pingo AI' -> ['Pingo AI']."""
    out = []
    for seg in re.split(r'\s*[:|\-–—・：,(]\s*', name or ''):
        seg = seg.strip(' .')
        words = seg.split()
        if not words:
            continue
        generic = all(w.strip('&.+').lower() in STOP_BRAND or not w.strip('&.+') or word_ok(w.strip('&.+')) for w in words)
        if generic and len(words) > 1:
            continue
        out.append(seg)
    return out


def brand_variants(name, handle=None):
    """The words a post would use for its own app: 'Musa', 'Pingo AI' / 'Pingo', 'DealSeek'. Generic parts are skipped."""
    out = []
    if name:
        for seg in brand_segments(name):
            words = seg.split()
            core = ' '.join(words[:2]) if len(words) > 1 and words[1].lower() in ('ai', 'app', 'widget', 'tv') else words[0]
            for v in (seg if len(words) <= 3 else None, core, core.split()[0]):
                if v and len(v) >= 3 and v.lower() not in STOP_BRAND:
                    out.append(v)
    if handle:
        h = re.sub(r'(official|app|hq|_us|us|ph|daily|\.io|\.ai|\.app|_app|\.co)$', '', handle.lower()).strip('._')
        h = re.sub(r'^(get|try|use|the)', '', h).strip('._')
        if len(h) >= 4:
            out.append(h)
            if '_' in h or '.' in h:
                out.append(re.sub(r'[._]', ' ', h))
    seen, res = set(), []
    for v in sorted(out, key=len, reverse=True):
        if v.lower() not in seen:
            seen.add(v.lower())
            res.append(v)
    return res


def swap_app(text, variants, loose=()):
    """[app] for the app's own name. A name that is also a plain word ('Locket', 'Hinge', 'Candle') only counts when it
    is written with a capital letter. `loose` names (from an account handle, 'airdoctor') may have spaces inside."""
    t = text
    for v in variants:
        common = all(w.lower() in WORDS for w in v.split())
        body = r'\s?'.join(re.escape(ch) for ch in v.replace(' ', '')) if v in loose and len(v) >= 6 else re.escape(v).replace(r'\ ', r'\s?')
        rx = re.compile(r"(?<![\w\[])" + body + r"(?:'s)?(?![\w\]])", re.I)
        t = rx.sub(lambda m: '[app]' if not common or m.group(0)[0].isupper() else m.group(0), t)
    t = re.sub(r'\[app\]\s+app\b', '[app]', t, flags=re.I)
    t = re.sub(r'\[app\](\s*\[app\])+', '[app]', t)
    t = re.sub(r'\s+([?!.,])', r'\1', t)
    return t


# ---------------------------------------------------------------- OCR blocks

UI = re.compile(r'^(tiktok|capcut|@|\d{1,2}:\d{2}|\d+%|lte|5g|follow|following|for you|reply|send|message)', re.I)


def hook_block(rec):
    """The biggest block of text in a frame: lines stacked close together with a similar size."""
    lines = [l for l in rec.get('lines', []) if l.get('c', 0) >= 0.3 and re.search(r'[A-Za-z]{2}', l['t']) and l['bh'] >= 0.012 and not UI.match(l['t'].strip())]
    lines.sort(key=lambda l: (round(l['y'], 3), l['x']))
    blocks = []
    for l in lines:
        b = blocks[-1] if blocks else None
        if b:
            last = b[-1]
            same_row = abs(l['y'] - last['y']) < 0.5 * last['bh']
            gap = l['y'] - (last['y'] + last['bh'])
            similar = max(l['bh'], last['bh']) / max(1e-6, min(l['bh'], last['bh'])) < 1.9
            cx, lx = l['x'] + l['bw'] / 2, last['x'] + last['bw'] / 2
            if same_row or (gap < 0.9 * max(l['bh'], last['bh']) and similar and abs(cx - lx) < 0.3):
                b.append(l)
                continue
        blocks.append([l])
    best, score = None, 0
    for b in blocks:
        rows = sorted(b, key=lambda l: (round(l['y'] / max(1e-6, b[0]['bh']) * 2), l['x']))
        text = ' '.join(l['t'].strip() for l in rows)
        letters = sum(c.isalpha() for c in text)
        s = letters * (sum(l['bh'] for l in b) / len(b))
        if letters >= 8 and s > score:
            best, score = text, s
    return best


# ---------------------------------------------------------------- sources

def load_jsonl(p):
    with open(p) as f:
        return [json.loads(l) for l in f if l.strip()]


def stem(path):
    return os.path.splitext(os.path.basename(path))[0]


def candidates():
    cands = load_jsonl(CANDS)
    by_uuid = {c['id']: c for c in cands}
    by12 = {c['id'].replace('-', '')[:12]: c for c in cands}
    by8 = {c['id'][:8]: c for c in cands}
    return by_uuid, by12, by8


def live_clips():
    live = {r['id'] for r in json.load(open(os.path.join(ROOT, 'src', 'lib', 'reactions.json')))}
    m = json.load(open(SOURCES))['map']
    inv = defaultdict(list)
    for clip, src in m.items():
        if src and clip in live:
            inv[src].append(clip)
    return inv


def reaction_hooks():
    """On-screen text of real reaction posts, with the post's views, link, app and labelled emotion."""
    by_uuid, by12, by8 = candidates()
    copy = {x['id']: x for x in json.load(open(COPY))}
    discover = {d['id']: d for d in json.load(open(os.path.join(ROOT, 'src', 'lib', 'discover.json')))}
    clips = live_clips()
    out = []

    def add(rec, meta):
        raw = hook_block(rec)
        if not raw:
            return
        out.append({**meta, 'raw': raw, 'ocr': True})

    for rec in load_jsonl(os.path.join(PRIV, 'ocr-reaction-library.jsonl')):
        cid = stem(rec['path'])
        x, c = copy.get(cid), by12.get(cid)
        if not x:
            continue
        add(rec, {'key': f'rl:{cid}', 'views': x['views'], 'url': x['link'], 'creator': x['creator'], 'app': x['app'], 'posted': x.get('posted') or '',
                  'emotion': LABEL.get(x['emotion']), 'clips': clips.get(c['id'], []) if c else [], 'source': 'reaction'})
    for rec in load_jsonl(os.path.join(PRIV, 'ocr-reaction-covers.jsonl')):
        uid = stem(rec['path'])
        c = by_uuid.get(uid)
        if not c:
            continue
        add(rec, {'key': f'rc:{uid[:12]}', 'views': c.get('views') or 0, 'url': c['url'], 'creator': c['creator'], 'app': c.get('app'), 'posted': c.get('posted') or '',
                  'emotion': LABEL.get(c.get('hint_emotion') or ''), 'clips': clips.get(uid, []), 'source': 'reaction'})
    for rec in load_jsonl(os.path.join(PRIV, 'ocr-discover.jsonl')):
        did = stem(rec['path'])
        d = discover.get(did)
        if not d:
            continue
        c = by8.get(did)
        add(rec, {'key': f'dc:{did}', 'views': d['views'], 'url': d['url'], 'creator': d['creator'], 'app': (c or {}).get('app') or d['app'], 'posted': d.get('posted') or '',
                  'emotion': LABEL.get(d['emotion'].lower(), d['emotion'] if d['emotion'] in EMOTIONS else None), 'clips': clips.get(c['id'], []) if c else [], 'source': 'reaction'})
    return out


SGE_FIT = re.compile(r"""(^pov\b|\bpov:|^not me\b|^wait\b|\bwait\b.*\?|nobody told me|no one told me|why did no ?one|why didn'?t anyone|why did nobody|
\bsince when\b|how did i not know|how am i just|why am i just now|just found out|just learned|just discovered|just realized|\bwdym\b|
^me when\b|^me after\b|^me:|^me trying|^me realizing|^me finding out|^me telling|^me showing|^when (you|your|my|i|he|she|they|the)\b|
i can'?t believe|there'?s no way|\bno way\b|^the way\b|is it just me|am i the only one|tell me why|\bthis app\b|i'?m (obsessed|crying|dead|shaking|screaming|never)|
never (going back|deleting)|\billegal\b|gatekeep|storytime|story time|where has this been|^hold on\b|^excuse me\b|^(i|we) (just|finally|tried|found|deleted|downloaded|asked)\b|
nobody talks about|why is no one|how is this free|is this new|am i late)""", re.I | re.X)


def sge_hooks():
    csv.field_size_limit(10**9)
    out = []
    with open(SGE, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['main_category'] in ('Kids', 'News', 'Weather', '') or BLOCK_SGE_USERS.search(r['username'] or ''):
                continue
            raw = r['text_hook'] or ''
            if re.search(r'no text|image|emoji|\{|5009', raw, re.I):
                continue
            try:
                views = int(float(r['views'] or 0))
            except ValueError:
                continue
            if views < SGE_MIN_VIEWS:
                continue
            first = re.split(r'\n', raw.strip())[0] if '\n' in raw.strip() and len(raw.split()) > MAX_WORDS else raw
            if not SGE_FIT.search(first):
                continue
            sub = (r['subcategory'] or '').lower()
            niche = next((n for n, rx in SGE_SUB if re.search(rx, sub)), None) or SGE_NICHE.get(r['main_category'])
            link = r['ad_link'] or ''
            m = re.search(r'tiktok\.com/@([\w.]+)/(video|photo)/(\d+)', link)
            out.append({'key': f'sg:{m.group(3) if m else hashlib.sha1(link.encode()).hexdigest()[:12]}', 'raw': first, 'views': views, 'url': link,
                        'creator': r['username'], 'app': None, 'handle': r['username'], 'posted': (r['uploaded_at'] or '')[:10], 'emotion': None,
                        'niche': niche, 'clips': [], 'source': 'brand', 'ocr': True})
    return out


def our_hooks():
    out = []
    pl = json.load(open(os.path.join(ROOT, 'src', 'lib', 'prayerlock.json')))
    by_img = {os.path.basename(p['img']): p for p in pl['posts']}
    for rec in load_jsonl(os.path.join(PRIV, 'ocr-prayerlock.jsonl')):
        p = by_img.get(os.path.basename(rec['path']))
        raw = hook_block(rec) if p else None
        if raw:
            out.append({'key': f'pl:{stem(rec["path"])}', 'raw': raw, 'views': p['views'], 'url': p['url'], 'creator': p['creator'], 'app': 'Prayer Lock',
                        'posted': '', 'emotion': 'Shock', 'niche': 'Faith', 'clips': [], 'source': 'ours', 'ocr': True})
    # The Bible FYP table: | # | Night | Page | Face, emotion | On-screen hook | Type | Views | ...
    if os.path.exists(BIBLE):
        for line in open(BIBLE):
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            if len(cells) < 8 or not re.fullmatch(r'\d{2}', cells[0]) or not re.fullmatch(r'Dec \d', cells[1]):
                continue
            face, _, emo = cells[3].partition(',')
            out.append({'key': f'bf:{cells[0]}', 'raw': cells[4], 'views': int(cells[6]), 'url': None, 'creator': cells[2], 'app': 'Bible FYP',
                        'posted': '2026-12-0' + cells[1][-1], 'emotion': LABEL.get(emo.strip().lower(), 'Laugh'), 'niche': 'Faith', 'clips': [],
                        'face': face.strip().lower(), 'source': 'ours', 'ocr': False})
    return out


# ---------------------------------------------------------------- build

def short_app(app):
    if not app:
        return None
    segs = brand_segments(app)
    return segs[0] if segs else re.split(r'\s*[:\-–]\s*', app)[0]


# A read-through reject that was only about the line naming an app. When that name is the post's own app, the swap
# to [app] answers it, so the line comes back. Any other reason stands.
NAME_ONLY = re.compile(r'^(names?|brand|app|product)( (the|a|an|own|real))? ?(app|apps|brand|brand name|app name|product|product name|specific|locket|hinge|tolan)?$', re.I)


def make(c, review):
    key = c['key']
    if c.get('app') and BLOCK_APPS.search(c['app']):
        return None, 'app'
    raw = c['raw']
    text = clean(raw, ocr=c.get('ocr', False))
    fix = review.get('fix', {}).get(key)
    if fix:
        if difflib.SequenceMatcher(None, text.lower(), fix.lower()).ratio() >= 0.8:
            text = clean(fix)
        else:
            print(f'  fix for {key} is not a small edit of the OCR text, so the line is left out: {fix!r}', file=sys.stderr)
            return None, 'fix refused'
    before = text
    if c['source'] != 'ours':
        handle = c.get('handle')
        variants = brand_variants(c.get('app'), handle)
        text = swap_app(text, variants, loose=set(brand_variants(None, handle)) if handle else ())
    reason = review.get('reject', {}).get(key)
    if reason and not (NAME_ONLY.match(reason.strip()) and text != before):
        return None, 'review'
    n = len(text.split())
    if n < MIN_WORDS:
        return None, 'short'
    if n > MAX_WORDS:
        return None, 'long'
    if not english(text):
        return None, 'english'
    if not safe(text) or not safe(raw):
        return None, 'safety'
    if PROMO.search(text) or DANGLING.search(text.rstrip('?!.,')):
        return None, 'promo/dangling'
    if text.isupper() and n <= 4 and '?' not in text and '!' not in text:
        return None, 'title'
    emotion = review.get('emotion', {}).get(key) or c.get('emotion') or guess_emotion(text)
    if emotion not in EMOTIONS:
        emotion = guess_emotion(text)
    niche = c.get('niche') or app_niche(c.get('app')) or text_niche(text) or 'Lifestyle'
    if c['source'] != 'ours' and text_niche(text) == 'Faith':
        niche = 'Faith'
    url = c.get('url') or None
    platform = 'instagram' if url and 'instagram.com' in url else ('tiktok' if url and 'tiktok.com' in url else None)
    hook = {
        'key': key,
        'text': text,
        'emotion': emotion,
        'niche': niche,
        'format': guess_format(text),
        'views': int(c.get('views') or 0),
        'source': c['source'],
        'platform': platform,
        'creator': c.get('creator') or None,
        'app': short_app(c.get('app')) if c['source'] != 'brand' else None,
        'url': url,
        'posted': c.get('posted') or '',
    }
    if c.get('clips'):
        hook['clips'] = sorted(set(c['clips']))[:6]
    if c.get('face'):
        hook['face'] = c['face']
    return hook, None


def dedupe(hooks):
    hooks.sort(key=lambda h: (-(h['source'] == 'ours'), -h['views']))
    kept, seen, sets = [], set(), []
    for h in hooks:
        k = norm_key(h['text'])
        if k in seen:
            continue
        toks = set(k.split())
        if any(len(toks & s) / max(1, len(toks | s)) >= 0.72 for s in sets):
            continue
        seen.add(k)
        sets.append(toks)
        kept.append(h)
    return kept


def main():
    review_path = os.path.join(PRIV, 'review.json')
    review = json.load(open(review_path)) if os.path.exists(review_path) else {}
    dump = sys.argv[sys.argv.index('--dump-review') + 1] if '--dump-review' in sys.argv else None

    raw = reaction_hooks() + sge_hooks() + our_hooks()
    print(f'candidates: {len(raw)} (reaction posts {sum(c["source"] == "reaction" for c in raw)}, brand hooks {sum(c["source"] == "brand" for c in raw)}, ours {sum(c["source"] == "ours" for c in raw)})')
    made, why = [], Counter()
    for c in raw:
        h, reason = make(c, review)
        if h:
            made.append(h)
        else:
            why[reason] += 1
    print('dropped:', dict(why))
    hooks = dedupe(made)
    print(f'after dedupe: {len(hooks)} (from {len(made)})')

    per_app = Counter()
    capped = []
    for h in hooks:  # sorted by views, so a capped app keeps its biggest posts
        a = h['app'] or h['creator']
        if h['source'] != 'ours' and per_app[a] >= PER_APP_CAP:
            continue
        per_app[a] += 1
        capped.append(h)
    hooks = capped
    print(f'after per-app cap of {PER_APP_CAP}: {len(hooks)}')

    # Only lines a person (or the read-through) has looked at go in the bank. New candidates wait for the next review.
    reviewed = set(review.get('reviewed', []))
    if reviewed and not dump:
        waiting = [h for h in hooks if h['key'] not in reviewed]
        hooks = [h for h in hooks if h['key'] in reviewed]
        print(f'not reviewed yet, left out: {len(waiting)}')

    if dump:
        os.makedirs(dump, exist_ok=True)
        chunk = 260
        for i in range(0, len(hooks), chunk):
            with open(os.path.join(dump, f'part-{i // chunk + 1:02d}.tsv'), 'w') as f:
                f.write('key\ttext\temotion\tniche\tapp_or_account\n')
                for h in hooks[i:i + chunk]:
                    f.write(f"{h['key']}\t{h['text']}\t{h['emotion']}\t{h['niche']}\t{h['app'] or h['creator'] or ''}\n")
        print(f'wrote review files to {dump}')
        return

    for h in hooks:
        h['id'] = 'h' + hashlib.sha1(h['key'].encode()).hexdigest()[:8]
        del h['key']
    hooks.sort(key=lambda h: -h['views'])
    counts = {
        'hooks': len(hooks),
        'by_source': dict(Counter(h['source'] for h in hooks)),
        'by_emotion': dict(Counter(h['emotion'] for h in hooks).most_common()),
        'by_niche': dict(Counter(h['niche'] for h in hooks).most_common()),
        'by_format': dict(Counter(h['format'] for h in hooks).most_common()),
        'with_app_placeholder': sum('[app]' in h['text'] for h in hooks),
        'with_exact_clips': sum(1 for h in hooks if h.get('clips')),
    }
    with open(OUT, 'w') as f:
        json.dump({'built': date.today().isoformat(), 'counts': counts, 'hooks': hooks}, f, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(counts, indent=1))
    print(f'wrote {OUT} ({os.path.getsize(OUT) // 1024} KB)')


if __name__ == '__main__':
    main()
