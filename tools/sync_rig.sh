#!/usr/bin/env bash
# Copies the rig from the design folder (where Noodle Studio edits it) to core/noodle/, the copy both apps load, and
# his moving acts (panic, tapping his watch, the stretches) to core/acting/, which only the desktop app plays so far.
# Leaves out what only the character sheet and the studio use. tests/cast.test.js fails while any of them differ.
# Run after changing the rig: tools/sync_rig.sh && gjs -m tools/make_cast_boxes.js
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
rsync -a --delete --exclude build.js --exclude rsvg_png.py --exclude sheet --exclude user \
  "$here/design/f-character-25d/noodle/" "$here/core/noodle/"
echo "core/noodle/ now matches design/f-character-25d/noodle/"

mkdir -p "$here/core/acting"
# only the import paths change
act() { sed -e "s#'\.\./f-character-25d/noodle/#'../noodle/#" -e "s#'\.\./g-animation/#'./#" "$here/design/$1" > "$here/core/acting/$2"; }
act g-animation/motion.js motion.js
act g-animation/anims.js anims.js
act h-integration/takeover-anims.js takeover-anims.js
echo "core/acting/ now matches design/g-animation/ and design/h-integration/"
