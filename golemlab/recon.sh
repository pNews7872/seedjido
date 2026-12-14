set +e
J=/home/runner/.gradle/caches/fabric-loom/26.3/minecraft-merged.jar
cls() { unzip -l "$J" | awk '{print $4}' | grep -E "/$1\.class$" | sed 's#\.class$##; s#/#.#g'; }
jp() { for n in $(cls "$1"); do echo "=== JAVAP $n"; javap -p -cp "$J" "$n" | grep -E "$2"; done; }
echo "=== CALLERS of collectPerFrameRenderThreadGizmos / addMainThreadGizmos"
for n in $(unzip -l "$J" | awk '{print $4}' | grep -E "^net/minecraft/client/(Minecraft|renderer/GameRenderer|renderer/debug/DebugRenderer)\.class$" | sed 's#\.class$##; s#/#.#g'); do echo "--- $n"; javap -c -p -cp "$J" "$n" | grep -nE "^  [a-z].*\(|collectPerFrameRenderThreadGizmos|addMainThreadGizmos|Gizmos\.|withCollector|emitGizmos" | grep -B1 -E "Gizmo|gizmo" | head -60; done
jp DebugRenderer "public|emit"
jp Minecraft "getSingleplayerServer|levelRenderer|public final.*Options|public .*Screen|setScreen|player;|level;|public void tick|getInstance|gui;|font;"
jp MinecraftServer "tickServer|tickChildren|getTickCount|public.*ServerLevel|overworld"
jp ServerLevel "public void tick|tickNonPassenger|getGameTime|getDayTime"
jp Sensor "private|protected|public"
jp 'KeyMapping\$Category' "public|static"
jp Screen "protected .*Screen\(|addRenderableWidget|public void render|init\(|onClose|isPauseScreen|font|width|height"
jp 'Button\$Builder' "public"
jp Button "public static|builder"
jp GuiGraphics "drawString|drawCenteredString|fill\("
jp GuiGraphicsExtractor "drawString|text\(|fill\("
jp Component "static.*literal|translatable\(java.lang.String\)"
jp LivingEntity "startSleeping|stopSleeping|public void die|getAttributeValue|isSleeping"
jp Attributes "FOLLOW_RANGE"
jp Entity "public void remove\(|discard|getId\(|getUUID|blockPosition|position\(\)|getBoundingBox\(\)"
jp Level "getGameTime|getDayTime|isClientSide"
jp AABB "public net.minecraft.world.phys.AABB\(|inflate|ofSize"
jp Behavior\\$Status "public|static"
jp ClientTickEvents "."
echo "=== GameRenderer full gizmo context"
javap -c -p -cp "$J" net.minecraft.client.renderer.GameRenderer | grep -nE "Gizmo|^  [a-z].*\(" | head -80
echo "=== DONE"
