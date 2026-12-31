# Places every narration line at its exact moment: python voice.py voice.wav
import json, sys, wave, numpy as np
m = json.load(open('mix.json')); SR = 24000; x = np.zeros(int(m['total'] * SR))
for k, s in m['say'].items():
    w = wave.open(f'voice/{k}.wav'); assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (SR, 1, 2)
    y = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768; i = int(s['at'] * SR); x[i:i+len(y)] += y
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
