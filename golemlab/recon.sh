set +e
J=$(find ~/.gradle .gradle -name "*.jar" 2>/dev/null | while read f; do unzip -l "$f" 2>/dev/null | grep -q "net/minecraft/world/entity/LivingEntity.class" && echo "$f"; done | head -1)
echo "JAR=$J"
for f in $(find ~/.gradle .gradle -name "*.jar" 2>/dev/null | while read f; do unzip -l "$f" 2>/dev/null | grep -q "net/minecraft/client/Minecraft.class" && echo "$f"; done | head -1); do echo "CLIENTJAR=$f"; CJ=$f; done
CP="$J:$CJ"
echo "=== CLASSLIST"
unzip -l "$J" | awk '{print $4}' | grep -iE "villager|golem|spawnutil|panic|/brain/|sensing|memory/(Expirable|MemoryModuleType)|EntityTickList|gizmo|DebugRenderer|ShapeRenderer" | grep -v '\$' | head -300
unzip -l "$CJ" | awk '{print $4}' | grep -iE "gizmo|debug/|LevelRenderer|KeyMapping|screens/Screen.class|components/Button|Options.class|ShapeRenderer|RenderType|LevelTargetBundle" | grep -v '\$' | head -200
cls() { unzip -l "$1" | awk '{print $4}' | grep -E "/$2\.class$" | sed 's#\.class$##; s#/#.#g'; }
for c in Villager VillagerPanicTrigger GolemSensor SpawnUtil Brain ExpirableValue Behavior IronGolem NearestLivingEntitySensor VillagerHostilesSensor EntityTickList MemoryModuleType Activity VillagerGoalPackages; do
  for n in $(cls "$J" $c); do echo "=== JAVAP $n"; javap -p -cp "$CP" "$n"; done
done
for c in Gizmos GizmoStyle Gizmo KeyMapping Screen Button Options LevelRenderer ShapeRenderer GizmoCollector; do
  for n in $(cls "$CJ" $c) $(cls "$J" $c); do echo "=== JAVAP $n"; javap -p -cp "$CP" "$n"; done
done
echo "=== SPAWNUTIL CODE"; javap -c -p -cp "$CP" $(cls "$J" SpawnUtil) | head -200
echo "=== VILLAGER spawnGolemIfNeeded CODE"; javap -c -p -cp "$CP" $(cls "$J" Villager) | grep -A80 "spawnGolemIfNeeded(" | head -160
echo "=== PANIC CODE"; javap -c -p -cp "$CP" $(cls "$J" VillagerPanicTrigger) | head -150
echo "=== DONE"
