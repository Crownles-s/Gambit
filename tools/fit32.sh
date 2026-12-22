#!/usr/bin/env bash
set -eu
run=$1
pids=()
for i in {0..7};do
 node tools/largeSamples.js "$run/points-$i.jsonl" "$run/sample-$i.bin" &
 pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid";done
python tools/residualFit.py "$run"
bash tools/gauntlet.sh "$run/candidate.json" "$run/challenger"
