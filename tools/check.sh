#!/bin/bash
# Run from a checkout. Sample generation refreshes files under release/.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-python3}
python3 tools/build.py
for f in *.js; do node --check "$f"; done
node --test tests/score.test.cjs tests/song-midi.cjs mac/bridge.test.cjs
node tests/audio.cjs
for f in ui offline recovery route seek hum ink printable weave listening; do "$PY" "tests/$f.py"; done
"$PY" tests/ensemble.py --built
"$PY" tests/keys.py --built
"$PY" tests/arrange.py --built
"$PY" tools/game_sample.py
"$PY" tools/collection.py
"$PY" tools/notation.py
if [[ "${FULL_FILMS:-0}" == 1 ]]; then
  "$PY" tools/journey.py
  "$PY" tests/film.py
  "$PY" tests/songfilm.py
fi
python3 tests/media.py
echo "All workshop checks passed"
