/* 자바 26.4 상자 표 전용 작은 엔진 (loot264.wasm)
 * 기존 엔진(seed.wasm)은 그대로 두고, 26.4에서 바뀐 표 2개만 여기서 계산함.
 *   - chests/ancient_city : 조각된 소울셰일(가중치 3) 추가
 *   - chests/igloo_chest  : 마지막에 30% 확률 음반 Flurry 풀 추가
 * 출력 형식은 seed.wasm의 loot_named / loot_struct와 똑같음 (JS가 그대로 읽음). */
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include "finders.h"
#include "loot/loot_tables.h"
#include "loot/mc_loot.h"
#include "loot/items.h"
#include "loot/loot_functions.h"
#include "loot/loot_tables/chests/ancient_city_26_4.h"
#include "loot/loot_tables/chests/igloo_chest_26_4.h"

static char buf[1 << 15]; static int len;
static char nameBuf[128];
static void put(const char *s) { int n = (int)strlen(s); if (len + n + 1 >= (int)sizeof buf) return; memcpy(buf + len, s, n); len += n; buf[len] = 0; }
char *name_ptr(void) { return nameBuf; }

/* 26.4에서 바뀐 표면 그 표를, 아니면 NULL */
static LootTableContext *table264(const char *t) {
    if (!strcmp(t, "chests/ancient_city")) return init_ancient_city_26_4();
    if (!strcmp(t, "chests/igloo_chest")) return init_igloo_chest_26_4();
    return NULL;
}
int has264(void) { return table264(nameBuf) != NULL; }

static void items(LootTableContext *ctx) {
    char line[256];
    for (int k = 0; k < ctx->generated_item_count; k++) {
        ItemStack *it = &ctx->generated_items[k];
        const char *nm = get_item_name(ctx, it->item);
        int o = snprintf(line, sizeof line, "I|%s|%d|", nm ? nm : "?", it->count);
        for (int e = 0; e < it->enchantment_count && o < 220; e++)
            o += snprintf(line + o, sizeof line - o, "%s%s:%d", e ? "," : "", get_enchantment_name((Enchantment)it->enchantments[e].enchantment), it->enchantments[e].level);
        if (nm && (strstr(nm, "potion") || strstr(nm, "stew")) && it->mob_effect.duration > 0 && it->mob_effect.effect >= 0 && it->mob_effect.effect < EFFECT_NUM)
            o += snprintf(line + o, sizeof line - o, "|%s:%d", MOB_EFFECTS[it->mob_effect.effect].effect_name, it->mob_effect.duration);
        snprintf(line + o, sizeof line - o, "\n"); put(line);
    }
}

/* 이름(name_ptr에 써 둔 것) + 상자 시드 → 아이템 줄 (seed.wasm loot_named와 같은 형식) */
char *loot_named(uint32_t lo, uint32_t hi) {
    len = 0; buf[0] = 0;
    LootTableContext *ctx = table264(nameBuf);
    if (!ctx) return buf;
    set_loot_seed(ctx, (int64_t)(((uint64_t)hi << 32) | lo));
    generate_loot(ctx);
    items(ctx);
    return buf;
}

/* 이글루 (x, z = 구조물 시작 청크 블록 좌표): seed.wasm loot_struct(Igloo)와 같은 형식, 표만 26.4 */
char *igloo(uint32_t slo, uint32_t shi, int x, int z) {
    len = 0; buf[0] = 0;
    uint64_t seed = ((uint64_t)shi << 32) | slo; int mc = MC_26_3;   /* 위치·조각·상자 시드는 26.3과 같음 */
    StructureSaltConfig ssc; if (!getStructureSaltConfig(Igloo, mc, -1, &ssc)) return buf;
    StructureVariant sv; memset(&sv, 0, sizeof sv); getVariant(&sv, Igloo, mc, seed, x, z, -1);
    static Piece pcs[16]; int n = getStructurePieces(pcs, 16, Igloo, ssc, &sv, mc, seed, x, z);
    char line[256];
    for (int i = 0; i < n; i++) {
        Piece *p = &pcs[i];
        for (int c = 0; c < p->chestCount && c < 4; c++) {
            if (!p->lootTables[c]) continue;
            LootTableContext *ctx = table264(p->lootTables[c]);
            if (!ctx) continue;
            set_loot_seed(ctx, p->lootSeeds[c]);
            generate_loot(ctx);
            snprintf(line, sizeof line, "C|%s|%d|%d|%lld|%d|%s|%d\n", p->lootTables[c], p->chestPoses[c].x, p->chestPoses[c].z, (long long)p->lootSeeds[c], p->rot, p->name ? p->name : "", c); put(line);
            items(ctx);
        }
    }
    return buf;
}
