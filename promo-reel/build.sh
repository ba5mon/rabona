#!/bin/sh
# One command: picture, events, mix, master → rabona-reel.mp4
set -e
LIB=/Users/mtmgroup/lemo-opuscar
HERE=$(cd "$(dirname "$0")" && pwd)
export LIB
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the library folder"; exit 1; }
cd "$LIB"
node core/render/events.mjs "$HERE" --size 1080x1920
node core/render/video.mjs "$HERE" --fps 24 --size 1080x1920 --workers 4 --out "$HERE/out/video.mp4"
"$LIB/.venv/bin/python" "$HERE/mix.py"
"$LIB/.venv/bin/python" "$HERE/srt.py"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/out/mix.wav" "$HERE/rabona-reel.mp4" 24 0
ffmpeg -v error -y -ss 14.3 -i "$HERE/rabona-reel.mp4" -frames:v 1 -q:v 2 "$HERE/poster.jpg"
