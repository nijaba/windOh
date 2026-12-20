#!/bin/zsh
# dev/hs-switch.sh dev|stable|ipc: switch the owner's Hammerspoon 2 between the stable windOh and
# this checkout (dev, with the hs2 CLI on and a separate test settings file). Not part of windOh.
#   dev     saves the stable init.js, appends the dev block, restarts Hammerspoon 2
#   stable  puts the saved stable init.js back and reloads
#   ipc     stable init.js plus hs.ipc.start() (for installing a release)
set -e
DEV="$HOME/Library/Application Support/windOh-dev"
CFG="$HOME/.config/hammerspoon2/init.js"
H="/Applications/Hammerspoon 2.app/Contents/MacOS/hs2"
restart() {
  pkill -x "Hammerspoon 2" || true; sleep 2; open -a "Hammerspoon 2"
  for i in $(seq 1 20); do sleep 1; print -r -- 1 | timeout 3 "$H" --no-prompt >/dev/null 2>&1 && return 0; done
  return 0
}
case "$1" in
  dev)
    # Save the stable config without the ipc line an earlier "ipc" switch may have added.
    grep -q "windOh DEV" "$CFG" || grep -v '^hs\.ipc\.start()$' "$CFG" > "$DEV/stable-init.js"
    head -21 "$DEV/stable-init.js" > "$CFG"
    cat >> "$CFG" <<EOT

// ---- windOh DEV (test run by Claude; replaced by the stable version afterwards) ----
hs.ipc.start()
try {
  globalThis.windOhDev = hs.spoons.load('windOh', { path: '~/Documents/dev/windOh/windOh.spoon2' })
  windOhDev.start({ configPath: '$DEV/test-config.json', statePath: '$DEV/test-state.json' })
} catch (e) { console.log('windOh dev failed: ' + e.message) }
EOT
    restart; echo "dev on" ;;
  ipc)
    cp "$DEV/stable-init.js" "$CFG"; printf '\nhs.ipc.start()\n' >> "$CFG"; restart; echo "stable + ipc" ;;
  stable)
    cp "$DEV/stable-init.js" "$CFG"
    print -r -- 'hs.reload()' | timeout 5 "$H" --no-prompt >/dev/null 2>&1 || restart
    sleep 3; grep -c "ipc.start" "$CFG" || true; echo "stable on" ;;
  *) echo "usage: $0 dev|stable|ipc"; exit 1 ;;
esac
