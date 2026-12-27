/* 자바 1.18 이상: 스폰 지점, 사막 우물, 엔드 관문을 게임의 배치 규칙대로 (26.4.1 서버로 만든 새 월드와 대조, 2026-12-24) */

/* 땅 맨 위가 물이 아닌 칸이면 그 위 칸의 높이, 물이면 -999 */
static int jsLand(int x, int z) {
    int h = wg_height(x, z); noCarve = 1; int b = blockAt(x, h - 1, z); noCarve = 0;
    return b == B_SOLID ? h : -999;
}
static int jsIce(int b) { return b == frozen_ocean || b == deep_frozen_ocean || b == frozen_river || b == snowy_plains || b == ice_spikes || b == snowy_taiga || b == snowy_beach || b == snowy_slopes || b == grove || b == frozen_peaks || b == jagged_peaks; }
/* 26.4: 동굴·협곡이 판 자리, 빙산, 늪의 물, (jb_set으로 알려 주면) 마을이 고르게 한 땅까지 본 맨 위 칸이 단단하면 1. 청크 하나씩 파므로 빠름. 2026-12-27 */
static const uint8_t *vilCarve(int X, int Z);
static int jsStand(int x, int z) {
    const uint8_t *cm = vilCarve(x & ~15, z & ~15); int y = wg_height(x, z) + (jbNR ? 24 : jiOn ? 60 : 1), i = (z & 15) * 16 + (x & 15), r = 0; if (y > 319) y = 319; noCarve = 1;
    for (; y > -56; y--) { int b = jwAt(x, y, z), k = (y + 64) * 256 + i; if (b == B_SOLID && cm[k >> 3] >> (k & 7) & 1) { int a = aquiferSubstance(x, y, z, 0.0); b = a < 0 ? B_SOLID : a ? B_WATER : B_AIR; } if (b != B_AIR) { r = b == B_SOLID; break; } }
    noCarve = 0; return r;
}
/* 스폰: 기후로 고른 청크부터 나선으로 11×11청크. 청크 안은 x, z 차례로 한 칸씩 보고 처음 설 수 있는 칸 */
static Pos javaSpawn(void) {
    Pos s = estimateSpawn(&G, 0); int bx = fdiv(s.x, 16) * 16, bz = fdiv(s.z, 16) * 16, j = 0, k = 0, u = 0, v = -1;
    jbChk(); int nw = G.mc >= MC_26_4, bd = nw && jbNR + jbNJ > 0; if (nw) ensureTN(); if (bd) beard_set(jbRig, jbNR, jbJn, jbNJ, 0);
    for (int i = 0; i < 121; i++) {
        if (j >= -5 && j <= 5 && k >= -5 && k <= 5) {
            int cx = bx + j * 16, cz = bz + k * 16;
            if (nw) jiOn = jpFrozen(cx >> 4, cz >> 4);
            for (int a = 0; a < 16; a++) for (int b = 0; b < 16; b++) {
                int x = cx + a, z = cz + b, ok = nw ? jsStand(x, z) : jsLand(x, z) != -999;
                if (!ok && nw) { int q = blockBiome(x, 63, z); ok = jsIce(q) && q != deep_frozen_ocean && !(q == frozen_ocean && jiMelt(x, z)); }   /* 물이 얼어서 그 위에 섬: 칸 단위로 흐트러뜨린 바이옴으로 봄. 깊은 언 바다(0.5)와 언 바다의 따뜻한 자리(0.2)는 안 얾 */
                else if (!ok) ok = jsIce(getBiomeAt(&G, 4, x >> 2, 63 >> 2, z >> 2));
                if (ok) { Pos p = {x, z}; jiOn = 0; if (bd) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); } return p; }
            }
        }
        if (j == k || (j < 0 && j == -k) || (j > 0 && j == 1 - k)) { int t = u; u = -v; v = t; }
        j += u; k += v;
    }
    jiOn = 0; if (bd) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); }
    Pos p = {bx + 8, bz + 8}; return p;
}
/* 우물: 맨 위가 모래이고, 그 아래 5×5×2칸에 빈칸이 없을 때만 */
/* 동굴·협곡이 판 자리까지 보기. 256칸 구역 하나에 약 0.1초라 후보가 있을 때만 부름 */
static void jsTile(int x, int z) { int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256; c3Raw = 1; ensureCarve3D(tx, tz); if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4); }
static void jsEnd(void) { c3Raw = 0; c3dirty = 1; }
/* 땅 겉에 깔리는 모래 두께(게임 getSurfaceDepth): 지표 노이즈(minecraft:surface) * 2.75 + 3 + 0~0.25 */
static double jsNoise;   /* 방금 잰 지표 노이즈 값 */
static int jsDepth(int x, int z) {
    static uint64_t ls, lo, hi; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[8];
    if (!on || ls != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); lo = xNextLong(&r); hi = xNextLong(&r); static const double am[3] = {1, 1, 1}; q.lo = lo ^ 0x4b3097bbe1a7e1acULL; q.hi = hi ^ 0xf49561571ec10de8ULL; xDoublePerlinInit(&dn, &q, oc, am, -6, 3, -1); ls = G.seed; on = 1; }
    int64_t s = (int64_t)(int32_t)((uint32_t)x * 3129871u) ^ (int64_t)z * 116129781LL; s = (int64_t)((uint64_t)s * (uint64_t)s * 42317861ULL + (uint64_t)s * 11ULL) >> 16;
    Xoroshiro q; q.lo = (uint64_t)s ^ lo; q.hi = hi; double u = (double)(xNextLong(&q) >> 11) * 0x1.0p-53;
    return (int)((jsNoise = sampleDoublePerlin(&dn, x, 0, z)) * 2.75 + 3.0 + u * 0.25);
}
/* 작은 얼룩 노이즈(minecraft:small_patch): 단풍 숲의 거친 흙 */
static double jsPatch(int x, int z) {
    static uint64_t ls; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[2];
    if (!on || ls != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[1] = {1}; q.lo = lo ^ 0x55f57afbc9880e71ULL; q.hi = hi ^ 0xb80fed8d4d0d808dULL; xDoublePerlinInit(&dn, &q, oc, am, -3, 1, -1); ls = G.seed; on = 1; }
    return 3.0 * sampleDoublePerlin(&dn, x, 0, z);
}
/* 가루눈 노이즈(minecraft:powder_snow) */
static double jsPowder(int x, int z) {
    static uint64_t ls; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[10];
    if (!on || ls != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[4] = {1, 1, 1, 1}; q.lo = lo ^ 0x7520c0b89fe4562fULL; q.hi = hi ^ 0x62ed8c50c818845dULL; xDoublePerlinInit(&dn, &q, oc, am, -6, 4, -1); ls = G.seed; on = 1; }
    return sampleDoublePerlin(&dn, x, 0, z);
}
/* 26.4 표면 규칙(material_rule/overworld): 땅에서 run번째 칸의 겉 블록. n 지표 노이즈, d 겉 두께, wh 위쪽 물의 높이(없으면 -999)
 * 1 돌·자갈·눈 7 잔디 8 모래 9 흙 16 진흙 21 회백토 24 테라코타 25 눈 블록 26 가루눈 27 거친 흙. 2026-12-27 */
static int jsMat(int id, int x, int y, int z, int run, int d, double n, int wh) {
    int dry = wh == -999 || y >= wh - 1, shal = wh == -999 || y + run >= wh - 6 - d, top = run == 1;
    if (id == badlands || id == eroded_badlands || id == wooded_badlands_plateau) {
        if (top && id == wooded_badlands_plateau && y >= 97 + 2 * d) return (n >= -0.909 && n <= -0.5454) || (n >= -0.1818 && n <= 0.1818) || (n >= 0.5454 && n <= 0.909) ? 27 : dry ? 7 : 9;
        if (top) return y >= 256 || y + run >= 74 + d ? 24 : dry ? 8 : d > 0 || shal ? 24 : 1;
        return y + run >= 63 - d || (shal && run - 1 <= d) ? 24 : 1;   /* 띠무늬 테라코타는 겉 두께보다 깊이 이어짐 */
    }
    if ((top && dry) || (shal && run - 1 <= d)) {
        int def = top && dry ? 7 : 9;
        switch (id) {
        case frozen_peaks: case jagged_peaks: return top && dry ? 25 : 1;   /* 가파른 곳은 돌·얼음이지만 구분하지 않음 */
        case stony_peaks: case stony_shore: case dripstone_caves: case sulfur_caves: case ice_caves: return 1;
        case snowy_slopes: case grove: case ice_spikes: { double q = id == ice_spikes || !dry ? -9 : jsPowder(x, z); return top && dry ? (q >= 0.35 && q <= 0.6 ? 26 : 25) : id != ice_spikes && q >= 0.45 && q <= 0.58 ? 26 : id == snowy_slopes && dry ? 25 : 9; }
        case windswept_hills: return n >= 0.12121212121212122 ? 1 : def;
        case windswept_gravelly_hills: return n >= 0.12121212121212122 || n < -0.12121212121212122 ? 1 : def;
        case windswept_savanna: return n >= 0.21212121212121213 ? 1 : def == 7 && n >= -0.06060606060606061 ? 27 : def;
        case old_growth_pine_taiga: case old_growth_spruce_taiga: return def == 7 && n >= -0.11515151515151514 ? n >= 0.21212121212121213 ? 27 : 21 : def;
        case warm_ocean: case beach: case snowy_beach: case desert: return 8;
        case mushroom_fields: return def == 7 ? 21 : def;   /* 균사체: 회백토처럼 버섯이 빛을 안 따짐 */
        case mangrove_swamp: return 16;
        case dappled_forest: return def == 7 && jsPatch(x, z) >= 1.2000000476837158 ? 27 : def;
        }
        return def;
    }
    return top && (id == warm_ocean || id == lukewarm_ocean || id == deep_lukewarm_ocean) ? 8 : 1;
}
/* 26.4: 우물보다 먼저 놓이는 것(폐광, 용암 호수, 사막 피라미드, 마을의 건물과 길)과 마을·회당이 고르게 한 땅까지 봄. 2026-12-27 */
static void jwlOn(int x, int z) { int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256, cx = x >> 4, cz = z >> 4;
    ensureTN(); c3Raw = 1; if (ensureCarve3D(tx, tz) || ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    jdTileInit(tx, tz); jdBury(tx, tz); jdLakes(cx, cz, 0); jdBoxN = jdSolN = jdHoleN = 0; jdCX = cx; jdCZ = cz; jgNoise(); jdGeoN = 0; jdGeos(cx, cz);
    jpChunk(cx, cz); }   /* 유황 샘 등 */
static void jwlOff(void) { while (jpN) jpB[jpT[--jpN]] = 0; jiOn = 0; c3Raw = 0; c3dirty = 1; if (jdBuryOn) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); jdBuryOn = 0; } }
static int jwlB(int x, int y, int z) { return jdBlock(x, y, z); }
static int jwlWell(int x, int z) {
    /* 사막 피라미드 (21x21칸, 청크의 모퉁이부터) */
    for (int a = -1; a <= 0; a++) for (int b = -1; b <= 0; b++) { int cx = (x >> 4) + a, cz = (z >> 4) + b; if (x > cx * 16 + 20 || z > cz * 16 + 20) continue;
        StructureConfig sc; if (!getStructureConfig(Desert_Pyramid, G.mc, &sc)) break; Pos p; int rs = sc.regionSize; if (!getStructurePos(Desert_Pyramid, G.mc, G.seed, fdiv(cx, rs), fdiv(cz, rs), &p) || p.x >> 4 != cx || p.z >> 4 != cz) continue;
        if (viableAt(Desert_Pyramid, p.x, p.z)) return 0; }
    int ok = 0; jwlOn(x, z);
    int top = joTop(x, z, 1), t = top + 1, v = 0; if (jvilN) for (int y = top + 24; y > top; y--) if (jvilAt(x, y, z, top)) { t = y; break; }
    for (; t > -60; t--) { if (jvilN && (v = jvilAt(x, t, z, top))) break; if (jwlB(x, t, z) != B_AIR) break; }
    int pi = jpN ? jpI(x, t, z) : -1; if (v) ok = v == 3; else if (pi >= 0 && jpB[pi]) ok = 0; else { ok = jwlB(x, t, z) == B_SOLID && blockAt(x, t, z) == B_SOLID && blockBiome(x, t, z) == desert;
        if (ok) { int bx = x & ~15, bz = z & ~15; double u = (x & 15) / 16.0, w = (z & 15) / 16.0;   /* 게임이 어림한 땅 높이보다 한참 아래면 지표 규칙이 안 걸려 돌 그대로 */
            double q = (prelimSurf(bx, bz) * (1 - u) + prelimSurf(bx + 16, bz) * u) * (1 - w) + (prelimSurf(bx, bz + 16) * (1 - u) + prelimSurf(bx + 16, bz + 16) * u) * w; ok = t >= (int)floor(q) + jsDepth(x, z) - 8;
            noCarve = 1; if (ok && blockAt(x, t - 1, z) != B_SOLID) ok = 0; noCarve = 0; }   /* 한 칸 두께면 모래 대신 사암 */
        if (ok) { int c = 0, y = t; for (; y <= 319 && y <= t + 40 && c <= 8; y++) { noCarve = 1; int q = blockAt(x, y + 1, z); noCarve = 0; if (q != B_SOLID) break; c++; } ok = c <= jsDepth(x, z); } }   /* 동굴이 파서 드러난 자리는 원래 땅 겉에서 모래 두께 안일 때만 모래 */
    for (int a = -2; a <= 2 && ok; a++) for (int b = -2; b <= 2 && ok; b++) { int g = jvilN ? joTop(x + a, z + b, 1) : 0; for (int y = t - 2; y <= t - 1 && ok; y++) { jdCX = (x + a) >> 4; jdCZ = (z + b) >> 4; ok = (jvilN && jvilAt(x + a, y, z + b, g)) || jwlB(x + a, y, z + b) != B_AIR; } }
    jwlOff();
    return ok;
}
/* 사막 우물 (desert_well.json): 동굴이 판 뒤의 맨 위가 모래이고, 그 아래 5x5x2칸에 빈칸이 없어야 함. 26.4.1 월드 3개로 확인 (2026-12-26) */
static int jwlCand = 0; __attribute__((export_name("well_cand"))) void well_cand(int v) { jwlCand = v; }   /* 1이면 사막인 자리만 추림 (빠름) */
static int javaWellOK(int x, int z) {
    int h = wg_height(x, z) - 1, ok; if (getBiomeAt(&G, 4, x >> 2, h >> 2, z >> 2) != desert && blockBiome(x, h, z) != desert) return 0;
    if (jwlCand) return 1;
    if (G.mc >= MC_26_4) return jwlWell(x, z);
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
/* 바이옴 정보 노이즈 (Biome.BIOME_INFO_NOISE): 대나무 수를 정함 */
__attribute__((export_name("info_noise"))) double info_noise(double x, double z) { static PerlinNoise b; static int on = 0; if (!on) { uint64_t s; setSeed(&s, 2345); perlinInit(&b, &s); on = 1; } return (double)(float)sampleSimplex2D(&b, x, z); }
