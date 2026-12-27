/* 자바: 시련의 회당과 고대 도시가 둘레 땅을 바꾼 것(terrain_adaptation)과, 던전보다 먼저 놓이는 회당 블록 (26.4.1 서버 코드로 확인, 2026-12-27)
 * 조각 배치는 app.js(makeAssembler)가 하고 여기로 넘김. 구역을 옮길 때마다 jb_set → features_tile 등 */
static int jbRig[3072 * 8], jbNR = 0, jbJn[8192 * 3], jbNJ = 0, jbVer = 0;   /* 땅 보정: 조각 상자, 연결점 */
typedef struct { int t, x, y, z, r, b[6]; } JbP; static JbP jbP[4096]; static int jbNP = 0;   /* 회당 조각: 자료 번호, 놓은 자리, 회전, 상자 */
static const int *jbT = 0; static const uint8_t *jbV = 0;                      /* 자료마다 [가로, 높이, 세로, 시작 바이트], 칸마다 2비트: 0 안 놓음 1 단단함 2 공기 3 그 밖 */
static short jbL[64]; static int jbLN = 0, jbLX = 1 << 30, jbLZ = 0, jbLV = -1;
/* 회당의 상자·시련 생성기·금고 칸 (x, y, z): 던전이 방을 비울 때도 남음. jb_set 다음에 부름. 2026-12-27 */
static int jbK[1024][3], jbKN = 0;
__attribute__((export_name("jb_keep"))) void jb_keep(const int *k, int n) { jbKN = n > 1024 ? 1024 : n; if (jbKN) memcpy(jbK, k, (size_t)jbKN * 12); }
static uint64_t jbSd; static int jbMc;
__attribute__((export_name("jb_tpl"))) void jb_tpl(const int *t, const uint8_t *v) { jbT = t; jbV = v; }
__attribute__((export_name("jb_set"))) void jb_set(const int *rig, int nr, const int *jn, int nj, const int *pc, int np) {
    jbNR = nr > 3072 ? 3072 : nr; if (jbNR) memcpy(jbRig, rig, (size_t)jbNR * 32); jbNJ = nj > 8192 ? 8192 : nj; if (jbNJ) memcpy(jbJn, jn, (size_t)jbNJ * 12);
    jbNP = !jbT ? 0 : np > 4096 ? 4096 : np; if (jbNP) memcpy(jbP, pc, (size_t)jbNP * sizeof(JbP)); jbVer++; jbKN = 0; jbSd = G.seed; jbMc = G.mc;
}
/* 넘겨받은 조각은 그 시드·그 버전에서만 씀 */
static void jbChk(void);
/* 그 청크에 놓인 회당 블록. 0 상관없음, 아니면 B_* + 1. 뒤에 놓인 조각이 이김 */
static int jbPro = 0;   /* 1 = 상자·생성기를 남기는 조각(protected_blocks 처리기, 시작 바이트에 1<<30)은 빼고 봄 */
static int jbAt(int x, int y, int z) {
    if (!jbNP) return 0; int cx = x >> 4, cz = z >> 4;
    if (cx != jbLX || cz != jbLZ || jbLV != jbVer) { jbLX = cx; jbLZ = cz; jbLV = jbVer; jbLN = 0; for (int i = 0; i < jbNP; i++) { const int *b = jbP[i].b; if (b[3] >> 4 >= cx && b[0] >> 4 <= cx && b[5] >> 4 >= cz && b[2] >> 4 <= cz) { if (jbLN == 64) { memmove(jbL, jbL + 1, 63 * sizeof *jbL); jbLN--; } jbL[jbLN++] = i; } } }
    for (int n = jbLN - 1; n >= 0; n--) { const JbP *p = &jbP[jbL[n]]; const int *b = p->b; if (x < b[0] || x > b[3] || y < b[1] || y > b[4] || z < b[2] || z > b[5]) continue;
        int dx = x - p->x, dz = z - p->z, u, w; switch (p->r) { case 1: u = dz; w = -dx; break; case 2: u = -dx; w = -dz; break; case 3: u = -dz; w = dx; break; default: u = dx; w = dz; }
        const int *t = jbT + p->t * 4; int h = y - p->y; if (u < 0 || w < 0 || h < 0 || u >= t[0] || h >= t[1] || w >= t[2]) continue;
        int k = (h * t[2] + w) * t[0] + u, v = jbPro && t[3] >> 30 ? 0 : jbV[(t[3] & 0x3fffffff) + (k >> 2)] >> (k & 3) * 2 & 3; if (v) return v == 1 ? B_SOLID + 1 : v == 2 ? B_AIR + 1 : B_WATER + 1; }
    return 0;
}
/* 사막 마을의 건물과 길 (사막 우물보다 먼저 놓임): 칸마다 0 안 놓음(마을은 공기를 놓지 않음) 1 모래가 아닌 블록 3 모래. 조각마다 int 12개 = jbP와 같은 11개 + 길(땅 높이를 따라 놓임)이면 1. 2026-12-27 */
typedef struct { JbP p; int f; } JvP; static JvP jvilP[2048]; static int jvilN = 0; static const int *jvilT = 0; static const uint8_t *jvilV = 0;
__attribute__((export_name("jv_tpl"))) void jv_tpl(const int *t, const uint8_t *v) { jvilT = t; jvilV = v; }
__attribute__((export_name("jv_set"))) void jv_set(const int *pc, int np) { jvilN = !jvilT ? 0 : np > 2048 ? 2048 : np; if (jvilN) memcpy(jvilP, pc, (size_t)jvilN * sizeof(JvP)); }
static void jbChk(void) { if ((jbSd != G.seed || jbMc != G.mc || G_ED) && (jbNR | jbNJ | jbNP | jvilN)) { jbNR = jbNJ = jbNP = jbKN = jvilN = 0; jbVer++; } }
/* top = 마을이 없을 때 이 칸에서 맨 위 땅의 높이 */
static int jvilAt(int x, int y, int z, int top) {
    for (int n = jvilN - 1; n >= 0; n--) { const JbP *p = &jvilP[n].p; const int *b = p->b; if (x < b[0] || x > b[3] || z < b[2] || z > b[5]) continue;
        int dx = x - p->x, dz = z - p->z, u, w, h = jvilP[n].f ? y - top : y - p->y; switch (p->r) { case 1: u = dz; w = -dx; break; case 2: u = -dx; w = -dz; break; case 3: u = -dz; w = dx; break; default: u = dx; w = dz; }
        const int *t = jvilT + p->t * 4; if (u < 0 || w < 0 || h < 0 || u >= t[0] || h >= t[1] || w >= t[2]) continue;
        int k = (h * t[2] + w) * t[0] + u, v = jvilV[t[3] + (k >> 2)] >> (k & 3) * 2 & 3; if (v) return v; }
    return 0;
}
