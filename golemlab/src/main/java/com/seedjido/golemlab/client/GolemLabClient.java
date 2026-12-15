package com.seedjido.golemlab.client;

import com.mojang.blaze3d.platform.InputConstants;
import com.seedjido.golemlab.Config;
import com.seedjido.golemlab.Recorder;

import net.fabricmc.api.ClientModInitializer;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.Gizmos;
import net.minecraft.world.phys.AABB;

public class GolemLabClient implements ClientModInitializer {
	public static final KeyMapping OPEN = new KeyMapping("key.golemlab.open", InputConstants.KEY_G, KeyMapping.Category.MISC);

	@Override
	public void onInitializeClient() {
		Config.load();
		updateSnapshotFlag();
	}

	public static void updateSnapshotFlag() {
		Recorder.wantSnapshots = Config.showDetect || Config.showSpawn;
	}

	/** Called every client tick. */
	public static void clientTick(Minecraft mc) {
		while (OPEN.consumeClick()) {
			if (mc.player != null) mc.setScreenAndShow("golem".equals(Config.lastScreen) ? new GolemLabScreen() : new RaidLabScreen());
		}
	}

	/** Called while the debug renderer collects this frame's gizmos. */
	public static void emitGizmos(double camX, double camY, double camZ) {
		RaidOverlay.emit(camX, camY, camZ);
		boolean showDetect = Config.showDetect, showSpawn = Config.showSpawn, nearOnly = Config.nearOnly;
		if (!showDetect && !showSpawn) return;
		var list = Recorder.snapshots;
		for (Recorder.VSnap s : list) {
			if (nearOnly) {
				double dx = s.x() - camX, dy = s.y() - camY, dz = s.z() - camZ;
				if (dx * dx + dy * dy + dz * dz > 12 * 12) continue;
			}
			if (showDetect) {
				AABB box = s.box().inflate(s.range());
				int stroke = s.panic() ? 0xC0FF5A5A : 0xC040C8FF;
				int fill = s.panic() ? 0x10FF5A5A : 0x1040C8FF;
				Gizmos.cuboid(box, GizmoStyle.strokeAndFill(stroke, 2.0f, fill));
			}
			if (showSpawn) {
				// SpawnUtil: villager block position, x/z +-8 (17 x 17 columns), y +-6
				AABB sp = new AABB(s.bx() - 8, s.by() - 6, s.bz() - 8, s.bx() + 9, s.by() + 7, s.bz() + 9);
				Gizmos.cuboid(sp, GizmoStyle.strokeAndFill(0xC0FFB020, 2.0f, 0x0CFFB020));
			}
			// small marker over the villager: red = panic, grey = calm; height of the bar = memory left
			double top = s.box().maxY + 0.3;
			int mc = s.panic() ? 0xFFFF5A5A : 0xFFB0B0B0;
			Gizmos.cuboid(new AABB(s.x() - 0.12, top, s.z() - 0.12, s.x() + 0.12, top + 0.24, s.z() + 0.12), GizmoStyle.strokeAndFill(mc, 1.0f, mc));
			if (s.ttl() > 0) {
				double h = 1.2 * s.ttl() / 600.0;
				Gizmos.cuboid(new AABB(s.x() - 0.05, top + 0.3, s.z() - 0.05, s.x() + 0.05, top + 0.3 + h, s.z() + 0.05),
						GizmoStyle.strokeAndFill(0xFF40C8FF, 1.0f, 0xFF40C8FF));
			}
		}
	}
}
