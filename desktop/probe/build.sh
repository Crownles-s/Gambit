set -eu
cd "$(dirname "$0")"
python -m ziglang cc -target x86_64-windows-gnu -O2 -DNDEBUG -DTB_NO_THREADS -I. gambit.c tbprobe.c -o probe.exe
