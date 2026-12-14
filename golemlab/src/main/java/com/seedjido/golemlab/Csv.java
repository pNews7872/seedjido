package com.seedjido.golemlab;

import java.io.BufferedWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** One CSV file: header once, then rows. Buffered; flushed by the recorder. */
final class Csv {
	private final BufferedWriter w;
	long rows;

	Csv(Path dir, String name, String header) throws IOException {
		w = Files.newBufferedWriter(dir.resolve(name), StandardCharsets.UTF_8);
		w.write(header);
		w.write('\n');
	}

	void row(Object... v) {
		try {
			for (int i = 0; i < v.length; i++) {
				if (i > 0) w.write(',');
				Object o = v[i];
				if (o == null) continue;
				if (o instanceof Double d) w.write(String.format(java.util.Locale.ROOT, "%.3f", d));
				else if (o instanceof Boolean b) w.write(b ? "1" : "0");
				else {
					String s = o.toString();
					if (s.indexOf(',') >= 0 || s.indexOf('"') >= 0) s = '"' + s.replace("\"", "\"\"") + '"';
					w.write(s);
				}
			}
			w.write('\n');
			rows++;
		} catch (IOException ignored) {}
	}

	void flush() { try { w.flush(); } catch (IOException ignored) {} }
	void close() { try { w.close(); } catch (IOException ignored) {} }
}
