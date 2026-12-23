#!/bin/bash
# Maakt alle avatars opnieuw (expo/assets/avatars). Figuren staan in avatars3d_figuren.h.
set -e
cd "$(dirname "$0")"; T=$(mktemp -d)
gcc -O3 -march=native -ffast-math -fopenmp avatars3d.c -o "$T/av" -lm
i=0
for name in $(grep -oE '^\{"[a-z0-9]+"' avatars3d_figuren.h | tr -d '{"'); do
  "$T/av" $i 420 3 "$T/$name.ppm"
  python3 -c "from PIL import Image; import sys; Image.open(sys.argv[1]).save(sys.argv[2], quality=90)" "$T/$name.ppm" "../expo/assets/avatars/$name.jpg"
  i=$((i+1))
done
