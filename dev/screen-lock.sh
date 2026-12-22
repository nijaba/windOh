#!/bin/zsh
# dev/screen-lock.sh: one on-screen test at a time, across projects. Not part of windOh.
#   take <who> [minutes]   waits up to 60 s for the lock, then holds it (default 5 minutes, at most 15)
#   free <who>             gives it back (only your own)
#   show                   who holds it
# take also waits while an Xcode test is running, unless the lock's taker is the one running it
# (set SCREEN_LOCK_NO_XCODE=1).
# A lock past its time counts as free, so a test that died doesn't block the others.
LOCK="$HOME/Library/Caches/screen-test.lock"
now() { date +%s; }
who() { sed -n 1p "$LOCK/info" 2>/dev/null; }
left() { local u=$(sed -n 2p "$LOCK/info" 2>/dev/null); [ -n "$u" ] || u=$(( $(stat -f %m "$LOCK" 2>/dev/null || echo 0) + 30 )); echo $(( u - $(now) )); }
case "$1" in
  take)
    [ -n "$2" ] || { echo "say who: $0 take <who> [minutes]"; exit 2; }
    min=${3:-5}; [[ "$min" == <1-15> ]] || { echo "minutes: 1 to 15"; exit 2; }
    for i in {1..30}; do
      if [ -z "$SCREEN_LOCK_NO_XCODE" ] && pgrep -f 'xcodebuild.* test' >/dev/null; then xc=1; sleep 2; continue; fi; xc=
      if [ -d "$LOCK" ] && { [ "$(who)" = "$2" ] || [ $(left) -le 0 ]; }; then
        # mv is atomic: only one of several waiting tests gets to clear an old lock.
        old="$LOCK.old.$$"; mv "$LOCK" "$old" 2>/dev/null && rm -f "$old/info" && rmdir "$old"
      fi
      if mkdir "$LOCK" 2>/dev/null; then
        printf '%s\n%s\n' "$2" $(( $(now) + min * 60 )) > "$LOCK/info"; echo "screen lock: $2, $min min"; exit 0
      fi
      sleep 2
    done
    [ -n "$xc" ] && { echo "screen lock: an Xcode test is still running"; exit 1; }
    echo "screen lock: still held by $(who), $(left) s left"; exit 1 ;;
  free)
    [ -d "$LOCK" ] || { echo "screen lock: already free"; exit 0; }
    [ "$(who)" = "$2" ] || { echo "screen lock: held by $(who), not $2"; exit 1; }
    rm -f "$LOCK/info" && rmdir "$LOCK" && echo "screen lock: free" ;;
  show) if [ -d "$LOCK" ] && [ $(left) -gt 0 ]; then echo "$(who), $(left) s left"; else echo free; fi ;;
  *) echo "usage: $0 take <who> [minutes] | free <who> | show"; exit 2 ;;
esac
