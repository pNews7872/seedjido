/* 자바 던전 (MonsterRoomFeature): 상자 자리·상자 씨앗·몹 종류까지 게임과 같은 순서로 계산. 26.4.1 서버 코드와 월드로 확인 (2026-12-23)
 * seedwasm3.c 안에서 tryDungeonB 다음에 포함됨 (blockAt, features_tile의 난수 순서를 같이 씀) */
static int jdBox[32][6], jdBoxN = 0;                       /* 같은 청크에서 먼저 생긴 던전의 방: 안은 공기 */
static int jdChest[8][3], jdChestN = 0; static uint64_t jdSeed[8];
static int jdBlock(int x, int y, int z) {
    for (int i = 0; i < jdBoxN; i++) { const int *b = jdBox[i]; if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) return B_AIR; }
    return blockAt(x, y, z);
}
/* 한 번 시도. 실패 -1, 성공하면 몹 종류(0 스켈레톤, 1·2 좀비, 3 거미). 상자는 jdChest·jdSeed에 */
static int tryDungeonJ(Xoroshiro *xr, int x, int y, int z, int *openOut) {
    int j = xNextIntJ(xr, 2) + 2, i1 = xNextIntJ(xr, 2) + 2;
    int k = -j - 1, l = j + 1, j1 = -i1 - 1, k1 = i1 + 1, open = 0;
    for (int dx = k; dx <= l; dx++) for (int dy = -1; dy <= 4; dy++) for (int dz = j1; dz <= k1; dz++) {
        if (dy > 0 && dy < 4) continue;
        int edge = dx == k || dx == l || dz == j1 || dz == k1;
        if (dy == 0 && !edge) continue;
        int b = jdBlock(x + dx, y + dy, z + dz);
        if (dy != 0) { if (b != B_SOLID) return -1; continue; }
        if (b == B_AIR && jdBlock(x + dx, y + 1, z + dz) == B_AIR) open++;
    }
    if (open < 1 || open > 5) return -1;
    /* 바닥: 그 아래가 단단한 칸마다 이끼 낀 조약돌 난수 1개 */
    for (int dx = k; dx <= l; dx++) for (int dz = j1; dz <= k1; dz++) if (jdBlock(x + dx, y - 2, z + dz) == B_SOLID) xNextIntJ(xr, 4);
    /* 상자 2개 × 3번: 빈칸이고 네 옆 가운데 단단한 칸이 딱 하나. 먼저 놓인 상자도 단단한 칸으로 셈 */
    static const int DX[4] = {1, -1, 0, 0}, DZ[4] = {0, 0, 1, -1};
    jdChestN = 0;
    for (int c = 0; c < 2; c++) for (int t = 0; t < 3; t++) {
        int px = x + xNextIntJ(xr, j * 2 + 1) - j, pz = z + xNextIntJ(xr, i1 * 2 + 1) - i1, n = 0, had = jdChestN > 0;
        if (had && jdChest[0][0] == px && jdChest[0][2] == pz) continue;
        for (int d = 0; d < 4; d++) {
            int nx = px + DX[d], nz = pz + DZ[d];
            if (had && nx == jdChest[0][0] && nz == jdChest[0][2]) n++;
            else if ((nx - x == k || nx - x == l || nz - z == j1 || nz - z == k1) && jdBlock(nx, y, nz) == B_SOLID) n++;
        }
        if (n != 1) continue;
        jdChest[jdChestN][0] = px; jdChest[jdChestN][1] = y; jdChest[jdChestN][2] = pz; jdSeed[jdChestN++] = xNextLongJ(xr);
        break;
    }
    *openOut = open;
    if (jdBoxN < 32) { int *b = jdBox[jdBoxN++]; b[0] = x - j; b[1] = y; b[2] = z - i1; b[3] = x + j; b[4] = y + 3; b[5] = z + i1; }
    return xNextIntJ(xr, 4);
}
/* 청크 하나의 던전. want가 있으면 그 자리의 던전에서 멈추고 1 (상자는 jdChest에), 없으면 모두 femit */
static int jdChunk(int cx, int cz, const int *want) {
    uint64_t pop = getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16); jdBoxN = 0;
    for (int deep = 0; deep < 2; deep++) {
        Xoroshiro xr; xSetSeed(&xr, pop + 30000 + 2 + deep);
        for (int a = 0, cnt = deep ? 4 : 10; a < cnt; a++) {
            int x = cx * 16 + xNextIntJ(&xr, 16), z = cz * 16 + xNextIntJ(&xr, 16);
            int y = deep ? -58 + xNextIntJ(&xr, 58) : xNextIntJ(&xr, 320), open = 0, mob = tryDungeonJ(&xr, x, y, z, &open);
            if (mob < 0) continue;
            if (!want) femit(x, y, z, 1 | (mob << 4) | (open << 8));
            else if (x == want[0] && z == want[1]) return 1;
        }
    }
    return 0;
}
/* 생성기가 x, z에 있는 던전의 상자: out[i*5] = x, y, z, 씨앗 아래 32비트, 위 32비트. 반환 = 상자 수, 던전이 없으면 -1 */
__attribute__((export_name("java_dchests"))) int java_dchests(int x, int z) {
    if (G_ED || G.mc < MC_1_18) return -1;
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256, w[2] = { x, z };
    ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4);
    if (!jdChunk(fdiv(x, 16), fdiv(z, 16), w)) return -1;
    for (int i = 0; i < jdChestN; i++) { int *o = outBuf + i * 5; o[0] = jdChest[i][0]; o[1] = jdChest[i][1]; o[2] = jdChest[i][2]; o[3] = (int)(uint32_t)jdSeed[i]; o[4] = (int)(jdSeed[i] >> 32); }
    return jdChestN;
}
