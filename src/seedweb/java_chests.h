/* 자바 1.18 이상 구조물 상자의 자리·높이·씨앗을 게임과 같은 순서로 다시 계산 (loot_struct에서 부름). 2026-12-23
 * 26.4.1 서버의 배치 코드로 만든 정답과 대조. 씨앗 = 청크마다 xoroshiro 하나를 조각 순서대로 이어 씀. 베드락과 1.17 이하는 건드리지 않음 */
/* jcY 상자 높이(모르면 JCY_NONE), jcU 1 = 씨앗을 확정할 수 없음. 선언은 loot_struct 앞 */
static int jcBase = 0; __attribute__((export_name("set_jcbase"))) void set_jcbase(int v) { jcBase = v; }   /* 시험용: 카버·폐광 없는 기본 지형으로 */
static void jcSeed(RandomSource *r, const StructureSaltConfig *s, int cx, int cz) {
    r->type = XOROSHIRO_J; absSetSeed(r, getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16) + s->decoratorIndex + 10000 * s->generationStep);
}
static int jcBlock(int x, int y, int z) {
    if (!jcBase) return bmsBlockC(x, y, z);
    ensureTN(); int tx = fdiv(x, 256) * 256, tz = fdiv(z, 256) * 256; if (ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    int nc = noCarve; noCarve = 1; int b = blockAt(x, y, z); noCarve = nc; return b;
}
/* 구조물 조각을 다 만든 뒤 위아래로 옮기는 양 */
static int jcShift(int st, int n) {
    int mn = 1 << 30, mx = -(1 << 30);
    for (int i = 0; i < n; i++) { if (lootPieces[i].bb0.y < mn) mn = lootPieces[i].bb0.y; if (lootPieces[i].bb1.y > mx) mx = lootPieces[i].bb1.y; }
    uint64_t r;
    if (st == Stronghold) { r = g_strongholdRng; int k = (mx - mn + 1) - 64 + 1, lim = 63 - 10; if (k < lim) k += nextInt(&r, lim - k); return k - mx; }
    r = g_fortressRng; int i2 = 70 - 48 + 1 - (mx - mn + 1); return (i2 > 1 ? 48 + nextInt(&r, i2) : 48) - mn;
}
/* 네더 요새: 모퉁이 복도의 상자. 왼쪽 (3,2,3), 오른쪽 (1,2,3) */
static void jcFortress(const StructureSaltConfig *s, int n) {
    int dy = jcShift(Fortress, n), nc = 0; static int ck[512][2]; static RandomSource cr[512];
    for (int i = 0; i < n; i++) { Piece *p = &lootPieces[i]; if (p->chestCount <= 0) continue;
        int x = p->type == CORRIDOR_TURN_LEFT ? 3 : 1, z = 3, k; rotPos(p->bb0, p->bb1, &x, &z, p->rot);
        int cx = x >> 4, cz = z >> 4; for (k = 0; k < nc; k++) if (ck[k][0] == cx && ck[k][1] == cz) break;
        if (k == nc) { if (nc >= 512) return; ck[nc][0] = cx; ck[nc][1] = cz; jcSeed(&cr[nc++], s, cx, cz); }
        p->chestCount = 1; p->chestPoses[0] = (Pos){x, z}; p->lootSeeds[0] = absNextLong(&cr[k]); jcY[i][0] = p->bb0.y + dy + 2; }
}
/* 지하 요새보다 먼저 놓이는 것(폐광, 자수정 정동, 용암 호수, 던전)을 그 청크에 놓은 뒤의 땅. 옆 청크의 정동·던전은 어느 쪽이 먼저인지 시드로 알 수 없어서,
 * 벽에 닿으면 그 청크의 상자를 "틀릴 수 있음"으로 함. 2026-12-24 */
static int jcTch, jcDN, jcDB[256][6], jcGE[4];
static void jcPrep(int cx, int cz) {
    ensureTN(); int tx = fdiv(cx, 16) * 256, tz = fdiv(cz, 16) * 256, fn = featN;
    if (ensureCarve3D(tx, tz) || ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4);
    jdTileInit(tx, tz); featN = 2048; jcDN = 0;   /* 표시 목록은 건드리지 않음 */
    for (int k = 0; k < 9; k++) { int a = k == 8 ? 0 : (k < 4 ? k : k + 1) % 3 - 1, b = k == 8 ? 0 : (k < 4 ? k : k + 1) / 3 - 1;   /* 이 청크는 맨 뒤에 */
        jdLakes(cx + a, cz + b, 0); jdChunk(cx + a, cz + b, 0);
        if (k < 8) for (int i = 0; i < jdBoxN && jcDN < 256; i++) memcpy(jcDB[jcDN++], jdBox[i], sizeof jcDB[0]); }
    featN = fn;
}
static int jcSolid(int x, int y, int z) {   /* 벽을 놓을 때 공기가 아니면 1 */
    int b = jdBlock(x, y, z) != B_AIR;
    if (!b) for (int i = 0; i < jdGeoN; i++) if (jdGeo[i].cx == jdCX && jdGeo[i].cz == jdCZ && jgBud(&jdGeo[i], x, y, z)) return 1;   /* 자수정 싹 */
    if (jcTch) return b;
    for (int i = 0; i < jcDN; i++) { const int *q = jcDB[i]; if (x >= q[0] && x <= q[3] && y >= q[1] && y <= q[4] && z >= q[2] && z <= q[5] && b) { jcTch = 1; return b; } }
    for (int i = 0; i < jdGeoN; i++) if (jdGeo[i].cx != jdCX || jdGeo[i].cz != jdCZ) { int v = jgAt(&jdGeo[i], x, y, z); if (v && (v == 1) != (blockAt(x, y, z) != B_AIR)) { jcTch = 1; return b; } }
    return b;
}
/* 지하 요새: 벽을 쌓을 때 이미 비어 있는 칸(동굴)은 난수를 쓰지 않으므로, 그 칸의 지형을 보고 셈 */
static int jcWall(const Piece *p, int cx, int cz, int dy, int mx, int my, int mz) {   /* 벽 상자의 겉면에서 공기가 아닌 칸 수 */
    int c = 0;
    for (int y = 0; y <= my; y++) { int wy = p->bb0.y + dy + y; if (wy < -63 || wy > 319) continue;
        for (int x = 0; x <= mx; x++) for (int z = 0; z <= mz; z++) {
            if (y && y != my && x && x != mx && z && z != mz) continue;
            int wx = x, wz = z; rotPos(p->bb0, p->bb1, &wx, &wz, p->rot);
            if (wx >> 4 != cx || wz >> 4 != cz) continue;
            if (jcBase ? jcBlock(wx, wy, wz) != B_AIR : jcSolid(wx, wy, wz)) c++; } }
    return c;
}
static int jcChest(Piece *p, int i, int c, int lx, int ly, int lz, int dy, int cx, int cz, const char *tb, RandomSource *r) {
    int x = lx, z = lz; rotPos(p->bb0, p->bb1, &x, &z, p->rot); if (x >> 4 != cx || z >> 4 != cz) return 0;
    p->chestPoses[c] = (Pos){x, z}; p->lootTables[c] = tb; p->lootSeeds[c] = absNextLong(r); jcY[i][c] = p->bb0.y + dy + ly; jcU[i][c] = jcTch; return 1;
}
static void jcStronghold(const StructureSaltConfig *s, int n) {
    int dy = jcShift(Stronghold, n), x0 = 1 << 30, z0 = 1 << 30, x1 = -(1 << 30), z1 = -(1 << 30);
    for (int i = 0; i < n; i++) { Piece *p = &lootPieces[i]; if (!p->chestCount) continue;
        if (p->bb0.x < x0) x0 = p->bb0.x; if (p->bb0.z < z0) z0 = p->bb0.z; if (p->bb1.x > x1) x1 = p->bb1.x; if (p->bb1.z > z1) z1 = p->bb1.z; }
    if (x0 > x1) return; x0 >>= 4; z0 >>= 4; x1 >>= 4; z1 >>= 4;
    /* 게임은 요새 둘레의 땅을 메움 (terrain_adaptation bury): 방 근처의 동굴이 막혀서 비어 있는 칸이 줄어듦 */
    static int rig[4096 * 8]; int nr = 0; jbChk();
    if (!jcBase) { for (int i = 0; i < n && i < 1024; i++) { Piece *p = &lootPieces[i]; int *q = rig + 8 * nr++; q[0] = p->bb0.x; q[1] = p->bb0.y + dy; q[2] = p->bb0.z; q[3] = p->bb1.x; q[4] = p->bb1.y + dy; q[5] = p->bb1.z; q[6] = 0; q[7] = 1; }
        memcpy(rig + nr * 8, jbRig, (size_t)jbNR * 32); nr += jbNR; beard_set(rig, nr, jbJn, jbNJ, 1); c3Raw = 1; }
    for (int tz = z0 >> 4; tz <= z1 >> 4; tz++) for (int tx = x0 >> 4; tx <= x1 >> 4; tx++)   /* 지형 캐시가 256칸 단위라 그 순서로 */
    for (int cz = tz * 16; cz < tz * 16 + 16; cz++) for (int cx = tx * 16; cx < tx * 16 + 16; cx++) {
        int last = -1;   /* 이 청크에 상자가 놓이는 마지막 조각까지만 */
        for (int i = 0; i < n; i++) { Piece *p = &lootPieces[i]; if (!p->chestCount || p->bb1.x >> 4 < cx || p->bb0.x >> 4 > cx || p->bb1.z >> 4 < cz || p->bb0.z >> 4 > cz) continue; last = i; }
        if (last < 0) continue;
        RandomSource r; jcSeed(&r, s, cx, cz); jcTch = 0; if (!jcBase) jcPrep(cx, cz);
        for (int i = 0; i <= last; i++) { Piece *p = &lootPieces[i];
            if (p->bb1.x >> 4 < cx || p->bb0.x >> 4 > cx || p->bb1.z >> 4 < cz || p->bb0.z >> 4 > cz) continue;
            #define JW(a, b, c) absSkipN(&r, jcWall(p, cx, cz, dy, a, b, c))
            switch (p->type) {
            case SH_STRAIGHT: JW(4, 4, 6); absSkipN(&r, 4); break;
            case SH_PRISON_HALL: JW(8, 4, 10); absSkipN(&r, 12); break;
            case SH_LEFT_TURN: case SH_RIGHT_TURN: JW(4, 4, 4); break;
            case SH_ROOM_CROSSING: JW(10, 6, 10); if (p->chestCount) jcChest(p, i, 0, 3, 4, 8, dy, cx, cz, "chests/stronghold_crossing", &r); break;
            case SH_STRAIGHT_STAIRS_DOWN: JW(4, 10, 7); break;
            case SH_STAIRS_DOWN: JW(4, 10, 4); break;
            case SH_FIVE_CROSSING: JW(9, 8, 10); absSkipN(&r, 109); break;
            case SH_CHEST_CORRIDOR: JW(4, 4, 6); jcChest(p, i, 0, 3, 2, 3, dy, cx, cz, "chests/stronghold_corridor", &r); break;
            case SH_LIBRARY: { int tall = p->bb1.y - p->bb0.y + 1 > 6; JW(13, tall ? 10 : 5, 14); absSkipN(&r, 10 * 4 * 13);
                jcChest(p, i, 0, 3, 3, 5, dy, cx, cz, "chests/stronghold_library", &r); if (tall) jcChest(p, i, 1, 12, 8, 1, dy, cx, cz, "chests/stronghold_library", &r); break; }
            case SH_PORTAL_ROOM: absSkipN(&r, 760 + 12); break;
            default: break; }
            #undef JW
        }
    }
    jiOn = 0; if (nr) { beard_set(rig, 0, rig, 0, 0); c3Raw = 0; c3dirty = 1; }
}
/* 네더 기본 지형 (표면 규칙 전): 단단하면 1, y 31 이하의 빈 곳은 용암 */
static BlendedNoise jcNB; static uint64_t jcNSeed; static int jcNOK = 0;
static int jcNether(int x, int y, int z) {   /* 0 공기 2 용암 1 단단함 */
    if (y < 0 || y > 127) return 0;
    if (!jcNOK || jcNSeed != G.seed) { initBlendedNoise(&jcNB, G.seed, DIM_NETHER); jcNSeed = G.seed; jcNOK = 1; }
    int cx = fdiv(x, 4), cz = fdiv(z, 4), cy = y >> 3; double v[8], fx = (x - cx * 4) / 4.0, fz = (z - cz * 4) / 4.0, fy = (y & 7) / 8.0;
    static int kx[4] = {1 << 30, 1 << 30, 1 << 30, 1 << 30}, kz[4]; static uint64_t ks; static double kv[4][18]; static uint8_t kh[4][18];
    if (ks != G.seed) { ks = G.seed; for (int k = 0; k < 4; k++) kx[k] = 1 << 30; }
    for (int k = 0; k < 4; k++) { int qx = cx + (k & 1), qz = cz + (k >> 1), s = (qx & 1) | (qz & 1) << 1;
        if (kx[s] != qx || kz[s] != qz) { kx[s] = qx; kz[s] = qz; memset(kh[s], 0, 18); }
        for (int j = 0; j < 2; j++) { int q = cy + j; if (!kh[s][q]) { sampleNetherNoiseColumn(&jcNB, qx, qz, q, q, &kv[s][q]); kh[s][q] = 1; } v[k * 2 + j] = kv[s][q]; } }
    double a = lerp(fy, v[0], v[1]), b = lerp(fy, v[2], v[3]), c = lerp(fy, v[4], v[5]), d = lerp(fy, v[6], v[7]);
    return lerp(fz, lerp(fx, a, b), lerp(fx, c, d)) > 0 ? 1 : y < 32 ? 2 : 0;
}
/* 폐허가 된 차원문의 상자: 설계도 안 자리 (x, y, z) */
static const int JC_RP[13][3] = { {2,2,0},{8,2,6},{3,3,6},{3,3,2},{4,3,2},{1,1,4},{0,1,2},{4,4,2},{4,1,0},{2,1,7},{4,3,3},{9,1,9},{9,2,3} };
int rp_frame(int px, int pz);
static void jcPortal(int st, int px, int pz, const StructureVariant *sv, const StructureSaltConfig *s) {
    Piece *p = &lootPieces[0]; int t = (sv->giant ? 10 : 0) + sv->start - 1, rot = sv->rotation, mir = sv->mirror, y;
    const int *T = RP_T[t]; int sx = T[0], sz = T[2], pvx = sx / 2, pvz = sz / 2, ax, az, bx, bz;
    rpTransform(0, 0, mir, rot, pvx, pvz, &ax, &az); rpTransform(sx - 1, sz - 1, mir, rot, pvx, pvz, &bx, &bz);
    int x0 = px + (ax < bx ? ax : bx), x1 = px + (ax < bx ? bx : ax), z0 = pz + (az < bz ? az : bz), z1 = pz + (az < bz ? bz : az);
    if (st == Ruined_Portal) { rp_frame(px, pz); y = outBuf[100]; }
    else {   /* 네더: 절반은 27~29, 절반은 29~100에서 시작해 네 귀퉁이 중 3곳이 땅이나 용암에 닿을 때까지 내려감 */
        uint64_t r = chunkGenerateRnd(G.seed, px >> 4, pz >> 4);
        if (nextFloat(&r) < 0.05f) nextInt(&r, 3); else nextInt(&r, 10);
        nextInt(&r, 4); nextFloat(&r);
        y = nextFloat(&r) < 0.5f ? 27 + nextInt(&r, 3) : 29 + nextInt(&r, 72);
        for (; y > 15; y--) if ((jcNether(x0, y, z0) != 0) + (jcNether(x1, y, z0) != 0) + (jcNether(x0, y, z1) != 0) + (jcNether(x1, y, z1) != 0) >= 3) break;
    }
    int wx, wz; rpTransform(JC_RP[t][0], JC_RP[t][2], mir, rot, pvx, pvz, &wx, &wz); wx += px; wz += pz; int wy = y + JC_RP[t][1];
    RandomSource r; jcSeed(&r, s, (x0 + (x1 - x0 + 1) / 2) >> 4, (z0 + (z1 - z0 + 1) / 2) >> 4);
    p->chestCount = 1; p->chestPoses[0] = (Pos){wx, wz}; p->lootSeeds[0] = absNextLong(&r); jcY[0][0] = wy;
    /* 용암에 잠긴 칸에는 상자 대신 용암이 남음 (LavaSubmergedBlockProcessor) */
    if (st == Ruined_Portal ? jcBlock(wx, wy, wz) == B_LAVA : jcNether(wx, wy, wz) == 2) p->chestCount = 0;
}
/* 난파선: 청크마다 (그 청크의 상자 수만큼 건너뛰고 → 상자 수만큼). 해변 것은 처음 만들어지는 청크에서만 앞에 난수 하나를 더 써서,
 * 배가 여러 청크에 걸치면 어느 청크인지 시드로는 알 수 없음 → 안 쓰는 쪽으로 계산하고 "틀릴 수 있음" 표시 */
/* 배가 걸친 청크 중 (cx, cz)가 가장 먼저 장식될 비율. 진짜 서버의 기록 7개: 청크 세 칸 길이면 가운데가 먼저인 것은 1x3 4.89%, 2x3 4.69%뿐. 나머지는 대칭이라 고르게 나눔 */
static int jcShipFirst(const int *B, int cx, int cz) {
    int w = B[2] - B[0] + 1, h = B[3] - B[1] + 1, l = w > h ? w : h, n = w * h, at = w > h ? cx - B[0] : cz - B[1], side = n / l;
    if (l < 3) return 1000000 / n;
    int mid = side == 1 ? 48927 : 46869; return (at == 1 ? mid : (1000000 - mid) / 2) / side;
}
/* 배가 걸친 청크 {x0, z0, x1, z1}. 라이브러리의 bb0, bb1은 난파선에서 채워지지 않아서 여기서 구함 (폭 9, 회전 축 (4, 15)) */
static void jcShipBox(const Piece *p, int rot, int x, int z, int *B) {
    const char *n = p->name ? p->name : ""; int d = strstr(n, "fronthalf") ? strstr(n, "upsidedown") ? 22 : 24 : strstr(n, "backhalf") ? strstr(n, "sideways") ? 17 : 16 : 28;
    int x0 = rot == 1 ? 20 - d : rot == 3 ? -11 : 0, z0 = rot & 1 ? 11 : rot == 2 ? 31 - d : 0; x = (x & ~15) + x0; z = (z & ~15) + z0;
    B[0] = x >> 4; B[1] = z >> 4; B[2] = (x + (rot & 1 ? d : 9) - 1) >> 4; B[3] = (z + (rot & 1 ? 9 : d) - 1) >> 4;
}
static void jcShip(int x, int z, const StructureSaltConfig *s, const StructureVariant *sv) {
    Piece *p = &lootPieces[0]; int beach = !isOceanic(sv->biome), B[4], one, done = 0; jcShipBox(p, sv->rotation, x, z, B); one = B[0] == B[2] && B[1] == B[3];
    for (int c = 0; c < p->chestCount; c++) { if (done >> c & 1) continue;
        int cx = p->chestPoses[c].x >> 4, cz = p->chestPoses[c].z >> 4, idx[4], m = 0;
        for (int d = c; d < p->chestCount; d++) if (p->chestPoses[d].x >> 4 == cx && p->chestPoses[d].z >> 4 == cz) { idx[m++] = d; done |= 1 << d; }
        RandomSource r; jcSeed(&r, s, cx, cz); if (beach && one) absNextInt(&r, 3);
        RandomSource t = r; absNextInt(&t, 3);   /* 이 청크가 가장 먼저 만들어지면 높이를 정하느라 난수를 하나 더 씀 (서버 코드의 상자 161개가 모두 둘 중 하나) */
        for (int q = 0; q < m; q++) { absNextLong(&r); absNextLong(&t); }
        for (int q = 0; q < m; q++) { p->lootSeeds[idx[q]] = absNextLong(&r); jcAlt[idx[q]] = absNextLong(&t); if (beach && !one) { jcAltOn |= 1 << idx[q]; jcAltP[idx[q]] = jcShipFirst(B, cx, cz); } } }
}
/* 사막 피라미드: 건물이 향한 방향에 따라 네 상자가 북·동·남·서 순서로 놓임 */
static void jcDesert(int x, int z) {
    static const int L[4][2] = {{10, 8}, {12, 10}, {10, 12}, {8, 10}}; Piece *p = &lootPieces[0]; x &= ~15; z &= ~15;
    uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); int o = nextInt(&r, 4); Pos3 a = {x, 0, z}, b = {x + 20, 0, z + 20};
    for (int c = 0; c < 4; c++) { int lx = L[c][0], lz = L[c][1]; rotPos(a, b, &lx, &lz, o); p->chestPoses[c] = (Pos){lx, lz}; }
}
/* 약탈자 전초기지: 바닥판에 감시탑을 잇는 자리가 둘(x 7, 8)이라, 연결점 5개를 섞은 순서에서 먼저 나온 쪽에 탑이 섬 */
static void jcOutpost(int x, int z, const StructureSaltConfig *s) {
    Piece *p = &lootPieces[0]; x &= ~15; z &= ~15; uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4); int rot = nextInt(&r, 4), a[5] = {0, 1, 2, 3, 4}; nextInt(&r, 1);
    for (int i = 5; i > 1; i--) { int j = nextInt(&r, i), t = a[i - 1]; a[i - 1] = a[j]; a[j] = t; }
    int lx = 9, lz = 10; for (int i = 0; i < 5; i++) if (a[i] >= 3) { lx = 9 + (a[i] == 4); break; }
    int wx = rot == 0 ? lx : rot == 1 ? -lz : rot == 2 ? -lx : lz, wz = rot == 0 ? lz : rot == 1 ? lx : rot == 2 ? -lz : -lx;
    wx += x; wz += z; RandomSource q; jcSeed(&q, s, wx >> 4, wz >> 4); p->chestPoses[0] = (Pos){wx, wz}; p->lootSeeds[0] = absNextLong(&q);
    /* 높이: 바닥판 상자 한가운데 땅 위 13. 덩굴 낀 탑은 칸마다 5%만 놓이는데(칸 좌표로 정해짐), 상자 칸이 걸리면 난수를 하나 더 써서 덮어씀 */
    int mx = (2 * x + (rot == 1 || rot == 2 ? -15 : 15)) / 2, mz = (2 * z + (rot >= 2 ? -15 : 15)) / 2, wy = wg_height(mx, mz) + 13; jcY[0][0] = wy;
    int64_t l = (int64_t)(int32_t)((uint32_t)wx * 3129871u) ^ (int64_t)wz * 116129781LL ^ (int64_t)wy; l = (int64_t)((uint64_t)l * (uint64_t)l * 42317861ULL + (uint64_t)l * 11ULL) >> 16;
    uint64_t f; setSeed(&f, (uint64_t)l); if (nextFloat(&f) <= 0.05f) p->lootSeeds[0] = absNextLong(&q);
}
#include "java_mine.h"
static void jcFix(int st, int x, int z, const StructureVariant *sv, const StructureSaltConfig *s, int n) {
    jcAltOn = 0;
    for (int i = 0; i < n; i++) for (int c = 0; c < 4; c++) { jcY[i][c] = JCY_NONE; jcU[i][c] = 0; }
    if (G_ED || G.mc < MC_1_18 || n <= 0) return;
    switch (st) {
    case Fortress: jcFortress(s, n); break;
    case Stronghold: jcStronghold(s, n); break;
    case Ruined_Portal: case Ruined_Portal_N: jcPortal(st, x & ~15, z & ~15, sv, s); break;
    case Shipwreck: jcShip(x, z, s, sv); break;
    case Desert_Pyramid: jcDesert(x, z); break;
    case Outpost: jcOutpost(x, z, s); break;
    case Mineshaft: jcMine(x, z, s, n); break;
    }
}
/* 난파선·차원문은 구조물 종류마다 난수 번호가 달라서, 게임이 보는 자리의 바이옴으로 종류를 정함 */
static int jcBiome(int st, int x, int z, int biome) {
    if (G_ED || G.mc < MC_1_18 || curDim != 0) return biome;
    if (st == Mineshaft) return getBiomeAt(&G, 4, ((x & ~15) + 8) >> 2, 50 >> 2, (z & ~15) >> 2);
    if (st == Ruined_Portal && jpNew()) { int t = javaPortal(x, z); return t < 0 ? biome : t; }
    if (st == Shipwreck) { int mx = (x & ~15) + 8, mz = (z & ~15) + 8; return getBiomeAt(&G, 4, mx >> 2, wg_height(mx, mz) >> 2, mz >> 2); }
    return biome;
}
