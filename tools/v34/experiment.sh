#!/usr/bin/env bash
# Isolate the rebuilt weights from the checked-in release.
set -euo pipefail
run=$(realpath -m "${1:?Supply an unused run directory}")
data=$(realpath -m "${2:-data}")
mkdir -p "$(dirname "$run")"
mkdir "$run"
mkdir "$run/work"
cp -r src models docs tools package.json "$run/work/"
ln -s "$PWD/node_modules" "$run/work/node_modules"
ln -s "$PWD/public" "$run/work/public"
cd "$run/work"
cp tests/fixtures/treeWeights.json "$run/supervised.json"
bash tools/gauntlet.sh "$run/supervised.json" "$run/before"
if [[ "${3:-}" == "--bundled" ]]; then
  python tools/v34/samples.py restore "$run/input"
  cp "$run/input/"* "$run/"
else
python tools/v34/openings.py "$data" "$run"
python tools/v34/book.py "$run"
python tools/largeData.py select "$run" "$data"
python tools/largeData.py parse "$run"
pids=()
for i in {0..7};do
  node tools/v34/teach.js "$run" "$run" "$i" &
  pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid";done
fi
python tools/v34/distill.py "$run"
python tools/v34/export.py "$run"
bash tools/gauntlet.sh "$run/candidate.json" "$run/challenger"
python tools/promote.py "$run" "$run/report" --distilled
