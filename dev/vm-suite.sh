#!/bin/bash
# dev/vm-suite.sh: run windOh's on-screen tests in a temporary virtual machine, on one or more
# versions of Hammerspoon 2, so results can be compared. Not part of windOh.
#   dev/vm-suite.sh "/path/to/Hammerspoon 2.app" ["/path/to/another.app" ...]
# Needs Hammerspoon 2's scripts/vm/hs2vm with its golden image. Pictures of the Settings window go to $OUT.
V=hs2-windoh; R=$(cd "$(dirname "$0")/.." && pwd); HS2=${HS2:-$HOME/Documents/dev/Hammerspoon2}; T=scripts/vm/hs2vm
CONFIG=${CONFIG:-$HOME/Library/Application Support/windOh-dev/test-config.json}
OUT=${OUT:-$(mktemp -d)}; mkdir -p "$OUT"; cd "$HS2" || exit 1
# One virtual machine at a time: another project may be using its own.
for i in {1..80}; do pgrep -f "tart run" >/dev/null || break; sleep 6; done
pgrep -f "tart run" >/dev/null && { echo "VM busy"; exit 1; }
tart list --quiet | grep -qx $V && { echo "$V exists"; exit 1; }
[ "$(df -g /System/Volumes/Data | tail -1 | awk '{print $4}')" -ge 15 ] || { echo "not enough disk"; exit 1; }
trap '$T down $V >/dev/null 2>&1; tart list --quiet | grep -x $V && { sleep 3; tart delete $V; }; echo cleaned' EXIT
$T up $V 2>&1 || exit 1
RUN=build/vm/vms/$V/run; tar -C "$R" -cf $RUN/w.tar windOh.spoon2 dev
# Default keyboard settings: the keyboard test expects them.
python3 -I -c 'import json,sys; d=json.load(open(sys.argv[1])); d["keyboard"]={}; json.dump(d,open(sys.argv[2],"w"))' "$CONFIG" $RUN/c.json
HM=$($T exec $V sh -c 'echo $HOME' | tr -d '\r')
$T exec $V sh -c 'mkdir -p ~/w ~/docs && tar -C ~/w -xf "/Volumes/My Shared Files/run/w.tar" && mkdir -p ~/w/docs/images && echo a > ~/docs/"Act A.txt" && echo b > ~/docs/"Act B.txt" && chflags uchg ~/docs/*.txt'
cat > "$OUT/init.js" <<E
globalThis.__repo = '$HM/w';
globalThis.windOhDev = hs.spoons.load('windOh', { path: '$HM/w/windOh.spoon2' });
windOhDev.start({ configPath: '$HM/w/c.json', statePath: '$HM/w/s.json' });
E
js(){ $T hs $V "$1"; }
# Clean settings, and TextEdit without the windows it had before (-F): reopened windows aren't new ones.
fresh(){ $T exec $V sh -c 'cp "/Volumes/My Shared Files/run/c.json" ~/w/c.json; rm -f ~/w/s.json; pkill -x TextEdit; pkill -x Calculator; sleep 1; open -F -a TextEdit ~/docs/"Act A.txt" ~/docs/"Act B.txt"'
  js 'hs.reload(); 1' >/dev/null 2>&1; sleep 3; $T exec $V sh -c 'pgrep -x "Hammerspoon 2" >/dev/null || { echo "NOTE: not running after a reload"; open -a "Hammerspoon 2"; }'
  for i in {1..15}; do [ "$(js 'windOhDev.running' 2>/dev/null)" = true ] && return; sleep 1; done; echo "windOh not up"; }
suite(){ local n=$1 call=$2 pre=$3 p; fresh; for p in $pre $n; do js "eval(hs.fs.read(__repo+'/dev/m$p-test.js')); 1" >/dev/null; done
  js "globalThis.done=null; Promise.resolve($call).then(r=>{done=[].concat(r).join('\n')},e=>{done='ERR '+e.message+'\n'+(e.stack||'').slice(0,300)}); 1" >/dev/null
  local t=$SECONDS out=; while [ $((SECONDS-t)) -lt 150 ]; do out=$(js 'done' 2>/dev/null); [ -n "$out" ] && [ "$out" != null ] && [ "$out" != undefined ] && break; sleep 2; done
  echo "m$n: $(grep -c ^PASS <<<"$out") pass, $(grep -c ^FAIL <<<"$out") fail ($((SECONDS-t)) s)"; grep -v ^PASS <<<"$out" | cut -c1-300; }
# The Settings window's size, and its page's, as opened and after resizing.
settings(){ fresh; js 'windOhDev.settings.open(); 1' >/dev/null; sleep 2; local s
  local W='hs.window.allWindows().find(w=>w.title==="windOh Settings")'
  for s in "" "1000,800" "600,420" "300,200" "840,640"; do
    [ -n "$s" ] && js "{const w=$W; w.moveAndResize(new HSRect(w.frame.x, w.frame.y, ${s%,*}, ${s#*,}), 0)}; 1" >/dev/null; sleep 1
    js 'globalThis.pg=null; windOhDev.settings.wv.evalJSResult("return [innerWidth,innerHeight,document.documentElement.scrollWidth,Math.round(document.querySelector(\"footer\").getBoundingClientRect().bottom)].join()",(r,e)=>{pg=e?"ERR "+e:r}); 1' >/dev/null; sleep 0.5
    echo "Settings asked ${s:-as opened}: window $(js "const f=$W.frame; [f.x,f.y,f.w,f.h].join()"), page (w,h,content w,footer end) $(js pg)"
  done; $T screenshot $V "$OUT/settings-$1.png" >/dev/null 2>&1; js 'windOhDev.settings.close(); 1' >/dev/null; }
windows(){ fresh; js 'globalThis.made=[]; globalThis.here=hs.windowfilter.create().setOverrideRule({visible:true,currentSpace:true}); here.on("windowCreated",()=>{}); globalThis.all=hs.windowfilter.create({default:{visible:true}}); all.on("windowCreated",w=>made.push(w.title)); 1' >/dev/null
  $T exec $V sh -c 'cd ~/docs; for i in 1 2 3 4 5 6 7 8; do echo x > "New $i.txt"; open -a TextEdit "New $i.txt"; sleep 0.5; done'; sleep 2
  echo "8 new windows: $(js 'const n=hs.window.allWindows().filter(w=>/^New/.test(w.title)); JSON.stringify({open:n.length,announced:made.filter(t=>/^New/.test(t)).length,onCurrentSpace:n.filter(w=>here.isWindowAllowed(w)).length})')"; }
rules(){ fresh; $T exec $V sh -c 'python3 - <<P
import json,os
p=os.path.expanduser("~/w/c.json"); d=json.load(open(p)); d["rules"]=[{"app":"com.apple.TextEdit","title":"Rule","action":"Left Half","delay":0.3}]; json.dump(d,open(p,"w"))
P
sleep 2; cd ~/docs; for i in 1 2 3 4 5 6 7 8; do echo x > "Rule $i.txt"; open -a TextEdit "Rule $i.txt"; sleep 0.4; done'; sleep 2
  echo "app rule, 8 windows: $(js 'JSON.stringify({handled:windOhDev.actions.handled.size, placed:hs.window.allWindows().filter(w=>/^Rule/.test(w.title)&&hs.screen.all().some(s=>w.frame.x===s.frame.x&&Math.abs(w.frame.w-s.frame.w/2)<2)).length})')"; }
launches(){ $T exec $V sh -c 'pkill -x TextEdit; L=~/Library/Logs/DiagnosticReports; b=$(ls $L | grep -c "^Hammerspoon 2"); u=0; c=0; for i in $(seq 1 12); do pkill -x "Hammerspoon 2"; while pgrep -x "Hammerspoon 2" >/dev/null; do sleep 0.2; done; open -a "Hammerspoon 2"; sleep 2.5; pgrep -x "Hammerspoon 2" >/dev/null && u=$((u+1)); done; sleep 3; echo "launches: $u of 12 still running, crash reports: $(( $(ls $L | grep -c "^Hammerspoon 2") - b ))"'
  echo "windOh running: $(js 'windOhDev.running'), own windows open: $(js 'JSON.stringify(hs.window.allWindows().filter(w=>w.application&&/Hammerspoon/.test(w.application.name)).map(w=>w.title))')"; }
n=0
for A in "$@"; do n=$((n+1)); echo "=== $A"; $T exec $V sh -c 'rm -rf ~/.config/Hammerspoon2/Spoons'
  $T install $V --app "$A" --config "$OUT/init.js" 2>&1 | tail -1
  js 'hs.appinfo.version+" "+hs.appinfo.build+", displays "+hs.screen.all().length'
  $T exec $V /usr/local/bin/hs2vm-guest dismiss-notifications 5 >/dev/null
  [ -n "$PARTS" ] && { eval "$PARTS"; continue; }   # e.g. PARTS='settings $n; windows'
  suite 2 'm2.main()'; suite 3 'm3.main()' 2; suite 4 'm4.main()' 2; suite 5 'm5.main(hs.fs.read(__repo+"/dev/sample-config.json"))'
  suite 6 'm6.main()'; suite 7 'm7.main()'; suite 9 'm9.setUp()'; suite 10 'm10.run()'
  settings $n; windows; rules; launches; done
