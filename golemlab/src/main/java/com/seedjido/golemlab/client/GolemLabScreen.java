package com.seedjido.golemlab.client;

import com.seedjido.golemlab.Config;
import com.seedjido.golemlab.Recorder;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;

public class GolemLabScreen extends Screen {
	private static final int[] POS_STEPS = {0, 1, 5, 20};

	private EditBox rateBox, hoursBox;
	private String error = "";
	private boolean lastRecording = Recorder.recording, lastAuto = Recorder.autoActive;

	public GolemLabScreen() {
		super(Component.literal("Golem Lab"));
	}

	private static String onOff(boolean b) { return b ? "켜짐" : "꺼짐"; }

	private int panelX() { return Math.max(this.width / 2 - 20, 230); }

	@Override
	protected void init() {
		if (!"golem".equals(Config.lastScreen)) { Config.lastScreen = "golem"; Config.save(); }
		int w = 210, x = panelX(), y = 28, h = 20, gap = 24;
		MinecraftServer server = Minecraft.getInstance().getSingleplayerServer();
		boolean single = server != null;

		// inputs
		String rateText = rateBox != null ? rateBox.getValue() : String.valueOf(Config.tickRate);
		String hoursText = hoursBox != null ? hoursBox.getValue() : trim(Config.measureHours);
		rateBox = new EditBox(this.font, x + 120, y, w - 120, h, Component.literal("tick rate"));
		rateBox.setMaxLength(6);
		rateBox.setValue(rateText);
		rateBox.setEditable(!Recorder.recording);
		this.addRenderableWidget(rateBox);
		y += gap;
		hoursBox = new EditBox(this.font, x + 120, y, w - 120, h, Component.literal("hours"));
		hoursBox.setMaxLength(8);
		hoursBox.setValue(hoursText);
		hoursBox.setEditable(!Recorder.recording);
		this.addRenderableWidget(hoursBox);
		y += gap + 4;

		// one-click automatic run
		Button auto = Button.builder(Component.literal(Recorder.autoActive ? "자동 측정 중지 (틱 속도 20으로)" : "자동 측정 시작"), b -> {
			MinecraftServer s = Minecraft.getInstance().getSingleplayerServer();
			if (s == null) return;
			if (Recorder.autoActive) { s.execute(() -> Recorder.stopAll(s)); return; }
			if (!readInputs()) return;
			Config.save();
			int rate = Config.tickRate;
			long ticks = Config.measureTicks();
			s.execute(() -> Recorder.startAuto(s, rate, ticks));
		}).bounds(x, y, w, h).build();
		auto.active = single && (Recorder.autoActive || !Recorder.recording);
		this.addRenderableWidget(auto);
		y += gap;

		// manual recording, tick rate untouched
		Button rec = Button.builder(Component.literal(Recorder.recording && !Recorder.autoActive ? "기록 끝내기" : "기록만 시작 (속도 그대로)"), b -> {
			MinecraftServer s = Minecraft.getInstance().getSingleplayerServer();
			if (s == null) return;
			if (Recorder.recording) s.execute(() -> Recorder.stopAll(s));
			else s.execute(() -> Recorder.start(s.overworld()));
		}).bounds(x, y, w, h).build();
		rec.active = single && !Recorder.autoActive;
		this.addRenderableWidget(rec);
		y += gap + 4;

		this.addRenderableWidget(Button.builder(Component.literal("감지 범위 표시: " + onOff(Config.showDetect)), b -> {
			Config.showDetect = !Config.showDetect;
			GolemLabClient.updateSnapshotFlag();
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("소환 범위 표시: " + onOff(Config.showSpawn)), b -> {
			Config.showSpawn = !Config.showSpawn;
			GolemLabClient.updateSnapshotFlag();
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal(Config.nearOnly ? "표시 대상: 가까운 주민만 (12칸)" : "표시 대상: 모든 주민"), b -> {
			Config.nearOnly = !Config.nearOnly;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		int iv = Recorder.golemPosInterval;
		this.addRenderableWidget(Button.builder(Component.literal("골렘 위치 기록: " + (iv == 0 ? "끔" : iv + "틱마다")), b -> {
			int cur = Recorder.golemPosInterval, next = 0;
			for (int i = 0; i < POS_STEPS.length; i++) if (POS_STEPS[i] == cur) next = POS_STEPS[(i + 1) % POS_STEPS.length];
			Recorder.golemPosInterval = next;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("닫기"), b -> this.onClose()).bounds(x, y, w, h).build());
		y += gap + 4;
		this.addRenderableWidget(Button.builder(Component.literal("레이드 연구 화면 →"), b -> Minecraft.getInstance().setScreenAndShow(new RaidLabScreen())).bounds(x, y, w, h).build());
	}

	private static String trim(double d) {
		return d == Math.rint(d) ? String.valueOf((long) d) : String.valueOf(d);
	}

	/** Checks the two input boxes; shows a message and returns false if something is wrong. */
	private boolean readInputs() {
		int rate;
		double hours;
		try { rate = Integer.parseInt(rateBox.getValue().trim()); } catch (Exception e) { error = "틱 속도는 1~10000 사이 정수로 넣어 주세요."; return false; }
		if (rate < 1 || rate > 10000) { error = "틱 속도는 1~10000 사이 정수로 넣어 주세요."; return false; }
		try { hours = Double.parseDouble(hoursBox.getValue().trim()); } catch (Exception e) { error = "측정 길이는 0보다 큰 숫자(게임 시간)로 넣어 주세요."; return false; }
		if (!(hours > 0) || hours > 1000) { error = "측정 길이는 0보다 큰 숫자(게임 시간)로 넣어 주세요."; return false; }
		error = "";
		Config.tickRate = rate;
		Config.measureHours = hours;
		return true;
	}

	@Override
	public void tick() {
		super.tick();
		if (lastRecording != Recorder.recording || lastAuto != Recorder.autoActive) {
			lastRecording = Recorder.recording;
			lastAuto = Recorder.autoActive;
			this.rebuildWidgets();
		}
	}

	@Override
	public void onClose() {
		if (!Recorder.recording && rateBox != null) {
			// keep what was typed for next time, if it is valid
			if (readInputs()) Config.save();
		}
		super.onClose();
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTick) {
		super.extractRenderState(g, mouseX, mouseY, partialTick);
		int white = 0xFFFFFFFF, grey = 0xFFB0B0B0, green = 0xFF7CFC7C, red = 0xFFFF7070;
		int px = panelX();
		g.text(this.font, "틱 속도 (초당)", px, 34, white);
		g.text(this.font, "측정 길이 (게임 시간)", px, 58, white);
		try {
			double hrs = Double.parseDouble(hoursBox.getValue().trim());
			g.text(this.font, "= " + Math.round(hrs * 72000) + "틱", px + 214, 58, grey);
		} catch (Exception ignored) {}
		if (!error.isEmpty()) g.text(this.font, error, px, 14, red);

		int x = 10, y = 10;
		g.text(this.font, "Golem Lab", x, y, white); y += 14;
		if (Minecraft.getInstance().getSingleplayerServer() == null) {
			g.text(this.font, "싱글플레이 월드에서만 기록할 수 있어요.", x, y, grey);
			return;
		}
		g.text(this.font, String.format("실제 속도: 초당 %.0f틱 (%.1f배)", Recorder.actualTps, Recorder.actualTps / 20.0), x, y, grey); y += 14;
		if (!Recorder.recording) {
			g.text(this.font, Recorder.sessionName.isEmpty() ? "기록 중이 아님" : "마지막 기록: golemlab/" + Recorder.sessionName, x, y, grey);
			y += 12;
		} else {
			long t = Math.max(0, Recorder.lastGt - Recorder.startGt);
			double hours = t / 72000.0;
			g.text(this.font, (Recorder.autoActive ? "자동 측정 중: " : "기록 중: ") + "golemlab/" + Recorder.sessionName, x, y, green); y += 12;
			if (Recorder.autoActive) {
				long left = Math.max(0, Recorder.autoTicks - t);
				double secs = Recorder.actualTps > 0 ? left / Recorder.actualTps : 0;
				g.text(this.font, String.format("진행 %d / %d틱 (%.0f%%)", t, Recorder.autoTicks, 100.0 * t / Math.max(1, Recorder.autoTicks)), x, y, white);
				y += 12;
				g.text(this.font, String.format("남은 실제 시간 약 %d분 %d초", (long) secs / 60, (long) secs % 60), x, y, white);
				y += 12;
			}
			g.text(this.font, String.format("경과 %d틱 (게임 %.2f시간)", t, hours), x, y, white); y += 12;
			g.text(this.font, String.format("골렘 %d마리, 시간당 %.1f", Recorder.spawnCount, hours > 0 ? Recorder.spawnCount / hours : 0.0), x, y, white); y += 12;
			int cores = Recorder.groupCount;
			if (cores > 0 && hours > 0) {
				g.text(this.font, String.format("코어 %d개 기준 효율 %.1f%%", cores, 100.0 * Recorder.spawnCount / hours / (120.0 * cores)), x, y, white);
				y += 12;
			}
			int[] h = Recorder.intervalHist;
			g.text(this.font, String.format("간격 600:%d  700:%d  800:%d  기타:%d", h[0], h[1], h[2], h[3]), x, y, white); y += 12;
			g.text(this.font, String.format("소환 시도 %d번, 실패 %d번", Recorder.attemptCount, Recorder.failCount), x, y, grey); y += 12;
		}
		if (Config.showDetect || Config.showSpawn) {
			y += 6;
			g.text(this.font, "파란 상자: 감지 범위 (빨강 = 공황 중)", x, y, 0xFF40C8FF); y += 12;
			g.text(this.font, "주황 상자: 골렘 소환 범위 (17x13x17)", x, y, 0xFFFFB020); y += 12;
			g.text(this.font, "머리 위 막대: 골렘 감지 기억 남은 시간", x, y, grey);
		}
	}

	@Override
	public boolean isPauseScreen() { return false; }
}
