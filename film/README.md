# The shop film

`shop/skipapp-38s.mp4`: the shop closes (14 s, silent, from `render.py`), then the app is explained. Narration, captions and music are added here.

    cd film
    node plan.js                                  # timeline from the voice lengths
    node shoot.js app.part.mp4                    # films the app's demo, draws the captions
    sh mix.sh shop-silent.mp4 app.part.mp4 music.m4a ../shop/skipapp-38s.mp4

- **Other music:** `python align.py track.wav 11.7 music.wav` puts a beat under the closing shutter; pass the result to `mix.sh`. It should be at least as long as the film.
- **Other shop footage:** replace `shop-silent.mp4` (14 s, 1080x1920, 30 fps).
- **Voice:** `voice/01-09.wav`, a synthetic man's voice saying `lines.json`, made by `say.py` with VoxCPM2 (Apache 2.0). The best of several takes was kept, trimmed and levelled. `voice/reference.wav` was invented by the same model from a written description; no real person's voice was copied.
- **Music:** `music.m4a`, made by `music.py` with ACE-Step 1.5 (MIT), seed 31, then `align.py`.
- `say.py` and `music.py` need `voxcpm`, `diffusers` and `soundfile`, and run on a plain CPU, one at a time (about 8 GB of memory each).
- **Publishing a new cut:** give it a new file name in `shop/`. Browsers keep the old film when the address stays the same. `shop/shop.mp4` is a copy of the current cut, kept for links already sent; `shop/skipapp-44s.mp4` is the slower cut before it.
