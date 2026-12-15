package com.seedjido.golemlab.client;

import com.seedjido.golemlab.RaidLab;

import net.minecraft.core.BlockPos;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.Gizmos;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/** Draws the raid scan: center, village sections, POIs, judged spawn columns and real wave positions. */
public final class RaidOverlay {
	private RaidOverlay() {}

	static int color(char r) {
		return switch (r) {
			case 'O' -> 0x9040FF40;  // green: ok
			case 'P' -> 0x90FF4040;  // red: floor or space not ok
			case 'V' -> 0x608080FF;  // blue-grey: inside village before 7 s
			case 'H' -> 0x90FFA020;  // orange: height
			default -> 0x90C040FF;   // purple: chunks / ticking
		};
	}

	public static void emit(double camX, double camY, double camZ) {
		if (!RaidLab.show) return;
		BlockPos c = RaidLab.center;
		int only = RaidLab.showSecond;

		for (RaidLab.Cell e : RaidLab.cells) {
			if (only >= 0 && e.s() != only) continue;
			double dx = e.x() + 0.5 - camX, dz = e.z() + 0.5 - camZ;
			if (dx * dx + dz * dz > 200 * 200) continue;
			Gizmos.cuboid(new AABB(e.x() + 0.1, e.y() + 0.02, e.z() + 0.1, e.x() + 0.9, e.y() + 0.12, e.z() + 0.9), GizmoStyle.fill(color(e.r())));
		}
		for (RaidLab.Sec s : RaidLab.sections) {
			int col = s.dist() == 0 ? 0x9020E0E0 : 0x402080FF;
			Gizmos.cuboid(new AABB(s.x(), s.y(), s.z(), s.x() + 16, s.y() + 16, s.z() + 16), GizmoStyle.stroke(col, s.dist() == 0 ? 2.0f : 1.0f));
		}
		for (BlockPos p : RaidLab.poisOccupied)
			Gizmos.cuboid(new AABB(p).inflate(0.05), GizmoStyle.strokeAndFill(0xFFFF40FF, 2.0f, 0x40FF40FF));
		for (BlockPos p : RaidLab.poisFree)
			Gizmos.cuboid(new AABB(p).inflate(0.05), GizmoStyle.stroke(0xA0FFFFFF, 1.0f));
		if (c != null) {
			Gizmos.cuboid(new AABB(c.getX() + 0.3, c.getY(), c.getZ() + 0.3, c.getX() + 0.7, c.getY() + 40, c.getZ() + 0.7), GizmoStyle.strokeAndFill(0xFFFFE040, 2.0f, 0x80FFE040));
			Gizmos.billboardTextOverBlock("레이드 중심", c.above(41), 0, 0xFFFFE040, 1.0f);
		}
		for (RaidLab.Hit h : RaidLab.hits) {
			if (h.wave()) {
				Gizmos.cuboid(new AABB(h.x() + 0.2, h.y(), h.z() + 0.2, h.x() + 0.8, h.y() + 25, h.z() + 0.8), GizmoStyle.strokeAndFill(0xFFFFFFFF, 2.0f, 0xA0FFFFFF));
			} else {
				Gizmos.cuboid(new AABB(h.x(), h.y(), h.z(), h.x() + 1, h.y() + 3, h.z() + 1), GizmoStyle.stroke(0xFF40FFFF, 2.0f));
			}
		}
		if (c != null && only >= 0) {
			float r = 32.0f * (0.22f * only - 0.24f);
			if (r > 0.5f) Gizmos.circle(new Vec3(c.getX() + 0.5, c.getY() + 0.5, c.getZ() + 0.5), r, GizmoStyle.stroke(0xFFFFE040, 2.0f));
		}
	}
}
