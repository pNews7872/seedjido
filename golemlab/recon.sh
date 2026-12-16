set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
for n in $(cls Util); do echo "=== $n"; javap -c -p -cp "$J" "$n" | awk '/ static long getNanos\(|timeSource;|static .*timeSource/{p=1} p{print} p&&/^$/{p=0}' | head -30; javap -c -p -cp "$J" "$n" | grep -n "timeSource" | head; done
for n in $(cls MinecraftServer); do echo "=== MS"; javap -c -p -cp "$J" "$n" | grep -n "nextTickTimeNanos" | head -30; javap -c -p -cp "$J" "$n" | awk '/ void runServer\(/{p=1} p{print} p&&/^$/{p=0}' | grep -E "nextTickTimeNanos|getNanos|Method.*Nanos" | head -20; done
echo "=== DONE"
