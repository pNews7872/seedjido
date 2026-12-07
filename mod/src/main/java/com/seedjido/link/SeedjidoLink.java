package com.seedjido.link;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.server.MinecraftServer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Seed Map Link: a tiny HTTP server on 127.0.0.1 that tells seedjido.com
 * where the player is. It only listens on this computer and only answers
 * pages from seedjido.com (and local test pages).
 */
public class SeedjidoLink implements ClientModInitializer {
	public static final int PORT = 25599;
	static final Logger LOG = LoggerFactory.getLogger("seedjido_link");
	static String mcVersion = "?";
	static String modVersion = "?";

	@Override
	public void onInitializeClient() {
		FabricLoader fl = FabricLoader.getInstance();
		fl.getModContainer("minecraft").ifPresent(c -> mcVersion = c.getMetadata().getVersion().getFriendlyString());
		fl.getModContainer("seedjido_link").ifPresent(c -> modVersion = c.getMetadata().getVersion().getFriendlyString());
		Thread t = new Thread(SeedjidoLink::serve, "seedjido-link");
		t.setDaemon(true);
		t.start();
	}

	static void serve() {
		try (ServerSocket ss = new ServerSocket()) {
			ss.setReuseAddress(true);
			ss.bind(new InetSocketAddress(InetAddress.getLoopbackAddress(), PORT));
			LOG.info("Seed Map Link listening on http://127.0.0.1:{}", PORT);
			while (true) {
				Socket s = ss.accept();
				Thread h = new Thread(() -> handle(s), "seedjido-link-req");
				h.setDaemon(true);
				h.start();
			}
		} catch (Exception e) {
			LOG.warn("Seed Map Link could not start on port {}: {}", PORT, e.toString());
		}
	}

	static boolean allowed(String origin) {
		if (origin == null) return true; // not a browser page (curl etc.)
		String o = origin.toLowerCase(Locale.ROOT);
		return o.equals("https://seedjido.com") || o.equals("https://www.seedjido.com")
			|| o.startsWith("http://localhost:") || o.equals("http://localhost")
			|| o.startsWith("http://127.0.0.1:") || o.equals("http://127.0.0.1")
			|| o.endsWith(".claudeusercontent.com");
	}

	static void handle(Socket s) {
		try (s) {
			s.setSoTimeout(3000);
			BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.ISO_8859_1));
			String first = in.readLine();
			if (first == null) return;
			String origin = null;
			String line;
			while ((line = in.readLine()) != null && !line.isEmpty()) {
				int c = line.indexOf(':');
				if (c > 0 && line.substring(0, c).trim().equalsIgnoreCase("origin")) origin = line.substring(c + 1).trim();
			}
			String[] parts = first.split(" ");
			String method = parts.length > 0 ? parts[0] : "";
			String path = parts.length > 1 ? parts[1] : "/";
			int q = path.indexOf('?');
			if (q >= 0) path = path.substring(0, q);

			StringBuilder head = new StringBuilder();
			String body = "";
			String status;
			if (!allowed(origin)) {
				status = "403 Forbidden";
			} else if (method.equals("OPTIONS")) {
				status = "204 No Content";
			} else if (method.equals("GET") && (path.equals("/state") || path.equals("/"))) {
				status = "200 OK";
				body = state();
				head.append("Content-Type: application/json; charset=utf-8\r\n");
			} else {
				status = "404 Not Found";
			}
			if (origin != null && allowed(origin)) {
				head.append("Access-Control-Allow-Origin: ").append(origin).append("\r\n");
				head.append("Vary: Origin\r\n");
				head.append("Access-Control-Allow-Methods: GET, OPTIONS\r\n");
				head.append("Access-Control-Allow-Headers: *\r\n");
				head.append("Access-Control-Allow-Private-Network: true\r\n");
				head.append("Access-Control-Allow-Local-Network: true\r\n");
			}
			byte[] b = body.getBytes(StandardCharsets.UTF_8);
			String resp = "HTTP/1.1 " + status + "\r\n" + head + "Cache-Control: no-store\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n";
			OutputStream out = s.getOutputStream();
			out.write(resp.getBytes(StandardCharsets.ISO_8859_1));
			out.write(b);
			out.flush();
		} catch (Exception ignored) {
		}
	}

	static String esc(String v) {
		return v.replace("\\", "\\\\").replace("\"", "\\\"");
	}

	static String state() {
		Minecraft mc = Minecraft.getInstance();
		LocalPlayer p = mc.player;
		String base = "\"v\":1,\"edition\":\"java\",\"mc\":\"" + esc(mcVersion) + "\",\"mod\":\"" + esc(modVersion) + "\"";
		if (p == null || mc.level == null) return "{" + base + ",\"inGame\":false}";
		String dim = mc.level.dimension().toString();
		int i = dim.lastIndexOf(" / ");
		if (i >= 0) dim = dim.substring(i + 3, dim.endsWith("]") ? dim.length() - 1 : dim.length());
		String seed = "null";
		try {
			MinecraftServer srv = mc.getSingleplayerServer();
			if (srv != null) seed = "\"" + srv.overworld().getSeed() + "\"";
		} catch (Throwable ignored) {
		}
		return String.format(Locale.ROOT,
			"{%s,\"inGame\":true,\"x\":%.3f,\"y\":%.3f,\"z\":%.3f,\"yaw\":%.2f,\"pitch\":%.2f,\"dim\":\"%s\",\"seed\":%s}",
			base, p.getX(), p.getY(), p.getZ(), p.getYRot(), p.getXRot(), esc(dim), seed);
	}
}
