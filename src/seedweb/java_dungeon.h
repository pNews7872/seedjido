/* 자바 던전 (MonsterRoomFeature): 상자 자리·상자 씨앗·몹 종류까지 게임과 같은 순서로 계산. 26.4.1 서버 코드와 월드로 확인 (2026-12-23)
 * 먼저 놓이는 용암 호수·정동·폐광은 그 청크의 것만 봄 (옆 청크는 어느 쪽이 먼저 만들어졌는지 시드로 알 수 없음. 정동은 옆 청크 것도 보는 편이 더 맞음)
 * seedwasm3.c 안에서 tryDungeonB 다음에 포함됨 (blockAt, features_tile의 난수 순서를 같이 씀) */
static int jdBox[96][6], jdBoxN = 0;                       /* 같은 청크에서 먼저 생긴 던전의 방: 안은 공기 */
static int jdChest[8][3], jdChestN = 0; static uint64_t jdSeed[8];
static void jdLakes(int cx, int cz, int em); static void jdBury(int x0, int z0); static void jdTileInit(int x0, int z0); static int jdMine(int x, int y, int z);   /* java_mine.h */
static int jdBuryOn; static int jdMFloor(int x, int y, int z);
static int jdCX, jdCZ;
/* 같은 청크에서 던전보다 먼저 놓이는 것: 용암 호수(LAKES), 자수정 정동(LOCAL_MODIFICATIONS), 폐광 */
static int jdLakeN, jdLakeO[18][3]; static uint8_t jdLakeC[18][2048]; static JGeo jdGeo[9]; static int jdGeoN;
/* 먼저 장식된 이웃 (java_order.h). -1이면 순서를 정하지 않은 예전 계산, 0 이상이면 비트마다 이웃 하나: (a + 1) * 3 + b + 1 */
static int jdOrd = -1, jdLakeMax = 2;
static int jdSeen(int x, int z) { int a = (x >> 4) - jdCX, b = (z >> 4) - jdCZ; return a >= -1 && a <= 1 && b >= -1 && b <= 1 && jdOrd >> ((a + 1) * 3 + b + 1) & 1; }
/* 둘레의 정동. 이 청크의 것이 맨 앞: 이웃 것과 겹치면 나중에 놓인 이 청크의 것이 남음. 이웃끼리 겹치면 차례대로(북서쪽부터) 만들 때 남는 쪽을 앞에 둠. 2026-12-27 */
static void jdGeos(int cx, int cz) { if (jdOrd >= 0) { if (jgFind(cx, cz, &jdGeo[jdGeoN])) jdGeoN++; for (int q = 0; q < 9; q++) if (jdOrd >> q & 1 && jdGeoN < 9 && jgFind(cx + q / 3 - 1, cz + q % 3 - 1, &jdGeo[jdGeoN])) jdGeoN++; return; }
    if (jdGeoN < 4 && jgFind(cx, cz, &jdGeo[jdGeoN])) jdGeoN++; for (int a = 1; a >= -1; a--) for (int b = 1; b >= -1; b--) if ((a || b) && jdGeoN < 4 && jgFind(cx + a, cz + b, &jdGeo[jdGeoN])) jdGeoN++; }
static void jdLakeAdd(int x, int y, int z) { if (jdLakeN < jdLakeMax) { int *o = jdLakeO[jdLakeN]; o[0] = x; o[1] = y; o[2] = z; memcpy(jdLakeC[jdLakeN++], lakeCells, 2048); } }
#include "java_pre.h"
static int jdBase(int x, int y, int z) {
    int jv = 0; if (jpN) { int i = jpI(x, y, z); if (i >= 0 && (jv = jpB[i]) & 8) return jpK[jv & 7]; }
    for (int i = 0; i < jdGeoN; i++) { int v = jgAt(&jdGeo[i], x, y, z); if (v) return v == 1 || jgBud(&jdGeo[i], x, y, z) ? B_SOLID : B_AIR; }   /* 자수정 싹도 막힌 칸 */
    if (jv) return jpK[jv];
    for (int i = 0; i < jdLakeN; i++) { int a = x - jdLakeO[i][0], b = y - jdLakeO[i][1], c = z - jdLakeO[i][2]; if (a >= 0 && a < 16 && c >= 0 && c < 16 && b >= 0 && b < 8 && jdLakeC[i][(a * 16 + c) * 8 + b]) return b >= 4 ? B_AIR : B_LAVA; }
    return jwAt(x, y, z);
}
static int jdHole[2048][3], jdHoleN;   /* 먼저 생긴 던전이 벽과 바닥을 지우며 만든 빈칸: 바로 아래가 비어 있던 칸 */
static int jdSol[288][3], jdSolN;   /* 던전 안의 상자·생성기: 막힌 칸 */
static int jdSpn[64][3], jdSpnN = 0;   /* 이 구역 폐광의 거미 생성기: 던전이 지우지 못함 */
static int jdKeep(int x, int y, int z) { for (int i = 0; i < jdSpnN; i++) if (jdSpn[i][0] == x && jdSpn[i][2] == z && jdSpn[i][1] == y) return 1; for (int i = 0; i < jbKN; i++) if (jbK[i][0] == x && jbK[i][2] == z && jbK[i][1] == y) return 1; return 0; }
static int jdBlock(int x, int y, int z) {
    for (int i = 0; i < jdSolN; i++) if (jdSol[i][0] == x && jdSol[i][2] == z && jdSol[i][1] == y) return B_SOLID;
    for (int i = 0; i < jdHoleN; i++) if (jdHole[i][0] == x && jdHole[i][2] == z && jdHole[i][1] == y) return B_AIR;
    for (int i = 0; i < jdBoxN; i++) { const int *b = jdBox[i]; if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) return jdKeep(x, y, z) ? B_SOLID : B_AIR; }
    if ((x >> 4) == jdCX && (z >> 4) == jdCZ) { int m = jbAt(x, y, z); if (!m) m = jdMine(x, y, z); if (m) return m - 1; }   /* 회당은 폐광보다 나중에 놓임 */
    else if (jdOrd > 0 && jdSeen(x, z)) {   /* 먼저 장식된 이웃 청크의 폐광·회당. 이 청크의 정동은 그 뒤에 놓임 */
        int m = jbAt(x, y, z); if (!m) m = jdMine(x, y, z);
        if (m) { if (jdGeoN && jdGeo[0].cx == jdCX && jdGeo[0].cz == jdCZ && jgAt(&jdGeo[0], x, y, z)) return jdBase(x, y, z); return m - 1; } }
    return jdBase(x, y, z);
}
/* 한 번 시도. 실패 -1, 성공하면 몹 종류(0 스켈레톤, 1·2 좀비, 3 거미). 상자는 jdChest·jdSeed에 */
static int tryDungeonJ(Xoroshiro *xr, int x, int y, int z, int *openOut) {
    int j = xNextIntJ(xr, 2) + 2, i1 = xNextIntJ(xr, 2) + 2;
    int k = -j - 1, l = j + 1, j1 = -i1 - 1, k1 = i1 + 1, open = 0;
    /* 가장자리의 뚫린 칸부터 셈: 게임과 차례는 달라도 난수를 안 써서 결과가 같고 빨리 탈락함 */
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz += (dx == k || dx == l) ? 1 : k1 - j1)
        if (jdBlock(x + dx, y, z + dz) == B_AIR && jdBlock(x + dx, y + 1, z + dz) == B_AIR && ++open > 5) return -1;
    if (open < 1) return -1;
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) if (jdBlock(x + dx, y - 1, z + dz) != B_SOLID || jdBlock(x + dx, y + 4, z + dz) != B_SOLID) return -1;
    /* 바닥: 그 아래가 단단한 칸마다 이끼 낀 조약돌 난수 1개 */
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) if (jdBlock(x + dx, y - 2, z + dz) == B_SOLID) xNextIntJ(xr, 4);
    /* 상자 2개 × 3번: 빈칸이고 네 옆 가운데 단단한 칸이 딱 하나. 먼저 놓인 상자도 단단한 칸으로 셈 */
    static const int DX[4] = {1, -1, 0, 0}, DZ[4] = {0, 0, 1, -1};
    jdChestN = 0;
    for (int c = 0; c < 2; c++) for (int t = 0; t < 3; t++) {
        int px = x + xNextIntJ(xr, j * 2 + 1) - j, pz = z + xNextIntJ(xr, i1 * 2 + 1) - i1, n = 0, had = jdChestN > 0;
        if (had && jdChest[0][0] == px && jdChest[0][2] == pz) continue;
        if (jdKeep(px, y, pz)) continue;
        for (int d = 0; d < 4; d++) {
            int nx = px + DX[d], nz = pz + DZ[d];
            if (had && nx == jdChest[0][0] && nz == jdChest[0][2]) n++;
            else if ((nx - x == k || nx - x == l || nz - z == j1 || nz - z == k1) && jdBlock(nx, y, nz) == B_SOLID) n++;
            else if (jdKeep(nx, y, nz)) n++;
        }
        if (n != 1) continue;
        jdChest[jdChestN][0] = px; jdChest[jdChestN][1] = y; jdChest[jdChestN][2] = pz; jdSeed[jdChestN++] = xNextLongJ(xr);
        break;
    }
    *openOut = open;
    int hn = jdHoleN; for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) for (int dy = -1; dy <= 3; dy++) if ((dx == k || dx == l || dz == j1 || dz == k1 || dy == -1) && jdBlock(x + dx, y + dy - 1, z + dz) != B_SOLID && hn < 2048) { int *o = jdHole[hn++]; o[0] = x + dx; o[1] = y + dy; o[2] = z + dz; }
    jdHoleN = hn;
    for (int c = 0; c <= jdChestN && jdSolN < 288; c++) { int *o = jdSol[jdSolN++]; if (c < jdChestN) memcpy(o, jdChest[c], sizeof jdSol[0]); else { o[0] = x; o[1] = y; o[2] = z; } }
    if (jdBoxN < 96) { int *b = jdBox[jdBoxN++]; b[0] = x - j; b[1] = y; b[2] = z - i1; b[3] = x + j; b[4] = y + 3; b[5] = z + i1; }
    return xNextIntJ(xr, 4);
}
static void joChests(int i);
/* 청크 하나의 던전. want가 있으면 그 자리의 던전에서 멈추고 1 (상자는 jdChest에), 없으면 모두 femit */
static int jdChunk(int cx, int cz, const int *want) {
    uint64_t pop = getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16); if (jdOrd < 0) jdBoxN = jdSolN = jdHoleN = 0; jdCX = cx; jdCZ = cz;
    jgNoise(); jdGeoN = 0; { jdGeos(cx, cz); }
    jpChunk(cx, cz);
    for (int deep = 0; deep < 2; deep++) {
        Xoroshiro xr; xSetSeed(&xr, pop + 30000 + 2 + deep);
        for (int a = 0, cnt = deep ? 4 : 10; a < cnt; a++) {
            int x = cx * 16 + xNextIntJ(&xr, 16), z = cz * 16 + xNextIntJ(&xr, 16);
            int y = deep ? -58 + xNextIntJ(&xr, 58) : xNextIntJ(&xr, 320), open = 0, mob = tryDungeonJ(&xr, x, y, z, &open);
            if (mob < 0) continue;
            if (!want) { if (jdOrd >= 0) joChests(featN); femit(x, y, z, 1 | (mob << 4) | (open << 8)); }
            else if (x == want[0] && z == want[1]) return 1;
        }
    }
    return 0;
}
/* 생성기가 x, z에 있는 던전의 상자: out[i*5] = x, y, z, 씨앗 아래 32비트, 위 32비트. 반환 = 상자 수, 던전이 없으면 -1 */
__attribute__((export_name("java_dchests"))) int java_dchests(int x, int z) {
    if (G_ED || G.mc < MC_1_18) return -1;
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256, w[2] = { x, z };
    c3Raw = 1; if (ensureCarve3D(tx, tz) || ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4); jdTileInit(tx, tz); jdBury(tx, tz);
    jdLakes(fdiv(x, 16), fdiv(z, 16), 0); int ok = jdChunk(fdiv(x, 16), fdiv(z, 16), w); int n = 0;
    /* 옆 청크로 넘어간 상자: 그 청크의 폐광 통로나 회당 방이 지나는 칸이면 어느 순서로 만들어져도 남지 않음 (2026-12-27) */
    if (ok) for (int i = 0; i < jdChestN; i++) { int *c = jdChest[i]; if (c[0] >> 4 != jdCX || c[2] >> 4 != jdCZ) { if (jdMine(c[0], c[1], c[2]) || jbAt(c[0], c[1], c[2]) || jdMFloor(c[0], c[1], c[2])) continue; } if (n != i) { memcpy(jdChest[n], c, sizeof jdChest[0]); jdSeed[n] = jdSeed[i]; } n++; }
    if (ok) jdChestN = n;
    jiOn = 0; c3Raw = 0; c3dirty = 1; if (jdBuryOn) { int z0_ = 0; beard_set(&z0_, 0, &z0_, 0, 0); } if (!ok) return -1;
    for (int i = 0; i < jdChestN; i++) { int *o = outBuf + i * 5; o[0] = jdChest[i][0]; o[1] = jdChest[i][1]; o[2] = jdChest[i][2]; o[3] = (int)(uint32_t)jdSeed[i]; o[4] = (int)(jdSeed[i] >> 32); }
    return jdChestN;
}
#include "java_order.h"
