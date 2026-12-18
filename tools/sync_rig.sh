#!/usr/bin/env bash
# Copies the rig from the design folder (where Noodle Studio edits it) to core/noodle/, the copy both apps load.
# Leaves out what only the character sheet and the studio use. tests/cast.test.js fails while the two differ.
# Run after changing the rig: tools/sync_rig.sh && gjs -m tools/make_cast_boxes.js
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
rsync -a --delete --exclude build.js --exclude rsvg_png.py --exclude sheet --exclude user \
  "$here/design/f-character-25d/noodle/" "$here/core/noodle/"
echo "core/noodle/ now matches design/f-character-25d/noodle/"
