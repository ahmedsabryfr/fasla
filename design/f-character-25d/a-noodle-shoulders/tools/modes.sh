#!/bin/bash
# tools/modes.sh <out.png> <px width> <viewBox or -> <modes, comma separated, 'old' allowed> <outfit> pose pose ...
# one row per mode, one column per pose
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$1"; w="$2"; vb="$3"; modes="${4//,/ }"; outfit="$5"; shift 5
specs=(); n=$#
for m in $modes; do for p in "$@"; do specs+=("$p:$outfit:$m"); done; done
node "$here/tools/grid.js" "${out%.png}.svg" "$n" "$vb" "${specs[@]}" >/dev/null && python3 "$here/tools/png.py" "${out%.png}.svg" "$out" "$w"
