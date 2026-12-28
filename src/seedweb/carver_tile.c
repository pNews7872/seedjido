/* 카버 동굴·협곡을 타일 단위로 한 번에 파기 (xpple/cubiomes carver.c를 바탕으로, 청크 대신 타일 경계를 쓰도록 바꿈)
 * 게임은 대상 청크마다 주변 ±8청크의 카버를 다시 돌리면서, 남은 걸음으로 그 청크에 못 닿는 걸음이 한 번이라도 나오면(canReach) 그 청크는 거기서 그만둠.
 * 곧게 뻗은 굴은 끝 청크가 이 검사에 걸려 안 파임. 그래서 한 번만 걷되, 칸을 팔 때 그 청크가 앞의 걸음을 모두 통과했는지 봄 (reachC, 2026-12-24) */
#include "../xcub/carver.h"
#include "../xcub/rng.h"
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <stdlib.h>
#define CPI 3.14159265358979323846

static int TX0, TZ0, TS, SLICEY; /* SLICEY != NOSLICE 이면 그 높이만 2D로 기록 */
#define NOSLICE (-99999)
/* 게임의 사인은 65,536칸 표에서 꺼낸 float 값. 26.4 자바는 이것까지 같게 (동굴 가장자리가 드물게 한 칸 달라짐, 2026-12-27) */
static float SINT[65536]; static int sinOn = 0, sinTab = 0;
static void sinInit(void) { if (sinOn) return; for (int i = 0; i < 65536; i++) SINT[i] = (float)sin(i / 10430.378350470453); SINT[0] = 0; sinOn = 1; }
float mth_sin(double v) { if (!sinOn) sinInit(); return v >= 0 ? SINT[(int)((long long)(v * 10430.378350470453 + 0.5) & 65535)] : -SINT[(int)((long long)(-v * 10430.378350470453 + 0.5) & 65535)]; }
float mth_cos(double v) { if (!sinOn) sinInit(); return SINT[(int)((long long)(fabs(v) * 10430.378350470453 + 16384.0 + 0.5) & 65535)]; }
/* 자바 26.3: 같은 표를 쓰지만 반올림하지 않고 버림 (서버 코드의 Mth.sin, 2026-12-28) */
float mth_sin3(double v) { if (!sinOn) sinInit(); return SINT[(int)((long long)(v * 10430.378350470453) & 65535)]; }
float mth_cos3(double v) { if (!sinOn) sinInit(); return SINT[(int)((long long)(v * 10430.378350470453 + 16384.0) & 65535)]; }
static inline double SN(double v) { return sinTab == 2 ? mth_sin3(v) : sinTab ? mth_sin(v) : sin(v); }
static inline double CS(double v) { return sinTab == 2 ? mth_cos3(v) : sinTab ? mth_cos(v) : cos(v); }
/* 게임은 float끼리 곱한 뒤 double에 더함 */
static inline double FM(double a, double b) { return sinTab ? (double)((float)a * (float)b) : a * b; }
static uint8_t *TM;
static inline void tset(int x, int y, int z) {
    long i;
    if (SLICEY != NOSLICE) { if (y != SLICEY) return; i = (long)(z - TZ0) * TS + (x - TX0); }
    else i = ((long)(y + 64) * TS + (z - TZ0)) * TS + (x - TX0);
    TM[i >> 3] |= (uint8_t)(1 << (i & 7));
}
static int reachT(double x, double z, int bi, int bc, float w) {
    double f = fabs(x - (TX0 + TS / 2.0)) - TS / 2.0, g = fabs(z - (TZ0 + TS / 2.0)) - TS / 2.0;
    if (f < 0) f = 0; if (g < 0) g = 0;
    double h = bc - bi, i = w + 2.0F + 16.0F;
    return f * f + g * g - h * h <= i * i;
}
/* 굴 하나의 지나온 걸음. 갈라진 굴은 부모가 갈라질 때까지 살아 있던 청크만 이어받음 */
typedef struct Walk { struct Walk *up; int n; float w; double x[256], z[256]; int rem[256]; int mk[32], mn[32]; uint8_t dead[32]; } Walk;
static Walk *WK;   /* 지금 파는 굴. NULL이면 검사 없음 (방) */
static void wkInit(Walk *k, Walk *up, float w) { k->up = up; k->n = 0; k->w = w; for (int i = 0; i < 32; i++) k->mk[i] = 1 << 30; }
static int reachC(Walk *k, int cx, int cz) {
    int id = (cx & 0x7fff) << 15 | (cz & 0x7fff), h = (cx * 5 + cz * 11) & 31;
    if (k->mk[h] != id) { k->mk[h] = id; k->mn[h] = 0; k->dead[h] = k->up && !reachC(k->up, cx, cz); }
    if (k->dead[h]) return 0;
    double mx = cx * 16 + 8, mz = cz * 16 + 8, i = k->w + 2.0F + 16.0F;
    for (int q = k->mn[h]; q < k->n; q++) { double f = k->x[q] - mx, g = k->z[q] - mz, b = k->rem[q]; if (f * f + g * g - b * b > i * i) { k->dead[h] = 1; return 0; } }
    k->mn[h] = k->n; return 1;
}
static inline void wkStep(Walk *k, double x, double z, int rem) { if (k->n < 256) { k->x[k->n] = x; k->z[k->n] = z; k->rem[k->n++] = rem; } }
typedef int (*SkipFn)(double, double, double, int, int, void *);
static int skipCanyon(double rx, double ry, double rz, int y, int minY, void *wf) {
    return (rx * rx + rz * rz) * ((float *)wf)[y - minY - 1] + ry * ry / 6.0 >= 1.0;
}
static int skipCave(double rx, double ry, double rz, int a, int b, void *minRel) {
    (void)a; (void)b;
    return ry <= *(double *)minRel ? 1 : rx * rx + ry * ry + rz * rz >= 1.0;
}
static void ellipsoid(double x, double y, double z, double hr, double vr, int minYw, int hw, SkipFn skip, void *arg) {
    if (x + hr < TX0 - 2 || x - hr > TX0 + TS + 1 || z + hr < TZ0 - 2 || z - hr > TZ0 + TS + 1) return;
    int minX = (int)floor(x - hr) - 1, maxX = (int)floor(x + hr), minZ = (int)floor(z - hr) - 1, maxZ = (int)floor(z + hr);
    if (minX < TX0) minX = TX0; if (maxX > TX0 + TS - 1) maxX = TX0 + TS - 1;
    if (minZ < TZ0) minZ = TZ0; if (maxZ > TZ0 + TS - 1) maxZ = TZ0 + TS - 1;
    int minY = (int)floor(y - vr) - 1; if (minY < minYw + 1) minY = minYw + 1;
    int maxY = (int)floor(y + vr) + 1; if (maxY > minYw + hw - 1) maxY = minYw + hw - 1;
    if (SLICEY != NOSLICE && (SLICEY > maxY || SLICEY <= minY)) return;
    int lc = 1 << 30, lok = 1;
    for (int ax = minX; ax <= maxX; ax++) {
        double rx = (ax + 0.5 - x) / hr;
        for (int az = minZ; az <= maxZ; az++) {
            double rz = (az + 0.5 - z) / hr;
            if (rx * rx + rz * rz >= 1.0) continue;
            if (WK) { int c = (ax >> 4) * 65536 + (az >> 4); if (c != lc) { lc = c; lok = reachC(WK, ax >> 4, az >> 4); } if (!lok) continue; }
            int y0 = maxY, y1 = minY;
            if (SLICEY != NOSLICE) { y0 = SLICEY; y1 = SLICEY - 1; }
            for (int ay = y0; ay > y1; ay--) {
                double ry = (ay - 0.5 - y) / vr;
                if (skip(rx, ry, rz, ay, minYw, arg)) continue;
                tset(ax, ay, az);
            }
        }
    }
}
/* ---- canyon ---- */
static void widthFactors(uint64_t *rnd, int h, float wf[], CanyonCarverConfig c) {
    float f; { float a = nextFloat(rnd), b = nextFloat(rnd); f = 1.0F + a * b; wf[0] = f * f; }
    for (int j = 1; j < h; j++) { if (nextInt(rnd, c.widthSmoothness) == 0) { float a = nextFloat(rnd), b = nextFloat(rnd); f = 1.0F + a * b; } wf[j] = f * f; }
}
static double vRad(CanyonCarverConfig c, uint64_t *rnd, double vr, float bc, float cb) {
    float f = 1.0F - fabs(0.5F - cb / bc) * 2.0F;
    float g = c.verticalRadiusDefaultFactor + c.verticalRadiusCenterFactor * f;
    return g * vr * nextFloatBetween(rnd, 0.75F, 1.0F);
}
static void canyonInner(CanyonCarverConfig c, int mc, uint64_t *rnd, int ocx, int ocz) {
    int range = (c.range * 2 - 1) * 16;
    double x = (ocx << 4) + nextInt(rnd, 16);
    double y = c.y(rnd, c.minY, c.maxY, c.innerY);
    double z = (ocz << 4) + nextInt(rnd, 16);
    float yaw = nextFloat(rnd) * (float)(CPI * 2);
    float pitch = c.verticalRotation(rnd, c.minVerRot, c.maxVerRot);
    double hvr = c.yScale;
    float th = c.thickness(rnd, c.minThickness, c.maxThickness, c.plateauThickness);
    int bc = (int)(range * c.distanceFactor(rnd, c.minDistance, c.maxDistance));
    uint64_t seed = nextLong(rnd); setSeed(rnd, seed);
    const int minYw = -64, hw = 384;
    float wf[384]; widthFactors(rnd, hw, wf, c);
    float f = 0, g = 0;
    static Walk wk; wkInit(&wk, 0, th); WK = &wk;
    for (int bi = 0; bi < bc; bi++) {
        double hr = 1.5 + FM(SN(bi * (float)CPI / bc), th);
        double vr = hr * hvr;
        hr *= c.horizontalRadiusFactor(rnd, c.minHorRadius, c.maxHorRadius);
        vr = vRad(c, rnd, vr, bc, bi);
        float h = CS(pitch), j = SN(pitch);
        x += FM(CS(yaw), h); y += j; z += FM(SN(yaw), h);
        pitch *= 0.7F; pitch += g * 0.05F; yaw += f * 0.05F; g *= 0.8F; f *= 0.5F;
        float f1 = nextFloat(rnd), f2 = nextFloat(rnd), f3 = nextFloat(rnd); g += (f1 - f2) * f3 * 2.0F;
        float f4 = nextFloat(rnd), f5 = nextFloat(rnd), f6 = nextFloat(rnd); f += (f4 - f5) * f6 * 4.0F;
        if (nextInt(rnd, 4) == 0) continue;
        if (!reachT(x, z, bi, bc, th)) break;
        wkStep(&wk, x, z, bc - bi);
        ellipsoid(x, y, z, hr, vr, minYw, hw, skipCanyon, wf);
    }
    WK = 0;
    (void)mc;
}
/* ---- cave ---- */
static Walk twk[4];   /* 갈라진 굴은 폭이 1 이하라 다시 갈라지지 않음: 깊이 2면 충분 */
static void tunnel(CaveCarverConfig c, int dep, uint64_t seed, double x, double y, double z, double hrm, double vrm, float th, float yaw, float pitch, int bi0, int bc, double hvr, double floorLevel) {
    uint64_t rnd; setSeed(&rnd, seed);
    int i = nextInt(&rnd, bc / 2) + bc / 4;
    int bl = nextInt(&rnd, 6) == 0;
    Walk *wk = &twk[dep]; wkInit(wk, dep ? &twk[dep - 1] : 0, th);
    float f = 0, g = 0;
    for (int j = bi0; j < bc; j++) {
        double d = 1.5 + FM(SN((float)CPI * j / bc), th), e = d * hvr;
        float h = CS(pitch);
        x += FM(CS(yaw), h); y += SN(pitch); z += FM(SN(yaw), h);
        pitch *= bl ? 0.92F : 0.7F; pitch += g * 0.1F; yaw += f * 0.1F; g *= 0.9F; f *= 0.75F;
        float f1 = nextFloat(&rnd), f2 = nextFloat(&rnd), f3 = nextFloat(&rnd); g += (f1 - f2) * f3 * 2.0F;
        float f4 = nextFloat(&rnd), f5 = nextFloat(&rnd), f6 = nextFloat(&rnd); f += (f4 - f5) * f6 * 4.0F;
        if (j == i && th > 1.0F) {
            uint64_t s1 = nextLong(&rnd); float t1 = nextFloat(&rnd);
            tunnel(c, dep + 1, s1, x, y, z, hrm, vrm, t1 * 0.5F + 0.5F, yaw - (float)(CPI / 2), pitch / 3.0F, j, bc, 1.0, floorLevel);
            uint64_t s2 = nextLong(&rnd); float t2 = nextFloat(&rnd);
            tunnel(c, dep + 1, s2, x, y, z, hrm, vrm, t2 * 0.5F + 0.5F, yaw + (float)(CPI / 2), pitch / 3.0F, j, bc, 1.0, floorLevel);
            return;
        }
        if (nextInt(&rnd, 4) == 0) continue;
        if (!reachT(x, z, j, bc, th)) return;
        wkStep(wk, x, z, bc - j); WK = wk;
        ellipsoid(x, y, z, d * hrm, e * vrm, -64, 384, skipCave, &floorLevel); WK = 0;
    }
}
static void caveInner(CaveCarverConfig c, uint64_t *rnd, int cx, int cz) {
    int range = (c.range * 2 - 1) << 4;
    int r1 = nextInt(rnd, c.caveBound), r2 = nextInt(rnd, r1 + 1), n = nextInt(rnd, r2 + 1);
    for (int k = 0; k < n; k++) {
        double x = (cx << 4) + nextInt(rnd, 16);
        double y = c.y(rnd, c.minY, c.maxY, c.innerY);
        double z = (cz << 4) + nextInt(rnd, 16);
        double hrm = c.horizontalRadiusMultiplier(rnd, c.minHorRadius, c.maxHorRadius);
        double vrm = c.verticalRadiusMultiplier(rnd, c.minVerRadius, c.maxVerRadius);
        double fl = c.floorLevel(rnd, c.minFloorLevel, c.maxFloorLevel);
        int m = 1;
        if (nextInt(rnd, 4) == 0) {
            double ys = c.yScale(rnd, c.minYScale, c.maxYScale);
            float rad = 1.0F + nextFloat(rnd) * 6.0F;
            double hr = 1.5 + sin(CPI / 2) * rad;
            ellipsoid(x + 1.0, y, z, hr, hr * ys, -64, 384, skipCave, &fl);
            m += nextInt(rnd, 4);
        }
        for (int p = 0; p < m; p++) {
            float q = nextFloat(rnd) * (float)(CPI * 2);
            float o = (nextFloat(rnd) - 0.5F) / 4.0F;
            float r = c.thickness(rnd);
            int s = range - nextInt(rnd, range / 4);
            tunnel(c, 0, nextLong(rnd), x, y, z, hrm, vrm, r, q, o, 0, s, c.tunnelYScale, fl);
        }
    }
}
extern int g_carveBedrock; static void bedrock_carve_tile(uint64_t seed64, int x0, int z0, int size);
/* 타일 [x0, x0+size) × [z0, z0+size)에 닿는 모든 카버를 판다. sliceY가 NOSLICE면 3D 비트맵 */
void carve_tile_into(uint64_t seed, int mc, int x0, int z0, int size, int sliceY, uint8_t *mask) {
    TX0 = x0; TZ0 = z0; TS = size; SLICEY = sliceY; TM = mask;
    sinTab = g_carveBedrock ? 0 : mc >= MC_26_4 ? 1 : mc >= MC_26_3 ? 2 : 0;
    long bytes = sliceY != NOSLICE ? ((long)size * size + 7) / 8 : ((long)size * size * 384 + 7) / 8;
    memset(mask, 0, bytes);
    if (g_carveBedrock) { bedrock_carve_tile(seed, x0, z0, size); return; }
    int cx0 = (x0 >> 4) - 8, cx1 = ((x0 + size - 1) >> 4) + 8, cz0 = (z0 >> 4) - 8, cz1 = ((z0 + size - 1) >> 4) + 8;
    CaveCarverConfig cc[2]; CanyonCarverConfig ky;
    getCaveCarverConfig(CAVE_CARVER, mc, -1, &cc[0]);
    getCaveCarverConfig(CAVE_EXTRA_UNDERGROUND_CARVER, mc, -1, &cc[1]);
    getCanyonCarverConfig(CANYON_CARVER, mc, &ky);
    for (int cx = cx0; cx <= cx1; cx++) for (int cz = cz0; cz <= cz1; cz++) {
        uint64_t rnd;
        for (int t = 0; t < 2; t++) if (checkCaveStart(seed, cx, cz, cc[t], &rnd)) caveInner(cc[t], &rnd, cx, cz);
        if (checkCanyonStart(seed, cx, cz, ky, &rnd)) canyonInner(ky, mc, &rnd, cx, cz);
    }
}

/* 협곡 경로: (cx,cz) 청크에서 협곡이 시작하면 경로 위 6개 점(시작~끝)과 중심 높이를 out에 넣고 길이(단계 수)를 돌려줌. out[6]은 가운데 점.
 * 게임은 4번에 한 번꼴로 걸음을 건너뛰고, 양 끝은 폭이 좁아 가운데 칸도 안 파일 때가 있음 → 가운데 칸이 실제로 파이는 걸음만 점으로 씀 (2026-12-24) */
int canyon_trace(uint64_t seed, int mc, int cx, int cz, int out[7][3], int *ymin, int *ymax) {
    sinTab = mc >= MC_26_4 ? 1 : mc >= MC_26_3 ? 2 : 0;
    CanyonCarverConfig c; getCanyonCarverConfig(CANYON_CARVER, mc, &c);
    uint64_t rnd;
    if (!checkCanyonStart(seed, cx, cz, c, &rnd)) return 0;
    int range = (c.range * 2 - 1) * 16;
    double x = (cx << 4) + nextInt(&rnd, 16);
    double y = c.y(&rnd, c.minY, c.maxY, c.innerY);
    double z = (cz << 4) + nextInt(&rnd, 16);
    float yaw = nextFloat(&rnd) * (float)(CPI * 2);
    float pitch = c.verticalRotation(&rnd, c.minVerRot, c.maxVerRot);
    float th = c.thickness(&rnd, c.minThickness, c.maxThickness, c.plateauThickness);
    int bc = (int)(range * c.distanceFactor(&rnd, c.minDistance, c.maxDistance));
    uint64_t s2 = nextLong(&rnd); setSeed(&rnd, s2);
    float wf[384]; widthFactors(&rnd, 384, wf, c);
    float f = 0, g = 0;
    static int st[256][3]; static uint8_t good[256]; int ns = 0; static Walk wk; wkInit(&wk, 0, th); *ymin = 999; *ymax = -999;
    for (int bi = 0; bi < bc; bi++) {
        double hr = 1.5 + FM(SN(bi * (float)CPI / bc), th);
        double vr = hr * c.yScale;
        hr *= c.horizontalRadiusFactor(&rnd, c.minHorRadius, c.maxHorRadius);
        vr = vRad(c, &rnd, vr, bc, bi);
        float h = CS(pitch), j = SN(pitch);
        x += FM(CS(yaw), h); y += j; z += FM(SN(yaw), h);
        pitch *= 0.7F; pitch += g * 0.05F; yaw += f * 0.05F; g *= 0.8F; f *= 0.5F;
        float f1 = nextFloat(&rnd), f2 = nextFloat(&rnd), f3 = nextFloat(&rnd); g += (f1 - f2) * f3 * 2.0F;
        float f4 = nextFloat(&rnd), f5 = nextFloat(&rnd), f6 = nextFloat(&rnd); f += (f4 - f5) * f6 * 4.0F;
        int skip = nextInt(&rnd, 4) == 0;
        if (!skip) { int lo = (int)floor(y - vr), hi = (int)floor(y + vr); if (lo < *ymin) *ymin = lo; if (hi > *ymax) *ymax = hi; }
if (!skip) wkStep(&wk, x, z, bc - bi);
        if (ns < 256) {
            int px = (int)floor(x), py = (int)floor(y), pz = (int)floor(z), n = 0; double rx = (px + 0.5 - x) / hr, rz = (pz + 0.5 - z) / hr;
            if (!skip && rx * rx + rz * rz < 1) for (int ay = py + 1; ay <= py + 4; ay++) n += ay > -63 && ay < 319 && !skipCanyon(rx, (ay - 0.5 - y) / vr, rz, ay, -64, wf);
            st[ns][0] = px; st[ns][1] = py; st[ns][2] = pz; good[ns++] = n >= 2 && reachC(&wk, px >> 4, pz >> 4);
        }
    }
    for (int k = 0; k < 7; k++) {   /* 목표 걸음에서 가장 가까운, 실제로 파이는 걸음 */
        int g = k == 6 ? (ns - 1) / 2 : (ns - 1) * k / 5, b = g;
        for (int d = 0; d < ns; d++) { if (g + d < ns && good[g + d]) { b = g + d; break; } if (g - d >= 0 && good[g - d]) { b = g - d; break; } }
        memcpy(out[k], st[b], sizeof out[k]);
    }
    return bc;
}

/* ===================== 베드락 카버 (동굴 2종 + 협곡) =====================
 * 베드락 전용 서버의 동굴·협곡 순서를 참고해 새로 씀. 시드 MT로 홀수 곱수 a,b를 뽑고,
 * 출발 청크마다 MT(시드 ^ (a·sx + b·sz)). 높이는 내부 좌표(0 = Y-64) */
int g_carveBedrock = 0;
typedef struct { uint32_t s[624]; int i; } CMT;
static void cmtSeed(CMT *m, uint32_t s) { m->s[0] = s; for (int i = 1; i < 624; i++) m->s[i] = 1812433253u * (m->s[i - 1] ^ (m->s[i - 1] >> 30)) + (uint32_t)i; m->i = 624; }
static uint32_t cmtNext(CMT *m) {
    if (m->i >= 624) { for (int k = 0; k < 624; k++) { uint32_t y = (m->s[k] & 0x80000000u) | (m->s[(k + 1) % 624] & 0x7fffffffu); m->s[k] = m->s[(k + 397) % 624] ^ (y >> 1) ^ ((y & 1) ? 0x9908b0dfu : 0); } m->i = 0; }
    uint32_t y = m->s[m->i++]; y ^= y >> 11; y ^= (y << 7) & 0x9d2c5680u; y ^= (y << 15) & 0xefc60000u; y ^= y >> 18; return y;
}
/* MT의 처음 n개(200개까지)만: 씨앗 배열을 397 + n칸만 채우면 됨. 대부분 첫 값 몇 개로 탈락하는 자리에서 전체를 만드는 것보다 몇 배 빠름 */
void mtPeek(uint32_t seed, int n, uint32_t *out) {
    uint32_t s[600]; s[0] = seed; for (int i = 1; i < 398 + n; i++) s[i] = 1812433253u * (s[i - 1] ^ (s[i - 1] >> 30)) + (uint32_t)i;
    for (int k = 0; k < n; k++) { uint32_t y = (s[k] & 0x80000000u) | (s[k + 1] & 0x7fffffffu); y = s[k + 397] ^ (y >> 1) ^ ((y & 1) ? 0x9908b0dfu : 0);
        y ^= y >> 11; y ^= (y << 7) & 0x9d2c5680u; y ^= (y << 15) & 0xefc60000u; out[k] = y ^ (y >> 18); }
}
static inline int cmtInt(CMT *m, int n) { return n <= 0 ? 0 : (int)(cmtNext(m) % (uint32_t)n); }
static inline float cmtF(CMT *m) { return (float)((double)cmtNext(m) * 2.3283064365386963e-10); }
#define PI32 3.14159265f
static inline float s32(float v) { return (float)sin((double)v); }
static inline float c32(float v) { return (float)cos((double)v); }
typedef struct { float x, y, z, hr, vr, hm, vm, fl; int step, len; float th; } BNode;
static BNode *bnodes; static int bnN, bnCap;
static void bnPush(BNode n) { if (bnN >= bnCap) { bnCap = bnCap ? bnCap * 2 : 4096; bnodes = realloc(bnodes, sizeof(BNode) * bnCap); } bnodes[bnN++] = n; }
static int bcvHeight; static const float WIDTH0 = 0;
static float lerpD(CMT *r, float a, float b) { return a == b ? a : a + (b - a) * cmtF(r); }
static void bTunnel(CMT *parent, float x, float y, float z, float th, float yaw, float pitch, float ys, int startStep, int length, float hm, float vm, float fl) {
    CMT *m = malloc(sizeof(CMT)); cmtSeed(m, cmtNext(parent) >> 1);
    int split = 0, l = length;
    if (length <= 0) l = (int)(112 - cmtNext(m) % 28); else if (length == 1) l = 1;
    if (length != 1) split = (int)(cmtNext(m) % (uint32_t)(l >> 1));
    float damp = (cmtNext(m) % 6 == 0) ? 0.92f : 0.7f;
    if (l <= startStep) { free(m); return; }
    split += l >> 2;
    float pm = 0, ym = 0;
    for (int i = startStep; i < l; i++) {
        float s = s32((float)i * PI32 / (float)l), cp = c32(pitch), sp = s32(pitch);
        x += c32(yaw) * cp; y += sp; z += s32(yaw) * cp;
        pitch *= damp;
        float u1 = cmtF(m), u2 = cmtF(m), u3 = cmtF(m), u4 = cmtF(m), u5 = cmtF(m), u6 = cmtF(m);
        float radius = s * (WIDTH0 + th) + 1.5f;
        pitch += pm * 0.1f; yaw += ym * 0.1f;
        float ap = (u3 * (u1 - u2)) * 2, ay = (u6 * (u4 - u5)) * 4;
        if (th > 1 && split == i) {
            float t = (float)((double)(float)((double)cmtNext(m) * 2.3283064365386963e-10 * 0.5) + 0.5);
            bTunnel(m, x, y, z, t, yaw + -1.5707964f, pitch / 3, 1, split, l, hm, vm, fl);
            t = (float)((double)(float)((double)cmtNext(m) * 2.3283064365386963e-10 * 0.5) + 0.5);
            bTunnel(m, x, y, z, t, yaw + 1.5707964f, pitch / 3, 1, split, l, hm, vm, fl);
            free(m); return;
        }
        if (cmtNext(m) % 4 != 0) bnPush((BNode){x, y, z, radius, ys * radius, hm, vm, fl, i, l, th});
        pm = pm * 0.9f + ap; ym = ym * 0.75f + ay;
    }
    free(m);
}
static void bCaveStart(CMT *r, int sx, int sz, int skipChance, int height) {
    int n = cmtInt(r, cmtInt(r, cmtInt(r, 40) + 1) + 1);
    int skip = cmtInt(r, skipChance);
    if (!(n > 0 && skip == 0)) return;
    for (int k = 0; k < n; k++) {
        float z = (float)(16 * sz + cmtInt(r, 16)), y = (float)(cmtInt(r, height) + 8), x = (float)(16 * sx + cmtInt(r, 16));
        float hm = lerpD(r, 0.7f, 1.4f), vm = lerpD(r, 0.8f, 1.3f), fl = lerpD(r, -1, -0.4f);
        int tunnels = 1;
        if (cmtInt(r, 4) == 0) {   /* 큰 방 */
            float f = cmtF(r); CMT mm; cmtSeed(&mm, cmtNext(r) >> 1);
            float th = f * 6 + 1, ysc = 0.1f + (0.9f - 0.1f) * cmtF(&mm);
            int l = (int)(112 - cmtNext(&mm) % 28);
            float s = s32(((float)(l >> 1) * PI32) / (float)l), rad = s * (WIDTH0 + th) + 1.5f;
            bnPush((BNode){x, y, z, rad * hm, ysc * rad * vm, hm, vm, fl, l >> 1, l, th});
            tunnels = cmtInt(r, 4) + 1;
        }
        for (int t = 0; t < tunnels; t++) {
            float f = cmtF(r), yaw = f * PI32 + f * PI32, g = cmtF(r), pitch = ((g + -0.5f) + (g + -0.5f)) * 0.125f;
            float a = cmtF(r), th = (a + a) + cmtF(r);
            if (cmtInt(r, 10) == 0) { float b = cmtF(r), c = cmtF(r); th = th * ((c * b) * 3 + 1); }
            int length = 112 - cmtInt(r, 28);
            bTunnel(r, x, y, z, th, yaw, pitch, 1, 0, length, hm, vm, fl);
        }
    }
}
/* 내부 좌표 ly 블록을 타일 마스크에 기록 (세계 Y = ly - 64) */
static inline void bset(int wx, int ly, int wz) { int y = ly - 64; if (y < -64 || y > 319) return; if (wx < TX0 || wx >= TX0 + TS || wz < TZ0 || wz >= TZ0 + TS) return; tset(wx, y, wz); }
static void bCarveNode(int cx, int cz, const BNode *n) {
    int bx = 16 * cx, bz = 16 * cz;
    int minX = (int)floorf(n->x - n->hr) - bx - 1; if (minX < 0) minX = 0;
    int maxX = (int)floorf(n->x + n->hr) - bx; if (maxX > 15) maxX = 15; maxX += 1;
    int minZ = (int)floorf(n->z - n->hr) - bz - 1; if (minZ < 0) minZ = 0;
    int maxZ = (int)floorf(n->z + n->hr) - bz; if (maxZ > 15) maxZ = 15; maxZ += 1;
    int top = 318 < bcvHeight ? 318 : bcvHeight, yHi = (int)floorf(n->vr + n->y), maxY = top;
    if (!(top <= yHi)) maxY = (yHi > 0 ? yHi : 0) + 1;
    int yLo = (int)floorf(n->y - n->vr) - 1, minY = yLo >= 2 ? yLo : 1; if (yLo > maxY) minY = maxY;
    for (int x = minX; x < maxX; x++) {
        float ex = (((float)(x + bx) + 0.5f) - n->x) / n->hr, ex2 = ex * ex;
        for (int z = minZ; z < maxZ; z++) {
            float ez = (((float)(z + bz) + 0.5f) - n->z) / n->hr, ez2 = ez * ez;
            if (!(ex2 + ez2 < 1)) continue;
            for (int y = maxY; y > minY; y--) {
                float ey = (((float)(y - 1) + 0.5f) - n->y) / n->vr;
                if (n->fl >= ey || (ey * ey + ex2) + ez2 >= 1) continue;
                bset(bx + x, y, bz + z);
            }
        }
    }
}
static void bCanyonWalk(int cx, int cz, float cX, float cZ, uint32_t seed, float x, float y, float z, float yaw, float pitch, float width, float ysc) {
    CMT t, t2; cmtSeed(&t, seed); cmtSeed(&t2, seed);
    int l = (int)(120 - cmtNext(&t) % 30);
    float rs[320]; float f = cmtF(&t), g = cmtF(&t) * f + 1; rs[0] = g * g;
    for (int m = 1; m < 128; m++) { if (cmtInt(&t, 3) == 0) { float ff = cmtF(&t); g = cmtF(&t) * ff + 1; } rs[m] = g * g; }
    for (int m = 128; m < 320; m++) { if (cmtInt(&t2, 3) == 0) { float ff = cmtF(&t2); g = cmtF(&t2) * ff + 1; } rs[m] = g * g; }
    float reach = (width + 2) + 16, reach2 = reach * reach, fl = (float)l, ym = 0, pm = 0; int rem = l;
    for (int step = 1;; step++) {
        float radius = s32(((float)(step - 1) * PI32) / fl) * width + 1.5f;
        uint32_t hrD = cmtNext(&t), vrD = cmtNext(&t);
        float cp = c32(pitch), sp = s32(pitch);
        x += c32(yaw) * cp; y += sp; z += s32(yaw) * cp;
        pitch *= 0.7f;
        float dYaw = ym * 0.5f, dPitch = pm * 0.8f;
        float u1 = cmtF(&t), u2 = cmtF(&t), u3 = cmtF(&t), u4 = cmtF(&t), u5 = cmtF(&t), u6 = cmtF(&t);
        float aYaw = (u6 * (u4 - u5)) * 4, aPitch = (u3 * (u1 - u2)) * 2;
        if (cmtNext(&t) & 3) {
            float dx = x - cX, dz = z - cZ;
            if ((dx * dx + dz * dz) - (float)rem * (float)rem > reach2) return;
            float hr = ((float)((double)hrD * 2.3283064365386963e-10) * 0.25f + 0.75f) * radius;
            float vr = ((float)((double)vrD * 2.3283064365386963e-10 * 0.25) + 0.75f) * (radius * ysc);
            if (!(cX + 16 + 2 * hr < x || x < cX - 16 - 2 * hr || cZ + 16 + 2 * hr < z || z < cZ - 16 - 2 * hr)) {
                int bx = 16 * cx, bz = 16 * cz;
                int minX = (int)((float)(int)floorf(x - hr) - (float)bx + -1); if (minX < 0) minX = 0;
                int maxX = (int)((float)(int)floorf(x + hr) - (float)bx + 1); if (maxX > 16) maxX = 16;
                int yLo = (int)((float)(int)floorf(y - vr) + -1), yHi = (int)((float)(int)floorf(y + vr) + 1);
                int top = yHi >= 2 ? yHi : 1; if (312 < yHi) top = 312;
                int bottom = yLo >= 2 ? yLo : 1; if (top < yLo) bottom = top;
                int minZ = (int)((float)(int)floorf(z - hr) - (float)bz + -1); if (minZ < 0) minZ = 0;
                int maxZ = (int)((float)(int)floorf(z + hr) - (float)bz + 1); if (maxZ > 16) maxZ = 16;
                if (minX < maxX && minZ < maxZ && top > bottom)
                for (int lx = minX; lx < maxX; lx++) {
                    float ex = (((float)(lx + bx) + 0.5f) - x) / hr, ex2 = ex * ex;
                    for (int lz = minZ; lz < maxZ; lz++) {
                        float ez = (((float)(lz + bz) + 0.5f) - z) / hr, d2 = ez * ez + ex2;
                        if (!(d2 < 1)) continue;
                        for (int ly = top; ly > bottom; ly--) {
                            if (ly - 2 < 0 || ly - 2 >= 320) continue;
                            float ey = (((float)(ly - 1) + 0.5f) - y) / vr;
                            if (!(rs[ly - 2] * d2 + (ey * ey) / 6 < 1)) continue;
                            bset(bx + lx, ly, bz + lz);
                        }
                    }
                }
            }
        }
        if (step >= l) return;
        pitch += pm * 0.05f; yaw += ym * 0.05f; rem--;
        ym = aYaw + dYaw; pm = aPitch + dPitch;
    }
}
static void bedrock_carve_tile(uint64_t seed64, int x0, int z0, int size) {
    uint32_t seed = (uint32_t)seed64;
    CMT r; cmtSeed(&r, seed); int32_t a = (int32_t)(cmtNext(&r) >> 1) | 1, b = (int32_t)(cmtNext(&r) >> 1) | 1;
    int tcx0 = x0 >> 4, tcx1 = (x0 + size - 1) >> 4, tcz0 = z0 >> 4, tcz1 = (z0 + size - 1) >> 4;
    static const int SK[2] = {33, 66}, HT[2] = {236, 103};
    for (int v = 0; v < 2; v++) {
        bcvHeight = HT[v];
        for (int sx = tcx0 - 8; sx <= tcx1 + 8; sx++) for (int sz = tcz0 - 8; sz <= tcz1 + 8; sz++) {
            uint32_t cs0 = seed ^ (uint32_t)(a * sx + b * sz), pk[4]; mtPeek(cs0, 4, pk);
            if (pk[2] % (pk[1] % (pk[0] % 40 + 1) + 1) == 0 || pk[3] % (uint32_t)SK[v]) continue;   /* bCaveStart의 첫 검사와 같음 */
            bnN = 0; CMT *m = malloc(sizeof(CMT)); cmtSeed(m, cs0);
            bCaveStart(m, sx, sz, SK[v], HT[v]); free(m);
            for (int i = 0; i < bnN; i++) {
                const BNode *n = &bnodes[i];
                float reach = (n->th + 2) + 16; int remn = n->len - n->step; float span = (n->hr + n->hr) + 16;
                float fx = (float)(int)floorf(n->x), fz = (float)(int)floorf(n->z);
                for (int cx = tcx0; cx <= tcx1; cx++) {
                    float cX = (float)(16 * cx + 8); if (!(cX - span <= fx && fx <= cX + span)) continue;
                    for (int cz = tcz0; cz <= tcz1; cz++) {
                        float cZ = (float)(16 * cz + 8); if (!(cZ - span <= fz && fz <= cZ + span)) continue;
                        float dx = n->x - cX, dz = n->z - cZ;
                        if (!(reach * reach >= (dx * dx + dz * dz) - (float)(remn * remn))) continue;
                        bCarveNode(cx, cz, n);
                    }
                }
            }
        }
    }
    /* 협곡: 대상 청크마다 주변 출발 청크를 처음부터 다시 걸음 */
    /* 협곡이 시작하는 청크(100곳 중 1곳)는 한 번만 골라 둠. 대상 청크마다 다시 고르면 256칸 구역 하나에 7만 번 */
    int gw = tcx1 - tcx0 + 17, gh = tcz1 - tcz0 + 17; uint8_t *cs = malloc((size_t)gw * gh);
    for (int i = 0; i < gw; i++) for (int j = 0; j < gh; j++) { uint32_t k; mtPeek(seed ^ (uint32_t)(a * (tcx0 - 8 + i) + b * (tcz0 - 8 + j)), 1, &k); cs[i * gh + j] = k % 100 == 0; }
    for (int cx = tcx0; cx <= tcx1; cx++) for (int cz = tcz0; cz <= tcz1; cz++) {
        float cX = (float)((16 * cx) | 8), cZ = (float)((16 * cz) | 8);
        for (int sx = cx - 8; sx <= cx + 8; sx++) for (int sz = cz - 8; sz <= cz + 8; sz++) {
            if (!cs[(sx - tcx0 + 8) * gh + sz - tcz0 + 8]) continue;
            CMT q; cmtSeed(&q, seed ^ (uint32_t)(a * sx + b * sz)); cmtNext(&q);
            float x = (float)(16 * sx + cmtInt(&q, 16)), y = (float)(cmtInt(&q, 58) + 64 + 10);
            cmtNext(&q); cmtNext(&q);
            float z = (float)(16 * sz + cmtInt(&q, 16));
            float yaw = cmtF(&q) * PI32, pitch = (cmtF(&q) + -0.5f) * 0.25f, w1 = cmtF(&q), width = w1 * 3 + cmtF(&q) * 3;
            (void)(cmtF(&q) < 0.05f);
            yaw += yaw;
            uint32_t st = cmtNext(&q) >> 1;
            bCanyonWalk(cx, cz, cX, cZ, st, x, y, z, yaw, pitch, width, 4.0f);
        }
    }
    free(cs);
}

/* 베드락 협곡 경로 (표시용): 출발 청크에서 협곡이 시작하면 경로 위 6점과 판 높이 범위, 단계 수 */
int bedrock_canyon_trace(uint64_t seed64, int cx, int cz, int out[6][3], int *ymin, int *ymax) {
    uint32_t seed = (uint32_t)seed64;
    CMT r; cmtSeed(&r, seed); int32_t a = (int32_t)(cmtNext(&r) >> 1) | 1, b = (int32_t)(cmtNext(&r) >> 1) | 1;
    CMT q; cmtSeed(&q, seed ^ (uint32_t)(a * cx + b * cz));
    if (cmtInt(&q, 100) != 0) return 0;
    float x = (float)(16 * cx + cmtInt(&q, 16)), y = (float)(cmtInt(&q, 58) + 64 + 10);
    cmtNext(&q); cmtNext(&q);
    float z = (float)(16 * cz + cmtInt(&q, 16));
    float yaw = cmtF(&q) * PI32, pitch = (cmtF(&q) + -0.5f) * 0.25f, w1 = cmtF(&q), width = w1 * 3 + cmtF(&q) * 3;
    (void)(cmtF(&q) < 0.05f); yaw += yaw;
    uint32_t st = cmtNext(&q) >> 1;
    CMT t; cmtSeed(&t, st);
    int l = (int)(120 - cmtNext(&t) % 30);
    { float f = cmtF(&t); (void)f; cmtF(&t); for (int m = 1; m < 128; m++) if (cmtInt(&t, 3) == 0) { cmtF(&t); cmtF(&t); } }
    float fl = (float)l, ym = 0, pm = 0, ysc = 4.0f; int k = 0; *ymin = 999; *ymax = -999;
    for (int step = 1;; step++) {
        float radius = s32(((float)(step - 1) * PI32) / fl) * width + 1.5f;
        uint32_t hrD = cmtNext(&t), vrD = cmtNext(&t); (void)hrD;
        float cp = c32(pitch), sp = s32(pitch);
        x += c32(yaw) * cp; y += sp; z += s32(yaw) * cp;
        pitch *= 0.7f;
        float dYaw = ym * 0.5f, dPitch = pm * 0.8f;
        float u1 = cmtF(&t), u2 = cmtF(&t), u3 = cmtF(&t), u4 = cmtF(&t), u5 = cmtF(&t), u6 = cmtF(&t);
        float aYaw = (u6 * (u4 - u5)) * 4, aPitch = (u3 * (u1 - u2)) * 2;
        if (cmtNext(&t) & 3) {
            float vr = ((float)((double)vrD * 2.3283064365386963e-10 * 0.25) + 0.75f) * (radius * ysc);
            int lo = (int)floorf(y - vr) - 64, hi = (int)floorf(y + vr) - 64;
            if (lo < *ymin) *ymin = lo; if (hi > *ymax) *ymax = hi;
        }
        while (k < 6 && step - 1 >= (long)(l - 1) * k / 5) { out[k][0] = (int)floorf(x); out[k][1] = (int)floorf(y) - 64; out[k][2] = (int)floorf(z); k++; }
        if (step >= l) break;
        pitch += pm * 0.05f; yaw += ym * 0.05f;
        ym = aYaw + dYaw; pm = aPitch + dPitch;
    }
    while (k < 6) { out[k][0] = (int)floorf(x); out[k][1] = (int)floorf(y) - 64; out[k][2] = (int)floorf(z); k++; }
    return l;
}
