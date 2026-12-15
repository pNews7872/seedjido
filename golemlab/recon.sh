set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jc() { for n in $(cls "$1"); do echo "=== JAVAPC $n"; javap -c -p -constants -cp "$J" "$n" | awk -v pat="$2" 'BEGIN{p=0} /^  [a-z].*\(/{p=($0 ~ pat)} p{print}'; done; }
jp() { for n in $(cls "$1"); do echo "=== JAVAP $n"; javap -p -constants -cp "$J" "$n"; done; }
jp Raid
jc Raid "findRandomSpawnPos|getValidSpawnPos|tick\\(|spawnGroup|shouldSpawnGroup|joinRaid|absorbRaidOmen|isOver|stop\\(|updatePlayers|moveRaidCenter|getBossBar|Raid\\(int"
jp Raids
jc Raids "createOrExtendRaid|getOrCreateRaid|tick\\(|canJoinRaid"
jc RaidOmenMobEffect ".*"
jc BadOmenMobEffect ".*"
jc ServerLevel "isVillage|isCloseToVillage|sectionsToVillage|findNearestMapStructure"
jc PoiManager "isVillageCenter|sectionsToVillage|getInRange\\(|updateFromSection"
jc SpawnPlacementTypes ".*"
jc NaturalSpawner "isValidEmptySpawnBlock"
jc Ravager "checkRavager|createAttributes"
jp ServerTickRateManager
jc ServerTickRateManager "requestGameToSprint|stopSprinting|isSprinting|setTickRate"
for f in data/minecraft/tags/point_of_interest_type/village.json data/minecraft/tags/point_of_interest_type/acquirable_job_site.json; do echo "=== FILE $f"; unzip -p "$J" "$f"; echo; done
echo "=== DONE"
