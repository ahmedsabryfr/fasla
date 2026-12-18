#!/usr/bin/env bash
# Writes one version number into every file that carries it, or checks that they all agree.
# Usage: tools/set-version.sh 0.2.0            stamp the files
#        tools/set-version.sh --check v0.2.0   fail unless every file already says 0.2.0
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"

check=0
if [ "${1:-}" = "--check" ]; then check=1; shift; fi
v="${1:-}"; v="${v#v}"
if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Usage: tools/set-version.sh [--check] X.Y.Z" >&2
  exit 2
fi

# One line per place: the file, then a pattern whose first group ends right before the version.
places() {
  cat <<'EOF'
desktop/src-tauri/tauri.conf.json	^(  "version": ")
desktop/src-tauri/Cargo.toml	^(\[package\]\nname = "noodle"\nversion = ")
desktop/src-tauri/Cargo.lock	^(\[\[package\]\]\nname = "noodle"\nversion = ")
desktop/package.json	^(  "version": ")
desktop/package-lock.json	^(  "version": ")
desktop/package-lock.json	^(    "": \{\n      "name": "noodle-desktop",\n      "version": ")
extension/metadata.json	^(  "version-name": ")
EOF
}

bad=0
while IFS=$'\t' read -r file pat; do
  if [ "$check" = 1 ]; then
    found="$(PAT="$pat" perl -0ne 'print $2 if /$ENV{PAT}([^"]*)"/m' "$here/$file")"
    if [ "$found" != "$v" ]; then
      echo "$file says '${found:-nothing}', not $v" >&2
      bad=1
    fi
  else
    PAT="$pat" V="$v" perl -0pi -e '$n = s/(?:$ENV{PAT})[^"]*"/$1$ENV{V}"/m; END { exit($n ? 0 : 1) }' "$here/$file" \
      || { echo "No version line found in $file" >&2; exit 1; }
  fi
done < <(places)

if [ "$check" = 1 ]; then
  if [ "$bad" = 1 ]; then
    echo "Run tools/set-version.sh $v, commit, and move the tag." >&2
    exit 1
  fi
  echo "Every file says $v"
else
  echo "Stamped $v"
fi
