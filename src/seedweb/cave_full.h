/* 동굴 입구와 그 아래 동공 (2026-12-27). 기준은 notes의 "동굴 입구 계산 요청", 기준 구현 scripts/ux_ui/cave의 sample.c·types.c와 같은 결과.
 * cave_full(타일 x, 타일 z): 256칸 타일의 입구 수. cave_full_ptr()에 입구마다 정수 8개
 *   [0] x  [1] 땅 맨 위 y  [2] z  [3] flag  [4] 동공 부피(블록)  [5] 그중 물  [6] 그중 용암  [7] 입구 기둥 중 잠김 수
 * flag: 0~7 가장 깊은 기둥의 깊이, 8~19 입구 기둥 수(하나가 16칸²), 20~22 타입, 23~24 동공 크기(0 작음 1 중간 2 큼), 25 입구 침수, 26 동공 침수
 *       27 동공을 계산했으면 1
 * cave_lite(1)이면 동공과 타입을 건너뜀 (시드 찾기: 넓이만 씀). 못 하는 버전이면 -1 */
#define CF_STEP 2                 /* 동공은 2칸 간격 */
#define CF_R 32                   /* 입구 가운데에서 가로 32칸 (64x64) */
#define CF_N (2 * CF_R / CF_STEP)
#define CF_H (400 / CF_STEP)
#define CF_E 8                    /* 타일 밖으로 더 보는 기둥 (8개 = 32칸) */
#define CF_W (64 + 2 * CF_E)
static uint8_t cfKind[CF_W * CF_W]; static short cfTop[CF_W * CF_W], cfBot[CF_W * CF_W];   /* 종류 0 없음 1 마름 2 안에 물 3 맨 위부터 물 4 바닥이 용암 255 아직 안 봄 */
static uint8_t cfCell[CF_H][CF_N][CF_N]; static int cfQ[CF_H * CF_N * CF_N], cfOut[1024 * 8];
static int cfTX, cfTZ, cfHi, cfT;

/* 기둥 하나 (자바·베드락 같음. 땅을 파는 방법만 다르고, 그것은 blockAt과 ensureCarve3D가 가름). 동굴이 없을 때의 땅 맨 위에서 바닥까지. 물은 지나서 잼 */
static int cfColumn(int x, int z, short *tp, short *bo) {
    if (prelimSurf(x - 2, z - 2) < 40) return 0;   /* 깊은 바다 밑은 제외 */
    int y = surfaceY(x, z) + 24; if (y > 319) y = 319;
    blockAt(x, y, z); while (lastTer > 0 && y < 319) { y += 8; if (y > 319) y = 319; blockAt(x, y, z); }
    int b = B_AIR; while (y > -64) { b = blockAt(x, y, z); if (lastTer > 0) break; y--; }
    if (y <= -64 || b == B_SOLID || b == B_LAVA) return 0;
    int ter = y, top = b, wet = 0, kind = 1;
    for (; y > -64; y--) { b = blockAt(x, y, z); if (b == B_SOLID) break; if (b == B_LAVA) { kind = 4; break; } if (b == B_WATER) wet = 1; }
    if (ter - y < 8) return 0;
    *tp = ter; *bo = y; return wet ? top == B_WATER ? 3 : 2 : kind;
}
static int cfOK(void) { return G.mc >= MC_1_18; }
static int cfLite = 0; __attribute__((export_name("cave_lite"))) void cave_lite(int v) { cfLite = v; }
static int cfX0, cfZ0;
static int cfAt(int k) { if (cfKind[k] == 255) cfKind[k] = cfColumn(cfX0 + k % CF_W * 4 + 2, cfZ0 + k / CF_W * 4 + 2, &cfTop[k], &cfBot[k]); return cfKind[k]; }
static void cfTry(int i, int j, int k) {
    if (i < 0 || j < 0 || k < 0 || i >= CF_N || j >= CF_N || k >= cfHi || cfCell[k][j][i]) return;
    int b = blockAt(cfTX + i * CF_STEP + CF_STEP / 2, k * CF_STEP - 64 + CF_STEP / 2, cfTZ + j * CF_STEP + CF_STEP / 2);
    int s = b == B_SOLID || lastTer <= 0 ? 1 : b == B_AIR ? 2 : b == B_WATER ? 3 : 4;   /* 땅 위의 하늘과 바다는 동공이 아님 */
    cfCell[k][j][i] = s; if (s > 1) cfQ[cfT++] = (k * CF_N + j) * CF_N + i;
}
static int cfType(int b) { return b == dripstone_caves ? 1 : b == lush_caves ? 2 : b == deep_dark ? 3 : b == sulfur_caves ? 4 : b == ice_caves ? 5 : 0; }
__attribute__((export_name("cave_full_ptr"))) int *cave_full_ptr(void) { return cfOut; }
__attribute__((export_name("cave_full"))) int cave_full(int tx, int tz) {
    static uint8_t seen[CF_W * CF_W]; static int st[CF_W * CF_W], gr[CF_W * CF_W]; int cnt = 0;
    if (!cfOK()) return -1;
    ensureTN(); tileMargin(32); if (!G_ED) c3Raw = 1;   /* 자바: 폐광은 나중에 놓이므로 뺀 땅. 베드락은 폐광까지 파인 땅 */
    if (!G_ED) jbChk();
    int bury = !G_ED && G.mc >= MC_26_4 && jbNR > 0; if (bury) jdBury(tx * 256, tz * 256);   /* 마을·회당·고대 도시가 메우거나 비운 땅 (jb_set으로 알려 준 것) */
    ensureCarve3D(tx * 256, tz * 256); if (ccx0 != tx * 64 - CCB || ccz0 != tz * 64 - CCB) cornerReset(tx * 64, tz * 64);
    cfX0 = tx * 256 - CF_E * 4; cfZ0 = tz * 256 - CF_E * 4; memset(cfKind, 255, sizeof cfKind); memset(seen, 0, sizeof seen);
    for (int c0 = 0; c0 < 4096 && cnt < 1024; c0++) {
        int k0 = ((c0 >> 6) + CF_E) * CF_W + (c0 & 63) + CF_E; if (seen[k0] || !cfAt(k0)) continue;
        /* 이어진 기둥끼리 묶음. 타일 경계를 넘으면 밖의 기둥도 봄 (넓이가 잘리지 않고, 양쪽 타일에 두 번 나오지 않게) */
        int n = 0, sp = 0, best = k0, bd = 0, sunk = 0, out = 0; st[sp++] = k0; seen[k0] = 1;
        #define CF_IN(q) ((q) % CF_W >= CF_E && (q) % CF_W < CF_E + 64 && (q) / CF_W >= CF_E && (q) / CF_W < CF_E + 64)
        while (sp) {
            int q = st[--sp], d = cfTop[q] - cfBot[q], qi = q % CF_W, qj = q / CF_W; gr[n++] = q; sunk += cfKind[q] == 3; if (d > bd) { bd = d; best = q; } if (!CF_IN(q)) out = 1;
            for (int dj = -1; dj <= 1; dj++) for (int di = -1; di <= 1; di++) { int a = qi + di, b = qj + dj, m = b * CF_W + a; if (a >= 0 && b >= 0 && a < CF_W && b < CF_W && !seen[m] && cfAt(m)) { seen[m] = 1; st[sp++] = m; } }
        }
        if (out) {   /* 두 타일에 걸친 입구: 가장 깊은 기둥(같으면 북쪽, 서쪽)이 있는 타일의 것 */
            for (int g = 0; g < n; g++) if (cfTop[gr[g]] - cfBot[gr[g]] == bd && (cfTop[best] - cfBot[best] < bd || gr[g] < best)) best = gr[g];
            if (!CF_IN(best)) continue;
        }
        if (!((n >= 3 && bd >= 12) || bd >= 20)) continue;   /* 얕거나 아주 작은 것은 움푹 팬 곳일 때가 많아서 뺌 */
        int x = cfX0 + best % CF_W * 4 + 2, z = cfZ0 + best / CF_W * 4 + 2, ty = cfTop[best];
        /* 동공: 입구 기둥에서 시작해 이어진 빈칸·물·용암을 채움 */
        cfTX = x - CF_R; cfTZ = z - CF_R; cfHi = (ty + 64) / CF_STEP + 1; if (cfHi > CF_H) cfHi = CF_H; cfT = 0; if (!cfLite) memset(cfCell, 0, (size_t)cfHi * CF_N * CF_N);
        if (!cfLite) for (int g = 0; g < n; g++) { int q = gr[g], a = cfX0 + q % CF_W * 4 + 2 - cfTX, b = cfZ0 + q / CF_W * 4 + 2 - cfTZ; if (a >= 0 && b >= 0) for (int y = cfTop[q]; y > cfBot[q]; y -= CF_STEP) cfTry(a / CF_STEP, b / CF_STEP, (y + 64) / CF_STEP); }
        int wat = 0, lav = 0;
        for (int h = 0; h < cfT; h++) { int q = cfQ[h], i = q % CF_N, j = q / CF_N % CF_N, k = q / CF_N / CF_N, s = cfCell[k][j][i]; wat += s == 3; lav += s == 4; cfTry(i - 1, j, k); cfTry(i + 1, j, k); cfTry(i, j - 1, k); cfTry(i, j + 1, k); cfTry(i, j, k - 1); cfTry(i, j, k + 1); }
        /* 타입: 동공에서 고르게 뽑은 100~200곳 */
        int kc[6] = { 0 }, kt = 0; for (int m = 0; m < cfT; m += cfT / 200 + 1) { int q = cfQ[m]; kc[cfType(biome_at(cfTX + q % CF_N * CF_STEP + CF_STEP / 2, cfTZ + q / CF_N % CF_N * CF_STEP + CF_STEP / 2, q / CF_N / CF_N * CF_STEP - 64))]++; }
        for (int m = 1; m < 6; m++) if (kc[m] && (!kt || kc[m] > kc[kt])) kt = m;
        int u = CF_STEP * CF_STEP * CF_STEP, vol = cfT * u, *o = cfOut + cnt++ * 8;
        o[0] = x; o[1] = ty; o[2] = z; o[4] = vol; o[5] = wat * u; o[6] = lav * u; o[7] = sunk;
        o[3] = (bd > 255 ? 255 : bd) | (n > 4095 ? 4095 : n) << 8 | kt << 20 | (vol < 20000 ? 0 : vol < 80000 ? 1 : 2) << 23 | (sunk * 2 >= n) << 25 | (cfT && wat * 2 >= cfT) << 26 | !cfLite << 27;
    }
    if (bury && jdBuryOn) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); jdBuryOn = 0; }
    tileMargin(16); c3Raw = 0; c3dirty = 1; return cnt;
}
