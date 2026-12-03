#!/bin/sh
# Build the whale and put it in the game: normal and Low graphics.
#     sh tools/whale3d/make.sh
# Needs Blender 4.5 and gltfpack (npm install gltfpack@1.1.0; set GLTFPACK to its cli.js).
set -e
cd "$(dirname "$0")/../.."
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5/blender.exe}"
OUT="${OUT:-originals/whale3d/built}"
mkdir -p "$OUT" royale/models
for v in "whale 1" "whale-low 0.42"; do
    set -- $v
    "$BLENDER" -b -P tools/whale3d/build.py -- "$OUT/$1.glb" "$2" 2>&1 | grep -E "BUILT|NOTE|rror|Traceback|File " | grep -v Draco || true
    node "$GLTFPACK" -i "$OUT/$1.glb" -o "royale/models/$1.glb" -kn -km -kv -vpf -vtf -cc -af 30
done
ls -la royale/models
