#include "../xcub/generator.h"
#include "../xcub/biomes.h"
#include "../xcub/finders.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "../xcub/features/mineshaft.h"
#include "../xcub/features/stronghold.h"
#include "../xcub/features/fortress.h"
#include "../xcub/features/end_city.h"
#include "../xcub/features/piece.h"

static Generator G;
/* ---------- 에디션: 0 자바, 1 베드락 (바이옴·지형은 같고 구조물 자리 뽑기가 다름) ---------- */
#include "bedrock.h"
static int G_ED = 0;
extern int g_tieDeepDark, g_bed264;
extern int g_cvBedrock;
void set_ed(int e) { G_ED = e; g_cvBedrock = e; g_tieDeepDark = !e; g_bed264 = e; }
int ed_wd(void) { return G_ED; }
static int edGetStructureConfig(int st, int mc, StructureConfig *sc) {
    int ok = getStructureConfig(st, mc, sc);
    if (G_ED) { int r = bedrockRegionSize(st, mc); if (!r) return 0; if (!ok) memset(sc, 0, sizeof *sc); sc->regionSize = r; return 1; }
    return ok;
}
static int edGetStructurePos(int st, int mc, uint64_t seed, int rx, int rz, Pos *p) {
    return G_ED ? bedrockStructPos(st, mc, seed, rx, rz, p) : getStructurePos(st, mc, seed, rx, rz, p);
}
static int edGetMineshafts(int mc, uint64_t seed, int cx0, int cz0, int cx1, int cz1, Pos *out, int nout) {
    if (!G_ED) return getMineshafts(mc, seed, cx0, cz0, cx1, cz1, out, nout);
    int n = 0;
    for (int cx = cx0; cx <= cx1; cx++) for (int cz = cz0; cz <= cz1; cz++)
        if (bedrockMineshaft(seed, cx, cz)) { if (n < nout) { out[n].x = cx * 16; out[n].z = cz * 16; } n++; }
    return n;
}
/* 베드락 슬라임 청크: 월드 시드와 상관없이 청크 좌표로만 정해짐 */
int slime_bedrock(int cx, int cz) { BMT m; bmtSeed(&m, (uint32_t)cx * 0x1f1f1f1fu ^ (uint32_t)cz); return bmtNext(&m) % 10 == 0; }
int sampleBiomeNoiseYB(const BiomeNoise *bn, int x, int yb, int z);
static int edViable(int st, Generator *g, int x, int z, uint32_t fl) {
    if (G_ED && st == Fortress) return 1;
    if (G_ED && st == Bastion) {   /* 베드락: 청크 모서리를 둘러싼 네 점(4칸 단위) 중 하나라도 현무암 삼각주면 안 생김 (월드 1,080곳 모두 일치: 있음 1,072, 없음 8) */
        int qx = (x & ~15) >> 2, qz = (z & ~15) >> 2;
        for (int k = 0; k < 4; k++) if (bedrockNetherBiome(g->seed, qx - (k & 1), qz - (k >> 1)) == basalt_deltas) return 0;
        return 1;
    }
    if (G_ED && st == End_City) return bedrockEndCityOk(&g->en.perlin, x, z);   /* 베드락: 섬 높이값으로 (월드 대조) */
    if (G_ED && st == Trial_Chambers && g->mc >= MC_1_21_1 && g->dim == DIM_OVERWORLD) {   /* 베드락 회당: 시작 조각 가운데 쿼트 + 높이는 블록 그대로 (월드 42곳 일치. 4칸 단위 높이로는 2곳 틀림) */
        StructureVariant sv; getVariant(&sv, st, g->mc, g->seed, x, z, -1);
        int cx = x >> 4, cz = z >> 4;
        int b = sampleBiomeNoiseYB(&g->bn, (cx * 32 + 2 * sv.x + sv.sx - 1) / 2 >> 2, sv.y, (cz * 32 + 2 * sv.z + sv.sz - 1) / 2 >> 2);
        return b != deep_dark && b != sulfur_caves && b != dappled_forest && b != ice_caves;   /* 26.x 새 바이옴 셋에도 안 생김 (월드 1,080곳 + 새 시드 400곳 모두 일치) */
    }
    return isViableStructurePos(st, g, x, z, fl);
}
#define isViableStructurePos edViable
/* 베드락 스폰: 계산 방법이 달라서 0, 0 기준으로 봄 */
static Pos bedSpawnPos(int exact);
static Pos edSpawn(Generator *g, int exact) { if (G_ED) { if (g->mc >= MC_1_18) return bedSpawnPos(exact); Pos p = {0, 0}; return p; } return exact ? getSpawn(g) : estimateSpawn(g, 0); }   /* 베드락 1.18+: 베드락 전용 서버 방식 스폰 (배포 엔진 복구) */
/* 베드락 네더 바이옴: 자바와 노이즈가 달라서 따로 계산 (bedrock.h) */
static int edNetherBx(int scale, int x) { return scale == 1 ? (x >> 2) : scale == 4 ? x : x * (scale / 4) + scale / 8; }
static int edGetBiomeAt(const Generator *g, int scale, int x, int y, int z) {
    if (G_ED && g->dim == DIM_NETHER) return scale == 1 ? bedrockNetherBlock(g->seed, x, z) : bedrockNetherBiome(g->seed, edNetherBx(scale, x), edNetherBx(scale, z));
    return getBiomeAt(g, scale, x, y, z);
}
static int edGenBiomes(const Generator *g, int *cache, Range r) {
    if (G_ED && g->dim == DIM_NETHER) {
        int sy = r.sy < 1 ? 1 : r.sy;
        if (r.scale == 1) { for (int k = 0; k < sy; k++) bedrockNetherArea(g->seed, r.x, r.z, r.sx, r.sz, cache + (size_t)k * r.sx * r.sz); return 0; }
        for (int k = 0; k < sy; k++) for (int j = 0; j < r.sz; j++) for (int i = 0; i < r.sx; i++)
            cache[(size_t)k * r.sx * r.sz + (size_t)j * r.sx + i] = bedrockNetherBiome(g->seed, edNetherBx(r.scale, r.x + i), edNetherBx(r.scale, r.z + j));
        return 0;
    }
    return genBiomes(g, cache, r);
}
#define getBiomeAt edGetBiomeAt
#define genBiomes edGenBiomes
/* 베드락 엔드 지형: 노이즈를 베드락 방식으로 만들어서 자바 계산 함수에 넣음 */
static void edInitSurfaceNoise(SurfaceNoise *sn, int dim, uint64_t seed) {
    if (G_ED && dim == DIM_END) bedrockEndSurfaceNoise(sn, seed); else initSurfaceNoise(sn, dim, seed);
}
/* 엔드 표면 높이. 노이즈 기둥은 8칸 격자라 이웃한 점끼리 같으므로 구한 기둥을 기억해 둠 (두 에디션 공통, 답은 그대로) */
static const double *edCol(const SurfaceNoise *sn, const EndNoise *en, int fresh, int cx, int cz) {
    static double col[256][33]; static int kx[256], kz[256]; static uint8_t has[256];
    if (fresh) memset(has, 0, sizeof has);
    int k = (cx & 15) << 4 | (cz & 15);
    if (!has[k] || kx[k] != cx || kz[k] != cz) { sampleNoiseColumnEnd(col[k], sn, en, cx, cz, 0, 32); has[k] = 1; kx[k] = cx; kz[k] = cz; }
    return col[k];
}
static int edGetEndSurfaceHeight(int mc, uint64_t seed, int x, int z) {
    static EndNoise en; static SurfaceNoise sn; static uint64_t s0; static int ok = 0, m0, e0;
    int fresh = !ok || s0 != seed || m0 != mc || e0 != G_ED;
    if (fresh) {
        if (G_ED) { en.mc = mc; bedrockEndNoise(&en.perlin, seed); bedrockEndSurfaceNoise(&sn, seed); }
        else { setEndSeed(&en, mc, seed); initSurfaceNoise(&sn, DIM_END, seed); }
        s0 = seed; m0 = mc; e0 = G_ED; ok = 1;
    }
    int cx = x >> 3, cz = z >> 3;   /* 이웃 네 기둥은 저장 자리가 서로 달라서 덮어쓰지 않음 */
    const double *c00 = edCol(&sn, &en, fresh, cx, cz), *c01 = edCol(&sn, &en, 0, cx, cz + 1), *c10 = edCol(&sn, &en, 0, cx + 1, cz), *c11 = edCol(&sn, &en, 0, cx + 1, cz + 1);
    return getSurfaceHeight(c00, c01, c10, c11, 0, 32, 4, (x & 7) / 8.0, (z & 7) / 8.0);
}
extern int (*getEndIslandsHook)(EndIsland islands[2], int mc, uint64_t seed, int chunkX, int chunkZ);
static int edEndIslands(EndIsland is[2], int mc, uint64_t seed, int cx, int cz) {
    static EndNoise en; static uint64_t s0; static int ok = 0;
    if (!ok || s0 != seed) { en.mc = mc; bedrockEndNoise(&en.perlin, seed); s0 = seed; ok = 1; }
    return bedrockEndIslandsAt(&en.perlin, is, seed, cx, cz);
}
static int edNoIslands(EndIsland is[2], int mc, uint64_t seed, int cx, int cz) { (void)is; (void)mc; (void)seed; (void)cx; (void)cz; return 0; }
/* 베드락 관문 연결 (26.71 서버 실행 파일의 계산을 그대로 옮김, 2026-12-28. 새 시드 16개의 1,024곳 중 1,003곳이 좌표 셋 모두 같음)
 *  1. 방향 = 관문의 정수 좌표(32비트 실수). 1024칸에서 시작, 땅이 있는 청크면 16칸씩 안으로(16번까지), 빈 청크면 16칸씩 밖으로(16번까지)
 *     빈 청크 = 256칸 모두 땅(작은 섬 제외)이 없음
 *  2. 그 점 P 둘레 ±16칸에서 맨 위가 엔드 돌인 칸 가운데, 옆 여덟 칸도 막힌 것 중 (P.x, 0, P.z)에서 가장 가까운 곳(높이 차도 셈).
 *     그런 칸이 없으면 옆을 안 보고 가장 가까운 곳. 그것도 없으면 P의 높이 75에 섬을 만듦
 *  3. 그 둘레 ±16칸에서 가장 높은 꽉 찬 블록(x 먼저, 처음 나온 것) 위 10칸에 관문
 *  2번의 후보는 기둥마다 맨 위 땅만, 옆 여덟 칸은 그 높이의 실제 블록(처마 밑이 비었으면 빈 칸)
 *  후렴초(꽃과 줄기)와 엔드 도시 지붕도 막힌 칸이고 꼭대기가 될 수 있음 */
static int edGetEndSurfaceHeight(int mc, uint64_t seed, int x, int z);
static int edEndTop(uint64_t seed, int x, int z) {
    int h = edGetEndSurfaceHeight(G.mc, seed, x, z); if (h <= 0) h = -1;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
        /* 작은 섬은 청크마다 한 번만 구해서 기억 */
        static struct { uint64_t seed; int x, z, mc, n, has; EndIsland is[2]; } IC[256];
        int qx = (x >> 4) + a, qz = (z >> 4) + b, k = (qx & 15) << 4 | (qz & 15);
        if (!IC[k].has || IC[k].x != qx || IC[k].z != qz || IC[k].seed != seed || IC[k].mc != G.mc) {
            IC[k].n = edEndIslands(IC[k].is, G.mc, seed, qx, qz); IC[k].x = qx; IC[k].z = qz; IC[k].seed = seed; IC[k].mc = G.mc; IC[k].has = 1; }
        const EndIsland *is = IC[k].is; int n = IC[k].n;
        for (int i = 0; i < n; i++) { int dx = x - is[i].x, dz = z - is[i].z;
            if (dx >= -is[i].r && dx <= is[i].r && dz >= -is[i].r && dz <= is[i].r && dx * dx + dz * dz <= (is[i].r + 1) * (is[i].r + 1) && is[i].y > h) h = is[i].y; }
    }
    return h;
}
/* P 둘레의 엔드 땅을 블록으로 (기둥마다 128비트). 처마 밑 바닥과 섬의 아래쪽까지 봄 */
#define EV_R 18
static uint64_t evB[2 * EV_R + 1][2 * EV_R + 1][2]; static int evX, evZ;
static int evAt(int a, int y, int b) { return y >= 0 && y < 128 && (evB[a][b][y >> 6] >> (y & 63) & 1); }
static void evFill(uint64_t seed, int px, int pz) {
    evX = px; evZ = pz; memset(evB, 0, sizeof evB); edGetEndSurfaceHeight(G.mc, seed, px, pz);
    static EndNoise en; static SurfaceNoise sn; bedrockEndNoise(&en.perlin, seed); bedrockEndSurfaceNoise(&sn, seed); en.mc = G.mc;
    static double col[8][8][33]; int c0 = (px - EV_R) >> 3, d0 = (pz - EV_R) >> 3;
    for (int i = 0; i < 7; i++) for (int j = 0; j < 7; j++) if ((c0 + i) * 8 <= px + EV_R + 8 && (d0 + j) * 8 <= pz + EV_R + 8) sampleNoiseColumnEnd(col[i][j], &sn, &en, c0 + i, d0 + j, 0, 32);
    for (int a = 0; a <= 2 * EV_R; a++) for (int b = 0; b <= 2 * EV_R; b++) {
        int x = px + a - EV_R, z = pz + b - EV_R, i = (x >> 3) - c0, j = (z >> 3) - d0; double dx = (x & 7) / 8.0, dz = (z & 7) / 8.0;
        const double *c00 = col[i][j], *c01 = col[i][j + 1], *c10 = col[i + 1][j], *c11 = col[i + 1][j + 1];
        for (int c = 0; c < 32; c++) for (int y = 0; y < 4; y++) { double v = lerp3(y / 4.0, dx, dz, c00[c], c00[c + 1], c10[c], c10[c + 1], c01[c], c01[c + 1], c11[c], c11[c + 1]); if (v > 0) evB[a][b][(c * 4 + y) >> 6] |= 1ULL << ((c * 4 + y) & 63); }
    }
    uint32_t A, B; BMT m; bmtSeed(&m, (uint32_t)seed); A = (bmtNext(&m) >> 1) | 1; B = (bmtNext(&m) >> 1) | 1;
    for (int cx = (px - EV_R - 31) >> 4; cx <= (px + EV_R) >> 4; cx++) for (int cz = (pz - EV_R - 31) >> 4; cz <= (pz + EV_R) >> 4; cz++) {
        EndIsland is[2]; if (!edEndIslands(is, G.mc, seed, cx, cz)) continue;
        bmtSeed(&m, (A * (uint32_t)cx + B * (uint32_t)cz) ^ (uint32_t)seed); for (int k = 0; k < 5; k++) bmtNext(&m);
        for (int n = 0;;) {
            float f = (float)(bmtNext(&m) % 3) + 4;
            for (int y = is[0].y; f > 0.5f; y--) { int R = (int)ceilf(f); for (int e = -R; e <= R; e++) for (int g = -R; g <= R; g++) if (e * e + g * g <= (f + 1) * (f + 1)) { int a = is[0].x + e - px + EV_R, b = is[0].z + g - pz + EV_R; if (a >= 0 && b >= 0 && a <= 2 * EV_R && b <= 2 * EV_R && y >= 0) evB[a][b][y >> 6] |= 1ULL << (y & 63); } f -= (float)(bmtNext(&m) % 2) + 0.5f; }
            if (++n == 2 || bmtNext(&m) % 4 != 0) break;
        }
    }
}
static int evTopY(int a, int b) { for (int y = 127; y >= 0; y--) if (evAt(a, y, b)) return y; return -1; }
static int edChunkEmpty(uint64_t seed, int cx, int cz) {
    for (int a = 0; a < 16; a++) for (int b = 0; b < 16; b++) if (edGetEndSurfaceHeight(G.mc, seed, cx * 16 + a, cz * 16 + b) > 0) return 0;
    return 1;
}
static uint64_t edFnv(int v) { uint64_t h = 0xcbf29ce484222325ULL; for (int i = 0; i < 4; i++) h = (h ^ ((uint32_t)v >> (i * 8) & 255)) * 0x100000001b3ULL; return h; }
/* 섬을 만들 때의 난수 씨앗 = 좌표 셋의 해시 */
static uint32_t edPosHash(int x, int y, int z) {
    const uint64_t g = 0x9e3779b9; uint64_t h = edFnv(x) + g; h ^= edFnv(y) + g + (h << 6) + (h >> 2); h ^= edFnv(z) + g + (h << 6) + (h >> 2); return (uint32_t)h;
}
/* 둘레의 후렴초: 칸마다 맨 위 높이(bfTop)와 땅에서 위로 두 칸이 막혔는지(bfLow). 청크마다 따로 키움(옆 청크 순서는 모름) */
#define BF_R 34
static int16_t bfTop[2 * BF_R + 1][2 * BF_R + 1], bfLow[2 * BF_R + 1][2 * BF_R + 1]; static void bfFill(uint64_t seed, int px, int pz);
static uint64_t bfB[41][41][2]; static int bfPX, bfPZ;
static int bfHas(int x, int y, int z) { int a = x - bfPX + 20, b = z - bfPZ + 20; return a >= 0 && b >= 0 && a < 41 && b < 41 && y >= 0 && y < 128 && (bfB[a][b][y >> 6] >> (y & 63) & 1); }
static int edGateTopY = -1, edLand[3];   /* 착지 자리 (확인용) */
static Pos edLinkedGateway(const EndNoise *en, const SurfaceNoise *sn, uint64_t seed, Pos src) {
    if (!G_ED) return getLinkedGatewayPos(en, sn, seed, src);
    float fx = (float)src.x, fz = (float)src.z, L = sqrtf(fx * fx + fz * fz), dx = fx / L, dz = fz / L, vx = dx * 1024.f, vz = dz * 1024.f, tx = dx * 16.f, tz = dz * 16.f;
    #define VCX ((int)floorf(vx) >> 4)
    #define VCZ ((int)floorf(vz) >> 4)
    for (int i = 16; !edChunkEmpty(seed, VCX, VCZ) && i-- > 0; ) { vx -= tx; vz -= tz; }
    for (int j = 16; edChunkEmpty(seed, VCX, VCZ) && j-- > 0; ) { vx += tx; vz += tz; }
    int px = (int)floorf(vx), pz = (int)floorf(vz), sx = 0, sy = -1, sz = 0, ax = 0, ay = -1, az = 0; long sd = 0, ad = 0;
    #undef VCX
    #undef VCZ
    bfFill(seed, px, pz); evFill(seed, px, pz);
    for (int a = EV_R - 16; a <= EV_R + 16; a++) for (int b = EV_R - 16; b <= EV_R + 16; b++) for (int y = 1; y < 126; y++) {
        if (!evAt(a, y, b) || evAt(a, y + 1, b) || evAt(a, y + 2, b) || bfHas(px + a - EV_R, y + 1, pz + b - EV_R) || bfHas(px + a - EV_R, y + 2, pz + b - EV_R)) continue;
        if (evTopY(a, b) != y) continue;
        long d = (long)(a - EV_R) * (a - EV_R) + (long)y * y + (long)(b - EV_R) * (b - EV_R); int ok = 1;
        for (int e = -1; e <= 1 && ok; e++) for (int f = -1; f <= 1; f++) if (!evAt(a + e, y, b + f) && !bfHas(px + a + e - EV_R, y, pz + b + f - EV_R)) { ok = 0; break; }
        if (ay < 0 || d < ad) { ax = px + a - EV_R; ay = y; az = pz + b - EV_R; ad = d; }
        if (ok && (sy < 0 || d < sd)) { sx = px + a - EV_R; sy = y; sz = pz + b - EV_R; sd = d; }
    }
    if (sy < 0) { sx = ax; sy = ay; sz = az; }
    Pos best = { sx, sz }; int by = 0;
    if (sy < 0) {   /* 높이 75에 섬: 맨 위 층의 반지름 4~6, 처음 나오는 칸은 (-반지름, -3) */
        BMT m; bmtSeed(&m, edPosHash(px, 75, pz)); int r = (int)(bmtNext(&m) % 3u) + 4; sx = px; sy = by = 75; sz = pz; best.x = px - r; best.z = pz - 3;
    } else for (int a = -16; a <= 16; a++) for (int b = -16; b <= 16; b++) { int h = edEndTop(seed, sx + a, sz + b), c = bfTop[sx + a - px + BF_R][sz + b - pz + BF_R]; if (c > h) h = c; if (h > by) { by = h; best.x = sx + a; best.z = sz + b; } }
    edGateTopY = by; edLand[0] = sx; edLand[1] = sy; edLand[2] = sz; (void)en; (void)sn;
    return best;
}
#define getLinkedGatewayPos edLinkedGateway
#define initSurfaceNoise edInitSurfaceNoise
#define getEndSurfaceHeight edGetEndSurfaceHeight
#define getSpawn(g) edSpawn(g, 1)
#define estimateSpawn(g, x) edSpawn(g, 0)
#define getStructureConfig edGetStructureConfig
#define getStructurePos edGetStructurePos
#define getMineshafts edGetMineshafts
static void ensureAQ(void); static void aqReset(void); static int aquiferSubstance(int x, int y, int z, double density);
static int curMc = -1;
static int idsBuf[16];
static int ysBuf[16];
static int outBuf[1024];
int *ids_ptr(void) { return idsBuf; }
int *ys_ptr(void) { return ysBuf; }
int *out_ptr(void) { return outBuf; }

static int matchB(int want, int b) {
    if (want == -1) return isOceanic(b);
    if (want == -2) return b == badlands || b == eroded_badlands || b == wooded_badlands;
    return b == want;
}

static int nY; static int yList[4]; static int yIdx[16];
static void prepY(int n) {
    nY = 0;
    for (int i = 0; i < n; i++) {
        int k; for (k = 0; k < nY; k++) if (yList[k] == ysBuf[i]) break;
        if (k == nY && nY < 4) yList[nY++] = ysBuf[i];
        yIdx[i] = k < 4 ? k : 0;
    }
}

static int curDim = 0;
/* 3D 기본 노이즈에서 높이를 자를 때 더하는 1.0E-7F (SmearedPerlinNoise). 1.18부터 씀. 시험용 스위치: -1 자동, 0 끔, 1 켬 */
extern double g_smearEps; static int smearSw = -1; static int ccx0, ccz0;
static void smearSet(int mc) {
    int on = smearSw >= 0 ? smearSw : mc >= MC_1_18; double v = on ? 1.0000000116860974e-7 : 0.0;
    if (v != g_smearEps) { g_smearEps = v; ccx0 = ccz0 = -2000000000; }   /* 지형 모서리 캐시 무효 */
}
void set_smear(int v) { smearSw = v; }
void set_seed(uint32_t lo, uint32_t hi, int mc) {
    if (mc != curMc) { setupGenerator(&G, mc, 0); curMc = mc; }
    applySeed(&G, DIM_OVERWORLD, ((uint64_t)hi << 32) | lo); curDim = 0; smearSet(mc);
}
void set_seed_dim(uint32_t lo, uint32_t hi, int mc, int dim) {
    if (mc != curMc) { setupGenerator(&G, mc, 0); curMc = mc; }
    applySeed(&G, dim, ((uint64_t)hi << 32) | lo); curDim = dim; smearSet(mc);
    if (G_ED && dim == DIM_END) bedrockEndNoise(&G.en.perlin, G.seed);   /* 베드락 엔드 섬 노이즈 */
}


#include "../xcub/biomenoise.h"
#include <limits.h>
const int *getBiomeParaLimits(int mc, int id);
static BiomeNoise PB;
static int grpOcean[] = {0,24,10,50,44,45,48,46,49,-99};
static int grpBad[] = {37,38,165,-99};
// fill lim[12] with union of limits for a requested id; returns 0 if unknown
static int limitsFor(int mc, int want, int lim[12]) {
    int *grp = want == -1 ? grpOcean : want == -2 ? grpBad : 0;
    int single[2] = {want, -99};
    if (!grp) grp = single;
    int first = 1;
    for (int k = 0; grp[k] != -99; k++) {
        const int *l = getBiomeParaLimits(mc, grp[k]);
        if (!l) return 0;
        for (int j = 0; j < 12; j += 2) {
            if (first) { lim[j] = l[j]; lim[j+1] = l[j+1]; }
            else { if (l[j] < lim[j]) lim[j] = l[j]; if (l[j+1] > lim[j+1]) lim[j+1] = l[j+1]; }
        }
        first = 0;
    }
    return !first;
}

/* ===== 그래픽카드 시드 찾기용 자료 (배포 엔진 복구) =====
 * gpu_buf: 공용 버퍼 / gpu_tree: 바이옴 트리 / gpu_spline: 지형 스플라인 / gpu_mask: 바이옴 비트 / gpu_mode: 지원 방식 */
const BiomeTree *getBiomeTreeMc(int mc, int *nparam);
static int gpuBuf[20000];
int *gpu_buf(void) { return gpuBuf; }
int gpu_mode(int mc, int ed) { if (mc < MC_1_18) return 0; if (ed) return 3; return mc < 27 ? 1 : 2; }
int gpu_mask(int id) {
    uint32_t *m = (uint32_t *)gpuBuf; memset(m, 0, 32);
    if (id == -1) { uint64_t o = 2234207644419073ULL; m[0] = (uint32_t)o; m[1] = (uint32_t)(o >> 32); }   /* 바다 무리 (0,10,24,44~50) */
    else if (id == -2) { m[1] |= 1u << 5 | 1u << 6; m[5] |= 1u << 5; }   /* 악지 무리 37·38·165 */
    else if (id >= 0 && id < 256) m[id >> 5] |= 1u << (id & 31);
    return 8;
}
/* [0]=차수 [1]=마디 수 [2]=단계 수 [3..8]=단계 [9,10]=0 [11]=기준값 수, [12..] 기준값(2개씩), 그다음 마디(64비트를 int 둘로) */
int gpu_tree(int mc) {
    int np; const BiomeTree *bt = getBiomeTreeMc(mc, &np);
    int ns = bt->order == 6 ? 6 : 5, len = (int)bt->len;
    memset(gpuBuf, 0, 12 * 4);
    gpuBuf[0] = bt->order; gpuBuf[1] = len; gpuBuf[2] = ns;
    for (int i = 0; i < ns; i++) gpuBuf[3 + i] = (int)bt->steps[i];
    gpuBuf[11] = np;
    for (int i = 0; i < np * 2; i++) gpuBuf[12 + i] = bt->param[i];
    int o = 12 + np * 2;
    for (int i = 0; i < len; i++) { gpuBuf[o + 2 * i] = (int)(uint32_t)bt->nodes[i]; gpuBuf[o + 2 * i + 1] = (int)(uint32_t)(bt->nodes[i] >> 32); }
    return o + 2 * len;
}
/* 38칸(152바이트) 단위: 스플라인 = [길이, 종류, 위치12, 기울기12, 자식번호12], 고정값 = [0, -1, 값]. 끝에 뿌리 번호 */
int gpu_spline(void) {
    static BiomeNoise bn; initBiomeNoise(&bn, 26);
    SplineStack *ss = &bn.ss; int a = ss->len, b = a + ss->flen;
    float *buf = (float *)gpuBuf;
    for (int d = 0; d < b; d++) {
        float *f = buf + d * 38; memset(f, 0, 152);
        if (d < a) {
            const Spline *sp = &ss->stack[d]; f[0] = (float)sp->len; f[1] = (float)sp->typ;
            for (int k = 0; k < sp->len; k++) {
                f[2 + k] = sp->loc[k]; f[14 + k] = sp->der[k];
                const Spline *c = sp->val[k]; int idx;
                if (c >= ss->stack && c < ss->stack + 42) idx = (int)(c - ss->stack);
                else idx = (int)((const FixSpline *)c - ss->fstack) + a;
                f[26 + k] = (float)idx;
            }
        } else { f[0] = 1.0f; f[1] = -1.0f; f[2] = ss->fstack[d - a].val; }
    }
    gpuBuf[b * 38] = (int)(bn.sp - ss->stack);
    return b;
}
/* 바이옴마다 기후 범위 (빠른 검색과 같은 값): out_ptr에 [있음, 6개 기후×최소·최대] 13칸씩, 최대 9개 */
int prefilter_info(int mc, int n) {
    if (n < 1) return n;
    int cnt = (n - 1 < 8 ? n - 1 : 8) + 1;
    static int lim[12];   /* 배포 엔진처럼 앞 값을 지우지 않음 (있음=0 이면 값은 안 씀) */
    for (int k = 0; k < cnt; k++) { int h = limitsFor(mc, idsBuf[k], lim); outBuf[k * 13] = h; memcpy(&outBuf[k * 13 + 1], lim, sizeof lim); }
    return n;
}
int g_lastCx, g_lastCz;
// conservative climate pre-check. returns 0 when some requested biome surely cannot appear.
int prefilter(int mc, int n, int R, int step, int cx, int cz, int margin) {
    static const int order[5] = {NP_CONTINENTALNESS, NP_TEMPERATURE, NP_HUMIDITY, NP_EROSION, NP_WEIRDNESS};
    int lims[16][12]; int has[16];
    for (int i = 0; i < n; i++) has[i] = limitsFor(mc, idsBuf[i], lims[i]);
    if (R < 0) {   /* 배포 엔진 복구: 거리 없이 부르면 처음 걸리는 기후 노이즈만 준비하고 0 (걸리는 게 없으면 1) */
        for (int oi = 0; oi < 5; oi++) { int p = order[oi];
            for (int i = 0; i < n; i++) if (has[i] && (lims[i][2*p] != INT_MIN || lims[i][2*p+1] != INT_MAX)) { setClimateParaSeed(&PB, G.seed, 0, p, -1); return 0; } }
        return n < 1 ? 0 : 1;
    }
    long long R2 = (long long)R * R;
    for (int oi = 0; oi < 5; oi++) {
        int p = order[oi];
        int need = 0, okMask = 0;
        for (int i = 0; i < n; i++)
            if (has[i] && (lims[i][2*p] != INT_MIN || lims[i][2*p+1] != INT_MAX)) need |= 1 << i;
        if (!need) continue;
        setClimateParaSeed(&PB, G.seed, 0, p, -1);
        for (int x = -R; x <= R && okMask != need; x += step)
            for (int z = -R; z <= R; z += step) {
                if ((long long)x*x + (long long)z*z > R2) continue;
                double v = sampleClimatePara(&PB, 0, (cx + x) / 4.0, (cz + z) / 4.0) * 10000.0;
                for (int i = 0; i < n; i++) {
                    if (!(need >> i & 1) || (okMask >> i & 1)) continue;
                    double lo = lims[i][2*p] == INT_MIN ? -1e18 : lims[i][2*p] - margin;
                    double hi = lims[i][2*p+1] == INT_MAX ? 1e18 : lims[i][2*p+1] + margin;
                    if (v >= lo && v <= hi) okMask |= 1 << i;
                }
                if (okMask == need) break;
            }
        if (okMask != need) return 0;
    }
    return 1;
}

/* ---------- structures ---------- */
static int sidsBuf[16];
int *sids_ptr(void) { return sidsBuf; }
static int floorDiv(int a, int b) { return a >= 0 ? a / b : -((-a + b - 1) / b); }

/* 베드락 구조물 바이옴 검사: (x,y,z) 둘레 r칸을 4칸 간격으로 (x,z,y 모두) 본 바이옴이 전부 set 안 */
static int bedBiomesOnly(int x, int y, int z, int r, int (*ok)(int, int), int arg) {
    int y0 = y - r < -64 ? -64 : y - r, y1 = y + r > 319 ? 319 : y + r;
    for (int bx = x - r; bx <= x + r; bx += 4) for (int bz = z - r; bz <= z + r; bz += 4) for (int by = y0; by <= y1; by += 4)
        if (!ok(getBiomeAt(&G, 4, bx >> 2, by >> 2, bz >> 2), arg)) return 0;
    return 1;
}
static int okTreasure(int b, int a) { (void)a; return b == beach || b == snowy_beach || b == stone_shore || b == mushroom_field_shore; }
static int okSame(int b, int a) { return b == a; }
static int okDeep(int b, int a) { (void)a; return b == deep_ocean || b == deep_cold_ocean || b == deep_lukewarm_ocean || b == deep_warm_ocean || b == deep_frozen_ocean; }
static int okWater(int b, int a) { (void)a; return okDeep(b, 0) || b == ocean || b == cold_ocean || b == frozen_ocean || b == lukewarm_ocean || b == warm_ocean || b == frozen_river || b == river; }
static int prelimSurfaceQ(int qx, int qz);
static int bedStructY(int cx, int cz) { int y = prelimSurfaceQ(cx * 4, cz * 4); return y == 0x7FFF ? 1 : y; }
static int bedMonumentChunk(int cx, int cz) {
    int y = bedStructY(cx, cz), x = cx * 16 + 8, z = cz * 16 + 8;
    return bedBiomesOnly(x, y, z, 16, okDeep, 0) && bedBiomesOnly(x, y, z, 29, okWater, 0);
}
static int bedrockOceanOK(int st, int cx, int cz) {
    int y = bedStructY(cx, cz), x = cx * 16 + 8, z = cz * 16 + 8;
    if (st == Treasure) return bedBiomesOnly(x, y + 4, z, 3, okTreasure, 0);   /* 한 칸(4블록) 위에서 봐야 월드와 맞음: 바로 아래에 얼음 동굴이 있어도 생김 (보물 403곳 모두 일치, 2026-12-22) */
    if (st == Monument) return bedMonumentChunk(cx, cz);
    /* 난파선 */
    int b = getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2);
    int beachy = b == beach || b == snowy_beach || b == mushroom_field_shore;
    int ok = beachy || b == ocean || b == deep_ocean || b == cold_ocean || b == deep_cold_ocean || b == lukewarm_ocean || b == deep_lukewarm_ocean || b == frozen_ocean || b == deep_frozen_ocean || b == warm_ocean;
    if (!ok) return 0;
    if (!bedBiomesOnly(x, y, z, beachy ? 10 : 20, okSame, b)) return 0;
    /* 둘레 청크(-5 ~ +4)에 바다 신전이 있으면 안 생김 */
    BConf c; bedrockConf(Monument, G.mc, &c);
    for (int rx = floorDiv(cx - 5, c.region); rx <= floorDiv(cx + 4, c.region); rx++) for (int rz = floorDiv(cz - 5, c.region); rz <= floorDiv(cz + 4, c.region); rz++) {
        Pos p; if (!bedrockStructPos(Monument, G.mc, G.seed, rx, rz, &p)) continue;
        int mx = p.x >> 4, mz = p.z >> 4;
        if (mx >= cx - 5 && mx <= cx + 4 && mz >= cz - 5 && mz <= cz + 4 && bedMonumentChunk(mx, mz)) return 0;
    }
    return 1;
}


static int surfaceY(int x, int z);
/* 베드락 마을 바이옴 (베드락 전용 서버 방식): 청크 모서리 예비 땅 높이에서 청크 가운데 ±2칸 8곳 */
static int prelimSurfaceQ(int qx, int qz);
static int bedVillageBiomes(int cx, int cz) {
    int y = prelimSurfaceQ(cx * 4, cz * 4); if (y == 0x7FFF) y = 1;
    int x0 = cx * 16 + 8, z0 = cz * 16 + 8;
    for (int dx = -2; dx <= 2; dx += 4) for (int dz = -2; dz <= 2; dz += 4) for (int dy = -2; dy <= 2; dy += 4) {
        int b = getBiomeAt(&G, 4, (x0 + dx) >> 2, (y + dy) >> 2, (z0 + dz) >> 2);
        if (!(b == plains || b == desert || b == savanna || b == snowy_plains || b == taiga || b == meadow || b == snowy_taiga)) return 0;
    }
    return 1;
}
static int bedExact = 1; void set_bedexact(int v) { bedExact = v; }
/* 베드락 땅 위 구조물 검사 (베드락 전용 서버 방식): 예비 땅 높이의 바이옴 */
static int okMansion(int b, int a) { (void)a; return b == pale_garden || b == dark_forest || b == dark_forest_hills || b == dripstone_caves || b == lush_caves || b == sulfur_caves; }
static int okRuin(int b) { return b == ocean || b == deep_ocean || b == cold_ocean || b == deep_cold_ocean || b == frozen_ocean || b == deep_frozen_ocean || b == warm_ocean || b == deep_warm_ocean || b == lukewarm_ocean || b == deep_lukewarm_ocean; }
static int scatterKind(int b) {
    if (b == desert || b == desert_hills) return Desert_Pyramid;
    if (b == jungle || b == jungle_hills) return Jungle_Temple;
    if (b == swamp || b == swamp_hills) return Swamp_Hut;
    if (b == snowy_tundra || b == snowy_taiga || b == snowy_slopes) return Igloo;
    return -1;
}
static int okOutpost(int b) { return b == plains || b == sunflower_plains || b == savanna || b == snowy_tundra || b == taiga || b == taiga_hills || b == snowy_taiga || b == snowy_taiga_hills || b == desert || b == meadow || b == frozen_peaks || b == jagged_peaks || b == stony_peaks || b == snowy_slopes || b == cherry_grove || b == grove; }
static int bedSeaChunk(int cx, int cz);
static int bedrockLandOK(int st, int cx, int cz) {
    int x = cx * 16 + 8, z = cz * 16 + 8;
    if (st == Mansion) return bedBiomesOnly(x, bedStructY(cx, cz), z, 32, okMansion, 0);
    if (st == Outpost) { int y = bedStructY(cx, cz); return okOutpost(getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2)); }
    if (st == Ocean_Ruin) {
        int y = bedStructY(cx, cz); if (!okRuin(getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2))) return 0;
        BConf c; bedrockConf(Monument, G.mc, &c);
        for (int rx = floorDiv(cx - 5, c.region); rx <= floorDiv(cx + 4, c.region); rx++) for (int rz = floorDiv(cz - 5, c.region); rz <= floorDiv(cz + 4, c.region); rz++) {
            Pos p; if (!bedrockStructPos(Monument, G.mc, G.seed, rx, rz, &p)) continue;
            int mx = p.x >> 4, mz = p.z >> 4;
            if (mx >= cx - 5 && mx <= cx + 4 && mz >= cz - 5 && mz <= cz + 4 && bedMonumentChunk(mx, mz)) return 0;
        }
        int y0 = prelimSurfaceQ(cx * 4, cz * 4); if (y0 == 0x7FFF) y0 = 0;
        return okRuin(getBiomeAt(&G, 4, x >> 2, y0 >> 2, z >> 2));
    }
    /* 사원 4종: 테스트 높이(땅 없으면 0)와 시작 높이(땅 없으면 1)의 바이옴 종류 */
    int y = prelimSurfaceQ(cx * 4, cz * 4), ty = y == 0x7FFF ? 0 : y, sy = y == 0x7FFF ? 1 : y;
    if (scatterKind(getBiomeAt(&G, 4, x >> 2, ty >> 2, z >> 2)) < 0) return 0;
    return scatterKind(getBiomeAt(&G, 4, x >> 2, sy >> 2, z >> 2)) == st && (G.mc < MC_1_18 || bedSeaChunk(cx, cz));
}
int sampleBiomeNoiseYB(const BiomeNoise *bn, int x, int yb, int z);
int wg_height(int x, int z); static int surfaceY(int x, int z);
/* 자바 1.18 이상: 게임과 같은 방식의 땅 높이·바이옴 검사 (26.4.1 서버의 구조물 생성 코드와 시드 8개로 대조, 2026-12-22) */
static int jcen(int o, int d) { return (2 * o + d) / 2; }   /* 게임의 (min + max) / 2: 음수에서 0쪽으로 자름 */
static int javaTerrainOK(int st, int x, int z) {
    x &= ~15; z &= ~15; int sx, sz, lim = 64;   /* wg_height = 땅 바로 위 칸. 사원: 해수면(63) 이상, 저택: 60 이상 */
    if (st == Desert_Pyramid) sx = sz = 21; else if (st == Jungle_Temple) { sx = 12; sz = 15; }
    else { uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); int rot = nextInt(&r, 4); x += 7; z += 7; sx = rot == 1 || rot == 2 ? -5 : 5; sz = rot == 2 || rot == 3 ? -5 : 5; lim = 61; }
    return wg_height(x, z) >= lim && wg_height(x + sx, z + sz) >= lim && wg_height(x, z + sz) >= lim && wg_height(x + sx, z) >= lim;
}
static int javaStartBiome(int st, int x, int z) {   /* 길의 잔해, 버려진 야영지: 시작 조각 가운데의 땅 높이에서 본 바이옴 */
    x &= ~15; z &= ~15; uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); int rot = nextInt(&r, 4), w, d, dy;
    if (st == Trail_Ruins) { w = d = nextInt(&r, 5) < 2 ? 4 : 6; dy = -15; } else { int k = nextInt(&r, 10); w = k == 2 || k == 7 ? 5 : 7; d = 7; dy = 0; }
    int ox = rot == 0 ? w : rot == 1 ? -d : rot == 2 ? -w : d, oz = rot == 0 ? d : rot == 1 ? w : rot == 2 ? -d : -w, cx = jcen(x, ox), cz = jcen(z, oz);
    /* 정확한 땅 높이는 느려서, 하늘 높이와 어림한 땅 높이에서 둘 다 안 되면 먼저 뺌 */
    int b = getBiomeAt(&G, 4, cx >> 2, 320 >> 2, cz >> 2);
    if (!isViableFeatureBiome(G.mc, st, b) && !isViableFeatureBiome(G.mc, st, getBiomeAt(&G, 4, cx >> 2, (surfaceY(cx, cz) + dy) >> 2, cz >> 2))) return -1;
    return getBiomeAt(&G, 4, cx >> 2, (wg_height(cx, cz) + dy) >> 2, cz >> 2);
}
/* 자바 버려진 야영지 종류 (번호는 bed_camp와 같고, 상자 난수 번호 = 40000 + 종류). 바이옴 18개와 하나씩 짝. 없으면 -1 */
__attribute__((export_name("java_camp"))) int java_camp(int x, int z) {
    StructureSaltConfig s; int b = G_ED || G.mc < MC_26_3 ? -1 : javaStartBiome(Abandoned_Camp, x, z);
    return b >= 0 && isViableFeatureBiome(G.mc, Abandoned_Camp, b) && getStructureSaltConfig(Abandoned_Camp, G.mc, b, &s) ? (int)s.decoratorIndex : -1;
}
/* 베드락 버려진 야영지 종류: 시작 천막 가운데의 땅 높이 바이옴에 맞는 종류. 맞는 종류가 여럿인 바이옴 4개는 게임처럼 18개 중에서 하나씩 뽑아 처음 맞는 것 (월드 27곳 모두 일치)
   0 대나무 정글 1 자작나무 숲 2 벚나무 숲 3 얼룩덜룩한 숲 4 꽃 숲 5 숲 6 목초지 7 자작나무 원시림 8 소나무 원시 타이가 9 가문비나무 원시 타이가 10 창백한 정원 11 사바나 12 눈 덮인 타이가 13 듬성듬성한 정글 14 늪 15 타이가 16 바람이 세찬 숲 17 나무가 우거진 악지, 없으면 -1 */
static int surfaceY(int x, int z);
static int bedCampOK(int b) { return b == bamboo_jungle || b == birch_forest || b == cherry_grove || b == dappled_forest || b == flower_forest || b == forest || b == meadow || b == pale_garden || b == savanna || b == jungle_edge || b == swamp || b == taiga || b == wooded_mountains || b == wooded_badlands_plateau || b == tall_birch_forest || b == giant_tree_taiga || b == giant_spruce_taiga || b == snowy_taiga; }
int bed_camp(int x, int z) {
    x &= ~15; z &= ~15; uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); int rot = nextInt(&r, 4), k = nextInt(&r, 10), w = k == 3 || k == 8 ? 6 : 8;   /* 천막 순서 1, 10, 2, 3, …: 3번과 8번만 폭 6 */
    int ox = rot & 1 ? 8 : w, oz = rot & 1 ? w : 8, cx = x + (rot == 1 || rot == 2 ? 1 - ox : 0) + ox / 2, cz = z + (rot >= 2 ? 1 - oz : 0) + oz / 2;   /* 가운데 = 작은 쪽 끝 + 크기의 절반 (자바는 반 칸을 버리지만 베드락은 올림) */
    if (!bedCampOK(getBiomeAt(&G, 4, cx >> 2, 320 >> 2, cz >> 2)) && !bedCampOK(getBiomeAt(&G, 4, cx >> 2, surfaceY(cx, cz) >> 2, cz >> 2))) return -1;   /* 정확한 땅 높이는 느려서 먼저 거름 */
    int y = wg_height(cx, cz); outBuf[0] = y;
    uint32_t ok; switch (getBiomeAt(&G, 4, cx >> 2, y >> 2, cz >> 2)) {
    case bamboo_jungle: return 0; case birch_forest: return 1; case cherry_grove: return 2; case dappled_forest: return 3; case flower_forest: return 4; case forest: return 5; case meadow: return 6;
    case pale_garden: return 10; case savanna: return 11; case jungle_edge: return 13; case swamp: return 14; case taiga: return 15; case wooded_mountains: return 16; case wooded_badlands_plateau: return 17;
    case tall_birch_forest: ok = 1u << 1 | 1u << 7; break; case giant_tree_taiga: ok = 1u << 8 | 1u << 15; break; case giant_spruce_taiga: ok = 1u << 8 | 1u << 9 | 1u << 15; break; case snowy_taiga: ok = 1u << 12 | 1u << 15; break;
    default: return -1; }
    int l[18]; for (int i = 0; i < 18; i++) l[i] = i;
    r = chunkGenerateRnd(G.seed, x >> 4, z >> 4);
    for (int n = 18; n > 0; n--) { int i = nextInt(&r, n), t = l[i]; if (ok >> t & 1) return t; for (; i < n - 1; i++) l[i] = l[i + 1]; }
    return -1;
}
/* 자바 1.18 이상 마을 종류: 게임처럼 청크 난수로 5종의 순서를 뽑고, 종류마다 그 중심 조각 가운데의 실제 땅 높이 바이옴을 봄.
   처음 맞는 종류가 그 마을 (26.4.1 서버의 구조물 생성 코드와 대조, 2026-12-22). 반환: 0 평원 1 사막 2 사바나 3 타이가 4 설원, 없으면 -1 */
static int javaVillage(int x, int z, StructureVariant *out) {
    static uint64_t lseed; static int lx, lz, lmc = -1, lres; static StructureVariant lsv;   /* 바로 전에 물은 마을은 다시 계산하지 않음 */
    if (lmc == G.mc && lseed == G.seed && lx == x && lz == z) { if (out && lres >= 0) *out = lsv; return lres; }
    int res = -1;
    static const int BI[5] = { plains, desert, savanna, snowy_tundra, taiga }, TY[5] = { 0, 1, 2, 4, 3 };
    int cx = x >> 4, cz = z >> 4, left[5] = { 0, 1, 2, 3, 4 }; uint64_t r = chunkGenerateRnd(G.seed, cx, cz);
    for (int n = 5; n > 0; n--) {
        int k = nextInt(&r, n), t = left[k]; for (int i = k; i < n - 1; i++) left[i] = left[i + 1];
        StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, Village, G.mc, G.seed, x, z, BI[t]);
        int bx = jcen(cx * 16 + sv.x, sv.sx - 1), bz = jcen(cz * 16 + sv.z, sv.sz - 1), hi = getBiomeAt(&G, 4, bx >> 2, 320 >> 2, bz >> 2);
        #define VOK(b) ((b) == BI[t] || (BI[t] == plains && (b) == meadow))
        /* 땅 위 바이옴은 높이와 상관없이 같고 동굴 바이옴만 사이에 끼어듦. 하늘 높이에서 안 맞으면 바로 넘어가고,
           맞으면 어림한 땅 위아래를 32칸마다 보고 하나라도 다를 때만 느린 정확한 땅 높이를 계산 */
        if (!VOK(hi)) continue;
        int ok = 1, sy = surfaceY(bx, bz);
        for (int y = sy + 32; ok && y >= sy - 64; y -= 32) ok = VOK(getBiomeAt(&G, 4, bx >> 2, y >> 2, bz >> 2));
        if (!ok) ok = VOK(getBiomeAt(&G, 4, bx >> 2, wg_height(bx, bz) >> 2, bz >> 2));
        if (ok) { lsv = sv; if (out) *out = sv; res = TY[t]; break; }
        #undef VOK
    }
    lseed = G.seed; lmc = G.mc; lx = x; lz = z; lres = res; return res;
}
static int jpNew(void); static int javaPortal(int x, int z);   /* java_portal.h */
int wg_height(int x, int z);
/* 자바 1.18+: 게임은 구조물이 놓일 높이에서 바이옴을 봄. 동굴 바이옴이 땅 위까지 올라온 자리에는 안 생김 (26.4.1 생성 코드, 시드 215개로 확인) */
static int javaTopCave(int x, int z) {
    x = (x >> 4) * 16 + 8; z = (z >> 4) * 16 + 8; int id = getBiomeAt(&G, 4, x >> 2, (wg_height(x, z) - 1) >> 2, z >> 2);
    return id == dripstone_caves || id == lush_caves || id == deep_dark || id == 187 || id == 189;   /* 187 유황 동굴, 189 얼음 동굴 */
}
static int viableAt(int st, int x, int z) {
    if (st == Ruined_Portal && jpNew()) return javaPortal(x, z) >= 0;
    if (G_ED && st == Ancient_City) return sampleBiomeNoiseYB(&G.bn, (x >> 4) * 4, -27, (z >> 4) * 4) == deep_dark;   /* 베드락 고대 도시: 청크 모서리 쿼트, 블록 Y -27 깊이 (실측 231곳 일치) */
    if (G_ED && (st == Treasure || st == Shipwreck || st == Monument)) return bedrockOceanOK(st, x >> 4, z >> 4);   /* 베드락: 예비 땅 높이에서 둘레 바이옴 검사 */
    if (G_ED && bedExact && (st == Desert_Pyramid || st == Jungle_Temple || st == Swamp_Hut || st == Igloo || st == Mansion || st == Outpost || st == Ocean_Ruin)) return bedrockLandOK(st, x >> 4, z >> 4);
    if (G_ED && bedExact && (st == Ruined_Portal)) return 1;   /* 베드락: 폐허 포털은 지역마다 하나씩 */
    if (G_ED && (st == Desert_Pyramid || st == Jungle_Temple || st == Swamp_Hut || st == Igloo)) { int id = getBiomeAt(&G, 4, x >> 2, 64 >> 2, z >> 2); if (id >= 0 && isViableFeatureBiome(G.mc, st, id)) return 1; }   /* 베드락 사원: Y64 바이옴도 인정 (아니면 자바 검사) */
    if (G_ED && st == Mansion) {   /* 베드락 저택: 반경 32칸 안이 전부 어두운 숲이어야 함 (월드 대조) */
        for (int dz = -32; dz <= 32; dz += 8) for (int dx = -32; dx <= 32; dx += 8) { if (dx * dx + dz * dz > 32 * 32) continue;
            int id = getBiomeAt(&G, 4, (x + dx) >> 2, 64 >> 2, (z + dz) >> 2); if (id != dark_forest && id != pale_garden) return 0; }
        return 1; }
    if (G_ED && bedExact && st == Village) return bedVillageBiomes(x >> 4, z >> 4);
    if (G_ED && st == Village) { int id = getBiomeAt(&G, 4, x >> 2, 320 >> 2, z >> 2); if (id == snowy_taiga) return 1; }   /* 베드락: 눈 덮인 타이가에도 마을 */
    if (G_ED && st == Outpost) { int id = getBiomeAt(&G, 4, x >> 2, 320 >> 2, z >> 2); return id >= 0 && isViableFeatureBiome(G.mc, st, id); }   /* 마을 거리 검사 없음 */
    if (st == Trail_Ruins || st == Abandoned_Camp) {
        /* 바이옴 검사 지점 보정 (월드 파일 대조): 길의 잔해는 청크 시작 지점,
           버려진 캠프는 회전에 따라 시작 지점 또는 한 칸(4블록) 서쪽/북쪽 */
        if (G.mc < (st == Trail_Ruins ? MC_1_20 : MC_26_3)) return 0;
        if (!G_ED) { int id = javaStartBiome(st, x, z); return id >= 0 && isViableFeatureBiome(G.mc, st, id); }
        if (st == Abandoned_Camp) return bed_camp(x, z) >= 0;
        if (st == Trail_Ruins && G.mc >= MC_1_20) {   /* 베드락 길의 잔해: 시작 조각(폭 4 또는 6) 가운데의 땅에서 14칸 아래 바이옴. 26.71 월드 8개 1,000곳 중 993곳 일치 (2026-12-27) */
            int bx = x & ~15, bz = z & ~15; uint64_t r = chunkGenerateRnd(G.seed, bx >> 4, bz >> 4); int rot = nextInt(&r, 4), w = nextInt(&r, 5) < 2 ? 4 : 6;
            int cx = bx + (rot == 1 || rot == 2 ? 1 - w : 0) + w / 2, cz = bz + (rot >= 2 ? 1 - w : 0) + w / 2;
            int id = getBiomeAt(&G, 4, cx >> 2, (wg_height(cx, cz) - 14) >> 2, cz >> 2); return id >= 0 && isViableFeatureBiome(G.mc, st, id);
        }
        int qx = x >> 2, qz = z >> 2, by = 320;
        int id = getBiomeAt(&G, 4, qx, by >> 2, qz);
        if (id < 0 || !isViableFeatureBiome(G.mc, st, id)) return 0;
        return isViableStructureTerrain(st, &G, x, z);
    }
    if (!G_ED && G.mc >= MC_1_18 && st == Village) return javaVillage(x, z, 0) >= 0;
    if (!isViableStructurePos(st, &G, x, z, 0)) return 0;
    if (!G_ED && G.mc >= MC_1_18 && (st == Desert_Pyramid || st == Jungle_Temple || st == Mansion)) return javaTerrainOK(st, x, z) && !javaTopCave(x, z);
    if (!G_ED && G.mc >= MC_1_18 && (st == Igloo || st == Treasure) && javaTopCave(x, z)) return 0;
    if (!isViableStructureTerrain(st, &G, x, z)) return 0;
    return 1;
}

/* ===== 베드락 엔드 유적 자리 =====
 * 처음 3개: MT(시드)로 각도·거리를 뽑고 나선으로 돌며 16x16청크 안의 마을 시작 청크를 찾음 (찾으면 108° 돌고 8청크 멀리, 못 찾으면 45°, 4청크).
 * 나머지: 200청크 칸마다 MT(시드 + 97858791 + 칸가운데x·-1683231919 + 칸가운데z·-1100435783), 자리 50+n%100, 다음 소수 < 0.25 이면 있음 */
static int bshF[3][2], bshFN = -1;
static int bshVMode = 1, bshYC = 0, bshYS = 0; void set_bshv(int m) { bshVMode = m & 15; bshYC = (m >> 4) & 1; bshYS = (m >> 8) - 32; if (!(m >> 8)) bshYS = 0; bshFN = -1; }
static int surfaceY(int x, int z);
static int prelimSurfaceQ(int qx, int qz);
static float bshSin[65536]; static int bshSinInit = 0;
static int bshVillageChunk(int cx, int cz) {
    BConf c; bedrockConf(Village, G.mc, &c);
    int rx = floorDiv(cx, c.region), rz = floorDiv(cz, c.region);
    Pos p; if (!bedrockStructPos(Village, G.mc, G.seed, rx, rz, &p)) return 0;
    if ((p.x >> 4) != cx || (p.z >> 4) != cz) return 0;
    if (bshVMode == 0) return viableAt(Village, p.x, p.z);
    /* 베드락: 청크 모서리 기둥의 대략 땅 높이에서, 청크 가운데 ±2칸 (x,y,z 각 2점, 8곳) 바이옴이 모두 마을 바이옴 */
    int y = bshYC == 0 && bshYS == 0 ? prelimSurfaceQ(cx * 4, cz * 4) : (bshYC ? surfaceY(cx * 16 + 8, cz * 16 + 8) : surfaceY(cx * 16, cz * 16)) + bshYS, x0 = cx * 16 + 8, z0 = cz * 16 + 8;
    if (y == 0x7FFF) y = 1;
    for (int dx = -2; dx <= 2; dx += 4) for (int dz = -2; dz <= 2; dz += 4) for (int dy = -2; dy <= 2; dy += 4) {
        int b = getBiomeAt(&G, 4, (x0 + dx) >> 2, (y + dy) >> 2, (z0 + dz) >> 2);
        int ok = b == plains || b == desert || b == savanna || b == snowy_plains || b == taiga || b == meadow || b == snowy_taiga;
        if (bshVMode >= 2) ok = ok || b == sunflower_plains || b == savanna_plateau;
        if (bshVMode >= 3) ok = ok || b == cherry_grove;
        if (!ok) return 0;
    }
    return 1;
}
static uint64_t bshFSeed; static int bshFMc;
static void bshFirst(void) {
    if (bshFN >= 0 && bshFSeed == G.seed && bshFMc == G.mc) return;
    if (!bshSinInit) { for (int i = 0; i < 65536; i++) bshSin[i] = (float)sin(i * 3.141592653589793 * 2.0 / 65536.0); bshSinInit = 1; }
    bshFN = 0; bshFSeed = G.seed; bshFMc = G.mc;
    BMT r; bmtSeed(&r, (uint32_t)G.seed);
    float angle = (float)(bmtFloat(&r) * 6.2831855f); int dist = bmtInt(&r, 16) + 40;
    for (int i = 0; i < 1000 && bshFN < 3; i++) {
        float a = angle * 10430.378f;
        float fx = (float)dist * bshSin[(uint16_t)(int32_t)(a + 16384.0f)], fz = (float)dist * bshSin[(uint16_t)(int32_t)a];
        int cx = (int)floorf(fx), cz = (int)floorf(fz), found = 0;
        for (int x = cx - 8; x <= cx + 7 && !found; x++) for (int z = cz - 8; z <= cz + 7; z++)
            if (bshVillageChunk(x, z)) { bshF[bshFN][0] = x; bshF[bshFN][1] = z; bshFN++; found = 1; break; }
        if (found) { angle = angle + 1.8849558f; dist += 8; } else { angle = angle + 0.7853982f; dist += 4; }
    }
}
static int bshCell(int gx, int gz, int *ox, int *oz) {
    int mx = gx * 200 + 100, mz = gz * 200 + 100;
    if ((uint32_t)(mx * mx + mz * mz) < 100) return 0;
    BMT r; bmtSeed(&r, (uint32_t)G.seed + 97858791u + (uint32_t)(mx * -1683231919) + (uint32_t)(mz * -1100435783));
    int x = bmtInt(&r, 100) + 200 * gx + 50, z = bmtInt(&r, 100) + 200 * gz + 50;
    if (!((double)bmtNext(&r) * (1.0 / 4294967296.0) < 0.25)) return 0;
    if ((uint32_t)(x * x + z * z) < 100) return 0;
    *ox = x; *oz = z; return 1;
}
/* 블록 사각형 안의 베드락 엔드 유적 (계단 자리 = 청크 + 4) */
static int bshList(int x0, int z0, int x1, int z1, int *xs, int *zs, int max) {
    bshFirst(); int n = 0;
    for (int i = 0; i < bshFN && n < max; i++) { int x = bshF[i][0] * 16 + 4, z = bshF[i][1] * 16 + 4; if (x >= x0 && x <= x1 && z >= z0 && z <= z1) { xs[n] = x; zs[n] = z; n++; } }
    int g0x = floorDiv(x0 >> 4, 200), g1x = floorDiv(x1 >> 4, 200), g0z = floorDiv(z0 >> 4, 200), g1z = floorDiv(z1 >> 4, 200);
    for (int gx = g0x; gx <= g1x; gx++) for (int gz = g0z; gz <= g1z && n < max; gz++) {
        int cx, cz; if (!bshCell(gx, gz, &cx, &cz)) continue;
        int dup = 0; for (int i = 0; i < bshFN; i++) if (bshF[i][0] == cx && bshF[i][1] == cz) dup = 1;
        int x = cx * 16 + 4, z = cz * 16 + 4;
        if (!dup && x >= x0 && x <= x1 && z >= z0 && z <= z1) { xs[n] = x; zs[n] = z; n++; }
    }
    return n;
}
int dbg_prelim(int qx, int qz) { return prelimSurfaceQ(qx, qz); }
int dbg_vill(int cx, int cz, int mode) { int m = bshVMode; bshVMode = mode; int r = bshVillageChunk(cx, cz); bshVMode = m; return r; }
int bsh_test(int x0, int z0, int x1, int z1) { static int xs[4096], zs[4096]; int n = bshList(x0, z0, x1, z1, xs, zs, 60); for (int i = 0; i < n; i++) { outBuf[i * 2] = xs[i]; outBuf[i * 2 + 1] = zs[i]; } return n; }
/* nearest viable instance of structure st within R of (cx,cz). returns squared distance or -1 */
static long long nearestStruct(int st, int R, int cx, int cz, int *ox, int *oz, int anyOk) {
    long long R2 = (long long)R * R, best = -1;
    if (st == Stronghold && G_ED) {
        static int xs[512], zs[512]; int n = bshList(cx - R, cz - R, cx + R, cz + R, xs, zs, 512);
        for (int i = 0; i < n; i++) { long long dx = xs[i] - cx, dz = zs[i] - cz, d2 = dx*dx + dz*dz; if (d2 <= R2 && (best < 0 || d2 < best)) { best = d2; *ox = xs[i]; *oz = zs[i]; } }
        return best;
    }
    if (st == Stronghold) {
        StrongholdIter sh; initFirstStronghold(&sh, G.mc, G.seed);
        for (int i = 0; i < 128; i++) {
            int more = nextStronghold(&sh, &G);
            long long dx = sh.pos.x - cx, dz = sh.pos.z - cz, d2 = dx*dx + dz*dz;
            if (d2 <= R2 && (best < 0 || d2 < best)) { best = d2; *ox = sh.pos.x; *oz = sh.pos.z; if (anyOk) return best; }
            if (!more) break;
            long long ax = sh.nextapprox.x, az = sh.nextapprox.z;
            double od = sqrt((double)(ax*ax + az*az)), cd = sqrt((double)cx*cx + (double)cz*cz);
            if (od - 200 > cd + R) break; // later rings are only further away
        }
        return best;
    }
    StructureConfig sc;
    if (!getStructureConfig(st, G.mc, &sc)) return -1;
    int rs = sc.regionSize * 16;
    int rx0 = floorDiv(cx - R, rs), rx1 = floorDiv(cx + R, rs);
    int rz0 = floorDiv(cz - R, rs), rz1 = floorDiv(cz + R, rs);
    for (int rx = rx0; rx <= rx1; rx++)
        for (int rz = rz0; rz <= rz1; rz++) {
            Pos p;
            if (!getStructurePos(st, G.mc, G.seed, rx, rz, &p)) continue;
            long long dx = p.x - cx, dz = p.z - cz, d2 = dx*dx + dz*dz;
            if (d2 > R2 || (best >= 0 && d2 >= best)) continue;
            if (!viableAt(st, p.x, p.z)) continue;
            best = d2; *ox = p.x; *oz = p.z;
            if (anyOk) return best;
        }
    return best;
}
static int isqrtll(long long d) { int r = (int)sqrt((double)d); while ((long long)r*r > d) r--; while ((long long)(r+1)*(r+1) <= d) r++; return r; }

#define NOY (-32768)
static int rectBuf[4 * 4096];
int *rect_ptr(void) { return rectBuf; }
static int rcnt, rmax, rx0_, rz0_, rx1_, rz1_;
static void emit(int x, int y, int z, int flag) {
    if (rcnt >= rmax) return;
    if (x < rx0_ || x > rx1_ || z < rz0_ || z > rz1_) return;
    rectBuf[rcnt*4] = x; rectBuf[rcnt*4+1] = y; rectBuf[rcnt*4+2] = z; rectBuf[rcnt*4+3] = flag; rcnt++;
}
static Piece pieces[1024];
extern uint64_t g_mineshaftRng, g_fortressRng, g_strongholdRng;
extern int g_spiderN, g_spiderX[64], g_spiderY[64], g_spiderZ[64];

/* 1.18+ mineshaft: biome at (chunk middle x, y50, chunk min z); returns 0 if not generated, else 1 (+mesa flag in *mesa) */
static int mineshaftYOffset(int n, int mesa);
/* 1.19 이상: 게임은 폐광과 악지 폐광 중 하나를 난수로 먼저 골라 놓을 높이의 바이옴을 보고, 안 맞으면 다른 쪽을 봄.
 * 악지 땅속의 동굴 바이옴 때문에 y 50만 보면 악지 폐광을 땅속 폐광으로 잘못 봄 (26.4.1 서버로 확인, 2026-12-27) */
static int mineshaftPick(int cx, int cz, int *mesa) {
    static struct { uint64_t s; int x, z, mc; int8_t v; uint8_t ok; } C[256]; int h = (cx * 31 + cz * 17) & 255;
    if (!C[h].ok || C[h].s != G.seed || C[h].x != cx || C[h].z != cz || C[h].mc != G.mc) {
        int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz), v = 0;
        uint64_t r, a, b; setSeed(&r, G.seed); a = nextLong(&r); b = nextLong(&r); setSeed(&r, (cx * a) ^ (cz * b) ^ G.seed); int t = nextInt(&r, 2);
        for (int k = 0; k < 2 && !v; k++, t ^= 1) {
            if (t) { int c = getBiomeAt(&G, 4, (cx * 16 + 8) >> 2, 64 >> 2, (cz * 16) >> 2), d = getBiomeAt(&G, 4, (cx * 16 + 8) >> 2, 160 >> 2, (cz * 16) >> 2);   /* 악지 폐광은 y 63 위. 둘 다 악지가 아니면 높이를 안 구함 (느림) */
                if (c != badlands && c != eroded_badlands && c != wooded_badlands && d != badlands && d != eroded_badlands && d != wooded_badlands) continue; }
            int y = 50 + mineshaftYOffset(np, t), q = getBiomeAt(&G, 4, (cx * 16 + 8) >> 2, y >> 2, (cz * 16) >> 2), bad = q == badlands || q == eroded_badlands || q == wooded_badlands;
            if (t ? bad : !bad && q != deep_dark && isOverworld(G.mc, q)) v = t + 1; }
        C[h].s = G.seed; C[h].x = cx; C[h].z = cz; C[h].mc = G.mc; C[h].v = v; C[h].ok = 1; }
    *mesa = C[h].v == 2; return C[h].v > 0;
}
static int mineshaftBiome(int cx, int cz, int *mesa) {
    if (G.mc >= MC_1_19) return mineshaftPick(cx, cz, mesa);
    int b = getBiomeAt(&G, 4, (cx * 16 + 8) >> 2, 50 >> 2, (cz * 16) >> 2);
    if (b == deep_dark || !isOverworld(G.mc, b)) return 0;
    *mesa = (b == badlands || b == eroded_badlands || b == wooded_badlands);
    return 1;
}
static int oceanFloorWG(int x, int z);
static int surfaceY(int x, int z) {
    if (curDim == DIM_END) return getEndSurfaceHeight(G.mc, G.seed, x, z);
    if (G.mc < MC_1_18) return 64;   /* 1.18 전 지형은 계산하지 않음 (바이옴 확인용 높이만) */
    float y = 0; mapApproxHeight(&y, NULL, &G, NULL, x >> 2, z >> 2, 1, 1); return (int)y;
}
/* 구조물의 종류를 정하는 바이옴. 자바 난파선은 청크 가운데를 봄: 바다 배 20가지, 해변 배 11가지 (26.4.1 게임 코드의 2,100척 모두 일치. 모서리로 보면 59척이 틀림) */
static int structBiome(int st, int x, int z) { if (st == Shipwreck && !G_ED) { x = (x & ~15) + 8; z = (z & ~15) + 8; } return getBiomeAt(&G, 4, x >> 2, surfaceY(x, z) >> 2, z >> 2); }
/* y offset applied by the game after the pieces are laid out */
static int mineshaftYOffset(int n, int mesa) {
    int minY = 1 << 30, maxY = -(1 << 30), minX = 1 << 30, maxX = -(1 << 30), minZ = 1 << 30, maxZ = -(1 << 30);
    for (int i = 0; i < n; i++) {
        Piece *p = &pieces[i];
        if (p->bb0.y < minY) minY = p->bb0.y; if (p->bb1.y > maxY) maxY = p->bb1.y;
        if (p->bb0.x < minX) minX = p->bb0.x; if (p->bb1.x > maxX) maxX = p->bb1.x;
        if (p->bb0.z < minZ) minZ = p->bb0.z; if (p->bb1.z > maxZ) maxZ = p->bb1.z;
    }
    uint64_t rng = g_mineshaftRng;
    if (G.mc < MC_1_18) {   /* 1.18 전: 바닥이 0, 메사는 해수면 기준 고정 이동 (MineshaftFeature 1.16) */
        if (mesa) return 63 - maxY + (maxY - minY + 1) / 2 + 5;
        int i = 63 - 10, j = (maxY - minY + 1) + 1;
        if (j < i) j += nextInt(&rng, i - j);
        return j - maxY;
    }
    if (mesa) {
        int cy = minY + (maxY - minY + 1) / 2, h = oceanFloorWG(minX + (maxX - minX + 1) / 2, minZ + (maxZ - minZ + 1) / 2);   /* 물이면 63 이하라 결과가 같음 */
        int l = h <= 63 ? 63 : 63 + nextInt(&rng, h - 63 + 1);
        return l - cy;
    }
    int i = 63 - 10, j = (maxY - minY + 1) + (-64) + 1;
    if (j < i) j += nextInt(&rng, i - j);
    return j - maxY;
}

static int bmsBlock(int x, int y, int z);
static int bmsBlockC(int x, int y, int z);
/* ===== 베드락 폐광 조각 (베드락 전용 서버 순서를 참고해 새로 씀) =====
 * 자리 검사(MT(시드 ^ cx·a ^ cz·b), 1번 버림, 소수 < 0.004, 정수80)에 이어서 같은 난수로: 방 크기 z,y,x 순,
 * 방은 소수 하나를 먼저 뽑고(악지는 0.5 넘으면 가지 없음), 조각은 만들자마자 바로 가지를 뻗음 */
typedef struct { int kind, x0, y0, z0, x1, y1, z1, orient, dir, depth, rails, spider, two; } BMS;
#define BMS_MAX 1024
static int bmsSpan, bmsTop; static int msSpiderOne = 0; void set_msone(int v) { msSpiderOne = v; } static int bmsOld = 0; void set_bmsold(int v) { bmsOld = v; }
static BMS bms[BMS_MAX]; static int bmsN; static BMT *bmsR; static int bmsMesa;
static int bmsCollide(int x0, int y0, int z0, int x1, int y1, int z1) {
    for (int i = 0; i < bmsN; i++) { BMS *p = &bms[i]; if (p->x1 >= x0 && p->x0 <= x1 && p->y1 >= y0 && p->y0 <= y1 && p->z1 >= z0 && p->z0 <= z1) return 1; }
    return 0;
}
static int bmsPiece(int x, int y, int z, int dir, int depth);
static void bmsChildren(int idx) {
    BMS b = bms[idx]; BMT *r = bmsR;
    if (b.kind == 0) {   /* 방 */
        float chance = bmsMesa ? 0.5f : 1.0f;
        if (!(bmsOld & 1) && bmtFloat(r) > chance) return;
        int ysp = b.y1 - b.y0 + 1, ys = (ysp > 6 ? ysp : 6) - 4; if (ysp < 6) ys = 1;
        int xs = b.x1 - b.x0 + 1, zs = b.z1 - b.z0 + 1;
        for (int side = 0; side < 4; side++) {
            int span = side < 2 ? xs : zs;
            for (int j = 0; j < span; j += 4) {
                int k = bmtInt(r, span); if (j + k + 3 > span) break; j += k;
                int yy = b.y0 + bmtInt(r, ys) + 1;
                if (side == 0) bmsPiece(b.x0 + j, yy, b.z0 - 1, 2, b.depth);
                else if (side == 1) bmsPiece(b.x0 + j, yy, b.z1 + 1, 0, b.depth);
                else if (side == 2) bmsPiece(b.x0 - 1, yy, b.z0 + j, 1, b.depth);
                else bmsPiece(b.x1 + 1, yy, b.z0 + j, 3, b.depth);
            }
        }
    } else if (b.kind == 1) {   /* 통로 */
        int d = b.depth, j = bmtInt(r, 4), y = b.y0 - 1 + bmtInt(r, 3);
        switch (b.orient) {
        case 0: if (j <= 1) bmsPiece(b.x0, y, b.z1 + 1, 0, d); else if (j == 2) bmsPiece(b.x0 - 1, y, b.z1 - 3, 1, d); else bmsPiece(b.x1 + 1, y, b.z1 - 3, 3, d); break;
        case 1: if (j <= 1) bmsPiece(b.x0 - 1, y, b.z0, 1, d); else if (j == 2) bmsPiece(b.x0, y, b.z0 - 1, 2, d); else bmsPiece(b.x0, y, b.z1 + 1, 0, d); break;
        case 2: if (j <= 1) bmsPiece(b.x0, y, b.z0 - 1, 2, d); else if (j == 2) bmsPiece(b.x0 - 1, y, b.z0, 1, d); else bmsPiece(b.x1 + 1, y, b.z0, 3, d); break;
        case 3: if (j <= 1) bmsPiece(b.x1 + 1, y, b.z0, 3, d); else if (j == 2) bmsPiece(b.x1 - 3, y, b.z0 - 1, 2, d); else bmsPiece(b.x1 - 3, y, b.z1 + 1, 0, d); break;
        }
        if (d > 7) return;
        if (b.orient & ~2) { for (int k = b.x0 + 6; k <= b.x1; k += 5) { int q = bmtInt(r, 5); if (q == 1) bmsPiece(k - 3, b.y0, b.z1 + 1, 0, d + 1); else if (q == 0) bmsPiece(k - 3, b.y0, b.z0 - 1, 2, d + 1); } }
        else { for (int k = b.z0 + 6; k <= b.z1; k += 5) { int q = bmtInt(r, 5); if (q == 1) bmsPiece(b.x1 + 1, b.y0, k - 3, 3, d + 1); else if (q == 0) bmsPiece(b.x0 - 1, b.y0, k - 3, 1, d + 1); } }
    } else if (b.kind == 2) {   /* 교차로 */
        int d = b.depth;
        int ex[4][4] = {{0,1,3,-1},{2,0,1,-1},{2,1,3,-1},{2,0,3,-1}};   /* 0남 1서 2북 3동 */
        for (int e = 0; e < 3; e++) { int dd = ex[b.dir][e];
            if (dd == 2) bmsPiece(b.x0 + 1, b.y0, b.z0 - 1, 2, d); else if (dd == 0) bmsPiece(b.x0 + 1, b.y0, b.z1 + 1, 0, d);
            else if (dd == 1) bmsPiece(b.x0 - 1, b.y0, b.z0 + 1, 1, d); else bmsPiece(b.x1 + 1, b.y0, b.z0 + 1, 3, d); }
        if (b.two) {
            if ((bmtNext(r) >> 27) & 1) bmsPiece(b.x0 + 1, b.y0 + 4, b.z0 - 1, 2, d);
            if ((bmtNext(r) >> 27) & 1) bmsPiece(b.x0 - 1, b.y0 + 4, b.z0 + 1, 1, d);
            if ((bmtNext(r) >> 27) & 1) bmsPiece(b.x1 + 1, b.y0 + 4, b.z0 + 1, 3, d);
            if ((bmtNext(r) >> 27) & 1) bmsPiece(b.x0 + 1, b.y0 + 4, b.z1 + 1, 0, d);
        }
    } else {   /* 계단 */
        int d = b.depth;
        switch (b.orient) { case 0: bmsPiece(b.x0, b.y0, b.z1 + 1, 0, d); break; case 1: bmsPiece(b.x0 - 1, b.y0, b.z0, 1, d); break;
                            case 2: bmsPiece(b.x0, b.y0, b.z0 - 1, 2, d); break; case 3: bmsPiece(b.x1 + 1, b.y0, b.z0, 3, d); break; }
    }
}
static int bmsPiece(int x, int y, int z, int dir, int depth) {
    if (depth > 8 || bmsN >= BMS_MAX) return -1;
    if (abs(x - bms[0].x0) > 80 || abs(z - bms[0].z0) > 80) return -1;
    BMT *r = bmsR; BMS p; memset(&p, 0, sizeof p);
    int n = bmtInt(r, 100);
    if (n >= 80) {
        int t = bmtInt(r, 4);
        switch (dir) { case 0: p.x0 = x - 1; p.z0 = z; p.x1 = x + 3; p.z1 = z + 4; break; case 1: p.x0 = x - 4; p.z0 = z - 1; p.x1 = x; p.z1 = z + 3; break;
                       case 2: p.x0 = x - 1; p.z0 = z - 4; p.x1 = x + 3; p.z1 = z; break; default: p.x0 = x; p.z0 = z - 1; p.x1 = x + 4; p.z1 = z + 3; }
        p.y0 = y; p.y1 = t == 0 ? y + 6 : y + 2;
        if (bmsCollide(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) return -1;
        p.kind = 2; p.orient = -1; p.dir = dir; p.depth = depth + 1; p.two = t == 0;
    } else if (n < 70) {
        int found = 0;
        for (int k = bmtInt(r, 3) + 2; k > 0; k--) {
            int l = 5 * k;
            switch (dir) { case 0: p.x0 = x; p.z0 = z; p.x1 = x + 2; p.z1 = z + l - 1; break; case 1: p.x0 = x + 1 - l; p.z0 = z; p.x1 = x; p.z1 = z + 2; break;
                           case 2: p.x0 = x; p.z0 = z + 1 - l; p.x1 = x + 2; p.z1 = z; break; default: p.x0 = x; p.z0 = z; p.x1 = x - 1 + l; p.z1 = z + 2; }
            p.y0 = y; p.y1 = y + 2;
            if (!bmsCollide(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) { found = 1; break; }
        }
        if (!found) return -1;
        p.kind = 1; p.orient = dir; p.depth = depth + 1;
        p.rails = bmtInt(r, 3) == 0; p.spider = !p.rails && bmtInt(r, 23) == 0;
    } else {
        switch (dir) { case 0: p.x0 = x; p.z0 = z; p.x1 = x + 2; p.z1 = z + 8; break; case 1: p.x0 = x - 8; p.z0 = z; p.x1 = x; p.z1 = z + 2; break;
                       case 2: p.x0 = x; p.z0 = z - 8; p.x1 = x + 2; p.z1 = z; break; default: p.x0 = x; p.z0 = z; p.x1 = x + 8; p.z1 = z + 2; }
        p.y0 = y - 5; p.y1 = y + 2;
        if (bmsCollide(p.x0, p.y0, p.z0, p.x1, p.y1, p.z1)) return -1;
        p.kind = 3; p.orient = dir; p.depth = depth + 1;
    }
    int idx = bmsN; bms[bmsN++] = p;
    bmsChildren(idx);
    return idx;
}
static int bmsIsMesa(int b) { return b == badlands || b == eroded_badlands || b == wooded_badlands; }
/* 시작 청크에 폐광이 있으면 조각 수 (bms[]에 최종 높이로), 없으면 0 */
void mtPeek(uint32_t seed, int n, uint32_t *out);
static int bedrockMineshaftLayout(int cx, int cz) {
    static uint32_t ls, a, b; static int has = 0; BMT m;   /* 곱수는 시드마다 한 번만 */
    if (!has || ls != (uint32_t)G.seed) { bmtSeed(&m, (uint32_t)G.seed); a = bmtNext(&m) >> 1; b = bmtNext(&m) >> 1; ls = (uint32_t)G.seed; has = 1; }
    uint32_t s0 = (uint32_t)G.seed ^ ((uint32_t)cx * a) ^ ((uint32_t)cz * b), pk[2]; mtPeek(s0, 2, pk);
    if (!((float)(pk[1] * 2.3283064365386963e-10) < 0.0041f)) return 0;   /* 아래 검사를 넉넉하게 미리 */
    bmtSeed(&m, s0);
    bmtNext(&m); float f = bmtFloat(&m); int n80 = bmtInt(&m, 80);
    int ax = cx < 0 ? -cx : cx, az = cz < 0 ? -cz : cz;
    if (!(f < 0.004f && n80 < (ax > az ? ax : az))) return 0;
    bmsMesa = bmsIsMesa(getBiomeAt(&G, 4, (cx * 16) >> 2, 0, (cz * 16) >> 2));
    int dz, dy, dx; if (bmsOld & 2) { dx = bmtInt(&m, 6); dy = bmtInt(&m, 6); dz = bmtInt(&m, 6); } else { dz = bmtInt(&m, 6); dy = bmtInt(&m, 6); dx = bmtInt(&m, 6); }
    for (int k = 0; k < ((bmsOld >> 2) & 3); k++) bmtNext(&m);
    bmsN = 0; bmsR = &m;
    BMS room; memset(&room, 0, sizeof room);
    room.kind = 0; room.orient = -1; room.x0 = cx * 16 + 2; room.y0 = 50; room.z0 = cz * 16 + 2; room.x1 = cx * 16 + 9 + dx; room.y1 = 54 + dy; room.z1 = cz * 16 + 9 + dz;
    bms[bmsN++] = room;
    bmsChildren(0);
    int X0 = 1 << 30, Y0 = 1 << 30, Z0 = 1 << 30, X1 = -(1 << 30), Y1 = -(1 << 30), Z1 = -(1 << 30);
    for (int i = 0; i < bmsN; i++) { BMS *p = &bms[i]; if (p->x0 < X0) X0 = p->x0; if (p->y0 < Y0) Y0 = p->y0; if (p->z0 < Z0) Z0 = p->z0; if (p->x1 > X1) X1 = p->x1; if (p->y1 > Y1) Y1 = p->y1; if (p->z1 > Z1) Z1 = p->z1; }
    int dyAll;
    if (bmsMesa) {
        int y = 63, midX = X0 + (X1 - X0 + 1) / 2, midZ = Z0 + (Z1 - Z0 + 1) / 2, h = prelimSurfaceQ(midX >> 2, midZ >> 2);
        if (h != 0x7FFF && y < h) y += bmtInt(&m, h - y + 1);
        dyAll = y - (Y0 + (Y1 - Y0 + 1) / 2);
    } else {
        int top = Y1 - Y0 + ((bmsOld & 16) ? 0 : -64) + 2, lim = 63 - 10;
        bmsSpan = Y1 - Y0; for (int k = 0; k < ((bmsOld >> 5) & 7); k++) bmtNext(&m);
        if (bmsOld & 256) { BMT q; bmtSeed(&q, (uint32_t)G.seed ^ ((uint32_t)cx * a) ^ ((uint32_t)cz * b)); for (int k = 0; k < ((bmsOld >> 9) & 15); k++) bmtNext(&q); if (lim > top) top += bmtInt(&q, lim - top); }
        else if (lim > top) top += bmtInt(&m, lim - top);
        bmsTop = top; dyAll = top - Y1;
    }
    for (int i = 0; i < bmsN; i++) { bms[i].y0 += dyAll; bms[i].y1 += dyAll; }
    return bmsN;
}
/* 통로 안 좌표 (x 0~2, z 길이 방향) -> 세계 좌표 */
static void bmsWorld(const BMS *p, int x, int z, int *wx, int *wz) {
    switch (p->orient) { case 0: *wx = p->x0 + x; *wz = p->z0 + z; break; case 1: *wx = p->x1 - z; *wz = p->z0 + x; break;
                         case 2: *wx = p->x0 + x; *wz = p->z1 - z; break; case 3: *wx = p->x0 + z; *wz = p->z0 + x; break; default: *wx = x; *wz = z; }
}
/* 자바: 폐광을 옮긴 뒤의 높이(50 + dy)에서 바이옴이 깊은 어둠이면 생기지 않음 (26.4.1 서버 코드로 대조, 2026-12-22) */
static int mineDeep(int cx, int cz, int dy) { return 0; }   /* 깊은 어둠 검사는 mineshaftPick에 들어 있음 */
static int jmSpiders(int cx, int cz, const StructureSaltConfig *s); extern int g_jmX[], g_jmY[], g_jmZ[];
static void doMineshafts(int spiders) {
    if (G_ED) {   /* 베드락: 바이옴 검사 없음. 동굴 거미 스포너는 거미 통로의 첫 칸(통로 방향으로 ±1칸 오차) */
        int pad = spiders ? 112 : 0;
        int cx0 = floorDiv(rx0_ - pad, 16), cx1 = floorDiv(rx1_ + pad, 16), cz0 = floorDiv(rz0_ - pad, 16), cz1 = floorDiv(rz1_ + pad, 16);
        for (int cx = cx0; cx <= cx1 && rcnt < rmax; cx++) for (int cz = cz0; cz <= cz1 && rcnt < rmax; cz++) {
            int np = bedrockMineshaftLayout(cx, cz); if (!np) continue;
            if (!spiders) { BMS *r0 = &bms[0]; emit(r0->x0 + (r0->x1 - r0->x0) / 2, r0->y0, r0->z0 + (r0->z1 - r0->z0) / 2, bmsMesa); continue; }
            for (int i = 0; i < np; i++) if (bms[i].kind == 1 && bms[i].spider) {
                BMS *q = &bms[i];
                {   /* 짓지 않는 조각: 가운데가 깊은 어둠 */
                    int mx = (q->x0 + q->x1) / 2, my = (q->y0 + q->y1) / 2, mz = (q->z0 + q->z1) / 2;
                    if (getBiomeAt(&G, 4, mx >> 2, my >> 2, mz >> 2) == deep_dark) continue;
                }
                /* 청크마다 따로 지어서, 통로가 지나는 청크마다 그 청크 안 첫 칸에 하나씩 */
                int len = (bms[i].orient & ~2) ? bms[i].x1 - bms[i].x0 + 1 : bms[i].z1 - bms[i].z0 + 1, secs = len / 5, lastCh = 1 << 30;
                int cxs[8], czs[8], nc = 0;
                for (int sct = 0; sct < secs; sct++) {
                    int wx, wz; bmsWorld(&bms[i], 1, 5 * sct + 2, &wx, &wz);
                    int ch = ((wx >> 4) * 4099) ^ (wz >> 4); if (ch == lastCh) continue; lastCh = ch;
                    if (msSpiderOne && sct > 0) continue;
                    {   /* 그 청크 안에서 상자 겉면(1칸 넓혀서)에 물·용암이 있으면 그 청크에는 안 지음 */
                        int ccx = wx >> 4, ccz = wz >> 4, wet = 0;
                        int X0 = q->x0 - 1 > ccx * 16 ? q->x0 - 1 : ccx * 16, X1 = q->x1 + 1 < ccx * 16 + 15 ? q->x1 + 1 : ccx * 16 + 15;
                        int Z0 = q->z0 - 1 > ccz * 16 ? q->z0 - 1 : ccz * 16, Z1 = q->z1 + 1 < ccz * 16 + 15 ? q->z1 + 1 : ccz * 16 + 15;
                        for (int x = X0; x <= X1 && !wet; x++) for (int z = Z0; z <= Z1 && !wet; z++) for (int y = q->y0 - 1; y <= q->y1 + 1; y++) {
                            int face = x == X0 || x == X1 || z == Z0 || z == Z1 || y == q->y0 - 1 || y == q->y1 + 1;
                            if (!face) continue; int bb = bmsBlock(x, y, z); if (bb == 2 || bb == 3) { wet = 1; break; }
                        }
                        if (wet) continue;
                    }
                    if (nc < 8) { cxs[nc] = wx; czs[nc] = wz; nc++; }
                }
                /* 스포너는 통로마다 보통 하나: 어느 청크가 먼저 만들어지느냐에 따라 후보 중 한 곳 (flag = 후보 수) */
                for (int k = 0; k < nc; k++) if (cxs[k] >= rx0_ && cxs[k] <= rx1_ && czs[k] >= rz0_ && czs[k] <= rz1_) emit(cxs[k], G.mc < MC_1_19 ? NOY : bms[i].y0, czs[k], nc);   /* 1.18은 폐광 높이 뽑기가 달라서 높이 모름 */
            }
        }
        return;
    }
    int pad = spiders ? 112 : 0;
    int cx0 = floorDiv(rx0_ - pad, 16), cx1 = floorDiv(rx1_ + pad, 16), cz0 = floorDiv(rz0_ - pad, 16), cz1 = floorDiv(rz1_ + pad, 16);
    static Pos ms[2048];
    int n = getMineshafts(G.mc, G.seed, cx0, cz0, cx1, cz1, ms, 2048); if (n > 2048) n = 2048;
    for (int k = 0; k < n && rcnt < rmax; k++) {
        int cx = ms[k].x >> 4, cz = ms[k].z >> 4, mesa = 0;
        if (!mineshaftBiome(cx, cz, &mesa)) continue;
        if (!spiders) {
            int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz);
            int dy = mineshaftYOffset(np, mesa);
            if (mineDeep(cx, cz, dy)) continue;
            emit(pieces[0].bb0.x + (pieces[0].bb1.x - pieces[0].bb0.x) / 2, pieces[0].bb0.y + dy, pieces[0].bb0.z + (pieces[0].bb1.z - pieces[0].bb0.z) / 2, mesa);
        } else {
            StructureSaltConfig ss; int b = G.mc >= MC_1_19 ? (mesa ? badlands : plains) : getBiomeAt(&G, 4, (cx * 16 + 8) >> 2, 50 >> 2, (cz * 16) >> 2);
            if (!getStructureSaltConfig(Mineshaft, G.mc, b, &ss)) continue;
            if (G.mc >= MC_1_18) {   /* 지형까지 넣은 계산 (java_mine.h) */
                int k0 = jmSpiders(cx, cz, &ss); for (int i = 0; i < k0; i++) emit(g_jmX[i], g_jmY[i], g_jmZ[i], 0);
                continue;
            }
            g_spiderN = 0;
            int np = getMineshaftLoot(pieces, 1024, ss, G.mc, G.seed, cx, cz);
            int dy = mineshaftYOffset(np, mesa);
            if (mineDeep(cx, cz, dy)) continue;
            for (int i = 0; i < g_spiderN; i++) emit(g_spiderX[i], g_spiderY[i] + dy, g_spiderZ[i], 0);
        }
    }
}

static int bshSeedMode = 16; void set_bshseed(int m) { bshSeedMode = m; }
/* ===== 베드락 엔드 유적 조각 (베드락 전용 서버 순서를 참고해 새로 씀) =====
 * 시작 난수 = 청크 개체군 씨앗 MT((b·cz + a·cx) ^ 시드). 가지를 고를 때마다 부모 난수를 복사해서 쓰고, 시작 난수는 남은 조각을 고를 때만 움직임 */
typedef struct { int kind, x0, y0, z0, x1, y1, z1, o, depth, open[4], source; } BSH;
typedef struct { int kind, w, max, minDepth, placed; } BSW;
enum { BSH_STRAIGHT, BSH_PRISON, BSH_LTURN, BSH_RTURN, BSH_RCROSS, BSH_SSTAIRS, BSH_STAIRS, BSH_FIVE, BSH_CHEST, BSH_LIB, BSH_PORTAL, BSH_FILLER, BSH_NONE = 255 };
#define BSH_MAX 1024
static BSH bsh[BSH_MAX]; static int bshN, bshPend[BSH_MAX], bshPN, bshPrev, bshImp, bshSX, bshSZ, bshPortal;
static BSW bshW[11]; static int bshWN;
static void bshBox(int x, int y, int z, int ox, int oy, int w, int h, int d, int o, BSH *b) {
    int y0 = y + oy, y1 = y + oy + h - 1; b->y0 = y0; b->y1 = y1;
    switch (o) { case 1: b->x0 = x - d + 1; b->z0 = z + ox; b->x1 = x; b->z1 = z + ox + w - 1; break;
                 case 2: b->x0 = x + ox; b->z0 = z - d + 1; b->x1 = x + ox + w - 1; b->z1 = z; break;
                 case 3: b->x0 = x; b->z0 = z + ox; b->x1 = x + d - 1; b->z1 = z + ox + w - 1; break;
                 default: b->x0 = x + ox; b->z0 = z; b->x1 = x + ox + w - 1; b->z1 = z + d - 1; }
}
static int bshHit(int x0, int y0, int z0, int x1, int y1, int z1) { for (int i = 0; i < bshN; i++) { BSH *p = &bsh[i]; if (p->x0 <= x1 && p->x1 >= x0 && p->y0 <= y1 && p->y1 >= y0 && p->z0 <= z1 && p->z1 >= z0) return i; } return -1; }
static int bshFits(const BSH *b) { return b->y0 > 10 && bshHit(b->x0, b->y0, b->z0, b->x1, b->y1, b->z1) < 0; }
static void bshAddP(BSH *p) { if (bshN >= BSH_MAX) return; if (p->kind == BSH_PORTAL) bshPortal = bshN; bsh[bshN] = *p; bshPend[bshPN++] = bshN; bshN++; }
static int bshDoor(BMT *r) { return bmtInt(r, 5); }
static int bshFactory(int k, BMT *r, int x, int y, int z, int o, int depth, BSH *p) {
    memset(p, 0, sizeof *p);
    switch (k) {
    case BSH_STRAIGHT: case BSH_CHEST: bshBox(x, y, z, -1, -1, 5, 5, 7, o, p); break;
    case BSH_LTURN: case BSH_RTURN: bshBox(x, y, z, -1, -1, 5, 5, 5, o, p); break;
    case BSH_PRISON: bshBox(x, y, z, -1, -1, 9, 5, 11, o, p); break;
    case BSH_RCROSS: bshBox(x, y, z, -4, -1, 11, 7, 11, o, p); break;
    case BSH_STAIRS: bshBox(x, y, z, -1, -7, 5, 11, 5, o, p); break;
    case BSH_SSTAIRS: bshBox(x, y, z, -1, -7, 5, 11, 8, o, p); break;
    case BSH_FIVE: bshBox(x, y, z, -4, -3, 10, 9, 11, o, p); break;
    case BSH_PORTAL: bshBox(x, y, z, -4, -1, 11, 8, 16, o, p); break;
    case BSH_LIB: bshBox(x, y, z, -4, -1, 14, 11, 15, o, p); if (!bshFits(p)) bshBox(x, y, z, -4, -1, 14, 6, 15, o, p); break;
    default: return 0;
    }
    if (!bshFits(p)) return 0;
    p->kind = k; p->o = o; p->depth = depth;
    if (k != BSH_PORTAL) bshDoor(r);
    if (k == BSH_STRAIGHT) { p->open[0] = bmtInt(r, 2) == 0; p->open[1] = bmtInt(r, 2) == 0; }
    else if (k == BSH_RCROSS) p->open[0] = bmtInt(r, 5);   /* 방 종류: 2 = 상자가 있는 다락방 */
    else if (k == BSH_FIVE) { p->open[1] = (bmtNext(r) >> 27) & 1; p->open[0] = (bmtNext(r) >> 27) & 1; p->open[3] = (bmtNext(r) >> 27) & 1; p->open[2] = bmtInt(r, 3) > 0; }
    return 1;
}
static int bshFlat(const BSH *h, int x0, int z0, int x1, int z1) { return h->z0 <= z1 && h->z1 >= z0 && h->x1 >= x0 && h->x0 <= x1; }
static int bshFiller(int x, int y, int z, int o, int depth, BSH *p) {
    int bx0, by0 = y - 1, bz0, bx1, by1 = y + 3, bz1;
    switch (o) { case 0: bx0 = x - 1; bz0 = z; bx1 = x + 3; bz1 = z + 3; break; case 1: bx0 = x - 3; bz0 = z - 1; bx1 = x; bz1 = z + 3; break;
                 case 2: bx0 = x - 1; bz0 = z - 3; bx1 = x + 3; bz1 = z; break; default: bx0 = x; bz0 = z - 1; bx1 = x + 3; bz1 = z + 3; }
    int hi = bshHit(bx0, by0, bz0, bx1, by1, bz1); if (hi < 0 || bsh[hi].y0 != y - 1) return 0;
    BSH *h = &bsh[hi]; int len = 3, x0, z0, x1, z1;
    switch (o) { case 0: x0 = x - 1; z0 = z; x1 = x + 3; z1 = z + 1; break; case 1: x0 = x - 1; z0 = z - 1; x1 = x; z1 = z + 3; break;
                 case 2: x0 = x - 1; z0 = z - 1; x1 = x + 3; z1 = z; break; default: x0 = x; z0 = z - 1; x1 = x + 1; z1 = z + 3; }
    if (bshFlat(h, x0, z0, x1, z1)) {
        len = 2;
        if (o == 1 || o == 3) { x0 = x; z0 = z - 1; x1 = x; z1 = z + 3; } else { x0 = x - 1; z0 = z; x1 = x + 3; z1 = z; }
        if (bshFlat(h, x0, z0, x1, z1)) {
            len = 1;
            switch (o) { case 0: x0 = x - 1; z0 = z; x1 = x + 3; z1 = z - 1; break; case 1: x0 = x + 1; z0 = z - 1; x1 = x; z1 = z + 3; break;
                         case 2: x0 = x - 1; z0 = z + 1; x1 = x + 3; z1 = z; break; default: x0 = x; z0 = z - 1; x1 = x - 1; z1 = z + 3; }
            if (bshFlat(h, x0, z0, x1, z1)) return 0;
        }
    }
    x0 = x - 1; x1 = x + 3; z0 = z - 1; z1 = z + 3;
    switch (o) { case 0: z0 = z; z1 = z - 1 + len; break; case 1: x0 = x - len + 1; x1 = x; break; case 2: z0 = z - len + 1; z1 = z; break; default: x0 = x; x1 = x - 1 + len; }
    if (x1 < x0 || y < 3 || z1 < z0) return 0;
    memset(p, 0, sizeof *p); p->kind = BSH_FILLER; p->o = o; p->depth = depth; p->x0 = x0; p->y0 = y - 1; p->z0 = z0; p->x1 = x1; p->y1 = y + 3; p->z1 = z1;
    return 1;
}
static void bshNext(BMT *r, int x, int y, int z, int o, int depth) {
    if (depth > 50 || abs(x - bshSX) > 112 || abs(z - bshSZ) > 112) return;
    static BMT cp; cp = *r; int d = depth + 1; BSH p;
    if (bshImp != BSH_NONE) { int k = bshImp; bshImp = BSH_NONE; if (bshFactory(k, &cp, x, y, z, o, d, &p)) { bshAddP(&p); return; } }
    int total = 0, room = 0;
    for (int i = 0; i < bshWN; i++) { total += bshW[i].w; room = room || (bshW[i].max > 0 && bshW[i].placed < bshW[i].max); }
    if (total <= 0 || !room) return;
    for (int t = 0; t < 5; t++) {
        int n = (int)(bmtNext(&cp) % (uint32_t)total);
        for (int i = 0; i < bshWN; i++) {
            BSW *w = &bshW[i]; n -= w->w; if (n >= 0) continue;
            if ((w->max != 0 && w->placed >= w->max) || d < w->minDepth) break;
            if (w->kind == bshPrev && bshWN > 1) break;
            if (!bshFactory(w->kind, &cp, x, y, z, o, d, &p)) continue;
            w->placed++; bshPrev = w->kind;
            if (w->max != 0 && w->placed >= w->max) { for (int j = i; j + 1 < bshWN; j++) bshW[j] = bshW[j + 1]; bshWN--; }
            bshAddP(&p); return;
        }
    }
    if (bshFiller(x, y, z, o, d, &p)) bshAddP(&p);
}
static void bshFwd(BMT *r, const BSH *p, int xo) {
    switch (p->o) { case 0: bshNext(r, p->x0 + xo, p->y0 + 1, p->z1 + 1, 0, p->depth); break; case 1: bshNext(r, p->x0 - 1, p->y0 + 1, p->z0 + xo, 1, p->depth); break;
                    case 2: bshNext(r, p->x0 + xo, p->y0 + 1, p->z0 - 1, 2, p->depth); break; case 3: bshNext(r, p->x1 + 1, p->y0 + 1, p->z0 + xo, 3, p->depth); break; }
}
static void bshL(BMT *r, const BSH *p, int yo, int ho) { if (p->o == 0 || p->o == 2) bshNext(r, p->x0 - 1, p->y0 + yo, p->z0 + ho, 1, p->depth); else bshNext(r, p->x0 + ho, p->y0 + yo, p->z0 - 1, 2, p->depth); }
static void bshR(BMT *r, const BSH *p, int yo, int ho) { if (p->o == 0 || p->o == 2) bshNext(r, p->x1 + 1, p->y0 + yo, p->z0 + ho, 3, p->depth); else bshNext(r, p->x0 + ho, p->y0 + yo, p->z1 + 1, 0, p->depth); }
static void bshKids(BMT *r, int idx) {
    BSH p = bsh[idx];
    switch (p.kind) {
    case BSH_STRAIGHT: bshFwd(r, &p, 1); if (p.open[0]) bshL(r, &p, 1, 2); if (p.open[1]) bshR(r, &p, 1, 2); break;
    case BSH_LTURN: case BSH_RTURN: { int toLeft = p.o == 2 || p.o == 3; if (p.kind == BSH_RTURN) toLeft = !toLeft; if (toLeft) bshL(r, &p, 1, 1); else bshR(r, &p, 1, 1); } break;
    case BSH_RCROSS: bshFwd(r, &p, 4); bshL(r, &p, 1, 4); bshR(r, &p, 1, 4); break;
    case BSH_FIVE: { int i = 3, j = 5; if (p.o == 1 || p.o == 2) { i = 5; j = 3; } bshFwd(r, &p, 5); if (p.open[1]) bshL(r, &p, i, 1); if (p.open[0]) bshL(r, &p, j, 7); if (p.open[3]) bshR(r, &p, i, 1); if (p.open[2]) bshR(r, &p, j, 7); } break;
    case BSH_STAIRS: if (p.source) bshImp = BSH_FIVE; bshFwd(r, &p, 1); break;
    case BSH_PRISON: case BSH_CHEST: case BSH_SSTAIRS: bshFwd(r, &p, 1); break;
    }
}
/* 시작 청크 (cx,cz)의 조각들. 차원문 방 번호는 bshPortal (-1 이면 없음) */
static int bedrockStrongholdLayout(int cx, int cz) {
    BMT m0; bmtSeed(&m0, (uint32_t)G.seed); uint32_t a = (bmtNext(&m0) >> 1) | 1, b = (bmtNext(&m0) >> 1) | 1;
    static BMT r; uint32_t a2 = a >> 0, b2 = b;
    switch (bshSeedMode & 15) {
    case 0: bmtSeed(&r, (b * (uint32_t)cz + a * (uint32_t)cx) ^ (uint32_t)G.seed); break;
    case 1: { BMT q; bmtSeed(&q, (uint32_t)G.seed); uint32_t aa = bmtNext(&q) >> 1, bb = bmtNext(&q) >> 1; bmtSeed(&r, (uint32_t)G.seed ^ ((uint32_t)cx * aa) ^ ((uint32_t)cz * bb)); } break;
    case 2: bmtSeed(&r, (uint32_t)G.seed ^ ((uint32_t)cx * a2) ^ ((uint32_t)cz * b2)); break;
    case 3: bmtSeed(&r, (uint32_t)((uint64_t)cx * 341873128712ULL + (uint64_t)cz * 132897987541ULL + G.seed)); break;
    case 4: bmtSeed(&r, (uint32_t)G.seed); break;
    case 5: bmtSeed(&r, (uint32_t)((uint64_t)cx * 341873128712ULL + (uint64_t)cz * 132897987541ULL + G.seed + 97858791u)); break;
    }
    for (int k = 0; k < (bshSeedMode >> 4); k++) bmtNext(&r);
    BSW w[11] = {{BSH_STRAIGHT,40,0,0,0},{BSH_PRISON,5,5,0,0},{BSH_LTURN,20,0,0,0},{BSH_RTURN,20,0,0,0},{BSH_RCROSS,10,6,0,0},{BSH_SSTAIRS,5,5,0,0},{BSH_STAIRS,5,5,0,0},{BSH_FIVE,5,4,0,0},{BSH_CHEST,5,4,0,0},{BSH_LIB,10,2,5,0},{BSH_PORTAL,10,1,6,0}};
    memcpy(bshW, w, sizeof w); bshWN = 11; bshN = 0; bshPN = 0; bshPrev = BSH_NONE; bshImp = BSH_NONE; bshPortal = -1;
    BSH st; memset(&st, 0, sizeof st); st.kind = BSH_STAIRS; st.source = 1; st.o = bmtInt(&r, 4);
    st.x0 = cx * 16 + 2; st.y0 = 64; st.z0 = cz * 16 + 2; st.x1 = cx * 16 + 6; st.y1 = 74; st.z1 = cz * 16 + 6;
    bshSX = st.x0; bshSZ = st.z0; bsh[bshN++] = st;
    bshKids(&r, 0);
    while (bshPN > 0) { int i = bmtInt(&r, bshPN), id = bshPend[i]; for (int j = i; j + 1 < bshPN; j++) bshPend[j] = bshPend[j + 1]; bshPN--; bshKids(&r, id); }
    if (bshPortal < 0 && bshN >= 2) {   /* 차원문 방이 없으면 마지막 조각을 차원문 방으로 바꿈 */
        BSH last = bsh[bshN - 1]; bshN--; BSH *pv = &bsh[bshN - 1]; BSH q; memset(&q, 0, sizeof q);
        int mid;
        switch (last.o) {
        case 0: mid = (pv->x0 + pv->x1) / 2; q.x0 = mid - 3; q.y0 = pv->y0; q.z0 = pv->z1; q.x1 = mid + 7; q.y1 = pv->y0 + 7; q.z1 = pv->z1 + 15; break;
        case 1: mid = (pv->z0 + pv->z1) / 2; q.x0 = pv->x0 - 15; q.y0 = pv->y0; q.z0 = mid - 5; q.x1 = pv->x0; q.y1 = pv->y0 + 7; q.z1 = mid + 5; break;
        case 2: mid = (pv->x0 + pv->x1) / 2; q.x0 = mid - 5; q.y0 = pv->y0; q.z0 = pv->z0 - 15; q.x1 = mid + 5; q.y1 = pv->y0 + 7; q.z1 = pv->z0; break;
        default: mid = (pv->z0 + pv->z1) / 2; q.x0 = pv->x1; q.y0 = pv->y0; q.z0 = mid - 3; q.x1 = pv->x1 + 15; q.y1 = pv->y0 + 7; q.z1 = mid + 7; break;
        }
        if (pv->y0 >= 11) { q.kind = BSH_PORTAL; q.o = last.o; q.depth = pv->depth; bshPortal = bshN; bsh[bshN++] = q; }
    }
    int Y0 = 1 << 30, Y1 = -(1 << 30); for (int i = 0; i < bshN; i++) { if (bsh[i].y0 < Y0) Y0 = bsh[i].y0; if (bsh[i].y1 > Y1) Y1 = bsh[i].y1; }
    int top = Y1 - Y0 + -64 + 2, lim = 63 - 10; if (lim > top) top += bmtInt(&r, lim - top);
    int dy = top - Y1; for (int i = 0; i < bshN; i++) { bsh[i].y0 += dy; bsh[i].y1 += dy; }
    return bshN;
}
static void bshWorld(const BSH *p, int x, int y, int z, int *wx, int *wy, int *wz) {
    *wy = p->y0 + y;
    switch (p->o) { case 0: *wx = p->x0 + x; *wz = p->z0 + z; break; case 1: *wx = p->x1 - z; *wz = p->z0 + x; break;
                    case 2: *wx = p->x0 + x; *wz = p->z1 - z; break; default: *wx = p->x0 + z; *wz = p->z0 + x; }
}
/* 자바 요새: 조각 생성 직후 난수로 높이 이동 (StrongholdStructure: 해수면-10 아래로). 조각 없거나 1.13 전이면 NOY */
static int jshDY(int np) {
    if (np < 1 || G.mc < 16) return NOY;
    int mx = -(1 << 30), mn = 1 << 30;
    for (int i = 0; i < np; i++) { if (pieces[i].bb1.y > mx) mx = pieces[i].bb1.y; if (pieces[i].bb0.y < mn) mn = pieces[i].bb0.y; }
    int i = (G.mc > 21 ? -63 : 1) - mn + mx, j = i + 1;
    if (i < 52) {
        uint64_t m = g_strongholdRng; int b = 52 - i, c;
        if ((b & (b - 1)) == 0) c = (int)(((int64_t)(((m * 25214903917ULL + 11) >> 17) & 2147483647ULL) * (int64_t)(uint32_t)b) >> 31);
        else { int bits; do { m = (m * 25214903917ULL + 11) & 281474976710655ULL; bits = (int)(m >> 17); c = bits % b; } while (bits - c + (b - 1) < 0); }
        j += c;
    }
    return j - mx;
}
/* 차원문 방 조각 번호 (자바), 없으면 -1 */
static int jshPortal(int np) { for (int k = 0; k < np; k++) if (pieces[k].type == SH_PORTAL_ROOM) return k; return -1; }
static void doStrongholdSpawners(void) {
    if (G_ED) {   /* 베드락: 차원문 방 (5,3,6) 좀벌레 스포너 */
        static int xs[512], zs[512]; int n = bshList(rx0_ - 160, rz0_ - 160, rx1_ + 160, rz1_ + 160, xs, zs, 512);
        for (int i = 0; i < n && rcnt < rmax; i++) {
            bedrockStrongholdLayout(xs[i] >> 4, zs[i] >> 4); if (bshPortal < 0) continue;
            const BSH *q = &bsh[bshPortal]; int x, y = q->y0 + 3, z, dx = 0, dz = 0;
            switch (q->o) { case 0: x = q->x0 + 5; z = q->z0 + 6; dz = 4; break; case 1: x = q->x1 - 6; z = q->z0 + 5; dx = -4; break;
                            case 2: x = q->x0 + 5; z = q->z1 - 6; dz = -4; break; default: x = q->x0 + 6; z = q->z0 + 5; dx = 4; }
            emit(x, y, z, (((dz << 5) & 992) | (dx & 31)) ^ 1552);   /* 깃발: 스포너에서 차원문 쪽 (dx,dz) */
        }
        return;
    }
    StrongholdIter sh; initFirstStronghold(&sh, G.mc, G.seed);
    for (int i = 0; i < 128 && rcnt < rmax; i++) {
        int more = nextStronghold(&sh, &G);
        if (sh.pos.x >= rx0_ - 160 && sh.pos.x <= rx1_ + 160 && sh.pos.z >= rz0_ - 160 && sh.pos.z <= rz1_ + 160) {
            int np = getStrongholdPieces(pieces, 1024, G.mc, G.seed, sh.pos.x >> 4, sh.pos.z >> 4);
            int dy = jshDY(np), k = np < 1 ? -1 : jshPortal(np);
            if (k >= 0) {
                Piece *q = &pieces[k]; int x, z, dx = 0, dz = 0;
                switch (q->rot) { case 1: x = q->bb0.x + 6; z = q->bb0.z + 5; dx = 4; break; case 2: x = q->bb0.x + 5; z = q->bb0.z + 6; dz = 4; break;
                                  case 3: x = q->bb1.x - 6; z = q->bb0.z + 5; dx = -4; break; default: x = q->bb0.x + 5; z = q->bb1.z - 6; dz = -4; }
                emit(x, dy == NOY ? NOY : dy + q->bb0.y + 3, z, (((dz << 5) & 992) | (dx & 31)) ^ 1552);
            }
        }
        if (!more) break;
    }
}

/* ===== 베드락 네더 요새 조각 (베드락 전용 서버 순서를 참고해 새로 씀) =====
 * 지역 난수(위치 2번 + 종류 1번 다음)를 이어서 씀. 시작 다리 교차로 방향 → 가지 → 남은 조각 중 무작위로 하나씩 */
typedef struct { int kind, x0, y0, z0, x1, y1, z1, o, depth, ch; } BNB;
typedef struct { int kind, w, max, row, placed; } BNW;
#define BNB_MAX 2048
static BNB bnb[BNB_MAX]; static int bnbN, bnbPend[BNB_MAX], bnbPN, bnbPrev, bnbSX, bnbSZ;
static BNW bnbBr[6], bnbCa[7]; static int bnbBrN, bnbCaN; static BMT *bnbR;
enum { NB_START, NB_BRIDGE, NB_BCROSS, NB_RCROSS, NB_STAIRS, NB_THRONE, NB_ENTRANCE, NB_FILLER, NB_COR, NB_CCROSS, NB_RTURN, NB_LTURN, NB_CSTAIRS, NB_TBALC, NB_STALK };
static void bnbBox(int x, int y, int z, int ox, int oy, int w, int h, int d, int o, BNB *b) {
    int y0 = y + oy, y1 = y + oy + h - 1; b->y0 = y0; b->y1 = y1;
    switch (o) { case 1: b->x0 = x - d + 1; b->z0 = z + ox; b->x1 = x; b->z1 = z + ox + w - 1; break;
                 case 2: b->x0 = x + ox; b->z0 = z - d + 1; b->x1 = x + ox + w - 1; b->z1 = z; break;
                 case 3: b->x0 = x; b->z0 = z + ox; b->x1 = x + d - 1; b->z1 = z + ox + w - 1; break;
                 default: b->x0 = x + ox; b->z0 = z; b->x1 = x + ox + w - 1; b->z1 = z + d - 1; }
}
static int bnbCollide(const BNB *b) { for (int i = 0; i < bnbN; i++) { BNB *p = &bnb[i]; if (p->x0 <= b->x1 && p->x1 >= b->x0 && p->y0 <= b->y1 && p->y1 >= b->y0 && p->z0 <= b->z1 && p->z1 >= b->z0) return 1; } return 0; }
static void bnbAdd(BNB *b) { if (bnbN >= BNB_MAX) return; bnb[bnbN] = *b; bnbPend[bnbPN++] = bnbN; bnbN++; }
static int bnbFiller(int x, int y, int z, int o, int depth) {
    BNB b; bnbBox(x, y, z, -1, -3, 5, 10, 8, o, &b); if (b.y0 < 11 || bnbCollide(&b)) return 0;
    b.kind = NB_FILLER; b.o = o; b.depth = depth; b.ch = (int32_t)(bmtNext(bnbR) >> 1);   /* 끝 조각의 벽돌 길이 씨앗 */ bnbAdd(&b); return 1;
}
static int bnbCreate(int k, int x, int y, int z, int o, int depth, BNB *b) {
    switch (k) {
    case NB_BRIDGE: bnbBox(x, y, z, -1, -3, 5, 10, 19, o, b); break;
    case NB_BCROSS: bnbBox(x, y, z, -8, -3, 19, 10, 19, o, b); break;
    case NB_RCROSS: bnbBox(x, y, z, -2, 0, 7, 9, 7, o, b); break;
    case NB_STAIRS: bnbBox(x, y, z, -2, 0, 7, 11, 7, o, b); break;
    case NB_THRONE: bnbBox(x, y, z, -2, 0, 7, 8, 9, o, b); break;
    case NB_ENTRANCE: case NB_STALK: bnbBox(x, y, z, -5, -3, 13, 14, 13, o, b); break;
    case NB_COR: case NB_CCROSS: case NB_RTURN: case NB_LTURN: bnbBox(x, y, z, -1, 0, 5, 7, 5, o, b); break;
    case NB_CSTAIRS: bnbBox(x, y, z, -1, -7, 5, 14, 10, o, b); break;
    case NB_TBALC: bnbBox(x, y, z, -3, 0, 9, 7, 9, o, b); break;
    default: return 0;
    }
    if (b->y0 < 11 || bnbCollide(b)) return 0;
    b->kind = k; b->o = o; b->depth = depth; b->ch = 0;
    if (k == NB_RTURN || k == NB_LTURN) b->ch = bmtInt(bnbR, 3) == 0;   /* 상자 여부 */
    return 1;
}
static void bnbNext(int x, int y, int z, int o, int depth, int castle) {
    BMT *r = bnbR;
    if (abs(x - bnbSX) > 112 || abs(z - bnbSZ) > 112) { bnbFiller(x, y, z, o, depth); return; }
    BNW *ws = castle ? bnbCa : bnbBr; int *wn = castle ? &bnbCaN : &bnbBrN;
    int total = 0, open = 0;
    for (int i = 0; i < *wn; i++) { open = open || (ws[i].max > 0 && ws[i].placed < ws[i].max); total += ws[i].w; }
    if (depth <= 29 && open && total > 0) {
        for (int t = 0; t < 5; t++) {
            int left = bmtInt(r, total);
            for (int i = 0; i < *wn; i++) {
                BNW *w = &ws[i];
                if ((left -= w->w) >= 0) continue;
                if ((w->max != 0 && w->placed >= w->max) || (w->kind == bnbPrev && !w->row)) break;
                BNB b; if (!bnbCreate(w->kind, x, y, z, o, depth + 1, &b)) continue;
                w->placed++; bnbPrev = w->kind;
                if (w->max != 0 && w->placed >= w->max) { for (int j = i; j + 1 < *wn; j++) ws[j] = ws[j + 1]; (*wn)--; }
                bnbAdd(&b); return;
            }
        }
    }
    bnbFiller(x, y, z, o, depth + 1);
}
static void bnbFwd(const BNB *p, int xo, int yo, int castle) {
    switch (p->o) { case 0: bnbNext(p->x0 + xo, p->y0 + yo, p->z1 + 1, 0, p->depth, castle); break; case 1: bnbNext(p->x0 - 1, p->y0 + yo, p->z0 + xo, 1, p->depth, castle); break;
                    case 2: bnbNext(p->x0 + xo, p->y0 + yo, p->z0 - 1, 2, p->depth, castle); break; case 3: bnbNext(p->x1 + 1, p->y0 + yo, p->z0 + xo, 3, p->depth, castle); break; }
}
static void bnbLeft(const BNB *p, int yo, int zo, int castle) {
    if (p->o == 0 || p->o == 2) bnbNext(p->x0 - 1, p->y0 + yo, p->z0 + zo, 1, p->depth, castle); else bnbNext(p->x0 + zo, p->y0 + yo, p->z0 - 1, 2, p->depth, castle);
}
static void bnbRight(const BNB *p, int yo, int zo, int castle) {
    if (p->o == 0 || p->o == 2) bnbNext(p->x1 + 1, p->y0 + yo, p->z0 + zo, 3, p->depth, castle); else bnbNext(p->x0 + zo, p->y0 + yo, p->z1 + 1, 0, p->depth, castle);
}
static void bnbChildren(int idx) {
    BNB p = bnb[idx];
    switch (p.kind) {
    case NB_START: case NB_BCROSS: bnbFwd(&p, 8, 3, 0); bnbLeft(&p, 3, 8, 0); bnbRight(&p, 3, 8, 0); break;
    case NB_BRIDGE: bnbFwd(&p, 1, 3, 0); break;
    case NB_RCROSS: bnbFwd(&p, 2, 0, 0); bnbLeft(&p, 0, 2, 0); bnbRight(&p, 0, 2, 0); break;
    case NB_STAIRS: bnbRight(&p, 6, 2, 0); break;
    case NB_ENTRANCE: bnbFwd(&p, 5, 3, 1); break;
    case NB_STALK: bnbFwd(&p, 5, 3, 1); bnbFwd(&p, 5, 11, 1); break;
    case NB_COR: case NB_CSTAIRS: bnbFwd(&p, 1, 0, 1); break;
    case NB_CCROSS: bnbFwd(&p, 1, 0, 1); bnbLeft(&p, 0, 1, 1); bnbRight(&p, 0, 1, 1); break;
    case NB_RTURN: bnbRight(&p, 0, 1, 1); break;
    case NB_LTURN: bnbLeft(&p, 0, 1, 1); break;
    case NB_TBALC: { int off = (p.o == 1 || p.o == 2) ? 5 : 1; int c1 = bmtInt(bnbR, 8) > 0; bnbLeft(&p, 0, off, c1); int c2 = bmtInt(bnbR, 8) > 0; bnbRight(&p, 0, off, c2); } break;
    }
}
/* 지역 (rx,rz)의 요새 조각. 요새가 아니면 0 */
static int bedrockFortressLayout(int rx, int rz) {
    BMT m; bmtSeed(&m, (uint32_t)((uint64_t)rx * 341873128712ULL + (uint64_t)rz * 132897987541ULL + G.seed + 30084232u));
    int cx = 30 * rx + bmtInt(&m, 26), cz = 30 * rz + bmtInt(&m, 26);
    if (!(bmtInt(&m, 6) < 2)) return 0;
    bnbR = &m; bnbN = 0; bnbPN = 0; bnbPrev = -1;
    BNW br[6] = {{NB_BRIDGE,30,0,1,0},{NB_BCROSS,10,4,0,0},{NB_RCROSS,10,4,0,0},{NB_STAIRS,10,3,0,0},{NB_THRONE,5,2,0,0},{NB_ENTRANCE,5,1,0,0}};
    BNW ca[7] = {{NB_COR,25,0,1,0},{NB_CCROSS,15,5,0,0},{NB_RTURN,5,10,0,0},{NB_LTURN,5,10,0,0},{NB_CSTAIRS,10,3,1,0},{NB_TBALC,7,2,0,0},{NB_STALK,5,2,0,0}};
    memcpy(bnbBr, br, sizeof br); memcpy(bnbCa, ca, sizeof ca); bnbBrN = 6; bnbCaN = 7;
    BNB st; st.kind = NB_START; st.o = bmtInt(&m, 4); st.depth = 0; st.ch = 0;
    st.x0 = cx * 16 + 2; st.y0 = 64; st.z0 = cz * 16 + 2; st.x1 = cx * 16 + 20; st.y1 = 73; st.z1 = cz * 16 + 20;
    bnbSX = st.x0; bnbSZ = st.z0; bnb[bnbN++] = st;
    bnbChildren(0);
    while (bnbPN > 0) { int i = bmtInt(&m, bnbPN), id = bnbPend[i]; for (int j = i; j + 1 < bnbPN; j++) bnbPend[j] = bnbPend[j + 1]; bnbPN--; bnbChildren(id); }
    int Y0 = 1 << 30, Y1 = -(1 << 30); for (int i = 0; i < bnbN; i++) { if (bnb[i].y0 < Y0) Y0 = bnb[i].y0; if (bnb[i].y1 > Y1) Y1 = bnb[i].y1; }
    int y = 32 + 16, span = Y0 + 32 + 38 - Y1 - (32 + 16); if (span >= 2) y += bmtInt(&m, span);
    int dy = y - Y0; for (int i = 0; i < bnbN; i++) { bnb[i].y0 += dy; bnb[i].y1 += dy; }
    return bnbN;
}
static void bnbWorld(const BNB *p, int x, int y, int z, int *wx, int *wy, int *wz) {
    *wy = p->y0 + y;
    switch (p->o) { case 0: *wx = p->x0 + x; *wz = p->z0 + z; break; case 1: *wx = p->x1 - z; *wz = p->z0 + x; break;
                    case 2: *wx = p->x0 + x; *wz = p->z1 - z; break; default: *wx = p->x0 + z; *wz = p->z0 + x; }
}
static void doFortress(int spawners) {
    if (G_ED && !spawners) {   /* 베드락 요새 자리: 시작 다리 가운데, 높이는 조각을 다 놓고 옮긴 뒤 */
        int a0 = floorDiv(rx0_, 480), a1 = floorDiv(rx1_, 480), b0 = floorDiv(rz0_, 480), b1 = floorDiv(rz1_, 480);
        for (int rx = a0; rx <= a1; rx++) for (int rz = b0; rz <= b1 && rcnt < rmax; rz++) {
            Pos p; if (!getStructurePos(Fortress, G.mc, G.seed, rx, rz, &p)) continue;
            if (p.x < rx0_ || p.x > rx1_ || p.z < rz0_ || p.z > rz1_) continue;
            int np = bedrockFortressLayout(rx, rz); if (!np) continue;
            emit(p.x, bnb[0].y0 + 5, p.z, 0);
        }
        return;
    }
    if (G_ED && spawners) {   /* 베드락 블레이즈 스포너: 괴물 왕좌 방 (3,5,5) */
        int a0 = floorDiv(rx0_ - 128, 480), a1 = floorDiv(rx1_ + 128, 480), b0 = floorDiv(rz0_ - 128, 480), b1 = floorDiv(rz1_ + 128, 480);
        for (int rx = a0; rx <= a1; rx++) for (int rz = b0; rz <= b1 && rcnt < rmax; rz++) {
            int np = bedrockFortressLayout(rx, rz);
            for (int i = 0; i < np; i++) if (bnb[i].kind == NB_THRONE) { int x, y, z; bnbWorld(&bnb[i], 3, 5, 5, &x, &y, &z); if (x >= rx0_ && x <= rx1_ && z >= rz0_ && z <= rz1_) emit(x, y, z, 0); }
        }
        return;
    }
    StructureConfig sc;
    if (!getStructureConfig(Fortress, G.mc, &sc)) return;
    int rs = sc.regionSize * 16, pad = spawners ? 128 : 0;
    int a0 = floorDiv(rx0_ - pad, rs), a1 = floorDiv(rx1_ + pad, rs), b0 = floorDiv(rz0_ - pad, rs), b1 = floorDiv(rz1_ + pad, rs);
    for (int rx = a0; rx <= a1; rx++) for (int rz = b0; rz <= b1 && rcnt < rmax; rz++) {
        Pos p; if (!getStructurePos(Fortress, G.mc, G.seed, rx, rz, &p)) continue;
        if (!isViableStructurePos(Fortress, &G, p.x, p.z, 0)) continue;
        int np = getFortressPieces(pieces, 1024, G.mc, G.seed, p.x >> 4, p.z >> 4);
        int minY = 1 << 30, maxY = -(1 << 30);
        for (int i = 0; i < np; i++) { if (pieces[i].bb0.y < minY) minY = pieces[i].bb0.y; if (pieces[i].bb1.y > maxY) maxY = pieces[i].bb1.y; }
        uint64_t rng = g_fortressRng;
        int span = maxY - minY + 1, room = 70 - 48 + 1 - span;
        int j = room > 1 ? 48 + nextInt(&rng, room) : 48, dy = j - minY;
        if (!spawners) { emit(p.x, 64 + dy, p.z, 0); continue; }
        for (int i = 0; i < np; i++) if (pieces[i].type == BRIDGE_SPAWNER) {
            int x = 3, z = 5; rotPos(pieces[i].bb0, pieces[i].bb1, &x, &z, pieces[i].rot);
            emit(x, pieces[i].bb0.y + 5 + dy, z, 0);
        }
    }
}

/* ===== 베드락 엔드 시티 (베드락 전용 서버 순서를 참고해 새로 씀) =====
 * 회전 = MT(cx + 소금·cz) & 3, 높이 = 회전으로 고른 네 기둥 중 가장 낮은 땅 (60 이상이어야 생김).
 * 조각은 지역 난수(위치 4번 다음)로 자바와 같은 순서. 가지는 앞에 놓인 다른 가지와 부딪히면 통째로 버림. 배는 도시마다 하나 */
typedef struct { int x, y, z, rot; } ECP;
static BMT *ecR; static int ecShip, ecSX, ecSY, ecSZ, ecSRot;
#define EC_MAX 512
static struct { ECP p; const char *name; uint32_t tag; } ecPcs[EC_MAX]; static int ecN, ecBase;   /* tag: 가지 번호(난수), 아직 가지로 묶이지 않은 조각은 0. ecBase: 지금 만드는 가지의 첫 조각 */
static void ecRotPos(int x, int z, int r, int *ox, int *oz) { switch (r & 3) { case 1: *ox = -z; *oz = x; break; case 2: *ox = -x; *oz = -z; break; case 3: *ox = z; *oz = -x; break; default: *ox = x; *oz = z; } }
static ECP ecAdd(ECP par, int dx, int dy, int dz, int rot, const char *name) { int ox, oz; ecRotPos(dx, dz, par.rot, &ox, &oz); ECP p = { par.x + ox, par.y + dy, par.z + oz, rot }; if (ecN < EC_MAX) { ecPcs[ecN].p = p; ecPcs[ecN].name = name; ecPcs[ecN].tag = 0; ecN++; } return p; }
static const struct { const char *n; int sx, sy, sz; } EC_SZ[] = {{"base_floor",9,3,9},{"base_roof",11,1,11},{"bridge_end",4,5,1},{"bridge_gentle_stairs",4,6,7},{"bridge_piece",4,5,3},{"bridge_steep_stairs",4,6,3},{"fat_tower_base",12,3,12},{"fat_tower_middle",12,7,12},{"fat_tower_top",16,5,16},{"second_floor_1",11,7,11},{"second_floor_2",11,7,11},{"second_roof",13,1,13},{"ship",12,23,28},{"third_floor_1",13,7,13},{"third_floor_2",13,7,13},{"third_roof",15,1,15},{"tower_base",6,6,6},{"tower_piece",6,3,6},{"tower_top",8,4,8}};
/* 조각 상자 (x0,y0,z0,x1,y1,z1) */
static void ecBox(int i, int *B) {
    int ex = 0, ey = 0, ez = 0; for (unsigned k = 0; k < sizeof EC_SZ / sizeof EC_SZ[0]; k++) if (!strcmp(EC_SZ[k].n, ecPcs[i].name)) { ex = EC_SZ[k].sx; ey = EC_SZ[k].sy; ez = EC_SZ[k].sz; }
    int ax, az; ECP q = ecPcs[i].p; ecRotPos(ex, ez, q.rot, &ax, &az);
    B[0] = q.x + (ax < 0 ? ax : 0); B[3] = q.x + (ax > 0 ? ax : 0); B[1] = q.y; B[4] = q.y + ey; B[2] = q.z + (az < 0 ? az : 0); B[5] = q.z + (az > 0 ? az : 0);
}
static int ecBool(void) { return (bmtNext(ecR) & (1u << 27)) != 0; }
static int ecChildren(int g, int depth, ECP par, int ox, int oy, int oz);
static int ecTower(int depth, ECP par) {
    int rot = par.rot, dx = bmtInt(ecR, 2), dz = bmtInt(ecR, 2);
    ECP p = ecAdd(par, 3 + dx, -3, 3 + dz, rot, "tower_base"); p = ecAdd(p, 0, 7, 0, rot, "tower_piece");
    ECP from = p; int bridged = bmtInt(ecR, 3) == 0;
    int n = bmtInt(ecR, 3);
    for (int i = 0; i <= n; i++) { p = ecAdd(p, 0, 4, 0, rot, "tower_piece"); if (i < n && ecBool()) { from = p; bridged = 1; } }
    if (!bridged) { if (depth != 7) return ecChildren(1, depth + 1, p, 0, 0, 0); ecAdd(p, -1, 4, -1, rot, "tower_top"); return 1; }
    static const int B[4][4] = {{0,1,-1,0},{1,6,-1,1},{3,0,-1,5},{2,5,-1,6}};
    for (int k = 0; k < 4; k++) { if (!ecBool()) continue; ECP e = ecAdd(from, B[k][1], B[k][2], B[k][3], (rot + B[k][0]) % 4, "bridge_end"); ecChildren(2, depth + 1, e, 0, 0, 0); }
    ecAdd(p, -1, 4, -1, rot, "tower_top");
    return 1;
}
static int ecFat(int depth, ECP par) {
    int rot = par.rot; ECP p = ecAdd(par, -3, 4, -3, rot, "fat_tower_base"); p = ecAdd(p, 0, 4, 0, rot, "fat_tower_middle");
    static const int B[4][4] = {{0,4,-1,0},{1,12,-1,4},{3,0,-1,8},{2,8,-1,12}};
    for (int i = 0; i < 2 && bmtInt(ecR, 3) != 0; i++) {
        p = ecAdd(p, 0, 8, 0, rot, "fat_tower_middle");
        for (int k = 0; k < 4; k++) { if (!ecBool()) continue; ECP e = ecAdd(p, B[k][1], B[k][2], B[k][3], (rot + B[k][0]) % 4, "bridge_end"); ecChildren(2, depth + 1, e, 0, 0, 0); }
    }
    ecAdd(p, -2, 8, -2, rot, "fat_tower_top");
    return 1;
}
static int ecBridge(int depth, ECP par) {
    int rot = par.rot, n = bmtInt(ecR, 4) + 1; ECP p = ecAdd(par, 0, 0, -4, rot, "bridge_piece"); int y = 0;
    for (int i = 0; i < n; i++) {
        if (ecBool()) { p = ecAdd(p, 0, y, -4, rot, "bridge_piece"); y = 0; continue; }
        if (ecBool()) p = ecAdd(p, 0, y, -4, rot, "bridge_steep_stairs"); else p = ecAdd(p, 0, y, -8, rot, "bridge_gentle_stairs");
        y = 4;
    }
    if (!ecShip && bmtInt(ecR, 10 - depth) == 0) {
        int sx = bmtInt(ecR, 8), sz = bmtInt(ecR, 10); ECP sp = ecAdd(p, sx - 8, y, sz - 70, rot, "ship");
        ecShip = 1; ecSX = sp.x; ecSY = sp.y; ecSZ = sp.z; ecSRot = sp.rot;
    } else if (!ecChildren(3, depth + 1, p, -3, y + 1, -11)) return 0;
    ecAdd(p, 4, y, 0, (rot + 2) % 4, "bridge_end");
    return 1;
}
static int ecHouse(int depth, ECP par, int ox, int oy, int oz) {
    int rot = par.rot; ECP p = ecAdd(par, ox, oy, oz, rot, "base_floor");
    switch (bmtInt(ecR, 3)) {
    case 0: ecAdd(p, -1, 4, -1, rot, "base_roof"); break;
    case 1: p = ecAdd(p, -1, 0, -1, rot, "second_floor_2"); p = ecAdd(p, -1, 8, -1, rot, "second_roof"); ecChildren(0, depth + 1, p, 0, 0, 0); break;
    default: p = ecAdd(p, -1, 0, -1, rot, "second_floor_2"); p = ecAdd(p, -1, 4, -1, rot, "third_floor_2"); p = ecAdd(p, -1, 8, -1, rot, "third_roof"); ecChildren(0, depth + 1, p, 0, 0, 0); break;
    }
    return 1;
}
static int ecChildren(int g, int depth, ECP par, int ox, int oy, int oz) {
    if (depth >= 9) return 0;
    int n0 = ecN, base = ecBase; ecBase = n0;
    int ok = g == 0 ? ecTower(depth, par) : g == 1 ? ecFat(depth, par) : g == 2 ? ecBridge(depth, par) : ecHouse(depth, par, ox, oy, oz);
    ecBase = base;
    if (!ok) { ecN = n0; return 0; }
    uint32_t tag = bmtNext(ecR);
    for (int i = n0; i < ecN; i++) {   /* 자바와 같은 검사: 처음 부딪힌 조각이 다른 가지면 이 가지를 버림 */
        int A[6], B[6]; ecBox(i, A); ecPcs[i].tag = tag;
        for (int j = base; j < n0; j++) { ecBox(j, B); if (A[0] <= B[3] && A[3] >= B[0] && A[1] <= B[4] && A[4] >= B[1] && A[2] <= B[5] && A[5] >= B[2]) { if (ecPcs[j].tag) { ecN = n0; return 0; } break; } }
    }
    return 1;
}
static int edEndTop(uint64_t seed, int x, int z);
/* 시작 청크 (cx,cz)의 도시: 생기면 1, 높이 *y, 배가 있으면 *ship = 1 과 배 가운데 (블록) */
static int bedrockEndCity(int rx, int rz, int cx, int cz, int *cy, int *ship, int *sx, int *sy, int *sz) {
    BMT rr; bmtSeed(&rr, (uint32_t)(cx + 10387313u * (uint32_t)cz)); int rot = (int)(bmtNext(&rr) & 3);
    int fz = (int[]){12, 12, 2, 2}[rot], fx = (int[]){12, 2, 2, 12}[rot], P[4][2] = {{7, 7}, {7, fz}, {fx, 7}, {fx, fz}}, low = 1 << 30;
    for (int k = 0; k < 4; k++) { int t = edEndTop(G.seed, cx * 16 + P[k][0], cz * 16 + P[k][1]); int h = t < 0 ? 0 : t + 1; if (h < low) low = h; }
    if (low < 60) return 0;
    *cy = low;
    BMT m; bmtSeed(&m, (uint32_t)((uint64_t)rx * 341873128712ULL + (uint64_t)rz * 132897987541ULL + G.seed + 10387313u));
    for (int k = 0; k < 4; k++) bmtInt(&m, 9);
    ecR = &m; ecShip = 0; ecN = 0; ecBase = 0;
    ECP p = { (cx * 16) | 8, low, (cz * 16) | 8, rot };
    ecPcs[ecN].p = p; ecPcs[ecN].name = "base_floor"; ecPcs[ecN].tag = 0; ecN++;
    p = ecAdd(p, -1, 0, -1, rot, "second_floor_1"); p = ecAdd(p, -1, 4, -1, rot, "third_floor_1"); p = ecAdd(p, -1, 8, -1, rot, "third_roof");
    ecChildren(0, 1, p, 0, 0, 0);
    if (ecShip) { ecShip = 0; for (int i = 0; i < ecN; i++) if (!strcmp(ecPcs[i].name, "ship")) ecShip = 1; }   /* 배가 달린 가지가 버려졌으면 배도 없음 */
    *ship = ecShip;
    if (ecShip) { int ex, ez; ecRotPos(12, 28, ecSRot, &ex, &ez); *sx = ecSX + ex / 2; *sy = ecSY; *sz = ecSZ + ez / 2; }
    return 1;
}
static void doEndCity(int wantShip) {
    StructureConfig sc;
    if (!getStructureConfig(End_City, G.mc, &sc)) return;
    int rs = sc.regionSize * 16;
    int a0 = floorDiv(rx0_, rs), a1 = floorDiv(rx1_, rs), b0 = floorDiv(rz0_, rs), b1 = floorDiv(rz1_, rs);
    static Piece ec[END_CITY_PIECES_MAX];
    for (int rx = a0; rx <= a1; rx++) for (int rz = b0; rz <= b1 && rcnt < rmax; rz++) {
        Pos p; if (!getStructurePos(End_City, G.mc, G.seed, rx, rz, &p)) continue;
        if (p.x < rx0_ || p.x > rx1_ || p.z < rz0_ || p.z > rz1_) continue;
        if (!viableAt(End_City, p.x, p.z)) continue;
        if (G_ED) {   /* 베드락: 회전으로 고른 네 기둥 중 가장 낮은 땅이 Y60 이상 (베드락 전용 서버 방식), 배도 계산 */
            int cy, ship, sx, sy, sz;
            if (!bedrockEndCity(rx, rz, p.x >> 4, p.z >> 4, &cy, &ship, &sx, &sy, &sz)) continue;
            if (ship != wantShip) continue;
            /* 자바와 같은 깃발 형식 (배포 엔진 복구): 크기 등급<<24 | 조각 수/4<<26 | 배면 dz·dx·높이 */
            int np = ecN, cls = np < 16 ? 0 : np < 46 ? 1 : np < 81 ? 2 : 3, q = 0;
            if (ship) { int ry = (sy - cy + 8) >> 1; if (ry < 0) ry = 0; if (ry > 63) ry = 63; q = (ry << 18) | (sz - p.z + 256) | ((sx - p.x + 256) << 9); }
            emit(p.x, cy, p.z, (cls << 24) | (np > 252 ? (int)0xFC000000 : (np / 4) << 26) | q);
            continue;
        }
        int baseY = 0;
        {   /* game check: lowest of 4 surface samples (rotation dependent) must be >= 60 */
            uint64_t rr = chunkGenerateRnd(G.seed, p.x >> 4, p.z >> 4); int rot = nextInt(&rr, 4);
            int oi = (rot == 1 || rot == 2) ? -5 : 5, oj = (rot == 2 || rot == 3) ? -5 : 5;
            int k = (p.x & ~15) + 7, l = (p.z & ~15) + 7, h = surfaceY(k, l), t;
            t = surfaceY(k, l + oj); if (t < h) h = t; t = surfaceY(k + oi, l); if (t < h) h = t; t = surfaceY(k + oi, l + oj); if (t < h) h = t;
            if (h < 60) continue;
            baseY = h;
        }
        int np = getEndCityPieces(ec, G.seed, p.x >> 4, p.z >> 4), ship = 0, sx = p.x, sy = NOY, sz = p.z;
        for (int i = 0; i < np; i++) if (ec[i].type == END_SHIP) { ship = 1; sx = (ec[i].bb0.x + ec[i].bb1.x) / 2; sz = (ec[i].bb0.z + ec[i].bb1.z) / 2; sy = ec[i].bb0.y < ec[i].bb1.y ? ec[i].bb0.y : ec[i].bb1.y; break; }
        if (ship != wantShip) continue;
        int y = surfaceY(p.x + 7, p.z + 7);
        int cls = np <= 15 ? 0 : np <= 45 ? 1 : np <= 80 ? 2 : 3;   /* 크기: 건물 하나 / 중간 / 큼 / 아주 큼 */
        /* ship: dz 9b | dx 9b | (ship bottom Y - city base Y)/2 6b ; city base = lowest sample (game start Y) */
        int ry = ship ? (baseY + sy - y + 8) >> 1 : 0; if (ry < 0) ry = 0; if (ry > 63) ry = 63;
        emit(p.x, y, p.z, (ship ? ((sz - p.z + 256) | ((sx - p.x + 256) << 9) | (ry << 18)) : 0) | (cls << 24) | ((np > 252 ? 63 : np / 4) << 26));
    }
}
/* all instances of st inside rectangle; returns count of (x,y,z,flag) quads in rectBuf, -1 if too many regions */
int canyon_trace(uint64_t seed, int mc, int cx, int cz, int out[7][3], int *ymin, int *ymax);
int bedrock_canyon_trace(uint64_t seed64, int cx, int cz, int out[6][3], int *ymin, int *ymax);
/* 협곡: 시작 청크가 범위 안에 있는 것. 협곡마다 6개 점 (flag 하위 4비트 = 0 표시점(가운데), 1~6 경로 점; 표시점 flag>>4 = 길이, y = 가장 낮은 바닥) */
static void doCanyons(void) {
    int c0 = rx0_ >> 4, c1 = rx1_ >> 4, d0 = rz0_ >> 4, d1 = rz1_ >> 4;
    for (int cx = c0; cx <= c1; cx++) for (int cz = d0; cz <= d1; cz++) {
        if (rcnt + 7 > rmax) return;
        int p[7][3], lo, hi;
        int bc = G_ED ? bedrock_canyon_trace(G.seed, cx, cz, p, &lo, &hi) : canyon_trace(G.seed, G.mc, cx, cz, p, &lo, &hi);
        if (!bc) continue;
        int mx = G_ED ? (p[2][0] + p[3][0]) / 2 : p[6][0], mz = G_ED ? (p[2][2] + p[3][2]) / 2 : p[6][2];
        int q[7][4] = {{mx, lo < -64 ? -64 : lo, mz, (bc << 4) | ((hi > 255 ? 255 : hi < -64 ? -64 : hi) + 64) << 16}};
        for (int k = 0; k < 6; k++) { q[k+1][0] = p[k][0]; q[k+1][1] = p[k][1]; q[k+1][2] = p[k][2]; q[k+1][3] = k + 1; }
        for (int k = 0; k < 7; k++) { rectBuf[rcnt*4] = q[k][0]; rectBuf[rcnt*4+1] = q[k][1]; rectBuf[rcnt*4+2] = q[k][2]; rectBuf[rcnt*4+3] = q[k][3]; rcnt++; }
    }
}
/* 네더 화석의 마른 가스트 (실제 월드 2,296개와 비교해 맞춘 규칙)
   - 난수 위치는 구조물 상자의 가운데(BoundingBox.getCenter: 최소 + 크기/2)
   - 0.5 미만이면 바닥 높이의 무작위 칸에 놓는데, 그 칸이 화석 뼈 블록이면 못 놓음
   - 뼈 위치표는 화석 종류(14)×회전(4)별 바닥층, 상자 최소 모서리 기준 */
static const char *FOSSIL_BONES[14][4] = {
  {"0,0;0,2;0,4;3,0;3,2","0,0;2,0;2,3;4,0;4,3","0,2;0,4;3,0;3,2;3,4","0,0;0,3;2,0;2,3;4,3"},
  {"0,4;1,2;1,4;2,0;2,1;2,2;2,3;2,4;3,4;4,4","0,0;0,1;0,2;0,3;0,4;1,2;2,1;2,2;3,2;4,2","0,0;1,0;2,0;2,1;2,2;2,3;2,4;3,0;3,2;4,0","0,2;1,2;2,2;2,3;3,2;4,0;4,1;4,2;4,3;4,4"},
  {"0,0;0,1","0,0;1,0","2,0;2,1","0,2;1,2"},
  {"0,0;2,0","0,0;0,2","0,0;2,0","0,0;0,2"},
  {"0,0","0,0","1,0","0,1"},
  {"0,2;0,4;2,0;4,0;6,2;6,4","0,0;0,6;2,0;2,6;4,2;4,4","0,0;0,2;2,4;4,4;6,0;6,2","0,2;0,4;2,0;2,6;4,0;4,6"},
  {"0,2;0,4;1,0","0,0;2,0;4,1","2,4;3,0;3,2","0,2;2,3;4,3"},
  {"2,0","0,2","0,0","0,0"},
  {"0,0;0,2;0,4","0,0;2,0;4,0","2,0;2,2;2,4","0,2;2,2;4,2"},
  {"2,0","0,2","0,0","0,0"},
  {"0,0;0,3;0,6;4,0;4,3;4,6","0,0;0,4;3,0;3,4;6,0;6,4","0,0;0,3;0,6;4,0;4,3;4,6","0,0;0,4;3,0;3,4;6,0;6,4"},
  {"0,0;0,2;3,0;3,2","0,0;0,3;2,0;2,3","0,0;0,2;3,0;3,2","0,0;0,3;2,0;2,3"},
  {"0,0;1,3;2,5","0,2;2,1;5,0","1,0;2,2;3,5","0,3;3,2;5,1"},
  {"0,0;0,3;1,5;5,5;6,0;6,3","0,1;0,5;2,0;2,6;5,0;5,6","0,2;0,5;1,0;5,0;6,2;6,5","0,0;0,6;3,0;3,6;5,1;5,5"}
};
static int fossilGhast(const StructureVariant *sv, int x, int y, int z, int *gx, int *gz, int *mnx, int *mnz) {
    int cx_, cz_, w, d;
    switch (sv->rotation) {
    case 0: cx_ = x + sv->sx - 1; cz_ = z + sv->sz - 1; break;
    case 1: cx_ = x - (sv->sz - 1); cz_ = z + sv->sx - 1; break;
    case 2: cx_ = x - (sv->sx - 1); cz_ = z - (sv->sz - 1); break;
    default: cx_ = x + sv->sz - 1; cz_ = z - (sv->sx - 1); break;
    }
    *mnx = x < cx_ ? x : cx_; *mnz = z < cz_ ? z : cz_;
    w = (sv->rotation & 1) ? sv->sz : sv->sx; d = (sv->rotation & 1) ? sv->sx : sv->sz;
    int c0 = *mnx + w / 2, c1 = y + sv->sy / 2, c2 = *mnz + d / 2;
    uint64_t rnd; setSeed(&rnd, G.seed); rnd = nextLong(&rnd); rnd = jAtPos(rnd, c0, c1, c2);
    if (nextFloat(&rnd) >= 0.5F) return 0;
    *gx = *mnx + nextInt(&rnd, w); *gz = *mnz + nextInt(&rnd, d);
    if (sv->start < 0 || sv->start > 13) return 1;
    const char *b = FOSSIL_BONES[sv->start][sv->rotation & 3];
    int rx = *gx - *mnx, rz = *gz - *mnz;
    while (*b) {
        int bx = 0, bz = 0;
        while (*b >= '0' && *b <= '9') bx = bx * 10 + (*b++ - '0');
        if (*b == ',') b++;
        while (*b >= '0' && *b <= '9') bz = bz * 10 + (*b++ - '0');
        if (bx == rx && bz == rz) return 0;
        if (*b == ';') b++; else break;
    }
    return 1;
}

/* ---- 베드락 구조물 종류 값 (2026-12 복구: 배포 엔진 v1.27과 같은 결과) ----
 * 청크 난수: MT(시드)에서 a=(다음>>1)|1, b=(다음>>1)|1 → MT((a·cx + b·cz) ^ 시드)
 * 지역 난수: MT(rx·341873128712 + rz·132897987541 + 시드 + 소금) */
static void bedChunkMT(BMT *m, int cx, int cz) {
    uint32_t s = (uint32_t)G.seed; BMT m0; bmtSeed(&m0, s);
    uint32_t a = (bmtNext(&m0) >> 1) | 1, b = (bmtNext(&m0) >> 1) | 1;
    bmtSeed(m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ s);
}
static void bedRegionMT(BMT *m, int rx, int rz, uint32_t salt) {
    bmtSeed(m, (uint32_t)((uint64_t)(int64_t)rx * 341873128712ULL + (uint64_t)(int64_t)rz * 132897987541ULL + G.seed + salt));
}
static const uint64_t BED_OCEAN_MASK = 2234207644419073ULL;   /* 바다 바이옴 번호(0~63) 비트 */
static inline int bedIsOcean(int b) { return b >= 0 && b < 64 && ((BED_OCEAN_MASK >> b) & 1); }
static const int BED_SHIP_TO_JAVA[20] = {0,10,4,5,6,14,15,16,7,8,9,17,18,19,1,2,3,11,12,13};   /* 베드락 난파선 번호 → SHIP_NAMES 번호 (앞 14개가 해변용) */
/* 마을: 바이옴 종류 | 버려짐(지역 난수 6번째 값 < 0.02) */
static int bedVillageFlag(int x, int z) {
    int bid = structBiome(0, x, z);
    int t = bid == desert ? 1 : (bid == savanna || bid == savanna_plateau) ? 2 : (bid == taiga || bid == snowy_taiga) ? 3 : bid == snowy_tundra ? 4 : 0;
    BMT m; bedRegionMT(&m, floorDiv(x >> 4, 34), floorDiv(z >> 4, 34), 10387312u);
    uint32_t v = 0; for (int i = 0; i < 6; i++) v = bmtNext(&m);
    if (v * 2.3283064365386963e-10 < 0.02) t |= 8;
    return t;
}
/* 이글루: 지하실 = 청크 난수 2번째 값의 맨 위 비트 */
static int bedIglooFlag(int x, int z) { BMT m; bedChunkMT(&m, x >> 4, z >> 4); bmtNext(&m); return bmtNext(&m) >> 31; }
/* 난파선: 청크 가운데(y 60) 바이옴이 해변이면 y 60, 아니면 y 28에서 청크 모서리 바이옴을 다시 봄 → 해변이면 해변용 14개 중 하나
 * 값 = 종류(0~19, SHIP_NAMES 번호) | 해변 32 | 회전 (첫 값 & 3) << 6 | (셋째 값 % 9) << 8 */
static int bedShipFlag(int x, int z) {
    int xq = x >> 2, zq = z >> 2;
    int b1 = getBiomeAt(&G, 4, (xq & -4) | 2, 15, (zq & -4) | 2);
    int yq = (b1 == 15 || b1 == 16 || b1 == 26) ? 15 : 7;
    int b2 = getBiomeAt(&G, 4, xq & -4, yq, zq & -4);
    int beach = b2 >= 0 && b2 < 27 && ((67207168 >> b2) & 1);   /* 15 버섯 들판 해안, 16 해변, 26 눈 덮인 해변 */
    BMT m; bedChunkMT(&m, x >> 4, z >> 4);
    uint32_t o0 = bmtNext(&m), o1 = bmtNext(&m), o2 = bmtNext(&m);
    if (beach) { o1 = o2; o2 = bmtNext(&m); }   /* 해변에 걸친 배는 난수를 하나 먼저 쓰고 종류를 고름 (월드 47척 모두 일치) */
    return BED_SHIP_TO_JAVA[o1 % (beach ? 14u : 20u)] | (beach ? 32 : 0) | (int)((o0 & 3) << 6) | (int)((o2 % 9) << 8);
}
/* 폐허가 된 차원문: ((모양 << 8) | 거대 32 | 땅속 16 | 환경) + 256 */
static int bedPortalFlag(int st, int x, int z) {
    BMT m; bedChunkMT(&m, x >> 4, z >> 4);
    uint32_t o[5]; for (int i = 0; i < 5; i++) o[i] = bmtNext(&m);
    int normal = o[3] * 2.3283064365386963e-10 >= 0.05;
    int shape = (int)(o[4] % (normal ? 10u : 3u)), env = 6, ug = 0;
    if (st != Ruined_Portal_N) {
        int sx = (x & -16) + 8, sz = (z & -16) + 8;   /* 종류는 청크 가운데 바이옴으로 정함 (월드 144개 대조) */
        int b = getBiomeAt(&G, 4, sx >> 2, surfaceY(sx, sz) >> 2, sz >> 2);
        ug = o[0] * 2.3283064365386963e-10 < 0.5;
        env = b == desert ? 1 : (b == swamp || b == mangrove_swamp) ? 3 : bedIsOcean(b) ? 5 : 0;
    }
    return ((shape << 8) | (normal ? 0 : 32) | (ug ? 16 : 0) | env) + 256;
}
/* 네더 차원문의 모양·높이·상자 (bednether.h). 결과는 out_ptr에 9칸 */
#include "bednether.h"
int bed_nfossil(int cx, int cz) { return bedNetherFossil(G.seed, cx, cz, outBuf); }
int bed_nportal(int x, int z) { bedNetherPortal(G.seed, x >> 4, z >> 4, outBuf); return outBuf[4]; }
/* 보루 잔해: 종류 = 지역 난수 5번째 값을 뒤집은 하위 2비트 */
static int bedBastionFlag(int x, int z) {
    BMT m; bedRegionMT(&m, floorDiv(x >> 4, 30), floorDiv(z >> 4, 30), 30084232u);
    uint32_t v = 0; for (int i = 0; i < 5; i++) v = bmtNext(&m);
    return (int)(~v & 3);
}
int subtypeFlag(int st, int x, int z);
/* 베드락 사막 우물 (배포 엔진 복구, 역분석): 청크마다 MT 씨앗 = 해시(cx*o + cz*n ^ 시드),
 * 1/500, 다음 값 z, 그다음 x (청크 안 0~15), 높이 = surfaceY, 바이옴이 사막이면 있음 */
static uint32_t bedChunkMul[2]; static uint64_t bedChunkMulSeed = 1; static int bedChunkMulOk = 0;
static void bedChunkMuls(void) {
    if (bedChunkMulOk && bedChunkMulSeed == G.seed) return;
    BMT m; bmtSeed(&m, (uint32_t)G.seed);
    bedChunkMul[0] = (bmtNext(&m) >> 1) | 1; bedChunkMul[1] = (bmtNext(&m) >> 1) | 1;
    bedChunkMulSeed = G.seed; bedChunkMulOk = 1;
}
static void bedNetherFossils(void) {   /* 상자의 최소 모서리를 냄. 지형을 5×5 청크씩 계산하므로 그 단위로 돌아서 다시 계산하지 않게 함 */
    int cx0 = (rx0_ >> 4) - 1, cz0 = (rz0_ >> 4) - 1, cx1 = (rx1_ >> 4) + 1, cz1 = (rz1_ >> 4) + 1;
    if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) >= 200001) { rcnt = -1; return; }
    for (int wx = floorDiv(cx0, 5) * 5; wx <= cx1; wx += 5) for (int wz = floorDiv(cz0, 5) * 5; wz <= cz1; wz += 5)
        for (int cx = wx < cx0 ? cx0 : wx; cx < wx + 5 && cx <= cx1; cx++) for (int cz = wz < cz0 ? cz0 : wz; cz < wz + 5 && cz <= cz1 && rcnt < rmax; cz++) {
            int32_t o[5]; if (bedNetherFossil(G.seed, cx, cz, o) != 1) continue;
            int x = o[2] - (o[1] ? BNF_S[o[0]][0] - 1 : 0), z = o[4] - (o[1] ? BNF_S[o[0]][2] - 1 : 0); if (x < rx0_ || x > rx1_ || z < rz0_ || z > rz1_) continue;
            emit(x, o[3], z, 0);
        }
}
static int bedWellY(int x, int z); static int geodeCheck;
static void bedDesertWells(void) {
    int cx0 = rx0_ >> 4, cz0 = rz0_ >> 4, cx1 = rx1_ >> 4, cz1 = rz1_ >> 4;
    if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) >= 200001) { rcnt = -1; return; }
    bedChunkMuls();
    uint32_t o = bedChunkMul[0], n = bedChunkMul[1];
    for (int cz = cz0; cz <= cz1 && rcnt < rmax; cz++)
        for (int cx = cx0; cx <= cx1 && rcnt < rmax; cx++) {
            uint32_t j = ((uint32_t)cx * o + (uint32_t)cz * n) ^ (uint32_t)G.seed;
            BMT m; bmtSeed(&m, ((j << 6) + (j >> 2) + 1493950953u) ^ j);
            if (bmtNext(&m) % 500u) continue;
            int z = (int)(bmtNext(&m) & 15) | (cz << 4);
            int x = (int)(bmtNext(&m) & 15) | (cx << 4);
            int y = surfaceY(x, z);
            if (getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2) != desert) continue;
            if (geodeCheck && G.mc >= MC_1_18 && (y = bedWellY(x, z)) < -64) continue;
            emit(x, y, z, 0);
        }
}


/* ===== 베드락 엔드 관문 (바깥 섬 하이랜드 장식, 배포 엔진 복구) =====
 * 청크 섬 높이값(bedrockEndF(2cx+1, 2cz+1)) > 40 인 청크: 청크 MT(작은 섬과 같은 씨앗)
 * 1번 버림, 코러스 시도 %5번 (x,z = +8+%16, 땅 위에 코러스 자람 — 난수 소비를 그대로 따라 함), 그다음 %700==0 이면 관문
 * 관문 x,z = +8+%16, y = 높이 + 4 + %7 */
#define BCH_MAX 2048
static int bchN, bchP[BCH_MAX][3];
static int bchHas(int x, int y, int z) { for (int i = 0; i < bchN; i++) if (bchP[i][0] == x && bchP[i][1] == y && bchP[i][2] == z) return 1; return 0; }
static void bchAdd(int x, int y, int z) { if (bchN >= BCH_MAX) return; bchP[bchN][0] = x; bchP[bchN][1] = y; bchP[bchN][2] = z; bchN++; }
static int bchAir(int x, int y, int z) { if (bchHas(x, y, z)) return 0; int h = edEndTop(G.seed, x, z); return h < 0 || h < y; }
static void bchGrow(BMT *m, int x, int y, int z, int ox, int oz, int age) {
    static const int DX[4] = {0, 1, 0, -1}, DZ[4] = {-1, 0, 1, 0};
    int p = (int)(bmtNext(m) & 3) + (age ? 1 : 2);
    for (int k = 0, j = y + 1; k < p; k++, j++) {
        if (!bchAir(x, j, z - 1) || !bchAir(x + 1, j, z) || !bchAir(x, j, z + 1) || !bchAir(x - 1, j, z)) return;
        bchAdd(x, j, z);
    }
    int noBranch = 1;
    if (age <= 3) {
        int cnt = (int)(bmtNext(m) & 3) + (age == 0);
        if (cnt == 0) { bchAdd(x, y + p, z); return; }
        int h = y + p;
        for (int n = 0; n < cnt; n++) {
            int l = (int)(bmtNext(m) & 3), i = x + DX[l], jz = z + DZ[l];
            if (abs(i - ox) > 7 || abs(jz - oz) > 7) continue;
            if (!bchAir(i, h, jz) || !bchAir(i, h - 1, jz)) continue;
            int k = l ^ 2;
            if (k != 0 && !bchAir(i, h, jz - 1)) continue;
            if (k != 1 && !bchAir(i + 1, h, jz)) continue;
            if (k != 2 && !bchAir(i, h, jz + 1)) continue;
            if (k != 3 && !bchAir(i - 1, h, jz)) continue;
            bchAdd(i, h, jz);
            bchGrow(m, i, h, jz, ox, oz, age + 1);
            noBranch = 0;
        }
        if (!noBranch) return;
    }
    bchAdd(x, y + p, z);
}
static int bedEndGatewayList(int cx0, int cz0, int cx1, int cz1, int *gx, int *gy, int *gz, int lim) {
    static EndNoise en; static uint64_t s0; static int ok = 0;
    if (!ok || s0 != G.seed) { en.mc = G.mc; bedrockEndNoise(&en.perlin, G.seed); s0 = G.seed; ok = 1; }
    bedChunkMuls(); uint32_t u = bedChunkMul[0], t = bedChunkMul[1];
    int found = 0;
    for (int cz = cz0; cz <= cz1 && found < lim; cz++)
        for (int cx = cx0; cx <= cx1 && found < lim; cx++) {
            if ((int64_t)cx * cx + (int64_t)cz * cz < 4097) continue;
            if (bedrockEndF(&en.perlin, 2 * cx + 1, 2 * cz + 1) <= 40.0) continue;
            BMT m; bmtSeed(&m, ((uint32_t)cx * u + (uint32_t)cz * t) ^ (uint32_t)G.seed);
            bchN = 0;
            bmtNext(&m);
            int n = (int)(bmtNext(&m) % 5u);
            for (int a = 0; a < n; a++) {
                int x = (int)(bmtNext(&m) & 15) + (cx << 4 | 8), z = (int)(bmtNext(&m) & 15) + (cz << 4 | 8);
                int o = edEndTop(G.seed, x, z); if (o < 0) continue;
                if (bchHas(x, o + 1, z)) continue;
                if (!bchHas(x, o, z) && edEndTop(G.seed, x, z) < o) continue;
                bchAdd(x, o + 1, z);
                bchGrow(&m, x, o + 1, z, x, z, 0);
            }
            if (bmtNext(&m) % 700u) continue;
            int x = ((int)(bmtNext(&m) & 15) | (cx << 4)) + 8, z = ((int)(bmtNext(&m) & 15) | (cz << 4)) + 8;
            int h = edEndTop(G.seed, x, z); if (h < 0) continue;
            int y = h + 4 + (int)(bmtNext(&m) % 7u);
            gx[found] = x; gy[found] = y; gz[found] = z; found++;
        }
    return found;
}
static int bchDecorate(BMT *m, int cx, int cz) {
    bmtSeed(m, ((uint32_t)cx * bedChunkMul[0] + (uint32_t)cz * bedChunkMul[1]) ^ (uint32_t)G.seed);
    bchN = 0; bmtNext(m);
    int n = (int)(bmtNext(m) % 5u);
    for (int a = 0; a < n; a++) {
        int x = (int)(bmtNext(m) & 15) + (cx << 4 | 8), z = (int)(bmtNext(m) & 15) + (cz << 4 | 8);
        int o = edEndTop(G.seed, x, z); if (o < 0) continue;
        if (bchHas(x, o + 1, z)) continue;
        bchAdd(x, o + 1, z);
        bchGrow(m, x, o + 1, z, x, z, 0);
    }
    return bchN;
}
static void bfCity(int px, int pz);
static void bfFill(uint64_t seed, int px, int pz) {
    static EndNoise en; bedrockEndNoise(&en.perlin, seed); bedChunkMuls();
    memset(bfB, 0, sizeof bfB); bfPX = px; bfPZ = pz; memset(bfTop, -1, sizeof bfTop); memset(bfLow, 0, sizeof bfLow);
    for (int cx = (px - BF_R - 31) >> 4; cx <= (px + BF_R) >> 4; cx++) for (int cz = (pz - BF_R - 31) >> 4; cz <= (pz + BF_R) >> 4; cz++) {
        if ((int64_t)cx * cx + (int64_t)cz * cz < 4097 || bedrockEndF(&en.perlin, 2 * cx + 1, 2 * cz + 1) <= 40.0) continue;
        BMT m; int n = bchDecorate(&m, cx, cz);
        for (int i = 0; i < n; i++) { int a = bchP[i][0] - px + BF_R, b = bchP[i][2] - pz + BF_R, y = bchP[i][1]; if (a < 0 || b < 0 || a > 2 * BF_R || b > 2 * BF_R) continue;
            { int e = a - BF_R + 20, f = b - BF_R + 20; if (e >= 0 && f >= 0 && e < 41 && f < 41 && y < 128) bfB[e][f][y >> 6] |= 1ULL << (y & 63); }
            if (y > bfTop[a][b]) bfTop[a][b] = (int16_t)y;
            int h = edEndTop(seed, bchP[i][0], bchP[i][2]); if (y == h + 1 || y == h + 2) bfLow[a][b] = 1; }
    }
    bfCity(px, pz);
}
static void bedEndGateways(void) {
    int cx0 = rx0_ >> 4, cz0 = rz0_ >> 4, cx1 = rx1_ >> 4, cz1 = rz1_ >> 4;
    if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) > 40000) { rcnt = -1; return; }
    static int gx[1024], gy[1024], gz[1024];
    int n = bedEndGatewayList(cx0, cz0, cx1, cz1, gx, gy, gz, rmax < 1024 ? rmax : 1024);
    for (int i = 0; i < n; i++) emit(gx[i], gy[i], gz[i], 0);
}
/* 디버그: 블록 사각형 안 베드락 엔드 관문 (최대 60개, out = x,y,z 씩) */
int dbg_endgw(int x0, int z0, int x1, int z1) {
    static int gx[60], gy[60], gz[60];
    int n = bedEndGatewayList(x0 >> 4, z0 >> 4, x1 >> 4, z1 >> 4, gx, gy, gz, 60);
    for (int i = 0; i < n; i++) { outBuf[i * 3] = gx[i]; outBuf[i * 3 + 1] = gy[i]; outBuf[i * 3 + 2] = gz[i]; }
    return n;
}
static void doFossils(void);
static void doGeodes(void);
static int blockBiome(int x, int y, int z); static int javaWellOK(int x, int z); static int javaGatewayY(int x, int z);   /* java_spawn.h */
int structs_rect(int st, int x0, int z0, int x1, int z1, int max) {
    rcnt = 0; rmax = max > 4096 ? 4096 : max; rx0_ = x0; rz0_ = z0; rx1_ = x1; rz1_ = z1;
    switch (st) {
    case Mineshaft: doMineshafts(0); return rcnt;
    case 100: doMineshafts(1); return rcnt;        /* cave spider spawners */
    case 101: doStrongholdSpawners(); return rcnt; /* silverfish spawner (portal room) */
    case 102: doFortress(1); return rcnt;          /* blaze spawners */
    case Fortress: doFortress(0); return rcnt;
    case End_City: doEndCity(0); return rcnt;
    case 121: doEndCity(1); return rcnt;           /* end city with ship */
    case 204: doCanyons(); return rcnt;            /* canyons */
    }
    if (st == Desert_Well && G_ED) { bedDesertWells(); return rcnt; }
    if (st == Nether_Fossil && G_ED) { bedNetherFossils(); return rcnt; }
    if (st == End_Gateway && G_ED) { bedEndGateways(); return rcnt; }
    if (st == 213) { doFossils(); return rcnt; }   /* 화석 (위·아래) */
    if (st == Geode) { doGeodes(); return rcnt; }   /* 정동 */
    if (st == Stronghold && G_ED) {
        static int xs[4096], zs[4096]; int n = bshList(rx0_, rz0_, rx1_, rz1_, xs, zs, rmax);
        for (int i = 0; i < n; i++) {   /* 깃발: 차원문(액자 가운데) 상대 위치 dx·dz(9비트)와 높이 */
            bedrockStrongholdLayout(xs[i] >> 4, zs[i] >> 4); int c = 0;
            if (bshPortal >= 0) {
                const BSH *q = &bsh[bshPortal]; int px, pz;
                switch (q->o) { case 0: px = q->x0 + 5; pz = q->z0 + 2; break; case 1: px = q->x1 - 2; pz = q->z0 + 5; break;
                                case 2: px = q->x0 + 5; pz = q->z1 - 2; break; default: px = q->x0 + 2; pz = q->z0 + 5; }
                int k = px - xs[i], b = pz - zs[i], y = q->y0;
                if ((uint32_t)(k + 255) <= 510u && b >= -255 && b <= 255 && y >= -65 && y <= 445)
                    c = ((k & 511) | ((int)(((uint32_t)y << 19) + 34078720u) & 267911168) | ((b << 9) & 261632)) ^ 268828928;
            }
            emit(xs[i], NOY, zs[i], c);
        }
        return rcnt;
    }
    if (st == Stronghold) {
        StrongholdIter sh; initFirstStronghold(&sh, G.mc, G.seed);
        for (int i = 0; i < 128 && rcnt < rmax; i++) {
            int more = nextStronghold(&sh, &G);
            int x = sh.pos.x, z = sh.pos.z, h = 0;
            if (x >= rx0_ && x <= rx1_ && z >= rz0_ && z <= rz1_ && rcnt < rmax) {
                int np = getStrongholdPieces(pieces, 1024, G.mc, G.seed, x >> 4, z >> 4);
                int dy = jshDY(np), k = np < 1 ? -1 : jshPortal(np);
                if (k >= 0) {   /* 깃발: 차원문 상대 위치와 높이 (배포 엔진 복구) */
                    Piece *q = &pieces[k]; int px, pz;
                    switch (q->rot) { case 1: px = q->bb0.x + 2; pz = q->bb0.z + 5; break; case 2: px = q->bb0.x + 5; pz = q->bb0.z + 2; break;
                                      case 3: px = q->bb1.x - 2; pz = q->bb0.z + 5; break; default: px = q->bb0.x + 5; pz = q->bb1.z - 2; }
                    int f = px - x, i2 = pz - z, b = dy == NOY ? NOY : dy + q->bb0.y + 1;
                    if ((uint32_t)(f + 255) <= 510u && i2 >= -255 && i2 <= 255)
                        h = (((i2 << 9) & 261632) | (f & 511) | ((uint32_t)(b + 64) < 511u ? ((int)(((uint32_t)b << 19) + 33554432u) & 267911168) | 268435456 : 0)) ^ 393472;
                }
            }
            emit(x, NOY, z, h);
            if (!more) break;
        }
        return rcnt;
    }
    StructureConfig sc;
    if (!getStructureConfig(st, G.mc, &sc)) return 0;
    int rs = sc.regionSize * 16;
    int a0 = floorDiv(x0, rs), a1 = floorDiv(x1, rs), b0 = floorDiv(z0, rs), b1 = floorDiv(z1, rs);
    if ((long long)(a1 - a0 + 1) * (b1 - b0 + 1) > 40000) return -1;
    for (int rx = a0; rx <= a1; rx++)
        for (int rz = b0; rz <= b1 && rcnt < rmax; rz++) {
            Pos p;
            if (!getStructurePos(st, G.mc, G.seed, rx, rz, &p)) continue;
            if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
            int jgw = st == End_Gateway && !G_ED && G.mc >= MC_1_18, y = NOY, flag = 0;
            if (jgw) {   /* 게임: 땅이 없으면 안 생기고, 놓을 칸의 바이옴(칸 단위 흔들림 포함)이 엔드 고원이어야 함. 26.4.1 서버의 1,225곳으로 확인 (2026-12-27) */
                if ((int64_t)p.x * p.x + (int64_t)p.z * p.z < 1000 * 1000) continue;
                int hl = 0; for (int k = 0; k < 4 && !hl; k++) hl = getBiomeAt(&G, 4, (p.x + (k & 1 ? 4 : -4)) >> 2, 0, (p.z + (k & 2 ? 4 : -4)) >> 2) == end_highlands;   /* 빠르게 거르기 */
                if (!hl || surfaceY(p.x, p.z) <= 0) continue;
                y = javaGatewayY(p.x, p.z); if (blockBiome(p.x, y, p.z) != end_highlands) continue;
            } else if (!viableAt(st, p.x, p.z)) continue;
            if (st == Desert_Well && G.mc >= MC_1_18 && !javaWellOK(p.x, p.z)) continue;
            if (st == End_Gateway && !jgw) y = surfaceY(p.x, p.z);
            if (st == Bastion) { if (G_ED) flag = bedBastionFlag(p.x, p.z); else { StructureVariant sv; getVariant(&sv, Bastion, G.mc, G.seed, p.x, p.z, -1); flag = sv.start; } } /* 0 주거 1 호글린 2 보물 3 다리 */
            if (st == Village || st == Igloo || st == Shipwreck || st == Ocean_Ruin) flag = subtypeFlag(st, p.x, p.z);
            if (G_ED && (st == Ruined_Portal || st == Ruined_Portal_N)) flag = bedPortalFlag(st, p.x, p.z);
            else if (st == Ruined_Portal || st == Ruined_Portal_N) {
                /* 종류: 하위 4비트 환경(0 보통 1 사막 2 정글 3 늪 4 산 5 바다 6 네더), 16 땅속, 32 거대, 8비트부터 모양 번호 */
                int bid = st == Ruined_Portal_N ? nether_wastes : jpNew() ? javaPortal(p.x, p.z) : getBiomeAt(&G, 4, p.x >> 2, surfaceY(p.x, p.z) >> 2, p.z >> 2);
                StructureVariant sv; getVariant(&sv, st, G.mc, G.seed, p.x, p.z, bid);
                int env = sv.biome == desert ? 1 : sv.biome == jungle ? 2 : sv.biome == swamp ? 3 : sv.biome == mountains ? 4 : sv.biome == ocean ? 5 : st == Ruined_Portal_N ? 6 : 0;
                flag = env | (sv.underground ? 16 : 0) | (sv.giant ? 32 : 0) | (sv.start << 8);
            }
            if (st == Nether_Fossil) {
                /* 놓을 자리(빈 공간 위 바닥)가 실제로 있는지 지형으로 확인하고, 마른 가스트가 붙는지도 계산 */
                static BlendedNoise nbn; static uint64_t nbnSeed = 0; static int nbnInit = 0;
                if (!nbnInit || nbnSeed != G.seed) { initBlendedNoise(&nbn, G.seed, DIM_NETHER); nbnSeed = G.seed; nbnInit = 1; }
                StructureVariant sv; getVariant(&sv, Nether_Fossil, G.mc, G.seed, p.x, p.z, -1);
                if (!isViableNetherFossilTerrain(p.x >> 4, p.z >> 4, &sv, &nbn, G.mc)) continue;
                int gx, gz, mnx, mnz;
                flag = fossilGhast(&sv, p.x + sv.x, sv.y, p.z + sv.z, &gx, &gz, &mnx, &mnz);
                if (flag) flag |= ((gx - mnx) << 4) | ((gz - mnz) << 8);
                emit(mnx, sv.y, mnz, flag);
                continue;
            }
            emit(p.x, y, p.z, flag);
        }
    return rcnt;
}

/* biome area for the map */
static int *areaCache = 0; static long areaCap = 0;
static int *endBuf = 0;
/* ===== 엔드 지도 (배포 엔진 복구): 섬이 있는 칸만 바이옴, 높이는 end_hptr (65×65 float) =====
 * 배율 5 이상: 칸마다 기둥 노이즈 직접, 미만: 8칸 기둥 격자를 만들어 두 방향 보간.
 * set_end_margin(m>=0): 배율 5 이상에서 땅이 있는지만 봄 (높이는 안 구함, 약 20배 빠름) */
float getEndHeightNoise(const EndNoise *en, int x, int z, int range);
static int endMargin = -1; void set_end_margin(int v) { endMargin = v; }
static float endH[65 * 65]; float *end_hptr(void) { return endH; }
static SurfaceNoise esn; static uint64_t esnSeed = 0; static int esnInit = 0;
static void endColumn(double *col, int x, int z) { sampleNoiseColumnEnd(col, &esn, &G.en, x, z, 2, 18); }
static float endHeightFrom(const double *c) {
    if (c[16] > 0.0) return 72.0f;
    for (int k = 15; k >= 0; k--) if (c[k] > 0.0) return (float)(((double)(k + 2) + c[k] / (c[k] - c[k + 1])) * 4.0);
    return 0.0f;
}
/* 엔드 바이옴 한 칸 (getBiomeAt(16)과 같은 답, 둘레 섬만 골라 봐서 빠름) */
int64_t endIslandMin(const EndNoise *en, int x, int z, int range, int64_t h);
static int endBiome16(int cx, int cz) {
    if (G.mc < MC_1_9) return getBiomeAt(&G, 16, cx, 0, cz);
    int64_t r = (int64_t)cx * cx + (int64_t)cz * cz; if (r <= 4096) return the_end;
    int64_t hx = 2 * (int64_t)cx + 1, hz = 2 * (int64_t)cz + 1;
    if (G.en.mc > MC_1_13 && G.en.mc < MC_26_3 && (int)(uint64_t)(hx * hx + hz * hz) < 0) return end_barrens;
    int64_t h = endIslandMin(&G.en, (int)hx, (int)hz, 12, 14401);
    return h < 3600 ? end_highlands : h <= 10000 ? end_midlands : h <= 14400 ? end_barrens : small_end_islands;
}
/* 이 기둥에 땅이 있나만 (높이가 필요 없을 때). 0 근처까지만 정확히 계산하고, 하나라도 땅이면 바로 끝 */
static int endLand(int x, int z) {
    if (G.en.mc > MC_1_13 && G.en.mc < MC_26_3 && (int)((uint32_t)z * (uint32_t)z + (uint32_t)x * (uint32_t)x) < 0) return 0;
    double d = (double)(getEndHeightNoise(&G.en, x, z, 0) - 8.0f);
    static const signed char ORD[17] = {10,9,11,8,12,7,13,14,6,15,16,5,4,3,17,18,2};
    static const double UP[19] = {1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0.984375,0.96875,0.953125,0.9375};
    static const double LO[19] = {0,0,1./7,2./7,3./7,4./7,5./7,6./7,1,1,1,1,1,1,1,1,1,1,1};
    for (int q = 0; q < 17; q++) { int y = ORD[q];
        double h = LO[y], u = UP[y], j = (h * (1.0 - u) * 3000.0 + (1.0 - h) * 30.0) / (u * h) - d - 1.0;
        if (j >= 128.0) continue;
        double n = sampleSurfaceNoiseBetween(&esn, x, y, z, j < -128.0 ? -128.0 : j, 128.0);
        double t = n + d; t = t + 3000.0; t = u * t; t = t + -3000.0; t = t + 30.0; t = h * t; t = t + -30.0;
        if (t > 0.0) return 1; }
    return 0;
}
static void endCell(int idx, const double *c, int bx, int bz) {
    int any = 0; for (int k = 0; k < 17; k++) if (c[k] > 0.0) { any = 1; break; }
    if (!any) { endBuf[idx] = -2; endH[idx] = 0.0f; return; }
    endBuf[idx] = endBiome16(bx >> 4, bz >> 4);
    endH[idx] = endHeightFrom(c);
}
static int *gen_end(int scale, int x, int z, int sx, int sz) {
    if (!esnInit || esnSeed != G.seed) { initSurfaceNoise(&esn, DIM_END, G.seed); esnSeed = G.seed; esnInit = 1; }
    if (!endBuf) endBuf = (int*)malloc(65 * 65 * sizeof(int));
    double col[17];
    if (scale >= 5) {
        if (sz < 1 || sx < 1) return endBuf;
        int nj = sz - 1 < 64 ? sz - 1 : 64, ni = sx - 1 < 64 ? sx - 1 : 64;
        for (int j = 0; j <= nj; j++) {
            int bz = (j + z) * scale + scale / 2;
            for (int i = 0; i <= ni; i++) {
                int bx = x * scale + scale / 2 + i * scale;
                int land = endLand(bx >> 3, bz >> 3), o = j * sx + i;
                if (!land) { endBuf[o] = -2; endH[o] = 0.0f; continue; }
                if (endMargin >= 0) { endBuf[o] = endBiome16(bx >> 4, bz >> 4); endH[o] = 0.0f; continue; }   /* 높이 필요 없음 */
                endColumn(col, bx >> 3, bz >> 3);
                endCell(j * sx + i, col, bx, bz);
            }
        }
        return endBuf;
    }
    static double grid[40 * 40][17];
    int la = ((sx + x) * scale) >> 3, ib = (x * scale) >> 3, nx = la - ib;
    if (nx + 1 > 35) return endBuf;
    int ga = ((z * scale) >> 3) - 1, nz = (((sz + z) * scale) >> 3) - ga;
    if (nz > 35) return endBuf;
    int kb = nx + 4;
    if (nx + 1 >= -2 && nz >= -2)
        for (int db = 0; db <= nz + 2; db++)
            for (int f = ib - 4; f != la; f++) endColumn(grid[db * kb + (f - (ib - 4))], f + 3, db + ga);
    if (sz < 1 || sx < 1) return endBuf;
    int fb = scale / 2, nj = sz - 1 < 64 ? sz - 1 : 64, ni = sx - 1 < 64 ? sx - 1 : 64;
    for (int sb = 0; sb <= nj; sb++) {
        int bz = (sb + z) * scale + fb, r = (bz >> 3) - ga;
        double ya = (double)(bz & 7) * 0.125, xa = 1.0 - ya;
        for (int ka = 0; ka <= ni; ka++) {
            int bx = (ka + x) * scale + fb, c = (bx >> 3) - ib + 1;
            double bb = (double)(bx & 7) * 0.125, ab = 1.0 - bb;
            const double *c00 = grid[r * kb + c], *c10 = grid[r * kb + c + 1], *c01 = grid[(r + 1) * kb + c], *c11 = grid[(r + 1) * kb + c + 1];
            for (int k = 0; k < 17; k++) col[k] = (c00[k] * ab + bb * c10[k]) * xa + ya * (c01[k] * ab + bb * c11[k]);
            endCell(sb * sx + ka, col, bx, bz);
        }
    }
    return endBuf;
}
#define SURF_Y 256   /* 이 높이를 물으면 '땅 위에서 보이는 바이옴'이라는 뜻 (오버월드, 1.18부터) */
static int bedJitOn(void);
static int blockBiome(int x, int y, int z);
static void bedSurfArea(int scale, int x, int z, int sx, int sz, int *out);
static void javaSurfArea(int x, int z, int sx, int sz, int *out);
static int javaSurfOn(void) { return !G_ED && curDim == DIM_OVERWORLD && G.mc >= MC_1_18; }
int *gen_area(int scale, int x, int z, int sx, int sz, int y) {
    if (curDim == DIM_END) return gen_end(scale, x, z, sx, sz);
    Range r = {scale, x, z, sx, sz, y, 1};
    if (bedJitOn() && (scale == 1 || scale == 4)) {   /* 베드락: 블록 바이옴 (8칸 격자 + 흔들림). 축척 4는 칸 가운데 블록 */
        long need = (long)sx * sz;
        if (need > areaCap) { free(areaCache); areaCache = (int*)malloc(need * sizeof(int)); areaCap = need; }
        if (!areaCache) return 0;
        if (y * scale == SURF_Y) { bedSurfArea(scale, x, z, sx, sz, areaCache); return areaCache; }   /* 지도: 땅 높이의 바이옴 */
        int o = scale == 4 ? 2 : 0;
        for (int j = 0; j < sz; j++) for (int i = 0; i < sx; i++)
            areaCache[(long)j * sx + i] = blockBiome((x + i) * scale + o, y * scale + o, (z + j) * scale + o);
        return areaCache;
    }
    if (javaSurfOn() && scale == 1 && y == SURF_Y) {   /* 축척 4부터는 4칸 단위 바이옴이라 흔들림이 없음 */
        long nb = (long)sx * sz; if (nb > areaCap) { free(areaCache); areaCache = (int*)malloc(nb * sizeof(int)); areaCap = nb; }
        if (!areaCache) return 0;
        javaSurfArea(x, z, sx, sz, areaCache); return areaCache;
    }
    size_t need = getMinCacheSize(&G, scale, sx, 1, sz);
    if ((long)need > areaCap) { free(areaCache); areaCache = (int*)malloc(need * sizeof(int)); areaCap = (long)need; }
    if (!areaCache) return 0;
    if (genBiomes(&G, areaCache, r)) return 0;
    return areaCache;
}
/* 베드락 스폰 (베드락 전용 서버 방식): 원점에서 가깝고 기후가 내륙·강 밖인 기둥. 512칸 고리(2048까지) 다음 가장 좋은 점 둘레 32칸 고리(512까지) */
static int64_t bspScore(int x, int z) {
    int64_t np[6]; sampleBiomeNoise(&G.bn, np, x >> 2, 0, z >> 2, NULL, SAMPLE_NO_DEPTH | SAMPLE_NO_BIOME);
    int64_t q[6] = { np[0], np[1], np[2], np[3], 0, np[5] }, p[6];
    for (int i = 0; i < 6; i++) p[i] = (int64_t)((double)(float)((double)q[i] / 10000.0) * 10000.0);
    static const int64_t T[2][6][2] = {
        {{-10000,10000},{-10000,10000},{-1099,10000},{-10000,10000},{0,0},{-10000,-1599}},
        {{-10000,10000},{-10000,10000},{-1099,10000},{-10000,10000},{0,0},{1599,10000}} };
    int64_t best = INT64_MAX;
    for (int t = 0; t < 2; t++) { int64_t miss = 0; for (int i = 0; i < 6; i++) { int64_t v = p[i], d = v > T[t][i][1] ? v - T[t][i][1] : v < T[t][i][0] ? T[t][i][0] - v : 0; miss += d * d; } if (miss < best) best = miss; }
    uint32_t dist = (uint32_t)x * (uint32_t)x + (uint32_t)z * (uint32_t)z;
    return (int64_t)dist + (best << 22);
}
static void bspRings(int cx, int cz, int step, int last, int *bx, int *bz, int64_t *best) {
    float angle = 0;
    for (int r = step; r <= last;) {
        int x = cx + (int)((float)sin((double)angle) * (float)r), z = cz + (int)((float)cos((double)angle) * (float)r);
        int64_t sc = bspScore(x, z); if (sc < *best) { *bx = x; *bz = z; *best = sc; }
        float next = (float)((double)step / (double)(float)r) + angle;
        if (next > (float)(2 * 3.14159265358979323846)) { angle = 0; r += step; } else angle = next;
    }
}
/* 빠른 스폰 추정 (estimateSpawn), out[80..81] */
int spawn_est(void) { Pos p = estimateSpawn(&G, NULL); outBuf[80] = p.x; outBuf[81] = p.z; return 1; }
static Pos bedSpawnPos(int exact) {   /* exact 0: 512칸 고리만 (추정) */
    int x = 0, z = 0; int64_t best = bspScore(0, 0);
    bspRings(0, 0, 512, 2048, &x, &z, &best);
    if (exact) bspRings(x, z, 32, 512, &x, &z, &best);
    Pos p = {x, z}; return p;
}
static Pos javaSpawn(void);   /* java_spawn.h */
int spawn_xz(void) {
    if (G_ED && G.mc >= MC_1_18) { Pos p = bedSpawnPos(1); outBuf[80] = p.x; outBuf[81] = p.z; return 1; }
    Pos p = G.mc >= MC_1_18 ? javaSpawn() : getSpawn(&G); outBuf[80] = p.x; outBuf[81] = p.z; return 1;
}

/* 2단계 빠른 검사 (배포 엔진 복구, 기본 켬): 걸리는 기후마다 노이즈를 따로 두고 한 점에서 모든 기후가 범위 안인 바이옴만 인정 */
static int PF2 = 1; void set_pf2(int v) { PF2 = v; }
static BiomeNoise PBk[5];
static int prefilter2(int mc, int n, int R, int step, int cx, int cz, int margin) {
    static const int order[5] = {NP_CONTINENTALNESS, NP_TEMPERATURE, NP_HUMIDITY, NP_EROSION, NP_WEIRDNESS};
    int lims[16][12], has[16], pl[5], o = 0, p = 0;
    for (int i = 0; i < n; i++) has[i] = limitsFor(mc, idsBuf[i], lims[i]);
    for (int oi = 0; oi < 5; oi++) { int q = order[oi];
        for (int i = 0; i < n; i++) if (has[i] && (lims[i][2*q] != INT_MIN || lims[i][2*q+1] != INT_MAX)) { pl[o++] = q; break; } }
    if (!o) return 1;
    for (int k = 0; k < o; k++) setClimateParaSeed(&PBk[k], G.seed, 0, pl[k], -1);
    for (int i = 0; i < n; i++) if (has[i]) p |= 1 << i;
    int q = 0;
    if (R >= 0 && p) {
        int64_t r = R, r2 = r * r;
        for (int64_t v = -r; v <= r && q != p; v += step) {
            double y = (double)(cx + (int)v) * 0.25;
            for (int64_t x = -r; x <= r && q != p; x += step) {
                if (x * x + v * v > r2) continue;
                int a = p & ~q; if (!a) continue;
                double z = (double)(cz + (int)x) * 0.25;
                for (int k = 0; k < o && a; k++) {
                    double ba = sampleClimatePara(&PBk[k], 0, y, z) * 10000.0; int pp = pl[k];
                    for (int i = 0; i < n; i++) { if (!(a >> i & 1)) continue;
                        double lo = lims[i][2*pp] == INT_MIN ? -1e18 : lims[i][2*pp] - margin, hi = lims[i][2*pp+1] == INT_MAX ? 1e18 : lims[i][2*pp+1] + margin;
                        if (ba < lo || ba > hi) a &= ~(1 << i); }
                }
                q |= a;
            }
        }
    }
    return q == p;
}
int test_seed(uint32_t lo, uint32_t hi, int mc, int n, int R, int step, int cx, int cz, int useSpawn, int fast, int ns) {
    set_seed(lo, hi, mc);
    if (useSpawn) { Pos sp = estimateSpawn(&G, 0); cx = sp.x; cz = sp.z; }
    if (n && fast) {
        if (!prefilter(mc, n, R, step * 2, cx, cz, fast)) return 0;
        if (PF2 && !prefilter2(mc, n, R, step * 2, cx, cz, fast)) return 0;
    }
    for (int k = 0; k < ns; k++) { int ox, oz; if (nearestStruct(sidsBuf[k], R, cx, cz, &ox, &oz, 1) < 0) return 0; }
    if (n == 0) return 1;
    prepY(n);
    int found = 0, all = (1 << n) - 1;
    long long R2 = (long long)R * R;
    for (int pass = 0; pass < 2 && found != all; pass++) {
        int st = pass == 0 ? step * 2 : step;
        for (int x = -R; x <= R && found != all; x += st)
            for (int z = -R; z <= R; z += st) {
                if (pass == 1 && ((x + R) % (2*step) == 0) && ((z + R) % (2*step) == 0)) continue;
                if ((long long)x*x + (long long)z*z > R2) continue;
                int bs[4] = {-9,-9,-9,-9};
                for (int i = 0; i < n; i++) {
                    if (found >> i & 1) continue;
                    int k = yIdx[i];
                    if (bs[k] == -9) bs[k] = getBiomeAt(&G, 4, (cx + x) >> 2, yList[k] >> 2, (cz + z) >> 2);
                    if (matchB(idsBuf[i], bs[k])) found |= 1 << i;
                }
                if (found == all) break;
            }
    }
    return found == all;
}

void nearest(int n, int R, int step, int cx, int cz, int useSpawn, int ns) {
    prepY(n);
    if (useSpawn) { Pos sp = getSpawn(&G); cx = sp.x; cz = sp.z; }
    outBuf[80] = cx; outBuf[81] = cz;
    long long best[16];
    for (int i = 0; i < n; i++) { best[i] = -1; outBuf[i*3] = outBuf[i*3+1] = 0; outBuf[i*3+2] = -1; }
    long long R2 = (long long)R * R;
    for (int x = -R; x <= R; x += step)
        for (int z = -R; z <= R; z += step) {
            long long d2 = (long long)x*x + (long long)z*z;
            if (d2 > R2) continue;
            int bs[4] = {-9,-9,-9,-9};
            for (int i = 0; i < n; i++) {
                if (best[i] >= 0 && d2 >= best[i]) continue;
                int k = yIdx[i];
                if (bs[k] == -9) bs[k] = getBiomeAt(&G, 4, (cx + x) >> 2, yList[k] >> 2, (cz + z) >> 2);
                if (matchB(idsBuf[i], bs[k])) { best[i] = d2; outBuf[i*3] = cx + x; outBuf[i*3+1] = cz + z; }
            }
        }
    for (int i = 0; i < n; i++) {
        long long d = best[i]; int r = 0;
        if (d >= 0) { while ((long long)(r+1)*(r+1) <= d) r++; }
        outBuf[i*3+2] = d < 0 ? -1 : r;
    }
    for (int k = 0; k < ns; k++) {
        int ox = 0, oz = 0; long long d2 = nearestStruct(sidsBuf[k], R, cx, cz, &ox, &oz, 0);
        outBuf[(n+k)*3] = ox; outBuf[(n+k)*3+1] = oz; outBuf[(n+k)*3+2] = d2 < 0 ? -1 : isqrtll(d2);
    }
}
/* 베드락 3D 바이옴 (bedrock_server.exe 1.26.71.1 역분석: 표 0x147195230, 칠하기 0x147195780, 가장 가까운 꼭짓점 0x1441d8290)
 * 8칸 격자점(좌표 8의 배수) 바이옴 중, 흔들린 꼭짓점 8개 가운데 블록에서 가장 가까운 것. 격자점 바이옴 = 기후 그대로
 * 흔들림 난수 씨앗 = 월드 시드 하위 32비트. 거리는 float32, 엄격히 작을 때만 교체 (순서 000,001(z),010(y),011,100(x),…) */
static inline float bjF(uint64_t c) { return (((float)((c >> 24) & 0xffffff)) * 5.9604644775390625e-08f - 0.5f) * 0.9f; }
static void bedJitter(uint32_t seed, int gx, int gy, int gz, float o[3]) {
    const uint64_t M = 0x5DEECE66DULL;
    int32_t ax = (int32_t)((uint32_t)gx * 0x2fc20fu);
    uint64_t az = (uint64_t)((int64_t)gz * 0x6ebfff5LL);
    uint64_t a = (uint64_t)(int64_t)(int32_t)((uint32_t)gy ^ (uint32_t)ax) ^ az;
    uint64_t h = (a * (a * 0x285b825ULL + 0xb)) >> 16;
    uint64_t c = (h ^ ((uint64_t)seed ^ M)) * M + 0xb; o[0] = bjF(c);
    c = c * M + 0xb; o[1] = bjF(c);
    c = c * M + 0xb; o[2] = bjF(c);
}
/* ---------- 블록 바이옴: 자바·베드락 공용 ----------
 * 격자점마다 바이옴을 정하고, 블록은 흔들린 꼭짓점 8개 중 가장 가까운 격자점의 바이옴을 가짐.
 * 에디션마다 다른 것은 bbPick(격자 간격·씨앗·난수)뿐: 자바 4블록·시드 sha256, 베드락 8블록·시드 아래 32비트 */
#define BGC_N 8192
static struct { int gx, gy, gz, b; } bgc[BGC_N]; static uint64_t bgcSeed = 1; static int bgcMc = -1, bgcEd = -1, bgcDim = 99;
static int gridBiome(int gx, int gy, int gz) {   /* 격자점 바이옴 (같은 시드·버전·에디션·차원 동안 기억) */
    if (bgcSeed != G.seed || bgcMc != G.mc || bgcEd != G_ED || bgcDim != curDim) { for (int i = 0; i < BGC_N; i++) bgc[i].b = -1; bgcSeed = G.seed; bgcMc = G.mc; bgcEd = G_ED; bgcDim = curDim; }
    uint32_t hh = ((uint32_t)gx * 0x9E3779B1u) ^ ((uint32_t)gy * 0x85EBCA77u) ^ ((uint32_t)gz * 0xC2B2AE3Du); hh ^= hh >> 15;
    int i = hh & (BGC_N - 1), m = G_ED ? 2 : 1;
    if (bgc[i].b >= 0 && bgc[i].gx == gx && bgc[i].gy == gy && bgc[i].gz == gz) return bgc[i].b;
    int b = getBiomeAt(&G, 4, gx * m, gy * m, gz * m);
    bgc[i].gx = gx; bgc[i].gy = gy; bgc[i].gz = gz; bgc[i].b = b; return b;
}
static void bbPick(int x, int y, int z, int g[3]) {   /* 블록 → 가장 가까운 격자점 */
    if (!G_ED) { voronoiAccess3D(G.sha, x, y, z, &g[0], &g[1], &g[2]); return; }
    int gx = x >> 3, gy = y >> 3, gz = z >> 3;
    float fx = (float)(x & 7) * 0.125f, fy = (float)(y & 7) * 0.125f, fz = (float)(z & 7) * 0.125f, best = 3.4e38f;
    for (int d = 0; d < 8; d++) {
        int dx = d >> 2, dy = d >> 1 & 1, dz = d & 1; float j[3];
        bedJitter((uint32_t)G.seed, gx + dx, gy + dy, gz + dz, j);
        float ex = fx - (float)dx + j[0], ey = fy - (float)dy + j[1], ez = fz - (float)dz + j[2];
        float dd = ex * ex + ey * ey + ez * ez;
        if (dd < best) { best = dd; g[0] = gx + dx; g[1] = gy + dy; g[2] = gz + dz; }
    }
}
static int blockBiome(int x, int y, int z) {
    int gx, gy, gz, n = 1;   /* 둘레 격자점 8개가 모두 같으면 흔들림을 볼 필요 없음 */
    if (G_ED) { gx = x >> 3; gy = y >> 3; gz = z >> 3; } else { gx = (x - 2) >> 2; gy = (y - 2) >> 2; gz = (z - 2) >> 2; }
    int b = gridBiome(gx, gy, gz);
    for (int d = 1; d < 8 && n; d++) if (gridBiome(gx + (d >> 2), gy + (d >> 1 & 1), gz + (d & 1)) != b) n = 0;
    if (n) return b;
    int g[3]; bbPick(x, y, z, g); return gridBiome(g[0], g[1], g[2]);
}
static int BJIT = 1; void set_bjit(int v) { BJIT = v; }
static int bedJitOn(void) { return BJIT && G_ED && curDim == DIM_OVERWORLD && G.mc >= MC_1_18; }
int bed_block_biome(int x, int z, int y) { return blockBiome(x, y, z); }
/* 1.17까지의 지상 세계(층 방식): 지도 타일과 같은 64칸 단위로 계산해 두고 꺼냄.
 * 1.16.1은 요청 범위에 따라 답이 조금 달라서, 지도와 같은 범위로 계산해야 색과 이름이 같음 */
static int layerBiome(int x, int y, int z) {
    static int *tile = 0, tx = 1, tz = 1, tmc = -1, tdim = 99; static uint64_t tseed = 0; static int tok = 0;
    int bx = x & ~63, bz = z & ~63;
    if (!tok || bx != tx || bz != tz || tmc != G.mc || tdim != curDim || tseed != G.seed) {
        Range r = { 1, bx, bz, 64, 64, y, 1 };
        free(tile); tile = allocCache(&G, r); tok = tile && genBiomes(&G, tile, r) == 0;
        tx = bx; tz = bz; tmc = G.mc; tdim = curDim; tseed = G.seed;
        if (!tok) return getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2);
    }
    return tile[(z - bz) * 64 + (x - bx)];
}
/* 화면에 보이는 블록 바이옴 (지도 축척 1과 같은 값). 엔드와 옛 베드락·베드락 네더는 쿼트(4칸) 단위 그대로 */
int biome_at(int x, int z, int y) {
    if (bedJitOn()) { if (y == SURF_Y) { int b; bedSurfArea(1, x, z, 1, 1, &b); return b; } return blockBiome(x, y, z); }
    if (y == SURF_Y && javaSurfOn()) { int b; javaSurfArea(x, z, 1, 1, &b); return b; }
    if (G_ED && curDim == DIM_NETHER) return bedrockNetherBlock(G.seed, x, z);
    if (!G_ED && curDim != DIM_END) {
        if (G.mc >= MC_1_18 || (curDim == DIM_NETHER && G.mc >= MC_1_16_1)) return blockBiome(x, y, z);
        return layerBiome(x, y, z);
    }
    return getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2);
}
/* 구조물 판정용 쿼트(4칸) 바이옴 */
int biome_q(int x, int z, int y) { return getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2); }
int sampleBiomeNoiseYB(const BiomeNoise *bn, int x, int yb, int z);
/* 쿼트 x,z + 블록 y 그대로 깊이 (베드락 구조물 바이옴 검사 방식: 좌표→바이옴 0x1490642d0 키가 x>>2, y, z>>2)
 * 베드락 고대 도시: 청크 모서리 쿼트, y −27 이 깊은 어둠이면 생김 → 실측 231곳 전부 일치 (2026-12-22) */
int biome_qy(int x, int z, int yb) { return sampleBiomeNoiseYB(&G.bn, x >> 2, yb, z >> 2); }
static int G_MCV = MC_26_3;
int mc_wd(void) { return G_MCV; }
void set_mcv(int v) { G_MCV = v; }
/* 사이트에서 고르는 버전과 기능별 최소 버전 (enum 값을 JS로 넘김) */
int mc_const(int i) {
    static const int T[] = { MC_26_3, MC_1_21_11, MC_1_21_1, MC_1_20_6, MC_1_18_2, MC_1_16_1, MC_1_12_2, MC_1_8_9,   /* 0~7 고를 수 있는 버전 */
        MC_1_18, MC_1_19, MC_1_21_1, MC_1_20, MC_1_16_1, MC_1_17, MC_1_14, MC_1_11,
        MC_26_4 };   /* 16 자바 26.4·베드락 26.71 (얼음 동굴). 앞의 번호: 8 지형, 9 고대 도시, 10 시련의 방, 11 길의 잔해, 12 보루 잔해, 13 자수정 정동, 14 약탈자 전초기지, 15 삼림 대저택 */
    return i >= 0 && i < (int)(sizeof T / sizeof T[0]) ? T[i] : -1;
}
int height_at(int x, int z) { return surfaceY(x, z); }
/* 엔드 중앙 섬: 흑요석 기둥 10개 (x,z,반지름,꼭대기 높이,철창) + 출구 포털 높이 + 드래곤 처치 관문 20개(순서대로 x,z,연결된 바깥 x,z) */
static int endBuf2[10 * 5 + 1 + 20 * 4 + 20];
#include "java_gateway.h"
int *end_center(void) {
    uint64_t r; setSeed(&r, G.seed); long long l = (long long)(nextLong(&r) & 65535LL);
    int list[10]; for (int i = 0; i < 10; i++) list[i] = i;
    uint64_t r2; setSeed(&r2, (uint64_t)l);
    for (int j = 10; j > 1; j--) { int k = nextInt(&r2, j); int t = list[j - 1]; list[j - 1] = list[k]; list[k] = t; }
    if (G_ED) bedrockPillarOrder(G.seed, list);   /* 베드락 기둥 순서 */
    for (int i = 0; i < 10; i++) {
        double a = 2.0 * (-3.141592653589793 + (3.141592653589793 / 10.0) * i);
        int x = (int)floor(42.0 * cos(a)), z = (int)floor(42.0 * sin(a)), k = list[i];
        if (G_ED) { x = (int)(42.0 * cos(a)); z = (int)(42.0 * sin(a)); }   /* 베드락: 0 쪽으로 버림 (월드 대조) */
        int *o = &endBuf2[i * 5]; o[0] = x; o[1] = z; o[2] = 2 + k / 3; o[3] = 76 + k * 3; o[4] = (k == 1 || k == 2);
    }
    endBuf2[50] = getEndSurfaceHeight(G.mc, G.seed, 0, 0);
    Pos src[20]; getFixedEndGateways(G.mc, G.seed, src);
    if (G_ED) bedrockGateways(G.seed, src);   /* 베드락 관문 순서·위치 */
    static SurfaceNoise sn; initSurfaceNoise(&sn, DIM_END, G.seed);
    for (int i = 0; i < 20; i++) {
        if (!G_ED && G.mc >= MC_1_18) { int o[3], *q = &endBuf2[51 + i * 4]; javaLinkedGateway(&sn, src[i], o); q[0] = src[i].x; q[1] = src[i].z; q[2] = o[0]; q[3] = o[2]; endBuf2[131 + i] = o[1]; continue; }
        Pos d = getLinkedGatewayPos(&G.en, &sn, G.seed, src[i]);
        int *o = &endBuf2[51 + i * 4]; o[0] = src[i].x; o[1] = src[i].z; o[2] = d.x; o[3] = d.z;
        /* 바깥 관문 높이: 연결 지점 둘레 16칸 안에서 가장 높은 블록 + 10 (게임 규칙) */
        int top = 0;
        if (G_ED) { endBuf2[131 + i] = edGateTopY + 10; continue; }   /* 베드락: 가장 높은 곳 + 10 */
        for (int dz = -16; dz <= 16; dz += 2) for (int dx = -16; dx <= 16; dx += 2) { int h = edGetEndSurfaceHeight(G.mc, G.seed, d.x + dx, d.z + dz); if (h > top) top = h; }
        endBuf2[131 + i] = top > 0 ? top + 10 : -9999;
    }
    return endBuf2;
}
/* 지형 음영용 높이: 1:4 좌표 (x4,z4)부터 step 간격으로 w×h 점의 지표 높이(근사) */
static float hbuf[65 * 65];
float *heights_area(int x4, int z4, int w, int h, int step) {
    if (w * h > 65 * 65) return 0;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++)
        mapApproxHeight(&hbuf[j * w + i], NULL, &G, NULL, x4 + i * step, z4 + j * step, 1, 1);
    return hbuf;
}

/* ================= 동굴 (1.18+ 노이즈 동굴) ================= */
#include "../xcub/terrainnoise.h"
#include "../xcub/rng.h"
static TerrainNoise TN; static uint64_t tnSeed = 0; static int tnInit = 0;
int rp_height(int x, int z);
static int tnMc = -1;
static int tMarg = 16;           /* 타일 둘레 여유(칸): 보통 16, 동굴 입구의 동공(cave_full.h)만 32. tileMargin으로만 바꾸기 */
#define TM_MAX 32
#define CCB (tMarg / 4 + 1)   /* 모서리 캐시 둘레 여유(4칸 단위): 타일 밖 C3M칸까지 */
static int ccx0, ccz0;   /* 지형 모서리 캐시 위치 (아래에서 정의). 시드·버전이 바뀌면 무효로 */
static void ensureTN(void) {
    if (tnInit && tnSeed == G.seed && tnMc == G.mc) return;
    static int tnSetup = 0;   /* 스플라인 설정은 시드와 무관하고, 두 번 부르면 내부 저장소가 넘쳐서 한 번만 */
    if (!tnSetup) { setupTerrainNoise(&TN, G.mc, 0); tnSetup = 1; }
    else if (tnMc != G.mc) setupGenerator(&TN.g, G.mc, 0);   /* 버전을 바꾸면 바이옴 생성기만 다시 */
    tnMc = G.mc;
    initTerrainNoise(&TN, G.seed, DIM_OVERWORLD);
    tnSeed = G.seed; tnInit = 1; ccx0 = ccz0 = -2000000000;
}
static inline double cvPost(double d) { double c = d * 0.64; if (c < -1) c = -1; if (c > 1) c = 1; return c / 2.0 - c * c * c / 24.0; }
static inline double cvSlide(double in, int y) {
    double a = clampedMap(y, -64 + 384 - 80, -64 + 384 - 64, 1.0, 0.0);
    double b = lerp(a, -0.078125, in);
    double c = clampedMap(y, -64 + 0, -64 + 24, 0.0, 1.0);
    return lerp(c, 0.1171875, b);
}
typedef struct { double depth, factor, jagged; } CellP;
static CellP cellParams(int cx, int cz) {
    CellP p; float np[4];
    sampleNoiseParameters(&TN.g.bn, cx, cz, np);
    p.depth = getSpline(TN.g.bn.sp, np) - 0.50375f;
    p.factor = getSpline(TN.factorSpline, np);
    double js = getSpline(TN.jaggednessSpline, np), j = 0;   /* 뾰족함이 0인 곳(대부분)은 무거운 잡음을 안 구함 */
    if (js != 0) { j = sampleDoublePerlin(&TN.noises[OTP_JAGGED], cx * 4 * 1500.0, 0, cz * 4 * 1500.0); j = j >= 0.0 ? j : j / 2.0; }
    p.jagged = j * js;
    return p;
}
/* density at a cell corner: *fin = final density (with caves), *terr = terrain without caves */
static void cornerDens(int cx, int cz, int cy, const CellP *p, double *fin, double *terr) {
    int x = cx * 4, z = cz * 4, y = -64 + cy * 8;
    double sr = sampleSpaghettiRoughness(&TN, x, y, z);
    double en = sampleEntrances(&TN, x, y, z, sr);
    double sc = sampleSlopedCheese(&TN, x, y, z, p->depth, p->factor, p->jagged);
    *fin = sampleFinalDensity(&TN, x, y, z, sr, en, sc);
    if (terr) *terr = cvPost(cvSlide(sc, y));
}
/* 블록 단위 계산용: 게임처럼 "보간 후 결합"이 되도록 성분을 따로 돌려줌 (주 밀도, 지형만, 국수 동굴 4성분) */
static void cornerDensFull(int cx, int cz, int cy, const CellP *p, float o[6]) {
    int x = cx * 4, z = cz * 4, y = -64 + cy * 8;
    double sr = sampleSpaghettiRoughness(&TN, x, y, z);
    double en = sampleEntrances(&TN, x, y, z, sr);
    double sc = sampleSlopedCheese(&TN, x, y, z, p->depth, p->factor, p->jagged);
    double a = fmin(sc, 5.0 * en);
    double b = (sc >= -1000000.0 && sc < 1.5625) ? a : sampleUnderground(&TN, x, y, z, sr, en, sc);
    o[0] = cvSlide(b, y); o[1] = cvSlide(sc, y);
    int inY = y >= -60 && y < 321;
    o[2] = inY ? sampleDoublePerlin(&TN.noises[OTP_NOODLE], x, y, z) : -1;
    o[3] = inY ? (float)(-0.05 + (sampleDoublePerlin(&TN.noises[OTP_NOODLE_THICKNESS], x, y, z) + 1.0) / 2.0 * (-0.1 - -0.05)) : 0;
    o[4] = inY ? sampleDoublePerlin(&TN.noises[OTP_NOODLE_RIDGE_A], x * 2.6666666666666665, y * 2.6666666666666665, z * 2.6666666666666665) : 0;
    o[5] = inY ? sampleDoublePerlin(&TN.noises[OTP_NOODLE_RIDGE_B], x * 2.6666666666666665, y * 2.6666666666666665, z * 2.6666666666666665) : 0;
}
static int caveBuf[64 * 64];
void carve_tile_into(uint64_t seed, int mc, int x0, int z0, int size, int sliceY, uint8_t *mask);
extern int g_carveBedrock;
int bedrock_canyon_trace(uint64_t seed64, int cx, int cz, int out[6][3], int *ymin, int *ymax);
#define NOSLICE (-99999)
static uint8_t carve2D[(1024 * 1024) / 8];
#define C3M tMarg   /* 타일 둘레 여유. 전에는 없어서 256칸 경계 너머의 동굴을 못 봤음 */
#define C3W (256 + 2 * C3M)
#define C3MAXW (256 + 2 * TM_MAX)
static uint8_t carve3D[(C3MAXW * C3MAXW * 384) / 8];
static int c3x = 1 << 30, c3z = 1 << 30; static uint64_t c3seed = 0; static int c3dirty = 0;   /* 던전 방·용암 호수를 파 넣은 땅: 다음에 쓸 때 처음부터 다시 (안 그러면 두 번째 계산부터 몹·상자가 달라짐) */
static inline void c3set(int x0, int z0, int x, int y, int z) {
    if (x < x0 - C3M || x >= x0 + 256 + C3M || z < z0 - C3M || z >= z0 + 256 + C3M || y < -64 || y > 319) return;
    long i = ((long)(y + 64) * C3W + (z - z0 + C3M)) * C3W + (x - x0 + C3M); carve3D[i >> 3] |= (uint8_t)(1 << (i & 7));
}
enum { B_SOLID, B_AIR, B_WATER, B_LAVA, B_THIN };   /* B_THIN: 공기도 단단한 칸도 아님 (레일·거미줄·횃불) */
static int fdiv(int a, int b);
/* 구조물이 공기를 직접 놓은 자리(베드락 폐광)와 던전 방·호수: 지하수와 상관없이 공기 */
static uint8_t air3D[(C3MAXW * C3MAXW * 384) / 8]; static int airOn = 0;
static inline long c3idx(int x, int y, int z) { return ((long)(y + 64) * C3W + (z - c3z + C3M)) * C3W + (x - c3x + C3M); }
static int c3sm = 0, c3sx, c3sz, c3ss; static uint8_t c3sM[32 * 32 * 384 / 8];   /* 정동 검사용 작은 카버 마스크: 켜면 carved3가 256칸 대신 이것만 봄 */
static inline int c3in(int x, int y, int z) { if (c3sm) return 1; return x >= c3x - C3M && x < c3x + 256 + C3M && z >= c3z - C3M && z < c3z + 256 + C3M && y >= -64 && y <= 319; }
static inline void airset(int x, int y, int z) { if (!c3in(x, y, z)) return; long i = c3idx(x, y, z); air3D[i >> 3] |= (uint8_t)(1 << (i & 7)); }
static uint32_t bHash = 0;   /* 지금 땅 다듬기(beard_set) 자료의 지문: 폐광을 놓을 때 물이 있는지 보는 데 쓰이므로 바뀌면 다시 계산 */
static int blockAt(int x, int y, int z); static int noCarve;
/* 폐광 통로·방도 빈 공간으로 (던전보다 먼저 생기는 구조물). 월드 파일 비교에서 던전을 놓친 원인 1위였음 */

/* 베드락 폐광 빈 공간을 지형에 새김 (던전·동굴 입구 판정용) */
typedef struct { int k, x0, y0, z0, x1, y1, z1, orient, rails, spider; } BMP;
/* 조각 하나를 청크 하나만큼 놓음. 게임: 그 청크 안 조각 둘레(한 칸 밖까지)에 물·용암이 있으면 그 청크에는 안 놓음 */
/* 깊은 어둠에는 안 놓음: 청크로 자른 상자(한 칸 넓힌 것)의 가운데 바이옴을 봄 (26.71 월드 8개: 깊은 어둠의 통로 조각 713개 중 666개가 없고, 다른 바이옴은 30,791개 중 63개만 없음) */
static int bmDark(int a, int b, int c, int d, int e, int f) { return G.mc >= MC_1_19 && biome_at((a + b) / 2, (c + d) / 2, (e + f) / 2) == deep_dark; }
static int bmpLiquid(const BMP *p, int ax, int az) {
    int a = p->x0 - 1 > ax ? p->x0 - 1 : ax, b = p->x1 + 1 < ax + 15 ? p->x1 + 1 : ax + 15, c = p->z0 - 1 > az ? p->z0 - 1 : az, d = p->z1 + 1 < az + 15 ? p->z1 + 1 : az + 15, e = p->y0 - 1, f = p->y1 + 1;
    if (bmDark(a, b, c, d, e, f)) return 1;
    #define LQ(x, y, z) (blockAt(x, y, z) >= B_WATER)
    for (int x = a; x <= b; x++) for (int z = c; z <= d; z++) if (LQ(x, e, z) || LQ(x, f, z)) return 1;
    for (int x = a; x <= b; x++) for (int y = e; y <= f; y++) if (LQ(x, y, c) || LQ(x, y, d)) return 1;
    for (int z = c; z <= d; z++) for (int y = e; y <= f; y++) if (LQ(a, y, z) || LQ(b, y, z)) return 1;
    #undef LQ
    return 0;
}
static BMP bmL[8192]; static int bmLN = 0; static uint8_t bmDone[16 + TM_MAX / 8][16 + TM_MAX / 8];   /* 타일 둘레의 폐광 조각, 이미 놓은 청크 */
static void stampMineshaftsBedrock(int x0, int z0) {   /* 조각만 모아 두고, 실제로 놓는 것은 그 청크를 볼 때 (물 검사가 느려서) */
    bmLN = 0; memset(bmDone, 0, sizeof bmDone);
    for (int cx = (x0 >> 4) - 8; cx <= ((x0 + 255) >> 4) + 8; cx++) for (int cz = (z0 >> 4) - 8; cz <= ((z0 + 255) >> 4) + 8; cz++) {
        int np = bedrockMineshaftLayout(cx, cz);
        for (int i = 0; i < np && bmLN < 8192; i++) { BMS *p = &bms[i];
            if (p->x1 < x0 - C3M || p->x0 >= x0 + 256 + C3M || p->z1 < z0 - C3M || p->z0 >= z0 + 256 + C3M) continue;
            bmL[bmLN++] = (BMP){p->kind, p->x0, p->y0, p->z0, p->x1, p->y1, p->z1, p->orient, p->rails, p->spider}; }
    }
    if (bmLN) { memset(air3D, 0, sizeof air3D); airOn = 1; }
}
static void bmChunk(int ax, int az) {   /* 청크 하나에 폐광을 놓음 */
    int nc = noCarve; noCarve = 0;
    for (int i = 0; i < bmLN; i++) { const BMP *p = &bmL[i];
        if (p->x1 < ax || p->x0 > ax + 15 || p->z1 < az || p->z0 > az + 15 || bmpLiquid(p, ax, az)) continue;
        #define PUT(x, y, z) do { if ((x) >= ax && (x) < ax + 16 && (z) >= az && (z) < az + 16) airset(x, y, z); } while (0)
        if (p->k == 1) {
            BMS q; memset(&q, 0, sizeof q); q.kind = p->k; q.x0 = p->x0; q.y0 = p->y0; q.z0 = p->z0; q.x1 = p->x1; q.y1 = p->y1; q.z1 = p->z1; q.orient = p->orient; q.rails = p->rails;
            int len = (p->orient & ~2) ? p->x1 - p->x0 : p->z1 - p->z0;
            for (int lz = 0; lz <= len; lz++) for (int lx = 0; lx <= 2; lx++) {
                int sup = (lz % 5) == 2, wx, wz; bmsWorld(&q, lx, lz, &wx, &wz);
                for (int ly = 0; ly <= 2; ly++) {
                    if (sup && !(lx == 1 && ly < 2)) continue;
                    if (p->rails && lx == 1 && ly == 0) continue;
                    PUT(wx, p->y0 + ly, wz);
                }
            }
            continue;
        }
        int ya = p->y0, yb = p->y1;
        if (p->k == 0) { ya += 1; if (yb > ya + 2) yb = ya + 2; }
        for (int x = p->x0; x <= p->x1; x++) for (int z = p->z0; z <= p->z1; z++) for (int y = ya; y <= yb; y++) PUT(x, y, z);
        #undef PUT
    }
    noCarve = nc;
}
static void stampMineshafts(int x0, int z0) {
    static Pos ms[512];
    int n = getMineshafts(G.mc, G.seed, (x0 >> 4) - 8, (z0 >> 4) - 8, ((x0 + 255) >> 4) + 8, ((z0 + 255) >> 4) + 8, ms, 512); if (n > 512) n = 512;
    for (int k = 0; k < n; k++) {
        int cx = ms[k].x >> 4, cz = ms[k].z >> 4, mesa = 0;
        if (!mineshaftBiome(cx, cz, &mesa)) continue;
        int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz);
        int dy = mineshaftYOffset(np, mesa);
        for (int i = 0; i < np; i++) {
            Piece *p = &pieces[i];
            int ya = p->bb0.y + dy, yb = p->bb1.y + dy;
            if (p->type == MS_ROOM) { ya += 1; if (yb > ya + 2) yb = ya + 2; }
            if (p->bb1.x < x0 - C3M || p->bb0.x >= x0 + 256 + C3M || p->bb1.z < z0 - C3M || p->bb0.z >= z0 + 256 + C3M) continue;
            if (p->type == MS_CORRIDOR) {
                /* 통로: 3×3 빈 공간이지만 5칸마다 울타리 기둥·판자, 레일 통로는 바닥 가운데 레일 */
                int len = (p->rot == 0 || p->rot == 2) ? p->bb1.z - p->bb0.z : p->bb1.x - p->bb0.x;
                int rails = p->additionalData & 1;
                for (int lz = 0; lz <= len; lz++) for (int lx = 0; lx <= 2; lx++) {
                    int sup = (lz % 5) == 2;
                    int wx = lx, wz = lz; rotPos(p->bb0, p->bb1, &wx, &wz, p->rot);
                    for (int ly = 0; ly <= 2; ly++) {
                        if (sup && (lx != 1 || ly == 2) && !(lx == 1 && ly < 2)) continue;   /* 울타리(양옆 y0~1)·판자(y2) */
                        if (rails && lx == 1 && ly == 0) continue;
                        c3set(x0, z0, wx, p->bb0.y + dy + ly, wz);
                    }
                }
                continue;
            }
            for (int x = p->bb0.x; x <= p->bb1.x; x++) for (int z = p->bb0.z; z <= p->bb1.z; z++) for (int y = ya; y <= yb; y++) c3set(x0, z0, x, y, z);
        }
    }
}
static void tileMargin(int m) { if (m != tMarg) { tMarg = m; c3x = 1 << 30; ccx0 = ccz0 = -2000000000; } }   /* 여유가 바뀌면 잡아 둔 땅과 모서리를 버림 */
static int c3Raw = 0, c3isRaw = 0;   /* c3Raw 1이면 폐광 자리를 파 두지 않은 땅(폐광을 놓기 전)을 달라는 뜻, c3isRaw는 지금 잡힌 땅. 바꿀 때마다 c3dirty = 1 */
static int ensureCarve3D(int x0, int z0) {   /* 새로 팠으면 1 */
    static int c3ed = -1; static uint32_t c3bh = 0;
    if (c3x == x0 && c3z == z0 && c3seed == G.seed && c3ed == G_ED && c3isRaw == c3Raw && (!c3dirty || c3Raw) && (!G_ED || c3bh == bHash)) { c3dirty = 0; return 0; }
    c3bh = bHash; c3ed = G_ED; c3dirty = 0; c3isRaw = c3Raw;
    g_carveBedrock = G_ED; carve_tile_into(G.seed, G.mc, x0 - C3M, z0 - C3M, C3W, NOSLICE, carve3D);
    airOn = 0; bmLN = 0; c3x = x0; c3z = z0; c3seed = G.seed;
    if (G_ED) stampMineshaftsBedrock(x0, z0); else if (!c3Raw) stampMineshafts(x0, z0);
    return 1;
}
static inline int carved3(int x, int y, int z) {
    if (c3sm) { int a = x - c3sx, b = z - c3sz; if (a < 0 || b < 0 || a >= c3ss || b >= c3ss) return 0; int k = ((y + 64) * c3ss + b) * c3ss + a; return c3sM[k >> 3] >> (k & 7) & 1; }
    long i = ((long)(y + 64) * C3W + (z - c3z + C3M)) * C3W + (x - c3x + C3M);
    return (carve3D[i >> 3] >> (i & 7)) & 1;
}
static inline int carved2(int x, int z, int x0, int z0, int size) {
    long i = (long)(z - z0) * size + (x - x0);
    return (carve2D[i >> 3] >> (i & 7)) & 1;
}
int *cave_ptr(void) { return caveBuf; }
/* 단면: 칸마다 0 = 돌, 1 = 동굴 빈 공간, 2 = 지표 위(하늘/바다). step = 칸 간격(4블록 단위 셀 수) */
int cave_slice(int cx0, int cz0, int w, int h, int step, int y) { if (G.mc < MC_1_18) { return 0; }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN();
    if (y < -64) y = -64; if (y > 319) y = 319;
    int x0b = cx0 * 4, z0b = cz0 * 4, size = w * step * 4, carveOn = size <= 1024 && w == h;
    ensureAQ(); aqReset();
    if (carveOn) { g_carveBedrock = G_ED; carve_tile_into(G.seed, G.mc, x0b, z0b, size, y, carve2D); }
    int cy = (y + 64) / 8; double t = ((y + 64) - cy * 8) / 8.0;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
        int cx = cx0 + i * step, cz = cz0 + j * step;
        CellP p = cellParams(cx, cz);
        double f0, t0, f1 = 0, t1 = 0;
        cornerDens(cx, cz, cy, &p, &f0, &t0);
        if (t > 0) cornerDens(cx, cz, cy + 1, &p, &f1, &t1); else { f1 = f0; t1 = t0; }
        double f = f0 + (f1 - f0) * t, tr = t0 + (t1 - t0) * t;
        int code = f > 0 ? 0 : (tr > 0 ? 1 : 2);
        if (code == 0 && carveOn) {
            /* 카버 동굴·협곡: 칸 안의 몇 지점이 파였는지 */
            int bx = cx * 4, bz = cz * 4, span = step * 4, hit = 0, tot = 0, d = span >= 8 ? span / 4 : 1;
            for (int zz = d / 2; zz < span; zz += d) for (int xx = d / 2; xx < span; xx += d) { tot++; hit += carved2(bx + xx, bz + zz, x0b, z0b, size); }
            if (hit * 4 >= tot) code = 3;
        }
        if (code == 1 || code == 3) {
            /* 대수층: 물이나 용암이 찼는지 */
            int a = y <= -56 && code == 3 ? 2 : aquiferSubstance(cx * 4 + 2, y, cz * 4 + 2, code == 3 ? 0.0 : f);
            code = a < 0 ? 0 : a == 1 ? 5 : a == 2 ? 4 : code;
        }
        caveBuf[j * w + i] = code;
    }
    return 1;
}
/* 동굴 입구: 동굴 없이 계산한 지표와 실제 지표의 차이(블록). 0이면 입구 아님. 결과는 caveBuf에 (깊이<<16)|(실제 지표+64) */
static int topY(int cx, int cz, const CellP *p, int from, int to, int useTerr) {
    double prev = 0; int first = 1; double fin, terr;
    for (int cy = from; cy >= to; cy--) {
        cornerDens(cx, cz, cy, p, &fin, &terr);
        double d = useTerr ? terr : fin;
        if (d > 0) {
            if (first) return -64 + cy * 8;
            double tt = prev / (prev - d); /* 위 코너(prev<=0)에서 아래 코너(d>0) 사이 0이 되는 곳 */
            return -64 + cy * 8 + (int)((1 - tt) * 8);
        }
        prev = d; first = 0;
    }
    return -9999;
}
static int joEntrances(int cx0, int cz0);   /* java_open.h */
int cave_entrances(int cx0, int cz0, int w, int h, int step) { if (G.mc < MC_1_18) { return 0; }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN();
    int carveOn = step == 1 && w == 64 && h == 64;
    if (!G_ED && carveOn) return joEntrances(cx0, cz0);
    if (carveOn) ensureCarve3D(cx0 * 4, cz0 * 4);
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
        int cx = cx0 + i * step, cz = cz0 + j * step;
        int pre = samplePreliminarySurfaceLevel(&TN, cx * 4, cz * 4);
        caveBuf[j * w + i] = 0;
        if (pre < 40) continue; /* 깊은 바다 밑은 제외 */
        CellP p = cellParams(cx, cz);
        int from = (pre + 64) / 8 + 5; if (from > 47) from = 47;
        int ter = topY(cx, cz, &p, from, (pre + 64) / 8 - 2, 1);
        if (ter < 63) continue; /* 해수면 아래는 물이 차 있으니 입구로 안 봄 */
        int act = topY(cx, cz, &p, (ter + 64) / 8 + 1, (ter + 64) / 8 - 12, 0);
        if (act == -9999) act = ter - 96;
        if (carveOn) {
            /* 지표에서 아래로 내려가며, 노이즈 동굴이든 카버든 비어 있는 동안 계속 */
            int bx = cx * 4, bz = cz * 4, yy = ter - 1;
            while (yy > ter - 100 && yy > -60) {
                int air = yy > act;
                if (!air) { int c = 0; c += carved3(bx + 1, yy, bz + 1); c += carved3(bx + 2, yy, bz + 2); c += carved3(bx + 3, yy, bz + 1); c += carved3(bx + 1, yy, bz + 3); air = c >= 2; }
                if (!air) break;
                yy--;
            }
            if (ter - yy > ter - act) act = yy;
        }
        int dep = ter - act;
        if (dep >= 8) caveBuf[j * w + i] = (dep << 16) | (act + 64);
    }
    return 1;
}

/* ================= 던전 · 용암 호수 (가능성 판정) =================
 * 타일(256칸) 하나에 대해 지형을 블록 단위로 근사: 노이즈 밀도(셀 꼭짓점 보간) + 카버. 물/용암 대수층은 단순화. */
static int fdiv(int a, int b) { return a >= 0 ? a / b : -((-a + b - 1) / b); }
#define CW (64 + 2 * CCB)
#define CH 49
#define CWMAX (64 + 2 * (TM_MAX / 4 + 1))
static float cVal[CWMAX * CWMAX * CH][6];
static uint8_t cHas[CWMAX * CWMAX * CH];
static CellP cPar[CWMAX * CWMAX]; static uint8_t cParHas[CWMAX * CWMAX];
static int ccx0, ccz0;
typedef struct { float v[6]; int x, y, z; uint32_t g; } OutC; typedef struct { CellP p; int x, z; uint32_t g; } OutP;
static OutC oC[65536]; static OutP oP[1024]; static uint32_t oGn = 1; static uint64_t oSeed; static int oMc, oEd;
static void cornerReset(int cx0, int cz0) { oGn++; ensureAQ(); aqReset(); ccx0 = cx0 - CCB; ccz0 = cz0 - CCB; memset(cHas, 0, sizeof cHas); memset(cParHas, 0, sizeof cParHas); }
static const float *corner(int cx, int cy, int cz) {
    static float tmpR[8][6]; static int ti; float *tmp = tmpR[ti = (ti + 1) & 7];   /* 모서리 8개를 한꺼번에 쓰므로 자리도 8개 (하나를 같이 쓰면 8개가 모두 마지막 값이 됨) */
    int i = cx - ccx0, k = cz - ccz0;
    if (cy < 0) cy = 0; if (cy > 48) cy = 48;
    if (i < 0 || k < 0 || i >= CW || k >= CW) {   /* 저장 칸 밖 (베드락 폐광이 멀리까지 땅을 봄): 전에는 부를 때마다 다시 계산해서 폐광이 있는 타일이 2~4배 느렸음 */
        if (oSeed != G.seed || oMc != G.mc || oEd != G_ED) { oSeed = G.seed; oMc = G.mc; oEd = G_ED; oGn++; }
        uint32_t h = (uint32_t)cx * 73856093u ^ (uint32_t)cz * 19349663u, q = ((h ^ (uint32_t)cy * 83492791u) * 2654435761u) >> 16, w = (h * 2654435761u) >> 22;
        OutC *e = &oC[q];
        if (e->g != oGn || e->x != cx || e->y != cy || e->z != cz) {
            OutP *o = &oP[w]; if (o->g != oGn || o->x != cx || o->z != cz) { o->p = cellParams(cx, cz); o->g = oGn; o->x = cx; o->z = cz; }
            cornerDensFull(cx, cz, cy, &o->p, e->v); e->g = oGn; e->x = cx; e->y = cy; e->z = cz;
        }
        memcpy(tmp, e->v, sizeof e->v); return tmp;   /* 모서리 8개를 함께 쓰는 동안 같은 자리가 덮일 수 있어서 값을 옮겨 줌 */
    }
    int pi = k * CW + i, idx = pi * CH + cy;
    if (!cHas[idx]) {
        if (!cParHas[pi]) { cPar[pi] = cellParams(cx, cz); cParHas[pi] = 1; }
        cornerDensFull(cx, cz, cy, &cPar[pi], cVal[idx]); cHas[idx] = 1;
    }
    return cVal[idx];
}

/* ================= 대수층 (동굴에 물·용암 채우기, NoiseBasedAquifer) ================= */
static DoublePerlinNoise AQ_barrier, AQ_flood, AQ_spread, AQ_lava;
static PerlinNoise AQ_oct[8];
static uint64_t AQ_posLo, AQ_posHi, aqSeed = 0; static int aqInit = 0;
static void ensureAQ(void) {
    if (aqInit && aqSeed == G.seed) return;
    Xoroshiro wsx; xSetSeed(&wsx, G.seed);
    uint64_t lo = xNextLong(&wsx), hi = xNextLong(&wsx);
    static const double amp1[1] = {1.0};
    Xoroshiro x;
    x = (Xoroshiro){lo ^ 0xe170fda6c51d093fULL, hi ^ 0x134f3e4bc3f40b0cULL}; xDoublePerlinInit(&AQ_barrier, &x, AQ_oct + 0, amp1, -3, 1, -1);
    x = (Xoroshiro){lo ^ 0x1b5d4f85fdc2d89eULL, hi ^ 0x22c7e3e611bf67c6ULL}; xDoublePerlinInit(&AQ_flood, &x, AQ_oct + 2, amp1, -7, 1, -1);
    x = (Xoroshiro){lo ^ 0x08f136f47cd9aaa2ULL, hi ^ 0x3666182f5fa0ac6fULL}; xDoublePerlinInit(&AQ_spread, &x, AQ_oct + 4, amp1, -5, 1, -1);
    x = (Xoroshiro){lo ^ 0x0e5121277ab51b72ULL, hi ^ 0x2724d8c56aa005baULL}; xDoublePerlinInit(&AQ_lava, &x, AQ_oct + 6, amp1, -1, 1, -1);
    x = (Xoroshiro){lo ^ 0x7bb15cc403c6ace6ULL, hi ^ 0x0bdd56bc9d232691ULL};
    AQ_posLo = xNextLong(&x); AQ_posHi = xNextLong(&x);
    aqSeed = G.seed; aqInit = 1;
}
static inline int64_t mthSeed(int x, int y, int z) {
    int64_t l = (int64_t)(x * 3129871) ^ ((int64_t)z * 116129781LL) ^ (int64_t)y;
    l = l * l * 42317861LL + l * 11LL;
    return l >> 16;
}
enum { F_AIR = 0, F_WATER = 1, F_LAVA = 2 };
typedef struct { int level, type; } FStat;
#define WAY_BELOW (-32768)
static inline FStat globalFluid(int y) { FStat f; if (y < -54) { f.level = -54; f.type = F_LAVA; } else { f.level = 63; f.type = F_WATER; } return f; }
static inline int fAt(FStat f, int y) { return y < f.level ? f.type : F_AIR; }
/* 미리 계산한 지표 높이: 4칸 단위로 캐시 */
#define PSN 4096
static int psKey[PSN * 2], psVal[PSN]; static uint8_t psHas[PSN];
static int prelimSurf(int x, int z) {
    int qx = x >> 2, qz = z >> 2; unsigned h = ((unsigned)qx * 73856093u ^ (unsigned)qz * 19349663u) & (PSN - 1);
    for (int t = 0; t < 8; t++) { unsigned k = (h + t) & (PSN - 1);
        if (psHas[k] && psKey[k * 2] == qx && psKey[k * 2 + 1] == qz) return psVal[k];
        if (!psHas[k]) { psHas[k] = 1; psKey[k * 2] = qx; psKey[k * 2 + 1] = qz; return psVal[k] = samplePreliminarySurfaceLevel(&TN, qx << 2, qz << 2); } }
    return samplePreliminarySurfaceLevel(&TN, qx << 2, qz << 2);
}
int f264DeepDark(const BiomeNoise *bn, int x, int y, int z);
static int isDeepDark(int x, int y, int z) {
    if (!G_ED && G.mc >= MC_26_4) return f264DeepDark(&G.bn, x, y, z);
    int64_t np[6]; sampleBiomeNoise(&G.bn, np, x >> 2, y >> 2, z >> 2, NULL, SAMPLE_NO_BIOME);
    return np[3] < -2250 && np[4] > 9000;
}
static inline double AQF(double v) { return !G_ED && G.mc >= MC_26_4 ? (double)(float)v : v; }   /* 26.4 자바는 노이즈 값을 float로 넘김 */
static FStat computeFluid(int x, int y, int z) {
    static const int OFF[13][2] = {{0,0},{-2,-1},{-1,-1},{0,-1},{1,-1},{-3,0},{-2,0},{-1,0},{1,0},{-2,1},{-1,1},{0,1},{1,1}};
    FStat glob = globalFluid(y);
    int minS = 1 << 30, j = y + 12, k = y - 12, flag = 0;
    for (int o = 0; o < 13; o++) {
        int l = x + OFF[o][0] * 16, i1 = z + OFF[o][1] * 16;
        int j1 = prelimSurf(l, i1), k1 = j1 + 8;
        int center = OFF[o][0] == 0 && OFF[o][1] == 0;
        if (center && k > k1) return glob;
        int above = j > k1;
        if (above || center) {
            FStat fs = globalFluid(k1);
            if (fAt(fs, k1) != F_AIR) { if (center) flag = 1; if (above) return fs; }
        }
        if (j1 < minS) minS = j1;
    }
    /* 지표 높이(유체 면) */
    int level;
    double d0, d1;
    if (isDeepDark(x, y, z)) { d0 = -1; d1 = -1; }
    else {
        int i = minS + 8 - y;
        double d2 = flag ? clampedMap(i, 0.0, 64.0, 1.0, 0.0) : 0.0;
        double d3 = AQF(sampleDoublePerlin(&AQ_flood, x, y * 0.67, z)); if (d3 < -1) d3 = -1; if (d3 > 1) d3 = 1;
        double d4 = -0.3 + (d2 - 1.0) / (0.0 - 1.0) * (0.8 - -0.3);   /* map(d2, 1,0, -0.3,0.8) */
        double d5 = -0.8 + (d2 - 1.0) / (0.0 - 1.0) * (0.4 - -0.8);   /* map(d2, 1,0, -0.8,0.4) */
        d0 = d3 - d5; d1 = d3 - d4;
    }
    if (d1 > 0) level = glob.level;
    else if (d0 > 0) {
        int kx = fdiv(x, 16), ly = fdiv(y, 40), iz = fdiv(z, 16);
        int j1 = ly * 40 + 20;
        double sp = AQF(AQF(sampleDoublePerlin(&AQ_spread, kx, ly * 0.7142857142857143, iz)) * 10.0);
        int l1 = (int)floor(sp / 3.0) * 3;
        int i2 = j1 + l1; level = minS < i2 ? minS : i2;
    } else level = WAY_BELOW;
    /* 종류: 낮은 곳은 용암일 수도 */
    int type = glob.type;
    if (level <= -10 && level != WAY_BELOW && glob.type != F_LAVA) {
        double lv = AQF(sampleDoublePerlin(&AQ_lava, fdiv(x, 64), fdiv(y, 40), fdiv(z, 64)));
        if (fabs(lv) > 0.3) type = F_LAVA;
    }
    FStat f = { level, type }; return f;
}
/* 격자 중심 위치·유체 상태 캐시 */
#define AQN 8192
static int aqKey[AQN * 3]; static int aqPos[AQN * 3]; static FStat aqStat[AQN]; static uint8_t aqHas[AQN];
static int aqCell(int gx, int gy, int gz) {
    unsigned h = ((unsigned)gx * 73856093u ^ (unsigned)gy * 19349663u ^ (unsigned)gz * 83492791u) & (AQN - 1);
    for (int t = 0; t < 16; t++) { unsigned k = (h + t) & (AQN - 1);
        if (aqHas[k] && aqKey[k*3] == gx && aqKey[k*3+1] == gy && aqKey[k*3+2] == gz) return (int)k;
        if (!aqHas[k]) {
            Xoroshiro r = { (uint64_t)mthSeed(gx, gy, gz) ^ AQ_posLo, AQ_posHi };
            int px = gx * 16 + xNextInt(&r, 10), py = gy * 12 + xNextInt(&r, 9), pz = gz * 16 + xNextInt(&r, 10);
            aqHas[k] = 1; aqKey[k*3] = gx; aqKey[k*3+1] = gy; aqKey[k*3+2] = gz;
            aqPos[k*3] = px; aqPos[k*3+1] = py; aqPos[k*3+2] = pz;
            aqStat[k] = computeFluid(px, py, pz);
            return (int)k;
        } }
    memset(aqHas, 0, sizeof aqHas); return aqCell(gx, gy, gz);
}
static void aqReset(void) { memset(aqHas, 0, sizeof aqHas); memset(psHas, 0, sizeof psHas); }
static inline double simil(int a, int b) { return 1.0 - (double)abs(b - a) / 25.0; }
static double pressure(int x, int y, int z, double *bar, FStat a, FStat b) {
    int sa = fAt(a, y), sb = fAt(b, y);
    if ((sa == F_LAVA && sb == F_WATER) || (sa == F_WATER && sb == F_LAVA)) return 2.0;
    int j = abs(a.level - b.level);
    if (j == 0) return 0.0;
    double d0 = 0.5 * (a.level + b.level), d1 = y + 0.5 - d0, d2 = j / 2.0, d9 = d2 - fabs(d1), d10;
    if (d1 > 0) { double d11 = d9; d10 = d11 > 0 ? d11 / 1.5 : d11 / 2.5; }
    else { double d15 = 3.0 + d9; d10 = d15 > 0 ? d15 / 3.0 : d15 / 10.0; }
    double d16;
    if (!(d10 < -2.0) && !(d10 > 2.0)) { if (isnan(*bar)) *bar = AQF(sampleDoublePerlin(&AQ_barrier, x, y * 0.5, z)); d16 = *bar; }
    else d16 = 0.0;
    return 2.0 * (d16 + d10);
}
/* density <= 0 인 칸이 실제로 무엇이 되는지: -1 돌(막힘), 0 공기, 1 물, 2 용암 */
static int aquiferSubstance(int x, int y, int z, double density) {
    if (density > 0) return -1;
    FStat g = globalFluid(y);
    if (fAt(g, y) == F_LAVA) return F_LAVA;
    int l = fdiv(x - 5, 16), i1 = fdiv(y + 1, 12), j1 = fdiv(z - 5, 16);
    int k1 = 1 << 30, l1 = 1 << 30, i2 = 1 << 30, c1 = -1, c2 = -1, c3 = -1;
    for (int a = 0; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = 0; c <= 1; c++) {
        int k = aqCell(l + a, i1 + b, j1 + c);
        int dx = aqPos[k*3] - x, dy = aqPos[k*3+1] - y, dz = aqPos[k*3+2] - z, d = dx*dx + dy*dy + dz*dz;
        if (k1 >= d) { c3 = c2; i2 = l1; c2 = c1; l1 = k1; c1 = k; k1 = d; }
        else if (l1 >= d) { c3 = c2; i2 = l1; c2 = k; l1 = d; }
        else if (i2 >= d) { c3 = k; i2 = d; }
    }
    FStat f1 = aqStat[c1];
    double s1 = simil(k1, l1);
    int st = fAt(f1, y);
    if (s1 <= 0) return st;
    if (st == F_WATER && fAt(globalFluid(y - 1), y - 1) == F_LAVA) return st;
    double bar = NAN;
    FStat f2 = aqStat[c2];
    if (density + s1 * pressure(x, y, z, &bar, f1, f2) > 0) return -1;
    FStat f3 = aqStat[c3];
    double s0 = simil(k1, i2);
    if (s0 > 0 && density + s1 * s0 * pressure(x, y, z, &bar, f1, f3) > 0) return -1;
    double s4 = simil(l1, i2);
    if (s4 > 0 && density + s1 * s4 * pressure(x, y, z, &bar, f2, f3) > 0) return -1;
    return st;
}
static int AQUIFER_ON = 1;
void set_aquifer(int v) { AQUIFER_ON = v; }
/* 비어디파이어: 구조물이 주변 땅을 파내거나(beard) 채우는(bury/encapsulate) 밀도 보정. 최종 밀도에 더해짐 */
typedef struct { int x0, y0, z0, x1, y1, z1, gld, type; } BRig;   /* type 1 bury 2 beard_thin 3 beard_box 4 encapsulate */
static BRig BR[4096]; static int BRn = 0, BJ[8192][3], BJn = 0, bActive = 0, bType = 0;
static float BK[24 * 24 * 24]; static int bkInit = 0;
static int bLr[4096], bLrn, bLj[8192], bLjn, bLcx = 1 << 30, bLcz = 1 << 30;
void beard_set(const int *rig, int nr, const int *jn, int nj, int jtype) {
    if (!bkInit) { for (int i = 0; i < 24; i++) for (int j = 0; j < 24; j++) for (int k = 0; k < 24; k++) { double x = j - 12, y = k - 12 + 0.5, z = i - 12; BK[i * 576 + j * 24 + k] = (float)exp(-(x * x + y * y + z * z) / 16.0); } bkInit = 1; }
    BRn = nr > 4096 ? 4096 : nr; for (int i = 0; i < BRn; i++) memcpy(&BR[i], rig + i * 8, sizeof(BRig));
    BJn = nj > 8192 ? 8192 : nj; for (int i = 0; i < BJn; i++) { BJ[i][0] = jn[i * 3]; BJ[i][1] = jn[i * 3 + 1]; BJ[i][2] = jn[i * 3 + 2]; }
    bActive = BRn + BJn > 0; bType = jtype; bLcx = 1 << 30;
    bHash = bActive ? 2166136261u : 0; for (int i = 0; i < BRn * 8; i++) bHash = (bHash ^ (uint32_t)((const int *)BR)[i]) * 16777619u; for (int i = 0; i < BJn * 3; i++) bHash = (bHash ^ (uint32_t)((const int *)BJ)[i]) * 16777619u;
}
static double beardK(int x, int y, int z, int yg) {
    int i = x + 12, j = y + 12, k = z + 12;
    if (i < 0 || i >= 24 || j < 0 || j >= 24 || k < 0 || k >= 24) return 0;
    double d0 = yg + 0.5, d1 = (double)x * x + d0 * d0 + (double)z * z;
    double d2 = -d0 / sqrt(d1 / 2.0) / 2.0;
    return d2 * BK[k * 576 + i * 24 + j];
}
static double buryK(double x, double y, double z) { double d = sqrt(x * x + y * y + z * z); return d >= 6 ? 0 : 1 - d / 6.0; }
static double beardAt(int x, int y, int z) {
    int cx = fdiv(x, 16), cz = fdiv(z, 16);
    if (cx != bLcx || cz != bLcz) {   /* 청크마다 가까운 조각·연결점만 추림 */
        bLcx = cx; bLcz = cz; bLrn = bLjn = 0; int ax = cx * 16, az = cz * 16;
        for (int i = 0; i < BRn; i++) if (BR[i].x1 >= ax - 12 && BR[i].x0 <= ax + 15 + 12 && BR[i].z1 >= az - 12 && BR[i].z0 <= az + 15 + 12) bLr[bLrn++] = i;
        for (int i = 0; i < BJn; i++) if (BJ[i][0] > ax - 12 && BJ[i][2] > az - 12 && BJ[i][0] < ax + 15 + 12 && BJ[i][2] < az + 15 + 12) bLj[bLjn++] = i;
    }
    double d = 0;
    for (int n = 0; n < bLrn; n++) {
        const BRig *r = &BR[bLr[n]];
        int i1 = x < r->x0 ? r->x0 - x : x > r->x1 ? x - r->x1 : 0, j1 = z < r->z0 ? r->z0 - z : z > r->z1 ? z - r->z1 : 0;
        int k1 = r->y0 + r->gld, l1 = y - k1, i2;
        switch (r->type) {
        case 1: case 2: i2 = l1; break;
        case 3: i2 = k1 - y > y - r->y1 ? k1 - y : y - r->y1; if (i2 < 0) i2 = 0; break;
        case 4: i2 = r->y0 - y > y - r->y1 ? r->y0 - y : y - r->y1; if (i2 < 0) i2 = 0; break;
        default: i2 = 0;
        }
        if (r->type == 1) d += buryK(i1, i2 / 2.0, j1);
        else if (r->type == 2 || r->type == 3) d += beardK(i1, i2, j1, l1) * 0.8;
        else if (r->type == 4) d += buryK(i1 / 2.0, i2 / 2.0, j1 / 2.0) * 0.8;
    }
    for (int n = 0; n < bLjn; n++) { const int *jj = BJ[bLj[n]]; int a = x - jj[0], b = y - jj[1], c = z - jj[2]; d += beardK(a, b, c, b) * 0.4; }
    return d;
}
static double lastFin, lastTer; static int NOCARVE_ED = 0; void set_nocarve_ed(int v) { NOCARVE_ED = v; }
/* 회당·고대 도시 조각의 안쪽 (베드락 던전 판정용). 조각마다 [x, y, z, 회전, 크기 x, y, z, 지도 주소]. 지도 칸: 0 공기, 1 단단, 2 물, 3 그 밖, 4 정해지지 않음(땅 계산 그대로) */
#define CHH 192
static int chP[4096][8], chN = 0, chOn = 0; static uint8_t *chG = 0;
void inside_set(const int *p, int n) { chN = n > 4096 ? 4096 : n; if (chN) memcpy(chP, p, (size_t)chN * 32); }
static void insidePaint(void) {   /* 지금 타일(c3x, c3z)에 칠함. 나중 조각이 앞 조각을 덮음 */
    chOn = 0; if (!chN) return; if (!chG) chG = malloc((size_t)C3MAXW * C3MAXW * CHH); if (!chG) return;
    memset(chG, 0, (size_t)C3W * C3W * CHH); chOn = 1; int bx = c3x - C3M, bz = c3z - C3M;
    for (int i = 0; i < chN; i++) { const int *p = chP[i]; const uint8_t *m = (const uint8_t *)(intptr_t)p[7];
        for (int y = 0; y < p[5]; y++) for (int b = 0; b < p[6]; b++) for (int a = 0; a < p[4]; a++, m++) { if (*m > 3) continue;
            int x = p[0] - bx + (p[3] == 0 ? a : p[3] == 1 ? -b : p[3] == 2 ? -a : b), z = p[2] - bz + (p[3] == 0 ? b : p[3] == 1 ? a : p[3] == 2 ? -b : -a), h = p[1] + y + 64;
            if (x >= 0 && x < C3W && z >= 0 && z < C3W && h >= 0 && h < CHH) chG[((size_t)h * C3W + z) * C3W + x] = (uint8_t)(*m + 1); } }
}
static int mineFill(int x, int y, int z);
/* 유황 동굴의 무늬 블록: 0 없음(돌), 1 유황, 2 진사. 게임 자료 sulfur_cave_bands 그대로 (26.71 월드 44,000칸으로 확인) */
static int sulfurBand(int x, int y, int z) {
    static DoublePerlinNoise dn; static PerlinNoise oc[6]; static uint64_t sd; static int on = 0;
    if (biome_at(x, z, y) != sulfur_caves) return 0;
    if (!on || sd != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[3] = {1, 0, 1};
        q.lo = lo ^ 0xfe7c2989e0993a50ULL; q.hi = hi ^ 0xa2a041c488d672baULL; xDoublePerlinInit(&dn, &q, oc, am, -5, 3, -1); sd = G.seed; on = 1; }
    double v = sampleDoublePerlin(&dn, x, y, z); return v >= 0 ? (v <= 0.4 ? 1 : 2) : v >= -0.4 && v <= -0.1 ? 2 : 0;
}
static int blockAt(int x, int y, int z) {
    if (y < -64) return B_SOLID; if (y > 319) return B_AIR;
    if (airOn && c3in(x, y, z)) { if (bmLN) { int a = (x - c3x + C3M) >> 4, b = (z - c3z + C3M) >> 4; if (!bmDone[a][b]) { bmDone[a][b] = 1; bmChunk(c3x - C3M + a * 16, c3z - C3M + b * 16); } } long i = c3idx(x, y, z); if (air3D[i >> 3] >> (i & 7) & 1) { lastFin = -1; lastTer = 1; return B_AIR; } }
    if (chOn && y < CHH - 64 && c3in(x, y, z)) { int q = chG[((size_t)(y + 64) * C3W + (z - c3z + C3M)) * C3W + (x - c3x + C3M)]; if (q == 9) q = mineFill(x, y, z); if (q) return q == 1 ? B_AIR : q == 2 ? B_SOLID : q == 4 ? B_THIN : B_WATER; }
    int cx = fdiv(x, 4), cz = fdiv(z, 4), cy = (y + 64) / 8;
    double fx = (x - cx * 4) / 4.0, fy = ((y + 64) - cy * 8) / 8.0, fz = (z - cz * 4) / 4.0;
    const float *c[8];
    for (int n = 0; n < 8; n++) c[n] = corner(cx + (n & 1), cy + ((n >> 1) & 1), cz + (n >> 2));
    double v[6];
    for (int q = 0; q < 6; q++) v[q] = lerp(fz, lerp(fy, lerp(fx, c[0][q], c[1][q]), lerp(fx, c[2][q], c[3][q])), lerp(fy, lerp(fx, c[4][q], c[5][q]), lerp(fx, c[6][q], c[7][q])));
    /* 게임: min(squeeze(0.64 * 보간(주 밀도)), 국수동굴(성분별 보간 후 결합)) */
    double noodle = (v[2] >= -1000000.0 && v[2] < 0.0) ? 64.0 : v[3] + 1.5 * fmax(fabs(v[4]), fabs(v[5]));
    double fin = fmin(cvPost(v[0]), noodle), ter = cvPost(v[1]);
    if (bActive) fin += beardAt(x, y, z);   /* 게임: final_density = min(...) + beardifier */
    lastFin = fin; lastTer = ter;
    if (fin > 0) {
        if (!noCarve && c3in(x, y, z) && carved3(x, y, z)) {
            if (G_ED && sulfurBand(x, y, z)) return B_SOLID;   /* 베드락: 카버는 유황·진사를 못 팜 (26.71 월드로 확인) */
            if (y <= -56) return B_LAVA;                 /* 카버 용암 높이 */
            if (!AQUIFER_ON) return B_AIR;
            int a = aquiferSubstance(x, y, z, 0.0);     /* 카버도 대수층을 따름: 막히면 안 파임 */
            return a < 0 ? B_SOLID : a == 1 ? B_WATER : a == 2 ? B_LAVA : B_AIR;
        }
        return B_SOLID;
    }
    if (!AQUIFER_ON) { if (ter > 0) return y <= -55 ? B_LAVA : B_AIR; return y < 63 ? B_WATER : B_AIR; }
    { int a = aquiferSubstance(x, y, z, fin);
      return a < 0 ? B_SOLID : a == 1 ? B_WATER : a == 2 ? B_LAVA : B_AIR; }
}
#include "bed_mine.h"
static int mineN = 0;   /* 0이 아니면: chG의 9 = 폐광 조각 상자 안이라 아직 안 놓은 칸 */
static int mineFill(int x, int y, int z) {   /* 그 칸이 든 청크의 폐광을 난수까지 그대로 놓고 그 칸의 값을 돌려줌 */
    int cx = x >> 4, cz = z >> 4, bx = cx * 16 - c3x + C3M, bz = cz * 16 - c3z + C3M, n = bmLN, a = airOn, o = chOn;
    double f = lastFin, t = lastTer; bmLN = mineN; airOn = 0; chOn = 0; int any = bmPlaceChunk(cx, cz); bmLN = n; airOn = a; chOn = o; lastFin = f; lastTer = t;
    for (int h = 0; h < CHH; h++) for (int k = 0; k < 16; k++) for (int i = 0; i < 16; i++) { uint8_t *g = &chG[((size_t)h * C3W + bz + k) * C3W + bx + i]; if (*g != 9) continue;
        int v = any && h ? bmB[h][k][i] : 0; *g = !v || v == BM_FULL || v == BM_WATER || v == BM_LAVA ? 0 : v == BM_AIR ? 1 : v == BM_PLANK || v == BM_WOOD || v == BM_FENCE ? 2 : 4; }
    return chG[((size_t)(y + 64) * C3W + (z - c3z + C3M)) * C3W + (x - c3x + C3M)];
}
static void minePaint(void) {   /* 폐광 조각 상자(바닥 아래 한 칸까지)를 9로 칠하고, 대충 놓는 폐광(bmChunk)은 끔 */
    mineN = 0; if (!bmLN) return;
    if (!chG) chG = malloc((size_t)C3MAXW * C3MAXW * CHH); if (!chG) return;
    if (!chOn) memset(chG, 0, (size_t)C3W * C3W * CHH);
    chOn = 1; airOn = 0; mineN = bmLN; bmLN = 0; int bx = c3x - C3M, bz = c3z - C3M;
    for (int i = 0; i < mineN; i++) { const BMP *p = &bmL[i];
        for (int y = p->y0 - 1; y <= p->y1; y++) { int h = y + 64; if (h < 1 || h >= CHH) continue;
            for (int z = p->z0; z <= p->z1; z++) { if (z < bz || z >= bz + C3W) continue;
                for (int x = p->x0; x <= p->x1; x++) { if (x < bx || x >= bx + C3W) continue; uint8_t *g = &chG[((size_t)h * C3W + z - bz) * C3W + x - bx]; if (!*g) *g = 9; } } } }
}
static void mineBack(void) { if (!mineN) return; bmLN = mineN; mineN = 0; memset(bmDone, 0, sizeof bmDone); memset(air3D, 0, sizeof air3D); airOn = 1; }
static int featBuf[4 * 2048]; static int featN;
static int LAVA_MIN = 3;
void set_lava_min(int v) { LAVA_MIN = v; }
int *feat_ptr(void) { return featBuf; }
static void femit(int x, int y, int z, int flag) { if (featN < 2048) { featBuf[featN * 4] = x; featBuf[featN * 4 + 1] = y; featBuf[featN * 4 + 2] = z; featBuf[featN * 4 + 3] = flag; featN++; } }

/* 베드락 던전: 자바 tryDungeon과 같은 검사, 난수만 MT (다음값 % n) */

/* 베드락 용암 호수 (던전 앞에서 1/8 확률로 시도): 난수 소비를 똑같이 맞추려고 모양·검사·테두리까지 따라 함 */
static int lakeX, lakeY, lakeZ, lakeTree;   /* lakeTree 1: 옆 청크의 나무에 걸려 없을 수 있는 자리 (26.71 월드 8개: 이런 곳은 80곳 중 61곳, 나머지는 830곳 중 811곳이 실제로 있음) */
static int treeBiome(int b) {   /* 나무가 많은 바이옴 */
    static const unsigned char T[] = {4, 5, 6, 21, 23, 27, 29, 30, 32, 35, 132, 133, 149, 155, 157, 158, 160, 161, 168, 184, 185, 186, 188};
    for (unsigned i = 0; i < sizeof T; i++) if (T[i] == b) return 1; return 0;
}
static inline void c3set(int x0, int z0, int x, int y, int z);
/* 던전 방·용암 호수가 판 자리: 되돌릴 수 있게 적어 둠 (옆 청크의 던전은 어느 쪽이 먼저 생겼는지 시드로 알 수 없어서 같은 청크 것만 봄) */
static int digL[65536], digN = 0;
static void bdig(int x, int y, int z) {
    if (!c3in(x, y, z)) return; if (!airOn) { memset(air3D, 0, sizeof air3D); airOn = 1; }
    long i = c3idx(x, y, z); if (air3D[i >> 3] >> (i & 7) & 1) return;
    air3D[i >> 3] |= (uint8_t)(1 << (i & 7)); if (digN < 65536) digL[digN++] = (int)i;
}
static void bundig(void) { for (int q = 0; q < digN; q++) air3D[digL[q] >> 3] &= (uint8_t)~(1 << (digL[q] & 7)); digN = 0; }
static int bLavaLake(BMT *r, int x, int y, int z) {
    if (y <= -64 + 4) return 0;
    int ccx = (x - 3) >> 4, ccz = (z - 3) >> 4, y0 = y;   /* x, z는 청크 안 3~11칸 */
    x -= 8; z -= 8;
    for (;;) { int b = blockAt(x, y, z); if (b != B_AIR || y <= 0) break; y--; if (y <= -64) break; }
    int gy = y; y -= 4;
    static unsigned char cell[16 * 16 * 8]; memset(cell, 0, sizeof cell);
    for (int n = bmtInt(r, 4) + 4; n > 0; n--) {
        float sx = bmtFloat(r) * 6 + 3, sy = bmtFloat(r) * 4 + 2, sz = bmtFloat(r) * 6 + 3;
        float cx = (16 - sx - 2) * bmtFloat(r) + 1, hx = sx * 0.5f; cx += hx;
        float cy = (8 - sy - 4) * bmtFloat(r) + 2, hy = sy * 0.5f; cy += hy;
        float cz = (16 - sz - 2) * bmtFloat(r) + 1, hz = sz * 0.5f; cz += hz;
        for (int i = 1; i < 15; i++) { float dx = ((float)i - cx) / hx;
            for (int k = 1; k < 15; k++) { float dz = ((float)k - cz) / hz;
                for (int j = 1; j < 7; j++) { float dy = ((float)j - cy) / hy; if (dz * dz + (dx * dx + dy * dy) < 1) cell[(i * 16 + k) * 8 + j] = 1; } } }
    }
    #define LC(i, j, k) cell[((i) * 16 + (k)) * 8 + (j)]
    #define LEDGE(i, j, k) (!LC(i, j, k) && (((i) < 15 && LC((i) + 1, j, k)) || ((i) > 0 && LC((i) - 1, j, k)) || ((k) < 15 && LC(i, j, (k) + 1)) || ((k) > 0 && LC(i, j, (k) - 1)) || ((j) < 7 && LC(i, (j) + 1, k)) || ((j) > 0 && LC(i, (j) - 1, k))))
    for (int i = 0; i < 16; i++) for (int k = 0; k < 16; k++) for (int j = 0; j < 8; j++) {
        if (!LEDGE(i, j, k)) continue;
        int b = blockAt(x + i, y + j, z + k);
        if (j >= 4 && (b == B_WATER || b == B_LAVA)) return 0;
        if (j < 4 && b != B_SOLID && b != B_LAVA) return 0;
    }
    for (int i = 0; i < 16; i++) for (int k = 0; k < 16; k++) for (int j = 4; j < 8; j++) if (LEDGE(i, j, k)) bmtNext(r);   /* 테두리: 위쪽은 반반 */
    #undef LC
    #undef LEDGE
    for (int i = 0; i < 16; i++) for (int k = 0; k < 16; k++) for (int j = 0; j < 8; j++) if (cell[(i * 16 + k) * 8 + j]) bdig(x + i, y + j, z + k);   /* 판 자리 (위는 공기, 아래는 용암이라 단단하지 않음) */
    lakeTree = y0 > gy && (x >> 4 != ccx || z >> 4 != ccz) && treeBiome(biome_at(x, z, gy));
    lakeX = x + 8; lakeY = y + 3; lakeZ = z + 8; return 1;
}
static int dchOn = 0, dchX, dchZ, dchN, dchBuf[32];   /* bed_dchests: 이 던전의 상자 (x,y,z,상자 씨앗) */
static int dgSize;   /* 방 크기: 1이면 x쪽 반지름 3(아니면 2), 2면 z쪽 */
static int tryDungeonB(BMT *m, int x, int y, int z, int *openOut) {
    int j = (int)(bmtNext(m) % 2) + 2, i1 = (int)(bmtNext(m) % 2) + 2;
    int k = -j - 1, l = j + 1, j1 = -i1 - 1, k1 = i1 + 1, open = 0; dgSize = (j - 2) | (i1 - 2) << 1;
    /* 가장자리의 뚫린 칸부터 세고 바닥·천장은 나중에 (게임과 차례는 달라도 난수를 안 써서 결과가 같고, 대부분인 바위 속·공중 자리가 바로 탈락함) */
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz += (dx == k || dx == l) ? 1 : k1 - j1)
        if (blockAt(x + dx, y, z + dz) == B_AIR && blockAt(x + dx, y + 1, z + dz) == B_AIR && ++open > 5) return -1;
    if (open < 1) return -1;
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) if (blockAt(x + dx, y - 1, z + dz) != B_SOLID || blockAt(x + dx, y + 4, z + dz) != B_SOLID) return -1;
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++)
        if (blockAt(x + dx, y - 2, z + dz) == B_SOLID) bmtNext(m);
    int wx = 1 << 30, wz = 0, w1x = 1 << 30, w1z = 0;   /* 앞 상자 자리 (상자도 막힌 블록으로 셈, 배포 엔진 복구) */
    for (int c = 0; c < 2; c++) for (int t = 0; t < 3; t++) {
        int pz = z + (int)(bmtNext(m) % (uint32_t)(i1 * 2 + 1)) - i1, px = x + (int)(bmtNext(m) % (uint32_t)(j * 2 + 1)) - j, n = 0;   /* 베드락: z 먼저 */
        if (px == wx && pz == wz) continue;   /* 방 안은 이미 비워져 있음 (앞 상자 자리만 빼고) */
        int ddx[4] = {1, -1, 0, 0}, ddz[4] = {0, 0, 1, -1};
        for (int d = 0; d < 4; d++) {
            int nx = px + ddx[d], nz = pz + ddz[d];
            int wall = nx - x == k || nx - x == l || nz - z == j1 || nz - z == k1;
            if (nx == wx && nz == wz) n++;
            else if (wall && blockAt(nx, y, nz) == B_SOLID) n++;
        }
        if (n == 1) {
            uint32_t r = bmtNext(m);
            if (dchOn && x == dchX && z == dchZ && dchN < 8) { dchBuf[dchN * 4] = px; dchBuf[dchN * 4 + 1] = y; dchBuf[dchN * 4 + 2] = pz; dchBuf[dchN * 4 + 3] = (int)(r >> 1); dchN++; }
            w1x = wx; w1z = wz; wx = px; wz = pz;
            break;
        }
    }
    *openOut = open;
    /* 다음 던전 판정에 영향: 벽·바닥 중 바로 아래가 비어 있던 칸은 지워지고(위에서 아래로), 방 안은 상자와 생성기만 빼고 공기가 됨 */
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) for (int dy = 3; dy >= -1; dy--) if ((dx == k || dx == l || dz == j1 || dz == k1 || dy == -1) && blockAt(x + dx, y + dy - 1, z + dz) != B_SOLID) bdig(x + dx, y + dy, z + dz);
    for (int dx = -j; dx <= j; dx++) for (int dz = -i1; dz <= i1; dz++) for (int dy = 0; dy <= 3; dy++) {
        if (!dy && ((!dx && !dz) || (x + dx == wx && z + dz == wz) || (x + dx == w1x && z + dz == w1z))) continue;
        bdig(x + dx, y + dy, z + dz); }
    return (int)(bmtNext(m) % 4);
}
static const uint8_t *lakeCells;   /* 바로 전 호수의 모양 (16×16×8) */
#include "java_geode.h"
#include "java_beard.h"
#include "java_dungeon.h"
#include "java_open.h"
static int lakeShapeOK(Xoroshiro *xr, int ox, int oy, int oz, int lava) {
    if (oy <= -64 + 4) return 0;
    oy -= 4;
    static uint8_t a[2048]; memset(a, 0, sizeof a); lakeCells = a;
    int n = xNextIntJ(xr, 4) + 4;
    for (int q = 0; q < n; q++) {
        double d0 = xNextDoubleJ(xr) * 6.0 + 3.0, d1 = xNextDoubleJ(xr) * 4.0 + 2.0, d2 = xNextDoubleJ(xr) * 6.0 + 3.0;
        double d3 = xNextDoubleJ(xr) * (16.0 - d0 - 2.0) + 1.0 + d0 / 2.0;
        double d4 = xNextDoubleJ(xr) * (8.0 - d1 - 4.0) + 2.0 + d1 / 2.0;
        double d5 = xNextDoubleJ(xr) * (16.0 - d2 - 2.0) + 1.0 + d2 / 2.0;
        for (int l = 1; l < 15; l++) for (int i1 = 1; i1 < 15; i1++) for (int j1 = 1; j1 < 7; j1++) {
            double d6 = (l - d3) / (d0 / 2.0), d7 = (j1 - d4) / (d1 / 2.0), d8 = (i1 - d5) / (d2 / 2.0);
            if (d6 * d6 + d7 * d7 + d8 * d8 < 1.0) a[(l * 16 + i1) * 8 + j1] = 1;
        }
    }
    #define A(x, z, y) a[((x) * 16 + (z)) * 8 + (y)]
    for (int k1 = 0; k1 < 16; k1++) for (int k = 0; k < 16; k++) for (int l2 = 0; l2 < 8; l2++) {
        int flag = !A(k1, k, l2) && ((k1 < 15 && A(k1 + 1, k, l2)) || (k1 > 0 && A(k1 - 1, k, l2)) || (k < 15 && A(k1, k + 1, l2)) || (k > 0 && A(k1, k - 1, l2)) || (l2 < 7 && A(k1, k, l2 + 1)) || (l2 > 0 && A(k1, k, l2 - 1)));
        if (!flag) continue;
        int b = jwAt(ox + k1, oy + l2, oz + k);
        if (l2 >= 4 && (b == B_WATER || b == B_LAVA)) return 0;
        if (l2 < 4 && b != B_SOLID && !(lava && b == B_LAVA)) return 0;
    }
    #undef A
    return 1;
}
static int topSolid(int x, int z, int from) { for (int y = from; y > -64; y--) if (blockAt(x, y, z) == B_SOLID) return y; return -64; }
/* 베드락 던전을 볼 청크 범위를 좁힘 (시드 찾기: 가까운 곳부터 조금씩). x1 < x0이면 제한 없음 */
static int fwX0 = 1, fwZ0, fwX1 = 0, fwZ1;
void feat_win(int x0, int z0, int x1, int z1) { fwX0 = x0; fwZ0 = z0; fwX1 = x1; fwZ1 = z1; }
static void jdLakes(int cx, int cz, int em) {   /* 자바 용암 호수. 놓인 호수의 모양은 던전 판정에 씀 */
    jdLakeN = 0; jiOn = jpFrozen(cx, cz);
        uint64_t pop = getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16);
        Xoroshiro xr;
        /* 용암 호수 (LAKES 단계: 지하 0번, 지표 1번) */
        xSetSeed(&xr, pop + 10000 + 0);
        if (xNextFloat(&xr) < 1.0f / 9) {
            int x = cx * 16 + xNextIntJ(&xr, 16), z = cz * 16 + xNextIntJ(&xr, 16), y = xNextIntJ(&xr, 320);
            /* environment_scan(아래로 32칸): 공기가 아닌 블록을 만날 때까지 공기 속을 내려감. 시작이 막혀 있으면 그 자리 그대로 */
            int yy = y, found = 0;
            for (int s = 0; s < 32; s++) {
                if (jwAt(x, yy, z) != B_AIR && yy - 5 >= -64) { found = 1; break; }
                yy--; if (yy < -64) break;
                if (jwAt(x, yy, z) != B_AIR) { found = yy - 5 >= -64; break; }
            }
            if (found) {
                /* 게임: y <= OCEAN_FLOOR_WG(맨 위 단단한 칸 + 1) - 5 */
                if (yy <= joTop(x, z, 0) - 4 && blockBiome(x, yy, z) != deep_dark && lakeShapeOK(&xr, x - 8, yy, z - 8, 1)) { if (em) femit(x, yy, z, 2); jdLakeAdd(x - 8, yy - 4, z - 8); } /* 호수 모양은 시작점 기준 -8칸부터 16칸 (월드 파일로 확인) */
            }
        }
        xSetSeed(&xr, pop + 10000 + 1);
        if (xNextFloat(&xr) < 1.0f / 200) {
            int x = cx * 16 + xNextIntJ(&xr, 16), z = cz * 16 + xNextIntJ(&xr, 16);
            int y = joTop(x, z, 1) + 1;
            if (lakeShapeOK(&xr, x - 8, y, z - 8, 1)) { if (em) femit(x, y, z, 3); jdLakeAdd(x - 8, y - 4, z - 8); }
        }
}
/* 타일(256칸) 안의 던전·용암 호수 후보. 결과 (x,y,z,flag): flag 하위 4비트 = 종류(1 던전, 2 지하 용암 호수, 3 지표 용암 호수), 던전은 (몹<<4)|(구멍 수<<8) */
int features_tile(int tx, int tz) { if (G.mc < MC_1_18) { return 0; }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN();
    int x0 = tx * 256, z0 = tz * 256;
    if (!G_ED) c3Raw = 1;   /* 자바: 폐광은 java_mine.h로 정확히 놓음 */
    ensureCarve3D(x0, z0);
    cornerReset(x0 / 4, z0 / 4);
    if (!G_ED) { jdTileInit(x0, z0); jdBury(x0, z0); }
    featN = 0;
    if (G_ED) { noCarve = NOCARVE_ED; insidePaint();
        minePaint();   /* 베드락 동굴 깎기(카버)는 자바와 달라서 시험용 */
    {   /* 베드락 던전: 청크 씨앗 MT((a·cx + b·cz) ^ 시드), 1번 버림, 깊은 곳 4번(y -58~-1) 다음 보통 10번(y 0~319), +8칸 (월드 던전 893개로 찾음) */
        BMT m0; bmtSeed(&m0, (uint32_t)G.seed); uint32_t a = (bmtNext(&m0) >> 1) | 1, b = (bmtNext(&m0) >> 1) | 1;
        for (int cz = z0 >> 4; cz < (z0 >> 4) + 16; cz++) for (int cx = x0 >> 4; cx < (x0 >> 4) + 16; cx++) {
            if (fwX1 >= fwX0 && !dchOn && (cx < fwX0 || cx > fwX1 || cz < fwZ0 || cz > fwZ1)) continue;
            if (dchOn && (cx != (dchX - 8) >> 4 || cz != (dchZ - 8) >> 4)) continue;   /* 던전 하나의 상자만 볼 때: 그 청크만 */
            bundig();
            BMT m; bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)G.seed);
            if (G.mc >= MC_26_3 && bmtInt(&m, 8) == 0) {   /* 최신(26.x): 던전 앞에 용암 호수 시도 (1.21.4x 이하는 없음) */
                int lx = bmtInt(&m, 9), ly = bmtInt(&m, bmtInt(&m, 120) + 8), lz = bmtInt(&m, 9);
                if (ly >= 63 - 3 && (ly <= 63 || bmtInt(&m, 10) == 0) && bLavaLake(&m, cx * 16 + lx + 3, ly, cz * 16 + lz + 3))
                    femit(lakeX, lakeY, lakeZ, (lakeY + 2 >= surfaceY(lakeX, lakeZ) ? 3 : 2) | lakeTree << 4);   /* 용암 호수: 땅 위로 드러나면 지표, 아니면 지하. 16 = 나무에 막힐 수 있음 */
            }
            for (int deep = 1; deep >= 0; deep--) for (int t = 0; t < (deep ? 4 : 10); t++) {
                int x = cx * 16 + 8 + (int)(bmtNext(&m) % 16);
                int y = deep ? (int)(bmtNext(&m) % 58) - 58 : (int)(bmtNext(&m) % 320);
                int z = cz * 16 + 8 + (int)(bmtNext(&m) % 16);
                int open = 0, mob = tryDungeonB(&m, x, y, z, &open);
                if (mob >= 0) femit(x, y, z, 1 | (mob << 4) | (open << 8) | dgSize << 12);
            }
        }
        noCarve = 0; bundig(); chOn = 0; mineBack();
        return featN;
    }}
    for (int cz = z0 >> 4; cz < (z0 >> 4) + 16; cz++) for (int cx = x0 >> 4; cx < (x0 >> 4) + 16; cx++) {
        jdLakes(cx, cz, 1);
        /* 던전 (UNDERGROUND_STRUCTURES 단계: 화석 2개 다음 2번, 3번) */
        jdChunk(cx, cz, 0);
    }
    /* 용암에 잠긴 동굴: Y -56 높이를 8칸 간격으로 훑어, 이어진 동굴 공간마다 표시 하나 */
    {
        static uint8_t g[32 * 32]; static short st[1024];
        for (int j = 0; j < 32; j++) for (int i = 0; i < 32; i++) g[j * 32 + i] = blockAt(x0 + i * 8, -56, z0 + j * 8) == B_LAVA;
        for (int k = 0; k < 1024; k++) {
            if (g[k] != 1) continue;
            int sp = 0, n = 0; long sx = 0, sz = 0; st[sp++] = k; g[k] = 2;
            int mem[1024], mn = 0;
            while (sp) {
                int q = st[--sp]; n++; mem[mn++] = q; sx += q % 32; sz += q / 32;
                int qi = q % 32, qj = q / 32;
                int nb[4] = { qi > 0 ? q - 1 : -1, qi < 31 ? q + 1 : -1, qj > 0 ? q - 32 : -1, qj < 31 ? q + 32 : -1 };
                for (int d = 0; d < 4; d++) if (nb[d] >= 0 && g[nb[d]] == 1) { g[nb[d]] = 2; st[sp++] = nb[d]; }
            }
            if (n < LAVA_MIN) continue;
            double mx = (double)sx / n, mz = (double)sz / n; int best = mem[0]; double bd = 1e9;
            for (int t = 0; t < mn; t++) { double dx = mem[t] % 32 - mx, dz = mem[t] / 32 - mz; if (dx * dx + dz * dz < bd) { bd = dx * dx + dz * dz; best = mem[t]; } }
            femit(x0 + (best % 32) * 8, -56, z0 + (best / 32) * 8, 4 | ((n > 255 ? 255 : n) << 8));
        }
    }
    if (!G_ED) { jiOn = 0; c3Raw = 0; c3dirty = 1; if (jdBuryOn) { int q = 0; beard_set(&q, 0, &q, 0, 0); } }
    return featN;
}
/* 디버그: 특정 위치 던전 판정 정보 */

/* 시험: 청크 하나의 던전 시도 목록 (x,y,z,결과) — 결과 -1 실패, 0~3 몹 */
int dbg_dungeon_chunk(int cx, int cz) {
    int tx = fdiv(cx * 16, 256) * 256, tz = fdiv(cz * 16, 256) * 256;
    ensureTN(); ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4); noCarve = NOCARVE_ED;
    BMT m0; bmtSeed(&m0, (uint32_t)G.seed); uint32_t a = (bmtNext(&m0) >> 1) | 1, b = (bmtNext(&m0) >> 1) | 1;
    BMT m; bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)G.seed);
    if (G.mc >= MC_26_3 && bmtInt(&m, 8) == 0) { int lx = bmtInt(&m, 9), ly = bmtInt(&m, bmtInt(&m, 120) + 8), lz = bmtInt(&m, 9); if (ly >= 60 && (ly <= 63 || bmtInt(&m, 10) == 0)) bLavaLake(&m, cx * 16 + lx + 3, ly, cz * 16 + lz + 3); }
    int n = 0;
    for (int deep = 1; deep >= 0; deep--) for (int t = 0; t < (deep ? 4 : 10); t++) {
        int x = cx * 16 + 8 + (int)(bmtNext(&m) % 16);
        int y = deep ? (int)(bmtNext(&m) % 58) - 58 : (int)(bmtNext(&m) % 320);
        int z = cz * 16 + 8 + (int)(bmtNext(&m) % 16);
        int open = 0, mob = tryDungeonB(&m, x, y, z, &open);
        if (n < 30) { outBuf[n * 4] = x; outBuf[n * 4 + 1] = y; outBuf[n * 4 + 2] = z; outBuf[n * 4 + 3] = mob; n++; }
    }
    noCarve = 0; return n;
}
int dbg_dungeon(int x, int y, int z, int j, int i1) {
    ensureTN(); ensureCarve3D(fdiv(x, 256) * 256, fdiv(z, 256) * 256); cornerReset(fdiv(x, 256) * 64, fdiv(z, 256) * 64);
    int k = -j - 1, l = j + 1, j1 = -i1 - 1, k1 = i1 + 1, open = 0, floorBad = 0, ceilBad = 0;
    for (int dx = k; dx <= l; dx++) for (int dy = -1; dy <= 4; dy++) for (int dz = j1; dz <= k1; dz++) {
        int b = blockAt(x + dx, y + dy, z + dz);
        if (dy == -1 && b != B_SOLID) floorBad++;
        if (dy == 4 && b != B_SOLID) ceilBad++;
        if ((dx == k || dx == l || dz == j1 || dz == k1) && dy == 0 && b == B_AIR && blockAt(x + dx, y + 1, z + dz) == B_AIR) open++;
    }
    return open | (floorBad << 8) | (ceilBad << 16);
}

/* 베드락 예비 땅 높이 (구조물 바이옴 검사용): 248부터 8칸씩 내려가며 들쭉날쭉함 없는 밀도가 50을 넘는 첫 높이. 없으면 0x7FFF */
static int prelimSurfaceQ(int qx, int qz) {
    ensureTN(); CellP p = cellParams(qx, qz);
    float off = (float)p.depth, fac = (float)p.factor * 128.0f;
    int y = 248, seg = 1;
    for (int j = 41 - 2; j >= 0; j--) {
        float d = (((float)y * -0.0078125f + 1) + off) * fac;
        if (d > 0) d *= 4;
        d += -90;
        float v = -10, sg = (float)seg * 0.5f;
        if (sg >= 0) { if (sg <= 1) d = (d + 10) * sg - 10; v = d; }
        float t = (float)(uint8_t)j / 3; if (!(1 < t)) v = (v - 15) * t + 15;
        if (v > 50) return y & ~7;
        seg++; y -= 8;
    }
    return 0x7FFF;
}

/* 폐광 조각 건너뛰기 검사용 블록 (카버 없이 노이즈 동굴·대수층만). 64칸 타일마다 모서리 캐시를 다시 잡음 */
static int bmsBlock(int x, int y, int z) {
    ensureTN(); int tx = fdiv(x, 64) * 64, tz = fdiv(z, 64) * 64;
    if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    int nc = noCarve; noCarve = 1; int b = blockAt(x, y, z); noCarve = nc; return b;
}

/* 카버까지 넣은 블록 (폐광 건너뛰기 검사용) */
static int bmsBlockC(int x, int y, int z) {
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256;
    if (c3x != tx || c3z != tz || c3dirty) { ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4); }
    else if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    return blockAt(x, y, z);
}
int dbg_block(int x, int y, int z) {
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256;
    if (c3x != tx || c3z != tz || c3dirty) { ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4); }
    else if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    return blockAt(x, y, z);
}
int ec_dbg(int px, int pz, int oi, int oj, int off) {
    int k = (px & ~15) + off, l = (pz & ~15) + off, h = surfaceY(k, l), t;
    t = surfaceY(k, l + oj); if (t < h) h = t; t = surfaceY(k + oi, l); if (t < h) h = t; t = surfaceY(k + oi, l + oj); if (t < h) h = t;
    return h;
}
/* 슬라임 청크 (자바): 2×2로 붙은 슬라임 청크 묶음 중 (cx,cz)에서 R 안에 가장 가까운 것. 거리 반환, 없으면 -1. 위치는 outBuf[90..91] */
static int isSlimeC(int x, int z) {
    if (G_ED) return slime_bedrock(x, z);
    int64_t s = (int64_t)G.seed + (int64_t)(int32_t)((uint32_t)x * (uint32_t)x * 0x4c1906u) + (int64_t)(int32_t)((uint32_t)x * 0x5ac0dbu)
              + (int64_t)(int32_t)((uint32_t)z * (uint32_t)z) * 0x4307a7LL + (int64_t)(int32_t)((uint32_t)z * 0x5f24fu);
    uint64_t r = ((uint64_t)s ^ 0x3ad8025fULL ^ 0x5DEECE66DULL) & ((1ULL << 48) - 1);
    int bits, val;
    do { r = (r * 0x5DEECE66DULL + 0xBULL) & ((1ULL << 48) - 1); bits = (int)(r >> 17); val = bits % 10; } while ((int)((unsigned)bits - (unsigned)val + 9u) < 0);
    return val == 0;
}
int slime_near(int R, int cx, int cz) {
    int c0x = (cx - R) >> 4, c1x = (cx + R) >> 4, c0z = (cz - R) >> 4, c1z = (cz + R) >> 4;
    int w = c1x - c0x + 2, h = c1z - c0z + 2; if (w > 400 || h > 400) return -1;
    static uint8_t sm[402 * 402];
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) sm[j * w + i] = isSlimeC(c0x + i, c0z + j);
    long long best = -1; long long R2 = (long long)R * R;
    for (int j = 0; j + 1 < h; j++) for (int i = 0; i + 1 < w; i++) {
        if (!(sm[j*w+i] && sm[j*w+i+1] && sm[(j+1)*w+i] && sm[(j+1)*w+i+1])) continue;
        int x = (c0x + i + 1) * 16, z = (c0z + j + 1) * 16;   /* 네 청크가 만나는 모서리 */
        long long dx = x - cx, dz = z - cz, d2 = dx*dx + dz*dz;
        if (d2 <= R2 && (best < 0 || d2 < best)) { best = d2; outBuf[90] = x; outBuf[91] = z; }
    }
    return best < 0 ? -1 : isqrtll(best);
}
/* 시드 찾기용: 첫 번째 고리(가장 가까운 3개)의 엔드 유적만 보고 R 안에서 가장 가까운 것. spawner면 차원문 방의 좀벌레 스포너 위치 */
int sh_near(int R, int cx, int cz, int spawner) {
    if (G_ED) { bshFirst(); long long best = -1, R2 = (long long)R * R;
        for (int i = 0; i < bshFN; i++) { int x = bshF[i][0] * 16 + 4, z = bshF[i][1] * 16 + 4;
            if (spawner) { bedrockStrongholdLayout(bshF[i][0], bshF[i][1]); if (bshPortal >= 0) { int yy; bshWorld(&bsh[bshPortal], 5, 3, 6, &x, &yy, &z); } }
            long long dx = x - cx, dz = z - cz, d2 = dx*dx + dz*dz; if (d2 <= R2 && (best < 0 || d2 < best)) { best = d2; outBuf[90] = x; outBuf[91] = z; } }
        return best < 0 ? -1 : isqrtll(best); }
    StrongholdIter sh; initFirstStronghold(&sh, G.mc, G.seed);
    long long best = -1, R2 = (long long)R * R;
    for (int i = 0; i < 3; i++) {
        int more = nextStronghold(&sh, &G);
        int x = sh.pos.x, z = sh.pos.z;
        if (spawner) {
            int np = getStrongholdPieces(pieces, 1024, G.mc, G.seed, sh.pos.x >> 4, sh.pos.z >> 4);
            for (int k = 0; k < np; k++) if (pieces[k].type == SH_PORTAL_ROOM) { x = 5; z = 6; rotPos(pieces[k].bb0, pieces[k].bb1, &x, &z, pieces[k].rot); break; }
        }
        long long dx = x - cx, dz = z - cz, d2 = dx*dx + dz*dz;
        if (d2 <= R2 && (best < 0 || d2 < best)) { best = d2; outBuf[90] = x; outBuf[91] = z; }
        if (!more) break;
    }
    return best < 0 ? -1 : isqrtll(best);
}
/* 시드 찾기용: 첫 번째 드래곤 관문의 바깥 출구 (x,z) → outBuf[90..91] */
int end_gate1(void) {
    Pos src[20]; getFixedEndGateways(G.mc, G.seed, src); if (G_ED) bedrockGateways(G.seed, src);
    static SurfaceNoise sn; initSurfaceNoise(&sn, DIM_END, G.seed);
    Pos d = getLinkedGatewayPos(&G.en, &sn, G.seed, src[0]);
    outBuf[90] = d.x; outBuf[91] = d.z; return 1;
}
/* ================= 상자 내용물 =================
 * 구조물 (st, x, z)의 상자들을 계산해서 텍스트로 돌려줌. 줄 형식:
 *   C|루트 테이블|상자 x|상자 z
 *   I|아이템 이름|개수|마법부여:레벨,...
 */
#include "../xcub/loot/loot_tables.h"
#include "../xcub/loot/mc_loot.h"
#include "../xcub/loot/items.h"
#include "../xcub/loot/loot_functions.h"
static char lootBuf[1 << 17]; static int lootLen;
static Piece lootPieces[1100];
static void lootPut(const char *s) { int n = (int)strlen(s); if (lootLen + n + 1 >= (int)sizeof lootBuf) return; memcpy(lootBuf + lootLen, s, n); lootLen += n; lootBuf[lootLen] = 0; }
static int lootBiomeOv = -1;
void loot_biome(int b) { lootBiomeOv = b; }
/* java_chests.h: 자바 1.18 이상 상자의 자리·높이·씨앗 (정의는 폐허 차원문 틀 뒤) */
#define JCY_NONE (-9999)
static int jcY[1100][4]; static uint8_t jcU[1100][4]; static uint64_t jcAlt[4]; static int jcAltOn, jcAltP[4]; static const char *jcPpm(int v) { static char b[12]; snprintf(b, sizeof b, "%d", v); return b; }   /* jcAlt: 두 번째 후보의 씨앗 (해변 난파선) */
static void jcFix(int st, int x, int z, const StructureVariant *sv, const StructureSaltConfig *s, int n); static int jcBiome(int st, int x, int z, int biome);
char *loot_struct(int st, int x, int z, int maxChests) {
    lootLen = 0; lootBuf[0] = 0;
    int biome = getBiomeAt(&G, 4, x >> 2, 320 >> 2, z >> 2);
    if (curDim == 0) biome = structBiome(st, x, z);
    if (lootBiomeOv >= 0) biome = lootBiomeOv; else biome = jcBiome(st, x, z, biome);
    if (st == Mineshaft && !G_ED && G.mc >= MC_1_19) { int m; if (!mineshaftBiome(x >> 4, z >> 4, &m)) return lootBuf; biome = m ? badlands : plains; }   /* 악지 폐광인지는 폐광이 놓일 높이에서 정해짐 */
    StructureSaltConfig ssc; if (!getStructureSaltConfig(st, G.mc, biome, &ssc)) return lootBuf;
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, st, G.mc, G.seed, x, z, biome);
    if (st == Ruined_Portal && !G_ED && G.mc >= MC_1_18) getStructureSaltConfig(st, G.mc, sv.biome, &ssc);   /* 종류(바다·산악 등)마다 난수 번호가 다름 */
    int n = getStructurePieces(lootPieces, 1100, st, ssc, &sv, G.mc, G.seed, x, z);
    /* 엔드 도시: 한 청크에 여러 조각의 상자가 있을 때를 고려해서 다시 계산.
       청크마다 난수 하나를 이어 쓰고, 조각 순서대로 (그 청크 안 상자 수만큼 건너뛰고 → 상자 수만큼 뽑기) */
    if (st == End_City) {
        static int ck[512][2]; static RandomSource cr[512]; int nc = 0;
        for (int i = 0; i < n; i++) {
            Piece *p = &lootPieces[i]; if (p->chestCount <= 0) continue;
            int done[4] = {0};
            for (int c = 0; c < p->chestCount && c < 4; c++) {
                if (done[c]) continue;
                int cx = p->chestPoses[c].x >> 4, cz = p->chestPoses[c].z >> 4, k;
                for (k = 0; k < nc; k++) if (ck[k][0] == cx && ck[k][1] == cz) break;
                if (k == nc) {
                    if (nc >= 512) break;
                    ck[nc][0] = cx; ck[nc][1] = cz; cr[nc].type = XOROSHIRO_J;
                    absSetSeed(&cr[nc], getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16) + ssc.decoratorIndex + 10000 * ssc.generationStep);
                    nc++;
                }
                int idx[4], m = 0;
                for (int d = c; d < p->chestCount && d < 4; d++) if (!done[d] && (p->chestPoses[d].x >> 4) == cx && (p->chestPoses[d].z >> 4) == cz) { idx[m++] = d; done[d] = 1; }
                for (int q = 0; q < m; q++) absNextLong(&cr[k]);
                for (int q = 0; q < m; q++) p->lootSeeds[idx[q]] = absNextLong(&cr[k]);
            }
        }
    }
    /* 월드 파일과 대조해서 맞춘 보정 */
    for (int i = 0; i < n; i++) {
        Piece *p = &lootPieces[i];
        /* 난파선: 첫 상자가 청크 안에 혼자 있으면, 청크 난수에서 하나 건너뛴 다음 값이 상자 시드
           (해변 난파선도 같음. 월드 파일 대조로 확인) */
        if (st == Shipwreck) {
            for (int c = 0; c < 1 && c < p->chestCount; c++) {   /* 첫 상자만 해당 (두 번째 이후는 원래 계산이 맞음) */
                int cx = p->chestPoses[c].x >> 4, cz = p->chestPoses[c].z >> 4, same = 0;
                for (int d = 0; d < p->chestCount && d < 4; d++) if ((p->chestPoses[d].x >> 4) == cx && (p->chestPoses[d].z >> 4) == cz) same++;
                if (same != 1) continue;
                RandomSource rnd = {.type = XOROSHIRO_J};
                absSetSeed(&rnd, getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16) + ssc.decoratorIndex + 10000 * ssc.generationStep);
                absNextLong(&rnd); p->lootSeeds[c] = absNextLong(&rnd);
            }
        }
        /* 보루 잔해 보물 방(mid_wall_main)과 정글 사원 상자 2개: 두 상자의 시드가 서로 바뀌어 있음 */
        int sw = -1;
        if (st == Bastion && p->name && !strcmp(p->name, "bastion/treasure/ramparts/mid_wall_main") && p->chestCount >= 2) sw = 0;
        if (st == Jungle_Temple && p->chestCount >= 4) sw = 2;
        if (sw >= 0) { uint64_t t = p->lootSeeds[sw]; p->lootSeeds[sw] = p->lootSeeds[sw + 1]; p->lootSeeds[sw + 1] = t; }
        /* 정글 사원: 상자·발사기 위치를 사원 방향에 맞게 다시 계산 (월드 파일 대조로 맞춘 사원 안 좌표)
           0·1 화살 발사기 (3,1) (9,3), 2·3 상자 (9,10) (8,3) */
        if (st == Jungle_Temple && p->chestCount >= 4) {
            static const int L[4][2] = {{3, 1}, {9, 3}, {9, 10}, {8, 3}};
            int sx = sv.sx ? sv.sx : 12, sz = sv.sz ? sv.sz : 15;
            for (int c = 0; c < 4; c++) {
                int lx = L[c][0], lz = L[c][1], wx, wz;
                if (sv.rotation == 0 && !sv.mirror)      { wx = x + lx;          wz = z + sz - 1 - lz; }
                else if (sv.rotation == 0)               { wx = x + lx;          wz = z + lz; }
                else if (sv.mirror)                      { wx = x + sx - 1 - lz; wz = z + lx; }
                else                                     { wx = x + lz;          wz = z + lx; }
                p->chestPoses[c].x = wx; p->chestPoses[c].z = wz;
            }
        }
    }
    jcFix(st, x, z, &sv, &ssc, n);   /* 자바 1.18 이상: 자리·높이·씨앗을 게임 순서로 (java_chests.h) */
    char line[256]; int chests = 0;
    for (int i = 0; i < n && chests < maxChests; i++) {
        Piece *p = &lootPieces[i];
        for (int c = 0; c < p->chestCount && c < 4 && chests < maxChests; c++) for (int alt = 0; alt <= (i == 0 && jcAltOn >> c & 1); alt++) {
            if (!p->lootTables[c]) continue;
            LootTableContext *ctx = NULL;
            if (!init_loot_table_name(&ctx, p->lootTables[c], G.mc) || !ctx) continue;
            uint64_t ls = alt ? jcAlt[c] : p->lootSeeds[c]; set_loot_seed(ctx, ls);
            generate_loot(ctx);
            snprintf(line, sizeof line, "C|%s|%d|%d|%lld|%s|%s|%d", p->lootTables[c], p->chestPoses[c].x, p->chestPoses[c].z, (long long)ls, alt ? "b" : jcU[i][c] ? "u" : "", alt ? jcPpm(jcAltP[c]) : p->name ? p->name : "", c); lootPut(line);
            if (jcY[i][c] != JCY_NONE) { snprintf(line, sizeof line, "|%d", jcY[i][c]); lootPut(line); }
            lootPut("\n");
            for (int k = 0; k < ctx->generated_item_count; k++) {
                ItemStack *it = &ctx->generated_items[k];
                const char *nm = get_item_name(ctx, it->item);
                int o = snprintf(line, sizeof line, "I|%s|%d|", nm ? nm : "?", it->count);
                for (int e = 0; e < it->enchantment_count && o < 220; e++)
                    o += snprintf(line + o, sizeof line - o, "%s%s:%d", e ? "," : "", get_enchantment_name((Enchantment)it->enchantments[e].enchantment), it->enchantments[e].level);
                if (nm && (strstr(nm, "potion") || strstr(nm, "stew")) && it->mob_effect.duration > 0 && it->mob_effect.effect >= 0 && it->mob_effect.effect < EFFECT_NUM)
                    o += snprintf(line + o, sizeof line - o, "|%s:%d", MOB_EFFECTS[it->mob_effect.effect].effect_name, it->mob_effect.duration);
                snprintf(line + o, sizeof line - o, "\n"); lootPut(line);
            }
            /* 표는 미리 만들어 둔 정적 데이터라 free 하지 않음 */
            chests++;
        }
    }
    return lootBuf;
}
/* 디버그: 청크 (bx,bz)의 구조물 장식 난수에서 k번째 nextLong / 다른 단계 시험용 */
static char dbgBuf[4096];
char *dbg_chunkseeds(int bx, int bz, int st, int k) {
    StructureSaltConfig ssc; getStructureSaltConfig(st, G.mc, -1, &ssc);
    int o = 0;
    for (int di = -3; di <= 3; di++) {
        RandomSource rnd = {.type = XOROSHIRO_J};
        uint64_t ps = getPopulationSeed(G.mc, G.seed, bx & ~15, bz & ~15);
        absSetSeed(&rnd, ps + ssc.decoratorIndex + di + 10000 * ssc.generationStep);
        o += snprintf(dbgBuf + o, sizeof dbgBuf - o, "di%d:", di);
        for (int i = 0; i < k; i++) o += snprintf(dbgBuf + o, sizeof dbgBuf - o, " %lld", (long long)absNextLong(&rnd));
        o += snprintf(dbgBuf + o, sizeof dbgBuf - o, "\n");
    }
    return dbgBuf;
}

/* 구조물 세부 종류 (지도 표시·검색용)
 *  마을: 하위 3비트 종류(0 평원 1 사막 2 사바나 3 타이가 4 설원) | 8 버려진 마을
 *  이글루: 1 지하실 있음
 *  난파선: 하위 5비트 모양 번호(아래 목록) | 32 해변
 *  바다 폐허: 1 따뜻한 바다 | 2 큰 것 | 4 크기를 모름(베드락)
 */
static const char *SHIP_NAMES[20] = {"shipwreck/with_mast","shipwreck/upsidedown_full","shipwreck/upsidedown_fronthalf","shipwreck/upsidedown_backhalf","shipwreck/sideways_full","shipwreck/sideways_fronthalf","shipwreck/sideways_backhalf","shipwreck/rightsideup_full","shipwreck/rightsideup_fronthalf","shipwreck/rightsideup_backhalf","shipwreck/with_mast_degraded","shipwreck/upsidedown_full_degraded","shipwreck/upsidedown_fronthalf_degraded","shipwreck/upsidedown_backhalf_degraded","shipwreck/sideways_full_degraded","shipwreck/sideways_fronthalf_degraded","shipwreck/sideways_backhalf_degraded","shipwreck/rightsideup_full_degraded","shipwreck/rightsideup_fronthalf_degraded","shipwreck/rightsideup_backhalf_degraded"};
/* 바다 폐허: 1 따뜻한 바다(사암) | 2 큰 것 | 4 크기를 모름(베드락). 자바는 청크 난수에서 방향을 뽑은 다음 값이 0.3 이하면 큰 것 (OceanRuinPieces.addPieces) */
static int ruinFlag(int x, int z) {
    x = (x & ~15) + 8; z = (z & ~15) + 8;
    int b = getBiomeAt(&G, 4, x >> 2, (G_ED ? 48 : surfaceY(x, z)) >> 2, z >> 2), f = b == lukewarm_ocean || b == deep_lukewarm_ocean || b == warm_ocean || b == deep_warm_ocean;
    if (G_ED) return f | 4;
    uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); nextInt(&r, 4);
    return f | (nextFloat(&r) <= 0.3f ? 2 : 0);
}
int subtypeFlag(int st, int x, int z) {
    if (st == Ocean_Ruin) return ruinFlag(x, z);
    if (G_ED) return st == Village ? bedVillageFlag(x, z) : st == Igloo ? bedIglooFlag(x, z) : st == Shipwreck ? bedShipFlag(x, z) : 0;
    if (st == Village && G.mc >= MC_1_18) { StructureVariant v; int t = javaVillage(x, z, &v); if (t >= 0) return t | (v.abandoned ? 8 : 0); }
    int bid = structBiome(st, x, z);
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, st, G.mc, G.seed, x, z, bid);
    if (st == Village) {
        int b = sv.biome, t = b == desert ? 1 : b == savanna ? 2 : b == taiga ? 3 : b == snowy_tundra ? 4 : 0;
        return t | (sv.abandoned ? 8 : 0);
    }
    if (st == Igloo) return sv.basement ? 1 : 0;
    if (st == Shipwreck) {
        StructureSaltConfig ssc; if (!getStructureSaltConfig(st, G.mc, bid, &ssc)) return 31;
        static Piece sp[4]; int n = getStructurePieces(sp, 4, st, ssc, &sv, G.mc, G.seed, x, z);
        int idx = 31;
        for (int k = 0; n > 0 && k < 20; k++) if (sp[0].name && !strcmp(sp[0].name, SHIP_NAMES[k])) { idx = k; break; }
        return idx | (isOceanic(bid) ? 0 : 32);
    }
    return 0;
}
int subtype_flag(int st, int x, int z) { return subtypeFlag(st, x, z); }
int dbg_variant(int st, int x, int z) {
    int bid = structBiome(st, x, z);
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, st, G.mc, G.seed, x, z, bid);
    return sv.rotation | (sv.mirror << 4) | (sv.sx << 8) | (sv.sz << 16);
}
int dbg_vy(int st, int x, int z, int what) {
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, st, G.mc, G.seed, x, z, -1);
    return what == 0 ? sv.y : what == 1 ? sv.x : what == 2 ? sv.z : what == 3 ? sv.sx : sv.sz;
}
int dbg_pos(int st, int cx, int cz) {   /* 그 청크가 속한 지역의 구조물 시도 위치(청크) 반환: x | z<<16 (부호 있는 16비트), 실패 0x7fffffff */
    StructureConfig sc; if (!getStructureConfig(st, G.mc, &sc)) return 0x7fffffff;
    Pos p; if (!getStructurePos(st, G.mc, G.seed, floorDiv(cx, sc.regionSize), floorDiv(cz, sc.regionSize), &p)) return 0x7fffffff;
    return ((p.x >> 4) & 0xffff) | ((p.z >> 4) << 16);
}
int dbg_viable(int st, int x, int z) { return viableAt(st, x, z); }
int dbg_vpos(int st, int x, int z) { return isViableStructurePos(st, &G, x, z, 0) | (isViableStructureTerrain(st, &G, x, z) << 1); }
int dbg_bvb(int st, int x, int z, int y) { int id = getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2); return id; }
int dbg_bv(int st, int x, int z, int y) { int id = getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2); return isViableFeatureBiome(G.mc, st, id); }
/* 표 이름 번호와 상자 시드로 내용물만 계산 (조각 조립식 구조물용). 0 고대 도시, 1 고대 도시 얼음 상자 */
static char *lootNamed(const char *tname, uint32_t lo, uint32_t hi);
char *loot_seed(int table, uint32_t lo, uint32_t hi) {
    static const char *T[] = {"chests/ancient_city", "chests/ancient_city_ice_box"};
    if (table < 0 || table > 1) { lootLen = 0; lootBuf[0] = 0; return lootBuf; }
    return lootNamed(T[table], lo, hi);
}
/* 이름으로 루트 테이블 하나를 시드로 돌림 (이름은 JS가 메모리에 써 줌) */
char *loot_named(const char *tname, uint32_t lo, uint32_t hi) { return lootNamed(tname, lo, hi); }
static char *lootNamed(const char *tname, uint32_t lo, uint32_t hi) {
    lootLen = 0; lootBuf[0] = 0;
    LootTableContext *ctx = NULL;
    if (!init_loot_table_name(&ctx, tname, G.mc) || !ctx) return lootBuf;
    set_loot_seed(ctx, (int64_t)(((uint64_t)hi << 32) | lo));
    generate_loot(ctx);
    char line[256];
    for (int k = 0; k < ctx->generated_item_count; k++) {
        ItemStack *it = &ctx->generated_items[k];
        const char *nm = get_item_name(ctx, it->item);
        int o = snprintf(line, sizeof line, "I|%s|%d|", nm ? nm : "?", it->count);
        for (int e = 0; e < it->enchantment_count && o < 220; e++)
            o += snprintf(line + o, sizeof line - o, "%s%s:%d", e ? "," : "", get_enchantment_name((Enchantment)it->enchantments[e].enchantment), it->enchantments[e].level);
        if (nm && (strstr(nm, "potion") || strstr(nm, "stew")) && it->mob_effect.duration > 0 && it->mob_effect.effect >= 0 && it->mob_effect.effect < EFFECT_NUM)
            o += snprintf(line + o, sizeof line - o, "|%s:%d", MOB_EFFECTS[it->mob_effect.effect].effect_name, it->mob_effect.duration);
        snprintf(line + o, sizeof line - o, "\n"); lootPut(line);
    }
    return lootBuf;
}
/* 고정 소금값(decoratorIndex + 10000*step)으로 청크 난수 k개 */
char *salt_longs(int bx, int bz, int salt, int k) {
    RandomSource rnd = {.type = G.mc >= MC_1_18 ? XOROSHIRO_J : JAVA_RANDOM};   /* 1.18 전은 자바 Random */
    uint64_t ps = getPopulationSeed(G.mc, G.seed, bx & ~15, bz & ~15);
    absSetSeed(&rnd, ps + salt);
    int o = 0;
    for (int i = 0; i < k; i++) o += snprintf(dbgBuf + o, sizeof dbgBuf - o, "%lld ", (long long)absNextLong(&rnd));
    return dbgBuf;
}

/* 지면 높이맵 WORLD_SURFACE_WG: 노이즈 단계(카버 전)에서 공기가 아닌 가장 높은 블록 + 1 (물 포함) */
int wg_height(int x, int z) { if (G.mc < MC_1_18) { return rp_height(x, z); }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256;
    if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    noCarve = 1;
    int y = surfaceY(x, z) + 48; if (y > 319) y = 319;
    /* 그 위에 떠 있는 땅이 있는지: 칸 꼭짓점 여덟 곳의 밀도가 모두 0 이하면 그 칸은 공기 */
    int qx = fdiv(x, 4), qz = fdiv(z, 4), top = -1;
    for (int cy = 47; cy >= 0 && -64 + cy * 8 + 7 > y && top < 0; cy--) {
        int any = 0; for (int n = 0; n < 8 && !any; n++) any = corner(qx + (n & 1), cy + ((n >> 1) & 1), qz + (n >> 2))[0] > 0;
        if (any) for (int b = 7; b >= 0; b--) if (blockAt(x, -64 + cy * 8 + b, z) != B_AIR) { top = -64 + cy * 8 + b; break; }
    }
    if (top > y) y = top;
    while (y > -64 && blockAt(x, y, z) == B_AIR) y--;
    noCarve = 0;
    return y + 1;
}

#include "java_spawn.h"
/* 바다 바닥 높이 OCEAN_FLOOR_WG (카버 전 노이즈 지형에서 고체 맨 위 + 1). 배포 엔진 복구 */
static int oceanFloorWG(int x, int z) {
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256;
    if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    noCarve = 1;
    int f = 112, d, full = 0;
    if (G.mc >= MC_1_18) { int s = surfaceY(x, z); if (s < -111) full = 1; else f = (s < 271 ? s : 271) + 48; }
    if (!full) {
        int e = f;
        for (;;) { if (blockAt(x, e, z) != B_SOLID) { int h = e > -63; d = e - 1; e = d; if (h) continue; } else d = e; break; }
        if (d != f) { noCarve = 0; return d + 1; }
    }
    d = 319;
    for (;;) { if (blockAt(x, d, z) == B_SOLID) break; int e2 = d > -63; d--; if (!e2) { d = -64; break; } }
    noCarve = 0;
    return d + 1;
}
static int rp18Block(int x, int y, int z);
/* 베드락 장식용: 청크 하나만 파 보고(256칸 구역을 통째로 파면 80배 느림) 그 뒤의 블록을 봄 */
static uint8_t bccM[16 * 16 * 384 / 8]; static int bccX, bccZ;
static void bccCarve(int cx, int cz) { bccX = cx * 16; bccZ = cz * 16; int cb = g_carveBedrock; g_carveBedrock = 1; carve_tile_into(G.seed, G.mc, bccX, bccZ, 16, NOSLICE, bccM); g_carveBedrock = cb; }
static int bccBlock(int x, int y, int z) {   /* noCarve = 1 인 상태에서 부름 */
    int b = blockAt(x, y, z); if (b != B_SOLID) return b;
    int i = ((y + 64) * 16 + (z - bccZ)) * 16 + (x - bccX); if (!(bccM[i >> 3] >> (i & 7) & 1)) return b;
    if (y <= -56) return B_LAVA; if (!AQUIFER_ON) return B_AIR;
    int a = aquiferSubstance(x, y, z, 0.0); return a < 0 ? B_SOLID : a == 1 ? B_WATER : a == 2 ? B_LAVA : B_AIR;
}
static int bccFloor(int x, int z) { int y = oceanFloorWG(x, z) - 1; noCarve = 1; while (y > -64 && bccBlock(x, y, z) != B_SOLID) y--; noCarve = 0; return y + 1; }
static int fossilBiomeOK(int b) { return b == desert || b == swamp || b == 184; }
/* 화석: 자바(장식 씨앗 + 30000, 위 0~319 / 아래 -64~-8, 1/64) · 베드락(청크 MT). 깃발 = 모양(0~7) | 아래면 8 | 회전<<4 */
static int bedGeodeInMine(int x, int y, int z); int biome_at(int x, int z, int y);
/* 베드락 사원 4종: 시작 청크 256칸 가운데 하나라도 땅(물 포함, 동굴이 파기 전)의 맨 위가 해수면보다 낮으면 안 생김.
 * 26.71 월드 16개 4,007곳 중 3,998곳 일치. 동굴이 판 뒤의 땅으로 보면 진짜 41곳이 빠짐 (2026-12-27) */
static int bedSeaChunk(int cx, int cz) {
    ensureTN(); int bx = cx * 16, bz = cz * 16, tx = fdiv(bx, 256) * 64, tz = fdiv(bz, 256) * 64, nc = noCarve, ba = bActive, ao = airOn, co = chOn, ok = 1; bActive = airOn = chOn = 0; noCarve = 1;
    if (ccx0 != tx - CCB || ccz0 != tz - CCB) cornerReset(tx, tz);
    for (int i = 0; i < 256 && ok; i++) { int x = bx + (i & 15), z = bz + (i >> 4), top;
        if (blockAt(x, 62, z) != B_AIR) continue;
        top = surfaceY(x, z) + 48; if (top > 319) top = 319; ok = 0;
        for (int y = 63; y <= top && !ok; y++) if (blockAt(x, y, z) != B_AIR) ok = 1;
    }
    noCarve = nc; bActive = ba; airOn = ao; chOn = co; return ok;
}
static void jwlOn(int x, int z); static void jwlOff(void); static int jdBlock(int x, int y, int z);
static void doFossils(void) {
    int cx0 = rx0_ >> 4, cz0 = rz0_ >> 4, cx1 = rx1_ >> 4, cz1 = rz1_ >> 4;
    if (G_ED) {
        if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) >= 200001) { rcnt = -1; return; }
        static const int FS[8][2] = {{3,13},{5,13},{7,13},{9,13},{6,7},{7,5},{5,5},{4,4}};
        bedChunkMuls();
        uint32_t o = bedChunkMul[0], n = bedChunkMul[1];
        for (int cz = cz0; cz <= cz1 && rcnt < rmax; cz++)
            for (int cx = cx0; cx <= cx1 && rcnt < rmax; cx++) {
                uint32_t j = ((uint32_t)cx * o + (uint32_t)cz * n) ^ (uint32_t)G.seed;
                uint32_t yh = (j << 6) + (j >> 2) + 2654435769u;
                for (int pass = 0; pass < 2; pass++) {   /* 0 위(소금 2116138073), 1 아래(877307113) */
                    uint32_t u = (yh + (pass == 0 ? 2116138073u : 877307113u)) ^ j;
                    BMT m; bmtSeed(&m, u);
                    uint32_t r0 = bmtNext(&m);
                    if (r0 & 63) continue;
                    int ca, y, y0 = 0;
                    if (pass == 1) { ca = (int)(bmtNext(&m) % 56u) - 64; y = ca; }
                    else if (G.mc >= MC_1_18) y = ca = (int)(bmtNext(&m) % 320u);   /* 시작 높이. 땅속에서 시작하면 그 높이가 기준 (자바와 같음. 26.71 월드 8개로 확인) */
                    else { ca = 1000; y = surfaceY(cx << 4, cz << 4); }
                    int b = G.mc >= MC_1_18 ? biome_at(cx << 4, cz << 4, y) : getBiomeAt(&G, 4, cx << 2, y >> 2, cz << 2);   /* 1칸 단위 바이옴 */
                    if (!fossilBiomeOK(b) || (pass == 0 && b == 184 && G.mc >= MC_1_18)) continue;   /* 맹그로브 늪에는 아래쪽 화석만 (위쪽 180여 곳 모두 없음) */
                    if (G.mc >= MC_1_18) { y0 = y;   /* 시작점 = 청크 모서리, 시작 높이. 폐광 전체 상자 안이면 안 생김 (회당·도시는 화면 쪽 bedGeodeCut). 월드 8개의 땅속 화석 가짜 38곳이 모두 이것, 진짜 421곳에는 없음 */
                        if (bedGeodeInMine(cx << 4, y, cz << 4)) continue; }
                    BMT q; bmtSeed(&q, u);
                    uint32_t a0 = bmtNext(&q), a1 = bmtNext(&q), a2 = bmtNext(&q), a3 = bmtNext(&q), a4 = bmtNext(&q);
                    int ea = a1 & 7, fa = a0 & 1;
                    int k = FS[ea][0], jj = FS[ea][1];
                    int h = fa ? k : jj; k = fa ? jj : k;
                    int c = (int)(a3 % (uint32_t)(16 - h)) + (cz << 4), z = c + h / 2;
                    int ux = (int)(a2 % (uint32_t)(16 - k)) + (cx << 4), x = ux + k / 2;
                    if (x < rx0_ || x > rx1_ || z < rz0_ || z > rz1_ || rcnt >= rmax) continue;
                    if (G.mc >= MC_1_18) { ensureTN(); bccCarve(cx, cz); }
                    if (pass == 0) {
                        #define FLR(a, b) (G.mc >= MC_1_18 ? bccFloor(a, b) : oceanFloorWG(a, b))
                        int v[5] = { FLR(ux, c), FLR(ux + k - 1, c), FLR(ux, c + h - 1), FLR(ux + k - 1, c + h - 1), FLR(x, z) };
                        #undef FLR
                        for (int t = 0; t < 5; t++) if (v[t] < ca) ca = v[t];
                    }
                    int r = (int)(a4 % 10u);
                    int yy = ca - r - 15; if (yy < -54) yy = -54;
                    if (G.mc >= MC_1_18) {   /* 모서리 8칸 중 5칸 이상이 빈칸·물이면 안 생김 */
                        static const int FH[8] = {3, 4, 4, 5, 5, 5, 4, 4}; int e = 0, tx = fdiv(ux, 256) * 64, tz = fdiv(c, 256) * 64;
                        if (ccx0 != tx - CCB || ccz0 != tz - CCB) cornerReset(tx, tz);
                        noCarve = 1; for (int t = 0; t < 8; t++) e += bccBlock(ux + (t & 1 ? k - 1 : 0), yy + (t & 2 ? FH[ea] - 1 : 0), c + (t & 4 ? h - 1 : 0)) != B_SOLID; noCarve = 0;
                        if (e > 4) continue;
                    }
                    rectBuf[rcnt*4] = x; rectBuf[rcnt*4+1] = yy; rectBuf[rcnt*4+2] = z; rectBuf[rcnt*4+3] = ((fa << 4) & 48) | (pass ? 8 : 0) | ea | (G.mc >= MC_1_18 ? (y0 + 64) << 8 : 0); rcnt++;   /* 8번 비트부터 시작 높이 + 64 */
                }
            }
        return;
    }
    if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) > 200000) { rcnt = -1; return; }
    for (int cz = cz0; cz <= cz1 && rcnt < rmax; cz++)
        for (int cx = cx0; cx <= cx1 && rcnt < rmax; cx++) {
            uint64_t ps = getPopulationSeed(G.mc, G.seed, cx << 4, cz << 4) + 30000;
            for (int lower = 0; lower < 2; lower++) {
                Xoroshiro xr; xSetSeed(&xr, ps + lower);
                if (!(xNextFloat(&xr) < 0.015625f)) continue;
                int x = (cx << 4) | xNextIntJ(&xr, 16);
                int z = (cz << 4) | xNextIntJ(&xr, 16);
                int y = lower ? (xNextIntJ(&xr, 57) | -64) : xNextIntJ(&xr, 320);
                int b = G.mc >= MC_1_18 ? getBiomeAt(&G, 1, x, y, z) : getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2);   /* 장식은 흐트러뜨린 블록 단위 바이옴을 봄 */
                if (!fossilBiomeOK(b)) continue;
                if (x < rx0_ || x > rx1_ || z < rz0_ || z > rz1_) continue;
                int rot = (int)(xNextLong(&xr) >> 62);
                int shape = (int)(xNextLong(&xr) >> 61);
                /* 화석이 덮는 넓이에서 가장 낮은 땅 (맨 위 단단한 칸 + 1) */
                static const int SZ[8][3] = {{3,3,13},{5,4,13},{7,4,13},{9,5,13},{6,5,7},{7,5,5},{5,4,5},{4,4,4}};
                int sx = SZ[shape][rot & 1 ? 2 : 0], sz = SZ[shape][rot & 1 ? 0 : 2], X0 = x - sx / 2, Z0 = z - sz / 2, mn = y;
                int nw = G.mc >= MC_26_3; if (nw) jwlOn(x, z);   /* 게임은 동굴·협곡이 판 뒤의 땅을 봄. 먼저 놓인 폐광·회당도 빈칸으로 셈 (2026-12-27) */
                for (int i = 0; i < sx; i++) for (int k = 0; k < sz; k++) { int h = nw ? joTop(X0 + i, Z0 + k, 0) + 1 : oceanFloorWG(X0 + i, Z0 + k); if (h < mn) mn = h; }
                int a = xNextIntJ(&xr, 10);
                int yy = mn - a - 15; if (yy < -54) yy = -54;
                if (nw) { int e = 0; for (int k = 0; k < 8; k++) e += jdBlock(X0 + (k & 1 ? sx - 1 : 0), yy + (k & 2 ? SZ[shape][1] - 1 : 0), Z0 + (k & 4 ? sz - 1 : 0)) != B_SOLID; jwlOff(); if (e > 4) continue; }
                else if (G.mc >= MC_1_18) {   /* 여덟 모서리 중 5개 이상이 비면(공기·물·용암) 안 놓음 */
                    /* 동굴 파기 없이 먼저 세어 거르고(빠름), 남은 것만 파기까지 계산 */
                    ensureTN(); int e = 0; for (int k = 0; k < 8; k++) e += rp18Block(X0 + (k & 1 ? sx - 1 : 0), yy + (k & 2 ? SZ[shape][1] - 1 : 0), Z0 + (k & 4 ? sz - 1 : 0)) != 2;
                    if (e <= 4) { e = 0; for (int k = 0; k < 8; k++) e += bmsBlockC(X0 + (k & 1 ? sx - 1 : 0), yy + (k & 2 ? SZ[shape][1] - 1 : 0), Z0 + (k & 4 ? sz - 1 : 0)) != B_SOLID; }
                    if (e > 4) continue;
                }
                if (rcnt >= rmax) continue;
                rectBuf[rcnt*4] = x; rectBuf[rcnt*4+1] = yy; rectBuf[rcnt*4+2] = z; rectBuf[rcnt*4+3] = (lower << 3) | shape | (rot << 4); rcnt++;
            }
        }
}

/* 정동 (배포 엔진 복구). 자바: 장식 씨앗 + 20002, 1/24, x·z 0~15, y = -58 + nextInt(89), 바이옴 검사,
 * 지형 확인(set_geode_check): 바깥 껍질 점 3~4개 중 고체가 아닌 곳이 2개 이상이면 없음 (GeodeFeature).
 * 베드락: 청크 MT 1/24, 시작점은 청크 모서리, y = r%88 - 58. 지형 확인은 자바와 같은 방식(점 3개), 구조물과 겹치면 없음. 출력은 가운데(+6)
 * 출력은 가운데(+5) 좌표, 깃발 0 */
static int geodeCheck = 1; void set_geode_check(int v) { geodeCheck = v; }
uint32_t seed_lo(void) { return (uint32_t)G.seed; } uint32_t seed_hi(void) { return (uint32_t)(G.seed >> 32); }
/* 베드락: 정동의 시작점(청크 모서리)이 구조물 전체를 감싸는 상자 안이면 안 생김. 여기서는 폐광만 봄 (회당·고대 도시는 조각을 조립하는 화면 쪽에서, bedGeodeCut)
 * 월드의 정동 자리 923곳: 폐광 상자 안 35곳은 모두 없고, 있는 853곳은 모두 상자 밖 */
static int bedGeodeInMine(int x, int y, int z) {
    int cx0 = x >> 4, cz0 = z >> 4;
    for (int cx = cx0 - 7; cx <= cx0 + 7; cx++) for (int cz = cz0 - 7; cz <= cz0 + 7; cz++) {
        int np = bedrockMineshaftLayout(cx, cz); if (!np) continue;
        int b[6] = { 1 << 30, 1 << 30, 1 << 30, -(1 << 30), -(1 << 30), -(1 << 30) };
        for (int i = 0; i < np; i++) { BMS *p = &bms[i]; if (p->x0 < b[0]) b[0] = p->x0; if (p->y0 < b[1]) b[1] = p->y0; if (p->z0 < b[2]) b[2] = p->z0; if (p->x1 > b[3]) b[3] = p->x1; if (p->y1 > b[4]) b[4] = p->y1; if (p->z1 > b[5]) b[5] = p->z1; }
        if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) return 1;
    }
    return 0;
}
static void doGeodes(void) {
    int cx0 = rx0_ >> 4, cz0 = rz0_ >> 4, cx1 = rx1_ >> 4, cz1 = rz1_ >> 4;
    if ((int64_t)(cz1 - cz0 + 1) * (cx1 - cx0 + 1) >= 250001) { rcnt = -1; return; }
    if (G_ED) {
        static int gx[4096], gy[4096], gz[4096]; int n = 0;
        bedChunkMuls(); uint32_t q = bedChunkMul[1], r = bedChunkMul[0];
        for (int t = cz0; t <= cz1 && n < rmax; t++)
            for (int w = cx0; w <= cx1 && n < rmax; w++) {
                uint32_t m0 = ((uint32_t)w * r + (uint32_t)t * q) ^ (uint32_t)G.seed;
                BMT m; bmtSeed(&m, ((m0 << 6) + (m0 >> 2) + 333503801u) ^ m0);
                if (bmtNext(&m) % 24u) continue;
                gx[n] = (w << 4) | 6; gy[n] = (int)(bmtNext(&m) % 88u) - 52; gz[n] = (t << 4) | 6; n++;
            }
        if (geodeCheck && G.mc >= MC_1_18) {
            ensureTN();
            /* 점 3개: 청크 난수 2611번째부터 4개씩 (x, y, z, 퍼짐), 각각 시작점 + 4 + 값 % 3. 빈칸(공기·물·용암)이 2개 이상이면 안 생김.
             * 파인 곳(카버)은 땅이 단단할 때만, 그 청크 하나만 파 봄 (256칸 구역을 통째로 파면 80배 느림) */
            static uint8_t cm[16 * 16 * 384 / 8];
            for (int j = 0; j < n; j++) {
                int x = gx[j] - 6, y = gy[j] - 6, z = gz[j] - 6, tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256, bad = 0, P[3][3], hard[3];
                if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
                uint32_t m0 = ((uint32_t)(x >> 4) * r + (uint32_t)(z >> 4) * q) ^ (uint32_t)G.seed;
                BMT m; bmtSeed(&m, ((m0 << 6) + (m0 >> 2) + 333503801u) ^ m0);
                for (int k = 0; k < 2611; k++) bmtNext(&m);
                int nc = noCarve; noCarve = 1;
                for (int k = 0; k < 3; k++) { for (int a = 0; a < 3; a++) P[k][a] = 4 + (int)(bmtNext(&m) % 3u); bmtNext(&m); hard[k] = blockAt(x + P[k][0], y + P[k][1], z + P[k][2]) == B_SOLID;
                    if (hard[k] && G.mc >= MC_26_3 && biome_at(x + P[k][0], z + P[k][2], y + P[k][1]) == ice_caves && iceBand(x + P[k][0], y + P[k][1], z + P[k][2])) hard[k] = 0;   /* 얼음 동굴의 언 얼음 띠. 얼음은 정동에게 빈칸과 같고, 띠 노이즈는 자바와 같음 (26.71 월드: 표시 1,697곳 중 1,692곳) */
                    bad += !hard[k]; }
                noCarve = nc;
                if (bad < 2 && !(G.mc >= MC_26_3 && bedGeodeInMine(x, y, z))) {
                    int cb = g_carveBedrock; g_carveBedrock = 1; carve_tile_into(G.seed, G.mc, x, z, 16, NOSLICE, cm); g_carveBedrock = cb;
                    for (int k = 0; k < 3; k++) if (hard[k]) { int i = ((y + P[k][1] + 64) * 16 + P[k][2]) * 16 + P[k][0]; if (cm[i >> 3] >> (i & 7) & 1) bad += y + P[k][1] <= -56 || !AQUIFER_ON || aquiferSubstance(x + P[k][0], y + P[k][1], z + P[k][2], 0.0) >= 0; }   /* blockAt의 카버와 같음 */
                } else bad = 2;
                if (bad > 1) gx[j] = 1 << 30;   /* 지움 */
            }
        }
        for (int j = 0; j < n && rcnt < rmax; j++) if (gx[j] != 1 << 30) emit(gx[j], gy[j], gz[j], 0);
        return;
    }
    for (int tz = floorDiv(cz0, 16); tz <= floorDiv(cz1, 16) && rcnt < rmax; tz++) {
        int zs = tz * 16 > cz0 ? tz * 16 : cz0, ze = tz * 16 + 15 < cz1 ? tz * 16 + 15 : cz1;
        if (zs > ze) continue;
        for (int tx = floorDiv(cx0, 16); tx <= floorDiv(cx1, 16) && rcnt < rmax; tx++) {
            int xs = tx * 16 > cx0 ? tx * 16 : cx0, xe = tx * 16 + 15 < cx1 ? tx * 16 + 15 : cx1;
            if (xs > xe) continue;
            for (int cz = zs; cz <= ze && rcnt < rmax; cz++)
                for (int cx = xs; cx <= xe && rcnt < rmax; cx++) {
                    Xoroshiro xr; xSetSeed(&xr, getPopulationSeed(G.mc, G.seed, cx << 4, cz << 4) + 20002);
                    if (!(xNextFloat(&xr) < 0x1.555556p-5f)) continue;   /* 1/24 */
                    int x = (cx << 4) | xNextIntJ(&xr, 16), z = (cz << 4) | xNextIntJ(&xr, 16), b = xNextIntJ(&xr, 89);
                    if (!isViableStructurePos(Geode, &G, x, z, 0)) continue;
                    int ox = x + 5, oz = z + 5;
                    if (ox < rx0_ || ox > rx1_ || oz < rz0_ || oz > rz1_) continue;
                    if (geodeCheck) {
                        ensureTN(); int ttx = fdiv(x, 256) * 256, ttz = fdiv(z, 256) * 256;
                        c3Raw = 1; if (ccx0 != ttx / 4 - CCB || ccz0 != ttz / 4 - CCB) cornerReset(ttx / 4, ttz / 4);   /* 폐광은 정동보다 나중에 생기므로 빼고 봄 */
                        int nc = noCarve, ba = bActive; noCarve = 1; bActive = 0; c3sm = 1; if (jbNR + jbNJ) jdBury(ttx, ttz);   /* 고대 도시·회당·요새가 바꾼 땅 */
                        int pts = xNextIntJ(&xr, 2) + 3, bad = 0, fail = 0;
                        xNextLong(&xr); xNextLong(&xr); xNextLong(&xr);   /* 균열 크기 nextDouble(난수 2번), 균열 여부 nextFloat(1번) (GeodeFeature) */
                        Xoroshiro xr0 = xr;
                        for (int k = 0; k < pts; k++) {
                            int dx = xNextIntJ(&xr, 3), dy = xNextIntJ(&xr, 3), dz = xNextIntJ(&xr, 3);
                            if (jgBad(x + 4 + dx, b - 54 + dy, z + 4 + dz)) { if (bad >= 1) { fail = 1; break; } bad++; }
                            xNextIntJ(&xr, 2);
                        }
                        /* 굴을 빼고도 통과할 때만, 점이 놓이는 청크(경계를 넘으면 2×2청크)의 굴을 파서 다시 봄 */
                        if (!fail) { xr = xr0; bad = 0; noCarve = 0; c3sx = cx << 4; c3sz = cz << 4; c3ss = (x & 15) > 9 || (z & 15) > 9 ? 32 : 16; g_carveBedrock = 0; carve_tile_into(G.seed, G.mc, c3sx, c3sz, c3ss, NOSLICE, c3sM);
                        for (int k = 0; k < pts; k++) {
                            int dx = xNextIntJ(&xr, 3), dy = xNextIntJ(&xr, 3), dz = xNextIntJ(&xr, 3);
                            if (jgBad(x + 4 + dx, b - 54 + dy, z + 4 + dz)) { if (bad >= 1) { fail = 1; break; } bad++; }
                            xNextIntJ(&xr, 2);
                        }
                        }
                        c3sm = 0;
                        if (jdBuryOn) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); jdBuryOn = 0; }
                        noCarve = nc; bActive = ba; c3Raw = 0; c3dirty = 1;
                        if (fail) continue;
                    }
                    emit(ox, b - 53, oz, 0);
                }
        }
    }
}


/* 검사용: 무작위 점(±10000칸)에서 기후 노이즈가 그 바이옴의 기후 범위(±여유) 안인지. 반환 = 범위 밖 수, out[0] = 검사한 수 (배포 엔진 복구) */
int test_box(int margin, int count, int want) {
    int e = 0, f = 0; uint64_t g = G.seed * 6364136223846793005ULL + 1;
    for (int k = 0; k < count; k++) {
        g = g * 6364136223846793005ULL + 1442695040888963407ULL; int x = (int)(((uint32_t)(g >> 33) % 20000u) - 10000) >> 2;
        g = g * 6364136223846793005ULL + 1442695040888963407ULL; int z = (int)(((uint32_t)(g >> 33) % 20000u) - 10000) >> 2;
        int64_t np[6]; int h = sampleBiomeNoise(&G.bn, np, x, 15, z, 0, 0);
        if (want >= 0 && h != want) continue;
        int lim[12];
        if (limitsFor(G.mc, h, lim)) {
            for (int p = 0; p < 6; p++) {
                if (lim[2*p] != INT_MIN && np[p] < (int64_t)(lim[2*p] - margin)) { f++; break; }
                if (lim[2*p+1] != INT_MAX && np[p] > (int64_t)(lim[2*p+1] + margin)) { f++; break; }
            }
        }
        e++;
    }
    outBuf[0] = e; return f;
}

/* 3D 동굴 보기: 256칸 타일을 cs칸 간격 복셀로 (배포 엔진 복구). vox_ptr()[층][z][x] = 0 고체, 1 하늘 공기(지형 밖), 2 물, 3 용암, 4 동굴 공기 */
static unsigned char voxBuf[72 * 128 * 128];
unsigned char *vox_ptr(void) { return voxBuf; }
int cave_vox(int tx, int tz, int cs, int y0, int ys, int ny) {
    if (G.mc < MC_1_18) return 0;
    ensureTN();
    ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4);
    int n = 256 / cs;
    if (ny > 72 || n > 128) return 0;
    int nc = noCarve, ba = bActive; noCarve = 0; bActive = 0;
    if (ny >= 1 && n >= 1) {
        int h2 = cs / 2;
        for (int q = 0; q < ny; q++) {
            int y = h2 + y0 + (q + ys) * cs;
            unsigned char *L = voxBuf + q * n * n;
            for (int sz = 0; sz < n; sz++) {
                int z = h2 + tz + sz * cs;
                for (int g = 0; g < n; g++) {
                    int h = blockAt(h2 + tx + g * cs, y, z), a = 0;
                    if (h) a = (lastFin <= 0.0 && lastTer <= 0.0) ? 1 : h == 2 ? 2 : h == 3 ? 3 : 4;
                    L[sz * n + g] = (unsigned char)a;
                }
            }
        }
    }
    noCarve = nc; bActive = ba;
    return n;
}

/* 3D 동굴 조각: (tx,tz)에서 cs칸 간격으로 n×n칸, 층은 ny개. 값은 cave_vox와 같음. 굴은 이 조각의 가운데가 든 256칸 타일로 파므로,
 * 둘레 한 칸을 더해 불러도 됨 (같은 타일 안의 조각은 파 둔 것을 같이 씀) */
int cave_voxt(int tx, int tz, int cs, int y0, int ny, int n) {
    if (G.mc < MC_1_18 || n < 1 || ny < 1 || (size_t)n * n * ny > sizeof voxBuf) return 0;
    ensureTN(); int rx = fdiv(tx + n * cs / 2, 256) * 256, rz = fdiv(tz + n * cs / 2, 256) * 256, h2 = cs / 2;
    if (ensureCarve3D(rx, rz) || ccx0 != rx / 4 - CCB || ccz0 != rz / 4 - CCB) cornerReset(rx / 4, rz / 4);
    int nc = noCarve, ba = bActive; noCarve = 0; bActive = 0; unsigned char *L = voxBuf;
    for (int q = 0; q < ny; q++) for (int k = 0; k < n; k++) for (int i = 0; i < n; i++) {
        int h = blockAt(h2 + tx + i * cs, h2 + y0 + q * cs, h2 + tz + k * cs);
        *L++ = !h ? 0 : lastFin <= 0.0 && lastTer <= 0.0 ? 1 : h == 2 ? 2 : h == 3 ? 3 : 4;
    }
    noCarve = nc; bActive = ba; return n;
}

/* 베드락 던전 (x,z)의 상자 위치·상자 씨앗 (배포 엔진 복구). out = (x,y,z,씨앗)×개수 */
int bed_dchests(int x, int z) {
    if (!G_ED) return 0;
    dchX = x; dchZ = z; dchN = 0; dchOn = 1;
    features_tile(floorDiv((x - 8) >> 4, 16), floorDiv((z - 8) >> 4, 16));
    dchOn = 0;
    if (dchN < 1) return 0;
    memcpy(outBuf, dchBuf, dchN * 16);
    return dchN;
}
int dbg_fin(int x, int y, int z) { wg_height(x, z); noCarve = 1; blockAt(x, y, z); noCarve = 0; return (int)(lastFin * 1e6); }

/* ---------- 베드락 지도 바이옴: 땅 높이(물이면 수면 62)의 블록 바이옴 ----------
 * 바이옴 경계는 높이마다 흔들림이 달라서 한 높이로만 그리면 경계가 몇 칸씩 어긋남 (2026-12-24, 월드 3개 335,360칸 대조).
 * 8칸 격자의 네 기둥이 볼 만한 높이에서 모두 같으면 높이를 안 구하고, 섞인 칸만 지형 밀도로 땅 높이를 구함.
 * 기둥의 기후는 한 번만 구하고(높이는 깊이만 바꿈), 밀도는 지형만으로 자리를 찾은 뒤 땅 표면 칸만 동굴까지 봄 */
void sampleColumnClimate(const BiomeNoise *bn, int x, int z, int64_t np[6], double *off);
int64_t columnDepth(const BiomeNoise *bn, double off, int y);
int sampleColumnBiome(const BiomeNoise *bn, const int64_t np[6], int64_t depth);
#define SBC_N 4096   /* 바이옴 기둥 (8칸 간격) */
#define SBD_N 4096   /* 밀도 기둥 (4칸 간격) */
typedef struct { int gx, gz, ok, y0; double off; int64_t np[6]; short b[42]; } SBCol;
typedef struct { int qx, qz, ok; CellP p; uint64_t has, hasF; float v[49], f[49][5]; } SBDen;   /* v 지형만(땅이 있을 칸을 찾는 데), f 동굴까지 (주 밀도, 국수 동굴 4성분) */
static SBCol sbc[SBC_N]; static SBDen sbd[SBD_N]; static uint64_t sbSeed; static int sbMc = -1, sbEd = -1;
#define JVC_N 8192
typedef struct { int x, y, z, ok, o[3]; } JVC; static JVC jvc[JVC_N];   /* 자바: 격자점 흔들림 */
static void sbCheck(void) {
    if (sbMc == G.mc && sbSeed == G.seed && sbEd == G_ED) return;
    for (int i = 0; i < SBC_N; i++) sbc[i].ok = 0; for (int i = 0; i < SBD_N; i++) sbd[i].ok = 0; sbMc = G.mc; sbSeed = G.seed; sbEd = G_ED; for (int i = 0; i < JVC_N; i++) jvc[i].ok = 0;
}
static inline SBCol *sbCol(int gx, int gz) {
    SBCol *c = &sbc[(gz & 63) * 64 + (gx & 63)];
    if (!c->ok || c->gx != gx || c->gz != gz) {
        c->gx = gx; c->gz = gz; c->ok = 1; sampleColumnClimate(&G.bn, gx * 2, gz * 2, c->np, &c->off);
        c->y0 = (int)(128.0 * (c->off + 1.0 - 83.0 / 160.0)); for (int i = 0; i < 42; i++) c->b[i] = -1;   /* y0: 깊이가 0이 되는 높이 = 땅 높이 어림 */
    }
    return c;
}
static inline int sbBiome(SBCol *c, int gy) {   /* 깊이 0보다 위는 어디나 같은 바이옴 (표의 깊이 값이 0, 0.2~, 1, 1.1뿐) */
    int64_t d = columnDepth(&G.bn, c->off, gy * 2); int i = d <= 0 || gy > 40 ? 41 : gy; if (i == 41 && d > 0) return sampleColumnBiome(&G.bn, c->np, d);
    if (c->b[i] < 0) c->b[i] = (short)sampleColumnBiome(&G.bn, c->np, d);
    return c->b[i];
}
static inline SBDen *sbDen(int qx, int qz) {
    SBDen *c = &sbd[(qz & 63) * 64 + (qx & 63)];
    if (!c->ok || c->qx != qx || c->qz != qz) { c->qx = qx; c->qz = qz; c->ok = 1; c->has = c->hasF = 0; c->p = cellParams(qx, qz); }
    return c;
}
static inline float sbVal(SBDen *c, int cy) {
    if (!(c->has >> cy & 1)) {
        int x = c->qx * 4, z = c->qz * 4, y = -64 + cy * 8;
        c->v[cy] = (float)cvSlide(sampleSlopedCheese(&TN, x, y, z, c->p.depth, c->p.factor, c->p.jagged), y); c->has |= 1ULL << cy;
    }
    return c->v[cy];
}
static inline const float *sbFull(SBDen *c, int cy) {
    if (!(c->hasF >> cy & 1)) { float o[6]; cornerDensFull(c->qx, c->qz, cy, &c->p, o); float *f = c->f[cy]; f[0] = o[0]; f[1] = o[2]; f[2] = o[3]; f[3] = o[4]; f[4] = o[5]; c->hasF |= 1ULL << cy; }
    return c->f[cy];
}
/* 4칸 기둥(qx, qz)의 16블록 가운데 mask에 든 것의 땅 맨 위 블록 y (62보다 낮으면 62) */
static void sbTop(int qx, int qz, int y0, unsigned mask, short top[16]) {
    SBDen *c[4]; for (int n = 0; n < 4; n++) c[n] = sbDen(qx + (n & 1), qz + (n >> 1));
    int cy = (y0 + 32 + 64) >> 3; if (cy < 16) cy = 16; if (cy > 46) cy = 46;
    #define SBANY(k) (sbVal(c[0], k) > 0 || sbVal(c[1], k) > 0 || sbVal(c[2], k) > 0 || sbVal(c[3], k) > 0)
    while (cy < 47 && SBANY(cy + 1)) cy++;
    for (int i = 0; i < 16; i++) top[i] = 62;
    int hi = SBANY(cy + 1);
    for (; cy >= 15 && mask; cy--) {
        int lo = SBANY(cy), nf = 0; const float *F[8];
        if (lo || hi) for (int i = 0; i < 16; i++) if (mask >> i & 1) {
            float fx = (i & 3) * .25f, fz = (i >> 2) * .25f, a[5], b[5];
            if (!nf) { nf = 1; for (int n = 0; n < 4; n++) { F[n] = sbFull(c[n], cy); F[n + 4] = sbFull(c[n], cy + 1); } }
            for (int q = 0; q < 5; q++) {
                a[q] = (F[0][q] + (F[1][q] - F[0][q]) * fx) * (1 - fz) + (F[2][q] + (F[3][q] - F[2][q]) * fx) * fz;
                b[q] = (F[4][q] + (F[5][q] - F[4][q]) * fx) * (1 - fz) + (F[6][q] + (F[7][q] - F[6][q]) * fx) * fz;
            }
            for (int k = 7; k >= 0; k--) { float t = k * .125f;
                #define SBV(q) (a[q] + (b[q] - a[q]) * t)
                if (SBV(0) <= 0) continue;
                float no = SBV(1); if (!(no >= -1000000.f && no < 0) && SBV(2) + 1.5f * fmaxf(fabsf(SBV(3)), fabsf(SBV(4))) <= 0) continue;   /* blockAt과 같은 식 */
                int y = -64 + cy * 8 + k; top[i] = (short)(y > 62 ? y : 62); mask &= ~(1u << i); break;
            }
        }
        hi = lo;
    }
}
static int bedSurfHeight(int x, int z) { sbCheck(); ensureTN(); short t[16]; int i = (z & 3) * 4 + (x & 3); sbTop(x >> 2, z >> 2, sbCol(x >> 3, z >> 3)->y0, 1u << i, t); return t[i]; }
int surf_y(int x, int z) { return bedSurfHeight(x, z); }
#ifndef SB_R
#define SB_R 24   /* 어림 땅 높이에서 위아래로 살펴볼 폭 */
#define SB_S 2    /* 살펴보는 간격 */
#endif
/* bbPick과 같은 계산. 흔들림은 8칸 격자 칸마다 한 번만 구함 */
static inline int sbPick(SBCol **c, int gx, int gz, int x, int y, int z, float jt[42][4][3], uint64_t *jh) {
    int gy = y >> 3, bc = 0, bg = gy; float fx = (x & 7) * .125f, fy = (y & 7) * .125f, fz = (z & 7) * .125f, best = 3.4e38f;
    for (int g = gy; g <= gy + 1; g++) if (!(*jh >> g & 1)) { *jh |= 1ULL << g; for (int m = 0; m < 4; m++) bedJitter((uint32_t)G.seed, gx + (m >> 1), g, gz + (m & 1), jt[g][m]); }
    for (int d = 0; d < 8; d++) {
        int n = (d >> 2) * 2 + (d & 1), g = gy + (d >> 1 & 1); const float *j = jt[g][n];
        float ex = fx - (float)(d >> 2) + j[0], ey = fy - (float)(d >> 1 & 1) + j[1], ez = fz - (float)(d & 1) + j[2], dd = ex * ex + ey * ey + ez * ez;
        if (dd < best) { best = dd; bc = n; bg = g; }
    }
    return sbBiome(c[bc], bg);
}
static void bedSurfArea(int scale, int x0, int z0, int sx, int sz, int *out) {
    sbCheck(); int o = scale == 4 ? 2 : 0, bx0 = x0 * scale + o, bz0 = z0 * scale + o, bx1 = (x0 + sx - 1) * scale + o, bz1 = (z0 + sz - 1) * scale + o;
    for (int gz = bz0 >> 3; gz <= bz1 >> 3; gz++) for (int gx = bx0 >> 3; gx <= bx1 >> 3; gx++) {
        SBCol *c[4] = { sbCol(gx, gz), sbCol(gx, gz + 1), sbCol(gx + 1, gz), sbCol(gx + 1, gz + 1) };   /* dx*2 + dz */
        int lo = c[0]->y0, mx = lo; for (int n = 1; n < 4; n++) { if (c[n]->y0 < lo) lo = c[n]->y0; if (c[n]->y0 > mx) mx = c[n]->y0; }
        int g0 = (lo - 40) >> 3, g1 = (mx >> 3) + 1; if (g0 < 7) g0 = 7; if (g1 < g0 + 1) g1 = g0 + 1;
        int b = sbBiome(c[0], g1), same = 1;
        for (int g = g1; g >= g0 && same; g--) for (int n = 0; n < 4; n++) if (sbBiome(c[n], g) != b) { same = 0; break; }
        int xa = gx * 8 > bx0 ? gx * 8 : bx0, za = gz * 8 > bz0 ? gz * 8 : bz0, xb = gx * 8 + 7 < bx1 ? gx * 8 + 7 : bx1, zb = gz * 8 + 7 < bz1 ? gz * 8 + 7 : bz1;
        if (scale == 4) { xa = ((xa - 2 + 3) & ~3) + 2; za = ((za - 2 + 3) & ~3) + 2; }
        if (same) { for (int z = za; z <= zb; z += scale) for (int x = xa; x <= xb; x += scale) out[((z - bz0) / scale) * sx + (x - bx0) / scale] = b; continue; }
        float jt[42][4][3]; uint64_t jh = 0;
        int ya = lo - SB_R > 62 ? lo - SB_R : 62, yb = mx + SB_R > 62 ? mx + SB_R : 62; if (yb > 319) yb = 319;   /* 땅이 있을 만한 높이 */
        for (int q = 0; q < 4; q++) {   /* 4칸 기둥 네 개 */
            int cx = gx * 8 + (q & 1) * 4, cz = gz * 8 + (q >> 1) * 4; unsigned need = 0; short tp[16];
            for (int z = scale == 4 ? cz + 2 : cz > za ? cz : za; z <= zb && z < cz + 4; z += scale) for (int x = scale == 4 ? cx + 2 : cx > xa ? cx : xa; x <= xb && x < cx + 4; x += scale) {
                if (x < xa || z < za) continue;
                int v = scale == 4 || yb == ya, r = v ? sbPick(c, gx, gz, x, ya, z, jt, &jh) : 0;   /* 그 사이 어느 높이든 같은 바이옴이면 땅 높이가 필요 없음 (축척 1은 16블록이 밀도를 나눠 써서 바로 구하는 쪽이 빠름) */
                for (int y = ya + SB_S; v && y < yb + SB_S; y += SB_S) if (sbPick(c, gx, gz, x, y < yb ? y : yb, z, jt, &jh) != r) v = 0;
                if (v) out[((z - bz0) / scale) * sx + (x - bx0) / scale] = r; else need |= 1u << ((z & 3) * 4 + (x & 3));
            }
            if (!need) continue;
            ensureTN(); sbTop(cx >> 2, cz >> 2, mx, need, tp);
            for (int i = 0; i < 16; i++) if (need >> i & 1) { int x = cx + (i & 3), z = cz + (i >> 2); out[((z - bz0) / scale) * sx + (x - bx0) / scale] = sbPick(c, gx, gz, x, tp[i], z, jt, &jh); }
        }
    }
}

/* 자바 (1.18부터): 규칙은 같고 격자가 4칸(가운데가 2칸 밀림), 흔들림은 voronoiAccess3D의 정수 계산. 땅 높이는 밀도 기둥(4칸)마다 모아서 구함 */
void voronoiCellAt(uint64_t sha, int a, int b, int c, int o[3]);
typedef struct { int qx, qz, ok, y0; double off; int64_t np[6]; short b[82]; } JBCol;
#define JBC_N 16384
static JBCol jbc[JBC_N]; static uint64_t jbSeed; static int jbMc = -1;
static inline JBCol *jbCol(int qx, int qz) {
    JBCol *c = &jbc[(qz & 127) * 128 + (qx & 127)];
    if (!c->ok || c->qx != qx || c->qz != qz) {
        c->qx = qx; c->qz = qz; c->ok = 1; sampleColumnClimate(&G.bn, qx, qz, c->np, &c->off);
        c->y0 = (int)(columnDepth(&G.bn, c->off, 0) * 0.0128); for (int i = 0; i < 82; i++) c->b[i] = -1;
    }
    return c;
}
static inline int jbBiome(JBCol *c, int qy) {
    int64_t d = columnDepth(&G.bn, c->off, qy); int i = d <= 0 ? 81 : qy < 0 ? 0 : qy > 80 ? 80 : qy;
    if (c->b[i] < 0) c->b[i] = (short)sampleColumnBiome(&G.bn, c->np, d);
    return c->b[i];
}
static inline const int *jvAt(int x, int y, int z) {
    uint32_t h = ((uint32_t)x * 0x9E3779B1u) ^ ((uint32_t)y * 0x85EBCA77u) ^ ((uint32_t)z * 0xC2B2AE3Du); h ^= h >> 15; JVC *c = &jvc[h & (JVC_N - 1)];
    if (!c->ok || c->x != x || c->y != y || c->z != z) { c->x = x; c->y = y; c->z = z; c->ok = 1; voronoiCellAt(G.sha, x, y, z, c->o); }
    return c->o;
}
static int jbPick(int x, int y, int z) {   /* voronoiAccess3D와 같은 계산 */
    x -= 2; y -= 2; z -= 2; int px = x >> 2, py = y >> 2, pz = z >> 2, dx = (x & 3) * 10240, dy = (y & 3) * 10240, dz = (z & 3) * 10240, bi = 0; uint64_t best = (uint64_t)-1;
    for (int i = 0; i < 8; i++) {
        int bx = i >> 2, by = i >> 1 & 1, bz = i & 1; const int *o = jvAt(px + bx, py + by, pz + bz);
        int64_t rx = o[0] + dx - 40960 * bx, ry = o[1] + dy - 40960 * by, rz = o[2] + dz - 40960 * bz; uint64_t d = (uint64_t)(rx * rx) + (uint64_t)(ry * ry) + (uint64_t)(rz * rz);
        if (d < best) { best = d; bi = i; }
    }
    return jbBiome(jbCol(px + (bi >> 2), pz + (bi & 1)), py + (bi >> 1 & 1));
}
static void jbCheck(void) { if (jbMc != G.mc || jbSeed != G.seed) { for (int i = 0; i < JBC_N; i++) jbc[i].ok = 0; jbMc = G.mc; jbSeed = G.seed; } }
static void javaSurfArea(int x0, int z0, int sx, int sz, int *out) {
    sbCheck(); jbCheck();
    int x1 = x0 + sx - 1, z1 = z0 + sz - 1;
    for (int i = 0; i < sx * sz; i++) out[i] = -1;
    for (int qz = (z0 - 2) >> 2; qz <= (z1 - 2) >> 2; qz++) for (int qx = (x0 - 2) >> 2; qx <= (x1 - 2) >> 2; qx++) {
        JBCol *c[4] = { jbCol(qx, qz), jbCol(qx + 1, qz), jbCol(qx, qz + 1), jbCol(qx + 1, qz + 1) };
        int lo = c[0]->y0, mx = lo; for (int n = 1; n < 4; n++) { if (c[n]->y0 < lo) lo = c[n]->y0; if (c[n]->y0 > mx) mx = c[n]->y0; }
        int g0 = (lo - 40) >> 2, g1 = (mx >> 2) + 2; if (g0 < 15) g0 = 15; if (g1 < g0 + 1) g1 = g0 + 1;
        int b = jbBiome(c[0], g1), same = 1;
        for (int g = g1; g >= g0 && same; g--) for (int n = 0; n < 4; n++) if (jbBiome(c[n], g) != b) { same = 0; break; }
        if (!same) continue;
        for (int z = qz * 4 + 2 > z0 ? qz * 4 + 2 : z0; z <= z1 && z < qz * 4 + 6; z++) for (int x = qx * 4 + 2 > x0 ? qx * 4 + 2 : x0; x <= x1 && x < qx * 4 + 6; x++) out[(z - z0) * sx + x - x0] = b;
    }
    for (int cz = z0 >> 2; cz <= z1 >> 2; cz++) for (int cx = x0 >> 2; cx <= x1 >> 2; cx++) {
        unsigned need = 0; short tp[16]; int *p;
        #define JBF(body) for (int i = 0; i < 16; i++) { int x = cx * 4 + (i & 3), z = cz * 4 + (i >> 2); if (x < x0 || x > x1 || z < z0 || z > z1) continue; p = &out[(z - z0) * sx + x - x0]; body }
        JBF( if (*p < 0) need |= 1u << i; )
        if (!need) continue;
        ensureTN(); sbTop(cx, cz, jbCol(cx, cz)->y0, need, tp);
        JBF( if (need >> i & 1) *p = jbPick(x, tp[i], z); )
        #undef JBF
    }
}

/* ---------- 지형 보기용 땅 높이: 물 밑바닥까지, 소수점 있는 높이 (h의 정수 부분 = 맨 위 단단한 블록 y, 62보다 작으면 물) ----------
 * 밀도가 0이 되는 자리를 칸 안에서 구해서, 블록 계단 없이 매끈하면서도 실제 땅과 같은 모양이 됨.
 * step 1은 16블록이 밀도 기둥을 나눠 쓰고 땅 표면의 동굴 입구까지 봄. step 4의 배수는 밀도 기둥 바로 위라 보간 없이 기둥 하나로 끝나고 동굴은 안 봄 */
#define RL_W 69
static float rlBuf[RL_W * RL_W];
static inline int rlStart(const SBDen *c, int up) { int cy = ((int)(128.0 * (c->p.depth + 1.5)) - 64 + up + 64) >> 3; return cy < 1 ? 1 : cy > 46 ? 46 : cy; }
static float rlPoint(int qx, int qz) {
    SBDen *c = sbDen(qx, qz); int cy = rlStart(c, 12);
    while (cy < 47 && sbVal(c, cy + 1) > 0) cy++;
    for (; cy >= 0; cy--) { float a = sbVal(c, cy); if (a > 0) { float b = sbVal(c, cy + 1); return -64 + cy * 8 + 8 * (b < 0 ? a / (a - b) : .999f); } }
    return -64;
}
static void rlCell(int qx, int qz, unsigned mask, float top[16]) {
    SBDen *c[4]; int cy = 1; for (int n = 0; n < 4; n++) { c[n] = sbDen(qx + (n & 1), qz + (n >> 1)); int t = rlStart(c[n], 40); if (t > cy) cy = t; }
    while (cy < 47 && SBANY(cy + 1)) cy++;
    for (int i = 0; i < 16; i++) top[i] = -64;
    int hi = SBANY(cy + 1);
    for (; cy >= 0 && mask; cy--) {
        int lo = SBANY(cy);
        if (lo || hi) { const float *F[8]; for (int n = 0; n < 4; n++) { F[n] = sbFull(c[n], cy); F[n + 4] = sbFull(c[n], cy + 1); }
            for (int i = 0; i < 16; i++) if (mask >> i & 1) {
                float fx = (i & 3) * .25f, fz = (i >> 2) * .25f, a[5], b[5];
                for (int q = 0; q < 5; q++) {
                    a[q] = (F[0][q] + (F[1][q] - F[0][q]) * fx) * (1 - fz) + (F[2][q] + (F[3][q] - F[2][q]) * fx) * fz;
                    b[q] = (F[4][q] + (F[5][q] - F[4][q]) * fx) * (1 - fz) + (F[6][q] + (F[7][q] - F[6][q]) * fx) * fz;
                }
                for (int k = 7; k >= 0; k--) { float t = k * .125f;
                    if (SBV(0) <= 0) continue;
                    float no = SBV(1); if (!(no >= -1000000.f && no < 0) && SBV(2) + 1.5f * fmaxf(fabsf(SBV(3)), fabsf(SBV(4))) <= 0) continue;
                    float r = a[0] > 0 && b[0] < 0 ? 8 * a[0] / (a[0] - b[0]) : k + .5f; if (!(r >= k && r < k + 1)) r = r < k ? k : k + .999f;
                    top[i] = -64 + cy * 8 + r; mask &= ~(1u << i); break;
                }
            } }
        hi = lo;
    }
}
float *relief_area(int x0, int z0, int w, int h, int step) {
    if (w * h > RL_W * RL_W || G.mc < MC_1_18 || curDim != DIM_OVERWORLD) return 0;
    sbCheck(); ensureTN();
    if (step > 1) {
        #define RLP(i, j) rlPoint((x0 + (i) * step) >> 2, (z0 + (j) * step) >> 2)
        if (!(w & 1) || !(h & 1)) { for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) rlBuf[j * w + i] = RLP(i, j); return rlBuf; }
        /* 두 칸마다 구하고, 해안(높이 62를 넘나드는 곳)과 가파른 곳만 사이 칸까지 구함. 나머지는 이어서 채움 */
        for (int j = 0; j < h; j += 2) for (int i = 0; i < w; i += 2) rlBuf[j * w + i] = RLP(i, j);
        float steep = 6 + step * .5f;
        for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
            if (!((i | j) & 1)) continue;
            int i0 = i & ~1, j0 = j & ~1, i1 = i0 + 2 < w ? i0 + 2 : i0, j1 = j0 + 2 < h ? j0 + 2 : j0; if (!(i & 1)) i1 = i0; if (!(j & 1)) j1 = j0;
            float a = rlBuf[j0 * w + i0], b = rlBuf[j0 * w + i1], c = rlBuf[j1 * w + i0], d = rlBuf[j1 * w + i1], lo = fminf(fminf(a, b), fminf(c, d)), hi = fmaxf(fmaxf(a, b), fmaxf(c, d));
            rlBuf[j * w + i] = (lo < 63.5f && hi > 60.5f) || hi - lo > steep ? RLP(i, j) : (a + b + c + d) * .25f;
        }
        return rlBuf;
    }
    int x1 = x0 + w - 1, z1 = z0 + h - 1;
    for (int qz = z0 >> 2; qz <= z1 >> 2; qz++) for (int qx = x0 >> 2; qx <= x1 >> 2; qx++) {
        unsigned mask = 0; float t[16]; for (int i = 0; i < 16; i++) { int x = qx * 4 + (i & 3), z = qz * 4 + (i >> 2); if (x >= x0 && x <= x1 && z >= z0 && z <= z1) mask |= 1u << i; }
        rlCell(qx, qz, mask, t);
        /* 원래 땅은 수면보다 높은데 동굴·협곡이 파낸 곳: 물이 차는지는 대수층이 정함. 마른 곳은 높이에 1000을 더해 알려 줌 */
        for (int i = 0; i < 16; i++) if ((mask >> i & 1) && t[i] < 62) {
            float fx = (i & 3) * .25f, fz = (i >> 2) * .25f, v[2];
            for (int k = 0; k < 2; k++) { float a = sbVal(sbDen(qx, qz), 15 + k), b = sbVal(sbDen(qx + 1, qz), 15 + k), c = sbVal(sbDen(qx, qz + 1), 15 + k), d = sbVal(sbDen(qx + 1, qz + 1), 15 + k); v[k] = (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz; }
            if (v[0] + (v[1] - v[0]) * .75f <= 0) continue;
            int x = qx * 4 + (i & 3), z = qz * 4 + (i >> 2), nc = noCarve, ba = bActive, tx = fdiv(x, 256) * 64, tz = fdiv(z, 256) * 64;
            if (ccx0 != tx - CCB || ccz0 != tz - CCB) cornerReset(tx, tz);
            noCarve = 1; bActive = 0; if (blockAt(x, 62, z) != B_WATER) t[i] += 1000; noCarve = nc; bActive = ba;
        }
        for (int i = 0; i < 16; i++) if (mask >> i & 1) rlBuf[(qz * 4 + (i >> 2) - z0) * w + qx * 4 + (i & 3) - x0] = t[i];
    }
    return rlBuf;
}

/* 물가(지상 바이옴인데 물인 칸)가 이어진 바다·강 바이옴. gen_area(64×64) → relief_area(둘레 2칸, 69×69) 바로 뒤에 부름 (두 결과가 남아 있는 버퍼를 씀).
 * 물 칸을 따라 가장 가까운 바다·강에서 번져 옴. 타일 둘레 16칸은 4칸마다 어림. 이어진 데가 없으면 255(호수) */
#define SH_W 96
static uint8_t shOut[4096];
static inline int shAqua(int b) { return b == 0 || b == 24 || (b >= 44 && b <= 50) || b == 7 || b == 10 || b == 11; }
uint8_t *shore_sea(int x0, int z0, int step) {   /* 타일 왼쪽 위 블록 좌표 */
    static uint8_t w[SH_W * SH_W], id[SH_W * SH_W]; static short qu[SH_W * SH_W]; int any = 0, n = 0;
    if (!G_ED) jbCheck();
    for (int j = 0; j < 64; j++) for (int i = 0; i < 64; i++) {
        float h = rlBuf[(j + 2) * RL_W + i + 2]; int b = areaCache[j * 64 + i], k = (j + 16) * SH_W + i + 16, wet = h < 62;
        w[k] = wet; id[k] = wet && shAqua(b) ? b : 255; if (wet && id[k] == 255) any = 1;
    }
    if (any) {
        for (int j = 0; j < SH_W; j += 4) for (int i = 0; i < SH_W; i += 4) {
            if (i >= 16 && i < 80 && j >= 16 && j < 80) continue;
            int x = x0 + (i - 16 + 2) * step, z = z0 + (j - 16 + 2) * step, b = G_ED ? sbBiome(sbCol(x >> 3, z >> 3), 40) : jbBiome(jbCol(x >> 2, z >> 2), 80), wet = rlPoint(x >> 2, z >> 2) < 62;
            for (int d = 0; d < 16; d++) { int k = (j + (d >> 2)) * SH_W + i + (d & 3); w[k] = wet; id[k] = wet && shAqua(b) ? b : 255; }
        }
        for (int k = 0; k < SH_W * SH_W; k++) if (id[k] != 255) qu[n++] = k;
        for (int h = 0; h < n; h++) { int k = qu[h], x = k % SH_W, z = k / SH_W;
            #define SHN(c, q) if ((c) && w[q] && id[q] == 255) { id[q] = id[k]; qu[n++] = q; }
            SHN(x > 0, k - 1) SHN(x < SH_W - 1, k + 1) SHN(z > 0, k - SH_W) SHN(z < SH_W - 1, k + SH_W)
        }
    }
    for (int j = 0; j < 64; j++) memcpy(shOut + j * 64, id + (j + 16) * SH_W + 16, 64);
    return shOut;
}

/* 평면도 주변 지형 1: 높이 y에서 가로로 자른 단면. out[칸] = 0 돌, 1 공기(동굴), 2 물, 3 용암. 256칸 타일 단위로 돌아서 동굴 계산을 아낌 */
void slice_area(int x0, int z0, int w, int h, int y, unsigned char *out) { if (G.mc < MC_1_18) { return; }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN();
    for (int tz = fdiv(z0, 256) * 256; tz < z0 + h; tz += 256)
    for (int tx = fdiv(x0, 256) * 256; tx < x0 + w; tx += 256) {
        if (c3x != tx || c3z != tz || c3dirty) { ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4); }
        else if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
        for (int z = tz > z0 ? tz : z0; z < tz + 256 && z < z0 + h; z++)
        for (int x = tx > x0 ? tx : x0; x < tx + 256 && x < x0 + w; x++) {
            int b = blockAt(x, y, z);
            out[(z - z0) * w + (x - x0)] = b == B_SOLID ? 0 : b == B_AIR ? 1 : b == B_WATER ? 2 : 3;
        }
    }
}
/* 평면도 주변 지형 2: 지표면 높이(WORLD_SURFACE_WG)와 물 여부. hy[칸] = 높이, wt[칸] = 1 물 */
void surf_area(int x0, int z0, int w, int h, short *hy, unsigned char *wt) { if (G.mc < MC_1_18) { return; }  /* 1.18 전 지형은 이 계산이 없음 */
    ensureTN();
    for (int tz = fdiv(z0, 256) * 256; tz < z0 + h; tz += 256)
    for (int tx = fdiv(x0, 256) * 256; tx < x0 + w; tx += 256) {
        cornerReset(tx / 4, tz / 4);
        noCarve = 1;
        for (int z = tz > z0 ? tz : z0; z < tz + 256 && z < z0 + h; z++)
        for (int x = tx > x0 ? tx : x0; x < tx + 256 && x < x0 + w; x++) {
            int a = surfaceY(x, z), y = a + 24; if (y > 319) y = 319;
            if (blockAt(x, y, z) != B_AIR) y = 319;
            while (y > -64 && blockAt(x, y, z) == B_AIR) y--;
            int k = (z - z0) * w + (x - x0);
            hy[k] = (short)(y + 1); wt[k] = blockAt(x, y, z) == B_WATER;
        }
        noCarve = 0;
    }
}
/* 자바 마을 상자용: 한 청크 안의 8x8칸. surf_area에 동굴·협곡이 판 자리와 겉 블록을 더함. wt: 0 흙·잔디 1 물 2 모래 3 돌. 2026-12-27
 * 마을 안 장식(짚더미, 나무)이 쓰는 난수 개수가 땅에 따라 달라서 필요함 */
static const uint8_t *vilCarve(int X, int Z) {
    static uint8_t cm[16 * 16 * 384 / 8]; static int vx = 1 << 30, vz; static uint64_t vs; static int vm;
    if (vx != X || vz != Z || vs != G.seed || vm != G.mc) { carve_tile_into(G.seed, G.mc, X, Z, 16, NOSLICE, cm); vx = X; vz = Z; vs = G.seed; vm = G.mc; }
    return cm;
}
#define CM(x, y, z) (cm[(((y) + 64) * 256 + ((z) - Z) * 16 + (x) - X) >> 3] >> ((x) - X & 7) & 1)
/* 한 기둥의 y -64~319: 0 공기 1 돌 4 물 7 잔디 9 흙 8 모래 16 진흙(맹그로브 늪) 21 거친 흙·회백토. 절벽 밑이나 동굴 안에 놓이는 마을 장식용 (vil_area는 맨 위 땅만 봄). 2026-12-27 */
__attribute__((export_name("vil_col"))) void vil_col(int x, int z, unsigned char *o) {
    ensureTN(); { int tx = fdiv(x, 256) * 64, tz = fdiv(z, 256) * 64; if (ccx0 != tx - CCB || ccz0 != tz - CCB) cornerReset(tx, tz); }
    int X = x & ~15, Z = z & ~15, nc = noCarve, d = jsDepth(x, z), run = 0, k = 1, cg = 0, wh = -999, bl = 0; double sn = jsNoise; const uint8_t *cm = vilCarve(X, Z); noCarve = 1; o[383] = 0; int ji = jiOn; jiOn = jpFrozen(x >> 4, z >> 4);
    double u = (x & 15) / 16.0, w = (z & 15) / 16.0; int lo = (int)floor((prelimSurf(X, Z) * (1 - u) + prelimSurf(X + 16, Z) * u) * (1 - w) + (prelimSurf(X, Z + 16) * (1 - u) + prelimSurf(X + 16, Z + 16) * u) * w) + d - 8;
    for (int y = 318; y >= -64; y--) { int b = y < -60 ? B_SOLID : jwAt(x, y, z); if (b != B_SOLID) { o[y + 64] = b == B_AIR ? 0 : 4; if (b == B_AIR) { run = 0; wh = -999; } else if (b == B_WATER && y > 59 && y < 63 && jiOn & 4 && blockAt(x, y, z) == B_SOLID) run++; else if (wh == -999) wh = y + 1; continue; }   /* 겉 두께는 공기를 만나야 다시 셈(물에서는 이어짐). 늪: 물로 바뀐 땅도 한 칸으로 셈 */
        if (jiOn & 1 && blockAt(x, y, z) != B_SOLID) { o[y + 64] = 1; cg = 0; if (wh == -999) wh = y + 1; continue; }   /* 빙산 얼음 */
        k = 1; run++; if (y >= lo && (run == 1 || run - 1 <= d || bl)) { int id = blockBiome(x, y, z); bl = id == badlands || id == eroded_badlands || id == wooded_badlands_plateau; k = jsMat(id, x, y, z, run, d, sn, wh); if (k == 9 && cg) k = jsMat(id, x, y, z, 1, d, sn, cg > 1 ? y + 1 : -999); }
        if (k == 8 && y > -60 && jwAt(x, y - 1, z) != B_SOLID) k = 1;   /* 천장이면 사암 */
        o[y + 64] = k; int g = k == 7 || cg; cg = 0;   /* 동굴이 잔디를 파내면 바로 아래 흙이 잔디가 됨 */
        if (y > -60 && CM(x, y, z)) { int a = aquiferSubstance(x, y, z, 0.0); if (a >= 0) { o[y + 64] = a ? 4 : 0; cg = g ? 1 + (a > 0) : 0; } } }
    noCarve = nc; jiOn = ji;
}
__attribute__((export_name("blk_biome"))) int blk_biome(int x, int y, int z) { return blockBiome(x, y, z); }   /* 칸 단위로 흐트러뜨린 바이옴 (나무·장식 판정) */
void vil_area(int x0, int z0, short *hy, unsigned char *wt) {
    if (G.mc < MC_1_18 || G_ED) { surf_area(x0, z0, 8, 8, hy, wt); return; }
    int X = x0 & ~15, Z = z0 & ~15; const uint8_t *cm = vilCarve(X, Z);
    surf_area(x0, z0, 8, 8, hy, wt);
    int nc = noCarve; noCarve = 1;
    for (int k = 0; k < 64; k++) { int x = x0 + (k & 7), z = z0 + (k >> 3), t = hy[k], y = t - 1; if (wt[k]) { wt[k] = 1; continue; }
        while (y > -56) { int b = blockAt(x, y, z); if (b == B_SOLID && CM(x, y, z)) { int a = aquiferSubstance(x, y, z, 0.0); b = a < 0 ? B_SOLID : a == 1 ? B_WATER : a == 2 ? B_LAVA : B_AIR; } if (b != B_AIR) { wt[k] = b == B_WATER; break; } y--; }
        hy[k] = (short)(y + 1); if (wt[k]) continue;
        int id = blockBiome(x, y, z); if (t - 1 - y > jsDepth(x, z)) wt[k] = 3; else if (id == beach || id == snowy_beach || id == desert) wt[k] = 2; else if (id == stone_shore) wt[k] = 3; }
    noCarve = nc;
}
#undef CM
/* 평면도용: 범위 안 폐광들의 조각 상자. 반환 int 배열: [폐광 수, (x, z, 조각 수, (종류, x0,y0,z0,x1,y1,z1)×n)×폐광 수] */
static int mbBuf[200000];
int *mine_boxes(int x0, int z0, int x1, int z1) {
    if (G_ED) {
        int o = 1, cnt = 0; static const int KT[4] = {2, 0, 1, 3};   /* 베드락 방·통로·교차로·계단 -> 자바 번호 */
        for (int cx = x0 >> 4; cx <= x1 >> 4; cx++) for (int cz = z0 >> 4; cz <= z1 >> 4; cz++) {
            int np = bedrockMineshaftLayout(cx, cz); if (!np) continue;
            if (o + 3 + np * 7 >= 200000) break;
            mbBuf[o++] = cx * 16; mbBuf[o++] = cz * 16; mbBuf[o++] = np; cnt++;
            for (int i = 0; i < np; i++) { BMS *p = &bms[i]; mbBuf[o++] = KT[p->kind]; mbBuf[o++] = p->x0; mbBuf[o++] = p->y0; mbBuf[o++] = p->z0; mbBuf[o++] = p->x1; mbBuf[o++] = p->y1; mbBuf[o++] = p->z1; }
        }
        mbBuf[0] = cnt; return mbBuf;
    }
    static Pos ms[256];
    int n = getMineshafts(G.mc, G.seed, x0 >> 4, z0 >> 4, x1 >> 4, z1 >> 4, ms, 256); if (n > 256) n = 256;
    int o = 1, cnt = 0;
    for (int k = 0; k < n; k++) {
        int cx = ms[k].x >> 4, cz = ms[k].z >> 4, mesa = 0;
        if (!mineshaftBiome(cx, cz, &mesa)) continue;
        int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz);
        int dy = mineshaftYOffset(np, mesa);
        if (o + 3 + np * 7 >= 200000) break;
        mbBuf[o++] = ms[k].x; mbBuf[o++] = ms[k].z; mbBuf[o++] = np; cnt++;
        for (int i = 0; i < np; i++) { Piece *p = &pieces[i];
            mbBuf[o++] = p->type; mbBuf[o++] = p->bb0.x; mbBuf[o++] = p->bb0.y + dy; mbBuf[o++] = p->bb0.z; mbBuf[o++] = p->bb1.x; mbBuf[o++] = p->bb1.y + dy; mbBuf[o++] = p->bb1.z; }
    }
    mbBuf[0] = cnt; return mbBuf;
}
/* 평면도용: 구조물 조각 목록. 줄마다 P|이름|x0|y0|z0|x1|y1|z1|회전|종류|원점x|원점y|원점z */
char *pieces_struct(int st, int x, int z) {
    lootLen = 0; lootBuf[0] = 0;
    if (G_ED) {   /* 베드락 평면도: 엔드 유적·네더 요새·엔드 도시 (베드락 조각 배치) */
        char line[200];
        if (st == Stronghold) {
            static const char *NM[] = {"SHS", "SHPH", "SHLT", "SHRT", "SHRC", "SHSSD", "SHSD", "SH5C", "SHCC", "SHLi", "SHPR", "SHFC"};
            int n = bedrockStrongholdLayout(x >> 4, z >> 4);
            for (int i = 0; i < n; i++) { BSH *q = &bsh[i]; snprintf(line, sizeof line, "P|%s|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d\n", NM[q->kind], q->x0, q->y0, q->z0, q->x1, q->y1, q->z1, q->o, q->kind, q->x0, q->y0, q->z0, q->kind == BSH_RCROSS ? q->open[0] : 0); lootPut(line); }
            return lootBuf;
        }
        if (st == Fortress) {
            static const char *NM[] = {"NeStart", "NeBS", "NeBCr", "NeRC", "NeSR", "NeMT", "NeCE", "NeBEF", "NeSC", "NeSCSC", "NeSCRT", "NeSCLT", "NeCCS", "NeCTB", "NeCSR"};
            int n = bedrockFortressLayout(floorDiv(x >> 4, 30), floorDiv(z >> 4, 30));
            for (int i = 0; i < n; i++) { BNB *q = &bnb[i]; snprintf(line, sizeof line, "P|%s|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d\n", NM[q->kind], q->x0, q->y0, q->z0, q->x1, q->y1, q->z1, q->o, q->kind, q->x0, q->y0, q->z0, q->kind == NB_FILLER ? 0 : q->ch); lootPut(line); }
            return lootBuf;
        }
        if (st == End_City) {
            int cy, ship, sx, sy, sz, cx = x >> 4, cz = z >> 4;
            if (!bedrockEndCity(floorDiv(cx, 20), floorDiv(cz, 20), cx, cz, &cy, &ship, &sx, &sy, &sz)) return lootBuf;
            for (int i = 0; i < ecN; i++) {
                ECP q = ecPcs[i].p; int B[6]; ecBox(i, B); int x0 = B[0], z0 = B[2], x1 = B[3], ey = B[4] - B[1], z1 = B[5];
                snprintf(line, sizeof line, "P|%s|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d\n", ecPcs[i].name, x0, q.y, z0, x1, q.y + ey, z1, q.rot, 0, q.x, q.y, q.z); lootPut(line);
            }
            return lootBuf;
        }
        return lootBuf;
    }
    int biome = getBiomeAt(&G, 4, x >> 2, 320 >> 2, z >> 2);
    if (curDim == 0) biome = structBiome(st, x, z);
    StructureSaltConfig ssc; if (!getStructureSaltConfig(st, G.mc, biome, &ssc)) return lootBuf;
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, st, G.mc, G.seed, x, z, biome);
    int n = getStructurePieces(lootPieces, 1100, st, ssc, &sv, G.mc, G.seed, x, z);
    if (st == Stronghold && n > 0) {   /* 1.18+: 다 만든 뒤 해수면 아래로 내림 (moveBelowSeaLevel, 같은 난수 이어 씀) */
        int mn = 1 << 30, mx = -(1 << 30);
        for (int i = 0; i < n; i++) { if (lootPieces[i].bb0.y < mn) mn = lootPieces[i].bb0.y; if (lootPieces[i].bb1.y > mx) mx = lootPieces[i].bb1.y; }
        uint64_t r = g_strongholdRng; int k = (mx - mn + 1) + (G.mc >= MC_1_18 ? -64 : 0) + 1, lim = 63 - 10;
        if (k < lim) k += nextInt(&r, lim - k);
        int dy = k - mx;
        for (int i = 0; i < n; i++) { lootPieces[i].bb0.y += dy; lootPieces[i].bb1.y += dy; lootPieces[i].pos.y += dy; }
    }
    if (st == Fortress && n > 0) {   /* 네더 요새: 다 만든 뒤 48~70 사이로 옮김 (moveInsideHeights, 같은 난수 이어 씀) */
        int mn = 1 << 30, mx = -(1 << 30);
        for (int i = 0; i < n; i++) { if (lootPieces[i].bb0.y < mn) mn = lootPieces[i].bb0.y; if (lootPieces[i].bb1.y > mx) mx = lootPieces[i].bb1.y; }
        uint64_t r = g_fortressRng; int span = mx - mn + 1, i2 = 70 - 48 + 1 - span, j = i2 > 1 ? 48 + nextInt(&r, i2) : 48, dy = j - mn;
        for (int i = 0; i < n; i++) { lootPieces[i].bb0.y += dy; lootPieces[i].bb1.y += dy; lootPieces[i].pos.y += dy; }
    }
    char line[200];
    for (int i = 0; i < n; i++) { Piece *p = &lootPieces[i];
        snprintf(line, sizeof line, "P|%s|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d\n", p->name ? p->name : "?", p->bb0.x, p->bb0.y, p->bb0.z, p->bb1.x, p->bb1.y, p->bb1.z, p->rot, p->type, p->pos.x, p->pos.y, p->pos.z);
        lootPut(line); }
    return lootBuf;
}
char *dbg_sh(int x, int z, int bound) {
    static char b[600]; int o = 0;
    int np = getStrongholdPieces(lootPieces, 1100, G.mc, G.seed, x >> 4, z >> 4);
    int mn = 1 << 30, mx = -(1 << 30);
    for (int i = 0; i < np; i++) { if (lootPieces[i].bb0.y < mn) mn = lootPieces[i].bb0.y; if (lootPieces[i].bb1.y > mx) mx = lootPieces[i].bb1.y; }
    o += snprintf(b + o, sizeof b - o, "n %d mn %d mx %d |", np, mn, mx);
    uint64_t r = g_strongholdRng; for (int i = 0; i < 12; i++) o += snprintf(b + o, sizeof b - o, " %d", nextInt(&r, bound));
    return b;
}

/* ================= 폐허가 된 차원문 틀 (1.16.x) =================
 * 1.16 지형(동굴 빼고 소음만)으로 높이를 정하고, 설계도·회전·대칭·높이로 틀 흑요석이 우는 흑요석으로 바뀌는지까지 계산.
 * 게임 코드: RuinedPortalFeature.Start.generatePieces / findSuitableY, BlockAgeProcessor(흑요석 15%), Mth.getSeed */
#include "rp_tables.h"
static SurfaceNoise RPsn; static uint64_t RPsnSeed = 0; static int RPsnOK = 0;
static float RP_BW[25];
static void rpInitNoise(void) {
    if (RPsnOK && RPsnSeed == G.seed) return;
    initSurfaceNoise(&RPsn, DIM_OVERWORLD, G.seed); RPsnSeed = G.seed; RPsnOK = 1;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) RP_BW[i + 2 + (j + 2) * 5] = 10.0f / (float)sqrt((double)((float)(i * i + j * j) + 0.2f));
}
static double rpLerp(double t, double a, double b) { return a + t * (b - a); }
static double rpCLerp(double a, double b, double t) { return t < 0 ? a : t > 1 ? b : rpLerp(t, a, b); }
/* 소음 기둥 캐시 (칸 4×4 단위) */
#define RPC 64
static int rpcX[RPC], rpcZ[RPC], rpcOK[RPC]; static uint64_t rpcSeed[RPC]; static double rpcV[RPC][33];
static const double *rpColumn(int cx, int cz) {
    unsigned h = ((unsigned)cx * 73856093u ^ (unsigned)cz * 19349663u) % RPC;
    if (rpcOK[h] && rpcX[h] == cx && rpcZ[h] == cz && rpcSeed[h] == G.seed) return rpcV[h];
    float sS = 0, sD = 0, sW = 0, d0, s0; double dd, ss;
    getBiomeDepthAndScale(getBiomeAt(&G, 4, cx, 0, cz), &dd, &ss, 0); d0 = (float)dd;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
        getBiomeDepthAndScale(getBiomeAt(&G, 4, cx + i, 0, cz + j), &dd, &ss, 0);
        float d = (float)dd, s = (float)ss, f = d > d0 ? 0.5f : 1.0f;
        float w = f * RP_BW[i + 2 + (j + 2) * 5] / (d + 2.0f);
        sS += s * w; sD += d * w; sW += w;
    }
    float fD = sD / sW, fS = sS / sW;
    double dep = (double)(fD * 0.5f - 0.125f) * 0.265625, sc = 96.0 / (double)(fS * 0.9f + 0.1f);
    double rv = sampleOctaveAmp(&RPsn.octdepth, cx * 200, 10.0, cz * 200, 1.0, 0.0, 1);
    double r5 = rv < 0 ? -rv * 0.3 : rv, r6 = r5 * 24.575625 - 2.0;
    double rd = r6 < 0 ? r6 * 0.009486607142857142 : (r6 < 1 ? r6 : 1.0) * 0.006640625;
    for (int y = 0; y <= 32; y++) {
        double n = sampleSurfaceNoise(&RPsn, cx, y, cz);
        double a = 1.0 - y * 2.0 / 32 + rd, b = a * 1.0 + -0.46875, c = (b + dep) * sc;
        n += c > 0 ? c * 4.0 : c;
        n = rpCLerp(-10.0, n, (32 - y - 0.0) / 3.0);
        rpcV[h][y] = n;
    }
    rpcX[h] = cx; rpcZ[h] = cz; rpcSeed[h] = G.seed; rpcOK[h] = 1;
    return rpcV[h];
}
/* 블록 기둥: 0 공기, 1 물, 2 돌 (y 0..255) */
static void rpBlockCol(int x, int z, unsigned char out[256]) {
    int cx = x >> 2, cz = z >> 2; double fx = (x & 3) / 4.0, fz = (z & 3) / 4.0;
    const double *c00 = rpColumn(cx, cz); double a00[33]; memcpy(a00, c00, sizeof a00);
    const double *c01 = rpColumn(cx, cz + 1); double a01[33]; memcpy(a01, c01, sizeof a01);
    const double *c10 = rpColumn(cx + 1, cz); double a10[33]; memcpy(a10, c10, sizeof a10);
    const double *c11 = rpColumn(cx + 1, cz + 1); double a11[33]; memcpy(a11, c11, sizeof a11);
    for (int cy = 31; cy >= 0; cy--) for (int k = 7; k >= 0; k--) {
        double t = k / 8.0;
        double v = rpLerp(fz, rpLerp(fx, rpLerp(t, a00[cy], a00[cy + 1]), rpLerp(t, a10[cy], a10[cy + 1])),
                              rpLerp(fx, rpLerp(t, a01[cy], a01[cy + 1]), rpLerp(t, a11[cy], a11[cy + 1])));
        int y = cy * 8 + k; out[y] = v > 0 ? 2 : y < 63 ? 1 : 0;
    }
}
static int rpBaseHeight(int x, int z, int oceanFloor) {
    unsigned char c[256]; rpBlockCol(x, z, c);
    for (int y = 255; y >= 0; y--) if (oceanFloor ? c[y] == 2 : c[y] != 0) return y + 1;
    return 0;
}
static uint64_t rpJ; static void rpJSet(int64_t s) { rpJ = ((uint64_t)s ^ 0x5DEECE66DULL) & ((1ULL << 48) - 1); }
static int rpJNext(int bits) { rpJ = (rpJ * 0x5DEECE66DULL + 0xBULL) & ((1ULL << 48) - 1); return (int)(int64_t)(rpJ >> (48 - bits)); }
static float rpJFloat(void) { return rpJNext(24) / (float)(1 << 24); }
static int64_t rpGetSeed(int x, int y, int z) {
    int64_t l = (int64_t)(int32_t)((uint32_t)x * 3129871u) ^ (int64_t)z * 116129781LL ^ (int64_t)y;
    l = (int64_t)((uint64_t)l * (uint64_t)l * 42317861ULL + (uint64_t)l * 11ULL); return l >> 16;
}
static void rpTransform(int x, int z, int mir, int rot, int px, int pz, int *ox, int *oz) {
    if (mir) x = -x;
    switch (rot) { case 2: *ox = px + px - x; *oz = pz + pz - z; return; case 3: *ox = px - pz + z; *oz = px + pz - x; return;
                   case 1: *ox = px + pz - z; *oz = pz - px + x; return; default: *ox = x; *oz = z; }
}
/* 결과 outBuf[100..]: 0 y, 1 놓인 방식(0 지표 1 땅속 2 산속 3 반쯤 묻힘 4 물 밑), 2 설계도(0..12), 3 틀 흑요석 필요(최소), 4 그 틀의 우는 흑요석 수,
   5 틀에 있는 흑요석(멀쩡한) 수, 6 회전, 7 대칭, 8..11 고른 틀 (z0,z1,y0,y1 설계도 기준), 12 바다 여부, 13 더 없어질 수도 있는 칸 수. 반환: 필요한 흑요석 수, 틀이 없으면 99, 지원 안 하면 -1 */
/* 1.18 이후: 동굴 카버 없이 소음 지형(대수층·소음 동굴 포함) 블록. 0 공기 1 물·용암 2 단단함 */
static int rp18Block(int x, int y, int z) {
    int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256;
    if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    int ba = bActive; bActive = 0; noCarve = 1; int b = blockAt(x, y, z); noCarve = 0; bActive = ba;
    return b == B_SOLID ? 2 : b == B_AIR ? 0 : 1;
}
static int rp18Base(int x, int z, int ocean) {
    int y0 = surfaceY(x, z) + 48, y = y0; if (y > 319) y = 319;
    if (rp18Block(x, y, z) != 0) y = 319;
    while (y > -64) { int b = rp18Block(x, y, z); if (ocean ? b == 2 : b != 0) break; y--; }
    return y + 1;
}
static int rpNew(void) { return G.mc >= MC_1_18; }
static int rpBaseAny(int x, int z, int ocean) { return rpNew() ? rp18Base(x, z, ocean) : rpBaseHeight(x, z, ocean); }
static int rpFrameBest(const int *T, signed char good[24][24], signed char risk[24][24], int ngood) {
    int fz0 = T[4], fz1 = T[5], fy0 = T[6], fy1 = T[7];
    /* 설계도 틀 안에서 가장 적게 채워도 되는 틀 (안쪽 최소 2×3) */
    int best = 999, bc = 0, br = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (int a0 = fz0; a0 <= fz1; a0++) for (int a1 = a0 + 3; a1 <= fz1; a1++)
    for (int c0 = fy0; c0 <= fy1; c0++) for (int c1 = c0 + 4; c1 <= fy1; c1++) {
        int need = 0, cry = 0, rk = 0;
        for (int zz = a0; zz <= a1; zz++) for (int yy = c0; yy <= c1; yy++) {
            int edgeZ = (zz == a0 || zz == a1), edgeY = (yy == c0 || yy == c1);
            if (!(edgeZ || edgeY) || (edgeZ && edgeY)) continue;
            if (good[yy][zz] != 1) need++; else if (risk[yy][zz]) rk++; if (good[yy][zz] == 2) cry++;
        }
        if (need < best || (need == best && rk < br)) { best = need; bc = cry; br = rk; b0 = a0; b1 = a1; b2 = c0; b3 = c1; }
    }
    outBuf[103] = best; outBuf[104] = bc; outBuf[105] = ngood; outBuf[108] = b0; outBuf[109] = b1; outBuf[110] = b2; outBuf[111] = b3; outBuf[113] = br;
    return best;
}
int rp_frame(int px, int pz);
#include "java_portal.h"
int rp_frame(int px, int pz) {
    if (!((G.mc >= MC_1_16_1 && G.mc < MC_1_17) || G.mc >= MC_1_18)) return -1;
    if (rpNew()) ensureTN(); else rpInitNoise();
    int biome = rpNew() ? jpTypeOv >= 0 ? jpTypeOv : jpNew() ? javaPortal(px, pz) : getBiomeAt(&G, 4, px >> 2, surfaceY(px, pz) >> 2, pz >> 2) : getBiomeAt(&G, 4, (px >> 2) + 2, 0, (pz >> 2) + 2);
    if (biome < 0) return -1;
    StructureVariant sv; if (!getVariant(&sv, Ruined_Portal, G.mc, G.seed, px, pz, biome)) return -1;
    uint64_t rng = chunkGenerateRnd(G.seed, px >> 4, pz >> 4);
    int vp = 0, tp = sv.biome;   /* 0 지표 1 땅속 2 산속 3 반쯤 묻힘 4 물 밑 */
    if (tp == desert) vp = 3;
    else if (tp == jungle) { if (G.mc <= MC_26_2) nextFloat(&rng); vp = 0; }
    else if (tp == swamp || tp == ocean) vp = 4;
    else { int b = nextFloat(&rng) < 0.5f; vp = b ? (tp == mountains ? 2 : 1) : 0; if (!b && G.mc <= MC_26_2) nextFloat(&rng); }
    int giant = nextFloat(&rng) < 0.05f; int t = giant ? 10 + nextInt(&rng, 3) : nextInt(&rng, 10);
    int rot = nextInt(&rng, 4); int mir = !(nextFloat(&rng) < 0.5f);
    const int *T = RP_T[t]; int sx = T[0], sy = T[1], sz = T[2];
    int pvx = sx / 2, pvz = sz / 2;
    int rsx = (rot & 1) ? sz : sx, rsz = (rot & 1) ? sx : sz, i9 = rsx - 1, i11 = rsz - 1;
    int x0, z0, x1, z1;
    switch (rot) {
    case 0: x0 = 0; z0 = 0; x1 = i9; z1 = i11; break;
    case 2: x0 = 2 * pvx - i9; z0 = 2 * pvz - i11; x1 = 2 * pvx; z1 = 2 * pvz; break;
    case 3: x0 = pvx - pvz; z0 = pvx + pvz - i11; x1 = pvx - pvz + i9; z1 = pvx + pvz; break;
    default: x0 = pvx + pvz - i9; z0 = pvz - pvx; x1 = pvx + pvz; z1 = pvz - pvx + i11; break;
    }
    if (mir) { int dx = 0, dz = 0; if (rot == 1) dz = -i11; else if (rot == 3) dz = i11; else if (rot == 2) dx = i9; else dx = -i9; x0 += dx; x1 += dx; z0 += dz; z1 += dz; }
    x0 += px; x1 += px; z0 += pz; z1 += pz;
    int ccx = x0 + (x1 - x0 + 1) / 2, ccz = z0 + (z1 - z0 + 1) / 2;
    int surf = rpBaseAny(ccx, ccz, vp == 4) - 1, minY = rpNew() ? -49 : 15;
    int y;
    if (vp == 2) { int top = surf - sy; y = 70 < top ? 70 + nextInt(&rng, top - 70 + 1) : top; }
    else if (vp == 1) { int top = surf - sy; y = minY < top ? minY + nextInt(&rng, top - minY + 1) : top; }
    else if (vp == 3) y = surf - sy + 2 + nextInt(&rng, 7);
    else y = surf;
    { int cxs[4] = {x0, x1, x0, x1}, czs[4] = {z0, z0, z1, z1};
      if (rpNew()) {
        for (; y > minY; y--) { int n = 0; for (int k = 0; k < 4; k++) { int b = rp18Block(cxs[k], y, czs[k]); if (vp == 4 ? b == 2 : b != 0) { if (++n == 3) break; } } if (n >= 3) break; }
      } else {
        static unsigned char cols[4][256];
        for (int k = 0; k < 4; k++) rpBlockCol(cxs[k], czs[k], cols[k]);
        for (; y > 15; y--) { int n = 0; for (int k = 0; k < 4; k++) { int b = y < 256 && y >= 0 ? cols[k][y] : 0; if (vp == 4 ? b == 2 : b != 0) n++; } if (n >= 3) break; }
      } }
    /* 틀 */
    for (int i = 0; i < 16; i++) outBuf[100 + i] = 0;
    outBuf[100] = y; outBuf[101] = vp; outBuf[102] = t; outBuf[106] = rot; outBuf[107] = mir; outBuf[112] = (tp == ocean);
    if (T[3] < 0) { outBuf[103] = 99; return 99; }
    int fx = T[3];
    signed char good[24][24]; memset(good, 0, sizeof good);   /* [y][z] 1 흑요석, 2 우는 흑요석 */
    int ngood = 0;
    for (int k = RP_N[t][0]; k < RP_N[t][1]; k++) {
        int ty = RP_P[k][0], tz = RP_P[k][1], wx, wz; rpTransform(fx, tz, mir, rot, pvx, pvz, &wx, &wz);
        wx += px; wz += pz; int wy = y + ty;
        rpJSet(rpGetSeed(wx, wy, wz)); int cry = rpJFloat() < 0.15f;
        good[ty][tz] = cry ? 2 : 1; if (!cry) ngood++;
    }
    /* 땅 위·물 밑 차원문: 기둥 맨 위(높이 3 이하)의 우는 흑요석은 게임이 네더랙으로 덮을 수 있고, 그러면 바로 밑부터 50%씩
       네더랙·마그마로 바뀜. 실제로 덮이는지는 장식 난수라 "없어질 수 있는 칸"으로 따로 셈 (1.16.1·26.3 월드 대조) */
    signed char risk[24][24]; memset(risk, 0, sizeof risk);
    if (vp == 0 || vp == 4) for (int zz = 0; zz < 16; zz++) {
        int ty = RP_TOPO[t][zz]; if (ty < 0 || good[ty][zz] != 2) continue;
        for (int k = ty - 1; k >= 0 && k >= ty - 9; k--) risk[k][zz] = 1;   /* 네더랙이 그 기둥에 떨어질지는 장식 난수라 "없어질 수 있음"으로 */
    }
    return rpFrameBest(T, good, risk, ngood);
}
#include "java_chests.h"
/* 확인용: (x,z) 블록 기둥의 1.16 지표 높이 (WORLD_SURFACE_WG) */
int rp_height(int x, int z) { if (rpNew()) { ensureTN(); return rp18Base(x, z, 0); } if (G.mc < MC_1_16_1 || G.mc >= MC_1_17) return -1; rpInitNoise(); return rpBaseHeight(x, z, 0); }
/* 고른 버전에 그 바이옴이 생기는지 */
int biome_ok(int id) { return isOverworld(G_MCV, id); }
int dbg_endtop(int x, int z) { return edEndTop(G.seed, x, z); }
int dbg_endempty(int cx, int cz) { return edChunkEmpty(G.seed, cx, cz); }

/* ===== 베드락 요새 조각 (시험) ===== */
extern int (*g_fortNextIntHook)(int n);
static BMT fB;
static int fHook(int n) { return (int)(bmtNext(&fB) % (uint32_t)n); }
static int fOut[256];
int *fort_ptr(void) { return fOut; }
/* sm: 0 폐광식 a=n>>1 xor, 1 던전식 (a|1) 덧셈 xor, 2 지역 난수 이어서, 3 청크 xor (a|1); pre: 앞에서 버릴 개수. 반환: 스포너 수 (x,z,y) */
int bedrock_fort_test(int rx, int rz, int sm, int pre) {
    Pos p; if (!getStructurePos(Fortress, G.mc, G.seed, rx, rz, &p)) return -1;
    int cx = p.x >> 4, cz = p.z >> 4;
    BMT m; bmtSeed(&m, (uint32_t)G.seed); uint32_t r0 = bmtNext(&m), r1 = bmtNext(&m);
    if (sm == 0) bmtSeed(&fB, (uint32_t)(((uint64_t)(r0 >> 1) * (uint64_t)(int64_t)cx) ^ ((uint64_t)(r1 >> 1) * (uint64_t)(int64_t)cz) ^ G.seed));
    else if (sm == 1) bmtSeed(&fB, (uint32_t)(((uint64_t)((r0 >> 1) | 1) * (uint64_t)(int64_t)cx + (uint64_t)((r1 >> 1) | 1) * (uint64_t)(int64_t)cz) ^ G.seed));
    else if (sm == 3) bmtSeed(&fB, (uint32_t)(((uint64_t)((r0 >> 1) | 1) * (uint64_t)(int64_t)cx) ^ ((uint64_t)((r1 >> 1) | 1) * (uint64_t)(int64_t)cz) ^ G.seed));
    else { bmtSeed(&fB, (uint32_t)((uint64_t)rx * 341873128712ULL + (uint64_t)rz * 132897987541ULL + G.seed + 30084232u)); for (int k = 0; k < 4; k++) bmtNext(&fB); }
    for (int k = 0; k < pre; k++) bmtNext(&fB);
    g_fortNextIntHook = fHook;
    int np = getFortressPieces(pieces, 1024, G.mc, G.seed, cx, cz);
    g_fortNextIntHook = 0;
    int n = 0;
    for (int i = 0; i < np && n < 80; i++) if (pieces[i].type == BRIDGE_SPAWNER) {
        int x = 3, z = 5; rotPos(pieces[i].bb0, pieces[i].bb1, &x, &z, pieces[i].rot);
        fOut[n * 3] = x; fOut[n * 3 + 1] = z; fOut[n * 3 + 2] = pieces[i].bb0.y + 5; n++;
    }
    return n;
}
/* ===== 베드락 폐광 조각 (시험) ===== */
extern int (*g_msNextIntHook)(int n);
int getMineshaftPiecesRaw(Piece *list, int n, int mc, int chunkX, int chunkZ);
static BMT msB;
static int msBoolMode = 0;   /* 시험: 0 나머지, 1 맨 위 비트, 2 소수<0.5 */
void set_msbool(int m) { msBoolMode = m; }
static int msHookMT(int n) {
    uint32_t r = bmtNext(&msB);
    if (n == 2 && msBoolMode == 1) return (int)(r >> 31);
    if (n == 2 && msBoolMode == 2) return (r * 2.3283064365386963e-10f) < 0.5f;
    if (msBoolMode == 3) return (int)((uint64_t)r * (uint32_t)n >> 32);
    return (int)(r % (uint32_t)n);
}
static Piece msPieces[1024];
static int msMode = 0;
void set_msmode(int m) { msMode = m; }
/* 반환: 조각 수, outBuf: 조각마다 (x0,y0,z0,x1,y1,z1,type|spider<<8) */
static int msOut[1024 * 7];
int *ms_ptr(void) { return msOut; }
int bedrock_ms_pieces(int cx, int cz) {
    BMT m; bmtSeed(&m, (uint32_t)G.seed);
    uint32_t a = bmtNext(&m) >> 1, b = bmtNext(&m) >> 1;
    bmtSeed(&msB, (uint32_t)(((uint64_t)a * (uint64_t)(int64_t)cx) ^ ((uint64_t)b * (uint64_t)(int64_t)cz) ^ G.seed));
    bmtNext(&msB); float f = bmtFloat(&msB); int r80 = bmtInt(&msB, 80); (void)f; (void)r80;
    for (int k = 0; k < msMode; k++) bmtNext(&msB);
    g_msNextIntHook = msHookMT;
    int np = getMineshaftPiecesRaw(msPieces, 1024, G.mc, cx, cz);
    g_msNextIntHook = 0;
    for (int i = 0; i < np; i++) { Piece *p = &msPieces[i]; int *o = &msOut[i * 7];
        o[0] = p->bb0.x; o[1] = p->bb0.y; o[2] = p->bb0.z; o[3] = p->bb1.x; o[4] = p->bb1.y; o[5] = p->bb1.z; o[6] = p->type | ((p->additionalData >> 1 & 1) << 8) | (p->depth << 16) | (i << 24); }
    return np;
}

/* 오버월드의 폐허가 된 차원문 (베드락). 청크 난수 순서는 네더와 같음: 땅속(<0.5), 회전, 뒤집기, 거대, 모양, [높이], 네더랙 폭.
 *  종류는 청크 가운데(+8,+8) 바이옴: 바다 / 사막 / 그 밖. 높이 난수는 땅속과 사막만 씀
 *  땅속: -49 + 난수 % (지면 - 높이크기 + 49), 사막 땅 위: 지면 - 높이크기 + 1 + 난수 % 6, 나머지: 지면. 그 뒤 네 귀 중 세 곳의 아래가 땅(바다가 아니면 물도)일 때까지 내려감
 *  네더랙: 땅속·사막은 min(높이, 지면), 나머지는 지면과의 차 3 이내. 나머지는 3x3 청크 밖을 못 읽고, 끝에 난수 1개를 더 씀
 *  월드 3개(시드 3개) 144개 대조 */
static const uint8_t BOP_H[13] = { 10,12,9,9,10,7,7,9,8,8, 17,16,16 };
/* 마을 건물이 먼저 지어진 자리: [x, z, 맨 위 단단한 칸, 건물 조각의 맨 위]. 땅이 조각보다 높지 않으면 건물 지붕이 땅 높이가 됨 */
static const int *bopV; static int bopVn;
void bed_oportal_roof(const int *v, int n) { bopV = v; bopVn = n; }
static int bopRoof(int x, int z, int t) { for (int i = 0; i < bopVn; i++) if (bopV[i * 4] == x && bopV[i * 4 + 1] == z && t <= bopV[i * 4 + 3]) t = bopV[i * 4 + 2]; return t; }
static int bopTop(int x, int z, int ocean) {   /* 맨 위 단단한 칸(바다가 아니면 물 포함) */
    int y = wg_height(x, z) - 1; noCarve = 0; if (bActive) y += 24;   /* 마을이 돋운 땅 */
    for (; y > -64; y--) { int b = blockAt(x, y, z); if (ocean ? b == B_SOLID : b != B_AIR) break; }
    return bopVn ? bopRoof(x, z, y) : y;
}
static void bopTile(int x, int z);
/* 베드락 사막 우물의 높이. 동굴이 판 뒤의 맨 위가 물 밖의 모래이고, 그 아래 5x5칸에 두 칸 깊이로 빈 곳이 없을 때만. 없으면 -99 (26.71 월드 8개, 우물 자리 976곳으로 확인) */
static int bedWellY(int x, int z) {
    ensureTN(); int h = wg_height(x, z) - 1, nc = noCarve, ba = bActive, cb = g_carveBedrock, ok; bActive = 0; g_carveBedrock = 1; bopTile(x, z); noCarve = 0;
    int t = joTop(x, z, 1); ok = blockAt(x, t, z) == B_SOLID && h - t <= jsDepth(x, z) && biome_at(x, z, t) == desert;
    for (int a = -2; a <= 2 && ok; a++) for (int b = -2; b <= 2 && ok; b++) ok = blockAt(x + a, t - 1, z + b) != B_AIR || blockAt(x + a, t - 2, z + b) != B_AIR;
    noCarve = nc; bActive = ba; g_carveBedrock = cb; return ok ? t : -99;
}
static void bopTile(int x, int z) { ensureCarve3D(floorDiv(x, 256) * 256, floorDiv(z, 256) * 256); cornerReset(floorDiv(x, 256) * 64, floorDiv(z, 256) * 64); }
/* 바다 바닥(물을 뺀 맨 위 단단한 칸 + 1). carve 0이면 동굴이 파낸 곳을 무시 */
int floor_at(int x, int z, int carve) {
    ensureTN(); int nc = noCarve, ba = bActive, cb = g_carveBedrock; bActive = 0; g_carveBedrock = 1; if (carve) bopTile(x, z);
    int y = wg_height(x, z) - 1; noCarve = !carve; while (y > -64 && blockAt(x, y, z) != B_SOLID) y--;
    noCarve = nc; bActive = ba; g_carveBedrock = cb; return y + 1;
}
#include "bedportal.h"
/* 자연 블록 가운데 난수를 쓰는 것은 돌뿐이라 겉흙과 심층암을 어림으로 가려냄 (월드 3개에서 센 값)
 *  월드 5개의 기둥 1,500개: 바다 바닥은 1칸(언 바다 0칸), 그 밖은 대개 3~4칸, 사막·해변은 사암까지 20칸쯤, 돌 해안·눈 비탈은 0칸. 심층암은 y 0 이하 모두, 1~7은 섞임(아래일수록 많음) */
static uint8_t bopK[18][18][20], bopD[18][18][20]; static signed char bopLim[18][18];   /* 바탕 종류, 겉에서 몇 번째 칸인지(없으면 255), 겉흙 두께 */
static void bopColumn(int a, int c, int x, int z, int y0, int n) {
    int tp = wg_height(x, z) - 1; noCarve = 1; while (tp > -60 && blockAt(x, tp, z) != B_SOLID) tp--;
    memset(bopD[a][c], 255, sizeof bopD[a][c]); bopLim[a][c] = 0;
    if (y0 + n > tp - 20) {
        int bi = getBiomeAt(&G, 4, x >> 2, tp >> 2, z >> 2), wet = blockAt(x, tp + 1, z) == B_WATER, lim = 3, d = 0;
        if (bi == stony_shore || bi == stony_peaks || bi == jagged_peaks || bi == snowy_slopes || bi == frozen_ocean || bi == deep_frozen_ocean) lim = 0;
        else if (isOceanic(bi)) lim = wet;
        else if (bi == desert || bi == beach || bi == snowy_beach) lim = wet ? 6 : 20;
        else if (bi == badlands || bi == eroded_badlands || bi == wooded_badlands) lim = 15;
        bopLim[a][c] = (signed char)lim;
        for (int y = tp; y >= tp - 45 && y >= -63 && y >= y0; y--) { int b = blockAt(x, y, z); if (b == B_SOLID) { d++; if (y < y0 + n) bopD[a][c][y - y0] = (uint8_t)d; } }
    }
    noCarve = 0;
    for (int q = 0; q < n; q++) { int b = blockAt(x, y0 + q, z); bopK[a][c][q] = b == B_AIR ? BPK_AIR : b == B_LAVA ? BPK_L : b != B_SOLID ? BPK_NO : BPK_F; }
}
/* dl, dy: 겉흙 두께와 심층암 경계를 바꿔 보는 값 */
static int bopCell(int a, int c, int q, int y, int dl, int dy) {
    int k = bopK[a][c][q]; if (k != BPK_F) return k; if (y < 5 + dy) return BPK_NO;
    int lim = bopLim[a][c]; if (lim > 0) { lim += lim > 10 ? dl * 5 : dl; if (lim < 1) lim = 1; } return bopD[a][c][q] <= lim ? BPK_NO : BPK_F;
}
#ifndef BP_MG
#define BP_MG .05f    /* 퍼진 네더랙이 바로 마그마가 되는 비율 */
#endif
int bed_oportal(int px, int pz) {
    static const double J[14] = { 1, 1, 1, 1, 1, 1, 1, .9, .9, .8, .7, .6, .4, .2 };
    int cx = px >> 4, cz = pz >> 4, X = cx * 16, Z = cz * 16, *o = outBuf;
    ensureTN(); int nc = noCarve, ba = bActive, cb = g_carveBedrock; g_carveBedrock = 1;   /* 마을 옆이면 부르기 전에 beard_set으로 마을 땅 다듬기를 넣어 둠 */
    int bio = getBiomeAt(&G, 4, (X + 8) >> 2, surfaceY(X + 8, Z + 8) >> 2, (Z + 8) >> 2), sea = bedIsOcean(bio), oc = sea || bio == swamp, de = bio == desert;   /* 늪도 바다처럼 물 밑바닥이 땅. 맹그로브 늪은 아님 */
    BMT m; bedChunkMT(&m, cx, cz);
    int ug = bmtFloat(&m) < .5f, r = bmtInt(&m, 4), mi = bmtFloat(&m) >= .5f, gi = bmtFloat(&m) < .05f, sh = bmtInt(&m, gi ? 3 : 10), t = gi ? 10 + sh : sh;
    int sx = BRP_S[t][0], sz = BRP_S[t][1], sy = BOP_H[t], M = 8 - (sx + sz + 2) / 4, C[4][2]; if (M < 1) M = 1;
    for (int i = 0; i < 4; i++) { int x = i & 1 ? sx : 0, z = i & 2 ? (mi ? -sz : sz) : 0; C[i][0] = r == 0 ? x : r == 1 ? -z : r == 2 ? -x : z; C[i][1] = r == 0 ? z : r == 1 ? x : r == 2 ? -z : -x; }
    int x0 = C[3][0] < 0 ? C[3][0] : 0, x1 = C[3][0] > 0 ? C[3][0] : 0, z0 = C[3][1] < 0 ? C[3][1] : 0, z1 = C[3][1] > 0 ? C[3][1] : 0;
    int mx = X + x0 + (x1 - x0 + 1) / 2, mz = Z + z0 + (z1 - z0 + 1) / 2;
    bopTile(mx, mz); int s = bopTop(mx, mz, oc), y = s;
    if (ug) { int n = s - sy + 49; y = -49 + bmtInt(&m, n < 1 ? 1 : n); } else if (de) y = s - sy + 1 + bmtInt(&m, 6);
    int oo = bmtInt(&m, M);
    int cold = bio == snowy_tundra || bio == ice_spikes;   /* 가시 얼음은 월드로 확인 못 함 */
    static uint8_t col[4][384]; int top = y + 1;
    for (int i = 0; i < 4; i++) { int x = X + C[i][0], z = Z + C[i][1]; bopTile(x, z); wg_height(x, z); noCarve = 0;
        for (int q = -64; q <= top && q < 320; q++) { int b = blockAt(x, q, z); col[i][q + 64] = oc ? b == B_SOLID : b != B_AIR; }
        if (bopVn) { int g = bopTop(x, z, oc); for (int q = g - 3 < -64 ? -64 : g - 3; q <= top && q < 320; q++) col[i][q + 64] = q <= g; } }
    for (; y > -49; y--) { int n = 0; for (int i = 0; i < 4; i++) n += col[i][y - 1 + 64]; if (n >= 3) break; }
    int low = ug || de; static int16_t T[29][29];
    if (!low) for (int tx = floorDiv(mx - 14, 256); tx <= floorDiv(mx + 14, 256); tx++) for (int tz = floorDiv(mz - 14, 256); tz <= floorDiv(mz + 14, 256); tz++) {
        bopTile(tx * 256, tz * 256);
        for (int a = -14; a <= 14; a++) for (int b = -14; b <= 14; b++) { int x = mx + a, z = mz + b; if (floorDiv(x, 256) != tx || floorDiv(z, 256) != tz) continue;
            int far = (x >> 4) - cx > 1 || (x >> 4) - cx < -1 || (z >> 4) - cz > 1 || (z >> 4) - cz < -1; T[a + 14][b + 14] = abs(a) + abs(b) > 13 || far ? -999 : bopTop(x, z, oc); } }
    else if (de && !ug) for (int tx = floorDiv(mx - 14, 256); tx <= floorDiv(mx + 14, 256); tx++) for (int tz = floorDiv(mz - 14, 256); tz <= floorDiv(mz + 14, 256); tz++) {
        bopTile(tx * 256, tz * 256);
        for (int a = -14; a <= 14; a++) for (int b = -14; b <= 14; b++) { int x = mx + a, z = mz + b; if (floorDiv(x, 256) != tx || floorDiv(z, 256) != tz) continue;
            T[a + 14][b + 14] = abs(a) + abs(b) > 13 ? -999 : bopTop(x, z, oc); } }
    else for (int a = 0; a < 29; a++) for (int b = 0; b < 29; b++) T[a][b] = 999;   /* 땅속은 지면이 늘 위에 있음 */
    static signed char sp[4000][4]; int nsp = 0; static BMT m1; m1 = m;
    for (int a = -13; a <= 13; a++) for (int b = -13; b <= 13; b++) {
        int q = abs(a) + abs(b) + oo; if (q >= 14) continue;
        if (!(bmtNext(&m) * 2.3283064365386963e-10 < J[q])) continue;
        int d = T[a + 14][b + 14] - y; if (d < -3 || (!low && d > 3)) continue;
        int gx = mx + a - X - x0, gz = mz + b - Z - z0, in = gx >= 0 && gz >= 0 && gx <= x1 - x0 && gz <= z1 - z0, q0 = low && d > 0 ? 0 : d;   /* q0: 놓이는 높이 - y */
        #define BPUT(h) { int g = bmtFloat(&m) < BP_MG && !cold ? BPK_M : BPK_N; if (in && (h) >= 0 && (h) <= sy && nsp < 4000) { sp[nsp][0] = gx; sp[nsp][1] = (h); sp[nsp][2] = gz; sp[nsp++][3] = g; } }
        BPUT(q0) BPUT(q0 - 1) for (int i = 8, h = q0 - 2; i > 0 && bmtFloat(&m) < .5f; i--, h--) BPUT(h)
    }
    float uAir = low ? (ug ? 0 : 1) : bmtFloat(&m);   /* 설계의 빈칸을 공기로 팔지 */
    { const uint8_t *q = BRP_C[t]; int x = q[0], z = mi ? -q[2] : q[2]; o[6] = X + (r == 0 ? x : r == 1 ? -z : r == 2 ? -x : z); o[7] = y + q[1]; o[8] = Z + (r == 0 ? z : r == 1 ? x : r == 2 ? -z : -x); }
    static int16_t D[27][27]; for (int a = 0; a < 27; a++) for (int b = 0; b < 27; b++) D[a][b] = T[a + 1][b + 1] == -999 ? -999 : T[a + 1][b + 1] - y;
    o[0] = gi; o[1] = sh + 1; o[2] = r; o[3] = mi; o[4] = y; o[5] = (int)(bmtNext(&m) >> 1); o[9] = ug; o[10] = sea ? 5 : de ? 1 : 0;
    /* 틀: 범위 안의 자연 지형 → 퍼진 네더랙 → 설계 순으로 채우고 낡음 처리 */
    int nx = x1 - x0 + 1, nz = z1 - z0 + 1;
    static const signed char VR[5][2] = { {0,0}, {-1,-3}, {1,3}, {1,0}, {0,2} }; static uint8_t cv[5][18][18][20]; int same = 1; memset(cv, 0, sizeof cv);
    for (int tx = floorDiv(X + x0, 256); tx <= floorDiv(X + x1, 256); tx++) for (int tz = floorDiv(Z + z0, 256); tz <= floorDiv(Z + z1, 256); tz++)   /* 구역(256칸)마다 한 번씩만 준비 */
    for (int a = 0; a < nx; a++) for (int b = 0; b < nz; b++) { int x = X + x0 + a, z = Z + z0 + b; if (floorDiv(x, 256) != tx || floorDiv(z, 256) != tz) continue; bopTile(x, z); bopColumn(a, b, x, z, y, sy + 1); for (int v = 0; v < 5; v++) for (int q = 0; q <= sy; q++) cv[v][a][b][q] = (uint8_t)bopCell(a, b, q, y + q, VR[v][0], VR[v][1]); }
    const int *Q = RP_T[t]; BMT m0 = m; for (int i = 11; i < 20; i++) o[i] = 0; o[16] = bpShaky(&m1, D, oo, low, !low, o[5]); o[14] = (int)(uAir * 1e6f);
    static signed char keep[sizeof bpC];
    for (int v = 0; v < 5; v++) {   /* 0번이 답, 나머지는 자연 블록을 조금 바꿔도 답이 같은지 보는 것 */
        if (v && (Q[3] < 0 || !same || !memcmp(cv[v], cv[0], sizeof cv[0]))) continue;
        for (int a = 0; a < nx; a++) for (int b = 0; b < nz; b++) for (int q = 0; q <= sy; q++) bpG[a][q][b] = cv[v][a][b][q];
        for (int i = 0; i < nsp; i++) bpG[sp[i][0]][sp[i][1]][sp[i][2]] = sp[i][3];
        m = m0; bpAge(&m, t, Q, r, mi, x0, z0, nx, nz, uAir < .5f, sea, cold); if (!v) memcpy(keep, bpC, sizeof bpC);
        if (Q[3] < 0) { o[11] = 99; continue; }
        static signed char good[24][24], risk[24][24]; memset(good, 0, sizeof good); memset(risk, 0, sizeof risk); int ng = 0;
        for (int q = 0; q < Q[1]; q++) for (int b = 0; b < Q[2]; b++) { good[q][b] = bpC[Q[3]][q][b]; ng += good[q][b] == 1; }
        int nd = rpFrameBest(Q, good, risk, ng); if (!v) { o[11] = nd; o[12] = o[104]; o[13] = ng; } else if (nd != o[11]) same = 0;
    }
    memcpy(bpC, keep, sizeof bpC); o[15] = same;   /* 11 필요한 흑요석, 12 그 틀의 우는 흑요석, 13 멀쩡한 흑요석, 15 확실한지, 16 상자가 틀릴 수 있는지 */
    noCarve = nc; bActive = ba; g_carveBedrock = cb; return y;
}
/* 확인용: 마지막 bed_oportal의 흑요석 결과 (설계 좌표 x*18*17 + y*17 + z) */
signed char *bed_pc(void) { return &bpC[0][0][0]; }
uint8_t *bed_pg(void) { return &bpG[0][0][0]; }
#include "cave_full.h"


/* 둘레에 걸친 엔드 도시의 지붕을 bfTop에 (조각 모양은 자바와 같음) */
static void bfCity(int px, int pz) {
    for (int rx = floorDiv(px - 200, 320); rx <= floorDiv(px + 200, 320); rx++) for (int rz = floorDiv(pz - 200, 320); rz <= floorDiv(pz + 200, 320); rz++) {
        Pos p; int cy, sh, sx, sy, sz; if (!getStructurePos(End_City, G.mc, G.seed, rx, rz, &p) || !viableAt(End_City, p.x, p.z) || !bedrockEndCity(rx, rz, p.x >> 4, p.z >> 4, &cy, &sh, &sx, &sy, &sz)) continue;
        for (int i = 0; i < ecN; i++) { ECP q = ecPcs[i].p; int T = -1; for (int j = 0; j < (int)(sizeof JE_T / sizeof *JE_T); j++) if (!strcmp(JE_T[j].n, ecPcs[i].name)) T = j; if (T < 0) continue;
            for (int w = 0; w < JE_T[T].z; w++) for (int u = 0; u < JE_T[T].x; u++) { int v = JE_T[T].t[w * JE_T[T].x + u], dx, dz; if (!v) continue; ecRotPos(u, w, q.rot, &dx, &dz);
                int a = q.x + dx - px + BF_R, b = q.z + dz - pz + BF_R, y = q.y + v - 1; if (a < 0 || b < 0 || a > 2 * BF_R || b > 2 * BF_R) continue; if (y > bfTop[a][b]) bfTop[a][b] = (int16_t)y; } }
    }
}
