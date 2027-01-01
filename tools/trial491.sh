#!/usr/bin/env bash
# Run once per clean directory. All arms use identical search and opponent settings.
set -euo pipefail
root=${1:-runs/trial491}
jobs=${2:-2}
[[ "$jobs" =~ ^[1-9][0-9]*$ ]] || exit 2
mkdir -p "$(dirname "$root")"
mkdir "$root"
cp tests/fixtures/treeWeights.json "$root/frozen.json"
bash tools/league491.sh "$root/frozen.json" "$root/before" "$jobs"
node tools/train491.js docs/v45/extra.jsonl "$root" 128 "$root/frozen.json"
bash tools/league491.sh "$root/student.json" "$root/after" "$jobs"
python tools/report491.py "$root" "$root/report"
if python -c 'import json,sys; sys.exit(not json.load(open(sys.argv[1]))["passed"])' "$root/report/results.json"; then
  GAMBIT_CONFIRM=1 bash tools/league491.sh "$root/frozen.json" "$root/confirm/before" "$jobs"
  GAMBIT_CONFIRM=1 bash tools/league491.sh "$root/student.json" "$root/confirm/after" "$jobs"
  python tools/report491.py "$root/confirm" "$root/report/confirmation" --confirm
fi
node tools/promote491.js "$root" "$root/report"
