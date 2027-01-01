#!/usr/bin/env bash
# Run in Linux or WSL from the root with the Python environment active.
set -euo pipefail
run=${1:?Pass an unused run directory}
data=${2:-data}
mkdir -p "$(dirname "$run")"
mkdir "$run"
cp tests/fixtures/treeWeights.json "$run/supervised.json"
bash tools/gauntlet.sh "$run/supervised.json" "$run/before"
python tools/treeCorpus.py "$data/2013-01.zst" "$run/corpus.jsonl" 4
pids=()
for i in {0..7};do
 node tools/largeLeague.js "$run" "$i" &
 pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid";done
node tools/largeLeague.js "$run" merge
python tools/largeData.py select "$run" "$data"
python tools/largeData.py parse "$run"
bash tools/fit32.sh "$run"
mkdir "$run/report"
cp "$run/residual.metrics.json" "$run/report/"
node tools/largeValidate.js "$run" "$run/report/validation.json"
python tools/promote.py "$run" "$run/report"
