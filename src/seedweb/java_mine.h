/* 자바 1.18 이상 폐광의 수레 상자: 게임의 배치 코드(MineshaftPieces)를 청크마다 그대로 흉내 냄 (26.4.1). 2026-12-23
 * 게임은 조각을 놓을 때 그 청크 안의 블록만 보므로, 청크 하나씩 땅(동굴·물 포함)을 읽고 조각을 순서대로 놓으면서 난수를 셈.
 * 먼저 놓이는 용암 호수·자수정 정동도 반영 (2026-12-24). 넣지 않은 것: 종류가 다른(일반↔악지) 폐광끼리 겹친 곳, 방의 입구 */
enum { JM_NONE, JM_AIR, JM_WATER, JM_LAVA, JM_FULL, JM_PLANK, JM_WOOD, JM_FENCE, JM_CHAIN, JM_THIN, JM_WEB };   /* THIN = 레일·횃불·생성기, WEB = 거미줄 (던전 판정에서는 단단한 칸) */
static int jmTileMode = 0;   /* 1이면 지금 잡힌 타일(둘레 포함)의 땅을 바로 씀 (던전용) */
static int jmPre = 0;   /* 1이면 이 청크의 용암 호수·정동을 넣은 땅 */
static int jmOnlySpider, g_jmN, g_jmN0; int g_jmX[256], g_jmY[256], g_jmZ[256];
static uint8_t jmB[384][16][16];
#ifdef JM_DEBUG
static uint8_t jmDbg[384][16][16]; static int jmWX=1<<30, jmWZ, jmMode;
__attribute__((export_name("jm_mode"))) void jm_mode(int m){jmMode=m;}
__attribute__((export_name("jm_watch"))) uint8_t *jm_watch(int x,int z){jmWX=x;jmWZ=z;memset(jmDbg,0,sizeof jmDbg);return &jmDbg[0][0][0];}
#endif
 static int jmX, jmZ, jmDY, jmH[16][16];
static int jmGet(int x, int y, int z) {   /* 청크 밖이면 공기 */
    if ((x >> 4) != jmX || (z >> 4) != jmZ || y < -63 || y > 319) return JM_AIR;
    uint8_t *b = &jmB[y + 64][z & 15][x & 15];
    if (!*b) { int t = jmTileMode || jmPre ? jdBase(x, y, z) : bmsBlockC(x, y, z); *b = t == B_AIR ? JM_AIR : t == B_WATER ? JM_WATER : t == B_LAVA ? JM_LAVA : JM_FULL; }
    return *b;
}
static void jmPut(int x, int y, int z, int v) {   /* placeBlock: 폐광의 나무는 덮지 않음 */
    if ((x >> 4) != jmX || (z >> 4) != jmZ || y < -63 || y > 319) return;
    int o = jmGet(x, y, z); if (o >= JM_PLANK && o <= JM_CHAIN) return;
    jmB[y + 64][z & 15][x & 15] = v;
}
static int jmSturdy(int b) { return b == JM_FULL || b == JM_PLANK || b == JM_WOOD; }
static int jmIn(int x, int z) { return (x >> 4) == jmX && (z >> 4) == jmZ; }
static int jmInterior(int x, int y, int z) {   /* 한 칸 위가 땅(바다 바닥 기준)보다 아래인지 */
    if (!jmIn(x, z) || y + 1 < -63 || y + 1 > 319) return 0;
    int *h = &jmH[z & 15][x & 15]; if (*h == -9999) *h = jmTileMode && (fdiv(x, 256) * 256 != c3x || fdiv(z, 256) * 256 != c3z) ? surfaceY(x, z) : oceanFloorWG(x, z);
    return y + 1 < *h;
}
static int jmBad(const Piece *p) {   /* isInInvalidLocation: 가운데가 깊은 어둠이거나, 청크 안에서 1칸 넓힌 상자의 겉면에 물·용암 */
    int x0 = p->bb0.x - 1, x1 = p->bb1.x + 1, y0 = p->bb0.y + jmDY - 1, y1 = p->bb1.y + jmDY + 1, z0 = p->bb0.z - 1, z1 = p->bb1.z + 1;
    if (x0 < jmX * 16) x0 = jmX * 16; if (x1 > jmX * 16 + 15) x1 = jmX * 16 + 15; if (z0 < jmZ * 16) z0 = jmZ * 16; if (z1 > jmZ * 16 + 15) z1 = jmZ * 16 + 15;
    if (y0 < -63) y0 = -63; if (y1 > 319) y1 = 319;
    if (G.mc >= MC_1_19 && getBiomeAt(&G, 1, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) == deep_dark) return 1;
    #define LQ(x, y, z) do { int b_ = jmGet(x, y, z); if (b_ == JM_WATER || b_ == JM_LAVA) return 1; } while (0)
    for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) { LQ(x, y0, z); LQ(x, y1, z); }
    for (int x = x0; x <= x1; x++) for (int y = y0; y <= y1; y++) { LQ(x, y, z0); LQ(x, y, z1); }
    for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) { LQ(x0, y, z); LQ(x1, y, z); }
    #undef LQ
    return 0;
}
static const Piece *jmP;
static void jmW(int lx, int ly, int lz, int *x, int *y, int *z) { *x = lx; *z = lz; rotPos(jmP->bb0, jmP->bb1, x, z, jmP->rot); *y = jmP->bb0.y + jmDY + ly; }
static int jmG(int lx, int ly, int lz) { int x, y, z; jmW(lx, ly, lz, &x, &y, &z); return jmGet(x, y, z); }
static void jmS(int lx, int ly, int lz, int v) { int x, y, z; jmW(lx, ly, lz, &x, &y, &z); jmPut(x, y, z, v); }
static void jmBox(int x0, int y0, int z0, int x1, int y1, int z1, int v) { for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) jmPut(x, y, z, v); }
static void jmFloor(int x, int y, int z) { if (!jmInterior(x, y, z)) return; if (!jmSturdy(jmGet(x, y, z))) jmB[y + 64][z & 15][x & 15] = JM_PLANK; }
static int jmRepl(int b) { return b == JM_AIR || b == JM_WATER || b == JM_LAVA; }
static void jmPillar(int lx, int lz) {   /* 바닥 판자 밑에 기둥을 내리거나 쇠사슬로 매닮 */
    int x, y, z; jmW(lx, -1, lz, &x, &y, &z); if (!jmIn(x, z)) return;
    int dn = 1, up = 1;
    for (int k = 1; dn || up; k++) {
        if (dn) { int b = jmGet(x, y - k, z), r = jmRepl(b) && b != JM_LAVA;
            if (!r && jmSturdy(b)) { for (int q = y - k + 1; q < y; q++) if (q >= -63) jmB[q + 64][z & 15][x & 15] = JM_WOOD; return; }
            dn = k <= 20 && r && y - k > -63; }
        if (up) { int b = jmGet(x, y + k, z), r = jmRepl(b);
            if (!r && jmSturdy(b)) { jmB[y + 1 + 64][z & 15][x & 15] = JM_FENCE; for (int q = y + 2; q < y + k; q++) if (q <= 319) jmB[q + 64][z & 15][x & 15] = JM_CHAIN; return; }
            up = k <= 50 && r && y + k < 319; }
    }
}
static int jmChest(Piece *p, int i, RandomSource *r, int lz, int lx) {
    int x, y, z; jmW(lx, 0, lz, &x, &y, &z);
    if (!jmIn(x, z) || jmGet(x, y, z) != JM_AIR || jmGet(x, y - 1, z) == JM_AIR) return 0;
    absNextBoolean(r); jmPut(x, y, z, JM_THIN); uint64_t s = absNextLong(r);
    if (i >= 0 && p->chestCount < 4) { int c = p->chestCount++; p->chestPoses[c] = (Pos){x, z}; p->lootTables[c] = "chests/abandoned_mineshaft"; p->lootSeeds[c] = s; jcY[i][c] = y; jcU[i][c] = 0; }
    return 1;
}
static void jmCorridor(Piece *p, int i, RandomSource *r) {
    int ns = ((p->rot == 0 || p->rot == 2) ? p->bb1.z - p->bb0.z + 1 : p->bb1.x - p->bb0.x + 1) / 5, len = ns * 5 - 1, spider = p->additionalData >> 1 & 1;
    for (int y = 0; y <= 1; y++) for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) jmS(x, y, z, JM_AIR);
    for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) if (!(absNextFloat(r) > 0.8f)) jmS(x, 2, z, JM_AIR);
    if (spider) for (int y = 0; y <= 1; y++) for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) {
        if (absNextFloat(r) > 0.6f) continue; int a, b, c; jmW(x, y, z, &a, &b, &c); if (jmInterior(a, b, c)) jmS(x, y, z, JM_WEB); }
    for (int s = 0; s < ns; s++) { int z = 2 + s * 5;
        /* 버팀목: 위 세 칸 중 하나라도 비었으면(청크 밖 포함) 없음 */
        if (jmG(0, 3, z) != JM_AIR && jmG(1, 3, z) != JM_AIR && jmG(2, 3, z) != JM_AIR) {
            for (int y = 0; y <= 1; y++) { jmS(0, y, z, JM_FENCE); jmS(2, y, z, JM_FENCE); }
            if (absNextInt(r, 4) == 0) { jmS(0, 2, z, JM_PLANK); jmS(2, 2, z, JM_PLANK); }
            else { for (int x = 0; x <= 2; x++) jmS(x, 2, z, JM_PLANK);
                if (absNextFloat(r) < 0.05f) jmS(1, 2, z - 1, JM_THIN); if (absNextFloat(r) < 0.05f) jmS(1, 2, z + 1, JM_THIN); }
        }
        static const int WX[8] = {0, 2, 0, 2, 0, 2, 0, 2}, WZ[8] = {-1, -1, 1, 1, -2, -2, 2, 2};
        for (int k = 0; k < 8; k++) { int a, b, c; jmW(WX[k], 2, z + WZ[k], &a, &b, &c); if (!jmInterior(a, b, c)) continue;
            if (absNextFloat(r) < (k < 4 ? 0.1f : 0.05f)) { int n = 0; static const int D[6][3] = {{0,-1,0},{0,1,0},{0,0,-1},{0,0,1},{-1,0,0},{1,0,0}};
                for (int d = 0; d < 6; d++) if (jmIn(a + D[d][0], c + D[d][2]) && jmSturdy(jmGet(a + D[d][0], b + D[d][1], c + D[d][2]))) n++;
                if (n >= 2) jmPut(a, b, c, JM_WEB); } }
        if (absNextInt(r, 100) == 0) jmChest(p, i, r, z - 1, 2);
        if (absNextInt(r, 100) == 0) jmChest(p, i, r, z + 1, 0);
        if (spider && !(p->additionalData & 4)) { int a, b, c; jmW(1, 0, z - 1 + absNextInt(r, 3), &a, &b, &c);
            if (jmInterior(a, b, c)) { p->additionalData |= 4; jmB[b + 64][c & 15][a & 15] = JM_THIN; if (i >= 0 && g_jmN < 256) { g_jmX[g_jmN] = a; g_jmY[g_jmN] = b; g_jmZ[g_jmN++] = c; } } }
    }
    for (int x = 0; x <= 2; x++) for (int z = 0; z <= len; z++) { int a, b, c; jmW(x, -1, z, &a, &b, &c); jmFloor(a, b, c); }
    for (int e = 0; e < (ns > 1 ? 2 : 1); e++) { int z = e ? len - 2 : 2; for (int x = 0; x <= 2; x += 2) if (jmG(x, -1, z) == JM_PLANK) jmPillar(x, z); }
    if (p->additionalData & 1) for (int z = 0; z <= len; z++) if (jmSturdy(jmG(1, -1, z))) { int a, b, c; jmW(1, 0, z, &a, &b, &c); if (absNextFloat(r) < (jmInterior(a, b, c) ? 0.7f : 0.9f)) jmS(1, 0, z, JM_THIN); }
}
static void jmCrossing(const Piece *p) {
    int x0 = p->bb0.x, x1 = p->bb1.x, y0 = p->bb0.y + jmDY, y1 = p->bb1.y + jmDY, z0 = p->bb0.z, z1 = p->bb1.z;
    if (y1 - y0 > 3) { jmBox(x0 + 1, y0, z0, x1 - 1, y0 + 2, z1, JM_AIR); jmBox(x0, y0, z0 + 1, x1, y0 + 2, z1 - 1, JM_AIR); jmBox(x0 + 1, y1 - 2, z0, x1 - 1, y1, z1, JM_AIR); jmBox(x0, y1 - 2, z0 + 1, x1, y1, z1 - 1, JM_AIR); jmBox(x0 + 1, y0 + 3, z0 + 1, x1 - 1, y0 + 3, z1 - 1, JM_AIR); }
    else { jmBox(x0 + 1, y0, z0, x1 - 1, y1, z1, JM_AIR); jmBox(x0, y0, z0 + 1, x1, y1, z1 - 1, JM_AIR); }
    for (int k = 0; k < 4; k++) { int x = k & 1 ? x1 - 1 : x0 + 1, z = k & 2 ? z1 - 1 : z0 + 1; if (jmGet(x, y1 + 1, z) != JM_AIR) jmBox(x, y0, z, x, y1, z, JM_PLANK); }
    for (int x = x0; x <= x1; x++) for (int z = z0; z <= z1; z++) jmFloor(x, y0 - 1, z);
}
typedef struct { int cx, cz, np, dy, x0, z0, x1, z1; Piece *p; } JmS;
#define JM_MAXS 24
static Piece jmPool[JM_MAXS - 1][512]; static JmS jmL[JM_MAXS]; static int jmLN;
static void jmLoad(JmS *t, int cx, int cz, Piece *buf, int max) {
    int mesa = 0; mineshaftBiome(cx, cz, &mesa);
    int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz); t->dy = mineshaftYOffset(np, mesa); if (np > max) np = max;
    t->cx = cx; t->cz = cz; t->np = np; t->p = buf; t->x0 = t->z0 = 1 << 30; t->x1 = t->z1 = -(1 << 30);
    for (int i = 0; i < np; i++) { Piece *p = &buf[i]; *p = pieces[i]; p->chestCount = 0;
        if (p->bb0.x < t->x0) t->x0 = p->bb0.x; if (p->bb0.z < t->z0) t->z0 = p->bb0.z; if (p->bb1.x > t->x1) t->x1 = p->bb1.x; if (p->bb1.z > t->z1) t->z1 = p->bb1.z; }
}
static int jmTouch(const Piece *p, int cx, int cz) { return p->bb1.x >> 4 >= cx && p->bb0.x >> 4 <= cx && p->bb1.z >> 4 >= cz && p->bb0.z >> 4 <= cz; }
static uint32_t jmHash(uint64_t k) { uint64_t h = k * 0x9E3779B97F4A7C15ULL; h ^= h >> 32; return (uint32_t)(h ^ (h >> 16)); }
static void jmPlace(JmS *t, int main, RandomSource *r) {
    jmDY = t->dy;
    for (int i = 0; i < t->np; i++) { Piece *p = &t->p[i]; if (!jmTouch(p, jmX, jmZ) || jmBad(p)) continue; jmP = p; int Y0 = p->bb0.y + jmDY, Y1 = p->bb1.y + jmDY;
        switch (p->type) {
        case MS_CORRIDOR: jmCorridor(p, main ? i : -1, r); break;
        case MS_CROSSING: jmCrossing(p); break;
        case MS_STAIRS: for (int y = 5; y <= 7; y++) for (int a = 0; a <= 2; a++) for (int c = 0; c <= 1; c++) jmS(a, y, c, JM_AIR);
            for (int y = 0; y <= 2; y++) for (int a = 0; a <= 2; a++) for (int c = 7; c <= 8; c++) jmS(a, y, c, JM_AIR);
            for (int k = 0; k < 5; k++) for (int y = 5 - k - (k < 4); y <= 7 - k; y++) for (int a = 0; a <= 2; a++) jmS(a, y, 2 + k, JM_AIR); break;
        case MS_ROOM: { jmBox(p->bb0.x, Y0 + 1, p->bb0.z, p->bb1.x, Y0 + 3 < Y1 ? Y0 + 3 : Y1, p->bb1.z, JM_AIR);
            float w = p->bb1.x - p->bb0.x + 1, h = Y1 - (Y0 + 4) + 1, d = p->bb1.z - p->bb0.z + 1, mx = p->bb0.x + w / 2, mz = p->bb0.z + d / 2;
            for (int y = Y0 + 4; y <= Y1; y++) { float fy = (float)(y - (Y0 + 4)) / h; for (int a = p->bb0.x; a <= p->bb1.x; a++) { float fx = ((float)a - mx) / (w * 0.5f);
                for (int c = p->bb0.z; c <= p->bb1.z; c++) { float fz = ((float)c - mz) / (d * 0.5f); if (fx * fx + fy * fy + fz * fz <= 1.05f) jmPut(a, y, c, JM_AIR); } } } break; }
        }
    }
}
static int jdTX = 1 << 30, jdTZ;
static void jcMine(int x, int z, const StructureSaltConfig *s, int n) {
    jdTX = 1 << 30;   /* 던전용 폐광 목록을 덮어쓰므로 비움 */
    int mesa = 0, scx = x >> 4, scz = z >> 4; if (!n || !mineshaftBiome(scx, scz, &mesa)) return;
    jmLoad(&jmL[0], scx, scz, lootPieces, 1024); jmLN = 1; g_jmN = 0;
    JmS *A = &jmL[0];
    static Pos near_[1200]; int nn = getMineshafts(G.mc, G.seed, scx - 16, scz - 16, scx + 16, scz + 16, near_, 1200); if (nn > 1200) nn = 1200;
    for (int k = 0; k < nn && jmLN < JM_MAXS; k++) { int cx = near_[k].x >> 4, cz = near_[k].z >> 4, m2 = 0; if (cx == scx && cz == scz) continue;
        if (!mineshaftBiome(cx, cz, &m2) || m2 != mesa) continue;
        jmLoad(&jmL[jmLN], cx, cz, jmPool[jmLN - 1], 512); JmS *t = &jmL[jmLN];
        if (t->x1 >> 4 < A->x0 >> 4 || t->x0 >> 4 > A->x1 >> 4 || t->z1 >> 4 < A->z0 >> 4 || t->z0 >> 4 > A->z1 >> 4) continue; jmLN++; }
    int x0 = A->x0 >> 4, z0 = A->z0 >> 4, x1 = A->x1 >> 4, z1 = A->z1 >> 4;
    c3Raw = 1; c3dirty = 1;
    for (int tz = z0 >> 4; tz <= z1 >> 4; tz++) for (int tx = x0 >> 4; tx <= x1 >> 4; tx++)   /* 지형 캐시가 256칸 단위라 그 순서로 */
    for (int cz = tz * 16; cz < tz * 16 + 16; cz++) for (int cx = tx * 16; cx < tx * 16 + 16; cx++) {
        if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
        int any = 0; for (int i = 0; i < A->np; i++) if (A->p[i].type == MS_CORRIDOR && (!jmOnlySpider || (A->p[i].additionalData >> 1 & 1)) && jmTouch(&A->p[i], cx, cz)) any = 1;
        if (!any) continue;
        jmX = cx; jmZ = cz; memset(jmB, 0, sizeof jmB); for (int i = 0; i < 256; i++) jmH[i >> 4][i & 15] = -9999;
        bmsBlockC(cx * 16, 0, cz * 16); jdLakes(cx, cz, 0); jgNoise(); jdGeoN = 0; jmPre = 1;
        for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) if (jdGeoN < 4 && jgFind(cx + a, cz + b, &jdGeo[jdGeoN])) jdGeoN++;
        /* 겹친 폐광들은 난수 하나를 이어서 씀. 차례 = 참조 목록(LongOpenHashSet, 32칸)의 순회 순서: 뒤 칸부터 */
        int slot[32]; memset(slot, -1, sizeof slot);
        for (int dx = -8; dx <= 8; dx++) for (int dz = -8; dz <= 8; dz++) for (int k = 0; k < jmLN; k++) { JmS *t = &jmL[k];
            if (t->cx != cx + dx || t->cz != cz + dz) continue;
            if (t->x1 >> 4 < cx || t->x0 >> 4 > cx || t->z1 >> 4 < cz || t->z0 >> 4 > cz) continue;
            uint32_t h = jmHash((uint64_t)(uint32_t)t->cx | (uint64_t)(uint32_t)t->cz << 32) & 31; while (slot[h] >= 0) h = (h + 1) & 31; slot[h] = k; }
        /* 거미 생성기는 통로마다 하나: 여러 청크에 걸친 거미 통로는 어느 청크가 먼저 만들어졌는지에 따라 난수가 달라짐 → 둘 다 계산해서 다르면 불확실 */
        static Piece *sp[256]; static uint8_t fl[256]; static int cc0[1024]; int ns = 0, two = 0; g_jmN0 = g_jmN;
        for (int k = 0; k < jmLN; k++) for (int i = 0; i < jmL[k].np; i++) { Piece *p = &jmL[k].p[i];
            if (p->type == MS_CORRIDOR && (p->additionalData >> 1 & 1) && jmTouch(p, cx, cz) && ns < 256) { int w = p->bb0.x >> 4 != p->bb1.x >> 4 || p->bb0.z >> 4 != p->bb1.z >> 4; two |= w; sp[ns] = p; fl[ns++] = w ? p->additionalData >> 2 & 1 : 2; } }
        uint64_t alt[64]; int na = 0;
        for (int i = 0; i < A->np; i++) cc0[i] = A->p[i].chestCount;
        for (int pass = two ? 0 : 1; pass < 2; pass++) {
            for (int q = 0; q < ns; q++) { sp[q]->additionalData &= ~4; if (fl[q] < 2 && fl[q] ^ !pass) sp[q]->additionalData |= 4; }
            memset(jmB, 0, sizeof jmB); g_jmN = g_jmN0;
            RandomSource r; jcSeed(&r, s, cx, cz);
            for (int q = 31; q >= 0; q--) if (slot[q] >= 0) jmPlace(&jmL[slot[q]], slot[q] == 0, &r);
            for (int i = 0; i < A->np; i++) { Piece *p = &A->p[i]; for (int c = cc0[i]; c < p->chestCount; c++) {
                if (!pass) { if (na < 64) alt[na++] = p->lootSeeds[c]; }
                else if (two) { int f = 0; for (int q = 0; q < na; q++) if (alt[q] == p->lootSeeds[c]) f = 1; jcU[i][c] = !f; } }
                if (!pass) p->chestCount = cc0[i]; }
        }
#ifdef JM_DEBUG
        if (cx == jmWX && cz == jmWZ) memcpy(jmDbg, jmB, sizeof jmB);
#endif
    }
    c3Raw = 0; c3dirty = 1; jmPre = 0;
}
#ifdef JM_DEBUG
__attribute__((export_name("jm_sp"))) int jm_sp(int i,int k){return i<0?g_jmN:k==0?g_jmX[i]:k==1?g_jmY[i]:g_jmZ[i];}
#endif
/* 동굴 거미 생성기 자리 (g_jmX/Y/Z). 거미 통로가 지나는 청크만 계산 */
static int jmSpiders(int cx, int cz, const StructureSaltConfig *s) {
    int mesa, np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz), any = 0;
    for (int i = 0; i < np && i < 1024; i++) if (pieces[i].type == MS_CORRIDOR && (pieces[i].additionalData >> 1 & 1) && pieces[i].bb1.x >= rx0_ && pieces[i].bb0.x <= rx1_ && pieces[i].bb1.z >= rz0_ && pieces[i].bb0.z <= rz1_) any = 1;
    if (!any || !mineshaftBiome(cx, cz, &mesa) || mineDeep(cx, cz, mineshaftYOffset(np, mesa))) return 0;
    jmOnlySpider = 1; g_jmN = 0; jcMine(cx * 16, cz * 16, s, 1); jmOnlySpider = 0; return g_jmN;
}
/* ===== 던전용: 폐광이 놓인 뒤의 블록 =====
 * 타일 둘레의 폐광을 한 번 불러 두고, 물어본 청크만 게임처럼 지어서 칸마다 2비트(0 그대로, 1 단단함, 2 공기, 3 그 밖)로 기억 */
#define JD_SLOT 96
static uint8_t jdSnap[JD_SLOT][384 * 256 / 4]; static int jdKey[JD_SLOT][2], jdNext; static short jdSlot[18 * 18]; static uint64_t jdSeedT;
static uint8_t jdMesa[JM_MAXS];
static void jdTileInit(int x0, int z0) {
    static int mc = -1; if (jdTX == x0 && jdTZ == z0 && jdSeedT == G.seed && mc == G.mc) return; mc = G.mc;
    jdTX = x0; jdTZ = z0; jdSeedT = G.seed; jdNext = 0; jmLN = 0;
    for (int i = 0; i < 18 * 18; i++) jdSlot[i] = -2; for (int i = 0; i < JD_SLOT; i++) jdKey[i][0] = -1;
    static Pos ms[1200]; int n = getMineshafts(G.mc, G.seed, (x0 >> 4) - 9, (z0 >> 4) - 9, (x0 >> 4) + 24, (z0 >> 4) + 24, ms, 1200); if (n > 1200) n = 1200;
    for (int k = 0; k < n && jmLN < JM_MAXS - 1; k++) { int cx = ms[k].x >> 4, cz = ms[k].z >> 4, mesa = 0; if (!mineshaftBiome(cx, cz, &mesa)) continue;
        JmS *t = &jmL[jmLN]; jmLoad(t, cx, cz, jmPool[jmLN], 512); if (mineDeep(cx, cz, t->dy)) continue;
        if (t->x1 < x0 - 16 || t->x0 > x0 + 271 || t->z1 < z0 - 16 || t->z0 > z0 + 271) continue; jdMesa[jmLN++] = mesa; }
    if (ccx0 != x0 / 4 - CCB || ccz0 != z0 / 4 - CCB) cornerReset(x0 / 4, z0 / 4);   /* 악지 폐광의 높이를 재느라 다른 타일로 옮겨 갔으면 되돌림 (안 하면 20배 느림) */
}
static int jdMine(int x, int y, int z) {   /* 0 폐광과 상관없음, 아니면 B_* + 1 */
    if (!jmLN || y < -63 || y > 319) return 0;
    int cx = x >> 4, cz = z >> 4, i = cx - (jdTX >> 4) + 1, k = cz - (jdTZ >> 4) + 1; if (i < 0 || k < 0 || i > 17 || k > 17) return 0;
    short *sl = &jdSlot[k * 18 + i]; if (*sl == -1) return 0;
    if (*sl == -2) {
        int any = 0; for (int q = 0; q < jmLN && !any; q++) for (int p = 0; p < jmL[q].np; p++) if (jmTouch(&jmL[q].p[p], cx, cz)) { any = 1; break; }
        if (!any) { *sl = -1; return 0; }
        int e = jdNext; jdNext = (jdNext + 1) % JD_SLOT; if (jdKey[e][0] >= 0) jdSlot[jdKey[e][0]] = -2; jdKey[e][0] = k * 18 + i; *sl = e;
        jmTileMode = 1; jmX = cx; jmZ = cz; memset(jmB, 0, sizeof jmB); for (int q = 0; q < 256; q++) jmH[q >> 4][q & 15] = -9999;
        for (int mesa = 0; mesa < 2; mesa++) {
            int slot[32], cnt = 0; memset(slot, -1, sizeof slot);
            for (int dx = -8; dx <= 8; dx++) for (int dz = -8; dz <= 8; dz++) for (int q = 0; q < jmLN; q++) { JmS *t = &jmL[q];
                if (jdMesa[q] != mesa || t->cx != cx + dx || t->cz != cz + dz || t->x1 >> 4 < cx || t->x0 >> 4 > cx || t->z1 >> 4 < cz || t->z0 >> 4 > cz) continue;
                uint32_t h = jmHash((uint64_t)(uint32_t)t->cx | (uint64_t)(uint32_t)t->cz << 32) & 31; while (slot[h] >= 0) h = (h + 1) & 31; slot[h] = q; cnt++;
                for (int p = 0; p < t->np; p++) t->p[p].additionalData &= ~4; }
            if (!cnt) continue;
            StructureSaltConfig ss; if (!getStructureSaltConfig(Mineshaft, G.mc, mesa ? badlands : plains, &ss)) continue;
            RandomSource r; jcSeed(&r, &ss, cx, cz); for (int q = 31; q >= 0; q--) if (slot[q] >= 0) jmPlace(&jmL[slot[q]], 0, &r);
        }
        jmTileMode = 0; memset(jdSnap[e], 0, sizeof jdSnap[e]); const uint8_t *b = &jmB[0][0][0];
        for (int q = 0; q < 384 * 256; q++) if (b[q]) { int v = b[q] == JM_AIR ? 2 : b[q] == JM_WATER || b[q] == JM_LAVA || b[q] == JM_THIN ? 3 : 1; jdSnap[e][q >> 2] |= v << (q & 3) * 2; }
    }
    int q = (y + 64) * 256 + (z & 15) * 16 + (x & 15), v = jdSnap[*sl][q >> 2] >> (q & 3) * 2 & 3;
    return v == 0 ? 0 : v == 1 ? B_SOLID + 1 : v == 2 ? B_AIR + 1 : B_WATER + 1;
}
/* 지하 요새 둘레는 땅을 만들 때 메워짐 (terrain_adaptation bury) → 던전의 뚫린 칸이 줄어듦. 타일 근처의 요새만 */
static void jdBury(int x0, int z0) {
    static int rig[2048 * 8], lx = 1 << 30, lz, lmc, nr; static uint64_t ls; Pos P[8]; int N = 0;
    if (lx == x0 && lz == z0 && lmc == G.mc && ls == G.seed) { jdBuryOn = nr > 0; if (nr) beard_set(rig, nr, rig, 0, 1); return; }
    lx = x0; lz = z0; lmc = G.mc; ls = G.seed; nr = 0; jdBuryOn = 0; if (G.mc < MC_1_19_4) return;   /* 그 전 버전은 요새마다 난수가 이어져 있어 하나만 따로 찾을 수 없음 */
    /* 정확한 자리는 느려서(하나에 약 50ms), 어림한 자리가 타일 근처인 것만 찾음 (바이옴에 맞춰 최대 112칸 움직임) */
    StrongholdIter sh; initFirstStronghold(&sh, G.mc, G.seed);
    for (int i = 0; i < 128 && N < 8; i++) { StrongholdIter t = sh; int m = nextStronghold(&sh, 0); if (sh.pos.x > x0 - 288 && sh.pos.x < x0 + 544 && sh.pos.z > z0 - 288 && sh.pos.z < z0 + 544) { nextStronghold(&t, &G); P[N++] = t.pos; } if (!m) break; }
    for (int i = 0; i < N; i++) { if (P[i].x < x0 - 160 || P[i].x > x0 + 416 || P[i].z < z0 - 160 || P[i].z > z0 + 416) continue;
        int np = getStrongholdPieces(pieces, 1024, G.mc, G.seed, P[i].x >> 4, P[i].z >> 4), dy = jshDY(np); if (dy == NOY) continue;
        for (int k = 0; k < np && nr < 2048; k++) { Piece *p = &pieces[k]; int *q = rig + 8 * nr++; q[0] = p->bb0.x; q[1] = p->bb0.y + dy; q[2] = p->bb0.z; q[3] = p->bb1.x; q[4] = p->bb1.y + dy; q[5] = p->bb1.z; q[6] = 0; q[7] = 1; } }
    if (nr) { beard_set(rig, nr, rig, 0, 1); jdBuryOn = 1; }
}
