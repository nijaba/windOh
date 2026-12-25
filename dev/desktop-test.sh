#!/bin/zsh
# dev/desktop-test.sh <path of space-mover>: on-screen test of the "desktop" actions on two throwaway
# TextEdit windows. Waits up to 30 minutes for the owner to quit Hammerspoon 2 (it never quits it
# itself), starts Hammerspoon 2 with a configuration of its own, for that launch only, runs
# desktop-test.js, then starts Hammerspoon 2 again as usual. The owner's init.js is not touched.
HERE="${0:A:h}"; REPO="${HERE:h}"; HELPER="${1:A}"
D=~/Library/Caches/windOh-desktops; ME="windOh-${REPO:t}"; DOM=net.tenshu.Hammerspoon-2
[ -x "$HELPER" ] || { echo "usage: $0 <path of space-mover>"; exit 2; }
hspid() { pgrep -x "Hammerspoon 2"; }
visible() { "$HELPER" list | grep 'display 1 ' | sed -n 's/^\*.*desktop \([0-9]*\).*/\1/p'; }
locked() { ioreg -n Root -d1 | grep -q '"CGSSessionScreenIsLocked"=Yes'; }
mkdir -p $D/docs
BEFORE=$(defaults read $DOM configLocation); INIT=$(md5 -q ~/.config/Hammerspoon2/init.js)
echo "waiting for Hammerspoon 2 to quit"
for i in {1..1800}; do hspid >/dev/null || break; sleep 1; done
hspid >/dev/null && { echo "not quit within 30 minutes; nothing done"; exit 1; }
sleep 2; hspid >/dev/null && { echo "Hammerspoon 2 came back; nothing done"; exit 1; }
TE=; HS=; WATCH=; LOCKED=
cleanup() {
  trap - EXIT HUP INT TERM
  [ -n "$WATCH" ] && kill $WATCH
  if [ -n "$HS" ]; then kill $HS; for i in {1..30}; do kill -0 $HS 2>/dev/null || break; sleep 0.3; done; fi
  [ -n "$W1" ] && "$HELPER" release $W1
  [ -n "$TE" ] && kill $TE
  chflags nouchg $D/docs/*.txt(N); rm -f $D/docs/*.txt(N)
  hspid >/dev/null || open -g -a "Hammerspoon 2"
  sleep 4; echo "your Hammerspoon 2: ${$(hspid):-NOT RUNNING}"
  [ "$(defaults read $DOM configLocation)" = "$BEFORE" ] && echo "configuration path unchanged" || echo "CONFIGURATION PATH CHANGED, was: $BEFORE"
  [ "$(md5 -q ~/.config/Hammerspoon2/init.js)" = "$INIT" ] && echo "init.js unchanged" || echo "INIT.JS CHANGED"
  [ -n "$LOCKED" ] && "$HERE/screen-lock.sh" free "$ME"
  echo "--- test.log"; cat $D/test.log; echo "--- desktops shown (ms)"; cat $D/watch.log
}
trap cleanup EXIT; trap 'exit 130' HUP INT TERM
rm -f $D/test.log $D/watch.log $D/state.json
"$HERE/screen-lock.sh" take "$ME" 5 || exit 1; LOCKED=1
locked && { echo "the screen is locked; nothing done"; exit 1; }
[ "$(visible)" = 1 ] && [ "$("$HELPER" list | grep -c "display 1 .*desktop")" = 3 ] || { echo "needs 3 desktops on the first display, with the first one showing"; exit 1; }

for f in moves stays; do echo "windOh test: this window $f" > $D/docs/$f.txt; chflags uchg $D/docs/$f.txt; done
before=($(pgrep -x TextEdit)); W=()
open -n -F -a TextEdit $D/docs/stays.txt $D/docs/moves.txt
for i in {1..50}; do sleep 0.2
  [ -z "$TE" ] && for p in $(pgrep -x TextEdit); do (( ${before[(Ie)$p]} )) || TE=$p; done
  [ -n "$TE" ] && W=($("$HELPER" windows | awk -v p=$TE '$3==p{print $1}')) && [ ${#W} -eq 2 ] && break; done
[ ${#W} -eq 2 ] || { echo "test windows didn't open"; exit 1; }
W1=$W[1]

cat > $D/windOh.json <<EOT
{ "version": 1,
  "options": { "autoApply": false, "applyOnWake": false, "notifyOnAutoApply": false, "defaultActionsAdded": true, "desktopHelper": "$HELPER" },
  "actions": [
    { "name": "To Next", "type": "desktop", "to": "next" },
    { "name": "To Previous", "type": "desktop", "to": "previous" },
    { "name": "Go to 3", "type": "desktop", "to": 3 },
    { "name": "Send to 3", "type": "desktop", "to": 3, "follow": false },
    { "name": "Next, then Left Half", "type": "chain", "mode": "together", "steps": [
      { "type": "desktop", "to": "next" }, { "type": "grid", "cols": 2, "rows": 1, "x": 0, "y": 0, "w": 1, "h": 1 } ] }
  ] }
EOT
cat > $D/init.js <<EOT
// Written by windOh's dev/desktop-test.sh, for one test run.
try {
  globalThis.T = { helper: '$HELPER', win: $W1, sibling: $W[2], log: '$D/test.log' };
  T.windOh = hs.spoons.load('windOh', { path: '$REPO/windOh.spoon2' });
  T.windOh.start({ configPath: '$D/windOh.json', statePath: '$D/state.json' });
  hs.timer.doAfter(2, () => { (0, eval)(hs.fs.read('$REPO/dev/desktop-test.js')); });
} catch (e) { hs.fs.write('$D/test.log', 'FAIL did not start: ' + e.message + '\nDONE\n'); }
EOT
[ -n "$DRY" ] && { echo "dry run: stopping before Hammerspoon"; exit 0; }
open -g -a "Hammerspoon 2" --args -configLocation $D/init.js
for i in {1..50}; do sleep 0.2; HS=$(hspid) && break; done
[ -n "$HS" ] || { echo "Hammerspoon 2 didn't start"; exit 1; }
zmodload zsh/datetime
( t0=$EPOCHREALTIME; last=; while :; do v=$(visible); [ "$v" != "$last" ] && { printf '%6d  desktop %s\n' $(( (EPOCHREALTIME - t0) * 1000 )) "$v"; last=$v; }; sleep 0.03; done ) > $D/watch.log & WATCH=$!
for i in {1..120}; do sleep 1; grep -q '^DONE' $D/test.log 2>/dev/null && break
  [ $i = 5 ] && echo "Hammerspoon windows open: $("$HELPER" windows | grep -c Hammerspoon)"; done
grep -q '^DONE' $D/test.log 2>/dev/null || echo "the test didn't finish"
locked && { echo "THE SCREEN WAS LOCKED DURING THE TEST: the result doesn't count"; exit 1; }
exit 0
