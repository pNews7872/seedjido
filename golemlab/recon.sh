set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jm() { for n in $(cls "$1"); do echo "=== M $n $2"; javap -c -p -constants -cp "$J" "$n" | awk -v m="$2" 'index($0," "m"(")>0 && /^  [a-z]/{p=1} p{print} p&&/^$/{p=0}' | grep -vE "^\s+[0-9]+: (aload|iload|astore|istore|dup|pop|fload|dload|fstore|dstore)"; done; }
jm PointedDripstoneBlock fallOn
jm Block fallOn
jm LivingEntity causeFallDamage
jm LivingEntity calculateFallDamage
jm Entity checkFallDamage
jm Entity getOnPosLegacy
jm Entity getOnPos
jm Witch aiStep
jm Witch getDamageAfterMagicAbsorb
echo "=== DONE"
