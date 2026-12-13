#!/usr/bin/env bash
# Turns a record-hero.mjs recording into the site's media: the looping hero video and its poster,
# the overlook still, and the README GIF. Then run og-card.mjs for the social card.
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

# The hero: A, a 0.4 s dissolve into B, and the end dissolved into the start so the loop has no seam.
ffmpeg -v error -y -f concat -safe 0 -i "$rec/frames.txt" -filter_complex "\
[0:v]fps=30,$crop,scale=1600:-2:flags=lanczos,format=yuv420p,split=2[x1][x2];\
[x1]trim=0:$A_END,setpts=PTS-STARTPTS[a];\
[x2]trim=$B_START:$B_END,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=0.4:offset=$(echo "$A_END - 0.4" | bc),split=2[s1][s2];\
[s1]trim=0.5,setpts=PTS-STARTPTS[t1];\
[s2]trim=0:0.5,setpts=PTS-STARTPTS[t2];\
[t1][t2]xfade=transition=fade:duration=0.5:offset=$(echo "$A_END - 0.4 + $B_END - $B_START - 1" | bc)[out]" \
  -map "[out]" -c:v libx264 -preset slow -crf 25 -profile:v high -pix_fmt yuv420p -movflags +faststart -an "$root/site/media/hero.mp4"
# A WebM copy for browsers without H.264, such as some Linux builds.
ffmpeg -v error -y -i "$root/site/media/hero.mp4" -c:v libvpx-vp9 -crf 36 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 -pix_fmt yuv420p -an "$root/site/media/hero.webm"
ffmpeg -v error -y -i "$root/site/media/hero.mp4" -frames:v 1 -q:v 4 "$root/site/media/hero-poster.jpg"
ffmpeg -v error -y -f concat -safe 0 -i "$rec/frames.txt" -ss "$STILL_AT" -frames:v 1 -vf "$crop,scale=1600:-2:flags=lanczos" -q:v 4 "$root/site/media/stop.jpg"

# The README GIF: a shorter cut at 640 px and 8 fps, under 4 MB.
tmp="$(mktemp -d)"
ffmpeg -v error -y -f concat -safe 0 -i "$rec/frames.txt" -filter_complex "\
[0:v]fps=30,$crop,scale=640:-2:flags=lanczos,split=2[x1][x2];\
[x1]trim=3.3:$A_END,setpts=PTS-STARTPTS[a];\
[x2]trim=$B_START:18.4,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=0.4:offset=$(echo "$A_END - 3.3 - 0.4" | bc),fps=8,split[g1][g2];\
[g1]palettegen=max_colors=128:stats_mode=diff[p];[g2][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" \
  -loop 0 "$tmp/hero.gif"
gifsicle -O3 --lossy=100 "$tmp/hero.gif" -o "$root/docs/images/hero.gif"
rm -rf "$tmp"
ls -la "$root/site/media/hero.mp4" "$root/docs/images/hero.gif"
