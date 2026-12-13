#!/usr/bin/env bash
# Turns a record-hero.mjs recording of the California Coast video tour into the coast cut the hero
# montage ends on (<recording dir>/coast.mp4), and the overlook still the social card uses. Then run
# make-montage.sh for the site's video, poster and README GIF, and og-card.mjs for the social card.
#
#   tools/site/make-media.sh <recording dir>
#
# The cut points suit the December 2026 California Coast recording: drive 0–6.3 s, then from 9.0 s
# (skipping the close pass of the green signs, whose AI text is garbled), the stop at the overlook
# and back on the road. A new recording needs its own: look at a contact sheet first.
set -euo pipefail
rec="${1:?recording dir}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
crop="crop=3436:2102:10:66" # the tab row, the tour and the status bar; no title bar (2x display)
A_END=6.3 B_START=9.0 B_END=20.9 STILL_AT=13.5

# The coast cut: A, a 0.4 s dissolve into B, and the end dissolved into the start so it loops on its own too.
ffmpeg -v error -y -f concat -safe 0 -i "$rec/frames.txt" -filter_complex "\
[0:v]fps=30,$crop,scale=1600:978:flags=lanczos,format=yuv420p,split=2[x1][x2];\
[x1]trim=0:$A_END,setpts=PTS-STARTPTS[a];\
[x2]trim=$B_START:$B_END,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=0.4:offset=$(echo "$A_END - 0.4" | bc),split=2[s1][s2];\
[s1]trim=0.5,setpts=PTS-STARTPTS[t1];\
[s2]trim=0:0.5,setpts=PTS-STARTPTS[t2];\
[t1][t2]xfade=transition=fade:duration=0.5:offset=$(echo "$A_END - 0.4 + $B_END - $B_START - 1" | bc)[out]" \
  -map "[out]" -c:v libx264 -preset slow -crf 20 -profile:v high -pix_fmt yuv420p -movflags +faststart -an "$rec/coast.mp4"
ffmpeg -v error -y -f concat -safe 0 -i "$rec/frames.txt" -ss "$STILL_AT" -frames:v 1 -vf "$crop,scale=1600:-2:flags=lanczos" -q:v 4 "$root/site/media/stop.jpg"
ls -la "$rec/coast.mp4" "$root/site/media/stop.jpg"
