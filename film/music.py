# The film's music, made with ACE-Step 1.5 (MIT; its music may be used commercially): python music.py <folder> <seeds...>
import sys, time
import torch, torch.jit
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, **k: f if f else (lambda g: g)  # gone from new torch
import soundfile as sf
from diffusers import AceStepPipeline
p = AceStepPipeline.from_pretrained('Runware/acestep-v15-turbo-diffusers', torch_dtype=torch.bfloat16)
style = 'Upbeat indie funk instrumental, live acoustic drum kit with tight snare and hi-hats, fingered electric bass groove, rhythmic muted funk guitar, handclaps, organic live band recorded in a room, playful, confident, punchy, steady groove'
for s in sys.argv[2:]:
    a = p(prompt=style, lyrics='[Instrumental]', audio_duration=60.0, bpm=112, timesignature='4', num_inference_steps=8, generator=torch.Generator().manual_seed(int(s))).audios
    sf.write(f'{sys.argv[1]}/music-{s}.wav', a[0].float().cpu().numpy().T, 48000); print(s, flush=True)
