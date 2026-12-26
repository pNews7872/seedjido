/* 자바 자수정 정동의 블록 모양 (GeodeFeature, 26.4.1): 어느 칸이 공기이고 어느 칸이 단단한지. 던전 판정용. 2026-12-23
 * 자리와 난수는 doGeodes와 같음. 물·용암에 닿아 취소되는 것(껍질 점 2개 이상)까지 봄 */
typedef struct { int x, y, z, cx, cz, n, crack, p[4][4], c[3][3]; double air, in, mid, out, csz; } JGeo;
static PerlinNoise jgA, jgB; static uint64_t jgSeed; static int jgInit;
static void jgNoise(void) {   /* NormalNoise(-4, [1]) : 월드 시드의 옛 난수에서 갈라진 "octave_-4" */
    if (jgInit && jgSeed == G.seed) return; jgInit = 1; jgSeed = G.seed;
    int32_t h = 0; for (const char *q = "octave_-4"; *q; q++) h = (int32_t)((uint32_t)h * 31u + (uint8_t)*q);
    uint64_t r; setSeed(&r, G.seed); PerlinNoise *P[2] = { &jgA, &jgB };
    for (int i = 0; i < 2; i++) { uint64_t f = nextLong(&r), q; setSeed(&q, (uint64_t)(int64_t)h ^ f); perlinInit(P[i], &q); }
}
static double jgN(int x, int y, int z) { const double f = 1.0 / 16, g = 1.0181268882175227 / 16;
    return (samplePerlin(&jgA, x * f, y * f, z * f, 0, 0) + samplePerlin(&jgB, x * g, y * g, z * g, 0, 0)) * (1.0 / 6 / 0.2); }
/* 얼음 동굴(26.4): 돌이 노이즈 구간에 따라 언 얼음과 방해석 띠로 바뀜 (ice_cave_bands). 언 얼음은 정동이 못 놓이는 칸 (geode_invalid_blocks).
 * 26.4.1 서버로 만든 정동 자리 9,500곳으로 확인 (2026-12-27) */
static int iceBand(int x, int y, int z) {
    static uint64_t sd; static int on = 0; static DoublePerlinNoise dn; static PerlinNoise oc[6];
    if (!on || sd != G.seed) { Xoroshiro r, q; xSetSeed(&r, G.seed); uint64_t lo = xNextLong(&r), hi = xNextLong(&r); static const double am[3] = {1, 0, 1};
        q.lo = lo ^ 0xfa3babf18692a6afULL; q.hi = hi ^ 0xb5b0686c77d94eb5ULL; xDoublePerlinInit(&dn, &q, oc, am, -4, 3, -1); sd = G.seed; on = 1; }
    double v = sampleDoublePerlin(&dn, x, y, z); return (v > -0.5 && v < 0.2) || (v > 0.3 && v < 0.5);
}
static int jgIce(int x, int y, int z) { return blockBiome(x, y, z) == 189 && iceBand(x, y, z); }
/* 정동 껍질 점이 못 놓이는 칸인지: 공기, 물, 용암, 언 얼음 */
static int jgBad(int x, int y, int z) { return blockAt(x, y, z) != B_SOLID || jgIce(x, y, z); }
/* 그 청크에서 시작하는 정동. 없으면 0 */
static int jgFind(int cx, int cz, JGeo *g) {
    Xoroshiro xr; xSetSeed(&xr, getPopulationSeed(G.mc, G.seed, cx * 16, cz * 16) + 20002);
    if (!(xNextFloat(&xr) < 0x1.555556p-5f)) return 0;
    g->cx = cx; g->cz = cz; g->x = cx * 16 + xNextIntJ(&xr, 16); g->z = cz * 16 + xNextIntJ(&xr, 16); g->y = xNextIntJ(&xr, 89) - 58;
    if (!isViableStructurePos(Geode, &G, g->x, g->z, 0)) return 0;
    int n = g->n = xNextIntJ(&xr, 2) + 3, bad = 0; double a = n / 6.0;
    g->air = 1 / sqrt(1.7); g->in = 1 / sqrt(2.2 + a); g->mid = 1 / sqrt(3.2 + a); g->out = 1 / sqrt(4.2 + a);
    g->csz = 1 / sqrt(2.0 + xNextDoubleJ(&xr) / 2 + (n > 3 ? a : 0)); g->crack = xNextFloat(&xr) < 0.95f;
    for (int k = 0; k < n; k++) { int *p = g->p[k]; p[0] = g->x + 4 + xNextIntJ(&xr, 3); p[1] = g->y + 4 + xNextIntJ(&xr, 3); p[2] = g->z + 4 + xNextIntJ(&xr, 3);
        if (jgBad(p[0], p[1], p[2]) && ++bad > 1) return 0; p[3] = 1 + xNextIntJ(&xr, 2); }
    if (g->crack) { int k = xNextIntJ(&xr, 4), o = n * 2 + 1; static const int H[3] = { 7, 5, 1 };
        for (int i = 0; i < 3; i++) { g->c[i][0] = g->x + (k == 0 || k == 2 ? o : 0); g->c[i][1] = g->y + H[i]; g->c[i][2] = g->z + (k == 1 || k == 2 ? o : 0); } }
    return 1;
}
/* 0 그대로, 1 단단함, 2 공기 */
static int jgAt(const JGeo *g, int x, int y, int z) {
    if (abs(x - g->x) > 16 || abs(y - g->y) > 16 || abs(z - g->z) > 16) return 0;
    double s = 0, c = 0; for (int k = 0; k < g->n; k++) { double a = x - g->p[k][0], b = y - g->p[k][1], d = z - g->p[k][2]; s += 1 / sqrt(a * a + b * b + d * d + g->p[k][3]); }
    if (s < g->out - 0.35) return 0;
    double nz = jgN(x, y, z) * 0.05; s += nz * g->n; if (s < g->out) return 0;
    if (g->crack) { for (int k = 0; k < 3; k++) { double a = x - g->c[k][0], b = y - g->c[k][1], d = z - g->c[k][2]; c += 1 / sqrt(a * a + b * b + d * d + 2) + nz; } if (c >= g->csz && s < g->air) return 2; }
    return s >= g->air ? 2 : 1;
}
#ifdef JM_DEBUG
static uint8_t voxPtrDbg[33 * 33 * 33];
__attribute__((export_name("jg_dbg"))) int jg_dbg(int cx, int cz) { ensureTN(); jgNoise(); int tx = fdiv(cx, 16) * 256, tz = fdiv(cz, 16) * 256; ensureCarve3D(tx, tz); cornerReset(tx / 4, tz / 4); static JGeo g; if (!jgFind(cx, cz, &g)) return 0;
    uint8_t *o = (uint8_t *)voxPtrDbg; outBuf[0] = g.x; outBuf[1] = g.y; outBuf[2] = g.z; for (int y = -16; y <= 16; y++) for (int z = -16; z <= 16; z++) for (int x = -16; x <= 16; x++) *o++ = jgAt(&g, g.x + x, g.y + y, g.z + z); return 1; }
__attribute__((export_name("jg_ptr"))) uint8_t *jg_ptr(void) { return voxPtrDbg; }
#endif
