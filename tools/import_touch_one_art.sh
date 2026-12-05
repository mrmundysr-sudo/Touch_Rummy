#!/usr/bin/env bash
# Re-imports the shared Touch One artwork into assets/default/img (optimised for mobile).
# Usage: tools/import_touch_one_art.sh /path/to/touch-one/source/app/src/main/res/drawable-nodpi
set -euo pipefail
SRC="${1:?path to Touch One drawable-nodpi}"
OUT="$(dirname "$0")/../www/assets/default/img"
mkdir -p "$OUT"
jpg() { convert "$SRC/$1" -resize 1080x1920 -strip -interlace Plane -sampling-factor 4:2:0 -quality "${3:-86}" "$OUT/$2"; }
png() { convert "$SRC/$1" -resize "$3" -strip "$OUT/$2"; }
jpg bg_table_1.png scene_opp1.jpg
jpg bg_table_2.png scene_opp2.jpg
jpg bg_table_3.png scene_opp3.jpg
jpg bg_win.png bg_win.jpg
jpg bg_loss.png bg_loss.jpg
png bubble_count.png bubble.png 640x
png bubble_count_right.png bubble_right.png 640x
png bubble_count_down.png bubble_down.png 640x
png char_boy.png char_boy.png x420
png char_girl.png char_girl.png x420
png char_dog.png char_dog.png x420
png btn_opp_1.png btn_opp_1.png 176x
png btn_opp_2.png btn_opp_2.png 176x
png btn_opp_3.png btn_opp_3.png 176x
png hat_badge.png hat_badge.png 128x
