#!/usr/bin/env bash
set -eu
jobs=${3:-2}
pids=()
for ((i=0;i<jobs;i++));do
 node tools/match491.js "$1" "$2" "$i" "$jobs" &
 pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid"; done
