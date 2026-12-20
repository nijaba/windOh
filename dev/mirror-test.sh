#!/bin/zsh
# dev/mirror-test.sh: simulate unplugging displays with mirroring and log hs.screen "change" events.
# Needs hs.ipc.start() in the Hammerspoon 2 config and `displayplacer` (brew install displayplacer).
#
# Safety:
#  - The display setup is recorded with displayplacer first; the run aborts unless the recording
#    looks valid and nothing is mirrored yet.
#  - Every mirroring step has a watchdog that restores the recorded setup after 30 s, independent of
#    Hammerspoon.
#  - On any exit (error, Ctrl-C, closed terminal) displays and windows are restored and the
#    Hammerspoon listener is removed.
set -u
REPO=${0:A:h:h}
HS2="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
DEV="$HOME/Library/Application Support/windOh-dev"
mkdir -p "$DEV"
hs() { echo "$1" | "$HS2" --no-prompt; }
die() { echo "abort: $1" >&2; exit 1; }

# 1. Record displays and check the recording before touching anything.
displayplacer list | grep '^displayplacer ' | tail -1 > "$DEV/displays-latest.sh"
[ -s "$DEV/displays-latest.sh" ] || die "displayplacer recorded nothing"
grep -q 'mirror' "$DEV/displays-latest.sh" && die "a display is already mirrored; un-mirror first"
N=$(hs 'hs.screen.all().length') || die "hs2 can't reach Hammerspoon 2 (is hs.ipc.start() in init.js?)"
[ "$N" -ge 2 ] || die "need at least 2 displays, found $N"
RECORDED=$(grep -o 'id:' "$DEV/displays-latest.sh" | wc -l | tr -d ' ')
[ "$RECORDED" = "$N" ] || die "displayplacer recorded $RECORDED displays, Hammerspoon sees $N"

hs "eval(hs.fs.read('$REPO/dev/arrangement.js')); devArrangement.save()" || die "could not save windows"

restore_displays() { zsh "$DEV/displays-latest.sh"; }
watchdog_pid=""
arm()    { ( sleep 30; zsh "$DEV/displays-latest.sh" ) & watchdog_pid=$!; }
disarm() { [ -n "$watchdog_pid" ] && kill $watchdog_pid 2>/dev/null; watchdog_pid=""; }
cleanup() {
  trap - EXIT HUP INT TERM
  disarm
  [ "$(hs 'hs.screen.all().length' 2>/dev/null)" = "$N" ] || { restore_displays; sleep 6; }
  hs "hs.screen.off('change', globalThis.__scrFn); delete globalThis.__scrFn; delete globalThis.__scr; delete globalThis.__t0; 'listener removed'"
  sleep 1
  hs "devArrangement.restore()"
  sleep 2
  echo "== windows off by >2pt after restore:"; hs "JSON.stringify(devArrangement.diff().map(d => d.app))"
}
trap cleanup EXIT HUP INT TERM

# 2. Log screen changes inside Hammerspoon.
hs "globalThis.__scr = [];
globalThis.__scrFn = () => globalThis.__scr.push({t: Date.now(), n: hs.screen.all().length});
hs.screen.on('change', globalThis.__scrFn); 'logging'"

# Screens are referred to by their index in hs.screen.all() at the start of the run (s0 = first).
NAMES=$(hs "hs.screen.all().map((s, i) => 's' + i + '=' + s.name).join(', ')")
echo "screens: $NAMES"
UUIDS=$(hs "JSON.stringify(hs.screen.all().map(s => s.uuid))")
PICK="const U = $UUIDS; const by = i => hs.screen.all().find(s => s.uuid === U[i]);"

# step <label> <js that mirrors>: mirror, wait, unmirror, wait; print events for each half.
step() {
  local label=$1 js=$2
  arm
  hs "globalThis.__scr = []; globalThis.__t0 = Date.now(); $PICK $js"
  sleep 8
  echo "== $label: mirror";   hs "JSON.stringify({events: __scr.map(e => ({ms: e.t - __t0, n: e.n})), now: hs.screen.all().length})"
  hs "globalThis.__scr = []; globalThis.__t0 = Date.now(); hs.screen.all().forEach(s => { try { s.mirrorStop() } catch (e) {} }); 'stop'"
  sleep 8
  echo "== $label: unmirror"; hs "JSON.stringify({events: __scr.map(e => ({ms: e.t - __t0, n: e.n})), now: hs.screen.all().length})"
  disarm
  # If unmirroring through Hammerspoon left anything mirrored, fall back to displayplacer.
  [ "$(hs 'hs.screen.all().length')" = "$N" ] || { echo "(fallback: displayplacer)"; restore_displays; sleep 6; }
}

# Every pair (b mirrors a), then everything onto s0.
for (( a = 0; a < N; a++ )); do for (( b = 0; b < N; b++ )); do
  [ $a -lt $b ] && step "s$b onto s$a" "by($b).mirrorOf(by($a))"
done; done
if [ "$N" -ge 3 ]; then
  ALL=""; for (( b = 1; b < N; b++ )); do ALL="$ALL by($b).mirrorOf(by(0));"; done
  step "all onto s0 ($N→1)" "$ALL"
fi
sleep 3
# cleanup runs on EXIT: restores displays if needed, removes the listener, restores windows.
