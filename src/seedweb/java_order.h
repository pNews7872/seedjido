/* 청크가 장식되는 순서에 따라 달라지는 던전 (자바 1.18 이상). 이웃 8청크 중 무엇이 먼저 장식됐는지 정해 주고 그 청크의 던전을 다시 계산함
 * 게임에서는 청크마다 용암 호수 → 정동 → 폐광·회당 → 던전을 놓고 다음 청크로 감. 먼저 장식된 이웃이 놓은 것은 이 청크의 던전이 볼 때 이미 있음
 * 26.4.1 서버 코드를 순서 22가지로 돌린 결과(월드 160곳)와 순서마다 맞춰 봄 (2026-12-28, 자바 5) */
static int joN, joX[14], joY[14], joZ[14], joM[14], joF0;
/* 던전마다 놓인 상자. 나중에 장식될 이웃 청크로 넘어간 상자는, 그 청크의 폐광·회당이 지나는 칸이면 지워짐 */
static int joCN[14], joC3[14][2][3], joChOn = 0; static uint64_t joCS[14][2];
static void joChests(int i) { i -= joF0; if (i < 0 || i >= 14) return; int n = 0;
    for (int k = 0; k < jdChestN; k++) { const int *c = jdChest[k]; if (((c[0] >> 4) != jdCX || (c[2] >> 4) != jdCZ) && !jdSeen(c[0], c[2]) && (jdMine(c[0], c[1], c[2]) || jbAt(c[0], c[1], c[2]) || jdMFloor(c[0], c[1], c[2]))) continue; memcpy(joC3[i][n], c, sizeof joC3[0][0]); joCS[i][n++] = jdSeed[k]; } joCN[i] = n; }
/* 이웃 하나가 먼저 놓은 던전. 그 이웃이 가장 먼저 장식됐다고 치고 셈 */
typedef struct { int ok, cx, cz, ver, nb, ns, nh; uint64_t s; int b[14][6], q[42][3], h[256][3]; } JoC;
static JoC joC[512];
static JoC *joPre(int cx, int cz) {
    JoC *c = &joC[(cx & 31) << 4 | (cz & 15)]; if (c->ok && c->cx == cx && c->cz == cz && c->s == G.seed && c->ver == jbVer) return c;
    int o = jdOrd; jdOrd = 0; jdBoxN = jdSolN = jdHoleN = 0; jdLakes(cx, cz, 0); int want[2] = { 1 << 30, 0 }; jdChunk(cx, cz, want); jdOrd = o;
    c->ok = 1; c->cx = cx; c->cz = cz; c->s = G.seed; c->ver = jbVer; c->nb = jdBoxN > 14 ? 14 : jdBoxN; c->ns = jdSolN > 42 ? 42 : jdSolN; c->nh = jdHoleN > 256 ? 256 : jdHoleN;
    memcpy(c->b, jdBox, sizeof c->b[0] * c->nb); memcpy(c->q, jdSol, sizeof c->q[0] * c->ns); memcpy(c->h, jdHole, sizeof c->h[0] * c->nh); return c;
}
/* 청크 하나의 던전을 featBuf 대신 joX..에. mask = 먼저 장식된 이웃 */
static void joRun(int cx, int cz, int mask) {
    static JoC *P[8]; int np = 0; for (int q = 0; q < 9; q++) if (q != 4 && mask >> q & 1) P[np++] = joPre(cx + q / 3 - 1, cz + q % 3 - 1);
    jdOrd = mask; jdLakes(cx, cz, 0);
    if (mask) { static int o[2][3]; static uint8_t c[2][2048]; int n0 = jdLakeN, ji = jiOn; memcpy(o, jdLakeO, sizeof o); memcpy(c, jdLakeC, sizeof c); int tot = n0; static int O[18][3]; static uint8_t CC[18][2048]; memcpy(O, o, sizeof o); memcpy(CC, c, sizeof c);   /* 이 청크의 호수가 맨 앞 */
        for (int q = 0; q < 9; q++) if (mask >> q & 1) { jdLakes(cx + q / 3 - 1, cz + q % 3 - 1, 0); for (int i = 0; i < jdLakeN && tot < 18; i++) { memcpy(O[tot], jdLakeO[i], sizeof O[0]); memcpy(CC[tot++], jdLakeC[i], 2048); } }
        memcpy(jdLakeO, O, sizeof O); memcpy(jdLakeC, CC, sizeof CC); jdLakeN = tot; jiOn = ji; }
    jdBoxN = jdSolN = jdHoleN = 0;
    for (int i = 0; i < np; i++) { for (int k = 0; k < P[i]->nb && jdBoxN < 96; k++) memcpy(jdBox[jdBoxN++], P[i]->b[k], sizeof jdBox[0]); for (int k = 0; k < P[i]->ns && jdSolN < 288; k++) memcpy(jdSol[jdSolN++], P[i]->q[k], sizeof jdSol[0]); for (int k = 0; k < P[i]->nh && jdHoleN < 2048; k++) memcpy(jdHole[jdHoleN++], P[i]->h[k], sizeof jdHole[0]); }
    int f0 = featN > 2034 ? 2034 : featN, f1 = featN, keep[56]; memcpy(keep, featBuf + f0 * 4, sizeof keep); featN = f0; joF0 = f0; jdChunk(cx, cz, 0); joN = featN - f0; for (int i = 0; i < joN; i++) { const int *f = featBuf + (f0 + i) * 4; joX[i] = f[0]; joY[i] = f[1]; joZ[i] = f[2]; joM[i] = f[3]; } memcpy(featBuf + f0 * 4, keep, sizeof keep); featN = f1; jdOrd = -1;
}
static void joTile(int cx, int cz) { ensureTN(); int tx = fdiv(cx, 16) * 256, tz = fdiv(cz, 16) * 256; c3Raw = 1; if (ensureCarve3D(tx, tz) || ccx0 != tx / 4 - CCB || ccz0 != tz / 4 - CCB) cornerReset(tx / 4, tz / 4); jdTileInit(tx, tz); jdBury(tx, tz); }
static void joEnd(void) { jiOn = 0; c3Raw = 0; c3dirty = 1; if (jdBuryOn) { int q = 0; beard_set(&q, 0, &q, 0, 0); } }
/* 시험용: 먼저 장식된 이웃을 정해 주고 그 청크의 던전. out[i*4] = x, y, z, flag */
__attribute__((export_name("java_dorder"))) int java_dorder(int cx, int cz, int mask) {
    if (G_ED || G.mc < MC_1_18) return -1; joTile(cx, cz); joRun(cx, cz, mask & 0x1EF); joEnd();
    for (int i = 0; i < joN; i++) { int *o = outBuf + i * 4; o[0] = joX[i]; o[1] = joY[i]; o[2] = joZ[i]; o[3] = joM[i]; } return joN;
}
/* 실제로 플레이할 때 먼저 장식된 이웃의 조합이 나오는 비율 (백만분율). 비트 = 이웃 (-1,-1) (-1,0) (-1,1) (0,-1) (0,1) (1,-1) (1,0) (1,1)
 * 26.4.1 진짜 서버에서 가짜 플레이어를 걷기 2, 겉날개 2, 순간이동 2번 움직여 잰 청크 25,763개 (2026-12-28). 가는 방향은 모르므로 돌리고 뒤집은 여덟 가지의 평균 */
static const int joW[256] = { 499,7,259,361,7,0,361,14283,259,361,0,11707,2,0,5,97860,259,2,0,5,361,0,11707,97860,8,0,0,0,0,14,0,14283,7,0,2,0,0,0,0,0,361,14283,5,97860,0,0,0,11707,2,0,0,0,0,0,0,5,0,14,0,0,8,0,0,361,259,2,8,0,2,0,0,14,0,5,0,0,0,0,0,0,0,0,0,0,5,0,0,0,0,0,0,0,0,0,0,0,361,0,0,14,0,0,8,0,11707,97860,0,14283,0,5,0,361,5,0,0,0,0,0,0,2,0,0,0,0,0,2,0,7,7,0,2,0,0,0,0,0,2,0,0,0,0,0,0,5,361,0,5,0,14283,0,97860,11707,0,8,0,0,14,0,0,361,0,0,0,0,0,0,0,0,0,0,0,5,0,0,0,0,0,0,0,0,0,0,5,0,14,0,0,2,0,8,2,259,361,0,0,8,0,0,14,0,5,0,0,0,0,0,0,2,11707,0,0,0,97860,5,14283,361,0,0,0,0,0,2,0,7,14283,0,14,0,0,0,0,8,97860,11707,0,361,5,0,2,259,97860,5,0,2,11707,0,361,259,14283,361,0,7,361,259,7,499 };
/* 청크의 던전 자리마다 있을 확률. full & 2면 순서가 무작위라고 봄: 관계있는 이웃 k곳 중 정해진 j곳만 먼저일 확률 = j!(k-j)!/(k+1)!
 * 관계있는 이웃 = 그 이웃 하나를 먼저로 넣거나 빼면 던전 목록이 달라지는 곳. out[i*5] = x, y, z, flag, 확률(백만분율). full & 1이면 256가지를 모두 셈 (시험용) */
static struct { int x, y, z, f; double p; } joR[64]; static int joRN;
static int joSig(int i) { if (!joChOn) return 0; uint32_t h = joCN[i] + 1; for (int k = 0; k < joCN[i]; k++) h = (h ^ (uint32_t)joCS[i][k]) * 16777619u + joC3[i][k][0] * 31 + joC3[i][k][2]; return (int)h; }   /* 상자까지 견줄 때 */
static int joSame(const int *a, int na) { if (na != joN) return 0; for (int i = 0; i < na; i++) if (a[i * 3] != joX[i] || a[i * 3 + 1] != joY[i] || a[i * 3 + 2] != (joZ[i] ^ joSig(i))) return 0; return 1; }
static int joKeep(int *a) { for (int i = 0; i < joN; i++) { a[i * 3] = joX[i]; a[i * 3 + 1] = joY[i]; a[i * 3 + 2] = joZ[i] ^ joSig(i); } return joN; }
__attribute__((export_name("java_dprob"))) int java_dprob(int cx, int cz, int full) {
    if (G_ED || G.mc < MC_1_18) return -1; joTile(cx, cz); static int A[42], B[42]; int na, nb, rel[8], k = 0; joRN = 0;
    if (full & 1) { for (int q = 0; q < 9; q++) if (q != 4) rel[k++] = q; }
    else { joRun(cx, cz, 0); na = joKeep(A); joRun(cx, cz, 0x1EF); nb = joKeep(B);
        for (int q = 0; q < 9; q++) if (q != 4) { joRun(cx, cz, 1 << q); int d = !joSame(A, na); if (!d) { joRun(cx, cz, 0x1EF & ~(1 << q)); d = !joSame(B, nb); } if (d) rel[k++] = q; } }
    static double pw[256]; memset(pw, 0, sizeof pw); double tw = 0; for (int c = 0; c < 256; c++) { int s = 0; for (int i = 0; i < k; i++) { int b = rel[i] > 4 ? rel[i] - 1 : rel[i]; if (c >> b & 1) s |= 1 << i; } pw[s] += joW[c]; tw += joW[c]; }
    double fac[10] = { 1 }; for (int i = 1; i < 10; i++) fac[i] = fac[i - 1] * i;
    for (int s = 0; s < 1 << k; s++) { int m = 0, j = 0; for (int i = 0; i < k; i++) if (s >> i & 1) { m |= 1 << rel[i]; j++; } double w = full & 2 ? fac[j] * fac[k - j] / fac[k + 1] : pw[s] / tw; if (w <= 0) continue; joRun(cx, cz, m);
        for (int i = 0; i < joN; i++) { int t = 0; while (t < i && (joX[t] != joX[i] || joY[t] != joY[i] || joZ[t] != joZ[i])) t++; if (t < i) continue;   /* 같은 칸에 던전이 두 번 놓이면 한 번만 셈 */
            t = 0; while (t < joRN && (joR[t].x != joX[i] || joR[t].y != joY[i] || joR[t].z != joZ[i])) t++; if (t == joRN) { if (t >= 64) continue; joRN++; joR[t].x = joX[i]; joR[t].y = joY[i]; joR[t].z = joZ[i]; joR[t].f = joM[i]; joR[t].p = 0; } joR[t].p += w; } }
    joEnd(); for (int i = 0; i < joRN; i++) { int *o = outBuf + i * 5; o[0] = joR[i].x; o[1] = joR[i].y; o[2] = joR[i].z; o[3] = joR[i].f; o[4] = (int)(joR[i].p * 1e6 + 0.5); } return joRN;
}
/* 확률 줄마다 [묶음 번호, 묶음 가운데 하나가 있을 확률(백만분율)]. 같은 던전(통로)의 상자 중 어느 순서에서도 함께 나오지 않는 것끼리 = 하나가 자리나 내용물을 바꾼 것 (java_dcprob, java_cprob 뒤에 읽기) */
static int joG[1024 * 2]; __attribute__((export_name("java_pgrp_ptr"))) int *java_pgrp_ptr(void) { return joG; }
/* 청크의 던전 상자마다 있을 확률. feat_ptr()에 정수 9개씩: 상자 x, y, z, 확률(백만분율), 씨앗(낮은 쪽, 높은 쪽), 그 던전의 생성기 x, y, z
 * mask가 0 이상이면 먼저 장식된 이웃을 그대로 정해 준 결과 하나 (시험용) */
static struct { int x, y, z, a, b, c; uint64_t s; double p; uint64_t m[4]; } joQ[128]; static int joQN, joQS; static double joQW[256];
static void joSum(double w) { for (int i = 0; i < joN; i++) for (int k = 0; k < joCN[i]; k++) { const int *c = joC3[i][k]; int t = 0; while (t < joQN && (joQ[t].s != joCS[i][k] || joQ[t].x != c[0] || joQ[t].y != c[1] || joQ[t].z != c[2])) t++;
    if (t == joQN) { if (joQN >= 128) continue; joQN++; joQ[t].x = c[0]; joQ[t].y = c[1]; joQ[t].z = c[2]; joQ[t].a = joX[i]; joQ[t].b = joY[i]; joQ[t].c = joZ[i]; joQ[t].s = joCS[i][k]; joQ[t].p = 0; memset(joQ[t].m, 0, sizeof joQ[t].m); } joQ[t].p += w; joQ[t].m[joQS >> 6] |= 1ull << (joQS & 63); } }
static void joGroup(void) { static uint64_t M[128][4]; for (int i = 0; i < joQN; i++) { int g = i; memcpy(M[i], joQ[i].m, sizeof M[0]); if (joQ[i].p < 0.999999) for (int t = 0; t < i; t++) { if (joG[t * 2] != t || joQ[t].p > 0.999999 || joQ[t].a != joQ[i].a || joQ[t].b != joQ[i].b || joQ[t].c != joQ[i].c) continue; int hit = 0; for (int k = 0; k < 4; k++) hit |= (M[t][k] & joQ[i].m[k]) != 0; if (!hit) { g = t; for (int k = 0; k < 4; k++) M[t][k] |= joQ[i].m[k]; break; } } joG[i * 2] = g; }
    for (int i = 0; i < joQN; i++) { int g = joG[i * 2]; double p = 0; for (int s = 0; s < 256; s++) if (M[g][s >> 6] >> (s & 63) & 1) p += joQW[s]; joG[i * 2 + 1] = (int)(p * 1e6 + 0.5); } }
__attribute__((export_name("java_dcprob"))) int java_dcprob(int cx, int cz, int mask) {
    if (G_ED || G.mc < MC_1_18) return -1; joTile(cx, cz); static int A[42], B[42]; int na, nb, rel[8], k = 0; joQN = joQS = 0; memset(joQW, 0, sizeof joQW); joQW[0] = 1;
    if (mask >= 0) { joRun(cx, cz, mask & 0x1EF); joSum(1); }
    else { joChOn = 1; joRun(cx, cz, 0); na = joKeep(A); joRun(cx, cz, 0x1EF); nb = joKeep(B);
        for (int q = 0; q < 9; q++) if (q != 4) { joRun(cx, cz, 1 << q); int d = !joSame(A, na); if (!d) { joRun(cx, cz, 0x1EF & ~(1 << q)); d = !joSame(B, nb); } if (d) rel[k++] = q; } joChOn = 0;
        static double pw[256]; memset(pw, 0, sizeof pw); double tw = 0; for (int c = 0; c < 256; c++) { int s = 0; for (int i = 0; i < k; i++) { int b = rel[i] > 4 ? rel[i] - 1 : rel[i]; if (c >> b & 1) s |= 1 << i; } pw[s] += joW[c]; tw += joW[c]; }
        for (int s = 0; s < 1 << k; s++) if (pw[s] > 0) { int m = 0; for (int i = 0; i < k; i++) if (s >> i & 1) m |= 1 << rel[i]; joRun(cx, cz, m); joQS = s; joQW[s] = pw[s] / tw; joSum(joQW[s]); } if (!(pw[0] > 0)) joQW[0] = 0; }
    joGroup(); joEnd(); for (int i = 0; i < joQN; i++) { int *o = featBuf + i * 9; o[0] = joQ[i].x; o[1] = joQ[i].y; o[2] = joQ[i].z; o[3] = (int)(joQ[i].p * 1e6 + 0.5); o[4] = (int)(uint32_t)joQ[i].s; o[5] = (int)(uint32_t)(joQ[i].s >> 32); o[6] = joQ[i].a; o[7] = joQ[i].b; o[8] = joQ[i].c; } return joQN;
}
