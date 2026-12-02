#!/usr/bin/env bash
# usage: tools/video.sh W H out.mp4   (needs shots/tt/f*.png and dist/iterations/iter*.png)
set -e
W=$1; H=$2; OUT=$3
B=/usr/share/fonts/noto/NotoSans-Bold.ttf; R=/usr/share/fonts/noto/NotoSans-Regular.ttf
BAR=120
VH=$((H-BAR))
TMP=$(mktemp -d)
FIT="scale=-2:${VH}:flags=lanczos,pad=${W}:${VH}:(ow-iw)/2:0:color=0xcfeafb"
BOT="pad=${W}:${H}:0:0:color=black,drawtext=fontfile=$B:text='Claude Opus 5.5':fontsize=50:fontcolor=white:x=(w-tw)/2:y=${VH}+14,drawtext=fontfile=$R:text='Claude Code agent  ·  three.js WebGPU  ·  working time 0.7 h':fontsize=24:fontcolor=0xbbbbbb:x=(w-tw)/2:y=${VH}+78"
TAG(){ echo "drawtext=fontfile=$B:text='$1':fontsize=46:fontcolor=0xffd400:borderw=4:bordercolor=black:x=w-tw-30:y=(${VH}-th)/2"; }
CAP(){ echo "drawtext=fontfile=$B:text='$1':fontsize=34:fontcolor=0x14335a:x=(w-tw)/2:y=${VH}-70:enable='between(t,$2,$3)'"; }
ITM=(0 9 11 13 15 17 19 21 23 26 29 36); SC=(0 55 65 72 76 78 79 82 83 85 86 88); N=11; LAST=11
# A: final work 40s turntable
ffmpeg -loglevel error -y -framerate 6 -i shots/tt/f%04d.png -vf "framerate=fps=30,${FIT},$(CAP 'Fully procedural - no external assets' 0 10),$(CAP 'Every mesh and texture generated in code' 10 20),$(CAP 'WebGPU toon shading + ink outlines' 20 30),$(CAP 'Front / side / back all hand-checked' 30 40),$(TAG 'Iteration 11  ·  36 min'),${BOT}" -t 40 -r 30 -pix_fmt yuv420p -c:v libx264 -crf 20 $TMP/a.mp4
# B: first iteration 2s
ffmpeg -loglevel error -y -loop 1 -t 2 -i dist/iterations/iter1.png -vf "${FIT},drawtext=fontfile=$B:text='This is the first iteration':fontsize=52:fontcolor=0xffd400:borderw=5:bordercolor=black:x=(w-tw)/2:y=(${VH}-th)/2,${BOT}" -r 30 -pix_fmt yuv420p -c:v libx264 -crf 20 $TMP/b.mp4
# C: iterations 13s
for i in $(seq 1 $N); do
ffmpeg -loglevel error -y -loop 1 -t 1.18 -i dist/iterations/iter$i.png -vf "${FIT},$(TAG "Iteration $i  ·  ${ITM[$i]} min"),drawtext=fontfile=$R:text='score ${SC[$i]}/100':fontsize=34:fontcolor=white:borderw=3:bordercolor=black:x=w-tw-30:y=(${VH}-th)/2+60,${BOT}" -r 30 -pix_fmt yuv420p -c:v libx264 -crf 20 $TMP/c$i.mp4
done
# D: last iteration 5s with text
ffmpeg -loglevel error -y -loop 1 -t 5 -i dist/iterations/iter11.png -vf "${FIT},$(TAG 'Iteration 11  ·  36 min'),drawtext=fontfile=$B:text='Built from scratch in code':fontsize=44:fontcolor=white:borderw=4:bordercolor=black:x=(w-tw)/2:y=${VH}-150,drawtext=fontfile=$R:text='11 iterations  ·  self-score 88/100':fontsize=32:fontcolor=white:borderw=3:bordercolor=black:x=(w-tw)/2:y=${VH}-90,${BOT}" -r 30 -pix_fmt yuv420p -c:v libx264 -crf 20 $TMP/d.mp4
{ printf "file '%s'\n" $TMP/a.mp4 $TMP/b.mp4; for i in $(seq 1 $N); do printf "file '%s'\n" $TMP/c$i.mp4; done; printf "file '%s'\n" $TMP/d.mp4; } > $TMP/list.txt
ffmpeg -loglevel error -y -f concat -safe 0 -i $TMP/list.txt -c copy $OUT
rm -rf $TMP
ffprobe -v error -show_entries format=duration -of csv=p=0 $OUT
