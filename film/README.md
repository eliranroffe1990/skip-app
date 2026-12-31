# The shop film

`shop/skipapp-37s.mp4`: the shop closes (14.4 s, silent, from `render.py`), then the app is explained. Narration, captions and music are added here.

    cd film
    node plan.js                                  # timeline from the voice lengths
    node shoot.js app.part.mp4                    # films the app's demo, draws the captions
    FROM=3.175 sh mix.sh shop-silent.mp4 app.part.mp4 music.m4a ../shop/skipapp-37s.mp4

- **Pace:** the shop's waits are cut in `PACE` in `render.py`, the app's in `plan.js`.
- **Music:** `music.m4a`, original, made with ACE-Step 1.5 (`music.py`), 112 bpm. `FROM` is where in the track the film starts: 3.175 puts the strong beat at 15.775 s on the shutter landing at 12.6 s. For another track, pass its file and its own `FROM`.
- **Voice:** `voice/01-09.wav`, a synthetic man's voice saying `lines.json`, made with VoxCPM2 (Apache 2.0, `speak.py`). Its reference is synthetic too, so no real person's voice was copied. The word "התאום" is not spoken because the model misreads it; the title on screen says it.
- **Publishing a new cut:** give it a new file name in `shop/`. Browsers keep the old film when the address stays the same. `shop/shop.mp4` is a copy of the current cut, for links already sent; `skipapp-44s.mp4` is the earlier one.
