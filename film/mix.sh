#!/bin/sh
# Joins the silent shop film and the app part with captions, narration and music.
# sh mix.sh shop-silent.mp4 app.part.mp4 music.wav out.mp4
# To use another track, pass it as the third argument: it is cut, levelled and faded here.
# FROM is where in the track the film starts, chosen so that a strong beat falls as the shutter lands: FROM=1.2 sh mix.sh ...
set -e; cd "$(dirname "$0")"
v() { node -p "const m=require('./mix.json');$1"; }
loud() { ffmpeg -hide_banner -nostats -i "$1" -af ebur128 -f null - 2>&1 | grep 'I:' | tail -1 | awk '{print $2}'; }
T=$(v m.total); L=$(v m.lift);
python3 voice.py voice.wav
ffmpeg -v error -y -i voice.wav -i "$3" -filter_complex "
 [0:a]aresample=48000,highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=12:release=160:makeup=1.6,asplit[voice][key];
 [1:a]aresample=48000,atrim=start=${FROM:-0}:duration=$T,asetpts=PTS-STARTPTS,volume=$(node -p "0-23-($(loud "$3"))")dB,afade=t=in:d=0.15,afade=t=out:st=$(node -p "$T-1.6"):d=1.6[bed];
 [bed][key]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=320[low];
 [voice]aformat=channel_layouts=stereo[vs];[vs][low]amix=inputs=2:normalize=0[a]" -map "[a]" mix.wav
ffmpeg -v error -y -i "$1" -i "$2" -i mix.wav -i cap02.png -i cap03.png -filter_complex "
 [0:v][3:v]overlay=enable='between(t,$(v 'm.captions[0].at'),$(v 'm.captions[0].to'))'[s1];
 [s1][4:v]overlay=enable='between(t,$(v 'm.captions[1].at'),$(v 'm.captions[1].to'))',tpad=stop_mode=clone:stop_duration=0.4,settb=1/30,setsar=1,format=yuv420p[s];
 [1:v]settb=1/30,setsar=1,format=yuv420p[p];[s][p]xfade=duration=0.4:offset=$L[v];
 [2:a]volume=$(node -p "0-15.5-($(loud mix.wav))")dB,alimiter=limit=0.8:level=0[a]" -map "[v]" -map "[a]" -t $T -c:v libx264 -preset medium -crf 21 -pix_fmt yuv420p -r 30 -c:a aac -b:a 160k -movflags +faststart "$4"
