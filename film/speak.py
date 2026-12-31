# Says one text in the film's voice: python speak.py "text" out.wav [seed]. pip install torch==2.8.0 torchaudio==2.8.0 voxcpm
# voice/reference.wav is itself synthetic, designed from a written description. No real person's voice was copied.
import sys, torch, soundfile as sf
from voxcpm import VoxCPM
m = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
torch.manual_seed(int(sys.argv[3]) if len(sys.argv) > 3 else 1)
w = m.generate(text="(expressive and lively, warm smiling voice, telling a story to a friend, varied intonation)" + sys.argv[1],
               reference_wav_path="voice/reference.wav", cfg_value=2.0, inference_timesteps=10)
sf.write(sys.argv[2], w, m.tts_model.sample_rate)
