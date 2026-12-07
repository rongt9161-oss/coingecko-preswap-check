#!/bin/bash
# Build the demo video from the verified screenshots + burned-in captions.
# No narration track: BreezeBlue TTS POST is blocked in this sandbox
# session (policy_denied on POST /v1/text-to-speech), so the video is a
# captioned slideshow. The narration script (narration-script.md) is
# timed to these segment lengths, so a voiced re-record from the main
# chat just swaps the silent segments for narrated ones.
# Segment lengths assume ~160 wpm spoken narration.
set -e
V=~/workspace/coingecko-track2/consumer/video
S=~/workspace/coingecko-track2/consumer/assets/screenshots
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf

# captions (one file per segment, avoids drawtext escaping)
printf '%s' "Check Before You Buy — one-screen pre-swap safety check for Solana tokens" > cap1.txt
printf '%s' "Jimmy Rustles: AVOID 34 — worth only \$124.5K, listed on 5 exchanges" > cap2.txt
printf '%s' "USDC: SAFE 76 — but mint and freeze authorities are still ACTIVE" > cap3.txt
printf '%s' "AVA: CAUTION 41 · Calibration: BONK 79 · JUP 66 · USDC 76" > cap4.txt
printf '%s' "Same transparent checklist · SAFE 70+ · CAUTION 40-69 · AVOID under 40" > cap5.txt

# seg <img> <dur> <panrange> <capfile> <out>
seg() {
  ffmpeg -y -v error -loop 1 -framerate 30 -t "$2" -i "$1" -filter_complex \
    "[0:v]scale=1280:-2,crop=1280:720:0:'$3*t/$2',drawtext=fontfile=$FONT:textfile=$4:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=14:x=(w-text_w)/2:y=h-66[v]" \
    -map "[v]" -t "$2" -c:v libx264 -pix_fmt yuv420p -crf 20 "$5"
  echo "built $5"
}
seg "$S/01-input.png"        26 0   cap1.txt seg1.mp4
seg "$S/02-avoid-jimmy.png" 27 220 cap2.txt seg2.mp4
seg "$S/03-safe-usdc.png"   20 220 cap3.txt seg3.mp4
seg "$S/04-caution-ava.png" 17 220 cap4.txt seg4.mp4
seg "$S/01-input.png"        24 0   cap5.txt seg5.mp4
printf "file '%s'\n" seg1.mp4 seg2.mp4 seg3.mp4 seg4.mp4 seg5.mp4 > concat.txt
ffmpeg -y -v error -f concat -safe 0 -i concat.txt -c:v libx264 -pix_fmt yuv420p -crf 20 preswap-check-demo.mp4
echo "final:"
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_type,codec_name,width,height -of default=noprint_wrappers=1 preswap-check-demo.mp4
