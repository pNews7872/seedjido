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
LOG=$(mktemp); trap 'rm -f "$LOG"' EXIT
# 컴파일이 실패하면 여기서 멈춤 (예전에 만든 파일을 새것으로 착각하지 않게)
if ! clang --target=wasm32-wasi --sysroot=/usr -isystem /usr/include/wasm32-wasi -I$X -I$S -O3 -flto -nostartfiles \
  -Wl,--no-entry -Wl,--strip-all -Wl,--allow-undefined -Wl,--lto-O3 $EXP -L/usr/lib/wasm32-wasi \
  -o "$OUT" seedwasm3.c carver_tile.c $SRC $LOOT -lc >"$LOG" 2>&1; then
  grep -E "error|undefined" "$LOG" || cat "$LOG"; echo "빌드 실패: $OUT 은 새로 만들어지지 않았음" >&2; exit 1
fi
grep -v warning "$LOG" | grep -E "error|undefined" || true
ls -la "$OUT"
