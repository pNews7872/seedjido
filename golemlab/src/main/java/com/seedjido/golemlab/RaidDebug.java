package com.seedjido.golemlab;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.seedjido.golemlab.mixin.BedGoalAccessor;
import com.seedjido.golemlab.mixin.MobAccessor;

import net.minecraft.core.BlockPos;
import net.minecraft.core.GlobalPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.Goal;
import net.minecraft.world.entity.ai.goal.WrappedGoal;
import net.minecraft.world.entity.ai.memory.MemoryModuleType;
import net.minecraft.world.entity.ai.village.poi.PoiManager;
import net.minecraft.world.entity.ai.village.poi.PoiRecord;
import net.minecraft.world.entity.ai.village.poi.PoiTypes;
import net.minecraft.world.entity.animal.golem.IronGolem;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.raid.Raider;
import net.minecraft.world.level.pathfinder.Path;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/** Collects what each raider and villager near the player is doing, for the head-top display. Server thread. */
public final class RaidDebug {
	private RaidDebug() {}

	// display switches (client writes)
	public static volatile boolean showRaiders = true, showVillagers = true, showRanges = false;
	public static volatile boolean lineGoal = true, lineTarget = true, lineVillager = true, lineHealth = true, lineVillage = true, linePath = true;
	public static volatile boolean actionBar = true;

	public record Line(String text, int color) {}
	public record MobInfo(int id, List<Line> lines, double x, double y, double z, float range, boolean villagerInRange,
			BlockPos bed, Vec3 navTarget, boolean navReach, Vec3 targetPos) {}
	public record VilInfo(int id, List<Line> lines, double x, double y, double z, BlockPos job, BlockPos home) {}

	public static volatile List<MobInfo> mobs = List.of();
	public static volatile List<VilInfo> villagers = List.of();
	public static volatile List<BlockPos> bedsInReach = List.of();

	private static long lastCollect = 0;

	static final int WHITE = 0xFFFFFFFF, GREY = 0xFFB0B0B0, RED = 0xFFFF6060, GREEN = 0xFF70FF70, YELLOW = 0xFFFFE040, CYAN = 0xFF40E0FF;

	static String goalName(Goal g) {
		String n = g.getClass().getSimpleName();
		return switch (n) {
			case "RaiderMoveThroughVillageGoal" -> "침대로";
			case "PathfindToRaidGoal" -> "레이드 중심으로";
			case "RangedCrossbowAttackGoal", "MeleeAttackGoal", "RangedAttackGoal", "RavagerMeleeAttackGoal", "VindicatorMeleeAttackGoal" -> "공격";
			case "HoldGroundAttackGoal" -> "제자리 공격";
			case "VindicatorJohnnyAttackGoal" -> "조니 공격";
			case "RandomStrollGoal", "WaterAvoidingRandomStrollGoal" -> "배회";
			case "ObtainRaidLeaderBannerGoal" -> "깃발 줍기";
			case "RaiderCelebration" -> "축하";
			case "FloatGoal" -> "헤엄";
			case "AvoidEntityGoal" -> "피하기";
			case "VindicatorBreakDoorGoal", "RaiderOpenDoorGoal" -> "문";
			case "EvokerCastingSpellGoal" -> "주문 시전";
			case "EvokerSummonSpellGoal" -> "벡스 소환";
			case "EvokerAttackSpellGoal" -> "송곳니";
			case "EvokerWololoSpellGoal" -> "양 색 바꾸기";
			case "LookAtPlayerGoal", "RandomLookAroundGoal" -> null; // looking only
			default -> n;
		};
	}

	static String who(LivingEntity e) {
		if (e instanceof Player) return "플레이어";
		if (e instanceof Villager) return "주민";
		if (e instanceof IronGolem) return "철 골렘";
		return e.getType().getDescription().getString();
	}

	private static String pos(BlockPos p) { return p.getX() + ", " + p.getY() + ", " + p.getZ(); }

	public static void tick(ServerLevel level, ServerPlayer p) {
		boolean any = showRaiders || showVillagers || showRanges;
		if (!any) {
			if (!mobs.isEmpty() || !villagers.isEmpty()) { mobs = List.of(); villagers = List.of(); bedsInReach = List.of(); }
			return;
		}
		long now = System.nanoTime();
		if (now - lastCollect < 100_000_000L) return; // about 10 times a real second, even while fast-forwarding
		lastCollect = now;

		AABB area = new AABB(p.blockPosition()).inflate(96);
		List<Raider> raiders = level.getEntitiesOfClass(Raider.class, area);
		List<Villager> vills = level.getEntitiesOfClass(Villager.class, area.inflate(32));

		List<MobInfo> out = new ArrayList<>();
		for (Raider r : raiders) {
			List<Line> lines = new ArrayList<>();
			float range = (float) r.getAttributeValue(Attributes.FOLLOW_RANGE);
			// nearest villager
			Villager nv = null;
			double nd = Double.MAX_VALUE;
			for (Villager v : vills) {
				double d = v.distanceTo(r);
				if (d < nd) { nd = d; nv = v; }
			}
			boolean inRange = nv != null && nd <= range;

			lines.add(new Line(r.getType().getDescription().getString(), WHITE));
			if (lineHealth) lines.add(new Line(String.format("체력 %.1f / %.0f", r.getHealth(), r.getMaxHealth()), r.getHealth() <= 1.0f ? GREEN : WHITE));

			BlockPos bed = null;
			if (lineGoal) {
				StringBuilder sb = new StringBuilder();
				for (WrappedGoal wg : ((MobAccessor) r).golemlab$goals().getAvailableGoals()) {
					if (!wg.isRunning()) continue;
					Goal g = wg.getGoal();
					if (g instanceof BedGoalAccessor a) bed = a.golemlab$bed();
					String n = goalName(g);
					if (n == null) continue;
					if (sb.length() > 0) sb.append(", ");
					sb.append(n);
				}
				lines.add(new Line("목표: " + (sb.length() == 0 ? "없음" : sb), sb.length() == 0 ? GREY : YELLOW));
			} else {
				for (WrappedGoal wg : ((MobAccessor) r).golemlab$goals().getAvailableGoals())
					if (wg.isRunning() && wg.getGoal() instanceof BedGoalAccessor a) bed = a.golemlab$bed();
			}

			LivingEntity t = r.getTarget();
			if (lineTarget) {
				lines.add(t == null ? new Line("대상: 없음", GREY)
						: new Line(String.format("대상: %s %.1f칸", who(t), t.distanceTo(r)), RED));
			}
			if (lineVillager) {
				lines.add(nv == null ? new Line("주민 없음", GREY)
						: new Line(String.format("주민 %.1f칸 / 추적 범위 %.0f", nd, range), inRange ? RED : GREEN));
			}
			if (lineVillage) {
				boolean in = level.isVillage(r.blockPosition());
				lines.add(new Line(in ? "마을 범위 안" : "마을 범위 밖", in ? CYAN : GREY));
			}

			Vec3 navTarget = null;
			boolean reach = false;
			Path path = r.getNavigation().getPath();
			if (path != null && !r.getNavigation().isDone()) {
				BlockPos tp = path.getTarget();
				navTarget = Vec3.atBottomCenterOf(tp);
				reach = path.canReach();
			}
			if (linePath) {
				if (navTarget == null) lines.add(new Line("길: 이동 없음", GREY));
				else lines.add(new Line("길: " + pos(path.getTarget()) + (reach ? " (도달 가능)" : " (도달 불가)"), reach ? GREEN : RED));
				if (bed != null) lines.add(new Line("고른 침대: " + pos(bed), YELLOW));
			}

			out.add(new MobInfo(r.getId(), lines, r.getX(), r.getY(), r.getZ(), range, inRange, bed, navTarget, reach,
					t == null ? null : t.position()));
		}
		mobs = out;

		// villagers: what they hold, how many raiders aim at them
		List<VilInfo> vout = new ArrayList<>();
		if (showVillagers) {
			for (Villager v : vills) {
				if (v.distanceTo(p) > 96) continue;
				List<Line> lines = new ArrayList<>();
				Optional<GlobalPos> job = v.getBrain().getMemory(MemoryModuleType.JOB_SITE);
				Optional<GlobalPos> home = v.getBrain().getMemory(MemoryModuleType.HOME);
				BlockPos jp = job.map(GlobalPos::pos).orElse(null), hp = home.map(GlobalPos::pos).orElse(null);
				lines.add(new Line("주민", WHITE));
				lines.add(jp == null ? new Line("직업 블록: 없음", GREY)
						: new Line(String.format("직업 블록 %s (%.1f칸)", pos(jp), Math.sqrt(jp.distToCenterSqr(v.position()))), GREEN));
				lines.add(hp == null ? new Line("침대: 없음", GREY)
						: new Line(String.format("침대 %s (%.1f칸)", pos(hp), Math.sqrt(hp.distToCenterSqr(v.position()))), GREEN));
				int aiming = 0, inRange = 0;
				for (Raider r : raiders) {
					if (r.getTarget() == v) aiming++;
					if (v.distanceTo(r) <= r.getAttributeValue(Attributes.FOLLOW_RANGE)) inRange++;
				}
				lines.add(new Line("노리는 습격자 " + aiming + " · 추적 범위 안 습격자 " + inRange, aiming > 0 ? RED : GREY));
				vout.add(new VilInfo(v.getId(), lines, v.getX(), v.getY(), v.getZ(), jp, hp));
			}
		}
		villagers = vout;

		// beds raiders could pick (any bed within 48 of some raider)
		if (showRanges && !raiders.isEmpty()) {
			PoiManager poi = level.getPoiManager();
			List<BlockPos> beds = poi.getInRange(h -> h.is(PoiTypes.HOME), p.blockPosition(), 128, PoiManager.Occupancy.ANY).map(PoiRecord::getPos).toList();
			List<BlockPos> reachable = new ArrayList<>();
			for (BlockPos b : beds) {
				for (Raider r : raiders) {
					if (b.distToCenterSqr(r.position()) <= 48 * 48) { reachable.add(b); break; }
				}
			}
			bedsInReach = reachable;
		} else {
			bedsInReach = List.of();
		}
	}
}
