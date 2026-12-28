/* 동굴 거미 생성기의 자리별 확률 (자바). 거미 통로마다 생성기는 하나이고, 통로가 지나는 청크 중 먼저 장식된 청크의 난수로 자리가 정해짐.
 * 같은 청크를 지나는 통로끼리는 난수를 이어 쓰므로, 통로마다 "이미 놓였나"의 조합을 모두 지어 두고 청크 순서대로 따라감.
 * 실제로 플레이할 때의 순서는 한 방향으로 훑는 것과 거의 같음 (진짜 서버에서 잰 이웃 비율: 둘 다 나중 = 붙은 이웃 37.5%, 한 칸 건너 25%, 마주 보는 이웃 3%. 직선으로 훑으면 37.5%, 25%, 0%)
 * 그래서 방향 64가지로 훑어 나온 비율을 확률로 함. 2026-12-28 자바 5 */
#define JS_C 400
#define JS_L 12
#define JS_X 6
typedef struct { Piece *p; int main, x0, z0, x1, z1, done; } JsP;   /* 거미 통로와 지나는 청크 */
typedef struct { int cx, cz, n, nx, id[JS_L]; } JsC;
typedef struct { uint16_t on, hn; int h0; short y[JS_L]; int x[JS_L], z[JS_L]; } JsR;   /* on = 이 청크가 놓은 통로, y = NOY면 바로 지워짐 */
static JsP jsP[512]; static JsC jsC[JS_C]; static JsR jsRs[JS_C][1 << JS_X]; static int jsPN, jsCN, jsLoss, jsRank[33 * 33];
static struct { int x, y, z, c, w; } jsO[1024]; static int jsON;
/* 수레 상자: 그 청크의 난수로 놓이므로, 청크가 장식될 때의 조합마다 목록이 다름 */
#define JS_H 24000
static struct { int x, y, z, c; uint64_t s; } jsH[JS_H]; static int jsHN, jsCart = 0; static struct { int x, y, z, c, w; uint64_t s; } jsQ[1024]; static int jsQN, jsA; static uint64_t jsQM[1024];
static int jsAdd(int cx, int cz) { for (int i = 0; i < jsCN; i++) if (jsC[i].cx == cx && jsC[i].cz == cz) return i; if (jsCN >= JS_C) { jsLoss++; return -1; } jsC[jsCN].cx = cx; jsC[jsCN].cz = cz; jsC[jsCN].n = jsC[jsCN].nx = 0; return jsCN++; }
static int jsHit(const JsP *q, int cx, int cz) { return cx >= q->x0 && cx <= q->x1 && cz >= q->z0 && cz <= q->z1; }
static int jsWide(const JsP *q) { return q->x0 != q->x1 || q->z0 != q->z1; }
static int jsTileCmp(const void *a, const void *b) { const JsC *p = a, *q = b; int d = (p->cz >> 4) - (q->cz >> 4); if (!d) d = (p->cx >> 4) - (q->cx >> 4); return d ? d : p->cz != q->cz ? p->cz - q->cz : p->cx - q->cx; }
/* 폐광 하나의 거미 통로가 지나는 청크들을, 조합마다 지어 둠 */
static int jsBuild(int scx, int scz, const StructureSaltConfig *s) {
    jsPN = jsCN = jsON = jsLoss = jsHN = 0; jdTX = 1 << 30; int mesa = 0; if (!mineshaftBiome(scx, scz, &mesa)) return 0;
    jmLoad(&jmL[0], scx, scz, lootPieces, 1024); jmLN = 1; JmS *A = &jmL[0]; int any = 0; for (int i = 0; i < A->np; i++) any |= A->p[i].type == MS_CORRIDOR && (jsCart || (A->p[i].additionalData >> 1 & 1)); if (!any) return 0;
    static Pos near_[1200]; int nn = getMineshafts(G.mc, G.seed, scx - 16, scz - 16, scx + 16, scz + 16, near_, 1200); if (nn > 1200) nn = 1200;
    for (int k = 0; k < nn && jmLN < JM_MAXS; k++) { int cx = near_[k].x >> 4, cz = near_[k].z >> 4, m2 = 0; if (cx == scx && cz == scz) continue; if (!mineshaftBiome(cx, cz, &m2) || (m2 && !mesa)) continue;
        jmLoad(&jmL[jmLN], cx, cz, jmPool[jmLN - 1], 512); JmS *t = &jmL[jmLN]; if (t->x1 >> 4 < A->x0 >> 4 || t->x0 >> 4 > A->x1 >> 4 || t->z1 >> 4 < A->z0 >> 4 || t->z0 >> 4 > A->z1 >> 4) continue; jmLN++; }
    for (int k = 0; k < jmLN; k++) if (jmL[k].mesa == mesa) for (int i = 0; i < jmL[k].np && jsPN < 512; i++) { Piece *p = &jmL[k].p[i]; if (p->type != MS_CORRIDOR || !(p->additionalData >> 1 & 1)) continue;
        JsP *q = &jsP[jsPN++]; q->p = p; q->main = k ? -1 : i; q->x0 = p->bb0.x >> 4; q->x1 = p->bb1.x >> 4; q->z0 = p->bb0.z >> 4; q->z1 = p->bb1.z >> 4; }
    for (int i = 0; i < jsPN; i++) if (jsP[i].main >= 0) for (int a = jsP[i].x0; a <= jsP[i].x1; a++) for (int b = jsP[i].z0; b <= jsP[i].z1; b++) jsAdd(a, b);
    if (jsCart) for (int i = 0; i < A->np; i++) { const Piece *p = &A->p[i]; if (p->type == MS_CORRIDOR) for (int a = p->bb0.x >> 4; a <= p->bb1.x >> 4; a++) for (int b = p->bb0.z >> 4; b <= p->bb1.z >> 4; b++) jsAdd(a, b); }
    int n0 = jsCN; for (int i = 0; i < jsPN; i++) if (jsP[i].main < 0) { int t = 0; for (int c = 0; c < n0 && !t; c++) t = jsHit(&jsP[i], jsC[c].cx, jsC[c].cz); if (t) for (int a = jsP[i].x0; a <= jsP[i].x1; a++) for (int b = jsP[i].z0; b <= jsP[i].z1; b++) jsAdd(a, b); }
    qsort(jsC, jsCN, sizeof(JsC), jsTileCmp);
    for (int c = 0; c < jsCN; c++) { JsC *C = &jsC[c]; for (int w = 1; w >= 0; w--) for (int i = 0; i < jsPN; i++) if (jsWide(&jsP[i]) == w && jsHit(&jsP[i], C->cx, C->cz)) { if (C->n >= JS_L || (w && C->nx >= JS_X)) { jsLoss++; continue; } C->id[C->n++] = i; C->nx += w; } }   /* 여러 청크에 걸친 통로가 앞 */
    c3Raw = 1; c3dirty = 1; int BX = 1 << 30, BZ = 0; jmTOn = 1;
    for (int c = 0; c < jsCN; c++) { JsC *C = &jsC[c]; int cx = C->cx, cz = C->cz, tx = cx >> 4, tz = cz >> 4; jmX = cx; jmZ = cz; memset(jmT, 0, sizeof jmT); for (int i = 0; i < 256; i++) jmH[i >> 4][i & 15] = -9999;
        if (BX != tx || BZ != tz) { BX = tx; BZ = tz; jdBury(tx * 256, tz * 256); }
        bmsBlockC(cx * 16, 0, cz * 16); jdLakes(cx, cz, 0); jgNoise(); jdGeoN = 0; jmPre = 1; jdGeos(cx, cz); jpChunk(cx, cz);
        int slot[32], slo[32], no = 0; memset(slot, -1, sizeof slot); memset(slo, -1, sizeof slo);
        for (int dx = -8; dx <= 8; dx++) for (int dz = -8; dz <= 8; dz++) for (int k = 0; k < jmLN; k++) { JmS *t = &jmL[k]; if (t->cx != cx + dx || t->cz != cz + dz) continue;
            if (t->x1 >> 4 < cx || t->x0 >> 4 > cx || t->z1 >> 4 < cz || t->z0 >> 4 > cz) continue;
            uint32_t h = jmHash((uint64_t)(uint32_t)t->cx | (uint64_t)(uint32_t)t->cz << 32) & 31; int *S = t->mesa == mesa ? slot : slo; no += S == slo; while (S[h] >= 0) h = (h + 1) & 31; S[h] = k; }
        for (int f = 0; f < 1 << C->nx; f++) { JsR *R = &jsRs[c][f]; R->on = 0; for (int i = 0; i < C->n; i++) { Piece *p = jsP[C->id[i]].p; p->additionalData &= ~4; if (i < C->nx && f >> i & 1) p->additionalData |= 4; }
            memset(jmB, 0, sizeof jmB); RandomSource r;
            if (no) { StructureSaltConfig so; if (getStructureSaltConfig(Mineshaft, G.mc, plains, &so)) { jcSeed(&r, &so, cx, cz); for (int q = 31; q >= 0; q--) if (slo[q] >= 0) jmPlace(&jmL[slo[q]], 0, &r); jmOther(); } }
            for (int i = 0; i < A->np; i++) A->p[i].chestCount = 0; jcSeed(&r, s, cx, cz); g_jmN = 0;
            for (int q = 31; q >= 0; q--) if (slot[q] >= 0) jmPlace(&jmL[slot[q]], slot[q] == 0, &r);
            R->h0 = jsHN; for (int i = 0; i < A->np; i++) { Piece *p = &A->p[i]; if (jsCart) for (int k = 0; k < p->chestCount; k++) { if (jsHN >= JS_H) { jsLoss++; break; } jsH[jsHN].x = p->chestPoses[k].x; jsH[jsHN].y = jcY[i][k]; jsH[jsHN].z = p->chestPoses[k].z; jsH[jsHN].c = i; jsH[jsHN++].s = p->lootSeeds[k]; } p->chestCount = 0; } R->hn = jsHN - R->h0;
            /* 놓인 차례 = 조각 차례 */
            int g = 0; for (int i = 0; i < C->n; i++) { JsP *q = &jsP[C->id[i]]; if (!(q->p->additionalData & 4) || (i < C->nx && f >> i & 1)) continue; R->on |= 1 << i; R->y[i] = NOY; }
            for (int pi = 0; pi < A->np && g < g_jmN; pi++) for (int i = 0; i < C->n; i++) if (jsP[C->id[i]].main == pi && R->on >> i & 1) { int x = g_jmX[g], y = g_jmY[g], z = g_jmZ[g]; g++; jbPro = 1; int ok = jmB[y + 64][z & 15][x & 15] == JM_SPN && !jbAt(x, y, z); jbPro = 0; if (ok) { R->x[i] = x; R->y[i] = y; R->z[i] = z; } }
        }
    }
    jmTOn = 0; while (jpN) jpB[jpT[--jpN]] = 0; jiOn = 0; if (jdBuryOn) { int q0 = 0; beard_set(&q0, 0, &q0, 0, 0); jdBuryOn = 0; } c3Raw = 0; c3dirty = 1; jmPre = 0; g_jmN = 0;
    return jsCN;
}
/* 정해진 차례로 따라가며 놓인 자리를 더함 */
static void jsWalk(const double *key) {
    static int o[JS_C]; for (int i = 0; i < jsCN; i++) { int k = i; while (k && key[o[k - 1]] > key[i]) { o[k] = o[k - 1]; k--; } o[k] = i; }
    for (int i = 0; i < jsPN; i++) jsP[i].done = 0;
    for (int k = 0; k < jsCN; k++) { const JsC *C = &jsC[o[k]]; int f = 0; for (int i = 0; i < C->nx; i++) f |= jsP[C->id[i]].done << i; const JsR *R = &jsRs[o[k]][f];
        for (int i = R->h0; i < R->h0 + R->hn; i++) { int t = 0; while (t < jsQN && (jsQ[t].s != jsH[i].s || jsQ[t].x != jsH[i].x || jsQ[t].y != jsH[i].y || jsQ[t].z != jsH[i].z)) t++; if (t == jsQN) { if (jsQN >= 1024) { jsLoss++; continue; } jsQN++; jsQ[t].x = jsH[i].x; jsQ[t].y = jsH[i].y; jsQ[t].z = jsH[i].z; jsQ[t].c = jsH[i].c; jsQ[t].s = jsH[i].s; jsQ[t].w = 0; jsQM[t] = 0; } jsQ[t].w++; jsQM[t] |= 1ull << jsA; }
        for (int i = 0; i < C->n; i++) if (R->on >> i & 1) { JsP *q = &jsP[C->id[i]]; q->done = 1; if (q->main < 0 || R->y[i] == NOY) continue; int t = 0; while (t < jsON && (jsO[t].x != R->x[i] || jsO[t].y != R->y[i] || jsO[t].z != R->z[i] || jsO[t].c != q->main)) t++;
            if (t == jsON) { if (jsON >= 1024) continue; jsON++; jsO[t].x = R->x[i]; jsO[t].y = R->y[i]; jsO[t].z = R->z[i]; jsO[t].c = q->main; jsO[t].w = 0; } jsO[t].w++; } }
}
/* 폐광(시작 청크)의 거미 생성기 후보. rank 0 = 확률, 1 = java_sprank_ptr에 넣은 차례 하나 (시험용, 33x33, 가운데가 시작 청크). feat_ptr()에 x, y, z, 확률(백만분율), 통로 번호 */
__attribute__((export_name("java_sprank_ptr"))) int *java_sprank_ptr(void) { return jsRank; }
static int jsRun(int scx, int scz, int rank, int cart) {
    StructureSaltConfig s; int mesa = 0; if (G_ED || G.mc < MC_1_18 || !mineshaftBiome(scx, scz, &mesa) || !getStructureSaltConfig(Mineshaft, G.mc, mesa ? badlands : plains, &s)) return -1;
    ensureTN(); static int kx = 1 << 30, kz, kv, km, kc; static uint64_t ks; if (kc != cart || kx != scx || kz != scz || kv != jbVer || km != G.mc || ks != G.seed) { jsCart = cart; jsBuild(scx, scz, &s); kc = cart; kx = scx; kz = scz; kv = jbVer; km = G.mc; ks = G.seed; } jsON = jsQN = 0; if (!jsCN) return 0; static double key[JS_C]; int N = rank ? 1 : 64;
    for (int a = 0; a < N; a++) { double t = (a + 0.37) * 2 * M_PI / N, c = cos(t), d = sin(t); for (int i = 0; i < jsCN; i++) { int u = jsC[i].cx - scx, v = jsC[i].cz - scz; key[i] = rank ? (abs(u) > 16 || abs(v) > 16 ? 1e9 : jsRank[(u + 16) * 33 + v + 16]) : u * c + v * d; } jsA = a; jsWalk(key); }
    return N;
}
__attribute__((export_name("java_sprob"))) int java_sprob(int scx, int scz, int rank) {
    int N = jsRun(scx, scz, rank, 0); if (N <= 0) return N; int n = 0; for (int i = 0; i < jsON && n < 1024; i++, n++) { int *o = featBuf + n * 5; o[0] = jsO[i].x; o[1] = jsO[i].y; o[2] = jsO[i].z; o[3] = (int)(jsO[i].w * 1e6 / N + 0.5); o[4] = jsO[i].c; } return n;
}
__attribute__((export_name("java_sploss"))) int java_sploss(void) { return jsLoss; }
/* 표시된 생성기 하나 (x, y, z)와 같은 통로의 후보 모두. feat_ptr()에 x, y, z, 확률(백만분율), 통로 번호. 첫 줄이 물어본 자리. 못 찾으면 0 */
__attribute__((export_name("java_spat"))) int java_spat(int x, int y, int z) {
    if (G_ED || G.mc < MC_1_18) return -1; ensureTN(); static Pos ms[256]; int n = getMineshafts(G.mc, G.seed, (x >> 4) - 9, (z >> 4) - 9, (x >> 4) + 9, (z >> 4) + 9, ms, 256); if (n > 256) n = 256;
    for (int k = 0; k < n; k++) { int cx = ms[k].x >> 4, cz = ms[k].z >> 4, mesa, hit = 0; if (!mineshaftBiome(cx, cz, &mesa)) continue;
        int np = getMineshaftPieces(pieces, 1024, G.mc, G.seed, cx, cz); for (int i = 0; i < np && i < 1024; i++) hit |= pieces[i].type == MS_CORRIDOR && (pieces[i].additionalData >> 1 & 1) && x >= pieces[i].bb0.x && x <= pieces[i].bb1.x && z >= pieces[i].bb0.z && z <= pieces[i].bb1.z;
        if (!hit) continue; int m = java_sprob(cx, cz, 0), at = -1; for (int i = 0; i < m; i++) { const int *o = featBuf + i * 5; if (o[0] == x && o[1] == y && o[2] == z) at = i; } if (at < 0) continue;
        int c = featBuf[at * 5 + 4], t = 1, first[5]; memcpy(first, featBuf + at * 5, sizeof first); static int tmp[64][5]; for (int i = 0; i < m && t < 64; i++) if (i != at && featBuf[i * 5 + 4] == c) memcpy(tmp[t++], featBuf + i * 5, sizeof first);
        memcpy(tmp[0], first, sizeof first); memcpy(featBuf, tmp, sizeof first * t); return t; }
    return 0;
}
/* 폐광(시작 청크)의 수레 상자 후보. feat_ptr()에 정수 7개씩: x, y, z, 확률(백만분율), 통로 번호, 내용물 씨앗(낮은 쪽, 높은 쪽) */
__attribute__((export_name("java_cprob"))) int java_cprob(int scx, int scz, int rank) {
    int N = jsRun(scx, scz, rank, 1); if (N <= 0) return N;
    for (int i = 0; i < jsQN; i++) { int *o = featBuf + i * 7; o[0] = jsQ[i].x; o[1] = jsQ[i].y; o[2] = jsQ[i].z; o[3] = (int)(jsQ[i].w * 1e6 / N + 0.5); o[4] = jsQ[i].c; o[5] = (int)(uint32_t)jsQ[i].s; o[6] = (int)(uint32_t)(jsQ[i].s >> 32); }
    static uint64_t M[1024]; for (int i = 0; i < jsQN; i++) { int g = i; M[i] = jsQM[i]; if (jsQ[i].w < N) for (int t = 0; t < i; t++) if (joG[t * 2] == t && jsQ[t].w < N && jsQ[t].c == jsQ[i].c && !(M[t] & jsQM[i])) { g = t; M[t] |= jsQM[i]; break; } joG[i * 2] = g; }   /* 같은 통로에서 함께 나오지 않는 상자끼리 묶음 */
    for (int i = 0; i < jsQN; i++) joG[i * 2 + 1] = (int)(__builtin_popcountll(M[joG[i * 2]]) * 1e6 / N + 0.5);
    return jsQN;
}
