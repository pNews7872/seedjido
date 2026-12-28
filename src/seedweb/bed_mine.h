/* 베드락 폐광을 청크마다 난수까지 그대로 놓음 (던전 판정용). 2026-12-27
 * 난수 = 상자와 같은 청크 난수의 첫 값부터. 뽑는 순서는 자바 MineshaftPieces 와 같음 (통로 천장 무늬 82청크로 확인) */
enum { BM_NONE, BM_AIR, BM_WATER, BM_LAVA, BM_FULL, BM_PLANK, BM_WOOD, BM_FENCE, BM_THIN, BM_WEB };
static uint8_t bmB[384][16][16]; static int bmCX, bmCZ, bmH[16][16];
static int bmBase(int x, int y, int z) {   /* 폐광을 놓기 전의 땅 */
    int a = airOn, c = chOn; airOn = 0; chOn = 0; int t = blockAt(x, y, z); airOn = a; chOn = c; return t;
}
static int bmGet(int x, int y, int z) {   /* 청크 밖이면 공기 */
    if ((x >> 4) != bmCX || (z >> 4) != bmCZ || y < -63 || y > 319) return BM_AIR;
    uint8_t *b = &bmB[y + 64][z & 15][x & 15];
    if (!*b) { int t = bmBase(x, y, z); *b = t == B_AIR ? BM_AIR : t == B_WATER ? BM_WATER : t == B_LAVA ? BM_LAVA : BM_FULL; }
    return *b;
}
static void bmPut(int x, int y, int z, int v) {
    if ((x >> 4) != bmCX || (z >> 4) != bmCZ || y < -63 || y > 319) return;
    int o = bmB[y + 64][z & 15][x & 15]; if (o >= BM_PLANK && o <= BM_FENCE) return;   /* 아직 안 본 칸(0)은 자연 땅이라 볼 필요 없음 */
    bmB[y + 64][z & 15][x & 15] = (uint8_t)v;
}
static int bmSturdy(int b) { return b == BM_FULL || b == BM_PLANK || b == BM_WOOD; }
static int bmFar(int x, int z, int g) { return x < bmCX * 16 - 16 - g || x > bmCX * 16 + 31 + g || z < bmCZ * 16 - 16 - g || z > bmCZ * 16 + 31 + g; }
static int bmIn(int x, int z) { return (x >> 4) == bmCX && (z >> 4) == bmCZ; }
static int bmInterior(int x, int y, int z) {
    if (!bmIn(x, z) || y + 1 < -63 || y + 1 > 319) return 0;
    int *h = &bmH[z & 15][x & 15]; if (*h == -9999) *h = wg_height(x, z);
    return y + 1 < *h;
}
static const BMP *bmP; static BMS bmQ;
static void bmXYZ(int lx, int ly, int lz, int *x, int *y, int *z) { bmsWorld(&bmQ, lx, lz, x, z); *y = bmP->y0 + ly; }
static int bmG(int lx, int ly, int lz) { int x, y, z; bmXYZ(lx, ly, lz, &x, &y, &z); return bmGet(x, y, z); }
static void bmS(int lx, int ly, int lz, int v) { int x, y, z; bmXYZ(lx, ly, lz, &x, &y, &z); bmPut(x, y, z, v); }
static void bmBox(int x0, int y0, int z0, int x1, int y1, int z1, int v) { for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) bmPut(x, y, z, v); }
static void bmFloor(int x, int y, int z) { if (bmInterior(x, y, z) && !bmSturdy(bmGet(x, y, z))) bmB[y + 64][z & 15][x & 15] = BM_PLANK; }
static void bmCorridor(BMT *r) {
    const BMP *p = bmP; int ns = ((p->orient & ~2) ? p->x1 - p->x0 + 1 : p->z1 - p->z0 + 1) / 5, len = ns * 5 - 1, spawner = 0;
    for (int y = 0; y <= 1; y++) for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) bmS(x, y, z, BM_AIR);
    for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) if (!(bmtFloat(r) > 0.8f)) bmS(x, 2, z, BM_AIR);
    if (p->spider) for (int y = 0; y <= 1; y++) for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) {
        if (bmtFloat(r) > 0.6f) continue; int a, b, c; bmXYZ(x, y, z, &a, &b, &c); if (bmInterior(a, b, c)) bmS(x, y, z, BM_WEB); }
    for (int s = 0; s < ns; s++) { int z = 2 + s * 5;
        /* 청크를 놓을 때 게임은 둘레 한 청크까지만 봄. 그보다 먼 마디는 기둥과 거미줄의 난수를 안 씀 (거미줄은 한 칸 더 멀리까지). 월드의 거미 통로로 확인 (2026-12-28) */
        int sq = 1; for (int q = 0; q < 3; q++) { int a, b, c; bmXYZ(q, 3, z, &a, &b, &c); if (bmFar(a, c, 0) || (bmIn(a, c) ? bmGet(a, b, c) == BM_AIR : bmBase(a, b, c) == B_AIR)) sq = 0; }
        if (sq) {
            for (int y = 0; y <= 1; y++) { bmS(0, y, z, BM_FENCE); bmS(2, y, z, BM_FENCE); }
            if (bmtInt(r, 4) == 0) { bmS(0, 2, z, BM_PLANK); bmS(2, 2, z, BM_PLANK); }
            else { for (int x = 0; x <= 2; x++) bmS(x, 2, z, BM_PLANK);
                if (bmtFloat(r) < 0.05f) bmS(1, 2, z - 1, BM_THIN); if (bmtFloat(r) < 0.05f) bmS(1, 2, z + 1, BM_THIN); }
        }
        /* 거미줄과 수레 상자: 자바와 차례·자리가 다름 (월드 폐광 743청크로 확인). 가운데 두 번은 수레 상자 */
        static const int WX[8] = {0, 2, -1, -2, 0, 2, 0, 2}, WZ[8] = {-1, -2, -1, 1, -3, -3, 1, 1};
        for (int k = 0; k < 8; k++) { int a, b, c;
            if (WX[k] < 0) { if (bmtInt(r, 100) == 0) { bmXYZ(k == 2 ? 2 : 0, 0, z + WZ[k], &a, &b, &c); if (bmIn(a, c) && bmGet(a, b, c) == BM_AIR && bmGet(a, b - 1, c) != BM_AIR) bmPut(a, b, c, BM_THIN); } continue; }
            bmXYZ(WX[k], 2, z + WZ[k], &a, &b, &c); if (bmFar(a, c, 1)) continue; int in = bmInterior(a, b, c); float f = bmtFloat(r); if (!in) continue;
            if (f < (k < 2 ? 0.1f : 0.05f)) { int n = 0; static const int D[6][3] = {{0,-1,0},{0,1,0},{0,0,-1},{0,0,1},{-1,0,0},{1,0,0}};
                for (int d = 0; d < 6; d++) { int u = a + D[d][0], v = b + D[d][1], w = c + D[d][2]; if (bmIn(u, w) ? bmSturdy(bmGet(u, v, w)) : 0) n++; }
                if (n >= 2) bmPut(a, b, c, BM_WEB); } }
        if (p->spider && !spawner) { int a, b, c; bmXYZ(1, 0, z - 1 + bmtInt(r, 3), &a, &b, &c); if (bmInterior(a, b, c)) { spawner = 1; bmB[b + 64][c & 15][a & 15] = BM_THIN; } }
    }
    for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) { int a, b, c; bmXYZ(x, -1, z, &a, &b, &c); bmFloor(a, b, c); }
    if (p->rails) for (int z = 0; z <= len; z++) { int a, b, c; bmXYZ(1, -1, z, &a, &b, &c);
        int ok = bmIn(a, c) ? bmSturdy(bmGet(a, b, c)) : 0; if (!ok) continue;
        if (bmtFloat(r) < (bmInterior(a, b + 1, c) ? 0.7f : 0.9f)) bmS(1, 0, z, BM_THIN); }
}
static void bmCrossing(void) {
    int x0 = bmP->x0, x1 = bmP->x1, y0 = bmP->y0, y1 = bmP->y1, z0 = bmP->z0, z1 = bmP->z1;
    if (y1 - y0 > 3) { bmBox(x0 + 1, y0, z0, x1 - 1, y0 + 2, z1, BM_AIR); bmBox(x0, y0, z0 + 1, x1, y0 + 2, z1 - 1, BM_AIR); bmBox(x0 + 1, y1 - 2, z0, x1 - 1, y1, z1, BM_AIR); bmBox(x0, y1 - 2, z0 + 1, x1, y1, z1 - 1, BM_AIR); bmBox(x0 + 1, y0 + 3, z0 + 1, x1 - 1, y0 + 3, z1 - 1, BM_AIR); }
    else { bmBox(x0 + 1, y0, z0, x1 - 1, y1, z1, BM_AIR); bmBox(x0, y0, z0 + 1, x1, y1, z1 - 1, BM_AIR); }
    for (int k = 0; k < 4; k++) { int x = k & 1 ? x1 - 1 : x0 + 1, z = k & 2 ? z1 - 1 : z0 + 1; if (bmGet(x, y1 + 1, z) != BM_AIR) bmBox(x, y0, z, x, y1, z, BM_PLANK); }
    for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) bmFloor(x, y0 - 1, z);
}
static int bmBad(const BMP *p) {   /* 청크 안에서 1칸 넓힌 상자의 겉면에 물·용암이 있으면 그 청크에는 안 놓음 */
    int x0 = p->x0 - 1, x1 = p->x1 + 1, y0 = p->y0 - 1, y1 = p->y1 + 1, z0 = p->z0 - 1, z1 = p->z1 + 1;
    if (x0 < bmCX * 16) x0 = bmCX * 16; if (x1 > bmCX * 16 + 15) x1 = bmCX * 16 + 15; if (z0 < bmCZ * 16) z0 = bmCZ * 16; if (z1 > bmCZ * 16 + 15) z1 = bmCZ * 16 + 15;
    if (bmDark(x0, x1, z0, z1, y0, y1)) return 1;
    #define LQ(x, y, z) do { int b_ = bmGet(x, y, z); if (b_ == BM_WATER || b_ == BM_LAVA) return 1; } while (0)
    for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) { LQ(x, y0, z); LQ(x, y1, z); }
    for (int x = x0; x <= x1; x++) for (int y = y0; y <= y1; y++) { LQ(x, y, z0); LQ(x, y, z1); }
    for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) { LQ(x0, y, z); LQ(x1, y, z); }
    #undef LQ
    return 0;
}
/* 청크 하나를 bmB에 놓음. 놓은 조각 수를 돌려줌 */
static int bmPlaceChunk(int cx, int cz) {
    int any = 0, nc = noCarve; for (int i = 0; i < bmLN; i++) { const BMP *p = &bmL[i]; if (p->x1 >> 4 >= cx && p->x0 >> 4 <= cx && p->z1 >> 4 >= cz && p->z0 >> 4 <= cz) { any = 1; break; } }
    if (!any) return 0;
    bmCX = cx; bmCZ = cz; memset(bmB, 0, sizeof bmB); for (int i = 0; i < 256; i++) bmH[i >> 4][i & 15] = -9999; noCarve = 0;
    BMT m; bmtSeed(&m, (uint32_t)G.seed); uint32_t a = (bmtNext(&m) >> 1) | 1, b = (bmtNext(&m) >> 1) | 1;
    static BMT r; bmtSeed(&r, (a * (uint32_t)cx + b * (uint32_t)cz) ^ (uint32_t)G.seed);
    any = 0;
    for (int i = 0; i < bmLN; i++) { const BMP *p = &bmL[i]; if (p->x1 >> 4 < cx || p->x0 >> 4 > cx || p->z1 >> 4 < cz || p->z0 >> 4 > cz || bmBad(p)) continue;
        any++; bmP = p; memset(&bmQ, 0, sizeof bmQ); bmQ.kind = p->k; bmQ.x0 = p->x0; bmQ.y0 = p->y0; bmQ.z0 = p->z0; bmQ.x1 = p->x1; bmQ.y1 = p->y1; bmQ.z1 = p->z1; bmQ.orient = p->orient; bmQ.rails = p->rails;
        if (p->k == 1) bmCorridor(&r); else if (p->k == 2) bmCrossing();
        else if (p->k == 3) { for (int y = 5; y <= 7; y++) for (int u = 0; u <= 2; u++) for (int v = 0; v <= 1; v++) bmS(u, y, v, BM_AIR);
            for (int y = 0; y <= 2; y++) for (int u = 0; u <= 2; u++) for (int v = 7; v <= 8; v++) bmS(u, y, v, BM_AIR);
            for (int k = 0; k < 5; k++) for (int y = 5 - k - (k < 4); y <= 7 - k; y++) for (int u = 0; u <= 2; u++) bmS(u, y, 2 + k, BM_AIR); }
        else { int Y0 = p->y0, Y1 = p->y1; bmBox(p->x0, Y0 + 1, p->z0, p->x1, Y0 + 3 < Y1 ? Y0 + 3 : Y1, p->z1, BM_AIR);
            float w = p->x1 - p->x0 + 1, h = Y1 - (Y0 + 4) + 1, d = p->z1 - p->z0 + 1, mx = p->x0 + w / 2, mz = p->z0 + d / 2;
            for (int y = Y0 + 4; y <= Y1; y++) { float fy = (float)(y - (Y0 + 4)) / h; for (int u = p->x0; u <= p->x1; u++) { float fx = ((float)u - mx) / (w * 0.5f);
                for (int v = p->z0; v <= p->z1; v++) { float fz = ((float)v - mz) / (d * 0.5f); if (fx * fx + fy * fy + fz * fz <= 1.05f) bmPut(u, y, v, BM_AIR); } } } }
    }
    noCarve = nc; return any;
}
