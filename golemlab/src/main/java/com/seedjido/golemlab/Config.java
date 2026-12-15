package com.seedjido.golemlab;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import net.fabricmc.loader.api.FabricLoader;

/** Settings kept in .minecraft/golemlab/config.properties between game starts. */
public final class Config {
	private Config() {}

	public static volatile int tickRate = 200;
	public static volatile double measureHours = 2.0;
	public static volatile boolean showDetect = false, showSpawn = false, nearOnly = true;
	public static volatile String lastScreen = "raid";

	private static Path file() { return FabricLoader.getInstance().getGameDir().resolve("golemlab").resolve("config.properties"); }

	public static void load() {
		Path f = file();
		if (!Files.exists(f)) return;
		Properties p = new Properties();
		try (Reader r = Files.newBufferedReader(f)) { p.load(r); } catch (IOException e) { return; }
		tickRate = parseInt(p.getProperty("tick_rate"), tickRate);
		measureHours = parseDouble(p.getProperty("measure_hours"), measureHours);
		Recorder.golemPosInterval = parseInt(p.getProperty("golem_pos_interval"), Recorder.golemPosInterval);
		showDetect = Boolean.parseBoolean(p.getProperty("show_detect", String.valueOf(showDetect)));
		showSpawn = Boolean.parseBoolean(p.getProperty("show_spawn", String.valueOf(showSpawn)));
		nearOnly = Boolean.parseBoolean(p.getProperty("near_only", String.valueOf(nearOnly)));
		lastScreen = p.getProperty("last_screen", lastScreen);
		RaidLab.omenLevel = Math.max(1, Math.min(5, parseInt(p.getProperty("raid_omen_level"), RaidLab.omenLevel)));
		RaidLab.ffBetween = Boolean.parseBoolean(p.getProperty("raid_ff_between", String.valueOf(RaidLab.ffBetween)));
		RaidLab.ffRate = parseInt(p.getProperty("raid_ff_rate"), RaidLab.ffRate);
		RaidLab.show = Boolean.parseBoolean(p.getProperty("raid_show", String.valueOf(RaidLab.show)));
		RaidLab.showSecond = parseInt(p.getProperty("raid_show_second"), RaidLab.showSecond);
	}

	public static void save() {
		Properties p = new Properties();
		p.setProperty("tick_rate", String.valueOf(tickRate));
		p.setProperty("measure_hours", String.valueOf(measureHours));
		p.setProperty("golem_pos_interval", String.valueOf(Recorder.golemPosInterval));
		p.setProperty("show_detect", String.valueOf(showDetect));
		p.setProperty("show_spawn", String.valueOf(showSpawn));
		p.setProperty("near_only", String.valueOf(nearOnly));
		p.setProperty("last_screen", lastScreen);
		p.setProperty("raid_omen_level", String.valueOf(RaidLab.omenLevel));
		p.setProperty("raid_ff_between", String.valueOf(RaidLab.ffBetween));
		p.setProperty("raid_ff_rate", String.valueOf(RaidLab.ffRate));
		p.setProperty("raid_show", String.valueOf(RaidLab.show));
		p.setProperty("raid_show_second", String.valueOf(RaidLab.showSecond));
		try {
			Files.createDirectories(file().getParent());
			try (Writer w = Files.newBufferedWriter(file())) { p.store(w, "Golem Lab settings"); }
		} catch (IOException ignored) {}
	}

	public static long measureTicks() { return Math.round(measureHours * 72000.0); }

	static int parseInt(String s, int def) { try { return Integer.parseInt(s.trim()); } catch (Exception e) { return def; } }
	static double parseDouble(String s, double def) { try { return Double.parseDouble(s.trim()); } catch (Exception e) { return def; } }
}
