set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
for f in $(unzip -l "$J" | awk '{print $4}' | grep -iE "tags/entity_type/.*dismount"); do echo "=== FILE $f"; unzip -p "$J" "$f"; done
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
for n in $(cls LivingEntity) $(cls Entity) $(cls Ravager) $(cls Mob); do
  echo "=== $n"
  javap -c -p -constants -cp "$J" "$n" | grep -n "dismountsUnderwater\|DISMOUNTS_UNDERWATER\|isEyeInFluid" | head
  javap -c -p -constants -cp "$J" "$n" | awk '/ dismountsUnderwater\(/{p=1} p{print} p&&/^$/{p=0}' | grep -E "Field|Method|const"
done
for n in $(cls LivingEntity); do echo "=== baseTick dismount"; javap -c -p -constants -cp "$J" "$n" | awk '/ void baseTick\(/{p=1} p{print} p&&/^$/{p=0}' | grep -B6 -A4 "stopRiding" | grep -E "Method|Field"; done
echo "=== DONE"
