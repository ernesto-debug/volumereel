#!/bin/zsh
# Publishes the reaction clips that have landed since the last run:
#   import -> build previews -> pick the free clips -> upload originals and previews to the private Blob store
#   -> deploy -> verify.
# Only the 100 free clips have a public preview file (public/free). Every other preview lives in the private
# Blob store and is served to license holders by /api/reactions/[id]/preview. scripts/build-free.mjs decides
# which is which and fails the pass if anything of a locked clip is left in public/.
#
#   scripts/publish-loop.sh          one pass (does nothing when there are no new clips)
#   scripts/publish-loop.sh --loop   a pass every 15 minutes while the generation batch runs;
#                                    one last pass after its log says DONE or STOP, then it ends
#
# Log: private/publish.log. A deploy only goes out when src/lib/reactions.json changed.
set -u
cd "$(dirname "$0")/.."
SITE=https://volumereel.com
BATCH_LOG="$HOME/Projects/reactions-db/cast/batch_big.out"
LOG=private/publish.log
STAMP=private/.last-published   # checksum of the reactions.json that is live
EVERY=900

say() { print -r -- "$(date '+%H:%M:%S') $*" | tee -a "$LOG"; }
sum() { shasum src/lib/reactions.json | cut -d' ' -f1; }
count() { python3 -c "import json;print(len(json.load(open('src/lib/reactions.json'))))"; }

verify() {
  local want=$1 newest=$2 got code ok=1 id u
  for try in 1 2 3 4 5 6; do
    got=$(curl -s "$SITE/reactions" | grep -oE '[0-9]+(<!-- -->)? clips from' | grep -oE '^[0-9]+' | head -1)
    [[ "$got" == "$want" ]] && break
    sleep 15
  done
  [[ "$got" == "$want" ]] || { say "VERIFY FAILED: page shows '$got' clips, expected $want"; ok=0; }
  code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/reactions")
  [[ "$code" == 200 ]] || { say "VERIFY FAILED: /reactions returned $code"; ok=0; }
  local free1=$3 locked1=$4
  code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/free/$free1.mp4")
  [[ "$code" == 200 ]] || { say "VERIFY FAILED: free preview of $free1 returned $code"; ok=0; }
  # The lock: without a license no URL may give a locked clip (old public paths 404, the routes 402).
  for id in $locked1 $newest; do
    grep -qx "$id" <(python3 -c "import json;print('\\n'.join(json.load(open('src/lib/free-ids.json'))))") && continue
    for u in "reactions/$id.mp4" "reactions/$id.jpg" "reactions/$id-clean.mp4" "reactions/$id-clean.jpg" "free/$id.mp4" "free/$id.jpg"; do
      code=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$SITE/$u")
      # 404 on Vercel. Never a video or a picture, whatever the status.
      [[ "$code" != 200* && "$code" != 206* && "$code" != *video* && "$code" != *image* && "$code" != *octet* ]] || { say "LOCK CHECK FAILED: /$u returned $code"; ok=0; }
    done
    for u in "api/reactions/$id/preview" "api/reactions/$id/poster"; do
      code=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$SITE/$u")
      [[ "$code" == 402* && "$code" != *video* && "$code" != *image* ]] || { say "LOCK CHECK FAILED: /$u returned $code"; ok=0; }
    done
  done
  # The paywall: no license, and a made-up key, must both get 402 and never a video.
  for q in "" "?key=VR-AAAA-AAAA-AAAA"; do
    code=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$SITE/api/reactions/$newest/download$q")
    [[ "$code" == 402* && "$code" != *video* ]] || { say "PAYWALL CHECK FAILED for $newest$q: $code"; ok=0; }
  done
  (( ok )) && say "verified: $want clips live, /reactions 200, free preview 200, locked previews 404/402 and download 402 without a license"
  (( ok ))
}

pass() {
  python3 scripts/import-car-girls.py 2>&1 | tail -4 | tee -a "$LOG"
  python3 scripts/build-reactions.py > private/build.log 2>&1 || { say "BUILD FAILED: $(tail -1 private/build.log)"; return 1; }
  python3 scripts/build-groups.py >> private/build.log 2>&1 || say "groups map not rebuilt (the grid may show copies closer together)"
  # Which clips are free, public/free in step with that list, and the check that nothing locked is in public/.
  node scripts/build-free.mjs >> private/build.log 2>&1 || { say "FREE/LOCK STEP FAILED, not deploying: $(tail -3 private/build.log | tr '\n' ' ' | cut -c1-240)"; return 1; }
  if [[ -f $STAMP && "$(cat $STAMP)" == "$(sum)" ]]; then say "no new clips, nothing to publish"; return 0; fi
  node scripts/upload-originals.mjs 2>&1 | tail -3 | tee -a "$LOG"
  (( ${pipestatus[1]} == 0 )) || { say "UPLOAD FAILED, not deploying (a live clip must have its original and its preview in the store)"; return 1; }
  npx tsc --noEmit >> "$LOG" 2>&1 || { say "TYPECHECK FAILED, not deploying"; return 1; }
  # A face circle for every persona, or the dropdown shows a broken image.
  python3 - <<'PY' | tee -a "$LOG"
import json, os
for p in sorted({c['persona'].lower() for c in json.load(open('src/lib/reactions.json'))}):
    if not os.path.exists(f'public/personas/{p}.jpg'): print('WARNING: no public/personas/%s.jpg' % p)
PY
  local want=$(count) want_sum=$(sum) newest
  newest=$(python3 -c "
import json,os
ids=[c['id'] for c in json.load(open('src/lib/reactions.json'))]
print(max(ids,key=lambda i: os.path.getmtime(f'private/reactions/{i}.mp4')))")
  local free1 locked1
  free1=$(python3 -c "import json;print(json.load(open('src/lib/free-ids.json'))[0])")
  locked1=$(python3 -c "
import json
free=set(json.load(open('src/lib/free-ids.json')))
print(next(c['id'] for c in json.load(open('src/lib/reactions.json')) if c['id'] not in free))")
  say "deploying $want clips ($(du -sh public/free | cut -f1) of free previews in the deploy)"
  # One deploy at a time on this machine (other sessions use the same lock folder).
  local waited=0
  until mkdir private/.deploy.lock 2>/dev/null; do
    (( waited++ > 60 )) && { say "deploy lock held for 10 minutes, giving up this pass"; return 1; }
    sleep 10
  done
  local shipped=0
  for try in 1 2 3 4 5; do
    if vercel deploy --prod --yes > private/deploy.log 2>&1; then shipped=1; break; fi
    say "deploy try $try failed: $(grep -iE 'error' private/deploy.log | tail -1 | cut -c1-160)"
    sleep 20
  done
  rmdir private/.deploy.lock 2>/dev/null
  (( shipped )) || { say "DEPLOY FAILED 5 times, will try again next pass"; return 1; }
  say "deployed: $(grep -oE 'https://[a-z0-9-]+\.vercel\.app' private/deploy.log | tail -1)"
  verify "$want" "$newest" "$free1" "$locked1" || return 1
  print -r -- "$want_sum" > $STAMP
}

if [[ "${1:-}" != "--loop" ]]; then pass; exit $?; fi

say "loop started"
while true; do
  started=$(date +%s)
  # Read the batch state BEFORE the pass, so the pass after it ended picks up everything.
  finished=0
  grep -qE '^DONE|STOP' "$BATCH_LOG" 2>/dev/null && finished=1
  # Safety net: a batch whose log has not moved for 45 minutes is not running any more.
  (( $(date +%s) - $(stat -f %m "$BATCH_LOG") > 2700 )) && { say "batch log quiet for 45 min, treating the batch as over"; finished=1; }
  pass
  rc=$?
  if (( finished )); then
    if (( rc != 0 )); then say "last pass failed, one more try in 2 minutes"; sleep 120; pass; fi
    say "batch is over ($(grep -E '^DONE|STOP' "$BATCH_LOG" | tail -1 | cut -c1-120)), final publish done: $(count) clips. loop ended"
    exit 0
  fi
  wait_s=$(( EVERY - ($(date +%s) - started) ))
  (( wait_s > 0 )) && sleep $wait_s
done
