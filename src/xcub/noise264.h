/* 자바 26.4부터 게임의 기후 잡음이 float 계산으로 바뀜 (NoiseStack, PerlinNoise, CubicSpline). 끝자리까지 같게 그대로 옮김.
 * 좌표는 double, 칸 안의 위치부터 float (26.4.1 서버 코드에서 확인, 2026-12-22) */
static inline float f264Lerp(float t, float a, float b) { return a + t * (b - a); }
static inline float f264Smooth(float x) { return x * x * x * (x * (x * 6.0F - 15.0F) + 10.0F); }
static inline float f264Grad(int h, float x, float y, float z)
{
    static const float G[16][3] = { {1,1,0},{-1,1,0},{1,-1,0},{-1,-1,0},{1,0,1},{-1,0,1},{1,0,-1},{-1,0,-1},
        {0,1,1},{0,-1,1},{0,1,-1},{0,-1,-1},{1,1,0},{0,-1,1},{-1,1,0},{0,-1,-1} };
    const float *g = G[h & 15];
    return g[0] * x + g[1] * y + g[2] * z;
}
static float f264Perlin(const PerlinNoise *n, double dx, double dy, double dz)
{
    dx = maintainPrecision(dx) + n->a; dy = maintainPrecision(dy) + n->b; dz = maintainPrecision(dz) + n->c;
    double ix = floor(dx), iy = floor(dy), iz = floor(dz);
    float x = (float)(dx - ix), y = (float)(dy - iy), z = (float)(dz - iz);
    int X = (int)ix & 255, Y = (int)iy & 255, Z = (int)iz & 255; const uint8_t *p = n->d;
    int a = p[X], b = p[(X + 1) & 255], aa = p[(a + Y) & 255], ab = p[(a + Y + 1) & 255], ba = p[(b + Y) & 255], bb = p[(b + Y + 1) & 255];
    float v0 = f264Grad(p[(aa + Z) & 255], x, y, z),             v1 = f264Grad(p[(ba + Z) & 255], x - 1.0F, y, z);
    float v2 = f264Grad(p[(ab + Z) & 255], x, y - 1.0F, z),      v3 = f264Grad(p[(bb + Z) & 255], x - 1.0F, y - 1.0F, z);
    float v4 = f264Grad(p[(aa + Z + 1) & 255], x, y, z - 1.0F),  v5 = f264Grad(p[(ba + Z + 1) & 255], x - 1.0F, y, z - 1.0F);
    float v6 = f264Grad(p[(ab + Z + 1) & 255], x, y - 1.0F, z - 1.0F), v7 = f264Grad(p[(bb + Z + 1) & 255], x - 1.0F, y - 1.0F, z - 1.0F);
    float u = f264Smooth(x), v = f264Smooth(y), w = f264Smooth(z);
    return f264Lerp(w, f264Lerp(v, f264Lerp(u, v0, v1), f264Lerp(u, v2, v3)), f264Lerp(v, f264Lerp(u, v4, v5), f264Lerp(u, v6, v7)));
}
static float f264Noise(const DoublePerlinNoise *n, double x, double y, double z)
{
    float v = 0; int i;
    for (i = 0; i < n->octA.octcnt; i++)
    {
        const PerlinNoise *a = n->octA.octaves + i, *b = n->octB.octaves + i;
        double f = a->lacunarity, g = f * 1.0181268882175227;
        v += (float)(n->amplitude * a->amplitude) * f264Perlin(a, x * f, y * f, z * f);
        v += (float)(n->amplitude * b->amplitude) * f264Perlin(b, x * g, y * g, z * g);
    }
    return v;
}
static float f264Spline(const Spline *sp, const float *vals)
{
    if (sp->len == 1) return ((const FixSpline*)sp)->val;
    float f = vals[sp->typ]; int i;
    for (i = 0; i < sp->len; i++) if (sp->loc[i] > f) break;
    if (i == 0 || i == sp->len)
    {
        if (i) i--;
        float v = f264Spline(sp->val[i], vals);
        return sp->der[i] == 0.0F ? v : v + sp->der[i] * (f - sp->loc[i]);
    }
    float g = sp->loc[i-1], h = sp->loc[i], k = (f - g) / (h - g), l = sp->der[i-1], m = sp->der[i];
    float n = f264Spline(sp->val[i-1], vals), o = f264Spline(sp->val[i], vals);
    float p = l * (h - g) - (o - n), q = -m * (h - g) + (o - n);
    return f264Lerp(k, n, o) + k * (1.0F - k) * f264Lerp(k, p, q);
}
/* 쿼트 좌표 x, z와 블록 높이 yb. np 순서: 온도, 습도, 대륙, 침식, 깊이, 기묘함 */
static void f264Climate(const BiomeNoise *bn, int x, int yb, int z, int64_t np[6], int shift, int depth)
{
    double px = x, pz = z;
    if (shift) { px += f264Noise(&bn->climate[NP_SHIFT], x, 0, z) * 4.0F; pz += f264Noise(&bn->climate[NP_SHIFT], z, x, 0) * 4.0F; }
    float t = f264Noise(&bn->climate[NP_TEMPERATURE], px, 0, pz), h = f264Noise(&bn->climate[NP_HUMIDITY], px, 0, pz);
    float c = f264Noise(&bn->climate[NP_CONTINENTALNESS], px, 0, pz), e = f264Noise(&bn->climate[NP_EROSION], px, 0, pz), w = f264Noise(&bn->climate[NP_WEIRDNESS], px, 0, pz), d = 0;
    if (depth)
    {
        float pr[] = { c, e, (fabsf(fabsf(w) - 0.6666667F) - 0.33333334F) * -3.0F, w };
        int y = yb < -64 ? -64 : yb > 320 ? 320 : yb;
        d = (1.5F + (float)(y + 64) * -0.0078125F) + (f264Spline(bn->sp, pr) + -0.50375F);
    }
    np[0] = (int64_t)(t * 10000.0F); np[1] = (int64_t)(h * 10000.0F); np[2] = (int64_t)(c * 10000.0F);
    np[3] = (int64_t)(e * 10000.0F); np[4] = (int64_t)(d * 10000.0F); np[5] = (int64_t)(w * 10000.0F);
}
