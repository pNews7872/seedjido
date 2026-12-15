set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jfull() { for n in $(cls "$1"); do echo "=== JAVAPC $n"; javap -c -p -constants -cp "$J" "$n" | grep -vE "^\s+[0-9]+: (aload|iload|astore|istore|fload|fstore|dload|lload|dup|pop)"; done; }
jfull Raid
jfull Raids
jfull PoiManager
jfull 'SpawnPlacementTypes\$1'
for n in $(cls ServerLevel); do echo "=== GETRAIDAT"; javap -c -p -cp "$J" "$n" | awk '/getRaidAt|getRaids\(/{p=1} p{print} /^$/{p=0}' | head -60; done
for n in $(cls ServerPlayer); do echo "=== SP"; javap -p -cp "$J" "$n" | grep -iE "raidomen"; done
echo "=== DONE"
