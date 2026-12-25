#!/bin/zsh
# dev/m8-test.sh: on-screen checks of URLDispatcher against the dev build (after dev/hs-switch.sh dev).
# Hands real links to Hammerspoon with "open -b", so it need not be the default browser. The links go to
# a small local server, which notes the browser that asks; its pages close themselves.
HS2="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
HERE="${0:A:h}"; PORT=8932; LOG=$(mktemp); FAILED=0
hs() { print -r -- "$1" | timeout 10 "$HS2" --no-prompt; }
python3 "$HERE/link-server.py" $PORT "$LOG" & SRV=$!
trap 'kill $SRV; rm -f "$LOG"' EXIT
sleep 0.5
ok() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: got '$2', wanted '$3'"; FAILED=1; fi; }
link() {   # name, path, wanted browser
  : > "$LOG"; open -b net.tenshu.Hammerspoon-2 "http://127.0.0.1:$PORT$2"
  for i in {1..40}; do [ -s "$LOG" ] && break; sleep 0.2; done; sleep 0.4
  ok "$1" "$(cat "$LOG")" "$2 $3"
}
state() { hs "windOhDev.extras.status.URLDispatcher.state"; }
config() { hs "const c = JSON.parse(hs.fs.read(windOhDev.store.path)); c.extras = $1; hs.fs.write(windOhDev.store.path, JSON.stringify(c)); 'ok'" >/dev/null; sleep 1.2; }
R="fallback: 'com.apple.Safari', rules: [{ site: '127.0.0.1:$PORT/work', browser: 'com.google.Chrome', profile: 'test' }, { site: '127.0.0.1/plain', browser: 'com.google.Chrome' }], profiles: [{ name: 'Test', folder: 'Default' }]"

config "{ URLDispatcher: { enabled: true, $R } }"
for i in {1..40}; do [ "$(state)" = on ] && break; sleep 0.4; done
ok "Downloads and starts" "$(state)" on
echo "INFO browsers offered: $(hs "windOhDev.settings.open('extras'); windOhDev.settings.browsers.map(b => b[1]).join(', ')")"; hs "windOhDev.settings.close(); 1" >/dev/null
link "A site opens in its browser and profile" "/work/a?x=1&y=%20z" Chrome
link "A look-alike path goes to the fallback" "/workshop" Safari
link "Any other link goes to the fallback" "/other" Safari
link "A site without a profile" "/plain" Chrome
F=$(hs "hs.application.frontmost().name" | tail -1)      # whatever app the owner has in front
config "{ URLDispatcher: { enabled: true, $R, apps: [{ app: '$F', browser: 'com.google.Chrome' }] } }"
link "From the app in front ($F)" "/other" Chrome
config "{ URLDispatcher: { enabled: true, $R, apps: [{ app: 'No Such App', browser: 'com.google.Chrome' }] } }"
link "From another app" "/other" Safari
config "{ URLDispatcher: { enabled: true, $R } }"
hs "windOhDev.stop(); 1" >/dev/null; sleep 0.5
link "After the emergency stop" "/work/stopped" Safari
hs "windOhDev.start(); 1" >/dev/null; sleep 1.5
link "After a start" "/work/again" Chrome
config "{ URLDispatcher: { enabled: false, $R } }"
ok "Turned off" "$(state)" off
link "With the extra off" "/work/off" Safari
config "{}"
link "With the extra gone from the settings" "/work/gone" Safari
sleep 1.5
echo "INFO test pages still open: $(hs "hs.window.allWindows().filter(w => /windOh link test/.test(w.title)).length")"
exit $FAILED
