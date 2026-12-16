package com.seedjido.golemlab.client;

import java.util.List;
import java.util.function.Consumer;

import com.seedjido.golemlab.Config;
import com.seedjido.golemlab.RaidDebug;
import com.seedjido.golemlab.RaidLab;
import com.seedjido.golemlab.RaidStats;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;

public class RaidLabScreen extends Screen {
	private static final int[] RATES = {200, 500, 1000, 2000, 5000};
	private static final int[] AUTOS = {0, 5, 10, 20, 50, 100, -1};
	private boolean lastRunning = RaidLab.running, lastScan = RaidLab.blockScanRunning();

	public RaidLabScreen() {
		super(Component.literal("Raid Lab"));
	}

	private int panelX() { return Math.max(this.width - 225, this.width / 2 + 10); }

	private static void onServer(Consumer<MinecraftServer> job) {
		MinecraftServer s = Minecraft.getInstance().getSingleplayerServer();
		if (s != null) s.execute(() -> job.accept(s));
	}

	@Override
	protected void init() {
		if (!"raid".equals(Config.lastScreen)) { Config.lastScreen = "raid"; Config.save(); }
		int w = 210, x = panelX(), y = 6, h = 18, gap = 20;
		boolean single = Minecraft.getInstance().getSingleplayerServer() != null;

		this.addRenderableWidget(Button.builder(Component.literal("나쁜 징조 레벨: " + RaidLab.omenLevel), b -> {
			RaidLab.omenLevel = RaidLab.omenLevel % 5 + 1;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		Button start = Button.builder(Component.literal(RaidLab.running ? "레이드 끝내기 (습격자 제거)" : "레이드 시작 (불길한 병과 같게)"), b -> {
			if (RaidLab.running) onServer(RaidLab::stopRaid); else onServer(RaidLab::startRaid);
		}).bounds(x, y, w, h).build();
		start.active = single;
		this.addRenderableWidget(start);
		y += gap;

		if (!RaidLab.running) {
			Button stop = Button.builder(Component.literal("근처 레이드/징조 강제 종료"), b -> onServer(RaidLab::stopRaid)).bounds(x, y, w, h).build();
			stop.active = single;
			this.addRenderableWidget(stop);
			y += gap;
		}

		int half = w / 2 - 2;
		int at = RaidLab.autoTarget;
		this.addRenderableWidget(Button.builder(Component.literal("자동 반복: " + (at == 0 ? "끔" : at < 0 ? "무제한" : at + "회")), b -> {
			int next = 0;
			for (int i = 0; i < AUTOS.length; i++) if (AUTOS[i] == RaidLab.autoTarget) next = AUTOS[(i + 1) % AUTOS.length];
			RaidLab.autoTarget = next;
			if (next == 0) RaidLab.autoActive = false;
			else if (RaidLab.running) RaidLab.autoActive = true;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, half, h).build());
		y += gap;
		this.addRenderableWidget(Button.builder(Component.literal("낙하 피해 15 이상 자동 처치: " + (RaidLab.autoFinish ? "켬" : "끔")), b -> {
			RaidLab.autoFinish = !RaidLab.autoFinish;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y -= gap;
		Button reset = Button.builder(Component.literal("통계 초기화"), b -> onServer(sv -> RaidStats.resetTotals())).bounds(x + half + 4, y, half, h).build();
		reset.active = single;
		this.addRenderableWidget(reset);
		y += gap * 2;

		String ffLabel = RaidLab.ffAll ? "전부 (전투 포함)" : RaidLab.ffBetween ? "대기 + 웨이브 사이" : "첫 웨이브 전 대기만";
		this.addRenderableWidget(Button.builder(Component.literal("빨리 감기: " + ffLabel), b -> {
			// cycle: waiting only -> + between waves -> everything
			if (RaidLab.ffAll) { RaidLab.ffAll = false; RaidLab.ffBetween = false; }
			else if (RaidLab.ffBetween) RaidLab.ffAll = true;
			else RaidLab.ffBetween = true;
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("빨리 감기 틱 속도: " + RaidLab.ffRate), b -> {
			int next = RATES[0];
			for (int i = 0; i < RATES.length; i++) if (RATES[i] == RaidLab.ffRate) next = RATES[(i + 1) % RATES.length];
			RaidLab.ffRate = next;
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap + 3;

		Button scan = Button.builder(Component.literal("스폰 위치 실시간 검사: " + (RaidLab.liveScan ? "켜짐" : "꺼짐")), b -> {
			RaidLab.liveScan = !RaidLab.liveScan;
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build();
		scan.active = single;
		this.addRenderableWidget(scan);
		y += gap;

		Button save = Button.builder(Component.literal("지금 검사 결과 CSV로 저장"), b -> RaidLab.saveRequested = true).bounds(x, y, w, h).build();
		save.active = single;
		this.addRenderableWidget(save);
		y += gap;

		int sec = RaidLab.showSecond;
		this.addRenderableWidget(Button.builder(Component.literal("표시할 초: " + (sec < 0 ? "전부" : sec + "초 (반경 " + String.format("%.1f", 32.0f * (0.22f * sec - 0.24f)) + ")")), b -> {
			int s = RaidLab.showSecond;
			RaidLab.showSecond = s < 0 ? 15 : s - 1; // 15 .. 0, then back to all (-1)
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("레이드 표시: " + (RaidLab.show ? "켜짐" : "꺼짐")), b -> {
			RaidLab.show = !RaidLab.show;
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		y += gap;

		this.addRenderableWidget(Button.builder(Component.literal("표시 지우기"), b -> RaidLab.clearOverlay()).bounds(x, y, w, h).build());
		y += gap + 3;

		Button blocks = Button.builder(Component.literal(RaidLab.blockScanRunning() ? "블록 검사 중..." : "블록 검사 (머리 위 7칸)"), b -> onServer(RaidLab::startBlockScan)).bounds(x, y, w, h).build();
		blocks.active = single && !RaidLab.blockScanRunning();
		this.addRenderableWidget(blocks);
		y += gap + 3;

		// head-top display switches (left column of the panel, half width)
		int hw = w / 2 - 2;
		y = toggle(x, y, hw, h, "습격자 표시", RaidDebug.showRaiders, v -> RaidDebug.showRaiders = v);
		y = toggle(x + hw + 4, y - gap, hw, h, "주민 표시", RaidDebug.showVillagers, v -> RaidDebug.showVillagers = v);
		y = toggle(x, y, hw, h, "추적 범위·침대", RaidDebug.showRanges, v -> RaidDebug.showRanges = v);
		y = toggle(x + hw + 4, y - gap, hw, h, "액션바", RaidDebug.actionBar, v -> RaidDebug.actionBar = v);
		y = toggle(x, y, hw, h, "줄: 목표", RaidDebug.lineGoal, v -> RaidDebug.lineGoal = v);
		y = toggle(x + hw + 4, y - gap, hw, h, "줄: 대상", RaidDebug.lineTarget, v -> RaidDebug.lineTarget = v);
		y = toggle(x, y, hw, h, "줄: 주민 거리", RaidDebug.lineVillager, v -> RaidDebug.lineVillager = v);
		y = toggle(x + hw + 4, y - gap, hw, h, "줄: 체력", RaidDebug.lineHealth, v -> RaidDebug.lineHealth = v);
		y = toggle(x, y, hw, h, "줄: 마을", RaidDebug.lineVillage, v -> RaidDebug.lineVillage = v);
		y = toggle(x + hw + 4, y - gap, hw, h, "줄: 길", RaidDebug.linePath, v -> RaidDebug.linePath = v);
		y += 6;

		this.addRenderableWidget(Button.builder(Component.literal("← 골렘 화면"), b -> Minecraft.getInstance().setScreenAndShow(new GolemLabScreen())).bounds(x, y, w / 2 - 2, h).build());
		this.addRenderableWidget(Button.builder(Component.literal("닫기"), b -> this.onClose()).bounds(x + w / 2 + 2, y, w / 2 - 2, h).build());
	}

	private int toggle(int x, int y, int w, int h, String label, boolean on, Consumer<Boolean> set) {
		this.addRenderableWidget(Button.builder(Component.literal(label + ": " + (on ? "켬" : "끔")), b -> {
			set.accept(!on);
			Config.save();
			this.rebuildWidgets();
		}).bounds(x, y, w, h).build());
		return y + 20;
	}

	@Override
	public void tick() {
		super.tick();
		if (lastRunning != RaidLab.running || lastScan != RaidLab.blockScanRunning()) {
			lastRunning = RaidLab.running;
			lastScan = RaidLab.blockScanRunning();
			this.rebuildWidgets();
		}
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTick) {
		super.extractRenderState(g, mouseX, mouseY, partialTick);
		int white = 0xFFFFFFFF, grey = 0xFFB0B0B0, yellow = 0xFFFFE040;
		int x = 10, y = 10;
		g.text(this.font, "Raid Lab", x, y, white); y += 14;
		if (Minecraft.getInstance().getSingleplayerServer() == null) {
			g.text(this.font, "싱글플레이 월드에서만 쓸 수 있어요.", x, y, grey);
			return;
		}
		for (String s : RaidLab.status) { g.text(this.font, s, x, y, white); y += 12; }
		if (!RaidLab.message.isEmpty()) { y += 4; g.text(this.font, RaidLab.message, x, y, yellow); y += 12; }
		if (!RaidLab.blockScanText.isEmpty()) { g.text(this.font, RaidLab.blockScanText, x, y, grey); y += 12; }
		List<String> farm = RaidStats.summary;
		if (!farm.isEmpty()) {
			y += 6;
			for (String s : farm) { g.text(this.font, s, x, y, 0xFF80FF80); y += 11; }
		}
		List<String> lines = RaidLab.scanLines;
		if (!lines.isEmpty()) {
			y += 6;
			for (String s : lines) { g.text(this.font, s, x, y, white); y += 11; }
		}
		y += 6;
		g.text(this.font, "초록 가능 · 빨강 바닥/공간 불가 · 파랑 마을 안(8초 이상 남았을 때 금지)", x, y, grey); y += 11;
		g.text(this.font, "주황 높이차 · 보라 청크 · 노란 기둥 중심 · 분홍 점유 POI · 흰 기둥 실제 웨이브", x, y, grey); y += 11;
		g.text(this.font, "하늘색 상자 = 대기 중 찾은 스폰 위치 · 청록 테두리 = 마을 구역", x, y, grey);
	}

	@Override
	public void onClose() {
		Config.save();
		super.onClose();
	}

	@Override
	public boolean isPauseScreen() { return false; }
}
