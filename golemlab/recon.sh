set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jp() { for n in $(cls "$1"); do echo "=== JAVAP $n"; javap -p -cp "$J" "$n" | grep -E "$2"; done; }
jp Screen "public|protected"
jp KeyMapping "public"
jp Minecraft "Screen|screen"
jp GizmoProperties "public"
jp Renderable "."
jp ClientLevel "public void tick|entitiesForRendering|getEntities"
jp Villager "public|protected"
jp AbstractVillager "public"
jp Brain\\\$Provider "."
jp EntityTickList "."
jp InputConstants "KEY_G|KEY_H|KEY_J|KEY_K|KEY_SEMICOLON|KEY_APOSTROPHE|KEY_BACKSLASH|KEY_F8|KEY_F9|KEY_F10"
echo "=== Minecraft.renderFrame around gizmo"
javap -c -p -cp "$J" net.minecraft.client.Minecraft | awk '/public void renderFrame\(boolean\)/,/^  [a-z].*\(.*\);$/' | sed -n '1,2000p' | grep -nE "invoke" | sed -n '20,90p' | cut -c1-200
echo "=== DONE"
