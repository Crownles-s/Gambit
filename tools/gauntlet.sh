#!/usr/bin/env bash
set -eu
mkdir "$2"
sha256sum "$1" | cut -d" " -f1 > "$2/weights.sha256"
pids=()
for e in 1320 1400 1600 1800 2000; do
  for i in 0 1; do
    ELO=$e node tools/largeMatch.js "$1" "$2/$e" "$i" 2 > "$2-$e-$i.log" &
    pids+=($!)
  done
done
for pid in "${pids[@]}"; do wait "$pid"; done
