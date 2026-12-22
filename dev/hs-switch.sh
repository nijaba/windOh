#!/bin/zsh
# dev/hs-switch.sh dev|stable|ipc|bare: switch the owner's Hammerspoon 2 between the stable windOh and
# this checkout (dev, with the hs2 CLI on and a separate test settings file). Not part of windOh.
#   dev     saves the stable init.js, appends the dev block, restarts Hammerspoon 2
#   stable  puts the saved stable init.js back and reloads
#   ipc     stable init.js plus hs.ipc.start() (for installing a release)
#   bare    Hammerspoon alone, with no windOh and no Spoons (for checking Hammerspoon bugs)
# dev, ipc and bare take the screen lock shared with other projects (screen-lock.sh); stable frees it.
set -e
HERE="${0:A:h}"
REPO="${HERE:h}"
# Two sessions working on windOh must not share a lock: a worktree adds its own name.
WHO=windOh; [ -f "$REPO/.git" ] && WHO="windOh-${REPO:t}"
DEV="$HOME/Library/Application Support/windOh-dev"
CFG="$HOME/.config/hammerspoon2/init.js"
H="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
PIDFILE="$DEV/hammerspoon.pid"
RUNNING=$(pgrep -x "Hammerspoon 2" || true)
# Only quit the Hammerspoon this script started itself, never one the owner started.
mine() { [ -z "$RUNNING" ] || [ "$RUNNING" = "$(cat "$PIDFILE" 2>/dev/null)" ]; }
check() { mine || { echo "Hammerspoon 2 was not started by this script: ask the owner to quit it, then run this again"; exit 1; }; }
restart() {
  if [ -n "$RUNNING" ]; then
    kill "$RUNNING"; for i in $(seq 1 20); do kill -0 "$RUNNING" 2>/dev/null || break; sleep 0.3; done
  fi
  open -a "Hammerspoon 2"
  for i in $(seq 1 20); do sleep 1; print -r -- 1 | timeout 3 "$H" --no-prompt >/dev/null 2>&1 && break; done
  pgrep -x "Hammerspoon 2" > "$PIDFILE" || true
}
case "$1" in
  dev)
    check; "$HERE/screen-lock.sh" take "$WHO" 10 || exit 1
    # Save the stable config without the ipc line an earlier "ipc" switch may have added.
    grep -q "windOh DEV" "$CFG" || grep -v '^hs\.ipc\.start()$' "$CFG" > "$DEV/stable-init.js"
    head -21 "$DEV/stable-init.js" > "$CFG"
    cat >> "$CFG" <<EOT

// ---- windOh DEV (test run by Claude; replaced by the stable version afterwards) ----
hs.ipc.start()
try {
  globalThis.windOhDev = hs.spoons.load('windOh', { path: '$REPO/windOh.spoon2' })
  windOhDev.start({ configPath: '$DEV/test-config.json', statePath: '$DEV/test-state.json' })
} catch (e) { console.log('windOh dev failed: ' + e.message) }
EOT
    restart; echo "dev on" ;;
  ipc)
    check; "$HERE/screen-lock.sh" take "$WHO" 5 || exit 1
    cp "$DEV/stable-init.js" "$CFG"; printf '\nhs.ipc.start()\n' >> "$CFG"; restart; echo "stable + ipc" ;;
  bare)
    check; "$HERE/screen-lock.sh" take "$WHO" 10 || exit 1
    grep -q "windOh DEV" "$CFG" || grep -v '^hs\.ipc\.start()$' "$CFG" > "$DEV/stable-init.js"
    printf '// windOh DEV: bare\nhs.ipc.start()\n' > "$CFG"; restart; echo "bare on" ;;
  stable)
    cp "$DEV/stable-init.js" "$CFG"
    if mine; then
      # Reloading replaces the process and drops the connection, so hs2 reports an error even when it works.
      print -r -- 'hs.reload()' | timeout 5 "$H" --no-prompt >/dev/null 2>&1 || true
      for i in $(seq 1 10); do sleep 1; pgrep -x "Hammerspoon 2" >/dev/null && break; done
      pgrep -x "Hammerspoon 2" >/dev/null || open -a "Hammerspoon 2"
    else
      echo "ask the owner to choose Reload Config"
    fi
    sleep 2; mine && pgrep -x "Hammerspoon 2" > "$PIDFILE"
    grep -c "ipc.start" "$CFG" || true; "$HERE/screen-lock.sh" free "$WHO" || true; echo "stable on" ;;
  *) echo "usage: $0 dev|stable|ipc|bare"; exit 1 ;;
esac
