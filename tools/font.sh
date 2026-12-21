#!/bin/sh
# Rebuild src/game/font.js's font from Fredoka's variable font (OFL): bold instance, subset, woff2.
# Needs: pip install fonttools brotli. Usage: sh tools/font.sh path/to/Fredoka[wdth,wght].ttf
set -e
python3 -c "from fontTools.ttLib import TTFont; from fontTools.varLib import instancer; instancer.instantiateVariableFont(TTFont('$1'), {'wght': 700, 'wdth': 100}).save('/tmp/fb.ttf')"
pyftsubset /tmp/fb.ttf --text="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ?!.,:;-+×%/()'&" --flavor=woff2 --output-file=assets/fonts/fredoka-bold.woff2 --layout-features='kern,liga'
echo "now paste the base64 of assets/fonts/fredoka-bold.woff2 into src/game/font.js"
