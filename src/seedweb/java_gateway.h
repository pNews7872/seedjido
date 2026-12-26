/* 자바 1.18 이상: 드래곤 처치 관문의 연결 자리. 게임의 findOrCreateValidTeleportPos와 같은 순서 (26.4.1 서버 함수를 그대로 부른 결과와 대조, 2026-12-27)
 * 가장 높은 "꽉 찬" 블록을 찾으므로 땅(엔드 돌) 말고도 후렴화, 돌아가는 관문의 기반암이 꼭대기가 될 수 있음. 엔드 도시는 보지 않음 (1,200곳에 1곳) */
enum { JL_M = 80, JL_Y = 64 };                    /* 고지대가 있으면 가운데에서 -40..39칸 (청크 단위로 난수를 이어 써서 넉넉히), 없으면 -16..17칸. 높이 48~111 */
static int jlW, jlO;
static uint8_t jlV[JL_M * JL_M * JL_Y];           /* 0 빈칸 1 후렴초(꽉 차지 않음) 2 후렴화 */
static int jlX0, jlZ0; static float jlH[JL_M * JL_M];
static int jlAt(int x, int y, int z) {
    x -= jlX0; z -= jlZ0; if (x < 0 || z < 0 || x >= jlW || z >= jlW) return 3;
    if (y <= (int)jlH[z * jlW + x]) return 3;
    y -= 48; return y < 0 || y >= JL_Y ? 0 : jlV[(z * jlW + x) * JL_Y + y];
}
static void jlPut(int x, int y, int z, int v) { x -= jlX0; z -= jlZ0; y -= 48; if (x >= 0 && z >= 0 && x < jlW && z < jlW && y >= 0 && y < JL_Y) jlV[(z * jlW + x) * JL_Y + y] = v; }
static const int jlDX[4] = { 0, 1, 0, -1 }, jlDZ[4] = { -1, 0, 1, 0 };   /* 북 동 남 서 */
static int jlFree(int x, int y, int z, int skip) { for (int d = 0; d < 4; d++) if (d != skip && jlAt(x + jlDX[d], y, z + jlDZ[d])) return 0; return 1; }
static void jlGrow(Xoroshiro *r, int x, int y, int z, int sx, int sz, int depth) {
    int h = xNextIntJ(r, 4) + 1, stem = 0; if (!depth) h++;
    for (int i = 1; i <= h; i++) { if (!jlFree(x, y + i, z, -1)) return; jlPut(x, y + i, z, 1); }
    if (depth < 4) {
        int n = xNextIntJ(r, 4); if (!depth) n++;
        for (int i = 0; i < n; i++) {
            int d = xNextIntJ(r, 4), tx = x + jlDX[d], ty = y + h, tz = z + jlDZ[d];
            if (abs(tx - sx) < 8 && abs(tz - sz) < 8 && !jlAt(tx, ty, tz) && !jlAt(tx, ty - 1, tz) && jlFree(tx, ty, tz, d ^ 2)) { stem = 1; jlPut(tx, ty, tz, 1); jlGrow(r, tx, ty, tz, sx, sz, depth + 1); }
        }
    }
    if (!stem) jlPut(x, y + h, z, 2);
}
/* 작은 섬: 바이옴을 청크가 아니라 섬 가운데 칸에서 봄. 첫 섬이 바이옴에서 떨어지면 크기 난수를 안 씀 */
static void jlIslands(float *y, int x0, int z0, int w, int h) {
    for (int cx = (x0 - 7) >> 4; cx <= (x0 + w + 6) >> 4; cx++) for (int cz = (z0 - 7) >> 4; cz <= (z0 + h + 6) >> 4; cz++) {
        Xoroshiro r; xSetSeed(&r, getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16));
        if (xNextFloat(&r) >= 1.f / 14) continue;
        for (int c = xNextIntJ(&r, 4) == 3 ? 2 : 1; c > 0; c--) {
            int x = cx * 16 + xNextIntJ(&r, 16), z = cz * 16 + xNextIntJ(&r, 16), t = xNextIntJ(&r, 16) + 55;
            if (getBiomeAt(&G, 1, x, t, z) != small_end_islands) continue;
            int R = xNextIntJ(&r, 3) + 4; for (float s = R; s > 0.5f; s -= xNextIntJ(&r, 2) + 0.5f);
            for (int dx = -R; dx <= R; dx++) for (int dz = -R; dz <= R; dz++) { int i = x + dx - x0, k = z + dz - z0; if (dx * dx + dz * dz <= (R + 1) * (R + 1) && i >= 0 && k >= 0 && i < w && k < h && y[k * w + i] < t) y[k * w + i] = t; }
        }
    }
}
static int jlEmpty(const SurfaceNoise *sn, int cx, int cz) { float y[256]; memset(y, 0, sizeof y); mapEndSurfaceHeight(y, &G.en, sn, cx * 16, cz * 16, 16, 16, 1, 0); jlIslands(y, cx * 16, cz * 16, 16, 16); for (int i = 0; i < 256; i++) if (y[i] > 0) return 0; return 1; }
/* 결과 out: x, 관문 높이, z */
static void javaLinkedGateway(const SurfaceNoise *sn, Pos src, int out[3]) {
    double len = sqrt((double)src.x * src.x + (double)src.z * src.z), ux = src.x / len, uz = src.z / len, px = ux * 1024, pz = uz * 1024;
    #define JL_EMPTY jlEmpty(sn, (int)floor(px / 16), (int)floor(pz / 16))
    int e, n = 16; while (!(e = JL_EMPTY) && n-- > 0) { px += ux * -16; pz += uz * -16; }
    n = 16; while ((e = JL_EMPTY) && n-- > 0) { px += ux * 16; pz += uz * 16; }
    int cx = (int)floor(px / 16), cz = (int)floor(pz / 16), x = cx * 16 + 15, z = cz * 16 + 15, isl = 0, ir = 0;
    float y[256]; int any = 0;
    if (!e) { memset(y, 0, sizeof y); mapEndSurfaceHeight(y, &G.en, sn, cx * 16, cz * 16, 16, 16, 1, 0); jlIslands(y, cx * 16, cz * 16, 16, 16); for (int i = 0; i < 256; i++) if (y[i] >= 30) any = 1; }
    if (!any) {   /* 발 디딜 곳이 없으면 높이 75에 섬을 새로 만듦 */
        x = (int)floor(px + 0.5); z = (int)floor(pz + 0.5); isl = 1;
        uint64_t r; setSeed(&r, ((uint64_t)(x & 0x3FFFFFF) << 38) | ((uint64_t)(z & 0x3FFFFFF) << 12) | 75); ir = nextInt(&r, 3) + 4;
    }
    int hl = 0, bm; for (int bx = (x - 30) >> 4; bx <= (x + 30) >> 4 && !hl; bx++) for (int bz = (z - 30) >> 4; bz <= (z + 30) >> 4 && !hl; bz++) { mapEndBiome(&G.en, &bm, bx, bz, 1, 1); hl = bm == end_highlands; }
    jlO = hl ? 40 : 16; jlW = jlO * 2 + (hl ? 0 : 2);
    jlX0 = x - jlO; jlZ0 = z - jlO; memset(jlV, 0, sizeof jlV); memset(jlH, 0, sizeof jlH);
    mapEndSurfaceHeight(jlH, &G.en, sn, jlX0, jlZ0, jlW, jlW, 1, 0); jlIslands(jlH, jlX0, jlZ0, jlW, jlW);
    /* 후렴 나무 (엔드 고지대, 장식 9단계 0번) */
    if (hl) for (int bx = (x - 24) >> 4; bx <= (x + 24) >> 4; bx++) for (int bz = (z - 24) >> 4; bz <= (z + 24) >> 4; bz++) {
        Xoroshiro r; xSetSeed(&r, getPopulationSeed(G.mc, G.seed, bx * 16, bz * 16) + 90000);
        for (int c = xNextIntJ(&r, 5); c > 0; c--) {
            int tx = bx * 16 + xNextIntJ(&r, 16), tz = bz * 16 + xNextIntJ(&r, 16), ix = tx - jlX0, iz = tz - jlZ0;
            if (ix < 0 || iz < 0 || ix >= jlW || iz >= jlW) continue;
            int g = (int)jlH[iz * jlW + ix]; if (g <= 0) continue;
            int fl = 0; for (int k = 0; k < JL_Y; k++) if (jlV[(iz * jlW + ix) * JL_Y + k] == 2) fl = 1;   /* 후렴화는 땅 높이에 셈해짐 */
            if (fl || jlAt(tx, g + 1, tz) || getBiomeAt(&G, 1, tx, g + 1, tz) != end_highlands) continue;
            jlPut(tx, g + 1, tz, 1); jlGrow(&r, tx, g + 1, tz, tx, tz, 0);
        }
    }
    int top = 0, ox = x, oz = z;
    for (int dx = -16; dx <= 16; dx++) for (int dz = -16; dz <= 16; dz++) {
        int o = (dz + jlO) * jlW + dx + jlO, h = (int)jlH[o];
        for (int k = JL_Y - 1; k >= 0 && k + 48 > h; k--) if (jlV[o * JL_Y + k] == 2) { h = k + 48; break; }
        if (isl && dx * dx + dz * dz <= (ir + 1) * (ir + 1) && abs(dx) <= ir && abs(dz) <= ir && h < 75) h = 75;
        if (h > top) { top = h; ox = x + dx; oz = z + dz; }
    }
    out[0] = ox; out[1] = top + 10; out[2] = oz;
}
