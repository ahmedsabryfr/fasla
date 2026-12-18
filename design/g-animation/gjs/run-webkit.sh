#!/bin/bash
# Measures a page in WebKitGTK (Tauri's engine on Linux) with a throwaway headless GNOME Shell as the display
# (same isolation as run-headless.sh: private D-Bus, HOME, runtime dir, in-memory settings; no extensions).
# Usage: ./run-webkit.sh <url> [seconds=8] [out=../results/webkit.json] [width=1280] [height=800]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
URL="$1"; SECS="${2:-8}"; OUT="${3:-$HERE/../results/webkit.json}"; W="${4:-1280}"; H="${5:-800}"
T="$(mktemp -d "${TMPDIR:-/tmp}/noodle-webkit.XXXXXX")"
mkdir -p "$T/home" "$T/run" "$T/sys/gnome-shell/modes"
chmod 700 "$T" "$T/run"
cat > "$T/sys/gnome-shell/modes/noodleplain.json" <<JSON
{ "parentMode": "user", "components": [], "hasNotifications": false, "showWelcomeDialog": false, "enabledExtensions": [] }
JSON
env -i PATH="$PATH" HOME="$T/home" USER="$USER" LANG=C.UTF-8 \
  XDG_RUNTIME_DIR="$T/run" XDG_CONFIG_HOME="$T/home/.config" XDG_DATA_HOME="$T/home/.local/share" \
  XDG_CACHE_HOME="$T/home/.cache" XDG_STATE_HOME="$T/home/.state" \
  XDG_DATA_DIRS="$T/sys:/usr/local/share:/usr/share" GSETTINGS_BACKEND=memory \
  dbus-run-session -- bash -c '
    gnome-shell --headless --wayland --no-x11 --virtual-monitor '"$W"'x'"$H"' --mode=noodleplain > "'"$T"'/shell.log" 2>&1 &
    SHELL_PID=$!
    for i in $(seq 1 50); do [ -S "$XDG_RUNTIME_DIR/wayland-0" ] && break; sleep 0.2; done
    sleep 3
    WAYLAND_DISPLAY=wayland-0 GDK_BACKEND=wayland timeout '"$((SECS + 60))"' gjs -m "'"$HERE"'/webkit-fps.js" "'"$URL"'" '"$SECS"' "'"$OUT"'" '"$W"' '"$H"' 2> "'"$T"'/webkit.log" || true
    kill $SHELL_PID; wait $SHELL_PID 2>/dev/null || true
  '
echo "results: $OUT  (logs in $T)"
