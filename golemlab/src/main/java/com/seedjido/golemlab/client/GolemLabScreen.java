package com.seedjido.golemlab.client;

import com.seedjido.golemlab.Recorder;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;

public class GolemLabScreen extends Screen {
	private static final int[] POS_STEPS = {0, 1, 5, 20};

	public GolemLabScreen() {
		super(Component.literal("Golem Lab"));
	}

	private static String onOff(boolean b) { return b ? "켜짐" : "꺼짐"; }

	@Override
	protected void init() {
		int w = 200, x = this.width / 2 - w / 2, y = this.height / 2 - 70, h = 20, gap = 24;
		MinecraftServer server = Minecraft.getInstance().getSingleplayerServer();
		boolean canRecord = server != null;

		Button rec = Button.builder(Component.literal(Recorder.recording ? "기록 끝내기" : "기록 시작"), b -> {
			MinecraftServer s = Minecraft.getInstance().getSingleplayerServer();
			if (s == null) return;
			if (Recorder.recording) s.execute(Recorder::stop);
			else s.execute(() -> Recorder.start(s.overworld()));
		}).bounds(x, y, w, h).build();
		rec.active = canRecord;
		this.addRenderableWidget(rec);
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("감지 범위 표시: " + onOff(GolemLabClient.showDetect)), b -> {
			GolemLabClient.showDetect = !GolemLabClient.showDetect;
			GolemLabClient.updateSnapshotFlag();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("소환 범위 표시: " + onOff(GolemLabClient.showSpawn)), b -> {
			GolemLabClient.showSpawn = !GolemLabClient.showSpawn;
			GolemLabClient.updateSnapshotFlag();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal(GolemLabClient.nearOnly ? "표시 대상: 가까운 주민만 (12칸)" : "표시 대상: 모든 주민"), b -> {
			GolemLabClient.nearOnly = !GolemLabClient.nearOnly;
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		int iv = Recorder.golemPosInterval;
		this.addRenderableWidget(Button.builder(Component.literal("골렘 위치 기록: " + (iv == 0 ? "끔" : iv + "틱마다")), b -> {
			int cur = Recorder.golemPosInterval, next = 0;
			for (int i = 0; i < POS_STEPS.length; i++) if (POS_STEPS[i] == cur) next = POS_STEPS[(i + 1) % POS_STEPS.length];
			Recorder.golemPosInterval = next;
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("닫기"), b -> this.onClose()).bounds(x, y, w, h).build());
	}

	private boolean lastRecording = Recorder.recording;

	@Override
	public void tick() {
		super.tick();
		if (lastRecording != Recorder.recording) {
			lastRecording = Recorder.recording;
			this.rebuildWidgets();
		}
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTick) {
		super.extractRenderState(g, mouseX, mouseY, partialTick);
		int x = 10, y = 10, white = 0xFFFFFFFF, grey = 0xFFB0B0B0;
		g.text(this.font, "Golem Lab", x, y, white); y += 14;
		if (Minecraft.getInstance().getSingleplayerServer() == null) {
			g.text(this.font, "싱글플레이 월드에서만 기록할 수 있어요.", x, y, grey);
			return;
		}
		if (!Recorder.recording) {
			g.text(this.font, Recorder.sessionName.isEmpty() ? "기록 중이 아님" : "마지막 기록: golemlab/" + Recorder.sessionName, x, y, grey);
			y += 12;
		} else {
			long t = Math.max(0, Recorder.lastGt - Recorder.startGt);
			double hours = t / 72000.0;
			g.text(this.font, "기록 중: golemlab/" + Recorder.sessionName, x, y, 0xFF7CFC7C); y += 12;
			g.text(this.font, String.format("경과 %d틱 (%.2f시간)", t, hours), x, y, white); y += 12;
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
		if (GolemLabClient.showDetect || GolemLabClient.showSpawn) {
			y += 6;
			g.text(this.font, "파란 상자: 감지 범위 (빨강 = 공황 중)", x, y, 0xFF40C8FF); y += 12;
			g.text(this.font, "주황 상자: 골렘 소환 범위 (17x13x17)", x, y, 0xFFFFB020); y += 12;
			g.text(this.font, "머리 위 막대: 골렘 감지 기억 남은 시간", x, y, grey);
		}
	}

	@Override
	public boolean isPauseScreen() { return false; }
}
