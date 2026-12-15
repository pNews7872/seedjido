package com.seedjido.golemlab;

import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.ExperienceOrb;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.raid.Raid;
import net.minecraft.world.entity.raid.Raider;
import net.minecraft.world.item.ItemStack;

/**
 * Raid farm measurement: one row per raid, per wave, per raider, plus drop totals.
 * Times are game ticks, so fast-forwarding does not change them.
 */
public final class RaidStats {
	private RaidStats() {}

	static final class Rec {
		UUID uuid; int id; int run; int wave; String type; boolean captain; String vehicle;
		long spawnGt; BlockPos spawnPos;
		long deathGt = -1; String cause = ""; boolean byPlayer; int xp; String endPos = "";
		boolean inWater; String gone = ""; boolean inFall, pendingWrite, autoKill;
		final List<String> falls = new ArrayList<>();
		float fallHpBefore; double fallDist; float fallMult; String fallSrc;
		final Map<String, Integer> drops = new TreeMap<>();
		Entity entity;
	}

	static final class RaidRec {
		int run; int raidId; int omen; String difficulty;
		long omenGt, createdGt = -1, endGt = -1, removedGt = -1; String status = "";
		final List<long[]> waves = new ArrayList<>(); // wave, spawnGt, count, clearGt
		int raiders, playerKills, otherDeaths, vanished, inWater, leftAlive;
		final Map<String, Integer> drops = new TreeMap<>();
		int xp;
	}

	private static final Map<UUID, Rec> live = new LinkedHashMap<>();
	private static Rec dyingRec;
	private static RaidRec cur;
	private static int run = 0;
	private static Csv raidsCsv, wavesCsv, raidersCsv;
	private static final Map<String, Integer> totalDrops = new TreeMap<>();
	private static long totalTicks, totalXp;
	private static int totalRaids, totalRaiders, totalPlayerKills, totalOther, totalVanished, totalWater, totalLeft, totalFailedRaids;
	public static volatile List<String> summary = List.of();

	private static Path dir() throws IOException { return RaidLab.folderPublic(); }

	private static void open() {
		if (raidsCsv != null) return;
		try {
			Path d = dir();
			raidsCsv = new Csv(d, "farm_raids.csv", "run,raid_id,difficulty,omen_level,status,omen_gt,raid_created_gt,end_gt,removed_gt,"
					+ "total_seconds,omen_to_created_s,created_to_end_s,celebration_s,waves,raiders,player_kills,other_deaths,vanished,fell_in_water,left_alive,xp,drops");
			wavesCsv = new Csv(d, "farm_waves.csv", "run,wave,spawn_gt,raiders,clear_gt,clear_seconds,next_wait_from_prev_clear_s");
			raidersCsv = new Csv(d, "farm_raiders.csv", "run,wave,type,captain,riding,spawn_gt,spawn_x,spawn_y,spawn_z,falls,death_gt,"
					+ "alive_seconds,cause,by_player,xp,end_pos,fell_in_water,gone,drops");
		} catch (IOException e) {
			RaidLab.message = "기록 파일을 못 만들었어요: " + e.getMessage();
		}
	}

	public static void serverStopping() {
		if (raidsCsv != null) { raidsCsv.close(); wavesCsv.close(); raidersCsv.close(); }
		raidsCsv = wavesCsv = raidersCsv = null;
		live.clear(); cur = null; dyingRec = null;
	}

	public static void resetTotals() {
		totalDrops.clear();
		totalTicks = totalXp = 0;
		totalRaids = totalRaiders = totalPlayerKills = totalOther = totalVanished = totalWater = totalLeft = totalFailedRaids = 0;
		run = 0;
		summary = List.of();
	}

	// ---------- raid lifecycle (called from RaidLab every tick) ----------
	static void omenApplied(ServerLevel level, int omen) {
		open();
		finishRaid(level, "다음 레이드 시작 전 정리");
		cur = new RaidRec();
		cur.run = ++run;
		cur.omen = omen;
		cur.omenGt = level.getGameTime();
		cur.difficulty = level.getDifficulty().getSerializedName();
	}

	static void raidSeen(ServerLevel level, Raid raid) {
		if (cur == null) { open(); cur = new RaidRec(); cur.run = ++run; cur.omenGt = level.getGameTime(); cur.difficulty = level.getDifficulty().getSerializedName(); }
		if (cur.createdGt < 0) { cur.createdGt = level.getGameTime(); cur.raidId = System.identityHashCode(raid); cur.omen = raid.getRaidOmenLevel(); }
		if (cur.endGt < 0 && raid.isOver()) {
			cur.endGt = level.getGameTime();
			cur.status = raid.isVictory() ? "승리" : raid.isLoss() ? "패배" : raid.isStopped() ? "중지" : "끝";
		}
	}

	/** Stopped from the screen: close the record now. */
	static void stoppedByUser(ServerLevel level) {
		if (cur == null) return;
		cur.status = "수동 중지";
		cur.removedGt = level.getGameTime();
		finishRaid(level, null);
	}

	static String currentStatus() { return cur == null ? "" : cur.status; }

	/** The raid is gone from the world. */
	static void raidRemoved(ServerLevel level) {
		if (cur == null) return;
		if (cur.removedGt < 0) cur.removedGt = level.getGameTime();
		if (cur.status.isEmpty()) cur.status = cur.createdGt < 0 ? "레이드 안 생김" : "사라짐(중지/시간 초과)";
		finishRaid(level, null);
	}

	/** Wave clear times: when the last raider of the newest wave is gone. Called every tick. */
	static void tick(ServerLevel level, Raid raid) {
		long gt = level.getGameTime();
		// raiders that disappeared without dying, and water contact
		for (Rec r : new ArrayList<>(live.values())) {
			Entity e = r.entity;
			if (e == null) continue;
			if (e.isInWater()) r.inWater = true;
			if (e.isRemoved() && r.deathGt < 0) {
				var reason = e.getRemovalReason();
				r.gone = reason == null ? "removed" : reason.name();
				r.endPos = pos(e.blockPosition());
				writeRaider(level, r, gt);
			}
		}
		if (cur != null && raid != null && !cur.waves.isEmpty()) {
			long[] w = cur.waves.get(cur.waves.size() - 1);
			if (w[3] < 0 && raid.getTotalRaidersAlive() == 0) w[3] = gt;
		}
	}

	// ---------- hooks ----------
	public static void waveSpawned(Raid raid, ServerLevel level, int wave, BlockPos pos) {
		open();
		if (cur == null) raidSeen(level, raid);
		long gt = level.getGameTime();
		int n = 0;
		for (Raider r : raid.getAllRaiders()) {
			if (r.getWave() != wave || live.containsKey(r.getUUID())) continue;
			Rec rec = new Rec();
			rec.uuid = r.getUUID(); rec.id = r.getId(); rec.run = cur.run; rec.wave = wave;
			rec.type = r.getType().getDescription().getString();
			rec.captain = r.isPatrolLeader();
			rec.vehicle = r.getVehicle() == null ? "" : r.getVehicle().getType().getDescription().getString();
			rec.spawnGt = gt; rec.spawnPos = r.blockPosition(); rec.entity = r;
			live.put(rec.uuid, rec);
			n++;
		}
		cur.waves.add(new long[] {wave, gt, n, -1});
		cur.raiders += n;
	}

	public static void dying(Raider r, DamageSource src) {
		Rec rec = live.get(r.getUUID());
		if (rec == null) return;
		dyingRec = rec;
		rec.deathGt = r.level().getGameTime();
		rec.cause = rec.autoKill ? "자동 처치(플레이어 공격)" : causeName(src);
		rec.byPlayer = src.getEntity() instanceof Player;
		rec.endPos = pos(r.blockPosition());
	}

	public static void died(Raider r) {
		Rec rec = dyingRec;
		dyingRec = null;
		if (rec == null || !(r.level() instanceof ServerLevel sl)) return;
		if (rec.xp > 0) rec.byPlayer = true; // experience only drops for player (or tamed wolf) kills
		if (rec.inFall) rec.pendingWrite = true; // died from this fall: write once the fall is recorded
		else writeRaider(sl, rec, sl.getGameTime());
	}

	public static void entityAdded(Entity e) {
		Rec rec = dyingRec;
		if (rec == null) return;
		if (e instanceof ItemEntity it) {
			ItemStack st = it.getItem();
			String name = st.getHoverName().getString();
			rec.drops.merge(name, st.getCount(), Integer::sum);
		} else if (e instanceof ExperienceOrb orb) {
			rec.xp += orb.getValue();
		}
	}

	public static void fallStart(Raider r, double dist, float mult, DamageSource src) {
		Rec rec = live.get(r.getUUID());
		if (rec == null) return;
		rec.fallHpBefore = r.getHealth();
		rec.fallDist = dist;
		rec.fallMult = mult;
		rec.fallSrc = causeName(src);
		rec.inFall = true;
	}

	public static void fallEnd(Raider r) {
		Rec rec = live.get(r.getUUID());
		if (rec == null || rec.fallSrc == null) return;
		float after = Math.max(0f, r.getHealth());
		if (rec.fallDist >= 1.0) {
			rec.falls.add(String.format(java.util.Locale.ROOT, "%.2f칸%s 체력 %.1f→%.1f (피해 %.1f)",
					rec.fallDist, rec.fallMult != 1.0f ? " x" + rec.fallMult + "(" + rec.fallSrc + ")" : "",
					rec.fallHpBefore, after, rec.fallHpBefore - after));
		}
		rec.fallSrc = null;
		rec.inFall = false;
		// survived a real drop: finish it like the player would
		if (RaidLab.autoFinish && r.isAlive() && rec.fallHpBefore - after >= RaidLab.AUTO_FINISH_DAMAGE) {
			rec.autoKill = true;
			RaidLab.queueKill(r);
		}
		if (rec.pendingWrite && r.level() instanceof ServerLevel sl) writeRaider(sl, rec, sl.getGameTime());
	}

	// ---------- writing ----------
	private static void writeRaider(ServerLevel level, Rec r, long gt) {
		live.remove(r.uuid);
		r.entity = null;
		if (raidersCsv == null) return;
		String drops = dropString(r.drops);
		raidersCsv.row(r.run, r.wave, r.type, r.captain, r.vehicle, r.spawnGt, r.spawnPos.getX(), r.spawnPos.getY(), r.spawnPos.getZ(),
				String.join(" / ", r.falls), r.deathGt < 0 ? null : r.deathGt, (double) ((r.deathGt < 0 ? gt : r.deathGt) - r.spawnGt) / 20.0,
				r.deathGt < 0 ? "" : r.cause, r.deathGt < 0 ? null : r.byPlayer, r.xp, r.endPos, r.inWater, r.gone, drops);
		raidersCsv.flush();
		if (cur != null && r.run == cur.run) {
			if (r.deathGt >= 0) { if (r.byPlayer) cur.playerKills++; else cur.otherDeaths++; }
			else cur.vanished++;
			if (r.inWater) cur.inWater++;
			r.drops.forEach((k, v) -> cur.drops.merge(k, v, Integer::sum));
			cur.xp += r.xp;
		}
	}

	private static void finishRaid(ServerLevel level, String note) {
		if (cur == null || raidsCsv == null) { cur = null; return; }
		long gt = level.getGameTime();
		// anything still alive when the raid is done
		for (Rec r : new ArrayList<>(live.values())) {
			if (r.run != cur.run) continue;
			r.gone = "레이드 끝까지 생존";
			if (r.entity != null) r.endPos = pos(r.entity.blockPosition());
			cur.leftAlive++;
			writeRaider(level, r, gt);
		}
		long end = cur.removedGt >= 0 ? cur.removedGt : gt;
		double total = (end - cur.omenGt) / 20.0;
		raidsCsv.row(cur.run, cur.raidId, cur.difficulty, cur.omen, note == null ? cur.status : cur.status + " (" + note + ")",
				cur.omenGt, cur.createdGt < 0 ? null : cur.createdGt, cur.endGt < 0 ? null : cur.endGt, end, total,
				cur.createdGt < 0 ? null : (cur.createdGt - cur.omenGt) / 20.0,
				cur.createdGt < 0 || cur.endGt < 0 ? null : (cur.endGt - cur.createdGt) / 20.0,
				cur.endGt < 0 ? null : (end - cur.endGt) / 20.0,
				cur.waves.size(), cur.raiders, cur.playerKills, cur.otherDeaths, cur.vanished, cur.inWater, cur.leftAlive, cur.xp, dropString(cur.drops));
		raidsCsv.flush();
		long prevClear = -1;
		for (long[] w : cur.waves) {
			wavesCsv.row(cur.run, w[0], w[1], w[2], w[3] < 0 ? null : w[3], w[3] < 0 ? null : (w[3] - w[1]) / 20.0,
					prevClear < 0 ? null : (w[1] - prevClear) / 20.0);
			prevClear = w[3];
		}
		wavesCsv.flush();

		totalRaids++;
		if (!"승리".equals(cur.status)) totalFailedRaids++;
		totalTicks += end - cur.omenGt;
		totalRaiders += cur.raiders; totalPlayerKills += cur.playerKills; totalOther += cur.otherDeaths;
		totalVanished += cur.vanished; totalWater += cur.inWater; totalLeft += cur.leftAlive; totalXp += cur.xp;
		cur.drops.forEach((k, v) -> totalDrops.merge(k, v, Integer::sum));
		writeSummary();
		cur = null;
	}

	private static void writeSummary() {
		double hours = totalTicks / 72000.0;
		List<String> l = new ArrayList<>();
		l.add(String.format("레이드 %d회 (승리 아님 %d) · 평균 %.1f초 · 게임 시간 %.2f시간", totalRaids, totalFailedRaids,
				totalRaids == 0 ? 0 : totalTicks / 20.0 / totalRaids, hours));
		l.add(String.format("습격자 %d · 플레이어 처치 %d · 다른 원인 사망 %d · 사라짐 %d · 끝까지 생존 %d · 물에 빠짐 %d",
				totalRaiders, totalPlayerKills, totalOther, totalVanished, totalLeft, totalWater));
		if (hours > 0) {
			l.add(String.format("시간당 경험치 %.0f", totalXp / hours));
			List<Map.Entry<String, Integer>> top = new ArrayList<>(totalDrops.entrySet());
			top.sort((a, b) -> b.getValue() - a.getValue());
			StringBuilder sb = new StringBuilder("시간당: ");
			int k = 0;
			for (var e : top) {
				if (k > 0) sb.append(", ");
				sb.append(e.getKey()).append(' ').append(String.format("%.0f", e.getValue() / hours));
				if (++k == 6) break;
			}
			if (k > 0) l.add(sb.toString());
		}
		summary = l;
		try {
			Csv s = new Csv(dir(), "farm_drops_summary.csv", "item,total,per_raid,per_hour");
			for (var e : totalDrops.entrySet())
				s.row(e.getKey(), e.getValue(), totalRaids == 0 ? null : e.getValue() / (double) totalRaids, hours == 0 ? null : e.getValue() / hours);
			s.row("경험치", totalXp, totalRaids == 0 ? null : totalXp / (double) totalRaids, hours == 0 ? null : totalXp / hours);
			s.close();
		} catch (IOException ignored) {}
	}

	// ---------- small helpers ----------
	private static String pos(BlockPos p) { return p.getX() + " " + p.getY() + " " + p.getZ(); }

	private static String dropString(Map<String, Integer> m) {
		StringBuilder sb = new StringBuilder();
		m.forEach((k, v) -> { if (sb.length() > 0) sb.append(" / "); sb.append(k).append(' ').append(v); });
		return sb.toString();
	}

	static String causeName(DamageSource s) {
		String id = s.getMsgId();
		String ko = switch (id) {
			case "fall" -> "낙하";
			case "stalagmite" -> "점적석";
			case "lava" -> "용암";
			case "inFire", "onFire", "campfire" -> "불";
			case "hotFloor" -> "마그마";
			case "drown" -> "익사";
			case "inWall" -> "끼임(질식)";
			case "cramming" -> "밀집";
			case "player" -> "플레이어";
			case "mob" -> "몹";
			case "arrow" -> "화살";
			case "magic", "indirectMagic" -> "마법";
			case "outOfWorld" -> "공허";
			case "cactus" -> "선인장";
			case "sweetBerryBush" -> "열매 덤불";
			case "anvil" -> "모루";
			case "fallingStalactite" -> "떨어지는 종유석";
			default -> id;
		};
		Entity by = s.getEntity();
		return by instanceof Player ? ko + "(플레이어)" : ko;
	}
}
