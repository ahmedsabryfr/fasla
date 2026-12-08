#!/bin/bash
# Bakes every demo animation (../anims.js) at every app size and records frames, bake time, disk and texture memory
# in ../results/bake-anims.json. The frames go to a temp dir and are deleted afterwards.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d "${TMPDIR:-/tmp}/noodle-bake.XXXXXX")"
OUT="$HERE/../results/bake-anims.json"
echo "[" > "$T/all.json"; first=1
for a in idleLite idle wave reach celebrate; do
  for h in 48 104 208 400 800; do
    line=$(cd "$HERE" && gjs -m bake.js "$T/$a-$h" "$h" 60 "$a" | tail -1)
    [ $first = 1 ] && first=0 || echo "," >> "$T/all.json"
    echo "$line" >> "$T/all.json"
    rm -rf "${T:?}/$a-$h"
  done
done
echo "]" >> "$T/all.json"
cp "$T/all.json" "$OUT"; rm -rf "$T"
echo "wrote $OUT"
