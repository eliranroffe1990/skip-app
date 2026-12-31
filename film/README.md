# The shop film

`shop/shop.mp4`: the shop closes (17 s, silent, from `render.py`), then the app is explained. Narration, captions and music are added here.

    cd film
    node plan.js                                  # timeline from the voice lengths
    node shoot.js app.part.mp4                    # films the app's demo, draws the captions
    python3 music.py 44.4 17 music.wav            # length and lift come from mix.json
    sh mix.sh shop-silent.mp4 app.part.mp4 music.wav ../shop/shop.mp4

- **Other music:** pass that file to `mix.sh` in place of `music.wav`. It should be at least as long as the film.
- **Other shop footage:** replace `shop-silent.mp4` (17 s, 1080x1920, 30 fps).
- **Voice:** `voice/01-09.wav`, a synthetic man's voice saying `lines.json`. Made with Chatterbox Multilingual (MIT) from vowelled text, with a synthetic Kokoro voice (`am_michael`, Apache 2.0) as its reference. No real person's voice was copied.
- **Music:** original, computed by `music.py`.
- **Publishing a new cut:** give it a new file name in `shop/`. Browsers keep the old film when the address stays the same. The current cut is `shop/skipapp-44s.mp4`; `shop/shop.mp4` is the same file, kept for links already sent.
