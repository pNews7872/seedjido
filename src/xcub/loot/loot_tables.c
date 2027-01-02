#include <stdio.h>
#include <string.h>

#include "loot_tables.h"
#include "loot_table_context.h"
#include "../biomes.h"

#include "loot_tables/barrels/abandoned_camp_barrel_26_3.h"
#include "loot_tables/chests/abandoned_camp_common_chest_26_3.h"
#include "loot_tables/chests/abandoned_camp_secret_chest_26_3.h"
#include "loot_tables/chests/abandoned_mineshaft_1_13.h"
#include "loot_tables/chests/abandoned_mineshaft_1_17.h"
#include "loot_tables/chests/abandoned_mineshaft_1_21_1.h"
#include "loot_tables/chests/abandoned_mineshaft_26_2.h"
#include "loot_tables/chests/bastion_bridge_1_16_1.h"
#include "loot_tables/chests/bastion_bridge_1_16_5.h"
#include "loot_tables/chests/bastion_bridge_1_20.h"
#include "loot_tables/chests/bastion_other_1_16_1.h"
#include "loot_tables/chests/bastion_other_1_16_5.h"
#include "loot_tables/chests/bastion_other_1_20.h"
#include "loot_tables/chests/bastion_other_1_21_1.h"
#include "loot_tables/chests/bastion_other_1_21_9.h"
#include "loot_tables/chests/underwater_ruin_small_26_3.h"
#include "loot_tables/chests/underwater_ruin_big_26_3.h"
#include "loot_tables/chests/woodland_mansion_26_3.h"
#include "loot_tables/chests/buried_treasure_1_13.h"
#include "loot_tables/chests/buried_treasure_1_18.h"
#include "loot_tables/chests/buried_treasure_1_21_11.h"
#include "loot_tables/chests/simple_dungeon_26_4.h"
#include "loot_tables/chests/stronghold_corridor_26_4.h"
#include "loot_tables/chests/jungle_temple_26_4.h"
#include "loot_tables/chests/end_city_treasure_26_4.h"
#include "loot_tables/chests/stronghold_crossing_26_4.h"
#include "loot_tables/chests/stronghold_library_26_4.h"
#include "loot_tables/chests/bastion_bridge_26_4.h"
#include "loot_tables/chests/desert_pyramid_1_13.h"
#include "loot_tables/chests/desert_pyramid_1_20.h"
#include "loot_tables/chests/desert_pyramid_1_21_6.h"
#include "loot_tables/chests/desert_pyramid_1_21_9.h"
#include "loot_tables/chests/desert_pyramid_1_21_11.h"
#include "loot_tables/chests/end_city_treasure_1_13.h"
#include "loot_tables/chests/end_city_treasure_1_20.h"
#include "loot_tables/chests/end_city_treasure_1_21_9.h"
#include "loot_tables/chests/end_city_treasure_1_21_11.h"
#include "loot_tables/chests/igloo_chest_1_13.h"
#include "loot_tables/chests/jungle_temple_1_13.h"
#include "loot_tables/chests/jungle_temple_1_14.h"
#include "loot_tables/chests/jungle_temple_1_20.h"
#include "loot_tables/chests/jungle_temple_1_21_6.h"
#include "loot_tables/chests/jungle_temple_1_21_9.h"
#include "loot_tables/chests/jungle_temple_1_21_11.h"
#include "loot_tables/chests/jungle_temple_dispenser_1_13.h"
#include "loot_tables/chests/nether_bridge_1_13.h"
#include "loot_tables/chests/nether_bridge_1_20.h"
#include "loot_tables/chests/nether_bridge_1_21_9.h"
#include "loot_tables/chests/pillager_outpost_1_14.h"
#include "loot_tables/chests/pillager_outpost_1_19_2.h"
#include "loot_tables/chests/pillager_outpost_1_20.h"
#include "loot_tables/chests/pillager_outpost_1_21_11.h"
#include "loot_tables/chests/ruined_portal_1_16_1.h"
#include "loot_tables/chests/ruined_portal_1_21_5.h"
#include "loot_tables/chests/shipwreck_map_1_13.h"
#include "loot_tables/chests/shipwreck_map_1_18.h"
#include "loot_tables/chests/shipwreck_map_1_20.h"
#include "loot_tables/chests/shipwreck_map_1_21_11.h"
#include "loot_tables/chests/shipwreck_supply_1_13.h"
#include "loot_tables/chests/shipwreck_supply_1_14.h"
#include "loot_tables/chests/shipwreck_supply_1_17.h"
#include "loot_tables/chests/shipwreck_supply_1_20.h"
#include "loot_tables/chests/shipwreck_supply_1_21_11.h"
#include "loot_tables/chests/shipwreck_treasure_1_13.h"
#include "loot_tables/chests/shipwreck_treasure_1_20.h"
#include "loot_tables/chests/shipwreck_treasure_1_21_11.h"
#include "loot_tables/chests/stronghold_corridor_1_13.h"
#include "loot_tables/chests/stronghold_corridor_1_18.h"
#include "loot_tables/chests/stronghold_corridor_1_20.h"
#include "loot_tables/chests/stronghold_corridor_1_21_6.h"
#include "loot_tables/chests/stronghold_corridor_1_21_9.h"
#include "loot_tables/chests/stronghold_crossing_1_13.h"
#include "loot_tables/chests/stronghold_library_1_13.h"
#include "loot_tables/chests/stronghold_library_1_20.h"
#include "loot_tables/chests/bastion_treasure_26_3.h"
#include "loot_tables/chests/bastion_treasure_1_16_1.h"
#include "loot_tables/chests/bastion_hoglin_stable_1_16_1.h"
#include "loot_tables/chests/bastion_hoglin_stable_26_3.h"
#include "loot_tables/chests/ancient_city_26_3.h"
#include "loot_tables/chests/ancient_city_ice_box_26_3.h"
#include "loot_tables/chests/trial_chambers/tc_supply_26_3.h"
#include "loot_tables/chests/trial_chambers/tc_corridor_26_3.h"
#include "loot_tables/chests/trial_chambers/tc_entrance_26_3.h"
#include "loot_tables/chests/trial_chambers/tc_intersection_26_3.h"
#include "loot_tables/chests/trial_chambers/tc_intersection_barrel_26_3.h"
#include "loot_tables/pots/trial_chambers/pot_corridor_26_3.h"
#include "loot_tables/dispensers/trial_chambers/disp_chamber_26_3.h"
#include "loot_tables/dispensers/trial_chambers/disp_corridor_26_3.h"
#include "loot_tables/chests/village/village_armorer_1_16_1.h"
#include "loot_tables/chests/village/village_butcher_1_16_1.h"
#include "loot_tables/chests/village/village_cartographer_1_16_1.h"
#include "loot_tables/chests/village/village_desert_house_1_16_1.h"
#include "loot_tables/chests/village/village_fisher_1_16_1.h"
#include "loot_tables/chests/village/village_fletcher_1_16_1.h"
#include "loot_tables/chests/village/village_mason_1_16_1.h"
#include "loot_tables/chests/village/village_plains_house_1_16_1.h"
#include "loot_tables/chests/village/village_savanna_house_1_16_1.h"
#include "loot_tables/chests/village/village_shepherd_1_16_1.h"
#include "loot_tables/chests/village/village_snowy_house_1_16_1.h"
#include "loot_tables/chests/village/village_taiga_house_1_16_1.h"
#include "loot_tables/chests/village/village_tannery_1_16_1.h"
#include "loot_tables/chests/village/village_temple_1_16_1.h"
#include "loot_tables/chests/village/village_toolsmith_1_16_1.h"
#include "loot_tables/chests/village/village_weaponsmith_1_16_1.h"
#include "loot_tables/chests/village/village_armorer_26_3.h"
#include "loot_tables/chests/village/village_butcher_26_3.h"
#include "loot_tables/chests/village/village_cartographer_26_3.h"
#include "loot_tables/chests/village/village_desert_house_26_3.h"
#include "loot_tables/chests/village/village_fisher_26_3.h"
#include "loot_tables/chests/village/village_fletcher_26_3.h"
#include "loot_tables/chests/village/village_mason_26_3.h"
#include "loot_tables/chests/village/village_plains_house_26_3.h"
#include "loot_tables/chests/village/village_savanna_house_26_3.h"
#include "loot_tables/chests/village/village_shepherd_26_3.h"
#include "loot_tables/chests/village/village_snowy_house_26_3.h"
#include "loot_tables/chests/village/village_taiga_house_26_3.h"
#include "loot_tables/chests/village/village_tannery_26_3.h"
#include "loot_tables/chests/village/village_temple_26_3.h"
#include "loot_tables/chests/village/village_toolsmith_26_3.h"
#include "loot_tables/chests/village/village_weaponsmith_26_3.h"
#include "loot_tables/chests/trial_chambers/reward_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_common_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_ominous_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_ominous_common_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_ominous_rare_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_ominous_unique_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_rare_1_21_1.h"
#include "loot_tables/chests/trial_chambers/reward_unique_1_21_1.h"

int init_loot_table_name(LootTableContext** context, const char* loot_table, int version) {
    if (strcmp(loot_table, "barrels/abandoned_camp_barrel") == 0) {
        return init_abandoned_camp_barrel(context, version);
    }
    if (strcmp(loot_table, "chests/abandoned_camp_common_chest") == 0) {
        return init_abandoned_camp_common_chest(context, version);
    }
    if (strcmp(loot_table, "chests/abandoned_camp_secret_chest") == 0) {
        return init_abandoned_camp_secret_chest(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/supply") == 0) {
        *context = init_tc_supply_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/trial_chambers/corridor") == 0) {
        *context = init_tc_corridor_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/trial_chambers/entrance") == 0) {
        *context = init_tc_entrance_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/trial_chambers/intersection") == 0) {
        *context = init_tc_intersection_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/trial_chambers/intersection_barrel") == 0) {
        *context = init_tc_intersection_barrel_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "pots/trial_chambers/corridor") == 0) {
        *context = init_pot_corridor_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "dispensers/trial_chambers/chamber") == 0) {
        *context = init_disp_chamber_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "dispensers/trial_chambers/corridor") == 0) {
        *context = init_disp_corridor_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/village/village_armorer") == 0) {
        if (version >= MC_26_3) { *context = init_village_armorer_26_3(); return 1; } *context = init_village_armorer_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_butcher") == 0) {
        if (version >= MC_26_3) { *context = init_village_butcher_26_3(); return 1; } *context = init_village_butcher_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_cartographer") == 0) {
        if (version >= MC_26_3) { *context = init_village_cartographer_26_3(); return 1; } *context = init_village_cartographer_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_desert_house") == 0) {
        if (version >= MC_26_3) { *context = init_village_desert_house_26_3(); return 1; } *context = init_village_desert_house_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_fisher") == 0) {
        if (version >= MC_26_3) { *context = init_village_fisher_26_3(); return 1; } *context = init_village_fisher_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_fletcher") == 0) {
        if (version >= MC_26_3) { *context = init_village_fletcher_26_3(); return 1; } *context = init_village_fletcher_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_mason") == 0) {
        if (version >= MC_26_3) { *context = init_village_mason_26_3(); return 1; } *context = init_village_mason_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_plains_house") == 0) {
        if (version >= MC_26_3) { *context = init_village_plains_house_26_3(); return 1; } *context = init_village_plains_house_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_savanna_house") == 0) {
        if (version >= MC_26_3) { *context = init_village_savanna_house_26_3(); return 1; } *context = init_village_savanna_house_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_shepherd") == 0) {
        if (version >= MC_26_3) { *context = init_village_shepherd_26_3(); return 1; } *context = init_village_shepherd_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_snowy_house") == 0) {
        if (version >= MC_26_3) { *context = init_village_snowy_house_26_3(); return 1; } *context = init_village_snowy_house_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_taiga_house") == 0) {
        if (version >= MC_26_3) { *context = init_village_taiga_house_26_3(); return 1; } *context = init_village_taiga_house_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_tannery") == 0) {
        if (version >= MC_26_3) { *context = init_village_tannery_26_3(); return 1; } *context = init_village_tannery_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_temple") == 0) {
        if (version >= MC_26_3) { *context = init_village_temple_26_3(); return 1; } *context = init_village_temple_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_toolsmith") == 0) {
        if (version >= MC_26_3) { *context = init_village_toolsmith_26_3(); return 1; } *context = init_village_toolsmith_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/village/village_weaponsmith") == 0) {
        if (version >= MC_26_3) { *context = init_village_weaponsmith_26_3(); return 1; } *context = init_village_weaponsmith_1_16_1(); return version >= MC_1_16_1 && version < MC_1_17;
    }
    if (strcmp(loot_table, "chests/bastion_treasure") == 0) {
        *context = version < MC_1_17 ? init_bastion_treasure_1_16_1() : init_bastion_treasure_26_3(); return version >= MC_1_16_1;
    }
    if (strcmp(loot_table, "chests/bastion_hoglin_stable") == 0) {
        *context = version < MC_1_17 ? init_bastion_hoglin_stable_1_16_1() : init_bastion_hoglin_stable_26_3(); return version >= MC_1_16_1;
    }
    if (strcmp(loot_table, "chests/ancient_city") == 0) {
        *context = init_ancient_city_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/ancient_city_ice_box") == 0) {
        *context = init_ancient_city_ice_box_26_3(); return version >= MC_26_3;
    }
    if (strcmp(loot_table, "chests/abandoned_mineshaft") == 0) {
        return init_abandoned_mineshaft(context, version);
    }
    if (strcmp(loot_table, "chests/bastion_bridge") == 0) {
        return init_bastion_bridge(context, version);
    }
    if (strcmp(loot_table, "chests/bastion_other") == 0) {
        return init_bastion_other(context, version);
    }
    if (strcmp(loot_table, "chests/underwater_ruin_small") == 0) {
        return init_underwater_ruin_small(context, version);
    }
    if (strcmp(loot_table, "chests/underwater_ruin_big") == 0) {
        return init_underwater_ruin_big(context, version);
    }
    if (strcmp(loot_table, "chests/woodland_mansion") == 0) {
        return init_woodland_mansion(context, version);
    }
    if (strcmp(loot_table, "chests/buried_treasure") == 0) {
        return init_buried_treasure(context, version);
    }
    if (strcmp(loot_table, "chests/simple_dungeon") == 0) {
        *context = init_simple_dungeon_26_4(); return version >= MC_26_3;   /* 자바 26.4 서버의 표. 그 전 버전은 대조하지 않음 */
    }
    if (strcmp(loot_table, "chests/desert_pyramid") == 0) {
        return init_desert_pyramid(context, version);
    }
    if (strcmp(loot_table, "chests/end_city_treasure") == 0) {
        return init_end_city_treasure(context, version);
    }
    if (strcmp(loot_table, "chests/igloo_chest") == 0) {
        return init_igloo_chest(context, version);
    }
    if (strcmp(loot_table, "chests/jungle_temple") == 0) {
        return init_jungle_temple(context, version);
    }
    if (strcmp(loot_table, "chests/jungle_temple_dispenser") == 0) {
        return init_jungle_temple_dispenser(context, version);
    }
    if (strcmp(loot_table, "chests/nether_bridge") == 0) {
        return init_nether_bridge(context, version);
    }
    if (strcmp(loot_table, "chests/pillager_outpost") == 0) {
        return init_pillager_outpost(context, version);
    }
    if (strcmp(loot_table, "chests/ruined_portal") == 0) {
        return init_ruined_portal(context, version);
    }
    if (strcmp(loot_table, "chests/shipwreck_map") == 0) {
        return init_shipwreck_map(context, version);
    }
    if (strcmp(loot_table, "chests/shipwreck_supply") == 0) {
        return init_shipwreck_supply(context, version);
    }
    if (strcmp(loot_table, "chests/shipwreck_treasure") == 0) {
        return init_shipwreck_treasure(context, version);
    }
    if (strcmp(loot_table, "chests/stronghold_corridor") == 0) {
        return init_stronghold_corridor(context, version);
    }
    if (strcmp(loot_table, "chests/stronghold_crossing") == 0) {
        return init_stronghold_crossing(context, version);
    }
    if (strcmp(loot_table, "chests/stronghold_library") == 0) {
        return init_stronghold_library(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward") == 0) {
        return init_reward(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_common") == 0) {
        return init_reward_common(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_ominous") == 0) {
        return init_reward_ominous(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_ominous_common") == 0) {
        return init_reward_ominous_common(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_ominous_rare") == 0) {
        return init_reward_ominous_rare(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_ominous_unique") == 0) {
        return init_reward_ominous_unique(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_rare") == 0) {
        return init_reward_rare(context, version);
    }
    if (strcmp(loot_table, "chests/trial_chambers/reward_unique") == 0) {
        return init_reward_unique(context, version);
    }
    fprintf(stderr, "ERR init_loot_table_name: unsupported loot_table %s\n", loot_table);
    *context = NULL;
    return 0;
}

int init_abandoned_camp_barrel(LootTableContext** context, int version) {
    *context = init_abandoned_camp_barrel_26_3();
    return version >= MC_26_3;
}

int init_abandoned_camp_common_chest(LootTableContext** context, int version) {
    *context = init_abandoned_camp_common_chest_26_3();
    return version >= MC_26_3;
}

int init_abandoned_camp_secret_chest(LootTableContext** context, int version) {
    *context = init_abandoned_camp_secret_chest_26_3();
    return version >= MC_26_3;
}

int init_abandoned_mineshaft(LootTableContext** context, int version) {
    if (version < MC_1_17) *context = init_abandoned_mineshaft_1_13();
    else if (version < MC_1_21_1) *context = init_abandoned_mineshaft_1_17();
    else if (version < MC_26_2) *context = init_abandoned_mineshaft_1_21_1();
    else *context = init_abandoned_mineshaft_26_2();
    return version > MC_1_12;
}

int init_bastion_bridge(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_bastion_bridge_26_4(); return 1; }   /* 무작위 마법 목록이 26.4와 달랐음 (서버 파일로 확인) */
    if (version < MC_1_16_5) *context = init_bastion_bridge_1_16_1();
    else if (version < MC_1_20) *context = init_bastion_bridge_1_16_5();
    else *context = init_bastion_bridge_1_20();
    return version > MC_1_15;
}

int init_bastion_other(LootTableContext** context, int version) {
    if (version < MC_1_16_5) *context = init_bastion_other_1_16_1();
    else if (version < MC_1_20) *context = init_bastion_other_1_16_5();
    else if (version < MC_1_21_1) *context = init_bastion_other_1_20();
    else if (version < MC_1_21_9) *context = init_bastion_other_1_21_1();
    else *context = init_bastion_other_1_21_9();
    return version > MC_1_15;
}

int init_underwater_ruin_small(LootTableContext** context, int version) { if (version < MC_26_3) return 0; *context = init_underwater_ruin_small_26_3(); return 1; }   /* 26.3과 26.4.1의 표가 같음 */
int init_underwater_ruin_big(LootTableContext** context, int version) { if (version < MC_26_3) return 0; *context = init_underwater_ruin_big_26_3(); return 1; }   /* 26.3과 26.4.1의 표가 같음 */
int init_woodland_mansion(LootTableContext** context, int version) { if (version < MC_26_3) return 0; *context = init_woodland_mansion_26_3(); return 1; }   /* 26.3과 26.4.1의 표가 같음 */
int init_buried_treasure(LootTableContext** context, int version) {
    if (version < MC_1_18) *context = init_buried_treasure_1_13();
    else if (version < MC_1_21_11) *context = init_buried_treasure_1_18();
    else *context = init_buried_treasure_1_21_11();
    return version > MC_1_12;
}

int init_desert_pyramid(LootTableContext** context, int version) {
    if (version < MC_1_20) *context = init_desert_pyramid_1_13();
    else if (version < MC_1_21_6) *context = init_desert_pyramid_1_20();
    else if (version < MC_1_21_9) *context = init_desert_pyramid_1_21_6();
    else if (version < MC_1_21_11) *context = init_desert_pyramid_1_21_9();
    else *context = init_desert_pyramid_1_21_11();
    return version > MC_1_12;
}

int init_end_city_treasure(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_end_city_treasure_26_4(); return 1; }   /* 마법 비용 범위가 26.4와 달랐음 */
    if (version < MC_1_20) *context = init_end_city_treasure_1_13();
    else if (version < MC_1_21_9) *context = init_end_city_treasure_1_20();
    else if (version < MC_1_21_11) *context = init_end_city_treasure_1_21_9();
    else *context = init_end_city_treasure_1_21_11();
    return version > MC_1_12;
}

int init_igloo_chest(LootTableContext** context, int version) {
    *context = init_igloo_chest_1_13();
    return version > MC_1_12;
}

int init_jungle_temple(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_jungle_temple_26_4(); return 1; }   /* 마법 비용 범위가 26.4와 달랐음 */
    if (version < MC_1_14) *context = init_jungle_temple_1_13();
    else if (version < MC_1_20) *context = init_jungle_temple_1_14();
    else if (version < MC_1_21_6) *context = init_jungle_temple_1_20();
    else if (version < MC_1_21_9) *context = init_jungle_temple_1_21_6();
    else if (version < MC_1_21_11) *context = init_jungle_temple_1_21_9();
    else *context = init_jungle_temple_1_21_11();
    return version > MC_1_12;
}

int init_jungle_temple_dispenser(LootTableContext** context, int version) {
    *context = init_jungle_temple_dispenser_1_13();
    return version > MC_1_12;
}

int init_nether_bridge(LootTableContext** context, int version) {
    if (version < MC_1_20) *context = init_nether_bridge_1_13();
    else if (version < MC_1_21_9) *context = init_nether_bridge_1_20();
    else *context = init_nether_bridge_1_21_9();
    return version > MC_1_12;
}

int init_pillager_outpost(LootTableContext** context, int version) {
    if (version < MC_1_19_2) *context = init_pillager_outpost_1_14();
    else if (version < MC_1_20) *context = init_pillager_outpost_1_19_2();
    else if (version < MC_1_21_9) *context = init_pillager_outpost_1_20();
    else *context = init_pillager_outpost_1_21_11();
    return version > MC_1_13;
}

int init_ruined_portal(LootTableContext** context, int version) {
    if (version < MC_1_21_5) *context = init_ruined_portal_1_16_1();
    else *context = init_ruined_portal_1_21_5();
    return version > MC_1_15;
}

int init_shipwreck_map(LootTableContext** context, int version) {
    if (version < MC_1_18) *context = init_shipwreck_map_1_13();
    else if (version < MC_1_20) *context = init_shipwreck_map_1_18();
    else if (version < MC_1_21_11) *context = init_shipwreck_map_1_20();
    else *context = init_shipwreck_map_1_21_11();
    return version > MC_1_12;
}

int init_shipwreck_supply(LootTableContext** context, int version) {
    if (version < MC_1_14) *context = init_shipwreck_supply_1_13();
    else if (version < MC_1_17) *context = init_shipwreck_supply_1_14();
    else if (version < MC_1_20) *context = init_shipwreck_supply_1_17();
    else if (version < MC_1_21_11) *context = init_shipwreck_supply_1_20();
    else *context = init_shipwreck_supply_1_21_11();
    return version > MC_1_12;
}

int init_shipwreck_treasure(LootTableContext** context, int version) {
    if (version < MC_1_20) *context = init_shipwreck_treasure_1_13();
    else if (version < MC_1_21_11) *context = init_shipwreck_treasure_1_20();
    else *context = init_shipwreck_treasure_1_21_11();
    return version > MC_1_12;
}

int init_stronghold_corridor(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_stronghold_corridor_26_4(); return 1; }   /* 마법 비용 범위가 26.4와 달랐음 */
    if (version < MC_1_18) *context = init_stronghold_corridor_1_13();
    else if (version < MC_1_20) *context = init_stronghold_corridor_1_18();
    else if (version < MC_1_21_6) *context = init_stronghold_corridor_1_20();
    else if (version < MC_1_21_9) *context = init_stronghold_corridor_1_21_6();
    else *context = init_stronghold_corridor_1_21_9();
    return version > MC_1_12;
}

int init_stronghold_crossing(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_stronghold_crossing_26_4(); return 1; }   /* 무작위 마법 목록이 26.4와 달랐음 (서버 파일로 확인) */
    *context = init_stronghold_crossing_1_13();
    return version > MC_1_12;
}

int init_stronghold_library(LootTableContext** context, int version) {
    if (version >= MC_26_3) { *context = init_stronghold_library_26_4(); return 1; }   /* 무작위 마법 목록이 26.4와 달랐음 (서버 파일로 확인) */
    if (version < MC_1_20) *context = init_stronghold_library_1_13();
    else *context = init_stronghold_library_1_20();
    return version > MC_1_12;
}

int init_reward(LootTableContext** context, int version) {
    *context = init_reward_1_21_1();
    return version > MC_1_20;
}

int init_reward_common(LootTableContext** context, int version) {
    *context = init_reward_common_1_21_1();
    return version > MC_1_20;
}

int init_reward_ominous(LootTableContext** context, int version) {
    *context = init_reward_ominous_1_21_1();
    return version > MC_1_20;
}

int init_reward_ominous_common(LootTableContext** context, int version) {
    *context = init_reward_ominous_common_1_21_1();
    return version > MC_1_20;
}

int init_reward_ominous_rare(LootTableContext** context, int version) {
    *context = init_reward_ominous_rare_1_21_1();
    return version > MC_1_20;
}

int init_reward_ominous_unique(LootTableContext** context, int version) {
    *context = init_reward_ominous_unique_1_21_1();
    return version > MC_1_20;
}

int init_reward_rare(LootTableContext** context, int version) {
    *context = init_reward_rare_1_21_1();
    return version > MC_1_20;
}

int init_reward_unique(LootTableContext** context, int version) {
    *context = init_reward_unique_1_21_1();
    return version > MC_1_20;
}
