package com.seedjido.golemlab;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

import com.seedjido.golemlab.mixin.RaidAccessor;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.core.BlockPos;
import net.minecraft.core.SectionPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.tags.PoiTypeTags;
import net.minecraft.util.Mth;
import net.minecraft.world.Difficulty;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.ai.village.poi.PoiManager;
import net.minecraft.world.entity.ai.village.poi.PoiRecord;
import net.minecraft.world.entity.raid.Raid;
import net.minecraft.world.entity.raid.Raider;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.phys.AABB;

/**
 * Raid Lab: start a raid the normal way (Bad Omen like the ominous bottle) and fast-forward only the waiting,
 * stop it, scan where the game would accept a wave spawn, and test every block state as a spawn floor.
 * All checks call the game's own functions in the same order as Raid.findRandomSpawnPos (26.3).
 */
public final class RaidLab {
	private RaidLab() {}

	// ---------- settings (client writes, server reads) ----------
	public static volatile int omenLevel = 1;          // 1..5, like the ominous bottle level
	public static volatile boolean ffBetween = true;    // also fast-forward the 15 s between waves
	public static volatile boolean ffAll = false;       // fast-forward the whole raid, fights included
	public static volatile int ffRate = 1000;           // tick rate while fast-forwarding
	public static volatile boolean show = true;
	public static volatile int showSecond = -1;         // -1 = every second, else 15..0
	public static volatile int autoTarget = 0;          // 0 off, -1 unlimited, else number of raids
	public static volatile int autoDone = 0;
	public static volatile boolean autoFinish = true;   // kill raiders that took a big fall, as a player hit
	public static final float AUTO_FINISH_DAMAGE = 15f;
	private static final List<Raider> killQueue = new ArrayList<>();
	public static volatile boolean autoActive = false;
	public static volatile boolean liveScan = false;    // redo the spawn scan about twice a second
	public static volatile boolean saveRequested = false;

	// ---------- state shown on screen ----------
	public static volatile boolean running = false;     // a raid started from the screen is being watched
	public static volatile boolean sped = false;
	public static volatile List<String> status = List.of();
	public static volatile String message = "";
	public static volatile List<String> scanLines = List.of();
	public static volatile String blockScanText = "";
	public static volatile String folderName = "";

	// ---------- overlay data ----------
	/** r: O ok, P floor/space not ok, V inside village while s > 7, H height diff > 96, C chunks not loaded, T not entity ticking */
	public record Cell(int x, int y, int z, int s, char r) {}
	public record Hit(int x, int y, int z, int s, boolean wave) {}
	public record Sec(int x, int y, int z, int dist) {}
	public static volatile List<Cell> cells = List.of();
	public static volatile List<BlockPos> poisOccupied = List.of();
	public static volatile List<BlockPos> poisFree = List.of();
	public static volatile List<Sec> sections = List.of();
	public static volatile BlockPos center = null;      // scanned / live raid center
	public static volatile List<Hit> hits = List.of();  // found search positions and real wave positions

	private static float prevRate = 20f;
	private static Raid trackedRaid;
	private static BlockPos trackedCenter;
	private static boolean warnedOutside;
	/** Fast-forward stops this many ticks before a wave spawns, so the wave falls at normal speed. */
	private static final int FF_MARGIN = 10;
	private static long lastLive = 0, lastBar = 0;
	private static Path dir;
	private static Csv searchCsv, waveCsv;
	private static int lastWaveNo = -1;

	// ---------- helpers ----------
	private static ServerPlayer player(MinecraftServer server) {
		List<ServerPlayer> l = server.getPlayerList().getPlayers();
		return l.isEmpty() ? null : l.get(0);
	}

	private static void tell(ServerPlayer p, String s) {
		message = s;
		if (p != null) p.sendSystemMessage(Component.literal("[Raid Lab] " + s));
	}

	static Path folderPublic() throws IOException { return folder(); }

	private static Path folder() throws IOException {
		if (dir == null) {
			folderName = "raid_" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss"));
			dir = FabricLoader.getInstance().getGameDir().resolve("golemlab").resolve(folderName);
		}
		Files.createDirectories(dir); // again every time, in case the folder was moved or deleted meanwhile
		return dir;
	}

	private static void openLogs() {
		if (searchCsv != null) return;
		try {
			Path d = folder();
			searchCsv = new Csv(d, "searches.csv", "gt,wave,cooldown_ticks,second,radius,attempts,found,x,y,z,dist_from_center,center_x,center_y,center_z");
			waveCsv = new Csv(d, "waves.csv", "gt,wave,x,y,z,dist_from_center,center_x,center_y,center_z,omen_level");
		} catch (IOException e) {
			message = "기록 폴더를 못 만들었어요: " + e.getMessage();
		}
	}

	public static void serverStopping() {
		RaidStats.serverStopping();
		trackedRaid = null;
		trackedCenter = null;
		autoActive = false;
		if (searchCsv != null) searchCsv.close();
		if (waveCsv != null) waveCsv.close();
		searchCsv = waveCsv = null;
		dir = null;
		running = false;
		sped = false;
	}

	private static float radiusFor(int s) { return 32.0f * (0.22f * (float) s - 0.24f); }

	private static double hdist(BlockPos a, BlockPos c) {
		double dx = a.getX() - c.getX(), dz = a.getZ() - c.getZ();
		return Math.sqrt(dx * dx + dz * dz);
	}

	// ---------- hooks from RaidMixin ----------
	public static void searched(Raid raid, ServerLevel level, int cooldown, int groups, int attempts, BlockPos found) {
		int s = cooldown / 20;
		BlockPos c = raid.getCenter();
		openLogs();
		if (searchCsv != null) {
			searchCsv.row(level.getGameTime(), groups + 1, cooldown, s, (double) radiusFor(s), attempts, found != null,
					found == null ? null : found.getX(), found == null ? null : found.getY(), found == null ? null : found.getZ(),
					found == null ? null : hdist(found, c), c.getX(), c.getY(), c.getZ());
			searchCsv.flush();
		}
		if (found != null) addHit(new Hit(found.getX(), found.getY(), found.getZ(), s, false));
	}

	public static void waveSpawned(Raid raid, ServerLevel level, int groups, BlockPos pos) {
		BlockPos c = raid.getCenter();
		openLogs();
		if (waveCsv != null) {
			waveCsv.row(level.getGameTime(), groups + 1, pos.getX(), pos.getY(), pos.getZ(), hdist(pos, c), c.getX(), c.getY(), c.getZ(), raid.getRaidOmenLevel());
			waveCsv.flush();
		}
		addHit(new Hit(pos.getX(), pos.getY(), pos.getZ(), -1, true));
		lastWaveNo = groups + 1;
	}

	private static void addHit(Hit h) {
		List<Hit> l = new ArrayList<>(hits);
		l.add(h);
		if (l.size() > 400) l = new ArrayList<>(l.subList(l.size() - 400, l.size()));
		hits = l;
	}

	static void queueKill(Raider r) { killQueue.add(r); }

	private static void runKills(ServerLevel level, ServerPlayer p) {
		if (killQueue.isEmpty()) return;
		List<Raider> q = new ArrayList<>(killQueue);
		killQueue.clear();
		for (Raider r : q) {
			if (!r.isAlive() || r.level() != level) continue;
			// a player attack: counts as a player kill for emeralds, experience and looting
			r.hurtServer(level, level.damageSources().playerAttack(p), r.getHealth() + 1000f);
		}
	}

	// ---------- start / stop ----------
	/** Server thread. Same as drinking an ominous bottle of the chosen level. */
	public static void startRaid(MinecraftServer server) {
		ServerPlayer p = player(server);
		if (p == null) return;
		ServerLevel level = p.level();
		if (level.getDifficulty() == Difficulty.PEACEFUL) { tell(p, "평화로움 난이도에서는 레이드가 시작되지 않아요."); return; }
		if (Recorder.autoActive) { tell(p, "골렘 자동 측정 중에는 쓸 수 없어요."); return; }
		if (!level.isVillage(p.blockPosition())) { tell(p, "마을 범위(마을 구역 ±1구역) 안에 서서 눌러 주세요."); return; }
		if (level.getRaidAt(p.blockPosition()) != null) { tell(p, "이미 레이드가 진행 중이에요. 먼저 끝내 주세요."); return; }
		p.addEffect(new MobEffectInstance(MobEffects.BAD_OMEN, 120000, omenLevel - 1, false, false, true));
		openLogs();
		hits = List.of();
		lastWaveNo = -1;
		running = true;
		trackedRaid = null;
		autoDone = 0;
		autoActive = autoTarget != 0;
		RaidStats.omenApplied(level, omenLevel);
		tell(p, "나쁜 징조 " + omenLevel + " 적용 (불길한 병과 같음). 기다리는 구간만 빨리 감아요."
				+ (autoActive ? " 자동 반복 " + (autoTarget < 0 ? "무제한" : autoTarget + "회") : ""));
	}

	/** Server thread. Ends the raid nearby and removes its raiders and the omen effects. */
	public static void stopRaid(MinecraftServer server) {
		ServerPlayer p = player(server);
		if (p == null) return;
		ServerLevel level = p.level();
		p.removeEffect(MobEffects.BAD_OMEN);
		p.removeEffect(MobEffects.RAID_OMEN);
		p.clearRaidOmenPosition();
		Raid raid = level.getRaidAt(p.blockPosition());
		if (raid == null && trackedCenter != null) raid = level.getRaidAt(trackedCenter);
		RaidStats.stoppedByUser(level);
		if (raid != null) raid.stop();
		trackedRaid = null;
		autoActive = false;
		// every raider around, in a raid or not (stopped raids, leftover captains, patrols)
		int n = 0;
		for (Raider r : level.getEntitiesOfClass(Raider.class, new AABB(p.blockPosition()).inflate(160))) { r.discard(); n++; }
		restoreRate(server);
		running = false;
		tell(p, (raid == null ? "진행 중인 레이드 없음, 징조 지움" : "레이드를 끝냈어요") + " / 주변 습격자 " + n + "마리 제거.");
	}

	private static void restoreRate(MinecraftServer server) {
		if (sped) {
			server.tickRateManager().setTickRate(prevRate);
			// drop the ticks the server fell behind while fast-forwarding, or it races through them at the normal rate
			((com.seedjido.golemlab.mixin.MinecraftServerAccessor) server).golemlab$setNextTickTime(net.minecraft.util.Util.getNanos()); // the server's own clock, not System.nanoTime
			sped = false;
		}
	}

	// ---------- every tick ----------
	public static void levelTickEnd(ServerLevel level) {
		MinecraftServer server = level.getServer();
		ServerPlayer p = player(server);
		if (p == null || p.level() != level) return;
		if (blockScanPos != null) blockScanStep(level, p);
		long now = System.nanoTime();
		if (saveRequested) {
			saveRequested = false;
			ringScan(p, true);
			lastLive = now;
		} else if (liveScan && now - lastLive > 500_000_000L) {
			ringScan(p, false);
			lastLive = System.nanoTime();
		}

		runKills(level, p);
		RaidDebug.tick(level, p);
		BlockPos pp = p.blockPosition();
		Raid raid = trackedCenter != null ? level.getRaidAt(trackedCenter) : null;
		if (raid == null) raid = level.getRaidAt(pp);
		boolean badOmen = p.hasEffect(MobEffects.BAD_OMEN), raidOmen = p.hasEffect(MobEffects.RAID_OMEN);

		List<String> st = new ArrayList<>();
		int cd = 0, alive = 0;
		if (raid != null) {
			cd = ((RaidAccessor) raid).golemlab$cooldown();
			alive = raid.getTotalRaidersAlive();
			center = raid.getCenter();
			int total = ((RaidAccessor) raid).golemlab$numGroups();
			String phase = raid.isOver() ? (raid.isVictory() ? "승리 (축하 중)" : raid.isLoss() ? "패배" : "끝남")
					: cd > 0 && alive == 0 ? (raid.hasFirstWaveSpawned() ? "다음 웨이브 대기 " : "첫 웨이브 대기 ") + String.format("%.1f초", cd / 20.0)
					: "전투 중";
			st.add("레이드: " + phase);
			st.add("웨이브 " + raid.getGroupsSpawned() + " / " + total + (raid.getRaidOmenLevel() > 1 ? " + 보너스 1" : "") + "   남은 습격자 " + alive);
			st.add("레이드 징조 레벨 " + raid.getRaidOmenLevel() + "   중심 " + center.getX() + ", " + center.getY() + ", " + center.getZ());
		} else if (raidOmen) {
			var e = p.getEffect(MobEffects.RAID_OMEN);
			st.add("습격 징조: 레이드 시작까지 " + String.format("%.1f초", (e == null ? 0 : e.getDuration()) / 20.0));
		} else if (badOmen) {
			st.add(level.isVillage(pp) ? "나쁜 징조: 곧 습격 징조로 바뀌어요" : "나쁜 징조: 마을 범위 밖이라 그대로예요");
		} else {
			st.add("레이드 없음");
		}
		st.add(level.isVillage(pp) ? "지금 위치: 마을 범위 안" : "지금 위치: 마을 범위 밖");
		if (sped) st.add(String.format("빨리 감기 중 (틱 속도 %.0f)", server.tickRateManager().tickrate()));
		if (autoActive) st.add("자동 반복 " + autoDone + " / " + (autoTarget < 0 ? "무제한" : autoTarget));
		status = st;

		// action bar, about 5 times a real second
		if (RaidDebug.actionBar && (raid != null || raidOmen || badOmen) && now - lastBar > 200_000_000L) {
			lastBar = now;
			String bar;
			if (raid != null) {
				int total = ((RaidAccessor) raid).golemlab$numGroups() + (raid.getRaidOmenLevel() > 1 ? 1 : 0);
				if (raid.isOver()) bar = raid.isVictory() ? "레이드 승리" : "레이드 끝";
				else if (cd > 0 && alive == 0) bar = String.format("%s %.1f초 · 웨이브 %d/%d", raid.hasFirstWaveSpawned() ? "다음 웨이브" : "첫 웨이브", cd / 20.0, raid.getGroupsSpawned(), total);
				else bar = String.format("웨이브 %d/%d · 남은 습격자 %d", raid.getGroupsSpawned(), total, alive);
			} else if (raidOmen) {
				var e = p.getEffect(MobEffects.RAID_OMEN);
				bar = String.format("습격 징조 · 시작까지 %.1f초", (e == null ? 0 : e.getDuration()) / 20.0);
			} else {
				bar = level.isVillage(pp) ? "나쁜 징조 · 곧 습격 징조" : "나쁜 징조 · 마을 범위 밖";
			}
			if (sped) bar += " · 빨리 감기";
			p.sendSystemMessage(Component.literal(bar), true);
		}

		if (!running) { restoreRate(server); return; }

		// raid bookkeeping for the farm records
		if (raid != null) {
			trackedRaid = raid;
			trackedCenter = raid.getCenter();
			RaidStats.raidSeen(level, raid);
		} else if (trackedRaid != null) {
			boolean lost = trackedRaid.isLoss();
			RaidStats.raidRemoved(level);
			trackedRaid = null;
			trackedCenter = null;
			autoDone++;
			if (lost) {
				autoActive = false;
				tell(p, "레이드 패배 — 자동 반복을 멈췄어요 (주민·마을 확인).");
			}
		}
		RaidStats.tick(level, raid);

		// automatic repeat: a new bottle as soon as the last raid is completely gone
		if (autoActive && trackedRaid == null && !raidOmen && !badOmen) {
			if (autoTarget > 0 && autoDone >= autoTarget) {
				autoActive = false;
				tell(p, "자동 반복 " + autoDone + "회 끝.");
			} else if (level.isVillage(pp)) {
				p.addEffect(new MobEffectInstance(MobEffects.BAD_OMEN, 120000, omenLevel - 1, false, false, true));
				RaidStats.omenApplied(level, omenLevel);
				badOmen = true;
				warnedOutside = false;
			} else if (!warnedOutside) {
				warnedOutside = true;
				tell(p, "다음 레이드를 위해 마을 범위 안으로 와 주세요.");
			}
		}

		boolean want = raidOmen || (badOmen && raid == null && level.isVillage(pp));
		if (raid != null && !raid.isOver() && !raid.isStopped() && cd > FF_MARGIN && alive == 0 && (!raid.hasFirstWaveSpawned() || ffBetween)) want = true;
		if (raid != null && raid.isOver() && autoActive) want = true; // victory celebration (30 s) before the next raid
		if (ffAll && (raid != null || raidOmen || badOmen || autoActive)) want = true; // everything, fights included
		if (want && !sped && !Recorder.autoActive) {
			prevRate = server.tickRateManager().tickrate();
			server.tickRateManager().setTickRate(ffRate);
			sped = true;
		} else if (!want && sped) {
			restoreRate(server);
		}
		if (!autoActive && raid == null && trackedRaid == null && !raidOmen && !badOmen) running = false;
	}

	// ---------- spawn position scan ----------
	private static final int ANGLES = 8192;

	/** Server thread. Uses the live raid's center, or the center a raid started here would get. Files only when save is true. */
	private static void ringScan(ServerPlayer p, boolean save) {
		ServerLevel level = p.level();
		BlockPos origin = p.blockPosition();
		Raid raid = level.getRaidAt(origin);
		PoiManager poi = level.getPoiManager();
		List<BlockPos> occ = poi.getInRange(h -> h.is(PoiTypeTags.VILLAGE), origin, 64, PoiManager.Occupancy.IS_OCCUPIED).map(PoiRecord::getPos).toList();
		BlockPos c;
		String src;
		if (raid != null) {
			c = raid.getCenter();
			src = "진행 중인 레이드 중심";
		} else if (!occ.isEmpty()) {
			double x = 0, y = 0, z = 0;
			for (BlockPos b : occ) { x += b.getX(); y += b.getY(); z += b.getZ(); }
			c = BlockPos.containing(x / occ.size(), y / occ.size(), z / occ.size());
			src = "점유된 마을 POI " + occ.size() + "개 평균 (여기서 시작할 때)";
		} else {
			c = origin;
			src = "점유된 마을 POI 없음 → 내 위치";
		}
		center = c;
		poisOccupied = occ;
		poisFree = poi.getInRange(h -> h.is(PoiTypeTags.VILLAGE), c, 80, PoiManager.Occupancy.ANY).map(PoiRecord::getPos).filter(b -> !occ.contains(b)).toList();

		// village sections (isVillage = 0 or 1 section away from a section with an occupied village POI)
		List<Sec> secs = new ArrayList<>();
		SectionPos cs = SectionPos.of(c);
		for (int sx = -7; sx <= 7; sx++) for (int sz = -7; sz <= 7; sz++) for (int sy = -2; sy <= 2; sy++) {
			SectionPos s = SectionPos.of(cs.x() + sx, cs.y() + sy, cs.z() + sz);
			int d = poi.sectionsToVillage(s);
			if (d <= 1) secs.add(new Sec(s.minBlockX(), s.minBlockY(), s.minBlockZ(), d));
		}
		sections = secs;

		// every column each second's search can pick, judged in the game's order
		BlockPos.MutableBlockPos m = new BlockPos.MutableBlockPos();
		List<Cell> out = new ArrayList<>();
		char[][] byAngle = new char[16][ANGLES * 9];
		int[][] counts = new int[16][6];
		Map<Long, Character> memo = new HashMap<>();
		for (int s = 15; s >= 0; s--) {
			float f = 0.22f * (float) s - 0.24f;
			int fl = Mth.floor(f);
			Map<Long, Character> seen = new LinkedHashMap<>();
			for (int a = 0; a < ANGLES; a++) {
				float h = (float) (a * (Math.PI * 2.0) / ANGLES);
				int bx = c.getX() + Mth.floor(Mth.cos(h) * 32.0f * f);
				int bz = c.getZ() + Mth.floor(Mth.sin(h) * 32.0f * f);
				for (int jx = 0; jx < 3; jx++) for (int jz = 0; jz < 3; jz++) {
					int x = bx + jx * fl, z = bz + jz * fl;
					long key = BlockPos.asLong(x, 0, z);
					Character r = seen.get(key);
					if (r == null) {
						// the village rule depends on the second, so the cache key holds s > 7 or not
						long mk = key * 2 + (s > 7 ? 1 : 0);
						r = memo.get(mk);
						if (r == null) {
							r = judge(level, c, m, x, z, s);
							memo.put(mk, r);
						}
						seen.put(key, r);
						out.add(new Cell(x, level.getHeight(Heightmap.Types.WORLD_SURFACE, x, z), z, s, r));
					}
					byAngle[s][a * 9 + jx * 3 + jz] = r;
				}
			}
			for (char r : seen.values()) counts[s]["OPVHCT".indexOf(r)]++;
		}
		cells = out;

		// how often each second's search finds a spot, then where the wave ends up (Monte Carlo of the real sequence)
		double[] first = simulate(byAngle, save ? 20000 : 4000);
		List<String> lines = new ArrayList<>();
		lines.add("중심 " + c.getX() + ", " + c.getY() + ", " + c.getZ() + " (" + src + ")");
		StringBuilder sb = new StringBuilder();
		if (save) try {
			Path d = folder();
			Csv cc = new Csv(d, "ring_scan_" + DateTimeFormatter.ofPattern("HHmmss").format(LocalDateTime.now()) + ".csv",
					"second,radius,x,y,z,result,dist_from_center,center_x,center_y,center_z");
			for (Cell e : out) cc.row(e.s(), (double) radiusFor(e.s()), e.x(), e.y(), e.z(), code(e.r()), hdist(new BlockPos(e.x(), 0, e.z()), c), c.getX(), c.getY(), c.getZ());
			cc.close();
			Csv sum = new Csv(d, "ring_summary_" + DateTimeFormatter.ofPattern("HHmmss").format(LocalDateTime.now()) + ".csv",
					"second,radius,searches,columns,ok,floor_fail,village_blocked,height_fail,chunk_fail,ticking_fail,chance_wave_comes_from_here");
			for (int s = 15; s >= 0; s--) {
				int searches = s == 15 ? 1 : s == 0 ? 3 : 4;
				int cols = 0;
				for (int k = 0; k < 6; k++) cols += counts[s][k];
				sum.row(s, (double) radiusFor(s), searches + (s == 0 ? "+20틱재시도" : ""), cols, counts[s][0], counts[s][1], counts[s][2], counts[s][3], counts[s][4], counts[s][5], first[s]);
			}
			sum.row("none", null, null, null, null, null, null, null, null, null, first[16]);
			sum.close();
		} catch (IOException e) {
			lines.add("CSV 저장 실패: " + e.getMessage());
		}
		lines.add("남은 초: 반경  → 가능 칸 / 전체 칸, 웨이브가 여기서 나올 확률");
		for (int s = 15; s >= 0; s--) {
			int cols = 0;
			for (int k = 0; k < 6; k++) cols += counts[s][k];
			if (counts[s][0] == 0 && first[s] == 0 && s > 8) { sb.append(s).append(' '); continue; }
			lines.add(String.format("%2d초: %5.1f칸 → %d / %d칸, %.1f%%", s, radiusFor(s), counts[s][0], cols, first[s] * 100));
		}
		if (sb.length() > 0) lines.add("가능 칸 없음: " + sb.toString().trim() + "초");
		if (first[16] > 0) lines.add(String.format("끝내 못 찾음 %.1f%% (그러면 다음 틱에 다시, 5번 실패하면 레이드 중지)", first[16] * 100));
		scanLines = lines;
		if (save) tell(p, "스폰 위치 검사 저장 — 칸 " + out.size() + "개 → golemlab/" + folderName);
	}

	private static char judge(ServerLevel level, BlockPos c, BlockPos.MutableBlockPos m, int x, int z, int s) {
		int h = level.getHeight(Heightmap.Types.WORLD_SURFACE, x, z);
		if (Math.abs(h - c.getY()) > 96) return 'H';
		m.set(x, h, z);
		if (level.isVillage(m) && s > 7) return 'V';
		if (!level.hasChunksAt(x - 10, z - 10, x + 10, z + 10)) return 'C';
		if (!level.isPositionEntityTicking(m)) return 'T';
		if (Raid.RAVAGER_SPAWN_PLACEMENT_TYPE.isSpawnPositionOk(level, m, EntityTypes.RAVAGER)
				|| level.getBlockState(m.below()).is(Blocks.SNOW) && level.getBlockState(m).isAir()) return 'O';
		return 'P';
	}

	private static String code(char r) {
		return switch (r) {
			case 'O' -> "가능";
			case 'P' -> "바닥/공간 불가";
			case 'V' -> "마을 안(7초 전까지 금지)";
			case 'H' -> "높이차 96 초과";
			case 'C' -> "주변 청크 미로드";
			default -> "엔티티 처리 안 되는 곳";
		};
	}

	/**
	 * The real sequence: during the 15 s countdown a search runs every 5 ticks until one succeeds
	 * (s = 15 once, 14..1 four times each, 0 three times), each search = random start angle, 8 tries
	 * stepping pi/8, jitter 0..2 x floor(f) per axis. If none found, 20 tries at spawn time (s = 0).
	 * Returns [chance found at s=0..15, chance never found].
	 */
	private static double[] simulate(char[][] byAngle, int runs) {
		Random rnd = new Random(1);
		int[] got = new int[17];
		int step = ANGLES / 16; // pi/8
		for (int r = 0; r < runs; r++) {
			int found = 16;
			outer:
			for (int cd = 300; cd >= 1; cd--) {
				if (cd % 5 != 0) continue;
				int s = cd / 20;
				int g = rnd.nextInt(ANGLES);
				for (int j = 0; j < 8; j++) {
					int a = (g + j * step) % ANGLES;
					if (byAngle[s][a * 9 + rnd.nextInt(3) * 3 + rnd.nextInt(3)] == 'O') { found = s; break outer; }
				}
			}
			if (found == 16) {
				int g = rnd.nextInt(ANGLES);
				for (int j = 0; j < 20; j++) {
					int a = (g + j * step) % ANGLES;
					if (byAngle[0][a * 9 + rnd.nextInt(3) * 3 + rnd.nextInt(3)] == 'O') { found = 0; break; }
				}
			}
			got[found]++;
		}
		double[] out = new double[17];
		for (int i = 0; i < 17; i++) out[i] = got[i] / (double) runs;
		return out;
	}

	public static void clearOverlay() {
		liveScan = false;
		cells = List.of();
		sections = List.of();
		poisOccupied = List.of();
		poisFree = List.of();
		hits = List.of();
		scanLines = List.of();
	}

	// ---------- block scan ----------
	private static BlockPos blockScanPos;
	private static List<BlockState> blockStates;
	private static int blockIdx;
	private static Csv blockCsv;
	private static Map<Block, int[]> blockSum;

	/** Server thread. Tests every block state as the floor of a spawn spot, 7 blocks above the player. */
	public static void startBlockScan(MinecraftServer server) {
		ServerPlayer p = player(server);
		if (p == null || blockScanPos != null) return;
		ServerLevel level = p.level();
		BlockPos P = p.blockPosition().above(7);
		for (int i = 0; i < 3; i++) {
			if (!level.getBlockState(P.above(i)).isAir()) { tell(p, "머리 위 7~9칸이 비어 있어야 해요."); return; }
		}
		List<BlockState> all = new ArrayList<>();
		for (Block b : BuiltInRegistries.BLOCK) all.addAll(b.getStateDefinition().getPossibleStates());
		try {
			blockCsv = new Csv(folder(), "block_scan_states_" + DateTimeFormatter.ofPattern("HHmmss").format(LocalDateTime.now()) + ".csv", "block_id,name,state,result,valid_spawn_floor,snow_exception,light_emission,placed");
		} catch (IOException e) {
			tell(p, "CSV를 못 만들었어요: " + e.getClass().getSimpleName() + " " + e.getMessage());
			return;
		}
		blockStates = all;
		blockIdx = 0;
		blockSum = new LinkedHashMap<>();
		blockScanPos = P;
		tell(p, "블록 검사 시작: 상태 " + all.size() + "개, 위치 " + P.getX() + ", " + P.getY() + ", " + P.getZ());
	}

	private static void blockScanStep(ServerLevel level, ServerPlayer p) {
		BlockPos P = blockScanPos, above = P.above();
		int flags = Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE;
		int end = Math.min(blockStates.size(), blockIdx + 300);
		for (; blockIdx < end; blockIdx++) {
			BlockState st = blockStates.get(blockIdx);
			level.setBlock(P, st, flags);
			BlockState now = level.getBlockState(P);
			boolean placed = now == st;
			boolean ok = Raid.RAVAGER_SPAWN_PLACEMENT_TYPE.isSpawnPositionOk(level, above, EntityTypes.RAVAGER);
			boolean snow = now.is(Blocks.SNOW) && level.getBlockState(above).isAir();
			boolean floor = now.isValidSpawn(level, P, EntityTypes.RAVAGER);
			Block b = st.getBlock();
			String s = st.toString();
			int k = s.indexOf('[');
			String props = k >= 0 ? s.substring(k + 1, s.length() - 1) : "";
			blockCsv.row(BuiltInRegistries.BLOCK.getKey(b), b.getName().getString(), props, ok || snow ? (ok ? "가능" : "가능(눈 예외)") : "불가",
					floor, snow, st.getLightEmission(), placed);
			int[] t = blockSum.computeIfAbsent(b, x -> new int[2]);
			t[0]++;
			if (ok || snow) t[1]++;
		}
		level.setBlock(P, Blocks.AIR.defaultBlockState(), flags);
		blockScanText = String.format("블록 검사 %d / %d", blockIdx, blockStates.size());
		if (blockIdx >= blockStates.size()) {
			blockCsv.close();
			int none = 0, some = 0, allOk = 0;
			try {
				Csv sum = new Csv(folder(), "block_scan_blocks_" + DateTimeFormatter.ofPattern("HHmmss").format(LocalDateTime.now()) + ".csv", "block_id,name,states,ok_states,verdict");
				for (var e : blockSum.entrySet()) {
					int[] t = e.getValue();
					String v = t[1] == 0 ? "불가" : t[1] == t[0] ? "가능" : "상태에 따라";
					if (t[1] == 0) none++; else if (t[1] == t[0]) allOk++; else some++;
					sum.row(BuiltInRegistries.BLOCK.getKey(e.getKey()), e.getKey().getName().getString(), t[0], t[1], v);
				}
				sum.close();
			} catch (IOException ignored) {}
			blockScanText = "블록 검사 끝: 가능 " + allOk + " / 불가 " + none + " / 상태에 따라 " + some + " (블록 " + blockSum.size() + "종)";
			tell(p, blockScanText + " → golemlab/" + folderName);
			blockScanPos = null;
			blockStates = null;
			blockSum = null;
		}
	}

	public static boolean blockScanRunning() { return blockScanPos != null; }
}
