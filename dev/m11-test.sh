#!/bin/zsh
# dev/m11-test.sh: runs m11-test.js on the owner's screen, with the dev build, on three windows of a TextEdit of its
# own. Puts the stable windOh back afterwards. Takes the screen lock through hs-switch.sh.
HERE="${0:A:h}"; H="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"; D=~/Library/Caches/windOh-sort; TE=
hs() { print -r -- "$1" | timeout 10 "$H" --no-prompt; }
ioreg -n Root -d1 | grep -q '"CGSSessionScreenIsLocked"=Yes' && { echo "the screen is locked; nothing done"; exit 1; }
"$HERE/hs-switch.sh" dev || exit 1
cleanup() { trap - EXIT HUP INT TERM; [ -n "$TE" ] && kill $TE; chflags nouchg $D/*.txt; rm -f $D/*.txt; "$HERE/hs-switch.sh" stable; }
trap cleanup EXIT; trap 'exit 130' HUP INT TERM
mkdir -p $D; for n in one two three; do echo "windOh test window" > "$D/windOh sort $n.txt"; chflags uchg "$D/windOh sort $n.txt"; done
before=($(pgrep -x TextEdit)); open -n -g -F -a TextEdit $D/*.txt; sleep 3
for p in $(pgrep -x TextEdit); do (( ${before[(Ie)$p]} )) || TE=$p; done
hs "eval(hs.fs.read('$HERE/m11-test.js')); 'started'"
for i in {1..60}; do sleep 1; [[ "$(hs 'String(m11.done)')" == *true* ]] && break; done
hs "m11.lines.join('\n')"
