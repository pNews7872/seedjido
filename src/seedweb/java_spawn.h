/* 자바 1.18 이상: 스폰 지점, 사막 우물, 엔드 관문을 게임의 배치 규칙대로 (26.4.1 서버로 만든 새 월드와 대조, 2026-12-24) */

/* 땅 맨 위가 물이 아닌 칸이면 그 위 칸의 높이, 물이면 -999 */
static int jsLand(int x, int z) {
    int h = wg_height(x, z); noCarve = 1; int b = blockAt(x, h - 1, z); noCarve = 0;
    return b == B_SOLID ? h : -999;
}
static int jsIce(int b) { return b == frozen_ocean || b == deep_frozen_ocean || b == frozen_river || b == snowy_plains || b == ice_spikes || b == snowy_taiga || b == snowy_beach || b == snowy_slopes || b == grove || b == frozen_peaks || b == jagged_peaks; }
/* 스폰: 기후로 고른 청크부터 나선으로 11×11청크. 청크 안은 x, z 차례로 한 칸씩 보고 처음 설 수 있는 칸 */
static Pos javaSpawn(void) {
    Pos s = estimateSpawn(&G, 0); int bx = fdiv(s.x, 16) * 16, bz = fdiv(s.z, 16) * 16, j = 0, k = 0, u = 0, v = -1;
    for (int i = 0; i < 121; i++) {
        if (j >= -5 && j <= 5 && k >= -5 && k <= 5) {
            int cx = bx + j * 16, cz = bz + k * 16;
            for (int a = 0; a < 16; a++) for (int b = 0; b < 16; b++) {
                int x = cx + a, z = cz + b, ok = jsLand(x, z) != -999;
                if (!ok) ok = jsIce(getBiomeAt(&G, 4, x >> 2, 63 >> 2, z >> 2));   /* 물이 얼어서 그 위에 섬 */
                if (ok) { Pos p = {x, z}; return p; }
            }
        }
        if (j == k || (j < 0 && j == -k) || (j > 0 && j == 1 - k)) { int t = u; u = -v; v = t; }
        j += u; k += v;
    }
    Pos p = {bx + 8, bz + 8}; return p;
}
/* 우물: 맨 위가 모래이고, 그 아래 5×5×2칸에 빈칸이 없을 때만 */
/* 동굴·협곡이 판 자리까지 보기. 256칸 구역 하나에 약 0.1초라 후보가 있을 때만 부름 */
static void jsTile(int x, int z) { int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256; c3Raw = 1; ensureCarve3D(tx, tz); if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4); }
static void jsEnd(void) { c3Raw = 0; c3dirty = 1; }
/* 땅 겉에 깔리는 모래 두께(게임 getSurfaceDepth): 지표 노이즈(minecraft:surface) * 2.75 + 3 + 0~0.25 */
static int jsDepth(int x, int z) {
    static uint64_t ls, lo, hi; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[8];
    if (!on || ls != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); lo = xNextLong(&r); hi = xNextLong(&r); static const double am[3] = {1, 1, 1}; q.lo = lo ^ 0x4b3097bbe1a7e1acULL; q.hi = hi ^ 0xf49561571ec10de8ULL; xDoublePerlinInit(&dn, &q, oc, am, -6, 3, -1); ls = G.seed; on = 1; }
    int64_t s = (int64_t)(int32_t)((uint32_t)x * 3129871u) ^ (int64_t)z * 116129781LL; s = (int64_t)((uint64_t)s * (uint64_t)s * 42317861ULL + (uint64_t)s * 11ULL) >> 16;
    Xoroshiro q; q.lo = (uint64_t)s ^ lo; q.hi = hi; double u = (double)(xNextLong(&q) >> 11) * 0x1.0p-53;
    return (int)(sampleDoublePerlin(&dn, x, 0, z) * 2.75 + 3.0 + u * 0.25);
}
/* 사막 우물 (desert_well.json): 동굴이 판 뒤의 맨 위가 모래이고, 그 아래 5x5x2칸에 빈칸이 없어야 함. 26.4.1 월드 3개로 확인 (2026-12-26) */
static int javaWellOK(int x, int z) {
    int h = wg_height(x, z) - 1, ok; if (getBiomeAt(&G, 4, x >> 2, h >> 2, z >> 2) != desert && blockBiome(x, h, z) != desert) return 0;
    jsTile(x, z); int t = joTop(x, z, 1); ok = blockAt(x, t, z) == B_SOLID && h - t <= jsDepth(x, z);
    for (int a = -2; a <= 2 && ok; a++) for (int b = -2; b <= 2 && ok; b++) for (int y = t - 2; y <= t - 1 && ok; y++) ok = blockAt(x + a, y, z + b) != B_AIR;
    jsEnd(); return ok && blockBiome(x, t, z) == desert;
}
/* 엔드 관문: 땅 위 3~9칸. 높이는 자리를 뽑은 난수를 이어서 뽑음 */
static int javaGatewayY(int x, int z) {
    StructureConfig c; if (!getStructureConfig(End_Gateway, G.mc, &c)) return NOY;
    Xoroshiro r; xSetSeed(&r, getPopulationSeed(G.mc, G.seed, x & ~15, z & ~15) + c.salt);
    xNextFloat(&r); xNextIntJ(&r, 16); xNextIntJ(&r, 16);
    return surfaceY(x, z) + 1 + 3 + xNextIntJ(&r, 7);
}
