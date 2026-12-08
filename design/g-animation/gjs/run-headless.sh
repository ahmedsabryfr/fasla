#!/bin/bash
# Runs shell-bench/ inside a throwaway HEADLESS GNOME Shell that cannot touch the desktop session:
#   - its own D-Bus session bus (dbus-run-session), so it never talks to the running shell or its services
#   - its own HOME, XDG config/data/cache/state and XDG_RUNTIME_DIR (a temp dir), settings in memory only
#   - --headless --virtual-monitor: no screen, no input devices, no DRM master; --no-x11: no Xwayland
#   - a private session mode (in the temp dir) that enables only the bench extension and no shell components
#     (no polkit agent, no keyring, no network agent)
# The extension is linked into the temp dir only; nothing is installed in ~/.local/share/gnome-shell.
# Usage: ./run-headless.sh [sizes=104,208,400,800]   (bakes the frames first with bake.js)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SIZES="${1:-104,208,400,800}"
T="$(mktemp -d "${TMPDIR:-/tmp}/noodle-bench.XXXXXX")"
mkdir -p "$T/home" "$T/run" "$T/data/gnome-shell/extensions" "$T/sys/gnome-shell/modes" "$T/frames"
chmod 700 "$T" "$T/run"
ln -s "$HERE/shell-bench" "$T/data/gnome-shell/extensions/noodle-bench@g-animation"
ln -s "$HERE/../../f-character-25d/noodle" "$T/rig"     # a path without spaces for the dynamic import
cat > "$T/sys/gnome-shell/modes/noodlebench.json" <<JSON
{ "parentMode": "user", "components": [], "hasNotifications": false, "showWelcomeDialog": false,
  "enabledExtensions": ["noodle-bench@g-animation"] }
JSON
for h in ${SIZES//,/ }; do
  (cd "$HERE" && BAKE_SVG=1 gjs -m bake.js "$T/frames/bake-$h" "$h" 60 bench >/dev/null)
done
OUT="${NOODLE_BENCH_OUT:-$HERE/../results/shell-headless.json}"
env -i PATH="$PATH" HOME="$T/home" USER="$USER" LANG=C.UTF-8 \
  XDG_RUNTIME_DIR="$T/run" XDG_CONFIG_HOME="$T/home/.config" XDG_DATA_HOME="$T/data" \
  XDG_CACHE_HOME="$T/home/.cache" XDG_STATE_HOME="$T/home/.state" \
  XDG_DATA_DIRS="$T/sys:/usr/local/share:/usr/share" GSETTINGS_BACKEND=memory \
  NOODLE_BENCH_OUT="$OUT" NOODLE_FRAMES="$T/frames" NOODLE_RIG="$T/rig" NOODLE_SIZES="$SIZES" \
  timeout 240 dbus-run-session -- gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 \
    --mode=noodlebench > "$T/shell.log" 2>&1 || true
grep -E "noodle-bench|EGL|GL_RENDERER|renderer|llvmpipe|NVIDIA|Mesa|driver" -i "$T/shell.log" | head -40
echo "log: $T/shell.log"
echo "results: $OUT"
