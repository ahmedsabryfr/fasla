#!/usr/bin/env bash
# Installs Fasla for the current user: the two fonts, then the extension.
# Run it again after an update. Remove everything with: ./install.sh --uninstall
# A new extension is only picked up at login on Wayland, so log out and back in after the first install.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
uuid="fasla@break-reminder"
dest="${FASLA_DEST:-$HOME/.local/share/gnome-shell/extensions}/$uuid"
fonts="${FASLA_FONTS:-$HOME/.local/share/fonts/fasla}"

if [ "${1:-}" = "--uninstall" ]; then
  gnome-extensions disable "$uuid" >/dev/null 2>&1 || true
  rm -rf "$dest" "$fonts"
  fc-cache -f >/dev/null 2>&1 || true
  echo "Removed Fasla. Your history is still in ~/.local/share/fasla."
  exit 0
fi

for tool in glib-compile-schemas gnome-shell; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Fasla needs GNOME Shell 46 to 51."; exit 1; }
done
shell="$(gnome-shell --version | grep -oE '[0-9]+' | head -1)"
if ! grep -q "\"$shell\"" "$here/extension/metadata.json"; then
  echo "Warning: this is GNOME Shell $shell. Fasla supports 46 to 51 and GNOME may refuse to load it."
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
else
  echo "Next: log out, log back in, then run: gnome-extensions enable $uuid"
fi
