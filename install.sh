#!/usr/bin/env bash
# Installs Fasla for the current user: the two fonts, then the extension.
# Run it again after an update. Remove everything with: ./install.sh --uninstall
# A new extension is only picked up at login on Wayland, so log out and back in after the first install.
#
# Up to v0.1.2 the app was called Noodle and installed as noodle@break-reminder. This script turns that
# copy off and removes it, and carries its settings and history over to Fasla the first time it runs.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
data_home="${XDG_DATA_HOME:-$HOME/.local/share}"
uuid="fasla@break-reminder"
dest="${FASLA_DEST:-$data_home/gnome-shell/extensions}/$uuid"
fonts="${FASLA_FONTS:-$data_home/fonts/fasla}"
data="$data_home/fasla"
schema_path="/org/gnome/shell/extensions/fasla/"

# what v0.1.0 to v0.1.2 installed
old_uuid="noodle@break-reminder"
old_dest="$data_home/gnome-shell/extensions/$old_uuid"
old_fonts="$data_home/fonts/noodle"
old_data="$data_home/noodle-break"
old_cache="${XDG_CACHE_HOME:-$HOME/.cache}/noodle-break"
old_schema_path="/org/gnome/shell/extensions/noodle-break/"

if [ "${1:-}" = "--uninstall" ]; then
  gnome-extensions disable "$uuid" >/dev/null 2>&1 || true
  rm -rf "$dest" "$fonts"
  if [ -z "${FASLA_DEST:-}" ]; then
    [ -d "$old_dest" ] && { gnome-extensions disable "$old_uuid" >/dev/null 2>&1 || true; }
    rm -rf "$old_dest" "$old_fonts" "$old_cache"
  fi
  fc-cache -f >/dev/null 2>&1 || true
  echo "Removed Fasla. Your history is still in $data."
  exit 0
fi

for tool in glib-compile-schemas gnome-shell; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Fasla needs GNOME Shell 46 to 51."; exit 1; }
done
shell="$(gnome-shell --version | grep -oE '[0-9]+' | head -1)"
if ! grep -q "\"$shell\"" "$here/extension/metadata.json"; then
  echo "Warning: this is GNOME Shell $shell. Fasla supports 46 to 51 and GNOME may refuse to load it."
fi

# ---- Noodle (v0.1.0 to v0.1.2): turn it off and remove it, and take its settings and history.
# Only for a real install: a test install (FASLA_DEST set) never touches the user's own files.
old_was_on=0
if [ -z "${FASLA_DEST:-}" ]; then
  if [ -d "$old_dest" ]; then
    echo "Found Noodle, the old name of this app. Moving you over to Fasla."
    case "$(gsettings get org.gnome.shell enabled-extensions 2>/dev/null || true)" in
      *"'$old_uuid'"*) old_was_on=1 ;;
    esac
    # disabling first makes the old copy save its timer, and stops it writing while we copy
    gnome-extensions disable "$old_uuid" >/dev/null 2>&1 || true
  fi

  # History, streak and the timer: a plain copy, only when Fasla has none yet. The old folder stays.
  if [ -d "$old_data" ] && [ ! -e "$data" ]; then
    cp -a "$old_data" "$data"
    echo "Copied your history from $old_data to $data."
  fi

  # Settings: the keys are the same, only their place changed. Only when Fasla has no settings yet.
  if command -v dconf >/dev/null; then
    old_settings="$(dconf dump "$old_schema_path" 2>/dev/null || true)"
    if [ -n "$old_settings" ] && [ -z "$(dconf dump "$schema_path" 2>/dev/null || true)" ]; then
      printf '%s\n' "$old_settings" | dconf load "$schema_path"
      echo "Copied your settings from $old_schema_path to $schema_path."
    fi
  elif [ -d "$old_dest" ]; then
    echo "dconf is not installed, so your old settings were not copied: Fasla starts with the defaults."
  fi

  if [ -d "$old_dest" ]; then
    rm -rf "$old_dest"
    echo "Removed $old_dest."
  fi
  rm -rf "$old_fonts" "$old_cache"
fi

mkdir -p "$fonts"
cp "$here"/core/fonts/*.ttf "$fonts"/
fc-cache -f "$fonts" >/dev/null 2>&1 || true

glib-compile-schemas --strict "$here/extension/schemas"
rm -rf "$dest"
mkdir -p "$dest"
cp -r "$here"/extension/{metadata.json,extension.js,prefs.js,stylesheet.css,lib,schemas} "$dest"/
cp -r "$here/core" "$dest/core"
echo "Installed to $dest"

# only touch the running session for a real install, not a test one
[ -n "${FASLA_DEST:-}" ] && exit 0
if gnome-extensions enable "$uuid" >/dev/null 2>&1; then
  echo "Fasla is on. After an update, log out and back in to load the new code."
elif [ "$old_was_on" = 1 ]; then
  # The shell only finds a new extension at login. Noodle was on, so put Fasla on the list it starts.
  list="$(gsettings get org.gnome.shell enabled-extensions 2>/dev/null || true)"
  case "$list" in
    *"'$uuid'"*) new_list="" ;;
    "@as []" | "[]") new_list="['$uuid']" ;;
    "["*"]") new_list="${list%]}, '$uuid']" ;;
    *) new_list="none" ;;
  esac
  if [ "$new_list" != none ] && { [ -z "$new_list" ] || gsettings set org.gnome.shell enabled-extensions "$new_list" 2>/dev/null; }; then
    echo "Next: log out and log back in. Fasla starts on its own."
  else
    echo "Next: log out, log back in, then run: gnome-extensions enable $uuid"
  fi
else
  echo "Next: log out, log back in, then run: gnome-extensions enable $uuid"
fi
