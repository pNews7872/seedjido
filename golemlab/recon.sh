set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jfull() { for n in $(cls "$1"); do echo "=== JAVAPC $n"; javap -c -p -constants -cp "$J" "$n" | grep -E "^  [a-z]|Method|Field|InvokeDynamic|bipush|sipush|ldc|iconst|dconst|fconst"; done; }
jm() { for n in $(cls "$1"); do echo "=== M $n $2"; javap -c -p -constants -cp "$J" "$n" | awk -v m="$2" 'index($0,m"(")>0 && /^  [a-z]/{p=1} p{print} p&&/^$/{p=0}' | grep -E "^  [a-z]|Method|Field|InvokeDynamic|bipush|sipush|ldc|iconst|dconst|fconst|new "; done; }
jm Raider registerGoals
jfull 'Raider\$RaiderMoveThroughVillageGoal'
jfull PathfindToRaidGoal
jfull 'Raider\$HoldGroundAttackGoal'
jfull 'Raider\$ObtainRaidLeaderBannerGoal'
jm Pillager registerGoals
jm Vindicator registerGoals
jm Evoker registerGoals
jm Witch registerGoals
jm Ravager registerGoals
jm AbstractIllager registerGoals
jm Mob getMaxFallDistance
jm Entity getMaxFallDistance
echo "=== DONE"
