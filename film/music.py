# The film's music: an original piece by ACE-Step 1.5 XL turbo (MIT), 112 bpm, no singing. python music.py out.wav
# pip install torch==2.8.0 diffusers==0.44.0 accelerate soundfile. The kept take is music.m4a (seed 1).
import sys, torch, soundfile as sf
from diffusers import AceStepPipeline
p = AceStepPipeline.from_pretrained("ACE-Music/acestep-v15-xl-turbo-diffusers", torch_dtype=torch.bfloat16)
w = p(prompt="Groovy indie soul instrumental, real live drums, warm bass guitar, muted funky rhythm guitar, tambourine and handclaps, small band playing together in a room, sunny, playful, driving",
      lyrics="[Instrumental]", audio_duration=48.0, bpm=112, timesignature="4", keyscale="A minor", num_inference_steps=8, guidance_scale=1.0,
      generator=torch.Generator().manual_seed(1)).audios[0]
sf.write(sys.argv[1], w.float().cpu().numpy().T, 48000)
