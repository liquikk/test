#!/bin/bash
# Весь макет одной командой: FONTS=папка/@fontsource KIT=ночник-на-прозрачном.png build/make.sh
# Нужны Node.js с пакетами opentype.js, three, esbuild, playwright и Python с numpy и Pillow
set -e; cd "$(dirname "$0")/.."; PY=${PY:-python3}; T=$(mktemp -d)
read -r W H < <($PY build/duotone.py "$KIT" "$T/kit.raw" print/whale.png | tr -d '(),')
node build/build.mjs "$T/kit.raw" "$W" "$H"; node build/texture.cjs
$PY -c "
from PIL import Image
for a,b in(('_out','outside'),('_in','inside')): Image.open(f'build/{a}.png').convert('RGB').save(f'demo/{b}.webp',quality=86,method=6)"
npx esbuild demo/main.mjs --bundle --minify --format=esm --outfile=demo/bundle.js --log-level=warning
