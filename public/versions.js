/* 버전 틀: 자바·베드락의 버전 목록과 "어느 버전에서 무엇이 되는지"를 이 파일 하나에 모음. 8개 언어가 같이 씀 (글자는 각 언어 app.js의 VER_WORD).
 *
 * 범위 쓰는 법:  "26.3~" = 26.3부터 최신까지,  "1.18~1.21.4" = 그 사이(양 끝 포함),  "1.16.1" = 그 버전만,  쉼표로 여러 개,  "" = 안 됨
 *
 * 버전을 늘릴 때
 *  1. VERS에 한 줄 추가 (id는 저장·기억에 쓰는 번호라서 새 번호를 쓰고, 있던 번호는 바꾸지 않기)
 *  2. 월드로 대조한 기능만 CAN의 범위에 넣기. 대조하지 않은 것은 넣지 않음
 *  3. 그 버전에서 상자 표가 달라졌으면 BED_TABLES에, 조각 자료가 다르면 JIG_FILE에 추가
 */
const VERS = [   // 화면에 나오는 순서. n: 화면 이름, v: 비교에 쓰는 버전, mc: 계산 엔진의 버전 번호(mc_const), l264: 자바 26.4 상자 표 엔진 사용
  { id: 13, ed: "j", n: "26.4", v: "26.4", mc: 0, l264: 1, tag: "latest" },   // 지형은 26.3과 같은 계산, 바뀐 상자 표만 따로
  { id: 0, ed: "j", n: "26.3", v: "26.3", mc: 0 },
  { id: 1, ed: "j", n: "1.21.11", v: "1.21.11", mc: 1 },
  { id: 2, ed: "j", n: "1.21.1", v: "1.21.1", mc: 2 },
  { id: 3, ed: "j", n: "1.20.x", v: "1.20.6", mc: 3 },
  { id: 4, ed: "j", n: "1.18.2", v: "1.18.2", mc: 4 },
  { id: 5, ed: "j", n: "1.16.1", v: "1.16.1", mc: 5, tag: "run" },
  { id: 6, ed: "j", n: "1.12.2", v: "1.12.2", mc: 6 },
  { id: 7, ed: "j", n: "1.8.9", v: "1.8.9", mc: 7 },
  // 베드락 옛 버전의 지형 = 같은 시기 자바 (월드 대조)
  { id: 8, ed: "b", n: "26.71", v: "26.71", mc: 0, tag: "latest" },
  { id: 9, ed: "b", n: "1.21.0 ~ 1.21.4x", v: "1.21.0", mc: 2 },
  { id: 10, ed: "b", n: "1.20.x", v: "1.20.0", mc: 3 },
  { id: 11, ed: "b", n: "1.19.x", v: "1.19.0", mc: 9 },
  { id: 12, ed: "b", n: "1.18.x", v: "1.18.0", mc: 4 },
];
const VER_DEFAULT = 13;   // 처음 온 사람
let VER = VERS[0];        // 지금 고른 버전

const verNum = t => { const p = String(t).trim().split("."); return (+p[0] || 0) * 1e6 + (+p[1] || 0) * 1e3 + (+p[2] || 0); };
// 고른 버전이 범위 안인지. 범위는 문자열(자바·베드락 공통) 또는 { j: 자바, b: 베드락 }. 한쪽이 없으면 그쪽은 안 됨
function verIn(range, V = VER) {
  const r = range && typeof range === "object" ? range[V.ed] : range; if (!r) return false;
  const v = verNum(V.v);
  return r.split(",").some(q => { const [a, b] = q.split("~"); return b === undefined ? v === verNum(a) : v >= verNum(a) && (!b.trim() || v <= verNum(b)); });
}
// [[범위, 값], ...]에서 처음 맞는 값
const verPick = (list, V = VER) => { const q = (list || []).find(([r]) => verIn(r, V)); return q ? q[1] : null; };

/* 어떤 기능이 어느 버전에서 되는지. 번호는 구조물 번호(STRUCTS), 300번대는 상자 아이템 조건, 320번대는 세부 종류 조건 */
const ALL = "0~";
const CAN = {
  // 지도·시드 찾기에 보여 줌. 여기 없는 번호는 모든 버전에서 됨
  show: {
    4: "1.9~", 9: "1.11~", 209: "1.9~", 21: "1.9~", 121: "1.9~", 22: "1.9~", 207: "1.9~", 208: "1.9~",
    6: "1.13~", 7: "1.13~", 14: "1.13~", 10: "1.14~", 324: "1.14~", 326: "1.14~", 11: "1.16.1~", 12: "1.16.1~", 19: "1.16.1~", 20: { j: "1.16.1~", b: "" },
    17: "1.17~", 100: "1.18~", 213: "1.18~", 200: "1.18~", 201: "1.18~", 202: "1.18~", 203: "1.18~", 204: "1.18~",
    210: { j: "1.18~", b: "" }, 211: { j: "1.18~", b: "" }, 212: { j: "1.18~", b: "" },   // 베드락은 아직 못 맞춰서 숨김
    13: "1.19~", 24: "1.20~", 25: "1.21~", 26: "26.3~",
    300: { j: "1.13~", b: "26.71~" }, 301: { j: "1.13~", b: "26.71~" }, 302: { j: "1.13~", b: "26.71~" }, 303: { j: "1.13~", b: "26.71~" }, 304: { j: "1.13~", b: "26.71~" },
    305: { j: "1.20~", b: "26.71~" }, 306: { j: "1.13~", b: "26.71~" }, 307: { j: "1.13~" }, 308: { j: "1.13~" }, 309: { j: "1.13~" },
    320: "1.13~", 321: "1.13~", 322: "1.13~", 323: "1.13~", 325: "1.13~",
  },
  // 평면도
  plan: {
    5: { j: "26.3~" }, 19: { j: "26.3~" }, 13: { j: "26.3~", b: "26.71~" }, 25: { j: "26.3~", b: "26.71~" },
    18: { j: "26.3~", b: ALL }, 21: { j: "26.3~", b: ALL }, 121: { j: "26.3~", b: ALL }, 27: { j: "26.3~", b: ALL },
  },
  // 상자 내용물
  loot: {
    1: { j: "1.13~", b: "26.71~" }, 4: { j: "1.13~", b: "26.71~" }, 10: { j: "1.13~", b: "26.71~" }, 14: { j: "1.13~", b: "26.71~" }, 201: { b: "26.71~" },
    13: { j: "26.3~", b: "26.71~" }, 25: { j: "26.3~" }, 5: { j: "1.16.1, 26.3~" }, 26: { j: "26.3~" }, 12: { j: "1.18~" },
    2: { j: "1.13~" }, 7: { j: "1.13~" }, 11: { j: "1.13~" }, 15: { j: "1.13~" }, 18: { j: "1.13~" }, 19: { j: "1.13~" }, 21: { j: "1.13~" }, 121: { j: "1.13~" }, 27: { j: "1.13~" },
  },
  // 그 밖
  etc: {
    terrain: "1.18~",                       // 지형 높이·동굴
    srItems: { j: "1.13~" },                // 스피드런 조건: 상자 아이템
    srPortal: { j: "1.16.1, 1.18~" },       // 스피드런 조건: 폐허가 된 차원문
  },
};
const can = (what, st) => { const r = CAN[what][st]; return r === undefined ? what === "show" : verIn(r); };

// 구조물 조각 자료 (jigsaw/ 폴더)
const JIG_FILE = {
  5: [[{ j: "1.16.1" }, "village_1_16"], [{ j: "26.3~" }, "village"]],
  13: [[{ b: "26.71~" }, "ancient_city_bedrock"]],   // 자바 자료는 app.js 안의 AC_DATA
  19: [[{ j: "1.16.1" }, "bastion_1_16"], [{ j: "26.3~" }, "bastion"]],
  25: [[{ j: "26.3~" }, "trial_chambers"], [{ b: "1.21~" }, "trial_chambers_bedrock"]],
};
const jigFile = st => verPick(JIG_FILE[st]);

/* 베드락 상자 표 (베드락 서버의 공식 표): 이름 → [["몇 버전부터", 표], ...] 새것부터. 고른 버전보다 새것이 아닌 첫 표를 씀 */
const BED_TABLES = {
  simple_dungeon: [
    ["0", [{"rolls":{"min":1,"max":3},"entries":[{"type":"item","name":"leather","functions":[{"function":"set_count","count":{"min":1,"max":5},"add":false}],"weight":20},{"type":"item","name":"golden_apple","weight":15},{"type":"item","name":"appleEnchanted","weight":2},{"type":"item","name":"record_13","weight":15},{"type":"item","name":"record_cat","weight":15},{"type":"item","name":"record_otherside","weight":2},{"type":"item","name":"name_tag","weight":20},{"type":"item","name":"horsearmorgold","weight":10},{"type":"item","name":"horsearmoriron","weight":15},{"type":"item","name":"copper_horse_armor","weight":15},{"type":"item","name":"horsearmordiamond","weight":5},{"type":"item","name":"book","weight":10,"functions":[{"function":"enchant_randomly"}]}]},{"rolls":{"min":1,"max":4},"entries":[{"type":"item","name":"iron_ingot","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"gold_ingot","weight":5,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"bread","weight":20},{"type":"item","name":"wheat","weight":20,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"bucket","weight":10},{"type":"item","name":"redstone","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"coal","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"melon_seeds","functions":[{"function":"set_count","count":{"min":2,"max":4}}],"weight":10},{"type":"item","name":"pumpkin_seeds","functions":[{"function":"set_count","count":{"min":2,"max":4}}],"weight":10},{"type":"item","name":"beetroot_seeds","functions":[{"function":"set_count","count":{"min":2,"max":4}}],"weight":10}]},{"rolls":3,"entries":[{"type":"item","name":"bone","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"gunpowder","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"rotten_flesh","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"string","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]}]}]]
  ],
  igloo_chest: [
    ["26.70", [{"rolls":{"min":2,"max":8},"entries":[{"type":"item","name":"apple","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":3}}]},{"type":"item","name":"coal","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"gold_nugget","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":3}}]},{"type":"item","name":"stone_axe","weight":2},{"type":"item","name":"rotten_flesh","weight":10},{"type":"item","name":"emerald","weight":1},{"type":"item","name":"wheat","weight":10,"functions":[{"function":"set_count","count":{"min":2,"max":3}}]}]},{"rolls":1,"entries":[{"type":"item","name":"golden_apple","weight":1}]},{"rolls":1,"conditions":[{"condition":"random_chance","chance":0.3}],"entries":[{"type":"item","name":"music_disc_flurry","weight":1}]}]],
    ["0", [{"rolls":{"min":2,"max":8},"entries":[{"type":"item","name":"apple","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":3}}]},{"type":"item","name":"coal","weight":15,"functions":[{"function":"set_count","count":{"min":1,"max":4}}]},{"type":"item","name":"gold_nugget","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":3}}]},{"type":"item","name":"stone_axe","weight":2},{"type":"item","name":"rotten_flesh","weight":10},{"type":"item","name":"emerald","weight":1},{"type":"item","name":"wheat","weight":10,"functions":[{"function":"set_count","count":{"min":2,"max":3}}]}]},{"rolls":1,"entries":[{"type":"item","name":"golden_apple","weight":1}]}]]
  ],
  buried_treasure: [
    ["0", [{"rolls":1,"entries":[{"type":"item","name":"heart_of_the_sea"}]},{"rolls":{"min":5,"max":8},"entries":[{"type":"item","name":"iron_ingot","functions":[{"function":"set_count","count":{"min":1,"max":4}}],"weight":20},{"type":"item","name":"gold_ingot","functions":[{"function":"set_count","count":{"min":1,"max":4}}],"weight":10},{"type":"item","name":"tnt","functions":[{"function":"set_count","count":{"min":1,"max":5}}],"weight":5}]},{"rolls":{"min":1,"max":3},"entries":[{"type":"item","name":"emerald","weight":5,"functions":[{"function":"set_count","count":{"min":4,"max":8}}]},{"type":"item","name":"diamond","weight":5,"functions":[{"function":"set_count","count":{"min":1,"max":2}}]},{"type":"item","name":"prismarine_crystals","functions":[{"function":"set_count","count":{"min":1,"max":5}}],"weight":5}]},{"rolls":{"min":0,"max":1},"entries":[{"type":"item","name":"leather_chestplate","weight":1},{"type":"item","name":"iron_sword","weight":1},{"type":"item","name":"iron_spear","weight":1}]},{"rolls":2,"entries":[{"type":"item","name":"cooked_cod","functions":[{"function":"set_count","count":{"min":2,"max":4}}]},{"type":"item","name":"cooked_salmon","functions":[{"function":"set_count","count":{"min":2,"max":4}}]}]},{"rolls":{"min":0,"max":2},"entries":[{"type":"item","name":"potion","functions":[{"function":"set_potion","id":"water_breathing"}],"weight":15}]},{"rolls":1,"conditions":[{"condition":"random_chance","chance":0.2}],"entries":[{"type":"item","name":"copper_nautilus_armor","weight":100},{"type":"item","name":"iron_nautilus_armor","weight":50},{"type":"item","name":"golden_nautilus_armor","weight":25},{"type":"item","name":"diamond_nautilus_armor","weight":10}]}]]
  ],
  desert_pyramid: [
    ["0", [{"rolls":{"min":2,"max":4},"entries":[{"type":"item","name":"diamond","functions":[{"function":"set_count","count":{"min":1,"max":3}}],"weight":5},{"type":"item","name":"iron_ingot","functions":[{"function":"set_count","count":{"min":1,"max":5}}],"weight":15},{"type":"item","name":"gold_ingot","functions":[{"function":"set_count","count":{"min":2,"max":7}}],"weight":15},{"type":"item","name":"emerald","functions":[{"function":"set_count","count":{"min":1,"max":3}}],"weight":15},{"type":"item","name":"bone","functions":[{"function":"set_count","count":{"min":4,"max":6}}],"weight":25},{"type":"item","name":"spider_eye","functions":[{"function":"set_count","count":{"min":1,"max":3}}],"weight":25},{"type":"item","name":"rotten_flesh","functions":[{"function":"set_count","count":{"min":3,"max":7}}],"weight":25},{"type":"item","name":"leather","functions":[{"function":"set_count","count":{"min":1,"max":5},"add":false}],"weight":20},{"type":"item","name":"horsearmoriron","weight":15},{"type":"item","name":"copper_horse_armor","weight":15},{"type":"item","name":"horsearmorgold","weight":10},{"type":"item","name":"horsearmordiamond","weight":5},{"type":"item","name":"book","weight":20,"functions":[{"function":"enchant_randomly"}]},{"type":"item","name":"golden_apple","weight":20},{"type":"item","name":"appleEnchanted","weight":2},{"type":"empty","weight":15}]},{"rolls":4,"entries":[{"type":"item","name":"bone","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"gunpowder","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"rotten_flesh","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"string","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]},{"type":"item","name":"sand","weight":10,"functions":[{"function":"set_count","count":{"min":1,"max":8}}]}]},{"rolls":1,"entries":[{"type":"empty","weight":6},{"type":"item","name":"dune_armor_trim_smithing_template","weight":1,"functions":[{"function":"set_count","count":2}]}]}]]
  ],
  pillager_outpost: [
    ["0", [{"rolls":{"min":0,"max":1},"entries":[{"type":"item","name":"crossbow"}]},{"rolls":{"min":2,"max":3},"entries":[{"type":"item","weight":7,"functions":[{"function":"set_count","count":{"min":3,"max":5}}],"name":"wheat"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":2,"max":5}}],"name":"potato"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":3,"max":5}}],"name":"carrot"}]},{"rolls":{"min":1,"max":3},"entries":[{"type":"item","name":"dark_oak_log","weight":1,"functions":[{"function":"set_count","count":{"min":2,"max":3}}]}]},{"rolls":{"min":2,"max":3},"entries":[{"type":"item","weight":7,"name":"experience_bottle"},{"type":"item","weight":4,"functions":[{"function":"set_count","count":{"min":1,"max":6}}],"name":"string"},{"type":"item","weight":4,"functions":[{"function":"set_count","count":{"min":2,"max":7}}],"name":"arrow"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"tripwire_hook"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"iron_ingot"},{"type":"item","functions":[{"function":"enchant_randomly"}],"name":"book"}]},{"rolls":{"min":0,"max":1},"entries":[{"type":"item","name":"goat_horn","functions":[{"function":"set_data","data":{"min":0,"max":3}}]}]},{"rolls":1,"entries":[{"type":"empty","weight":3},{"type":"item","name":"sentry_armor_trim_smithing_template","weight":1,"functions":[{"function":"set_count","count":2}]}]}]]
  ],
  ancient_city: [
    ["26.70", [{"rolls":{"min":5,"max":10},"entries":[{"type":"item","functions":[{"function":"set_count","count":{"min":1,"max":2}}],"name":"enchanted_golden_apple","weight":1},{"type":"item","name":"music_disc_otherside","weight":1},{"type":"item","weight":2,"functions":[{"function":"set_count","count":1}],"name":"compass"},{"type":"item","weight":2,"functions":[{"function":"set_count","count":{"min":1,"max":2}}],"name":"sculk_catalyst"},{"type":"item","weight":2,"functions":[{"function":"set_count","count":1},{"function":"set_damage","damage":{"min":0.8,"max":1.0}},{"function":"enchant_with_levels","levels":{"min":30,"max":50},"treasure":true}],"name":"diamond_hoe"},{"type":"item","weight":2,"functions":[{"function":"set_count","count":1}],"name":"lead"},{"type":"item","weight":2,"functions":[{"function":"set_count","count":1}],"name":"diamond_horse_armor"},{"type":"item","weight":2,"functions":[{"function":"set_count","count":{"min":1,"max":5}}],"name":"leather"},{"type":"item","weight":2,"name":"music_disc_13"},{"type":"item","weight":2,"name":"music_disc_cat"},{"type":"item","weight":2,"functions":[{"function":"enchant_with_levels","levels":{"min":30,"max":50},"treasure":true}],"name":"diamond_leggings"},{"type":"item","weight":3,"functions":[{"function":"specific_enchants","enchants":[{"id":"swift_sneak","level":[1,3]}]}],"name":"book"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":4,"max":10}}],"name":"sculk"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"sculk_sensor"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":4}}],"name":"candle"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":15}}],"name":"amethyst_shard"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"experience_bottle"},{"type":"item","weight":3,"functions":[{"function":"set_count","count":{"min":1,"max":15}}],"name":"glow_berries"},{"type":"item","weight":3,"functions":[{"function":"enchant_with_levels","levels":{"min":20,"max":39},"treasure":true}],"name":"iron_leggings"},{"type":"item","weight":4,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"echo_shard"},{"type":"item","weight":4,"functions":[{"function":"set_count","count":{"min":1,"max":3}}],"name":"disc_fragment_5"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":1,"max":3}},{"function":"set_potion","id":"strong_regeneration"}],"name":"potion"},{"type":"item","weight":5,"functions":[{"function":"enchant_randomly"}],"name":"book"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":3,"max":10}}],"name":"book"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":1,"max":15}}],"name":"bone"},{"type":"item","weight":5,"functions":[{"function":"set_count","count":{"min":1,"max":15}}],"name":"soul_torch"},{"type":"item","weight":7,"functions":[{"function":"set_count","count":{"min":6,"max":15}}],"name":"coal"},{"type":"item","name":"chiseled_soulshale","weight":3}]},{"rolls":1,"entries":[{"type":"empty","weight":75},{"type":"item","name":"ward_armor_trim_smithing_template","weight":4},{"type":"item","name":"silence_armor_trim_smithing_template","weight":1}]}]]
  ],
  ancient_city_ice_box: [
    ["1.19", [{"rolls":{"min":4,"max":10},"entries":[{"type":"item","functions":[{"function":"set_stew_effect","effects":[{"id":0},{"id":3}]},{"function":"set_count","count":{"min":2,"max":6}}],"name":"suspicious_stew","weight":1},{"type":"item","functions":[{"function":"set_count","count":{"min":1,"max":10}}],"name":"golden_carrot","weight":1},{"type":"item","functions":[{"function":"set_count","count":{"min":1,"max":10}}],"name":"baked_potato","weight":1},{"type":"item","weight":2,"functions":[{"function":"set_count","count":{"min":2,"max":6}}],"name":"packed_ice"},{"type":"item","weight":4,"functions":[{"function":"set_count","count":{"min":2,"max":6}}],"name":"snowball"}]}]]
  ]
};
const bedTables = () => { const o = {}; for (const k in BED_TABLES) { const t = verPick(BED_TABLES[k].map(([f, p]) => [f + "~", p]), VER); if (t) o[k] = t; } return o; };
const BED_ALIAS = { horsearmoriron: "iron_horse_armor", horsearmorgold: "golden_horse_armor", horsearmordiamond: "diamond_horse_armor", horsearmorleather: "leather_horse_armor", appleEnchanted: "enchanted_golden_apple" };
