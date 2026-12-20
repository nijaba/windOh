#!/bin/zsh
# dev/m1-test.sh: milestone 1 on-screen tests (layouts, links, undo, broken config, auto-apply,
# last arrangement, wake). Needs: windOh dev loaded as globalThis.windOhDev with a test config,
# hs.ipc.start(), displayplacer, and 4 TextEdit test windows titled
# "Notes A.txt", "Notes B.txt", "Inbox (12).txt", "Inbox (3).txt".
# Displays: recorded first, 30 s watchdog while mirrored, restored on any exit.
set -u
REPO=${0:A:h:h}
HS2="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
DEV="$HOME/Library/Application Support/windOh-dev"
CFG="$DEV/test-config.json"
hs() { echo "$1" | "$HS2" --no-prompt; }
link() { open -g "hammerspoon2://windoh?$1"; sleep 1.2; }
PASS=0; FAIL=0
check() {  # check <name> <js returning [] or "" when it passes>
  local r; r=$(hs "$2")
  if [ "$r" = "[]" ] || [ "$r" = "" ] || [ "$r" = "true" ]; then echo "PASS $1"; PASS=$((PASS+1)); else echo "FAIL $1: $r"; FAIL=$((FAIL+1)); fi
}

displayplacer list | grep '^displayplacer ' | tail -1 > "$DEV/displays-latest.sh"
[ -s "$DEV/displays-latest.sh" ] && ! grep -q mirror "$DEV/displays-latest.sh" || { echo "abort: display recording"; exit 1; }
N=$(hs 'hs.screen.all().length'); [ "$N" -ge 3 ] || { echo "abort: need 3 displays"; exit 1; }
watchdog_pid=""
arm()    { ( sleep 30; zsh "$DEV/displays-latest.sh" ) & watchdog_pid=$!; }
disarm() { [ -n "$watchdog_pid" ] && kill $watchdog_pid 2>/dev/null; watchdog_pid=""; }
unmirror() { hs "hs.screen.all().forEach(s => { try { s.mirrorStop() } catch (e) {} }); 'ok'" >/dev/null; sleep 1; [ "$(hs 'hs.screen.all().length')" = "$N" ] || zsh "$DEV/displays-latest.sh"; disarm; }
cleanup() { trap - EXIT HUP INT TERM; disarm; [ "$(hs 'hs.screen.all().length' 2>/dev/null)" = "$N" ] || zsh "$DEV/displays-latest.sh"; echo "== $PASS passed, $FAIL failed"; }
trap cleanup EXIT HUP INT TERM

hs "globalThis.__m1Uuids = null; eval(hs.fs.read('$REPO/dev/m1-test.js'))"
# Faster settings for the test config.
hs "windOhDev.store.edit(c => { c.layouts = []; c.auto = {sets: {}, counts: {}}; c.options.notifyOnAutoApply = true; c.options.autoApply = true; }); windOhDev.store.state.last = {}; windOhDev.store.saveState(); 'reset'"

HOME_SPEC='{"Notes A.txt":[0,0.02,0.02,0.45,0.5],"Notes B.txt":[1,0.1,0.1,0.8,0.8],"Inbox (12).txt":[2,0.5,0.05,0.48,0.9],"Inbox (3).txt":[0,0.55,0.5,0.4,0.45]}'
SCRAMBLE='{"Notes A.txt":[0,0.3,0.3,0.2,0.2],"Notes B.txt":[0,0.32,0.32,0.2,0.2],"Inbox (12).txt":[0,0.34,0.34,0.2,0.2],"Inbox (3).txt":[0,0.36,0.36,0.2,0.2]}'

echo "-- 1. save, apply and undo through links"
hs "globalThis.E = m1.place($HOME_SPEC); 'placed'" >/dev/null; sleep 0.5
hs "globalThis.E = m1.frames(); 'ok'" >/dev/null
link "action=save&layout=Test%20Three"
check "save keeps 4 test windows" "String(m1.onlyTestWindows('Test Three') === 4 || 'got ' + m1.onlyTestWindows('Test Three'))"
hs "globalThis.S = m1.place($SCRAMBLE); 'ok'" >/dev/null; sleep 0.5
link "action=apply&layout=Test%20Three"; sleep 0.5
check "apply puts windows back on 3 displays" "JSON.stringify(m1.diff(E))"
link "action=undo"; sleep 0.6
check "undo restores the frames before apply" "JSON.stringify(m1.diff(S))"

echo "-- 2. hand edit: loose title match and reload"
python3 -I - "$CFG" <<'EOF'
import json,sys
p=sys.argv[1]; c=json.load(open(p))
for l in c["layouts"]:
    for w in l["windows"]:
        if w["title"]=="Inbox (12).txt": w["title"]="Inbox (99).txt"
json.dump(c,open(p,"w"),indent=2)
EOF
sleep 2.5
check "hand edit is picked up" "String(windOhDev.store.config.layouts[0].windows.some(w => w.title === 'Inbox (99).txt'))"
link "action=apply&layout=Test%20Three"; sleep 0.5
check "\"Inbox (99)\" in the file still finds \"Inbox (12)\"" "JSON.stringify(m1.diff(E))"

echo "-- 3. broken settings file is never overwritten"
cp "$CFG" "$DEV/test-config.good"
printf '{ "layouts": [ oops ' > "$CFG"; sleep 2.5
check "error reported" "String(!!windOhDev.store.error)"
link "action=save&layout=Should%20Not%20Save"
check "file left as the owner wrote it" "String(hs.fs.read('$CFG') === '{ \"layouts\": [ oops ')"
check "layouts still usable from memory" "String(windOhDev.store.config.layouts.length === 1)"
cp "$DEV/test-config.good" "$CFG"; sleep 2.5
check "fixed file is read again" "String(windOhDev.store.error === null)"

echo "-- 4. auto-apply: display count, then exact display set, with notification"
hs "const k = hs.screen.all().map(s => s.uuid).sort().join(','); windOhDev.store.edit(c => { c.auto.counts['2'] = 'Test Three'; c.auto.sets[k] = 'Test Three'; }); 'ok'" >/dev/null
hs "m1.place($SCRAMBLE); globalThis.__n0 = windOhDev.ui.notifications.length; 'ok'" >/dev/null
arm; hs "m1.scr(2).mirrorOf(m1.scr(0))" >/dev/null; sleep 5
check "2 displays: count default applied, all windows on screen" "JSON.stringify(m1.onScreen())"
check "window from the missing display went to the main display" "String(m1.screenOf('Inbox (12).txt') === hs.screen.main().name || m1.screenOf('Inbox (12).txt'))"
check "notification with Undo sent" "String(windOhDev.ui.notifications.length > __n0)"
hs "m1.place($SCRAMBLE); 'ok'" >/dev/null
unmirror; sleep 4.5
check "3 displays again: exact-set default applied" "JSON.stringify(m1.diff(E))"

echo "-- 5. last arrangement per display set"
hs "windOhDev.store.edit(c => { c.auto = {sets: {}, counts: {}}; }); 'ok'" >/dev/null
LAST='{"Notes A.txt":[1,0.05,0.05,0.5,0.5],"Notes B.txt":[2,0.1,0.1,0.6,0.6],"Inbox (12).txt":[0,0.6,0.1,0.3,0.3],"Inbox (3).txt":[0,0.1,0.6,0.3,0.3]}'
hs "globalThis.P = m1.place($LAST); 'ok'" >/dev/null; sleep 0.5
hs "windOhDev.engine.quietUntil = 0; windOhDev.engine.rememberLast(true); m1.onlyTestWindowsInLast(); 'ok'" >/dev/null
arm; hs "m1.scr(1).mirrorOf(m1.scr(0))" >/dev/null; sleep 5
hs "m1.place($SCRAMBLE); 'ok'" >/dev/null
unmirror; sleep 4.5
check "back to 3 displays: last arrangement restored" "JSON.stringify(m1.diff(P))"
check "no snapshot taken while windows were dumped" "String(windOhDev.engine.quietUntil > Date.now())"
hs "m1.place($SCRAMBLE); 'ok'" >/dev/null
link "action=restore"; sleep 0.6
check "restore link (same as ⌃⌥⌘R) brings it back" "JSON.stringify(m1.diff(P))"

echo "-- 6. wake/unlock with the same displays puts dumped windows back"
hs "windOhDev.engine.goingAway(); m1.place($SCRAMBLE); windOhDev.engine.cameBack(); 'ok'" >/dev/null; sleep 4
check "windows moved during sleep are put back" "JSON.stringify(m1.diff(P))"
