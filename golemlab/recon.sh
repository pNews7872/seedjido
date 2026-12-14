set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jp() { for n in $(cls "$1"); do echo "=== JAVAP $n"; javap -p -cp "$J" "$n" | grep -E "$2"; done; }
jp ServerTickRateManager "public"
jp TickRateManager "public"
jp MinecraftServer "tickRateManager|TickRate"
jp EditBox "public net|public void set|public java.lang.String getValue|setFilter|setResponder|setMaxLength|setHint"
jp AbstractWidget "public boolean active|public void setX|public int getX"
echo "=== DONE"
