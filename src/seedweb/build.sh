#!/bin/bash
# 시드 지도 엔진(seed.wasm) 빌드
# 필요: clang(wasm32-wasi 지원), wasi-libc, libclang-rt wasm32 (Ubuntu: apt install clang lld wasi-libc libclang-rt-18-dev-wasm32)
# 사용: bash build.sh [출력파일]   (기본 out/seed.wasm — public/seed.wasm은 대조로 확인한 뒤에만 바꾸기)
set -e
cd "$(dirname "$0")"
OUT=${1:-out/seed.wasm}; mkdir -p "$(dirname "$OUT")"
S=.; X=../xcub
EXP=""; for f in $(cat exports.txt); do grep -qE "\b$f\s*\(" seedwasm3.c carver_tile.c bedrock.h && EXP="$EXP -Wl,--export=$f" || echo "아직 소스에 없음: $f"; done
SRC=""; for f in generator biomes layers biomenoise noise finders terrainnoise xradv carver features/mineshaft features/stronghold features/fortress features/end_city features/abandoned_camp; do SRC="$SRC $X/$f.c"; done
LOOT="$(find $X/loot -name "*.c" | grep -v _gen | tr "\n" " ") $X/util.c"
clang --target=wasm32-wasi --sysroot=/usr -isystem /usr/include/wasm32-wasi -I$X -I$S -O3 -flto -nostartfiles \
  -Wl,--no-entry -Wl,--strip-all -Wl,--allow-undefined -Wl,--lto-O3 $EXP -L/usr/lib/wasm32-wasi \
  -o "$OUT" seedwasm3.c carver_tile.c $SRC $LOOT -lc 2>&1 | grep -v warning | grep -E "error|undefined" || true
ls -la "$OUT"
