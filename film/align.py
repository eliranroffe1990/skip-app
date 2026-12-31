# Cuts a track so that the shutter meets the ground on the first beat of a bar: python align.py track.wav 11.7 music.wav
import sys, numpy as np, librosa, soundfile as sf
x, sr = sf.read(sys.argv[1]); shut = float(sys.argv[2]); y = librosa.to_mono(x.T)
low = librosa.onset.onset_strength(S=librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=sr, fmax=150, n_mels=8)), sr=sr)
full = librosa.onset.onset_strength(y=y, sr=sr)
_, b = librosa.beat.beat_track(onset_envelope=full, sr=sr, start_bpm=112)
hit = np.array([low[max(0, i-2):i+3].max() for i in b]); first = max(range(4), key=lambda k: hit[k::4].mean())
t = librosa.frames_to_time(b[first::4], sr=sr); t = t[t >= shut][0]
print('bars start at beat', first, 'strength', [round(float(hit[k::4].mean()), 1) for k in range(4)], 'cut', round(t - shut, 2))
sf.write(sys.argv[3], x[int((t - shut) * sr):], sr)
