#!/bin/zsh
# dev/mirror-test.sh: simulate unplugging displays with mirroring and log hs.screen "change" events.
# Safety: the current display setup is recorded with displayplacer first; every mirroring step has a
# watchdog that restores it after 30 s, independent of Hammerspoon. Windows are saved and restored.
set -u
REPO=${0:A:h:h}
HS2="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
DEV="$HOME/Library/Application Support/windOh-dev"
mkdir -p "$DEV"
hs() { echo "$1" | "$HS2" --no-prompt; }

# 1. Record displays and windows.
displayplacer list | grep '^displayplacer ' | tail -1 > "$DEV/displays-latest.sh"
hs "eval(hs.fs.read('$REPO/dev/arrangement.js')); devArrangement.save()"

restore_displays() { zsh "$DEV/displays-latest.sh"; }
watchdog_pid=""
arm()    { ( sleep 30; zsh "$DEV/displays-latest.sh" ) & watchdog_pid=$!; }
disarm() { [ -n "$watchdog_pid" ] && kill $watchdog_pid 2>/dev/null; watchdog_pid=""; }
trap 'disarm; restore_displays; exit 1' INT TERM

# 2. Log screen changes inside Hammerspoon.
hs "globalThis.__scr = []; globalThis.__scrFn && hs.screen.off && hs.screen.off('change', globalThis.__scrFn);
globalThis.__scrFn = () => globalThis.__scr.push({t: Date.now(), n: hs.screen.all().length, names: hs.screen.all().map(s => s.name)});
hs.screen.on('change', globalThis.__scrFn); 'logging'"

# step <label> <js that mirrors>: mirror, wait, unmirror, wait; print events for each half.
step() {
  local label=$1 js=$2
  arm
  hs "globalThis.__scr = []; globalThis.__t0 = Date.now(); $js"
  sleep 8
  echo "== $label: mirror"; hs "JSON.stringify({events: __scr.map(e => ({ms: e.t - __t0, n: e.n})), now: hs.screen.all().map(s=>s.name)})"
  hs "globalThis.__scr = []; globalThis.__t0 = Date.now(); hs.screen.all().forEach(s => { try { s.mirrorStop() } catch (e) {} }); 'stop'"
  sleep 8
  echo "== $label: unmirror"; hs "JSON.stringify({events: __scr.map(e => ({ms: e.t - __t0, n: e.n})), now: hs.screen.all().map(s=>s.name)})"
  disarm
  # If unmirroring through Hammerspoon left anything mirrored, fall back to displayplacer.
  [ "$(hs 'hs.screen.all().length')" = "3" ] || { echo "(fallback: displayplacer)"; restore_displays; sleep 6; }
}

S='const by = n => hs.screen.all().find(s => s.name.indexOf(n) === 0);'
step "1080p onto 4K (3→2)"       "$S by('1080p').mirrorOf(by('4K'))"
step "Built-in onto 4K (3→2)"  "$S by('Built-in').mirrorOf(by('4K'))"
step "1080p onto Built-in (3→2)"  "$S by('1080p').mirrorOf(by('Built-in'))"
step "1080p+Built-in onto 4K (3→1)" "$S const l = by('4K'); by('1080p').mirrorOf(l); by('Built-in').mirrorOf(l)"

# 3. Put everything back.
sleep 3
hs "devArrangement.restore()"
sleep 2
echo "== windows off by >2pt after restore:"; hs "JSON.stringify(devArrangement.diff().map(d => d.app))"
