#!/usr/bin/env bash
# Starts a headless GNOME Shell with Fasla installed, isolated from the real session:
# its own settings, its own data folder, two virtual monitors like the real desk.
# Usage: tests/shell-up.sh <state-dir>      then drive it with tests/ctl.sh <state-dir> <command>
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mkdir -p "$1" && cd "$1" && pwd)"
export XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data" XDG_CACHE_HOME="$T/cache"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_CACHE_HOME"
FASLA_DEST="$XDG_DATA_HOME/gnome-shell/extensions" FASLA_FONTS="$XDG_DATA_HOME/fonts" "$here/install.sh" >/dev/null
schemas="$XDG_DATA_HOME/gnome-shell/extensions/fasla@break-reminder/schemas"
# A fresh data folder looks like the first login on this major version, so the shell would ask
# extensions.gnome.org for updates and load no extension until it answers. Say that check is done.
touch "$XDG_DATA_HOME/gnome-shell/update-check-$(gnome-shell --version | grep -oE '[0-9]+' | head -1)"
rm -f "$T/bus"
display="noodle-$(basename "$T")"
echo "$display" > "$T/display"
dbus-run-session -- bash -c "
  gsettings set org.gnome.shell enabled-extensions \"['fasla@break-reminder']\"
  gsettings set org.gnome.shell disable-user-extensions false
  gsettings set org.gnome.shell welcome-dialog-last-shown-version '99.0'
  gsettings set org.gnome.desktop.interface color-scheme prefer-dark
  gsettings --schemadir '$schemas' set org.gnome.shell.extensions.fasla debug true
  gsettings --schemadir '$schemas' set org.gnome.shell.extensions.fasla sounds false
  gsettings --schemadir '$schemas' set org.gnome.shell.extensions.fasla intro-shown true
  echo \"\$DBUS_SESSION_BUS_ADDRESS\" > '$T/bus'
  exec gnome-shell --headless --no-x11 --wayland-display $display \
       --virtual-monitor 1920x1080 --virtual-monitor 1200x1920
" > "$T/shell.log" 2>&1 &
echo $! > "$T/pid"
for _ in $(seq 60); do
  if [ -s "$T/bus" ] && DBUS_SESSION_BUS_ADDRESS="$(cat "$T/bus")" gdbus call --session -d org.gnome.Shell \
       -o /org/gnome/Shell/Extensions/Fasla -m org.gnome.Shell.Extensions.Fasla.Status >/dev/null 2>&1; then
    echo "up"; exit 0
  fi
  sleep 0.5
done
echo "Fasla did not come up. Last lines of $T/shell.log:"; tail -30 "$T/shell.log"; exit 1
