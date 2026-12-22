/* 베드락 폐허가 된 차원문의 낡음 처리: 어떤 흑요석이 우는 흑요석이 되는지.
 * 상자 씨앗을 뽑은 바로 다음부터 같은 청크 난수를 이어서 씀.
 *  1) 늘어지는 네더랙: 맨 아래층의 안쪽 칸(x→z)이 네더랙이면 [놓기 1개] 뒤 (난수<0.5 인 동안 [놓기 1개]) 최대 8번
 *  2) 낡음: 범위(끝 칸 포함)를 x→y→z 로 훑으며 블록마다
 *     흑요석 1개(<0.2 우는 흑요석), 네더랙 1개(<0.1 마그마), 용암 1개(<0.2 마그마), 돌·벽돌·두 겹 반블록 1개(>=0.5 이면 6개 더),
 *     계단 1개(>=0.5 이면 2개 더), 반블록·담장 1개, 금 1개(<0.3 사라짐). 바다 종류는 용암이 난수 없이 모두 마그마.
 *     추운 곳(눈 덮인 툰드라)은 네더랙이 그대로, 용암이 모두 네더랙이 되고 둘 다 난수를 안 씀. 직소 칸은 비어 있는 칸(번진 네더랙이나 자연 블록)
 *  설계만 바꾼 실험 월드(portal_c1)로 찾음. 해결기록 35번 */
#ifndef SEEDJIDO_BEDPORTAL_H
#define SEEDJIDO_BEDPORTAL_H
#include "bedportal_tpl.h"
enum { BPK_NO, BPK_N, BPK_M, BPK_O, BPK_F, BPK_S, BPK_B, BPK_L, BPK_AIR };
static uint8_t bpG[18][19][18]; static signed char bpC[17][18][17];   /* 범위 안 블록 종류, 설계 좌표의 흑요석 결과 (0 없음, 1 흑요석, 2 우는 흑요석) */
/* bpG에 자연 지형과 퍼진 네더랙이 들어 있어야 함. (x0,z0) = 범위의 가장 작은 칸(차원문 기준점에서), nx·nz = 칸 수(끝 포함) */
static void bpAge(BMT *m, int t, const int *S, int r, int mi, int x0, int z0, int nx, int nz, int air, int oc, int cold) {
    int sx = S[0], sy = S[1], sz = S[2], n = 0, i = 0; const char *p = BPT[t]; memset(bpC, 0, sizeof bpC);
    static int16_t W[18][19][18]; memset(W, -1, sizeof W);
    while (*p) { if (*p >= '0' && *p <= '9') { n = n * 10 + *p++ - '0'; continue; }
        if (!n) n = 1;
        for (; n > 0; n--, i++) if (*p != '_' && (air || *p != '.')) {
            int x = i / (sy * sz), y = i / sz % sy, z = i % sz, zz = mi ? -z : z;
            int X = (r == 0 ? x : r == 1 ? -zz : r == 2 ? -x : zz) - x0, Z = (r == 0 ? zz : r == 1 ? x : r == 2 ? -zz : -x) - z0;
            bpG[X][y][Z] = *p == '.' ? BPK_AIR : *p == 'N' ? BPK_N : *p == 'O' ? BPK_O : *p == 'F' ? BPK_F : *p == 'S' ? BPK_S : *p == 'B' ? BPK_B : *p == 'L' && !oc && !cold ? BPK_L : BPK_NO; W[X][y][Z] = (int16_t)i;
        }
        p++; }
    for (int x = 1; x < nx - 1; x++) for (int z = 1; z < nz - 1; z++) if (bpG[x][0][z] == BPK_N) { bmtNext(m); for (int k = 8; k > 0 && bmtFloat(m) < .5f; k--) bmtNext(m); }
    for (int x = 0; x < nx; x++) for (int y = 0; y <= sy; y++) for (int z = 0; z < nz; z++) switch (bpG[x][y][z]) {
        case BPK_O: { int c = bmtFloat(m) < .2f, w = W[x][y][z]; if (w >= 0) bpC[w / (sy * sz)][w / sz % sy][w % sz] = c ? 2 : 1; break; }
        case BPK_N: case BPK_L: if (cold) break;   /* 추운 곳은 네더랙·용암이 난수를 안 씀 */
        case BPK_B: bmtNext(m); break;
        case BPK_F: if (bmtFloat(m) >= .5f) for (int k = 0; k < 6; k++) bmtNext(m); break;
        case BPK_S: if (bmtFloat(m) >= .5f) { bmtNext(m); bmtNext(m); } break;
    }
}
#endif
