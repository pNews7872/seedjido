set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jm() { for n in $(cls "$1"); do echo "=== M $n $2"; javap -c -p -constants -cp "$J" "$n" | awk -v m="$2" 'index($0," "m"(")>0 && /^  [a-z]/{p=1} p{print} p&&/^$/{p=0}'; done; }
jm 'Raider\$RaiderMoveThroughVillageGoal' canUse
jm 'Raider\$RaiderMoveThroughVillageGoal' hasSuitablePoi
jm 'Raider\$RaiderMoveThroughVillageGoal' canContinueToUse
jm 'Raider\$RaiderMoveThroughVillageGoal' tick
jm Raider hasActiveRaid
jm Raider registerGoals
jm Raid isActive
jm PoiManager getRandom
jm Pillager registerGoals
jm GoalSelector tick
jm GoalSelector tickRunningGoals
echo "=== RAIDTICK"
for n in $(cls Raid); do javap -c -p -constants -cp "$J" "$n" | awk '/ public void tick\(/{p=1} p{print} p&&/^$/{p=0}' | head -60; done
echo "=== DONE"
