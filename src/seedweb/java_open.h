/* 자바 1.18 이상: 동굴 입구와 용암 호수의 높이 검사를 어림값 대신 칸 단위 땅(blockAt)으로. 26.4.1 월드로 확인 (2026-12-24)
 * seedwasm3.c 안에서 jdLakes 앞에 포함됨 */
/* 기둥의 맨 위: want 0 = 단단한 칸, 1 = 공기가 아닌 칸(물 포함). surfaceY는 10칸 넘게 어긋나기도 해서 위쪽 여유를 두고, 그 위까지 막혀 있으면 더 올라감 */
static int jwAt(int x, int y, int z);   /* java_pre.h: 빙산과 악지 기둥까지 (표시가 꺼져 있으면 blockAt과 같음) */
static int joTop(int x, int z, int want) {
    int y = surfaceY(x, z) + 24; if (y > 319) y = 319;
    for (;;) { int s = y, hit = 0; for (int k = 0; k < 8 && y + k <= 319; k++) { int b = jwAt(x, y + k, z); if (want ? b != B_AIR : b == B_SOLID) { hit = 1; break; } } if (!hit || y >= 312) break; y = s + 16; }
    for (; y > -64; y--) { int b = jwAt(x, y, z); if (want ? b != B_AIR : b == B_SOLID) return y; }
    return -64;
}
/* 동굴 입구: 4칸마다 기둥 하나. 동굴이 없을 때의 땅 맨 위(ter)에서 아래로 뚫린 깊이. 결과 모양은 cave_entrances와 같음 */
static int joEntrances(int cx0, int cz0) {
    c3Raw = 1; ensureCarve3D(cx0 * 4, cz0 * 4); if (ccx0 != cx0 - CCB || ccz0 != cz0 - CCB) cornerReset(cx0, cz0);
    for (int j = 0; j < 64; j++) for (int i = 0; i < 64; i++) {
        int x = (cx0 + i) * 4 + 2, z = (cz0 + j) * 4 + 2, y; caveBuf[j * 64 + i] = 0;
        if (prelimSurf(x - 2, z - 2) < 40) continue;   /* 깊은 바다 밑은 제외 */
        y = surfaceY(x, z) + 24; if (y > 319) y = 319;
        blockAt(x, y, z); while (lastTer > 0 && y < 319) { y += 8; if (y > 319) y = 319; blockAt(x, y, z); }
        int b = B_AIR; while (y >= 63) { b = blockAt(x, y, z); if (lastTer > 0) break; y--; }
        if (y < 63 || b != B_AIR) continue;            /* 바다이거나, 땅이 그대로 있음 */
        int ter = y; while (y > -64 && blockAt(x, y, z) == B_AIR) y--;
        if (ter - y >= 8) caveBuf[j * 64 + i] = (ter - y) << 16 | (y + 64);
    }
    c3Raw = 0; c3dirty = 1; return 1;
}
