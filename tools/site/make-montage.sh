#!/usr/bin/env bash
# Cuts the site's hero montage from recordings of the real extension in VS Code: the Harvest Garden,
# the Widget Factory and the Mars rover (record-scene.mjs), then the California Coast video tour
# pulling into the Bixby Bridge overlook when Claude asks to run a command (record-hero.mjs, cut by
# make-media.sh into coast.mp4). Writes the hero video and its WebM copy, the poster and the README GIF.
#
#   tools/site/make-montage.sh <scenes dir>
#
# <scenes dir> holds garden/, factory/ and mars/ (each a record-scene.mjs --out) and coast.mp4.
# The in and out points suit the December 2026 recordings; look at a contact sheet of new ones first.
set -euo pipefail
dir="${1:?scenes dir}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
crop="crop=3436:2102:10:66,scale=1600:978:flags=lanczos" # the tab row, the tour and the status bar (2x display)
F=0.5 # each dissolve, in seconds
# Each scene's in and out points, in seconds of its recording.
G_IN=0.5 G_OUT=4.5 FA_IN=1.0 FA_OUT=5.0 M_IN=0.3 M_OUT=4.3 C_IN=3.0 C_OUT=11.0

# scenes <in/out points...> <width> <output> <extra filters>: the four scenes joined by dissolves,
# with the end dissolved into the start so the loop has no seam.
scenes() {
  local g1=$1 g2=$2 f1=$3 f2=$4 m1=$5 m2=$6 c1=$7 c2=$8 out=$9 tail=${10}
  local g=$(echo "$g2 - $g1" | bc) f=$(echo "$f2 - $f1" | bc) m=$(echo "$m2 - $m1" | bc) c=$(echo "$c2 - $c1" | bc)
  local o1=$(echo "$g - $F" | bc) o2=$(echo "$g + $f - 2 * $F" | bc) o3=$(echo "$g + $f + $m - 3 * $F" | bc)
  local total=$(echo "$g + $f + $m + $c - 3 * $F" | bc)
  ffmpeg -v error -y \
    -f concat -safe 0 -i "$dir/garden/frames.txt" \
    -f concat -safe 0 -i "$dir/factory/frames.txt" \
    -f concat -safe 0 -i "$dir/mars/frames.txt" \
    -i "$dir/coast.mp4" -filter_complex "\
[0:v]fps=30,$crop,trim=$g1:$g2,setpts=PTS-STARTPTS,format=yuv420p,settb=AVTB[g];\
[1:v]fps=30,$crop,trim=$f1:$f2,setpts=PTS-STARTPTS,format=yuv420p,settb=AVTB[f];\
[2:v]fps=30,$crop,trim=$m1:$m2,setpts=PTS-STARTPTS,format=yuv420p,settb=AVTB[m];\
[3:v]fps=30,scale=1600:978,trim=$c1:$c2,setpts=PTS-STARTPTS,format=yuv420p,settb=AVTB[c];\
[g][f]xfade=transition=fade:duration=$F:offset=$o1[gf];\
[gf][m]xfade=transition=fade:duration=$F:offset=$o2[gfm];\
[gfm][c]xfade=transition=fade:duration=$F:offset=$o3,split=2[s1][s2];\
[s1]trim=$F,setpts=PTS-STARTPTS[t1];\
[s2]trim=0:$F,setpts=PTS-STARTPTS[t2];\
[t1][t2]xfade=transition=fade:duration=$F:offset=$(echo "$total - 2 * $F" | bc)$tail" \
    "${@:11}" "$out"
}

# The hero: about 18.5 s at 1600 px.
scenes $G_IN $G_OUT $FA_IN $FA_OUT $M_IN $M_OUT $C_IN $C_OUT "$root/site/media/hero.mp4" "[out]" \
  -map "[out]" -c:v libx264 -preset slow -crf 25 -profile:v high -pix_fmt yuv420p -movflags +faststart -an
# A WebM copy for browsers without H.264, such as some Linux builds.
ffmpeg -v error -y -i "$root/site/media/hero.mp4" -c:v libvpx-vp9 -crf 36 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 -pix_fmt yuv420p -an "$root/site/media/hero.webm"
# The poster: the garden, before the video starts.
ffmpeg -v error -y -i "$root/site/media/hero.mp4" -ss 1 -frames:v 1 -q:v 4 "$root/site/media/hero-poster.jpg"

# The README GIF: a shorter cut (about 12 s) at 640 px and 8 fps, kept under 5 MB.
tmp="$(mktemp -d)"
scenes 1.0 3.8 1.5 4.3 0.5 3.3 4.0 10.5 "$tmp/hero.gif" ",scale=640:-2:flags=lanczos,fps=8,split[g1][g2];[g1]palettegen=max_colors=128:stats_mode=diff[p];[g2][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" -loop 0
gifsicle -O3 --lossy=100 "$tmp/hero.gif" -o "$root/docs/images/hero.gif"
rm -rf "$tmp"
ls -la "$root/site/media/hero.mp4" "$root/site/media/hero.webm" "$root/site/media/hero-poster.jpg" "$root/docs/images/hero.gif"
