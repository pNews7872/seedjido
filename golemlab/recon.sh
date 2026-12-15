set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jm() { for n in $(cls "$1"); do echo "=== M $n $2"; javap -c -p -constants -cp "$J" "$n" | awk -v m="$2" 'index($0," "m"(")>0 && /^  [a-z]/{p=1} p{print} p&&/^$/{p=0}'; done; }
jm Gizmos billboardTextOverMob
jm Gizmos billboardTextOverBlock
echo "=== CALLERS"
for c in $(unzip -l "$J" | awk '{print $4}' | grep -E "client/renderer/debug/.*\.class$" | sed 's#\.class$##; s#/#.#g'); do
  javap -c -p -constants -cp "$J" "$c" | grep -B4 "billboardTextOverMob\|billboardTextOverBlock" | grep -E "ldc|fconst|bipush|iconst|billboard" | head -12 | sed "s#^#$c: #"
done | head -60
jm NearestAttackableTargetGoal getTargetSearchArea
echo "=== DONE"
