# Records the lines with VoxCPM2: python say.py <folder> <takes> <line numbers...>
# The voice in voice/reference.wav was invented by the same model from a written description, not copied from a person.
import json, sys
import torch, torch.jit
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, **k: f if f else (lambda g: g)  # gone from new torch
import soundfile as sf
from voxcpm import VoxCPM
said = 'פתחתי חנות. המטרה שלה היא להיסגר. כל קנייה שמישהו ויתר עליה, מורידה פריט אחד מהחלון.'
ref, lines = 'voice/reference.wav', dict(json.load(open('lines.json')))
m = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False)
for take in range(int(sys.argv[2])):
    for k in sys.argv[3:]:
        torch.manual_seed(take * 10 + int(k)); t = lines[k]
        w = m.generate(text=t, prompt_wav_path=ref, prompt_text=said, reference_wav_path=ref, cfg_value=2.0, inference_timesteps=12, max_len=int(len(t) * .6 + 12))
        sf.write(f'{sys.argv[1]}/{k}-{take}.wav', w, m.tts_model.sample_rate)
