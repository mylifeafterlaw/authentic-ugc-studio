#!/bin/sh
# Turns morph.py's PNG frames into the site's WebPs (needs ffmpeg).
#   sh design/3d/morph-export.sh <folder of PNGs> [<stand.png> <phone.png>]
# The two extra pictures are the last frame split in half for the opening:
# morph.py --only 79 --part stand (1080px) and --part phone (2160px).
# WebP stores transparency losslessly, so render noise in the soft floor shadow
# would double the file size: the alpha is rounded, coarsely while the page is
# dark (first 66 frames), finely once it can turn cream and steps would show.
# The shadow also fades out before the picture's edge.
set -e
OUT="$(dirname "$0")/../../src/assets/morph"
mkdir -p "$OUT/o"
FLOOR="clip((0.985-Y/H)/0.07,0,1)"
DARK="format=rgba,split[c][a];[a]alphaextract,geq=lum='if(gt(lum(X,Y),250),255,if(gt(lum(X,Y),150),round(lum(X,Y)/8)*8,round(lum(X,Y)*clip((0.97-abs(2*X/W-1))/0.3,0,1)*$FLOOR/8)*8))'[al];[c][al]alphamerge"
FADE="clip((0.9-abs(2*X/W-1))/0.35,0,1)"
LIGHT="format=rgba,split[c][a];[a]alphaextract,geq=lum='if(gt(lum(X,Y),150),lum(X,Y),round(lum(X,Y)*$FADE*$FLOOR/2)*2)'[al];[c][al]alphamerge"
export_set() { # folder, PNGs, scale filter, quality
  ffmpeg -v error -y -start_number 0 -i "$2/%03d.png" -vf "$3$DARK" -frames:v 66 -c:v libwebp -quality $4 -compression_level 4 -start_number 0 -f image2 "$OUT/$1/%03d.webp"
  ffmpeg -v error -y -start_number 66 -i "$2/%03d.png" -vf "$3$LIGHT" -c:v libwebp -quality $4 -compression_level 4 -start_number 66 -f image2 "$OUT/$1/%03d.webp"
}
# It has to arrive fast: lighter frames, with a coarser alpha until the
# last few, which stay on screen long enough for steps in the shadow to show.
FINE="$LIGHT"
DARK="$(echo "$DARK" | sed 's/\/8)\*8/\/24)*24/g')"; LIGHT="$(echo "$LIGHT" | sed 's/\/2)\*2/\/8)*8/')"
export_set o "$1" "scale=800:-1:flags=lanczos," 45
ffmpeg -v error -y -start_number 72 -i "$1/%03d.png" -vf "scale=800:-1:flags=lanczos,$FINE" -c:v libwebp -quality 60 -compression_level 4 -start_number 72 -f image2 "$OUT/o/%03d.webp"
if [ -n "$3" ]; then
  ffmpeg -v error -y -i "$2" -vf "$FINE" -c:v libwebp -quality 78 "$OUT/opening-stand.webp"
  # Crop to the phone. Opening.tsx needs its screen's place (SCREEN) as shares of
  # the picture: the frame is 0.028 wide on a phone of 0.816 x 1.66 (see morph.py).
  BOX=$(ffmpeg -hide_banner -loglevel debug -i "$3" -vf "alphaextract,bbox" -f null - 2>&1 | grep -o "crop=[0-9:]*" | head -1)
  ffmpeg -v error -y -i "$3" -vf "$BOX,format=rgba" -c:v libwebp -quality 85 "$OUT/opening-phone.webp"
  echo "$BOX" | awk -F'[=:]' '{w=$2; h=$3; x=$4; y=$5; f=0.028; printf "SCREEN = { x: %.4f, y: %.4f, w: %.4f, h: %.4f }\n", (x+w*f/0.816)/2160, (y+h*f/1.66)/2160, w*(1-2*f/0.816)/2160, h*(1-2*f/1.66)/2160}'
fi
du -sh "$OUT/o"
