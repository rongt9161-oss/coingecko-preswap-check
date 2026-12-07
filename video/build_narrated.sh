#!/bin/bash
set -e
V=~/workspace/coingecko-track2/consumer/video
S=~/workspace/coingecko-track2/consumer/assets/screenshots
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
cd "$V"
seg() {
  ffmpeg -y -v error -loop 1 -framerate 30 -t "$2" -i "$1" -i "$5" -filter_complex \
    "[0:v]scale=1280:-2,crop=1280:720:0:'$3*t/$2',drawtext=fontfile=$FONT:textfile=$4:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=14:x=(w-text_w)/2:y=h-66[v]" \
    -map "[v]" -map 1:a -t "$2" -c:v libx264 -pix_fmt yuv420p -crf 20 -c:a aac -b:a 128k -shortest "$6"
  echo "built $6"
}
seg "$S/01-input.png"        24.62 0   cap1.txt chunk1.mp3 nseg1.mp4
seg "$S/02-avoid-jimmy.png"  26.78 220 cap2.txt chunk2.mp3 nseg2.mp4
seg "$S/03-safe-usdc.png"    20.94 220 cap3.txt chunk3.mp3 nseg3.mp4
seg "$S/04-caution-ava.png"  19.41 220 cap4.txt chunk4.mp3 nseg4.mp4
seg "$S/01-input.png"        25.26 0   cap5.txt chunk5.mp3 nseg5.mp4
printf "file '%s'\n" nseg1.mp4 nseg2.mp4 nseg3.mp4 nseg4.mp4 nseg5.mp4 > nconcat.txt
ffmpeg -y -v error -f concat -safe 0 -i nconcat.txt -c:v libx264 -pix_fmt yuv420p -crf 20 -c:a aac -b:a 128k preswap-check-demo-narrated.mp4
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_type,codec_name,width,height -of default=noprint_wrappers=1 preswap-check-demo-narrated.mp4
