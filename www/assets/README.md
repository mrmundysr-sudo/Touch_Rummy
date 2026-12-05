# Replacing artwork and audio

All art is looked up as **`assets/skin/<path>` first, then `assets/default/<path>`**, then a built-in procedural fallback.
To re-skin the game, drop files with the same names into `www/assets/skin/` (keep the same relative path) — no code changes.
To rename files or move layout points, override keys in `www/assets/skin/skin.json` (deep-merged over `default/skin.json`).

| File (under `img/`) | Purpose | Size |
|---|---|---|
| `scene_opp1.jpg` / `scene_opp2.jpg` / `scene_opp3.jpg` | Table scene for 1/2/3 opponents | 1080×1920 |
| `char_boy.png` `char_girl.png` `char_dog.png` | Character portraits (title/end) | ~1024 tall, transparent |
| `bubble.png` `bubble_right.png` `bubble_down.png` | Card-count thought bubbles | ~600×430 |
| `card_back.png` | Card back | 5:7 ratio |
| `logo.png`, `icon.png`, `hat_badge.png` | Branding | any |
| `bg_splash.jpg` `bg_win.jpg` `bg_loss.jpg` | Title / result backgrounds | 1080×1920 |
| `btn_opp_{1,2,3}.png` | Opponent-count buttons | any |
| `cards/{code}.png` (optional) | Per-card faces, e.g. `AS`, `TH`, `QD`; enable with `"cards": {"enabled": true}` | 5:7 |

Seat positions (bubbles, glows, name tags, table top) are fractions of the 1080×1920 scene in `skin.json`, so new scenes just need matching coordinates.
Run `npm run validate:assets` to confirm every referenced file exists.
