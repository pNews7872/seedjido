#!/bin/bash
# 자바 26.4 상자 표 전용 작은 엔진(loot264.wasm) 빌드. 기존 seed.wasm은 건드리지 않음.
set -e
cd "$(dirname "$0")"
OUT=${1:-out/loot264.wasm}; mkdir -p "$(dirname "$OUT")"
X=../xcub
SRC=""; for f in generator biomes layers biomenoise noise finders terrainnoise; do SRC="$SRC $X/$f.c"; done
LOOT="$(find $X/loot -name "*.c" | grep -v _gen | tr "\n" " ") $X/util.c"
EXP=""; for f in name_ptr has264 loot_named igloo; do EXP="$EXP -Wl,--export=$f"; done
LOG=$(mktemp); trap 'rm -f "$LOG"' EXIT
# 컴파일이 실패하면 여기서 멈춤 (예전에 만든 파일을 새것으로 착각하지 않게)
if ! clang --target=wasm32-wasi --sysroot=/usr -isystem /usr/include/wasm32-wasi -I$X -I. -O3 -flto -nostartfiles \
  -Wl,--no-entry -Wl,--strip-all -Wl,--allow-undefined -Wl,--lto-O3 $EXP -L/usr/lib/wasm32-wasi \
  -o "$OUT" loot264.c $SRC $LOOT -lc >"$LOG" 2>&1; then
  grep -E "error|undefined" "$LOG" || cat "$LOG"; echo "빌드 실패: $OUT 은 새로 만들어지지 않았음" >&2; exit 1
fi
grep -v warning "$LOG" | grep -E "error|undefined" || true
ls -la "$OUT"
