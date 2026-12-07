#!/bin/sh
# tools/look.sh <out.png> <px width> <cols> <viewBox or -> spec...   : grid.js then librsvg
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$1"; w="$2"; shift 2
node "$here/tools/grid.js" "${out%.png}.svg" "$@" >/dev/null && python3 "$here/tools/png.py" "${out%.png}.svg" "$out" "$w"
