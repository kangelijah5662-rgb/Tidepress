#!/bin/bash
# A codec support query alone cannot catch mismatched AAC decoder metadata.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if ! ../release/潮刻.app/Contents/MacOS/TidePress --film-test > "$tmp/movie.mp4"; then
  head -c 1024 "$tmp/movie.mp4" >&2
  exit 1
fi
ffprobe -v error -show_entries stream=codec_name,sample_rate,channels,width,height,duration,nb_frames -of compact "$tmp/movie.mp4"
ffmpeg -nostdin -v error -xerror -i "$tmp/movie.mp4" -map 0:v:0 -map 0:a:0 -f null -
