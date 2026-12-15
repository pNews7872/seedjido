package com.seedjido.golemlab.client;

import com.seedjido.golemlab.RaidDebug;
import com.seedjido.golemlab.RaidLab;

import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.entity.Entity;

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
		emitDebug();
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

	static final float TEXT_SCALE = 0.32f; // same as the game's own brain debug text

	/** Head-top text for raiders and villagers, range circles, lines to targets, beds and path ends. */
	static void emitDebug() {
		ClientLevel cl = Minecraft.getInstance().level;
		if (cl == null) return;
		boolean raiders = RaidDebug.showRaiders, vills = RaidDebug.showVillagers, ranges = RaidDebug.showRanges;
		if (raiders || ranges) {
			for (RaidDebug.MobInfo m : RaidDebug.mobs) {
				Entity e = cl.getEntity(m.id());
				Vec3 at = e != null ? e.position() : new Vec3(m.x(), m.y(), m.z());
				if (raiders && e != null) {
					var lines = m.lines();
					int n = lines.size();
					for (int i = 0; i < n; i++) {
						// line 0 is drawn lowest, so feed the list bottom-up to keep the name on top
						RaidDebug.Line l = lines.get(n - 1 - i);
						Gizmos.billboardTextOverMob(e, i, l.text(), l.color(), TEXT_SCALE);
					}
				}
				if (raiders) {
					Vec3 eye = at.add(0, 1.2, 0);
					if (m.targetPos() != null) Gizmos.line(eye, m.targetPos().add(0, 1.0, 0), 0xFFFF5050, 2.0f);
					if (m.navTarget() != null) Gizmos.line(at.add(0, 0.1, 0), m.navTarget().add(0, 0.1, 0), m.navReach() ? 0xFF60FF60 : 0xFFFF6060, 2.0f);
					if (m.bed() != null) {
						Gizmos.line(eye, Vec3.atCenterOf(m.bed()), 0xFFFFE040, 1.5f);
						Gizmos.cuboid(new AABB(m.bed()).inflate(0.05), GizmoStyle.stroke(0xFFFFE040, 2.0f));
					}
				}
				if (ranges) {
					Gizmos.circle(at.add(0, 0.05, 0), m.range(), GizmoStyle.stroke(m.villagerInRange() ? 0xC0FF5050 : 0xC060FF60, 1.5f));
				}
			}
		}
		if (ranges) {
			for (BlockPos b : RaidDebug.bedsInReach)
				Gizmos.cuboid(new AABB(b).inflate(0.1), GizmoStyle.strokeAndFill(0xFFFFE040, 2.0f, 0x30FFE040));
		}
		if (vills) {
			for (RaidDebug.VilInfo v : RaidDebug.villagers) {
				Entity e = cl.getEntity(v.id());
				if (e == null) continue;
				var lines = v.lines();
				int n = lines.size();
				for (int i = 0; i < n; i++) {
					RaidDebug.Line l = lines.get(n - 1 - i);
					Gizmos.billboardTextOverMob(e, i, l.text(), l.color(), TEXT_SCALE);
				}
				Vec3 at = e.position().add(0, 1.0, 0);
				if (v.job() != null) Gizmos.line(at, Vec3.atCenterOf(v.job()), 0xFF60FF60, 1.5f);
				if (v.home() != null) Gizmos.line(at, Vec3.atCenterOf(v.home()), 0xFF60C0FF, 1.5f);
			}
		}
	}
}
