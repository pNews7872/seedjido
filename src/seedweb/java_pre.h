/* 자바 26.4: 던전보다 먼저 놓이는 땅속 장식. 유황 샘·유황 웅덩이(LAKES 단계), 큰 고드름·큰 점적석(LOCAL_MODIFICATIONS 단계)
 * 게임 코드(26.4.1)의 난수 순서 그대로. 그 청크가 놓은 것만 계산함 (이웃 청크 것은 어느 쪽이 먼저인지 시드로 알 수 없음). 2026-12-27 */
#include "java_spring_tpl.h"
static int jsDepth(int x, int z); int wg_height(int x, int z);
/* 언 바다의 빙산 (SurfaceExtensions.extendFrozenOcean): 수면 위아래의 빈칸과 물이 얼음으로 바뀜. 땅 바로 밑의 동굴도 막힘. 카버가 판 칸은 그대로 */
static int jiOn = 0;   /* 1 빙산 2 침식된 악지 기둥 */
static double jiN(int k, double x, double z) {
    static uint64_t sd; static int on = 0; static DoublePerlinNoise dn[7]; static PerlinNoise oc[7][10];
    if (!on || sd != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[4] = {1, 1, 1, 1};
        static const uint64_t H[7][2] = {{0xd27f48cf79b78ad1ULL, 0x7fe27bff85dadd65ULL}, {0x5d2cecc3b9766e21ULL, 0xf3329a2dbadd7627ULL}, {0xbbdbd5072e18adc7ULL, 0x790832084121615dULL}, {0xbb4375a497aa6bbcULL, 0x2f58a6a3242fc1ddULL}, {0x6c2ff8dd7d6714afULL, 0x3f5f14fd315e519dULL}, {0xfcf6fc6970f25434ULL, 0x734c6bec840906c7ULL}, {0xc7afe50ddb0bafd7ULL, 0x13a4f289e298db6aULL}}; static const int O[7][2] = {{-6, 4}, {-3, 1}, {-6, 3}, {-2, 4}, {-8, 1}, {-6, 3}, {-2, 1}};
        for (int i = 0; i < 7; i++) { q.lo = lo ^ H[i][0]; q.hi = hi ^ H[i][1]; xDoublePerlinInit(&dn[i], &q, oc[i], am, O[i][0], O[i][1], -1); } sd = G.seed; on = 1; }
    return sampleDoublePerlin(&dn[k], x, 0, z);
}
/* 언 바다의 온도가 0.2로 올라간 자리인지 (Biome.TemperatureModifier FROZEN): 빙산이 2칸 낮아짐 */
static int jiMelt(int x, int z) {
    static PerlinNoise f[3], b; static int on = 0; if (!on) { uint64_t s; setSeed(&s, 3456); for (int i = 0; i < 3; i++) perlinInit(&f[i], &s); setSeed(&s, 2345); perlinInit(&b, &s); on = 1; }
    static const float A[3] = {0.14285715f, 0.2857143f, 0.5714286f}, Q[3] = {1, 0.5f, 0.25f};   /* 세기, 촘촘함 */ float v = 0; for (int i = 0; i < 3; i++) v += A[i] * (float)sampleSimplex2D(&f[i], x * 0.05 * (double)Q[i], z * 0.05 * (double)Q[i]);
    return (double)(v * 7.0f) + (double)(float)sampleSimplex2D(&b, x * 0.2, z * 0.2) < 0.3 && (float)sampleSimplex2D(&b, x * 0.09, z * 0.09) < 0.8;
}
static int jiIce(int x, int y, int z) {   /* 그 칸이 빙산 얼음이면 1 */
    static struct { int x, z, ok; uint64_t s; int v; uint8_t b[48]; } C[256]; int h = (x & 15) | (z & 15) << 4;
    if (!C[h].ok || C[h].x != x || C[h].z != z || C[h].s != G.seed || C[h].v != jbVer) {
        C[h].x = x; C[h].z = z; C[h].s = G.seed; C[h].v = jbVer; C[h].ok = 1; memset(C[h].b, 0, 48);
        int t0 = wg_height(x, z), bi = blockBiome(x, t0, z); if (bi != frozen_ocean && bi != deep_frozen_ocean) return 0;
        double ib = fmin(fabs(jiN(2, x, z) * 8.25), jiN(0, x * 1.28, z * 1.28) * 15.0); if (ib <= 1.8) return 0;
        double top = fmin(ib * ib * 1.2, ceil(fabs(jiN(1, x * 1.17, z * 1.17) * 1.5) * 40.0) + 14.0); if (bi == deep_frozen_ocean || jiMelt(x, z)) top -= 2; if (top <= 2) return 0;
        double bot = 63 - top - 7; top += 63;
        static const int no = 0; (void)no; Xoroshiro r; { xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); int64_t s = (int64_t)(int32_t)((uint32_t)x * 3129871u) ^ (int64_t)z * 116129781LL; s = (int64_t)((uint64_t)s * (uint64_t)s * 42317861ULL + (uint64_t)s * 11ULL) >> 16; r.lo = (uint64_t)s ^ lo; r.hi = hi; }
        xNextIntJ(&r, 4); xNextIntJ(&r, 10); int bx = x & ~15, bz = z & ~15; double u = (x & 15) / 16.0, w = (z & 15) / 16.0;
        double p = (prelimSurf(bx, bz) * (1 - u) + prelimSurf(bx + 16, bz) * u) * (1 - w) + (prelimSurf(bx, bz + 16) * (1 - u) + prelimSurf(bx + 16, bz + 16) * u) * w; int lo = (int)floor(p) + jsDepth(x, z) - 8;
        for (int q = t0 > (int)top + 1 ? t0 : (int)top + 1; q >= lo && q > -64; q--) { int b = blockAt(x, q, z);
            if ((b == B_AIR && q < (int)top && (double)(xNextLong(&r) >> 11) * 0x1.0p-53 > 0.01) || (b == B_WATER && q > (int)bot && q < 63 && (double)(xNextLong(&r) >> 11) * 0x1.0p-53 > 0.15)) if (!c3in(x, q, z) || !carved3(x, q, z)) C[h].b[(q + 64) >> 3] |= 1 << ((q + 64) & 7); }
    }
    return C[h].b[(y + 64) >> 3] >> ((y + 64) & 7) & 1;
}
/* 침식된 악지의 바위기둥 (extendErodedBadlands): 땅 맨 위부터 그 높이까지 채움. 카버는 그다음에 팜 */
static int jePillar(int x, int y, int z) {
    static struct { int x, z, ok, v; uint64_t s; short lo, hi; } C[256]; int h = (x & 15) | (z & 15) << 4;
    if (!C[h].ok || C[h].x != x || C[h].z != z || C[h].s != G.seed || C[h].v != jbVer) { C[h].x = x; C[h].z = z; C[h].s = G.seed; C[h].v = jbVer; C[h].ok = 1; C[h].lo = 999; C[h].hi = -999;
        double p = fmin(fabs(jiN(5, x, z) * 8.25), jiN(3, x * 0.2, z * 0.2) * 15.0);
        if (p > 0) { int t = wg_height(x, z), e = (int)floor(64.0 + fmin(p * p * 2.5, ceil(fabs(jiN(4, x * 0.75, z * 0.75) * 1.5) * 50.0) + 24.0));
            if (t <= e && blockBiome(x, t, z) == eroded_badlands) { int nc = noCarve, q = e; noCarve = 1; while (q > -64 && blockAt(x, q, z) == B_AIR) q--; if (blockAt(x, q, z) == B_SOLID) { C[h].lo = q + 1; C[h].hi = e; } noCarve = nc; } } }
    return y >= C[h].lo && y <= C[h].hi && !(c3in(x, y, z) && carved3(x, y, z));
}
static int jwAt(int x, int y, int z) { int b = blockAt(x, y, z); if (!jiOn) return b;
    if (b == B_SOLID && jiOn & 4 && y >= 60 && y <= 62 && blockAt(x, y + 1, z) != B_SOLID) { int q = blockBiome(x, y, z); if (((q == swamp && y == 62) || q == mangrove_swamp) && jiN(6, x, z) >= 0) return B_WATER; }   /* 늪: 수면 높이의 땅이 노이즈에 따라 물 */
    if (b != B_AIR && b != B_WATER) return b; return (jiOn & 1 && y < 130 && jiIce(x, y, z)) || (jiOn & 2 && y < 200 && b == B_AIR && jePillar(x, y, z)) ? B_SOLID : b; }
static uint8_t jpB[48 * 48 * 384]; static int jpT[60000], jpN = 0, jpX = 0, jpZ = 0, jpStep = 0, jpGeoOn = 0, jpCX = 1 << 30, jpCZ, jpVer = -1; static uint64_t jpSd;
/* 값: 1 단단함 2 공기 3 물 4 용암 5 유황, +8이면 정동 뒤에 놓인 것 */
static inline int jpI(int x, int y, int z) { x -= jpX; z -= jpZ; y += 64; return x < 0 || z < 0 || x >= 48 || z >= 48 || y < 0 || y >= 384 ? -1 : (y * 48 + z) * 48 + x; }
static void jpPut(int x, int y, int z, int v) { int i = jpI(x, y, z); if (i < 0) return; if (!jpB[i]) { if (jpN >= 60000) return; jpT[jpN++] = i; } jpB[i] = v | (jpStep << 3); }
static int jpLakeAt(int x, int y, int z) { for (int i = 0; i < jdLakeN; i++) { int a = x - jdLakeO[i][0], b = y - jdLakeO[i][1], c = z - jdLakeO[i][2]; if (a >= 0 && a < 16 && c >= 0 && c < 16 && b >= 0 && b < 8 && jdLakeC[i][(a * 16 + c) * 8 + b]) return b >= 4 ? B_AIR : B_LAVA; } return -1; }
static const uint8_t jpK[8] = { 0, B_SOLID, B_AIR, B_WATER, B_LAVA, B_SOLID, 0, 0 };
/* 지금까지 놓인 것을 본 칸 */
static int jpAt(int x, int y, int z) {
    int i = jpI(x, y, z), v = i < 0 ? 0 : jpB[i]; if (v & 8) return jpK[v & 7];
    if (jpGeoOn) for (int g = 0; g < jdGeoN; g++) { int q = jgAt(&jdGeo[g], x, y, z); if (q) return q == 1 || jgBud(&jdGeo[g], x, y, z) ? B_SOLID : B_AIR; }
    if (v) return jpK[v]; if ((v = jpLakeAt(x, y, z)) >= 0) return v; return jwAt(x, y, z);
}
static int joTop(int x, int z, int want);
static double sulfurN(int x, int y, int z) {   /* sulfur_cave_gradient */
    static uint64_t sd; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[6];
    if (!on || sd != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[3] = {1, 0, 1};
        q.lo = lo ^ 0xfe7c2989e0993a50ULL; q.hi = hi ^ 0xa2a041c488d672baULL; xDoublePerlinInit(&dn, &q, oc, am, -5, 3, -1); sd = G.seed; on = 1; }
    return sampleDoublePerlin(&dn, x, y, z);
}
static int jpBand(int x, int y, int z) { double v = sulfurN(x, y, z); return v >= 0 && v <= 0.4 ? 1 : v >= -0.4 && v <= -0.1 ? 2 : v > 0.4 ? 2 : 0; }   /* 1 유황 2 진사 0 돌 */
static int jpSulfur(int x, int y, int z) { int i = jpI(x, y, z), v = i < 0 ? 0 : jpB[i] & 7; if (v) return v == 5; return blockAt(x, y, z) == B_SOLID && blockBiome(x, y, z) == sulfur_caves && jpBand(x, y, z) == 1; }
/* 청크 둘레에 그 바이옴이 있는지: 1 점적석 2 얼음 4 유황. 8칸 간격 기둥, 높이 16칸 간격 */
void sampleColumnClimate(const BiomeNoise *bn, int x, int z, int64_t np[6], double *off); int64_t columnDepth(const BiomeNoise *bn, double off, int y); int sampleColumnBiome(const BiomeNoise *bn, const int64_t np[6], int64_t depth);
static uint8_t jpCol(int gx, int gz) {
    static struct { int x, z; uint64_t s; uint8_t v, ok; } C[4096]; int h = (gx & 63) | (gz & 63) << 6; if (C[h].ok && C[h].x == gx && C[h].z == gz && C[h].s == G.seed) return C[h].v;
    int64_t np[6]; double off; int v = 0; sampleColumnClimate(&G.bn, gx * 2, gz * 2, np, &off);
    for (int y = -16; y < 64; y += 3) { int b = sampleColumnBiome(&G.bn, np, columnDepth(&G.bn, off, y)); v |= b == dripstone_caves ? 1 : b == ice_caves ? 2 : b == sulfur_caves ? 4 : 0; }
    C[h].x = gx; C[h].z = gz; C[h].s = G.seed; C[h].v = v; C[h].ok = 1; return v;
}
static int jpFrozen(int cx, int cz) { int v = 0; if (G.mc < MC_26_3) return 0; for (int a = 0; a <= 2; a++) for (int b = 0; b <= 2; b++) { int q = getBiomeAt(&G, 4, cx * 4 + a * 2, 63 >> 2, cz * 4 + b * 2); if (q == frozen_ocean || q == deep_frozen_ocean) v |= 1; else if (q == eroded_badlands) v |= 2; else if (q == swamp || q == mangrove_swamp) v |= 4; else if (q == badlands || q == wooded_badlands) v |= getBiomeAt(&G, 4, cx * 4 + a * 2, 100 >> 2, cz * 4 + b * 2) == eroded_badlands ? 2 : 0; } return v; }
static int jpNear(int cx, int cz) { int v = 0; for (int a = 0; a <= 2; a++) for (int b = 0; b <= 2; b++) v |= jpCol(cx * 2 + a, cz * 2 + b); return v; }
float mth_sin3(double v); float mth_cos3(double v);
static float mthSin(double i) { if (G.mc < MC_26_4) return mth_sin3(i); long k = (long)(int64_t)(fabs(i) * 10430.378350470453 + 0.5) & 65535; float s = k ? (float)sin(k / 10430.378350470453) : 0; return i >= 0 ? s : -s; }
static float mthCos(double i) { if (G.mc < MC_26_4) return mth_cos3(i); long k = (long)(int64_t)(fabs(i) * 10430.378350470453 + 16384.0 + 0.5) & 65535; return k ? (float)sin(k / 10430.378350470453) : 0; }
/* ---- 큰 점적석·큰 고드름 (LargeSpeleothemFeature) ---- */
typedef struct { int x, y, z, up, r; double bl, sc; } JpS;
static int jpW, jpWY, jpWM; static double jpWX, jpWZ;
static void jpOff(int *x, int y, int *z) { if (!jpW) return; int d = jpWY - y, a = (int)floor(jpWX * d), b = (int)floor(jpWZ * d); *x += a < -jpWM ? -jpWM : a > jpWM ? jpWM : a; *z += b < -jpWM ? -jpWM : b > jpWM ? jpWM : b; }
static int jpH(const JpS *s, float c) { double d = c; if (d < s->bl) d = s->bl; double r = d / s->r * 0.384, h = s->sc * (0.75 * pow(r, 1.3333333333333333) - pow(r, 0.6666666666666666) - 0.3333333333333333 * log(r)); return (int)((h > 0 ? h : 0) / 0.384 * s->r); }
static int jpEmbed(int x, int y, int z, int r) {
    if (jpAt(x, y, z) != B_SOLID) return 0; float inc = 6.0f / r;
    for (float a = 0; a < (float)(M_PI * 2); a += inc) if (jpAt(x + (int)(mthCos(a) * r), y, z + (int)(mthSin(a) * r)) != B_SOLID) return 0;
    return 1;
}
static int jpBack(JpS *s) {
    while (s->r > 1) { int y = s->y, t = jpH(s, 0); if (t > 10) t = 10;
        for (int i = 0; i < t; i++) { if (jpAt(s->x, y, s->z) == B_LAVA) return 0; int x = s->x, z = s->z; jpOff(&x, y, &z); if (jpEmbed(x, y, z, s->r)) { s->y = y; return 1; } y += s->up ? -1 : 1; }
        s->r /= 2; }
    return 0;
}
static int jpStone(int x, int y, int z) { int i = jpI(x, y, z); if (i >= 0 && jpB[i]) return 0; for (int g = 0; g < jdGeoN; g++) if (jgAt(&jdGeo[g], x, y, z)) return 0; int b = blockBiome(x, y, z);   /* base_stone_overworld인지: 띠로 바뀐 칸은 아님 */
    return b == ice_caves ? !iceBand2(x, y, z) : b == sulfur_caves ? !jpBand(x, y, z) : 1; }
static void jpGrow(const JpS *s, Xoroshiro *r) {
    for (int dx = -s->r; dx <= s->r; dx++) for (int dz = -s->r; dz <= s->r; dz++) {
        float c = sqrtf((float)(dx * dx + dz * dz)); if (c > s->r) continue; int h = jpH(s, c), out = 0; if (h <= 0) continue;
        if (xNextFloat(r) < 0.2) h = (int)(h * (xNextFloat(r) * (1.0f - 0.8f) + 0.8f));
        int y = s->y, X = s->x + dx, Z = s->z + dz, my = 9999; if (s->up && y + h > 40) my = joTop(X, Z, 1) + 1;
        for (int i = 0; i < h && y < my; i++, y += s->up ? 1 : -1) { int x = X, z = Z; jpOff(&x, y, &z);
            if (jpAt(x, y, z) != B_SOLID) { out = 1; jpPut(x, y, z, 1); } else if (out && jpStone(x, y, z)) break; } }
}
static int jpEdge(int x, int y, int z, int ice) {   /* 기둥 끝이 바탕 돌이나 용암인지 */
    int b = jpAt(x, y, z); if (b == B_LAVA) return 1; if (b != B_SOLID) return 0; int i = jpI(x, y, z), v = i < 0 ? 0 : jpB[i]; if (v & 8) return 1;
    for (int g = 0; g < jdGeoN; g++) if (jgAt(&jdGeo[g], x, y, z)) return 0;
    if (v) return 0; b = blockBiome(x, y, z); if (b == sulfur_caves) return !jpBand(x, y, z); return ice || b != ice_caves || !iceBand2(x, y, z);
}
static void jpSpeleo(int cx, int cz, uint64_t pop, int ice) {
    Xoroshiro r; xSetSeed(&r, pop + 20000 + (ice || G.mc < MC_26_4 ? 3 : 4)); int c = ice ? xNextIntJ(&r, 17) + 48 : xNextIntJ(&r, 39) + 10, want = ice ? ice_caves : dripstone_caves;
    while (c-- > 0) {
        int x = cx * 16 + xNextIntJ(&r, 16), z = cz * 16 + xNextIntJ(&r, 16), y = xNextIntJ(&r, 321) - 64, b = jpAt(x, y, z);
        if ((b != B_AIR && b != B_WATER) || blockBiome(x, y, z) != want) continue;
        int up = y, dn = y; for (int i = 1; i < 30 && (b = jpAt(x, up, z), b == B_AIR || b == B_WATER); i++) up++;
        for (int i = 1; i < 30 && (b = jpAt(x, dn, z), b == B_AIR || b == B_WATER); i++) dn--;
        if (!jpEdge(x, up, z, ice) || !jpEdge(x, dn, z, ice)) continue; int H = up - dn - 1; if (H < 4) continue;
        int m = (int)(H * 0.33f); m = m < 3 ? 3 : m > 16 ? 16 : m; int rad = xNextIntJ(&r, m - 3 + 1) + 3; JpS A = { x, up - 1, z, 0, rad }, B = { x, dn + 1, z, 1, rad };
        A.bl = xNextFloat(&r) * (0.9f - 0.3f) + 0.3f; A.sc = xNextFloat(&r) * (2.0f - 0.4f) + 0.4f; B.bl = xNextFloat(&r) * (1.0f - 0.4f) + 0.4f; B.sc = xNextFloat(&r) * (2.0f - 0.4f) + 0.4f;
        jpW = rad >= 4 && A.bl >= 0.6f && B.bl >= 0.6f;
        if (jpW) { jpWY = y; jpWM = 16 - rad; float sp = xNextFloat(&r) * 0.3f, di = xNextFloat(&r) * (float)M_PI; jpWX = mthCos(di) * sp; jpWZ = mthSin(di) * sp; }
        int a = jpBack(&A), d = jpBack(&B); if (a) jpGrow(&A, &r); if (d) jpGrow(&B, &r); jpW = 0;
    }
}
/* ---- 유황 웅덩이 (count 256, LakeFeature) ---- */
static int jpScanUp(int x, int *y, int z, int n) { for (int i = 0; i < n; i++) { if (jpAt(x, *y, z) == B_AIR) return 1; if (++*y > 319) return 0; } return jpAt(x, *y, z) == B_AIR; }
static void jpPool(Xoroshiro *r, int ox, int oy, int oz) {
    if (oy <= -60) return; ox -= 8; oy -= 4; oz -= 8; static uint8_t a[2048], e[2048]; memset(a, 0, sizeof a);
    int n = xNextIntJ(r, 4) + 4;
    for (int q = 0; q < n; q++) { double d0 = xNextDoubleJ(r) * 6 + 3, d1 = xNextDoubleJ(r) * 4 + 2, d2 = xNextDoubleJ(r) * 6 + 3, d3 = xNextDoubleJ(r) * (16 - d0 - 2) + 1 + d0 / 2, d4 = xNextDoubleJ(r) * (8 - d1 - 4) + 2 + d1 / 2, d5 = xNextDoubleJ(r) * (16 - d2 - 2) + 1 + d2 / 2;
        for (int i = 1; i < 15; i++) for (int k = 1; k < 15; k++) for (int y = 1; y < 7; y++) { double u = (i - d3) / (d0 / 2), v = (y - d4) / (d1 / 2), w = (k - d5) / (d2 / 2); if (u * u + v * v + w * w < 1) a[(i * 16 + k) * 8 + y] = 1; } }
    for (int i = 0; i < 16; i++) for (int k = 0; k < 16; k++) for (int y = 0; y < 8; y++) { int c = (i * 16 + k) * 8 + y;
        e[c] = !a[c] && ((i < 15 && a[c + 128]) || (i && a[c - 128]) || (k < 15 && a[c + 8]) || (k && a[c - 8]) || (y < 7 && a[c + 1]) || (y && a[c - 1])); if (!e[c]) continue;
        int b = jpAt(ox + i, oy + y, oz + k); if (y >= 4 ? b == B_WATER || b == B_LAVA : b != B_SOLID && b != B_WATER) return; }
    for (int c = 0; c < 2048; c++) if (a[c]) jpPut(ox + (c >> 7), oy + (c & 7), oz + (c >> 3 & 15), (c & 7) >= 4 ? 2 : 3);
    for (int c = 0; c < 2048; c++) if (e[c] && ((c & 7) < 4 || xNextIntJ(r, 2))) { int x = ox + (c >> 7), y = oy + (c & 7), z = oz + (c >> 3 & 15); if (jpAt(x, y, z) == B_SOLID && y > -60) jpPut(x, y, z, 5); }
}
static void jpPools(int cx, int cz, uint64_t pop) {
    Xoroshiro r; xSetSeed(&r, pop + 10000 + 3);
    for (int c = 0; c < 256; c++) { int x = cx * 16 + xNextIntJ(&r, 16), z = cz * 16 + xNextIntJ(&r, 16), y = xNextIntJ(&r, 321) - 64;
        if (y > 200 || jpAt(x, y, z) != B_SOLID || !jpScanUp(x, &y, z, 32)) continue; y--; if (!jpSulfur(x, y, z) || blockBiome(x, y, z) != sulfur_caves) continue; jpPool(&r, x, y, z); }
}
/* ---- 유황 샘 (RootSystemFeature + 템플릿) ---- */
static int jpTri(Xoroshiro *r, int n) { int a = xNextIntJ(r, n + 1); return a - xNextIntJ(r, n + 1); }
static void jpSpring(Xoroshiro *r, int x, int y0, int z) {
    if (jpAt(x, y0, z) != B_AIR) return; int surf = joTop(x, z, 1) + 1;
    for (int q = 0, y = y0 + 1; q < 184; q++, y++) {
        if (surf < y) return; if (jpAt(x, y, z) != B_AIR) continue; int ok = 1;
        for (int i = 1; i <= 5 && ok; i++) ok = jpAt(x, y + i, z) == B_AIR;
        static const int DX[4] = { 0, -8, 0, 8 }, DZ[4] = { 8, 0, -8, 0 };
        for (int i = 0; i < 4 && ok; i++) ok = jpAt(x + DX[i], y - 2, z + DZ[i]) != B_AIR && jpAt(x + DX[i], y + 2, z + DZ[i]) == B_AIR;
        if (!ok) continue; if (jpAt(x, y - 1, z) != B_SOLID) return;
        int w = xNextIntJ(r, 315), k = w < 200 ? 0 : w < 290 ? 1 : w < 310 ? 2 : 3, any = 0; static const int CN[4] = { 64, 80, 96, 128 }, T0[4] = { 0, 4, 7, 9 }, TN_[4] = { 4, 3, 2, 1 };
        for (int c = 0; c < CN[k]; c++) { int a = x + jpTri(r, 7 + k), b = y + jpTri(r, 3), d = z + jpTri(r, 7 + k), i = 0; for (; i < 4; i++) { if (jpAt(a, b, d) == B_SOLID) break; b--; } if (jpAt(a, b, d) == B_SOLID) { any = 1; jpPut(a, b, d, 1); } }
        if (!any) continue;
        int t = T0[k] + xNextIntJ(r, TN_[k]), ro = xNextIntJ(r, 4); xNextIntJ(r, 1); const uint8_t *s = jpSZ[t], *v = jpSV[t]; int hx = s[0] / 2, hz = s[2] / 2, px = x, pz = z;
        #define JR(a, b, X, Z) switch (ro) { case 1: X += -(b); Z += (a); break; case 2: X += -(a); Z += -(b); break; case 3: X += (b); Z += -(a); break; default: X += (a); Z += (b); }
        JR(-hx, -hz, px, pz)
        for (int h = 0; h < s[1]; h++) for (int c = 0; c < s[2]; c++) for (int a = 0; a < s[0]; a++) { int i = (h * s[2] + c) * s[0] + a, m = v[i >> 2] >> (i & 3) * 2 & 3; if (!m) continue; int X = px, Z = pz; JR(a, c, X, Z) jpPut(X, y - 7 + h, Z, m); }
        for (int h = y0; h < y0 + q; h++) for (int i = 0; i < 20; i++) { int a = xNextIntJ(r, 3); a -= xNextIntJ(r, 3); int c = xNextIntJ(r, 3); c -= xNextIntJ(r, 3); if (jpAt(x + a, h, z + c) == B_SOLID) jpPut(x + a, h, z + c, 5); }
        for (int i = 0; i < 6; i++) xNextIntJ(r, 1);
        if (jpAt(x, y0, z) == B_AIR && jpAt(x, y0 + 1, z) == B_SOLID) jpPut(x, y0, z, 5);
        return;
    }
}
static void jpSprings(int cx, int cz, uint64_t pop) {
    Xoroshiro r; xSetSeed(&r, pop + 10000 + 2); int c = xNextIntJ(&r, 2) + 1;
    while (c-- > 0) { int x = cx * 16 + xNextIntJ(&r, 16), z = cz * 16 + xNextIntJ(&r, 16), y = xNextIntJ(&r, 321) - 64, ok = 0;
        if (jpAt(x, y, z) != B_AIR) continue; for (int i = 0; i < 12; i++) { if (++y > 319) break; int b = jpAt(x, y, z); if (b == B_SOLID) { ok = 1; break; } if (b != B_AIR) break; }
        if (!ok || blockBiome(x, y - 1, z) != sulfur_caves) continue; jpSpring(&r, x, y - 1, z); }
}
/* 청크 하나: 용암 호수(jdLakes)와 정동(jdGeo)을 구한 뒤에 부름 */
static void jpChunk(int cx, int cz) {
    while (jpN) jpB[jpT[--jpN]] = 0;
    jpX = cx * 16 - 16; jpZ = cz * 16 - 16; jpGeoOn = 0; jpStep = 0; if (G.mc < MC_26_3) return; int m = jpNear(cx, cz); if (!m) return;
    uint64_t pop = getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16);
    if (m & 4) { jpSprings(cx, cz, pop); jpPools(cx, cz, pop); }
    jpGeoOn = 1; jpStep = 1; if (m & 2) jpSpeleo(cx, cz, pop, 1); if (m & 1) jpSpeleo(cx, cz, pop, 0);
}
