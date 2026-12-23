/* 자바 1.18 이상 오버월드의 폐허가 된 차원문 종류: 게임처럼 청크 난수로 7종의 순서를 뽑고, 종류마다 실제로 놓일 높이의 바이옴을 봄.
   처음 맞는 종류가 그 차원문이고, 다 안 맞으면 차원문이 없음 (땅속 깊은 어둠 등). 26.4.1 서버의 구조물 생성 코드와 대조, 2026-12-23.
   반환: 그 종류를 대표하는 바이옴 (getVariant에 넣는 값), 없으면 -1 */
static int jpTypeOv = -1;   /* 0 이상이면 rp_frame이 이 바이옴의 종류로 계산 */
static int jpKind(int b) {   /* 바이옴 -> 종류. has_structure/ruined_portal_* 태그 */
    if (b == deep_dark) return -1;
    if (b == cherry_grove) return mountains;
    StructureVariant v; memset(&v, 0, sizeof v); getVariant(&v, Ruined_Portal, G.mc, G.seed, 0, 0, b); return v.biome;
}
static int jpNew(void) { return !G_ED && G.mc >= MC_1_18; }
static int javaPortal(int x, int z) {
    #define JPC 1024
    static uint64_t cs[JPC]; static int cx_[JPC], cz_[JPC], cm[JPC], cr[JPC]; static char ok[JPC];
    x &= ~15; z &= ~15; unsigned h = ((unsigned)(x >> 4) * 73856093u ^ (unsigned)(z >> 4) * 19349663u) % JPC;
    if (ok[h] && cs[h] == G.seed && cx_[h] == x && cz_[h] == z && cm[h] == G.mc) return cr[h];
    int top = surfaceY(x, z), k0 = jpKind(getBiomeAt(&G, 4, x >> 2, top >> 2, z >> 2)), mixed = k0 < 0, res = -1;
    /* 세로로 바이옴 종류가 하나뿐이면 볼 것도 없이 그 종류 */
    for (int y = -64; !mixed && y <= top + 32; y += 4) if (jpKind(getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2)) != k0) mixed = 1;
    if (!mixed) res = k0;
    else {
        static const int K[7] = { plains, desert, jungle, swamp, mountains, ocean, -1 };   /* structure_set/ruined_portals.json 순서. 끝은 네더 */
        int left[7] = { 0, 1, 2, 3, 4, 5, 6 }; uint64_t r = chunkGenerateRnd(G.seed, x >> 4, z >> 4);
        for (int n = 7; n > 0; n--) {
            int k = nextInt(&r, n), t = K[left[k]]; for (int i = k; i < n - 1; i++) left[i] = left[i + 1];
            if (t < 0) continue;
            jpTypeOv = t; rp_frame(x, z); jpTypeOv = -1; int y = outBuf[100];
            if (jpKind(getBiomeAt(&G, 4, x >> 2, y >> 2, z >> 2)) == t) { res = t; break; }
        }
    }
    ok[h] = 1; cs[h] = G.seed; cx_[h] = x; cz_[h] = z; cm[h] = G.mc; cr[h] = res; return res;
}
