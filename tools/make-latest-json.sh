#!/usr/bin/env bash
# Prints latest.json, the file both apps read to learn about a new version.
# Usage: tools/make-latest-json.sh v0.2.0 <folder with the release's .sig files> > latest.json
# The folder needs Noodle_..._x64-setup.exe.sig and Noodle.app.tar.gz.sig, as the release holds them.
# The notes are docs/releases/<tag>.md, or empty when there is no such file.
# NOODLE_REPO and NOODLE_PUB_DATE can replace the repository and the date.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"

tag="${1:-}"
sigs="${2:-}"
if ! [[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || [ ! -d "$sigs" ]; then
  echo "Usage: tools/make-latest-json.sh vX.Y.Z <folder with .sig files>" >&2
  exit 2
fi
repo="${NOODLE_REPO:-ahmedsabryfr/noodle}"
date="${NOODLE_PUB_DATE:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"

# The one signature file that ends in $1; anything but exactly one is an error.
one_sig() {
  local found=()
  shopt -s nullglob
  found=("$sigs"/*"$1")
  shopt -u nullglob
  if [ "${#found[@]}" -ne 1 ]; then
    echo "Expected one *$1 in $sigs, found ${#found[@]}" >&2
    exit 1
  fi
  [ -s "${found[0]}" ] || { echo "${found[0]} is empty" >&2; exit 1; }
  printf '%s' "${found[0]}"
}
win_sig="$(one_sig -setup.exe.sig)"
mac_sig="$(one_sig .app.tar.gz.sig)"

notes_file="$here/docs/releases/$tag.md"
[ -f "$notes_file" ] || notes_file=/dev/null

# The asset is the signature's name without ".sig". GitHub stores a space in a name as a dot.
jq -n \
  --arg version "${tag#v}" \
  --arg date "$date" \
  --arg base "https://github.com/$repo/releases/download/$tag" \
  --arg win "$(basename "$win_sig" .sig)" \
  --arg mac "$(basename "$mac_sig" .sig)" \
  --rawfile notes "$notes_file" \
  --rawfile win_sig "$win_sig" \
  --rawfile mac_sig "$mac_sig" '
  def asset($name; $sig): {
    signature: ($sig | sub("\\s+$"; "")),
    url: ($base + "/" + ($name | gsub(" "; ".") | @uri))
  };
  asset($mac; $mac_sig) as $macos
  | {
      version: $version,
      notes: ($notes | sub("^\\s+"; "") | sub("\\s+$"; "")),
      pub_date: $date,
      platforms: {
        "windows-x86_64": asset($win; $win_sig),
        "darwin-aarch64": $macos,
        "darwin-x86_64": $macos
      }
    }'
