/* 베드락 에디션 구조물 위치 (1.18 이후).
 * 바이옴·지형은 자바와 같고, 구조물 자리 뽑기만 다름:
 *  - 난수: 메르센 트위스터(MT19937, 32비트 씨앗), nextInt(n) = 다음 값 % n
 *  - 지역 씨앗 = regX*341873128712 + regZ*132897987541 + 월드 시드 + 소금
 *  - 고르게 퍼지는 것은 한 번, 큰 구조물은 두 번 뽑아 평균 (삼각 분포)
 *  - 자리는 청크 가운데 (+8)
 * 매개변수(소금·간격·여백)는 공개된 연구 자료 기준. 베드락 1.26.65 월드(시드 12345)로 대조:
 *  자리는 정글 사원·바다 유적·난파선·폐허 차원문·고대 도시·길의 잔해·시련의 방·보루·요새·엔드 도시·묻힌 보물 모두 일치.
 *  요새/보루 나누기: 자리 뽑은 다음 값 % 6 < 2 이면 요새 (월드 9곳 일치). */
#ifndef SEEDJIDO_BEDROCK_H
#define SEEDJIDO_BEDROCK_H
#include "finders.h"

typedef struct { uint32_t a[624]; int i; } BMT;

static inline void bmtSeed(BMT *m, uint32_t s) {
    m->a[0] = s;
    for (int i = 1; i < 624; i++) m->a[i] = 1812433253u * (m->a[i - 1] ^ (m->a[i - 1] >> 30)) + (uint32_t)i;
    m->i = 624;
}
static inline uint32_t bmtNext(BMT *m) {
    if (m->i >= 624) {
        for (int k = 0; k < 624; k++) {
            uint32_t y = (m->a[k] & 0x80000000u) | (m->a[(k + 1) % 624] & 0x7fffffffu);
            m->a[k] = m->a[(k + 397) % 624] ^ (y >> 1) ^ ((y & 1) ? 0x9908b0dfu : 0);
        }
        m->i = 0;
    }
    uint32_t y = m->a[m->i++];
    y ^= y >> 11; y ^= (y << 7) & 0x9d2c5680u; y ^= (y << 15) & 0xefc60000u; y ^= y >> 18;
    return y;
}
static inline int bmtInt(BMT *m, int n) { return (int)(bmtNext(m) % (uint32_t)n); }
static inline float bmtFloat(BMT *m) { return (float)(bmtNext(m) * 2.3283064365386963e-10); }

/* 소금, 지역 크기(청크), 자리 범위(청크), 큰 구조물(삼각) 여부 */
typedef struct { uint32_t salt; int region, range, tri; } BConf;

static inline int bedrockConf(int st, int mc, BConf *c) {
    switch (st) {
    case Desert_Pyramid: case Igloo: case Jungle_Pyramid: case Swamp_Hut: *c = (BConf){14357617, 32, 24, 0}; return 1;
    case Village:        *c = (BConf){10387312, 34, 26, 1}; return 1;
    case Outpost:        *c = (BConf){165745296, 80, 56, 1}; return 1;
    case Mansion:        *c = (BConf){10387319, 80, 60, 1}; return 1;
    case Monument:       *c = (BConf){10387313, 32, 27, 1}; return 1;
    case Ocean_Ruin:     *c = (BConf){14357621, 20, 12, 0}; return 1;
    case Shipwreck:      *c = (BConf){165745295, 24, 20, 0}; return 1;
    case Ruined_Portal:  *c = (BConf){40552231, 40, 25, 0}; return 1;
    case Ruined_Portal_N:*c = (BConf){40552231, 25, 15, 0}; return 1;
    case Treasure:       *c = (BConf){16842397, 4, 2, 1}; return 1;
    case Ancient_City:   *c = (BConf){20083232, 24, 16, 1}; return mc >= MC_1_19;
    case Fortress: case Bastion: *c = (BConf){30084232, 30, 26, 0}; return 1;
    case End_City:       *c = (BConf){10387313, 20, 9, 1}; return 1;
    default: return 0;
    }
}

/* 반환: 1 자리 있음(*x,*z 블록), 0 없음. Trail_Ruins·Trial_Chambers는 자바와 같음 */
static inline int bedrockStructPos(int st, int mc, uint64_t seed, int rx, int rz, Pos *p) {
    if (st == Trail_Ruins || st == Trial_Chambers || st == Abandoned_Camp) return getStructurePos(st, mc, seed, rx, rz, p);
    BConf c; if (!bedrockConf(st, mc, &c)) return 0;
    BMT m; bmtSeed(&m, (uint32_t)((uint64_t)rx * 341873128712ULL + (uint64_t)rz * 132897987541ULL + seed + c.salt));
    int cx, cz;
    if (c.tri) { cx = (bmtInt(&m, c.range) + bmtInt(&m, c.range)) / 2; cz = (bmtInt(&m, c.range) + bmtInt(&m, c.range)) / 2; }
    else { cx = bmtInt(&m, c.range); cz = bmtInt(&m, c.range); }
    p->x = (rx * c.region + cx) * 16 + 8; p->z = (rz * c.region + cz) * 16 + 8;
    if (st == Fortress || st == Bastion) {   /* 같은 자리를 나눠 씀: 확인 필요 (가설: 다음 값 % 6 < 2 이면 요새) */
        int fort = bmtInt(&m, 6) < 2;
        return st == Fortress ? fort : !fort;
    }
    if (st == End_City) return (int64_t)p->x * p->x + (int64_t)p->z * p->z >= 1008LL * 1008;
    return 1;
}
static inline int bedrockRegionSize(int st, int mc) {
    if (st == Trail_Ruins || st == Trial_Chambers || st == Abandoned_Camp) { StructureConfig sc; return getStructureConfig(st, mc, &sc) ? sc.regionSize : 0; }
    BConf c; return bedrockConf(st, mc, &c) ? c.region : 0;
}
/* 폐광: 청크마다 (월드 시드로 두 수를 뽑아 청크 씨앗), 0.4% 확률이고 원점에서 멀수록 잘 생김 */
static inline int bedrockMineshaft(uint64_t seed, int cx, int cz) {
    BMT m; bmtSeed(&m, (uint32_t)seed);
    uint32_t a = bmtNext(&m) >> 1, b = bmtNext(&m) >> 1;
    bmtSeed(&m, (uint32_t)(((uint64_t)a * (uint64_t)(int64_t)cx) ^ ((uint64_t)b * (uint64_t)(int64_t)cz) ^ seed));
    bmtNext(&m);
    if (!(bmtFloat(&m) < 0.004f)) return 0;
    int ax = cx < 0 ? -cx : cx, az = cz < 0 ? -cz : cz;
    return bmtInt(&m, 80) < (ax > az ? ax : az);
}
#endif

/* ---------- 베드락 네더 바이옴 ----------
 * 자바 1.16 네더와 같은 틀(온도·습도 노이즈 + 기준점 5개)인데 노이즈를 만드는 방법이 다름.
 * 베드락 1.26.65 월드와 대조해서 찾음: 시드 12345 99.45%, 시드 -1 99.50% (4칸 단위),
 * 틀린 곳은 전부 바이옴 경계(베드락은 경계에서 블록 단위로 섞음).
 *  - 난수: MT19937, 온도는 (uint32)시드, 습도는 (uint32)(시드+1). 건너뛰기 없음.
 *  - 펄린 하나: 실수 = 다음값/2^32 로 a,b,c(×256), 섞기는 i=0..255: j = 다음값 % (256-i) + i
 *  - 2겹(주파수 2^-6 진폭 1/3, 2^-7 진폭 2/3) 두 묶음, 두 번째 묶음은 좌표×1.0181268882175227
 *  - 전체 진폭 1.25 (자바는 1.111), 높이는 0 고정 */
typedef struct { float a, b, c; uint8_t d[512]; } BPerlin;
typedef struct { BPerlin p[4]; } BDPerlin;
static void bpInit(BPerlin *p, BMT *m) {
    p->a = bmtNext(m) / 4294967296.0f * 256; p->b = bmtNext(m) / 4294967296.0f * 256; p->c = bmtNext(m) / 4294967296.0f * 256;
    for (int i = 0; i < 256; i++) p->d[i] = (uint8_t)i;
    for (int i = 0; i < 256; i++) { int j = (int)(bmtNext(m) % (uint32_t)(256 - i)) + i; uint8_t t = p->d[i]; p->d[i] = p->d[j]; p->d[j] = t; }
    for (int i = 0; i < 256; i++) p->d[i + 256] = p->d[i];
}
static inline float bpFade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static inline float bpLerp(float t, float a, float b) { return a + t * (b - a); }
static inline float bpGrad(int i, float a, float b, float c) {
    switch (i & 15) { case 0: return a + b; case 1: return -a + b; case 2: return a - b; case 3: return -a - b; case 4: return a + c; case 5: return -a + c;
    case 6: return a - c; case 7: return -a - c; case 8: return b + c; case 9: return -b + c; case 10: return b - c; case 11: return -b - c;
    case 12: return a + b; case 13: return -b + c; case 14: return -a + b; default: return -b - c; }
}
static float bpSample(const BPerlin *p, float x, float y, float z) {
    x += p->a; y += p->b; z += p->c;
    int i1 = (int)floorf(x), i2 = (int)floorf(y), i3 = (int)floorf(z); x -= i1; y -= i2; z -= i3;
    float t1 = bpFade(x), t2 = bpFade(y), t3 = bpFade(z); i1 &= 255; i2 &= 255; i3 &= 255; const uint8_t *d = p->d;
    int a1 = d[i1] + i2, b1 = d[i1 + 1] + i2, a2 = d[a1] + i3, b2 = d[b1] + i3, a3 = d[a1 + 1] + i3, b3 = d[b1 + 1] + i3;
    float l1 = bpGrad(d[a2], x, y, z), l2 = bpGrad(d[b2], x - 1, y, z), l3 = bpGrad(d[a3], x, y - 1, z), l4 = bpGrad(d[b3], x - 1, y - 1, z);
    float l5 = bpGrad(d[a2 + 1], x, y, z - 1), l6 = bpGrad(d[b2 + 1], x - 1, y, z - 1), l7 = bpGrad(d[a3 + 1], x, y - 1, z - 1), l8 = bpGrad(d[b3 + 1], x - 1, y - 1, z - 1);
    l1 = bpLerp(t1, l1, l2); l3 = bpLerp(t1, l3, l4); l5 = bpLerp(t1, l5, l6); l7 = bpLerp(t1, l7, l8);
    l1 = bpLerp(t2, l1, l3); l5 = bpLerp(t2, l5, l7); return bpLerp(t3, l1, l5);
}
static void bdpInit(BDPerlin *n, uint32_t s) { BMT m; bmtSeed(&m, s); for (int i = 0; i < 4; i++) bpInit(&n->p[i], &m); }
static float bdpSample(const BDPerlin *n, float x, float z) {
    const float k = 1.0181268882175227f; float v = 0;
    v += bpSample(&n->p[0], x / 64.0f, 0, z / 64.0f) / 3.0f + bpSample(&n->p[1], x / 128.0f, 0, z / 128.0f) * 2.0f / 3.0f;
    v += bpSample(&n->p[2], x * k / 64.0f, 0, z * k / 64.0f) / 3.0f + bpSample(&n->p[3], x * k / 128.0f, 0, z * k / 128.0f) * 2.0f / 3.0f;
    return v * 1.25f;
}
static BDPerlin bnT, bnH; static uint32_t bnSeed = 0; static int bnOk = 0;
/* bx, bz: 4칸 단위 좌표 (블록 ÷ 4) */
static int bedrockNetherBiome(uint64_t seed, int bx, int bz) {
    if (!bnOk || bnSeed != (uint32_t)seed) { bdpInit(&bnT, (uint32_t)seed); bdpInit(&bnH, (uint32_t)(seed + 1)); bnSeed = (uint32_t)seed; bnOk = 1; }
    float t = bdpSample(&bnT, bx, bz), h = bdpSample(&bnH, bx, bz);
    static const float P[5][3] = { {0, 0, 0}, {0, -0.5f, 0}, {0.4f, 0, 0}, {0, 0.5f, 0.140625f}, {-0.5f, 0, 0.030625f} };
    static const int ID[5] = { nether_wastes, soul_sand_valley, crimson_forest, warped_forest, basalt_deltas };
    int best = 0; float bd = 1e9;
    for (int i = 0; i < 5; i++) { float d = (P[i][0] - t) * (P[i][0] - t) + (P[i][1] - h) * (P[i][1] - h) + P[i][2]; if (d < bd) { bd = d; best = i; } }
    return ID[best];
}

/* 블록 하나의 네더 바이옴: 자바 1.14까지 쓰던 경계 흔들기(VoronoiZoom, 소금 10, 월드 시드 64비트)와 같음. 위아래로는 같음.
 * 위의 잡음은 float로 계산해야 함 (double이면 격자점 28만 개 중 9개가 틀림). 26.71 월드 14개(시드 13개)의 450만 칸 모두 일치 */
static uint64_t bnvSeed = 1, bnvS, bnvC; static int bnvOk = 0;
static void bnvInit(uint64_t seed) { if (bnvOk && bnvSeed == seed) return; uint64_t ls = getLayerSalt(10), st = seed; for (int i = 0; i < 3; i++) st = mcStepSeed(st, ls); bnvS = st; bnvC = mcStepSeed(st, 0); bnvSeed = seed; bnvOk = 1; }
static int bnvPick(uint64_t seed, int x, int z, const int b[4]) {   /* b: 격자점 (0,0) (1,0) (0,1) (1,1)의 바이옴. x, z는 2를 뺀 값 */
    bnvInit(seed); int fx = x & 3, fz = z & 3, best = 0; int64_t bd = INT64_MAX;
    for (int d = 0; d < 4; d++) {
        int dx = d & 1, dz = d >> 1; uint64_t cs = getChunkSeed(bnvC, ((x >> 2) + dx) * 4, ((z >> 2) + dz) * 4);
        int64_t u = fx * 10240LL - ((mcFirstInt(cs, 1024) - 512) * 36 + dx * 40960LL); cs = mcStepSeed(cs, bnvS);
        int64_t v = fz * 10240LL - ((mcFirstInt(cs, 1024) - 512) * 36 + dz * 40960LL); u = u * u + v * v; if (u < bd) { bd = u; best = d; }
    }
    return b[best];
}
static int bedrockNetherBlock(uint64_t seed, int x, int z) {
    x -= 2; z -= 2; int c = x >> 2, e = z >> 2, b[4] = { bedrockNetherBiome(seed, c, e), bedrockNetherBiome(seed, c + 1, e), bedrockNetherBiome(seed, c, e + 1), bedrockNetherBiome(seed, c + 1, e + 1) };
    if (b[0] == b[1] && b[0] == b[2] && b[0] == b[3]) return b[0]; return bnvPick(seed, x, z, b);
}
/* 직사각형 한꺼번에 (지도용): 격자점을 한 번씩만 계산 */
static void bedrockNetherArea(uint64_t seed, int x0, int z0, int w, int h, int *out) {
    int c0 = (x0 - 2) >> 2, e0 = (z0 - 2) >> 2, cw = ((x0 + w - 3) >> 2) - c0 + 2, ch = ((z0 + h - 3) >> 2) - e0 + 2; int *g = (int *)malloc(sizeof(int) * cw * ch);
    for (int j = 0; j < ch; j++) for (int i = 0; i < cw; i++) g[j * cw + i] = bedrockNetherBiome(seed, c0 + i, e0 + j);
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { int x = x0 + i - 2, z = z0 + j - 2; const int *q = g + ((z >> 2) - e0) * cw + (x >> 2) - c0; int b[4] = { q[0], q[1], q[cw], q[cw + 1] };
        out[j * w + i] = b[0] == b[1] && b[0] == b[2] && b[0] == b[3] ? b[0] : bnvPick(seed, x, z, b); }
    free(g);
}

/* ---------- 베드락 엔드 ----------
 * 바깥 섬: 자바와 같은 심플렉스 섬 공식인데 노이즈 표를 MT19937((uint32)시드)로 만듦.
 *  앞의 노이즈 40개 몫(259×40 = 10360번)을 건너뛰고, 3번(a,b,c) 뒤 섞기 i=0..255: j = 다음값 % (256-i) + i.
 *  베드락 1.26.65 월드(시드 12345, 엔드 6만 3천 청크): 확실한 땅 95.5%, 확실한 허공 93.1% 일치 (나머지는 섬 가장자리 3D 지형).
 * 흑요석 기둥 순서: MT19937((uint32)시드), i=1..9: k = 다음값 % (i+1), 목록[i]↔목록[k] (월드 기둥 10개 일치) */
static void bedrockEndNoise(PerlinNoise *p, uint64_t seed) {
    BMT m; bmtSeed(&m, (uint32_t)seed);
    for (int i = 0; i < 10360; i++) bmtNext(&m);
    p->a = bmtNext(&m) / 4294967296.0 * 256.0; p->b = bmtNext(&m) / 4294967296.0 * 256.0; p->c = bmtNext(&m) / 4294967296.0 * 256.0;
    p->amplitude = 1.0; p->lacunarity = 1.0;
    for (int i = 0; i < 256; i++) p->d[i] = (uint8_t)i;
    for (int i = 0; i < 256; i++) { int j = (int)(bmtNext(&m) % (uint32_t)(256 - i)) + i; uint8_t t = p->d[i]; p->d[i] = p->d[j]; p->d[j] = t; }
    p->d[256] = p->d[0];
    double i2 = floor(p->b), d2 = p->b - i2; p->h2 = (int)i2; p->d2 = d2; p->t2 = d2 * d2 * d2 * (d2 * (d2 * 6.0 - 15.0) + 10.0);
}
static void bedrockPillarOrder(uint64_t seed, int list[10]) {
    BMT m; bmtSeed(&m, (uint32_t)seed);
    for (int i = 0; i < 10; i++) list[i] = i;
    for (int i = 1; i < 10; i++) { int k = (int)(bmtNext(&m) % (uint32_t)(i + 1)); int t = list[i]; list[i] = list[k]; list[k] = t; }
}
/* 엔드 섬 높이값 (자바 EndIslands 공식, -100..80), i,j = 블록 ÷ 8 */
static double bedrockEndF(const PerlinNoise *pn, int i, int j) {
    int k = i / 2, l = j / 2, mm = i % 2, nn = j % 2;
    double f = 100.0 - sqrt((double)i * i + (double)j * j) * 8.0; if (f > 80) f = 80; if (f < -100) f = -100;
    for (int o = -12; o <= 12; o++) for (int p = -12; p <= 12; p++) {
        long q = k + o, r = l + p;
        if (q * q + r * r > 4096 && sampleSimplex2D(pn, (double)q, (double)r) < -0.9) {
            double g = (double)((labs(q) * 3439 + labs(r) * 147) % 13 + 9), h = mm - o * 2, s = nn - p * 2;
            double t = 100.0 - sqrt(h * h + s * s) * g; if (t > 80) t = 80; if (t < -100) t = -100; if (t > f) f = t;
        }
    }
    return f;
}
/* 베드락 엔드 도시: 청크 모서리 2×2 셀의 섬 높이값이 모두 10 이상 (월드 대조: 실제 20곳 전부 통과, 없는 곳 75곳 중 53곳 걸러냄) */
static int bedrockEndCityOk(const PerlinNoise *pn, int x, int z) {
    int i0 = (x & ~15) >> 3, j0 = (z & ~15) >> 3;
    for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) if (bedrockEndF(pn, i0 + a, j0 + b) < 10) return 0;
    return 1;
}

/* 엔드 관문 20개 (드래곤 처치 순서): 위치는 (int)(96·cos), (int)(96·sin) (0 쪽 버림),
 * 순서는 MT19937((uint32)시드)로 i=1..19: k = 다음값 % (i+1), 목록[i]↔목록[k] 한 뒤 맨 뒤부터 꺼냄 (월드 관문 3개 일치) */
static void bedrockGateways(uint64_t seed, Pos out[20]) {
    BMT m; bmtSeed(&m, (uint32_t)seed); int l[20];
    for (int i = 0; i < 20; i++) l[i] = i;
    for (int i = 1; i < 20; i++) { int k = (int)(bmtNext(&m) % (uint32_t)(i + 1)); int t = l[i]; l[i] = l[k]; l[k] = t; }
    for (int n = 0; n < 20; n++) {
        int i = l[19 - n]; double a = 2.0 * (-3.141592653589793 + 0.15707963267948966 * i);
        out[n].x = (int)(96.0 * cos(a)); out[n].z = (int)(96.0 * sin(a));
    }
}
/* 엔드 지형 노이즈 (자바 옛 방식 SurfaceNoise와 같은 틀, 16+16+8 옥타브를 MT19937로) — 섬 노이즈 앞 10360번이 바로 이것 */
static void bpPerlinC(PerlinNoise *p, BMT *m) {
    p->a = bmtNext(m) / 4294967296.0 * 256.0; p->b = bmtNext(m) / 4294967296.0 * 256.0; p->c = bmtNext(m) / 4294967296.0 * 256.0;
    p->amplitude = 1.0; p->lacunarity = 1.0;
    for (int i = 0; i < 256; i++) p->d[i] = (uint8_t)i;
    for (int i = 0; i < 256; i++) { int j = (int)(bmtNext(m) % (uint32_t)(256 - i)) + i; uint8_t t = p->d[i]; p->d[i] = p->d[j]; p->d[j] = t; }
    p->d[256] = p->d[0];
    double i2 = floor(p->b), d2 = p->b - i2; p->h2 = (int)i2; p->d2 = d2; p->t2 = d2 * d2 * d2 * (d2 * (d2 * 6.0 - 15.0) + 10.0);
}
static void bpOctave(OctaveNoise *n, BMT *m, PerlinNoise *oct, int omin, int len) {
    int end = omin + len - 1; double persist = 1.0 / ((1LL << len) - 1.0), lacuna = pow(2.0, end);
    for (int i = 0; i < len; i++) { bpPerlinC(&oct[i], m); oct[i].amplitude = persist; oct[i].lacunarity = lacuna; persist *= 2.0; lacuna *= 0.5; }
    n->octaves = oct; n->octcnt = len;
}
static void bedrockEndSurfaceNoise(SurfaceNoise *sn, uint64_t seed) {
    BMT m; bmtSeed(&m, (uint32_t)seed);
    bpOctave(&sn->octmin, &m, sn->oct + 0, -15, 16);
    bpOctave(&sn->octmax, &m, sn->oct + 16, -15, 16);
    bpOctave(&sn->octmain, &m, sn->oct + 32, -7, 8);
    sn->xzScale = 2.0; sn->yScale = 1.0; sn->xzFactor = 80; sn->yFactor = 160;
}
/* 작은 엔드 섬 (자바 1.12 엔드 populate와 같은 순서, 난수만 MT19937)
 *  청크 씨앗: MT(시드)에서 a=(다음>>1)|1, b=(다음>>1)|1 → (uint32)(a·cx + b·cz) ^ 시드
 *  뽑기: 1번 버림, %14==0 이면 섬, x=cx·16+8+%16, y=55+%16, z=cz·16+8+%16, 반지름 %3+4, 층마다 %2+0.5씩 줄임, %4==0 이면 두 번째 섬
 *  조건: cx²+cz² > 4096 이고 섬 높이값(1.12 방식) < -20
 *  베드락 1.26.65 엔드(시드 12345): 섬 중심 615곳 위치·높이 전부 일치, 반지름 93% */
static float bedrockIslandGate(const PerlinNoise *pn, int cx, int cz) {
    float f = (float)(cx * 2 + 1), f1 = (float)(cz * 2 + 1);
    float f2 = 100.0f - sqrtf(f * f + f1 * f1) * 8.0f; if (f2 > 80) f2 = 80; if (f2 < -100) f2 = -100;
    for (int i = -12; i <= 12; i++) for (int j = -12; j <= 12; j++) {
        long k = cx + i, l = cz + j;
        if (k * k + l * l > 4096 && sampleSimplex2D(pn, (double)k, (double)l) < -0.8999999761581421) {
            float f3 = fmodf(fabsf((float)k) * 3439.0f + fabsf((float)l) * 147.0f, 13.0f) + 9.0f;
            f = (float)(1 - i * 2); f1 = (float)(1 - j * 2);
            float f4 = 100.0f - sqrtf(f * f + f1 * f1) * f3; if (f4 > 80) f4 = 80; if (f4 < -100) f4 = -100; if (f4 > f2) f2 = f4;
        }
    }
    return f2;
}
static int bedrockEndIslandsAt(const PerlinNoise *pn, EndIsland is[2], uint64_t seed, int cx, int cz) {
    if ((long)cx * cx + (long)cz * cz <= 4096) return 0;
    BMT m; bmtSeed(&m, (uint32_t)seed);
    uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1;
    bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed);
    bmtNext(&m);
    if (bmtNext(&m) % 14 != 0) return 0;
    if (bedrockIslandGate(pn, cx, cz) >= -20.0f) return 0;
    int n = 0;
    is[0].x = cx * 16 + 8 + (int)(bmtNext(&m) % 16); is[0].y = 55 + (int)(bmtNext(&m) % 16); is[0].z = cz * 16 + 8 + (int)(bmtNext(&m) % 16);
    for (;;) {   /* 두 번째 섬은 자리를 새로 뽑지 않고 첫째와 같은 자리에 크기만 새로 뽑아 겹침 (26.71 월드 16개, 확인되는 11곳 모두 일치, 2026-12-28) */
        if (n) { is[n].x = is[0].x; is[n].y = is[0].y; is[n].z = is[0].z; }
        is[n].r = (int)(bmtNext(&m) % 3) + 4;
        for (float f = (float)is[n].r; f > 0.5f; f -= (float)(bmtNext(&m) % 2) + 0.5f) {}
        n++;
        if (n == 2 || bmtNext(&m) % 4 != 0) break;
    }
    return n;
}
