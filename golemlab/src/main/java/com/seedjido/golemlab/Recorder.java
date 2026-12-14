package com.seedjido.golemlab;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.Brain;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.memory.MemoryModuleType;
import net.minecraft.world.entity.animal.golem.IronGolem;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.schedule.Activity;
import net.minecraft.world.phys.AABB;

/**
 * Everything runs on the server thread. The client screen only flips the volatile flags
 * and asks the server thread (server.execute) to start or stop.
 */
public final class Recorder {
	private Recorder() {}

	// ---------- settings shared with the client (same JVM in singleplayer) ----------
	public static volatile boolean wantSnapshots = false; // overlay on -> keep villager snapshots fresh
	public static volatile int golemPosInterval = 0;      // 0 = off, else every N ticks

	// ---------- live status for the screen ----------
	public static volatile boolean recording = false;
	public static volatile String sessionName = "";
	public static volatile long startGt = -1, lastGt = -1;
	public static volatile int spawnCount = 0, attemptCount = 0, failCount = 0;
	public static volatile int[] intervalHist = new int[4]; // 600, 700, 800, other
	public static volatile int groupCount = 0;

	// automatic run: raise tick rate, record for a fixed number of game ticks, then back to 20
	public static volatile boolean autoActive = false;
	public static volatile long autoTicks = 0;
	public static volatile int autoRate = 20;
	public static volatile double actualTps = 0;
	private static long tpsWallStart = 0, tpsGtStart = 0;

	/** Snapshot of one villager for the overlay. */
	public record VSnap(int vid, double x, double y, double z, AABB box, double range, boolean panic, long ttl, int bx, int by, int bz) {}
	public static volatile List<VSnap> snapshots = List.of();

	// ---------- session state ----------
	private static Path dir;
	private static Csv villagersCsv, boundaryCsv, attemptsCsv, spawnsCsv, memoryCsv, sensorCsv, panicCsv, sleepCsv, golemsCsv, golemPosCsv;
	private static final Map<UUID, Integer> vids = new HashMap<>();
	private static final Map<UUID, Integer> gids = new HashMap<>();
	private static final Map<Integer, Boolean> lastPanic = new HashMap<>();
	private static final Map<String, Long> groupLastSpawn = new HashMap<>();
	private static final Map<Villager, long[]> pre = new IdentityHashMap<>(); // ttl, panic, order
	private static final List<TrackedGolem> golems = new ArrayList<>();
	private static final List<VSnap> building = new ArrayList<>();
	private static int order;

	private static final class TrackedGolem {
		final IronGolem e; final int gid; final long born; boolean inRange = true; boolean leftLogged = false;
		TrackedGolem(IronGolem e, int gid, long born) { this.e = e; this.gid = gid; this.born = born; }
	}

	// attempt context (spawnGolemIfNeeded is not re-entrant)
	private static Villager attemptV;
	private static long attemptGt;
	private static int attemptMin, attemptOrder, attemptTries, attemptFound;
	private static boolean attemptPanic, attemptSelfWants, attemptSelfMemory, attemptSpawnCalled, attemptSuccess;
	private static long attemptSleptAge;
	private static List<Villager> attemptAll = List.of(), attemptWanting = List.of();
	private static IronGolem attemptGolem;
	private static boolean inSummonNotify;

	// ---------- start / stop ----------
	public static void start(ServerLevel any) {
		if (recording) return;
		try {
			sessionName = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss"));
			dir = FabricLoader.getInstance().getGameDir().resolve("golemlab").resolve(sessionName);
			Files.createDirectories(dir);
			villagersCsv = new Csv(dir, "villagers.csv", "vid,uuid,first_gt,x,y,z,follow_range");
			boundaryCsv = new Csv(dir, "boundary.csv", "gt,vid,order,ttl_before,ttl_after,panic_before,panic_after,has_hostile,hurt,sleeping,slept_age,x,y,z");
			attemptsCsv = new Csv(dir, "attempts.csv", "gt,vid,order,min_villagers,panic,self_wants,self_memory,slept_age,villagers_in_box,villagers_wanting,result,pos_tries,pos_found,golem_id,group");
			spawnsCsv = new Csv(dir, "spawns.csv", "gt,golem_id,x,y,z,summoner_vid,summoner_order,group,interval,notified_vids");
			memoryCsv = new Csv(dir, "memory.csv", "gt,vid,order,event,source,ttl_before");
			sensorCsv = new Csv(dir, "golem_sensor.csv", "gt,vid,golem_in_list,ttl_before");
			panicCsv = new Csv(dir, "panic.csv", "gt,vid,panic,has_hostile,hurt,x,y,z");
			sleepCsv = new Csv(dir, "sleep.csv", "gt,vid,event,x,y,z");
			golemsCsv = new Csv(dir, "golems.csv", "gt,golem_id,event,age,x,y,z,detail");
			golemPosCsv = new Csv(dir, "golem_pos.csv", "gt,golem_id,x,y,z,in_range");
			vids.clear(); gids.clear(); lastPanic.clear(); groupLastSpawn.clear(); pre.clear(); golems.clear();
			spawnCount = attemptCount = failCount = 0; intervalHist = new int[4]; groupCount = 0; autoTicks = 0;
			startGt = any.getGameTime(); lastGt = startGt;
			recording = true;
		} catch (IOException e) {
			recording = false;
			sessionName = "error: " + e.getMessage();
		}
	}

	/** Server thread. */
	public static void startAuto(net.minecraft.server.MinecraftServer server, int rate, long ticks) {
		if (recording) return;
		start(server.overworld());
		if (!recording) return;
		autoTicks = ticks; autoRate = rate; autoActive = true;
		server.tickRateManager().setTickRate(rate);
	}

	/** Server thread. Stops recording and, if it was an automatic run, puts the tick rate back to 20. */
	public static void stopAll(net.minecraft.server.MinecraftServer server) {
		boolean wasAuto = autoActive;
		autoActive = false;
		stop();
		if (wasAuto && server != null) server.tickRateManager().setTickRate(20);
	}

	public static void stop() {
		if (!recording) return;
		recording = false;
		for (Csv c : all()) if (c != null) c.close();
		try {
			long t = lastGt - startGt;
			String s = "session " + sessionName + "\nticks " + t + "\nspawns " + spawnCount
					+ "\nper_hour " + (t > 0 ? String.format(java.util.Locale.ROOT, "%.1f", spawnCount * 72000.0 / t) : "-")
					+ "\nintervals 600/700/800/other " + intervalHist[0] + "/" + intervalHist[1] + "/" + intervalHist[2] + "/" + intervalHist[3]
					+ "\nattempts " + attemptCount + " failed " + failCount
					+ "\nauto_tick_rate " + (autoTicks > 0 ? autoRate : 20) + "\n";
			Files.writeString(dir.resolve("summary.txt"), s);
		} catch (IOException ignored) {}
	}

	public static Path folder() { return dir; }

	private static Csv[] all() {
		return new Csv[]{villagersCsv, boundaryCsv, attemptsCsv, spawnsCsv, memoryCsv, sensorCsv, panicCsv, sleepCsv, golemsCsv, golemPosCsv};
	}

	// ---------- helpers ----------
	private static int vid(Villager v) {
		Integer id = vids.get(v.getUUID());
		if (id != null) return id;
		int n = vids.size() + 1;
		vids.put(v.getUUID(), n);
		villagersCsv.row(n, v.getUUID(), v.level().getGameTime(), v.getX(), v.getY(), v.getZ(), v.getAttributeValue(Attributes.FOLLOW_RANGE));
		return n;
	}

	private static long ttl(Brain<?> b) {
		if (!b.hasMemoryValue(MemoryModuleType.GOLEM_DETECTED_RECENTLY)) return -1;
		return b.getTimeUntilExpiry(MemoryModuleType.GOLEM_DETECTED_RECENTLY);
	}

	private static long sleptAge(Villager v, long gt) {
		Optional<Long> s = v.getBrain().getMemory(MemoryModuleType.LAST_SLEPT);
		return s.map(x -> gt - x).orElse(-1L);
	}

	private static String group(List<Villager> list) {
		return list.stream().map(Recorder::vid).sorted().map(String::valueOf).collect(Collectors.joining(";"));
	}

	// ---------- level tick ----------
	public static void levelTickStart(ServerLevel level) {
		order = 0;
		if (wantSnapshots || recording) building.clear();
	}

	public static void levelTickEnd(ServerLevel level) {
		long gt = level.getGameTime();
		if (wantSnapshots || recording) {
			if (!building.isEmpty() || level.dimension() == net.minecraft.world.level.Level.OVERWORLD) snapshots = List.copyOf(building);
		}
		if (level.dimension() == net.minecraft.world.level.Level.OVERWORLD) {
			long now = System.nanoTime();
			if (tpsWallStart == 0 || now - tpsWallStart > 1_000_000_000L) {
				if (tpsWallStart != 0) actualTps = (gt - tpsGtStart) * 1e9 / (now - tpsWallStart);
				tpsWallStart = now; tpsGtStart = gt;
			}
		}
		if (!recording) return;
		lastGt = gt;
		if (autoActive && gt - startGt >= autoTicks) {
			stopAll(level.getServer());
			return;
		}
		// golems: did they leave every villager's detection box?
		for (int i = golems.size() - 1; i >= 0; i--) {
			TrackedGolem g = golems.get(i);
			if (g.e.level() != level) continue;
			if (g.e.isRemoved()) {
				golemsCsv.row(gt, g.gid, "removed", gt - g.born, g.e.getX(), g.e.getY(), g.e.getZ(), g.e.getRemovalReason());
				golems.remove(i);
				continue;
			}
			AABB gb = g.e.getBoundingBox();
			boolean in = false;
			for (VSnap s : snapshots) if (s.box().inflate(s.range()).intersects(gb)) { in = true; break; }
			if (g.inRange && !in) golemsCsv.row(gt, g.gid, "left_range", gt - g.born, g.e.getX(), g.e.getY(), g.e.getZ(), g.leftLogged ? "again" : "first");
			if (!g.inRange && in) golemsCsv.row(gt, g.gid, "entered_range", gt - g.born, g.e.getX(), g.e.getY(), g.e.getZ(), "");
			if (g.inRange && !in) g.leftLogged = true;
			g.inRange = in;
			int iv = golemPosInterval;
			if (iv > 0 && (gt - g.born) % iv == 0) golemPosCsv.row(gt, g.gid, g.e.getX(), g.e.getY(), g.e.getZ(), in);
		}
		if (gt % 100 == 0) for (Csv c : all()) c.flush();
	}

	// ---------- villager tick (customServerAiStep, contains brain tick) ----------
	public static void villagerPre(Villager v, ServerLevel level) {
		int o = ++order;
		if (!recording && !wantSnapshots) return;
		Brain<Villager> b = v.getBrain();
		pre.put(v, new long[]{ttl(b), b.isActive(Activity.PANIC) ? 1 : 0, o});
	}

	public static void villagerPost(Villager v, ServerLevel level) {
		long[] p = pre.remove(v);
		if (p == null) return;
		Brain<Villager> b = v.getBrain();
		long t = ttl(b);
		boolean panic = b.isActive(Activity.PANIC);
		double range = v.getAttributeValue(Attributes.FOLLOW_RANGE);
		var bp = v.blockPosition();
		building.add(new VSnap(recording ? vid(v) : 0, v.getX(), v.getY(), v.getZ(), v.getBoundingBox(), range, panic, t, bp.getX(), bp.getY(), bp.getZ()));
		if (!recording) return;
		long gt = level.getGameTime();
		int id = vid(v);
		boolean hostile = b.hasMemoryValue(MemoryModuleType.NEAREST_HOSTILE);
		boolean hurt = b.hasMemoryValue(MemoryModuleType.HURT_BY);
		if (gt % 100 == 0) {
			boundaryCsv.row(gt, id, p[2], p[0], t, p[1] == 1, panic, hostile, hurt, v.isSleeping(), sleptAge(v, gt), v.getX(), v.getY(), v.getZ());
		}
		if (p[0] >= 0 && t < 0) memoryCsv.row(gt, id, p[2], "expire", "", p[0]);
		Boolean lp = lastPanic.get(id);
		if (lp == null || lp != panic) {
			panicCsv.row(gt, id, panic, hostile, hurt, v.getX(), v.getY(), v.getZ());
			lastPanic.put(id, panic);
		}
	}

	// ---------- summon attempt ----------
	public static void attemptBegin(Villager v, ServerLevel level, long gt, int min) {
		if (!recording) return;
		attemptV = v; attemptGt = gt; attemptMin = min;
		long[] p = pre.get(v);
		attemptOrder = p != null ? (int) p[2] : -1;
		Brain<Villager> b = v.getBrain();
		attemptPanic = b.isActive(Activity.PANIC);
		attemptSelfMemory = b.hasMemoryValue(MemoryModuleType.GOLEM_DETECTED_RECENTLY);
		attemptSelfWants = v.wantsToSpawnGolem(gt);
		attemptSleptAge = sleptAge(v, gt);
		attemptTries = attemptFound = 0;
		attemptSpawnCalled = attemptSuccess = false;
		attemptGolem = null;
		if (attemptSelfWants) {
			attemptAll = level.getEntitiesOfClass(Villager.class, v.getBoundingBox().inflate(10.0, 10.0, 10.0));
			attemptWanting = attemptAll.stream().filter(x -> x.wantsToSpawnGolem(gt)).limit(5).toList();
		} else {
			attemptAll = List.of(); attemptWanting = List.of();
		}
	}

	public static void spawnTryBegin() { attemptTries = 0; attemptFound = 0; }

	public static void spawnPosChecked(boolean found) {
		if (!recording) return;
		attemptTries++;
		if (found) attemptFound++;
	}

	public static void spawnTryEnd(Villager v, Optional<?> res) {
		if (!recording || v != attemptV) return;
		attemptSpawnCalled = true;
		if (res.isPresent() && res.get() instanceof IronGolem g) {
			attemptSuccess = true;
			attemptGolem = g;
			inSummonNotify = true; // the golemDetected calls that follow come from this summon
		}
	}

	public static void attemptEnd(Villager v) {
		inSummonNotify = false;
		if (!recording || v != attemptV) return;
		attemptV = null;
		attemptCount++;
		int id = vid(v);
		String grp = group(attemptWanting);
		String result;
		if (!attemptSelfWants) result = attemptSelfMemory ? "self_memory" : "self_not_slept";
		else if (!attemptSpawnCalled) result = "few_villagers";
		else result = attemptSuccess ? "success" : "no_spawn_position";
		if (!attemptSuccess && attemptSelfWants) failCount++;
		Integer gid = null;
		if (attemptSuccess) {
			gid = gids.size() + 1;
			gids.put(attemptGolem.getUUID(), gid);
			golems.add(new TrackedGolem(attemptGolem, gid, attemptGt));
			spawnCount++;
			Long last = groupLastSpawn.put(grp, attemptGt);
			groupCount = groupLastSpawn.size();
			long interval = last == null ? -1 : attemptGt - last;
			if (interval > 0) {
				int[] h = intervalHist.clone();
				h[interval == 600 ? 0 : interval == 700 ? 1 : interval == 800 ? 2 : 3]++;
				intervalHist = h;
			}
			spawnsCsv.row(attemptGt, gid, attemptGolem.getX(), attemptGolem.getY(), attemptGolem.getZ(), id, attemptOrder, grp, interval,
					group(attemptAll));
			golemsCsv.row(attemptGt, gid, "spawn", 0, attemptGolem.getX(), attemptGolem.getY(), attemptGolem.getZ(), "summoner " + id);
		}
		attemptsCsv.row(attemptGt, id, attemptOrder, attemptMin, attemptPanic, attemptSelfWants, attemptSelfMemory, attemptSleptAge,
				attemptAll.size(), attemptWanting.size(), result, attemptTries, attemptFound, gid, grp);
	}

	// ---------- golem memory and sensor ----------
	public static void golemDetected(LivingEntity e) {
		if (!recording || !(e instanceof Villager v)) return;
		long gt = v.level().getGameTime();
		long[] p = pre.get(v);
		memoryCsv.row(gt, vid(v), p != null ? p[2] : -1, "set", inSummonNotify ? "summon" : "sensor", ttl(v.getBrain()));
	}

	public static void golemSensor(ServerLevel level, LivingEntity e) {
		if (!recording || !(e instanceof Villager v)) return;
		boolean golemInList = v.getBrain().getMemory(MemoryModuleType.NEAREST_LIVING_ENTITIES)
				.map(l -> l.stream().anyMatch(x -> x instanceof IronGolem)).orElse(false);
		sensorCsv.row(level.getGameTime(), vid(v), golemInList, ttl(v.getBrain()));
	}

	// ---------- sleep and death ----------
	public static void sleep(LivingEntity e, String event) {
		if (!recording || !(e instanceof Villager v) || v.level().isClientSide()) return;
		sleepCsv.row(v.level().getGameTime(), vid(v), event, v.getX(), v.getY(), v.getZ());
	}

	public static void died(LivingEntity e, Object source) {
		if (!recording || !(e instanceof IronGolem g) || g.level().isClientSide()) return;
		Integer gid = gids.get(g.getUUID());
		if (gid == null) return;
		long gt = g.level().getGameTime();
		long born = golems.stream().filter(t -> t.gid == gid).mapToLong(t -> t.born).findFirst().orElse(gt);
		golemsCsv.row(gt, gid, "death", gt - born, g.getX(), g.getY(), g.getZ(), String.valueOf(source));
	}

}
