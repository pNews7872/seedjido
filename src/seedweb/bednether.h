/* ---------- 베드락 네더 지형·동굴·폐허가 된 차원문 ----------
 * 지형: 자바 1.12 네더 공식(높이별 cos 보정, 아래위 4칸 세제곱 보정)에 잡음 표만 MT19937((uint32)시드)로 만든 것.
 *       앞에서부터 16겹+16겹+8겹 순서로 40개. 26.71 월드 2개와 대조: 동굴까지 넣은 일치율 99.86%, 98.78%.
 * 동굴: 자바 1.12 네더 동굴 공식. 청크 씨앗 = (a*cx + b*cz) ^ 시드 (a, b = 월드 시드 난수>>1 | 1), 함수 인자는 뒤에서부터 뽑음.
 *       갈래·굴 씨앗은 난수>>1. 용암이 닿으면 그 청크에서는 안 팜.
 * 차원문: 청크 씨앗 난수를 차례로 [주머니, 회전, 뒤집기, 거대, 모양, 높이, 네더랙 폭] 순으로 쓰고, 네더랙을 퍼뜨린 다음 값이 상자 씨앗. */
#ifndef SEEDJIDO_BEDNETHER_H
#define SEEDJIDO_BEDNETHER_H
#ifndef SEEDJIDO_BEDROCK_H
#include "bedrock.h"
#endif
#include "terrainnoise.h"
#include <string.h>
#include <math.h>
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#define BNW 7                       /* 창 크기 (청크) */
#define BNI(x, z, y) (((x) * 16 + (z)) * 128 + (y))
static BlendedNoise bnB; static uint32_t bnBs = 0; static int bnBok = 0;
static uint8_t bnW[BNW][BNW][32768];   /* 0 빈칸, 1 땅, 2 용암 */
static uint8_t bnV[BNW][BNW][32768];   /* 동굴로 파일 칸 */
static int bnX0, bnZ0; static uint32_t bnWs; static int bnWok = 0;

static void bnPerlin(PerlinNoise *p, BMT *m) {
    p->a = bmtNext(m) / 4294967296.0 * 256; p->b = bmtNext(m) / 4294967296.0 * 256; p->c = bmtNext(m) / 4294967296.0 * 256;
    p->amplitude = 1; p->lacunarity = 1;
    for (int i = 0; i < 256; i++) p->d[i] = (uint8_t)i;
    for (int i = 0; i < 256; i++) { int j = (int)(bmtNext(m) % (uint32_t)(256 - i)) + i; uint8_t t = p->d[i]; p->d[i] = p->d[j]; p->d[j] = t; }
    p->d[256] = p->d[0];
    double i2 = floor(p->b), d2 = p->b - i2; p->h2 = (int)i2; p->d2 = d2; p->t2 = d2 * d2 * d2 * (d2 * (d2 * 6 - 15) + 10);
}
static void bnInit(uint64_t seed) {
    if (bnBok && bnBs == (uint32_t)seed) return;
    initBlendedNoise(&bnB, seed, DIM_NETHER); BMT m; bmtSeed(&m, (uint32_t)seed);
    for (int i = 0; i < 40; i++) bnPerlin(&bnB.oct[i], &m);
    bnBs = (uint32_t)seed; bnBok = 1; bnWok = 0;
}
static void bnColumn(int cx, int cz, double *o) {   /* 4칸 단위 좌표, 8칸 간격 17개 */
    for (int k = 0; k < 17; k++) {
        double b = cos(k * M_PI * 6 / 17.0) * 2, d = k > 8 ? 16 - k : k;
        if (d < 4) { d = 4 - d; b -= d * d * d * 10; }
        double v = sampleBase3dNoise(&bnB, cx * 4, k * 8, cz * 4) * 128 - b;
        if (k > 13) { double t = (k - 13) / 3.0; v = v * (1 - t) - 10 * t; }
        o[k] = v;
    }
}
/* 필요한 기둥만 계산하는 방식 (화석용): 땅 전체를 만들지 않고 물어본 기둥만. bnLz가 1인 동안 bnW 대신 씀. 결과는 전체 계산과 같음 */
static int bnLz = 0; static uint8_t bnNeed[BNW][BNW]; static double bnLG[BNW * 4 + 1][BNW * 4 + 1][17]; static uint8_t bnLH[BNW * 4 + 1][BNW * 4 + 1];
static inline double bnDens(int lx, int y, int lz) {   /* 창 안 좌표 */
    double fx = (lx & 3) / 4.0, fz = (lz & 3) / 4.0, fy = (y & 7) / 8.0, Q[4]; int i = y >> 3;
    for (int q = 0; q < 4; q++) { int a = (lx >> 2) + (q & 1), b = (lz >> 2) + (q >> 1); double *C = bnLG[a][b]; if (!bnLH[a][b]) { bnColumn(bnX0 * 4 + a, bnZ0 * 4 + b, C); bnLH[a][b] = 1; } Q[q] = C[i] + fy * (C[i + 1] - C[i]); }
    double A = Q[0] + fx * (Q[1] - Q[0]), B = Q[2] + fx * (Q[3] - Q[2]); return A + fz * (B - A);
}
static inline uint32_t bmtHalf(BMT *m) { return bmtNext(m) >> 1; }
static void bnCarve(double x, double y, double z, double h, double v) {
    int c0 = ((int)floor(x - h) - 1) >> 4, c1 = ((int)floor(x + h) + 1) >> 4, e0 = ((int)floor(z - h) - 1) >> 4, e1 = ((int)floor(z + h) + 1) >> 4;
    for (int c = c0; c <= c1; c++) for (int e = e0; e <= e1; e++) {
        int I = c - bnX0, K = e - bnZ0; if (I < 0 || K < 0 || I >= BNW || K >= BNW || (bnLz && !bnNeed[I][K])) continue;
        int xa = (int)floor(x - h) - c * 16 - 1, xb = (int)floor(x + h) - c * 16 + 1, ya = (int)floor(y - v) - 1, yb = (int)floor(y + v) + 1, za = (int)floor(z - h) - e * 16 - 1, zb = (int)floor(z + h) - e * 16 + 1;
        if (xa < 0) xa = 0; if (xb > 16) xb = 16; if (ya < 1) ya = 1; if (yb > 120) yb = 120; if (za < 0) za = 0; if (zb > 16) zb = 16;
        int bad = 0; if (!bnLz || ya - 1 < 32)
        for (int a = xa; !bad && a < xb; a++) for (int b = za; !bad && b < zb; b++) for (int q = yb + 1; !bad && q >= ya - 1; q--) {
            if (q < 0 || q > 127) continue;
            if (bnLz ? q < 32 && !(bnDens(I * 16 + a, q, K * 16 + b) > 0) : bnW[I][K][BNI(a, b, q)] == 2) bad = 1;
            if (q != ya - 1 && a != xa && a != xb - 1 && b != za && b != zb - 1) q = ya;
        }
        if (bad) continue;
        for (int a = xa; a < xb; a++) { double dx = (a + c * 16 + .5 - x) / h; for (int b = za; b < zb; b++) {
            double dz = (b + e * 16 + .5 - z) / h; if (dx * dx + dz * dz >= 1) continue;
            for (int q = yb; q > ya; q--) { double dy = (q - 1 + .5 - y) / v; if (dy > -.7 && dx * dx + dy * dy + dz * dz < 1) bnV[I][K][BNI(a, b, q)] = 1; } } }
    }
}
static void bnTunnel(uint32_t sd, double x, double y, double z, float w, float yaw, float pit, int st, int mx, double ys) {
    if (bnLz) {   /* 굴 하나는 자기 씨앗만 쓰므로, 필요한 청크까지 닿을 수 없으면 통째로 건너뜀 (한 걸음에 많아야 1칸, 길이 112 이하, 굵기 여유 16) */
        double L = (mx > 0 ? mx - (st > 0 ? st : 0) : 112) + 16; int hit = 0;
        for (int i = 0; i < BNW && !hit; i++) for (int k = 0; k < BNW && !hit; k++) if (bnNeed[i][k]) {
            double dx = x - (bnX0 + i) * 16.0, dz = z - (bnZ0 + k) * 16.0; dx = dx < 0 ? -dx : dx > 16 ? dx - 16 : 0; dz = dz < 0 ? -dz : dz > 16 ? dz - 16 : 0;
            if (dx * dx + dz * dz <= L * L) hit = 1;
        }
        if (!hit) return;
    }
    BMT r; bmtSeed(&r, sd); float f = 0, f1 = 0; int room = 0;
    if (mx <= 0) mx = 112 - bmtInt(&r, 28);
    if (st == -1) { st = mx / 2; room = 1; }
    int j = bmtInt(&r, mx / 2) + mx / 4, g = bmtInt(&r, 6) == 0;
    for (; st < mx; st++) {
        double h = 1.5 + (double)(sinf(st * (float)M_PI / mx) * w), v = h * ys; float c = cosf(pit), s = sinf(pit);
        x += cosf(yaw) * c; y += s; z += sinf(yaw) * c;
        pit *= g ? 0.92f : 0.7f; pit += f1 * 0.1f; yaw += f * 0.1f; f1 *= 0.9f; f *= 0.75f;
        float a = bmtFloat(&r), b = bmtFloat(&r), e = bmtFloat(&r); f1 += (a - b) * e * 2;
        a = bmtFloat(&r); b = bmtFloat(&r); e = bmtFloat(&r); f += (a - b) * e * 4;
        if (!room && st == j && w > 1) {
            float w1 = bmtFloat(&r) * .5f + .5f; uint32_t s1 = bmtHalf(&r); bnTunnel(s1, x, y, z, w1, yaw - (float)M_PI / 2, pit / 3, st, mx, 1);
            w1 = bmtFloat(&r) * .5f + .5f; s1 = bmtHalf(&r); bnTunnel(s1, x, y, z, w1, yaw + (float)M_PI / 2, pit / 3, st, mx, 1); return;
        }
        if (room || bmtInt(&r, 4) != 0) { bnCarve(x, y, z, h, v); if (room) break; }
    }
}
/* 동굴이 못 파는 표면 블록(3)을 표시: 숲은 바닥 한 겹(네사체), 영혼 모래·현무암은 바닥과 천장 세 겹쯤 */
static void bnSurfCol(uint8_t *o, int bi) {
    if (bi == nether_wastes) return;
    int fo = bi == crimson_forest || bi == warped_forest, D = fo ? 1 : 3; uint8_t t[128]; memcpy(t, o, 128);
    for (int y = 5; y < 122; y++) if (t[y] == 1) {
        if (t[y + 1] != 1) for (int d = 0; d < D && t[y - d] == 1; d++) o[y - d] = 3;
        if (!fo && t[y - 1] != 1) for (int d = 0; d < D && t[y + d] == 1; d++) o[y + d] = 3;
    }
}
static void bnSurface(uint64_t seed) {
    for (int x = 0; x < BNW * 16; x++) for (int z = 0; z < BNW * 16; z++)
        bnSurfCol(bnW[x >> 4][z >> 4] + BNI(x & 15, z & 15, 0), bedrockNetherBlock(seed, bnX0 * 16 + x, bnZ0 * 16 + z));
}
static void bnCaves(uint64_t seed, int cx0, int cz0) {
    BMT m; bmtSeed(&m, (uint32_t)seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1;
    for (int cx = cx0 - 8; cx < cx0 + BNW + 8; cx++) for (int cz = cz0 - 8; cz < cz0 + BNW + 8; cz++) {
        bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed);
        int n = bmtInt(&m, 10); n = bmtInt(&m, n + 1); n = bmtInt(&m, n + 1); if (bmtInt(&m, 5) != 0) n = 0;
        for (int q = 0; q < n; q++) {
            double z = cz * 16 + bmtInt(&m, 16), y = bmtInt(&m, 128), x = cx * 16 + bmtInt(&m, 16); int k = 1;
            if (bmtInt(&m, 4) == 0) { float w = 1 + bmtFloat(&m) * 6; uint32_t s = bmtHalf(&m); bnTunnel(s, x, y, z, w, 0, 0, -1, -1, .5); k += bmtInt(&m, 4); }
            for (int l = 0; l < k; l++) {
                float yaw = bmtFloat(&m) * (float)M_PI * 2, p = (bmtFloat(&m) - .5f) * 2 / 8, u = bmtFloat(&m) * 2; u += bmtFloat(&m);
                uint32_t s = bmtHalf(&m); bnTunnel(s, x, y, z, u * 2, yaw, p, 0, 0, .5);
            }
        }
    }
}
/* 청크 (cx0,cz0)부터 BNW×BNW 청크의 지형을 만듦 */
static void bnWindow(uint64_t seed, int cx0, int cz0) {
    bnInit(seed);
    if (bnWok && bnWs == (uint32_t)seed && bnX0 == cx0 && bnZ0 == cz0) return;
    bnX0 = cx0; bnZ0 = cz0; bnWs = (uint32_t)seed; bnWok = 1;
    static double G[BNW * 4 + 1][BNW * 4 + 1][17];
    for (int a = 0; a <= BNW * 4; a++) for (int b = 0; b <= BNW * 4; b++) bnColumn(cx0 * 4 + a, cz0 * 4 + b, G[a][b]);
    for (int x = 0; x < BNW * 16; x++) for (int z = 0; z < BNW * 16; z++) {
        uint8_t *o = bnW[x >> 4][z >> 4] + BNI(x & 15, z & 15, 0); double fx = (x & 3) / 4.0, fz = (z & 3) / 4.0;
        for (int y = 0; y < 128; y++) {
            if (y == 127) { o[y] = 1; continue; }
            int i = y >> 3; double fy = (y & 7) / 8.0, Q[4];
            for (int q = 0; q < 4; q++) { double *C = G[(x >> 2) + (q & 1)][(z >> 2) + (q >> 1)]; Q[q] = C[i] + fy * (C[i + 1] - C[i]); }
            double A = Q[0] + fx * (Q[1] - Q[0]), B = Q[2] + fx * (Q[3] - Q[2]);
            o[y] = A + fz * (B - A) > 0 ? 1 : y < 32 ? 2 : 0;
        }
    }
    memset(bnV, 0, sizeof bnV);
    bnSurface(seed);
    bnCaves(seed, cx0, cz0);
    for (int i = 0; i < BNW; i++) for (int k = 0; k < BNW; k++) for (int q = 0; q < 32768; q++) if (bnV[i][k][q] && bnW[i][k][q] == 1) bnW[i][k][q] = 0; else if (bnW[i][k][q] == 3) bnW[i][k][q] = 1;
}
/* 차원문보다 먼저 놓이는 같은 청크의 요새 조각: 차원문은 자기 청크의 요새 벽돌·빈칸만 봄 (이웃 청크 요새는 아직 없음).
 * bnF: 0 그대로, 1 벽돌, 2 빈칸. 월드 8개에서 겹친 26곳으로 확인 */
static uint8_t bnF[32768]; static int bnFon = 0, bnFx, bnFz;
static void bnFortChunk(uint64_t seed, int cx, int cz);
static uint64_t bnBsd; static int bnFlz = 0; static int bnMat(uint64_t seed, int x, int y, int z);   /* bnFlz가 1이면 땅을 기둥 단위로 물어봄 (화석, 차원문) */
static inline int bnBlock(int x, int y, int z) { if (bnFon && x >> 4 == bnFx && z >> 4 == bnFz) { int f = bnF[BNI(x & 15, z & 15, y)]; if (f) return f == 1; } if (bnFlz) { int c = bnMat(bnBsd, x, y, z); return c == 3 ? 1 : c; } return bnW[(x >> 4) - bnX0][(z >> 4) - bnZ0][BNI(x & 15, z & 15, y)]; }
static int bnTop(int x, int z) {   /* 천장에서 내려와 처음 만나는 바닥 (용암은 지나감) */
    int y = 126; while (y > 0 && bnBlock(x, y, z) == 1) y--; while (y > 0 && bnBlock(x, y, z) != 1) y--; return y;
}
static const uint8_t BRP_S[13][2] = { {6,6},{9,9},{8,9},{8,9},{10,7},{5,7},{9,9},{14,9},{10,9},{12,10}, {11,16},{11,16},{16,16} };   /* 모양별 x,z 크기: 1~10, 거대 1~3 */

static const uint8_t BRP_C[13][3] = { {2,2,0},{8,2,6},{3,3,6},{3,3,2},{4,3,2},{1,1,4},{0,1,2},{4,4,2},{4,1,0},{2,1,7}, {4,3,3},{9,1,9},{9,2,3} };   /* 상자 자리 */

/* o: 0 거대, 1 모양(1~), 2 회전, 3 뒤집기, 4 밑바닥 y, 5 상자 씨앗, 6~8 상자 x,y,z
 * 월드 3개(시드 3개) 차원문 59개 대조: 자리·모양·회전·높이 59개 모두 일치, 상자 씨앗 55개 일치 (나머지는 보루와 겹치거나 3칸 경계에 걸린 곳) */
/* 차원문 상자의 흔들림 검사 (지상용, 네더는 bpOrder): 둘레 땅이 한 칸 높거나 낮았다면 상자 씨앗(res)이 달라지는지. 달라지면 1 (내용물이 틀릴 수 있음)
 * D: 땅 맨 위 - 차원문 y, 읽지 못하는 칸은 -999. m: 네더랙을 퍼뜨리기 직전의 난수. up: 위로는 막지 않음(땅속, 사막). tail: 끝에 더 쓰는 난수 수 */
static const double BP_J[14] = { 1, 1, 1, 1, 1, 1, 1, .9, .9, .8, .7, .6, .4, .2 };
static int bpShaky(const BMT *m0, int16_t D[27][27], int oo, int up, int tail, int32_t res) {
    static BMT m;
    for (int v = -1; v <= 1; v += 2) { m = *m0;
        for (int a = 0; a < 27; a++) for (int b = 0; b < 27; b++) {
            int s = abs(a - 13) + abs(b - 13) + oo; if (s >= 14 || !(bmtNext(&m) * 2.3283064365386963e-10 < BP_J[s])) continue;
            int d = D[a][b]; if (d == -999 || d + v < -3 || (!up && d + v > 3)) continue;
            bmtNext(&m); bmtNext(&m); for (int i = 8; i > 0 && bmtFloat(&m) < .5f; i--) bmtNext(&m);
        }
        for (int i = 0; i < tail; i++) bmtNext(&m);
        if ((int32_t)(bmtNext(&m) >> 1) != res) return 1; }
    return 0;
}
#include "bedfort_tpl.h"
static int floorMod3(int v) { v %= 3; return v < 0 ? v + 3 : v; }
   /* 1이면 땅을 기둥 단위로 물어봄 (화석) */
static void bnFortChunk(uint64_t seed, int cx, int cz) {
    bnFon = 0; int X = cx * 16, Z = cz * 16, n = 0; static BNB pc[1024];
    for (int rx = floorDiv(cx - 9, 30); rx <= floorDiv(cx + 9, 30); rx++) for (int rz = floorDiv(cz - 9, 30); rz <= floorDiv(cz + 9, 30); rz++) {
        static struct { uint64_t seed; int rx, rz, k, ok; BNB b[1024]; } FC[9];   /* 요새 조립을 구역마다 한 번만 */
        int h = floorMod3(rx) * 3 + floorMod3(rz); if (!FC[h].ok || FC[h].rx != rx || FC[h].rz != rz || FC[h].seed != seed) {
            int k = bedrockFortressLayout(rx, rz); if (k < 0) k = 0; if (k > 1024) k = 1024; FC[h].ok = 1; FC[h].rx = rx; FC[h].rz = rz; FC[h].seed = seed; FC[h].k = k; memcpy(FC[h].b, bnb, (size_t)k * sizeof *bnb); }
        const BNB *fb = FC[h].b; int k = FC[h].k;
        for (int i = 0; i < k && n < 1024; i++) if (fb[i].x1 >= X && fb[i].x0 <= X + 15 && fb[i].z1 >= Z && fb[i].z0 <= Z + 15) pc[n++] = fb[i];
    }
    if (!n) return;
    memset(bnF, 0, sizeof bnF);
    for (int i = 0; i < n; i++) { const BNB *p = &pc[i]; const uint16_t *d = NBT_D[p->kind]; const uint8_t *B = NBT_B + d[3];
        uint8_t E[6][5]; if (p->kind == NB_FILLER) {   /* 다리 끝 조각: 줄마다 벽돌 길이가 난수 (월드 2,660개와 일치) */
            BMT e; bmtSeed(&e, (uint32_t)p->ch); memset(E, 0, sizeof E);
            for (int a = 0; a < 5; a++) for (int y = 3; y < 5; y++) E[y][a] = bmtNext(&e) % 8 + 1;
            E[5][0] = bmtNext(&e) % 8 + 1; E[5][4] = bmtNext(&e) % 8 + 1;
            for (int a = 0; a < 5; a++) E[2][a] = bmtNext(&e) % 5 + 1;
            for (int a = 0; a < 5; a++) for (int y = 0; y < 2; y++) E[y][a] = bmtNext(&e) % 3 + 1; }
        for (int x = p->x0 > X ? p->x0 : X; x <= p->x1 && x < X + 16; x++) for (int z = p->z0 > Z ? p->z0 : Z; z <= p->z1 && z < Z + 16; z++) {
            int a, b; switch (p->o) { case 0: a = x - p->x0; b = z - p->z0; break; case 1: a = z - p->z0; b = p->x1 - x; break; case 2: a = x - p->x0; b = p->z1 - z; break; default: a = z - p->z0; b = x - p->x0; }
            if (a < 0 || b < 0 || a >= d[0] || b >= d[2]) continue;
            if (p->kind == NB_FILLER) { for (int y = 0; y < 6; y++) if (b < E[y][a]) bnF[BNI(x & 15, z & 15, p->y0 + y)] = 1; continue; }
            int q = (a * d[2] + b) * (d[1] + 1); uint8_t *o = bnF + BNI(x & 15, z & 15, 0);
#define NBC(i) (B[(i) >> 2] >> (((i) & 3) * 2) & 3)
            for (int y = 0; y < d[1]; y++) { int c = NBC(q + 1 + y), wy = p->y0 + y; if (c && wy > 0 && wy < 127) o[wy] = c; }
            if (NBC(q)) for (int y = p->y0 - 1; y > 1; y--) { int t = o[y] ? o[y] == 1 : bnFlz ? bnMat(seed, x, y, z) & 1 : bnW[cx - bnX0][cz - bnZ0][BNI(x & 15, z & 15, y)] == 1; if (t) break; o[y] = 1; }
        } }
    bnFon = 1; bnFx = cx; bnFz = cz;
}
static int bnSprings(uint64_t seed, int cx, int cz, const int *R, int (*o)[3]); static void bnLazy(uint64_t seed, int cx0, int cz0);
/* 둘레의 땅을 보고 네더랙을 퍼뜨림. 쓰는 난수 수가 땅에 따라 달라서 상자 씨앗이 바뀜. T: 기둥마다 바닥 높이 (-1 아직 안 봄) */
typedef struct { int cx, cz, mx, mz, oo, pocket, y; } BNP;
static int bpSeed(const BNP *p, const BMT *m0, int16_t T[27][27], int16_t O[27][27]) {
    static BMT m; m = *m0;
    for (int dx = -13; dx <= 13; dx++) for (int dz = -13; dz <= 13; dz++) {
        int s = abs(dx) + abs(dz) + p->oo; if (s >= 14) continue;
        if (!(bmtNext(&m) * 2.3283064365386963e-10 < BP_J[s])) continue;
        int x = p->mx + dx, z = p->mz + dz; if (!p->pocket && ((x >> 4) - p->cx > 1 || p->cx - (x >> 4) > 1 || (z >> 4) - p->cz > 1 || p->cz - (z >> 4) > 1)) continue;   /* 3x3 청크 밖은 못 읽음 */
        int16_t *t = &T[dx + 13][dz + 13]; if (*t < 0) *t = (int16_t)bnTop(x, z);
        int d = (O && O[dx + 13][dz + 13] >= 0 ? O[dx + 13][dz + 13] : *t) - p->y; if (d < -3 || (!p->pocket && d > 3)) continue;
        bmtNext(&m); bmtNext(&m); for (int i = 8; i > 0 && bmtFloat(&m) < .5f; i--) bmtNext(&m);
    }
    if (!p->pocket && p->y >= 32) bmtNext(&m);
    return (int)(bmtNext(&m) >> 1);
}
/* 이웃 청크의 장식(천장 속에 갇힌 용암)이나 요새가 먼저 놓였다면 결과가 달라지는지. 달라지면 1 (내용물이 틀릴 수 있음).
 * 월드 상자 2,043개 가운데 이 표시가 없는 것은 98.7%가 맞음 (해결기록 70) */
static int bpOrder(const BNP *p, const BMT *m0, int16_t T[27][27], int32_t res, int C[4][2], int S[25][24][3], const int *N, uint64_t seed) {
    static int16_t O[27][27], A[27][27]; memset(A, -1, sizeof A); int any = 0;
    for (int i = 0; i < 25; i++) { if (i == 12) continue; memset(O, -1, sizeof O); int h = 0;
        for (int k = 0; k < N[i]; k++) { const int *q = S[i][k];
            int n = 0, bad = 0; for (int c = 0; c < 4; c++) { int X = p->cx * 16 + C[c][0], Z = p->cz * 16 + C[c][1]; int b = bnBlock(X, p->y - 1, Z) == 1; if (b && q[0] == X && q[2] == Z && q[1] == p->y - 1) { b = 0; bad = 1; } n += b; }
            if (bad && n < 3 && p->y > 15) return 1;   /* 귀퉁이가 용암이면 한 칸 더 내려감 */
            int dx = q[0] - p->mx, dz = q[2] - p->mz; if (abs(dx) + abs(dz) + p->oo >= 14) continue;
            int16_t *t = &T[dx + 13][dz + 13]; if (*t < 0) *t = (int16_t)bnTop(q[0], q[2]);
            if (q[1] - 1 > *t && q[1] - 1 > O[dx + 13][dz + 13] && bnBlock(q[0], q[1], q[2]) == 1) { int y = 126; while (y > q[1] && bnBlock(q[0], y, q[2]) == 1) y--; if (y > q[1]) continue; O[dx + 13][dz + 13] = (int16_t)(q[1] - 1); if (A[dx + 13][dz + 13] < q[1] - 1) A[dx + 13][dz + 13] = (int16_t)(q[1] - 1); h = 1; } }
        if (h) { any = 1; if (bpSeed(p, m0, T, O) != res) return 1; } }
    if (any && bpSeed(p, m0, T, A) != res) return 1;
    for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) { if (!a && !b) continue; int cx = p->cx + a, cz = p->cz + b; if (cx * 16 > p->mx + 13 || cz * 16 > p->mz + 13 || cx * 16 + 15 < p->mx - 13 || cz * 16 + 15 < p->mz - 13) continue; bnFortChunk(seed, cx, cz); if (!bnFon) continue;
        memset(O, -1, sizeof O); int h = 0;
        for (int x = cx * 16; x < cx * 16 + 16; x++) for (int z = cz * 16; z < cz * 16 + 16; z++) { int dx = x - p->mx, dz = z - p->mz; if (abs(dx) + abs(dz) + p->oo >= 14) continue; O[dx + 13][dz + 13] = (int16_t)bnTop(x, z); h = 1; }
        if (h && bpSeed(p, m0, T, O) != res) return 1; }
    if (bedrockNetherBlock(seed, p->mx, p->mz) == basalt_deltas) {   /* 현무암 삼각주: 이웃 청크의 기둥·웅덩이가 땅을 한두 칸 바꿈 */
        bnFortChunk(seed, p->cx, p->cz);
        for (int v = -1; v <= 1; v += 2) { for (int i = 0; i < 27; i++) for (int k = 0; k < 27; k++) { int x = p->mx + i - 13, z = p->mz + k - 13; O[i][k] = -1; if (abs(i - 13) + abs(k - 13) + p->oo >= 14) continue; if (T[i][k] < 0) T[i][k] = (int16_t)bnTop(x, z); O[i][k] = (int16_t)(T[i][k] + v < 0 ? 0 : T[i][k] + v); }
            if (bpSeed(p, m0, T, O) != res) return 1; } }
    return 0;
}
static void bedNetherPortal(uint64_t seed, int cx, int cz, int32_t *o) {
    BMT m; bmtSeed(&m, (uint32_t)seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1;
    bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed);
    int pocket = bmtFloat(&m) < .5f, r = bmtInt(&m, 4), mi = bmtFloat(&m) >= .5f, gi = bmtFloat(&m) < .05f, sh = bmtInt(&m, gi ? 3 : 10), y = bmtInt(&m, 85) + 15;
    int sx = BRP_S[gi ? 10 + sh : sh][0], sz = BRP_S[gi ? 10 + sh : sh][1], M = 8 - (sx + sz + 2) / 4; if (M < 1) M = 1;
    int oo = bmtInt(&m, M), X = cx * 16, Z = cz * 16, C[4][2];
    for (int i = 0; i < 4; i++) { int x = i & 1 ? sx : 0, z = i & 2 ? (mi ? -sz : sz) : 0; C[i][0] = r == 0 ? x : r == 1 ? -z : r == 2 ? -x : z; C[i][1] = r == 0 ? z : r == 1 ? x : r == 2 ? -z : -x; }
    int x0 = C[3][0] < 0 ? C[3][0] : 0, x1 = C[3][0] > 0 ? C[3][0] : 0, z0 = C[3][1] < 0 ? C[3][1] : 0, z1 = C[3][1] > 0 ? C[3][1] : 0;
    int mx = X + x0 + (x1 - x0 + 1) / 2, mz = Z + z0 + (z1 - z0 + 1) / 2;
    int R[4] = { mx - 13, mz - 13, mx + 13, mz + 13 }; for (int i = 0; i < 4; i++) { int x = X + C[i][0], z = Z + C[i][1]; if (x < R[0]) R[0] = x; if (x > R[2]) R[2] = x; if (z < R[1]) R[1] = z; if (z > R[3]) R[3] = z; }
    static int S[25][24][3], N[25]; bnLazy(seed, cx - BNW / 2, cz - BNW / 2); for (int i = 0; i < 25; i++) N[i] = bnSprings(seed, cx + i / 5 - 2, cz + i % 5 - 2, R, S[i]);
    bnBsd = seed; bnFlz = 1; bnFortChunk(seed, cx, cz);
    for (; y > 15; y--) { int n = 0; for (int i = 0; i < 4; i++) n += bnBlock(X + C[i][0], y - 1, Z + C[i][1]) == 1; if (n >= 3) break; }
    static int16_t T[27][27]; memset(T, -1, sizeof T); BNP p = { cx, cz, mx, mz, oo, pocket, y };
    { const uint8_t *q = BRP_C[gi ? 10 + sh : sh]; int x = q[0], z = mi ? -q[2] : q[2]; o[6] = X + (r == 0 ? x : r == 1 ? -z : r == 2 ? -x : z); o[7] = y + q[1]; o[8] = Z + (r == 0 ? z : r == 1 ? x : r == 2 ? -z : -x); }
    o[0] = gi; o[1] = sh + 1; o[2] = r; o[3] = mi; o[4] = y; o[5] = bpSeed(&p, &m, T, 0);
    o[9] = bpOrder(&p, &m, T, o[5], C, S, N, seed); bnFon = 0; bnFlz = 0;
}
/* ---------- 베드락 네더 화석 ----------
 * 게임 파일(feature_rules/soulsand_valley_fossil_surface_feature.json)의 규칙. 장식마다 씨앗 = ((m<<6)+(m>>2)+이름 해시+0x9e3779b9) ^ m, m은 청크 씨앗.
 * 이름 해시 = FNV-1 64비트의 아래 32비트. 화석은 이름 "minecraft:soulsand_valley_fossil_surface_feature" → 2636908930
 * 값 0: 짝수면 생김, 회전(0 또는 180도)에도 다시 씀. 값 1: x(16)와 종류(14). 값 2: z. 값 3: 시작 높이 32 + (값 % 93) */
static const uint8_t BNF_S[14][3] = { {4,4,5},{5,1,5},{3,4,2},{3,4,1},{2,5,1},{7,5,5},{4,6,5},{3,5,1},{3,5,5},{3,7,1},{5,5,7},{4,4,3},{4,5,6},{7,7,6} };
/* 난수와 바이옴만: v = 종류, 회전, x, z, 시작 높이, 네 귀퉁이까지의 거리(부호 있음) */
static int bnFosDraw(uint64_t seed, int cx, int cz, int *q) {
    static uint32_t ls, a, b; static int ok = 0; BMT m;
    if (!ok || ls != (uint32_t)seed) { bmtSeed(&m, (uint32_t)seed); a = (bmtNext(&m) >> 1) | 1; b = (bmtNext(&m) >> 1) | 1; ls = (uint32_t)seed; ok = 1; }
    uint32_t j = (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed; bmtSeed(&m, ((j << 6) + (j >> 2) + 2636908930u) ^ j);
    uint32_t v0 = bmtNext(&m), v1 = bmtNext(&m), v2 = bmtNext(&m), v3 = bmtNext(&m);
    if (v0 & 1) return 0;
    int r = v0 & 3, t = v1 % 14, x = cx * 16 + (int)(v1 & 15), z = cz * 16 + (int)(v2 & 15), y = 32 + (int)(v3 % 93), g = r ? -1 : 1, w = BNF_S[t][0] - 1, d = BNF_S[t][2] - 1;
    if (bedrockNetherBlock(seed, cx * 16 + 15, cz * 16 + 15) != soul_sand_valley) return 0;   /* 바이옴은 청크의 (15, 15) 칸에서 봄 (월드 화석 147개 모두 일치) */
    q[0] = t; q[1] = r; q[2] = x; q[3] = z; q[4] = y; q[5] = g * w; q[6] = g * d; return 1;
}
static void bnLazy(uint64_t seed, int cx0, int cz0) {
    static int X, Z, ok = 0; static uint32_t S; bnInit(seed);
    if (ok && X == cx0 && Z == cz0 && S == (uint32_t)seed && !bnWok) { bnX0 = X; bnZ0 = Z; return; }
    X = bnX0 = cx0; Z = bnZ0 = cz0; S = (uint32_t)seed; ok = 1; bnWok = 0; memset(bnLH, 0, sizeof bnLH); memset(bnV, 0, sizeof bnV);
    memset(bnNeed, 0, sizeof bnNeed);
    for (int c = 1; c < BNW - 1; c++) for (int e = 1; e < BNW - 1; e++) { int q[7]; if (!bnFosDraw(seed, cx0 + c, cz0 + e, q)) continue;
        for (int n = 0; n < 4; n++) bnNeed[((q[2] + (n & 1 ? q[5] : 0)) >> 4) - cx0][((q[3] + (n & 2 ? q[6] : 0)) >> 4) - cz0] = 1; }
    bnLz = 1; bnCaves(seed, cx0, cz0); bnLz = 0;
}
static void bnLazyCol(uint64_t seed, int x, int z, uint8_t *o) {   /* 기둥 하나: 0 빈칸, 1 땅, 2 용암 */
    int lx = x - bnX0 * 16, lz = z - bnZ0 * 16; const uint8_t *v = bnV[lx >> 4][lz >> 4] + BNI(lx & 15, lz & 15, 0);
    for (int y = 0; y < 127; y++) o[y] = bnDens(lx, y, lz) > 0 ? 1 : y < 32 ? 2 : 0; o[127] = 1;
    bnSurfCol(o, bedrockNetherBlock(seed, x, z));
    for (int y = 0; y < 128; y++) o[y] = o[y] == 1 && v[y] ? 0 : o[y] == 3 ? 1 : o[y];
}
/* ---------- 베드락 네더 용암 샘 (옛 장식 묶음, 청크 난수를 처음부터 차례로 씀. 자바 1.12와 같은 순서) ----------
 *  샘 8개: x+8, %120+4, z+8 / 불: (%(%10+1))+1 묶음, 하나에 387개 / 발광석: %(%10+1)개(높이 %120+4) + 10개(%128), 자라면 7,500개 더 씀(빈칸이고 위가 네더랙)
 *  버섯·광석 등 1,256개 / 갇힌 샘 16개: x, %108+10, z. 26.71 월드에서 400청크 중 399개의 순번이 맞음 (2026-12-28)
 *  샘 조건: 위가 네더랙, 나머지 다섯 칸이 모두 네더랙 (앞의 8개는 네 칸이 네더랙이고 한 칸이 빈 곳도) */
static int bnHaveX, bnHaveZ; static uint32_t bnHaveS; static uint8_t bnHave[BNW][BNW];
static void bnEnsure(uint64_t seed, int X, int Z) {   /* 청크의 굴이 아직 안 파였으면 마저 계산 */
    int i = X - bnX0, k = Z - bnZ0; if (i < 0 || k < 0 || i >= BNW || k >= BNW || bnNeed[i][k]) return;
    if (bnHaveX != bnX0 || bnHaveZ != bnZ0 || bnHaveS != (uint32_t)seed) { bnHaveX = bnX0; bnHaveZ = bnZ0; bnHaveS = (uint32_t)seed; memset(bnHave, 0, sizeof bnHave); }
    if (bnHave[i][k]) return; bnHave[i][k] = 1;
    uint8_t t[BNW][BNW]; memcpy(t, bnNeed, sizeof t); memset(bnNeed, 0, sizeof bnNeed); bnNeed[i][k] = 1; bnLz = 1; bnCaves(seed, bnX0, bnZ0); bnLz = 0; memcpy(bnNeed, t, sizeof t);
}
static int bnMat(uint64_t seed, int x, int y, int z) {   /* 0 빈칸, 1 네더랙, 2 용암, 3 겉흙(영혼 모래 등), 4 모름 */
    static uint8_t C[64][128]; static int kx[64], kz[64]; static uint32_t ks[64]; static uint8_t ok[64];
    int X = x >> 4, Z = z >> 4; if (y < 0 || y > 126 || X < bnX0 || Z < bnZ0 || X >= bnX0 + BNW || Z >= bnZ0 + BNW) return 4;
    int h = (x * 5 + z * 3) & 63; if (!ok[h] || kx[h] != x || kz[h] != z || ks[h] != (uint32_t)seed) {
        bnEnsure(seed, X, Z); int lx = x - bnX0 * 16, lz = z - bnZ0 * 16; const uint8_t *v = bnV[lx >> 4][lz >> 4] + BNI(lx & 15, lz & 15, 0); uint8_t *o = C[h];
        for (int q = 0; q < 127; q++) o[q] = bnDens(lx, q, lz) > 0 ? 1 : q < 32 ? 2 : 0; o[127] = 1; bnSurfCol(o, bedrockNetherBlock(seed, x, z));
        for (int q = 0; q < 127; q++) if (o[q] == 1 && v[q]) o[q] = 0;
        ok[h] = 1; kx[h] = x; kz[h] = z; ks[h] = (uint32_t)seed; }
    return C[h][y];
}
static int bnSpringOk(uint64_t seed, const int *p, int open) {
    static const int D[5][3] = { {1,0,0}, {-1,0,0}, {0,0,1}, {0,0,-1}, {0,-1,0} }; int n = 0, a = 0;
    if (bnMat(seed, p[0], p[1] + 1, p[2]) != 1) return 0; int c = bnMat(seed, p[0], p[1], p[2]); if (c > 1) return 0;
    for (int i = 0; i < 5; i++) { int q = bnMat(seed, p[0] + D[i][0], p[1] + D[i][1], p[2] + D[i][2]); n += q == 1; a += q == 0; }
    return n == 5 || (open && n == 4 && a == 1);
}
/* 기둥 네 개에 이 청크가 먼저 붙인 불이 닿으면 K를 1(막힌 칸)로 바꿈. 한 묶음은 64번, 차례는 z, y, x (월드 146/146). top[i]에만 표시: 불은 땅은 아니지만 빈칸도 아님 */
static void bnFires(uint64_t seed, int cx, int cz, int C[4][2], uint8_t F[4][128]) {
    BMT m; bmtSeed(&m, (uint32_t)seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1; bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed);
    memset(F, 0, 4 * 128); for (int i = 0; i < 24; i++) bmtNext(&m);
    int q = (int)(bmtNext(&m) % 10u) + 1, c = (int)(bmtNext(&m) % (uint32_t)q) + 1;
    for (int i = 0; i < c; i++) { int x = cx * 16 + 8 + (int)(bmtNext(&m) & 15), y = (int)(bmtNext(&m) % 120u) + 4, z = cz * 16 + 8 + (int)(bmtNext(&m) & 15);
        for (int t = 0; t < 64; t++) { int Z = z + (int)(bmtNext(&m) & 7); Z -= (int)(bmtNext(&m) & 7); int Y = y + (int)(bmtNext(&m) & 3); Y -= (int)(bmtNext(&m) & 3); int X = x + (int)(bmtNext(&m) & 7); X -= (int)(bmtNext(&m) & 7);
            for (int j = 0; j < 4; j++) if (C[j][0] == X && C[j][1] == Z && Y > 0 && Y < 127) F[j][Y] = 1; } }
}
/* 기둥 네 개 C의 [lo, hi] 높이에 이 청크가 먼저 놓은 용암이 있으면 1 */
static int bnLavaHit(uint64_t seed, int cx, int cz, int C[4][2], int lo, int hi) {
    BMT m, s; bmtSeed(&m, (uint32_t)seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1; bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed);
    #define BNHIT(p) (p[1] >= lo && p[1] <= hi && ((p[0] == C[0][0] && p[2] == C[0][1]) || (p[0] == C[1][0] && p[2] == C[1][1]) || (p[0] == C[2][0] && p[2] == C[2][1]) || (p[0] == C[3][0] && p[2] == C[3][1])))
    int p[3]; for (int i = 0; i < 8; i++) { p[0] = cx * 16 + 8 + (int)(bmtNext(&m) & 15); p[1] = (int)(bmtNext(&m) % 120u) + 4; p[2] = cz * 16 + 8 + (int)(bmtNext(&m) & 15); if (BNHIT(p) && bnSpringOk(seed, p, 1)) return 1; }
    int q = (int)(bmtNext(&m) % 10u) + 1, c = (int)(bmtNext(&m) % (uint32_t)q) + 1; for (int i = 0; i < 387 * c; i++) bmtNext(&m);
    q = (int)(bmtNext(&m) % 10u) + 1; int g = (int)(bmtNext(&m) % (uint32_t)q);
    /* 발광석이 몇 개 자랐든 걸릴 수 없으면 땅을 볼 것도 없음 */
    int may = 0; s = m; for (int i = 0; i < 3 * (g + 10) + 1256; i++) bmtNext(&s);
    for (int k = 0; k < 3 && !may; k++) { for (int i = 0; i < 16; i++) { p[0] = cx * 16 + (int)(bmtNext(&s) & 15); p[1] = (int)(bmtNext(&s) % 108u) + 10; p[2] = cz * 16 + (int)(bmtNext(&s) & 15); if (BNHIT(p)) may = 1; } for (int i = 0; i < 7452; i++) bmtNext(&s); }
    if (!may) return 0;
    for (int i = 0; i < g + 10; i++) { int x = cx * 16 + 8 + (int)(bmtNext(&m) & 15), y = i < g ? (int)(bmtNext(&m) % 120u) + 4 : (int)(bmtNext(&m) & 127), z = cz * 16 + 8 + (int)(bmtNext(&m) & 15);
        if (bnMat(seed, x, y, z) == 0 && bnMat(seed, x, y + 1, z) == 1) for (int k = 0; k < 7500; k++) bmtNext(&m); }
    for (int i = 0; i < 1256; i++) bmtNext(&m);
    for (int i = 0; i < 16; i++) { p[0] = cx * 16 + (int)(bmtNext(&m) & 15); p[1] = (int)(bmtNext(&m) % 108u) + 10; p[2] = cz * 16 + (int)(bmtNext(&m) & 15); if (BNHIT(p) && bnSpringOk(seed, p, 0)) return 1; }
    return 0;
}
static int bedNetherFossil(uint64_t seed, int cx, int cz, int32_t *o) {
    int q[7]; if (!bnFosDraw(seed, cx, cz, q)) return 0;
    int wx = (cx >= 0 ? cx / 5 : -((-cx + 4) / 5)) * 5 - 1, wz = (cz >= 0 ? cz / 5 : -((-cz + 4) / 5)) * 5 - 1; bnLazy(seed, wx, wz);
    int t = q[0], r = q[1], x = q[2], z = q[3], y = q[4];
    int C[4][2] = { {x, z}, {x + q[5], z}, {x, z + q[6]}, {x + q[5], z + q[6]} };
    /* 아래 네 귀퉁이는 땅, 위 네 귀퉁이는 빈칸인 곳까지 내려감 (키가 1인 2번 화석은 그런 곳이 없어서 안 생김). 가장 낮은 자리는 34 */
    int h = BNF_S[t][1]; if (y + h > 127) return 0;   /* 시작 자리가 세계 꼭대기(128)를 넘으면 아예 안 생김 (월드 16개의 가짜 37곳이 이것, 있는 1,683곳에는 하나도 없음) */
    uint8_t K[4][128]; for (int i = 0; i < 4; i++) bnLazyCol(seed, C[i][0], C[i][1], K[i]);
    for (int i = 0; i < 4; i++) { int X = C[i][0] >> 4, Z = C[i][1] >> 4, u = 0;   /* 네더 요새 조각이 먼저 놓임. 이웃 청크의 것도 보는 편이 더 맞음 */
        for (int j = 0; j < i; j++) if (C[j][0] >> 4 == X && C[j][1] >> 4 == Z) u = 1; if (u) continue;
        bnFlz = 1; bnFortChunk(seed, X, Z); bnFlz = 0; if (!bnFon) continue; bnFon = 0;
        for (int j = i; j < 4; j++) if (C[j][0] >> 4 == X && C[j][1] >> 4 == Z) for (int q = 0; q < 127; q++) { int f = bnF[BNI(C[j][0] & 15, C[j][1] & 15, q)]; if (f) K[j][q] = f == 1; } }
    uint8_t F[4][128]; bnFires(seed, cx, cz, C, F);   /* 위 귀퉁이에 불이 있으면 (빈칸이고 바로 아래가 땅인 칸) 빈칸이 아님 */
    for (; y > 33; y--) { int k = 0; for (int i = 0; i < 4; i++) { int u = y + h - 2; k += K[i][y - 1] == 1 && (u > 127 || (K[i][u] != 1 && !(F[i][u] && K[i][u] == 0 && K[i][u - 1] == 1))); } if (k == 4) break; }
    o[0] = t; o[1] = r; o[2] = x; o[3] = y; o[4] = z; if (y <= 33 || y + h - 2 > 127) return 0;   /* 천장에 걸리면 안 생김 */
    return !bnLavaHit(seed, cx, cz, C, y - 1, q[4] - 1);   /* 내려가다 아래 귀퉁이가 용암에 닿으면 통째로 취소 (월드 14곳 모두) */
}
/* 청크 하나가 놓는 용암 (땅을 보고 실제로 생기는 것만). R: 볼 네모 x0 z0 x1 z1. 24개까지 */
#define BNIN(p) ((p)[0] >= R[0] && (p)[2] >= R[1] && (p)[0] <= R[2] && (p)[2] <= R[3])
static int bnSprings(uint64_t seed, int cx, int cz, const int *R, int (*o)[3]) {
    if (cx * 16 > R[2] || cz * 16 > R[3] || cx * 16 + 23 < R[0] || cz * 16 + 23 < R[1]) return 0;
    BMT m; int n = 0; bmtSeed(&m, (uint32_t)seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1; bmtSeed(&m, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)seed); int p[3];
    for (int i = 0; i < 8; i++) { p[0] = cx * 16 + 8 + (int)(bmtNext(&m) & 15); p[1] = (int)(bmtNext(&m) % 120u) + 4; p[2] = cz * 16 + 8 + (int)(bmtNext(&m) & 15); if (BNIN(p) && bnSpringOk(seed, p, 1)) memcpy(o[n++], p, sizeof p); }
    int q = (int)(bmtNext(&m) % 10u) + 1, c = (int)(bmtNext(&m) % (uint32_t)q) + 1; for (int i = 0; i < 387 * c; i++) bmtNext(&m);
    q = (int)(bmtNext(&m) % 10u) + 1; int g = (int)(bmtNext(&m) % (uint32_t)q);
    for (int i = 0; i < g + 10; i++) { int x = cx * 16 + 8 + (int)(bmtNext(&m) & 15), y = i < g ? (int)(bmtNext(&m) % 120u) + 4 : (int)(bmtNext(&m) & 127), z = cz * 16 + 8 + (int)(bmtNext(&m) & 15);
        if (bnMat(seed, x, y, z) == 0 && bnMat(seed, x, y + 1, z) == 1) for (int k = 0; k < 7500; k++) bmtNext(&m); }
    for (int i = 0; i < 1256; i++) bmtNext(&m);
    for (int i = 0; i < 16; i++) { p[0] = cx * 16 + (int)(bmtNext(&m) & 15); p[1] = (int)(bmtNext(&m) % 108u) + 10; p[2] = cz * 16 + (int)(bmtNext(&m) & 15); if (BNIN(p) && bnSpringOk(seed, p, 0)) memcpy(o[n++], p, sizeof p); }
    return n;
}
#endif
