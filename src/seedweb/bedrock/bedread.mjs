// 베드락 월드 읽기 도구 (순수 자바스크립트, 외부 라이브러리 없음)
//  - db 폴더의 LevelDB(.ldb 표 파일, .log 기록 파일)를 직접 풀어서 열쇠→값을 모음
//  - 베드락 압축: 2 = zlib, 4 = zlib(머리 없음). 0 = 압축 없음
//  - level.dat, 청크의 블록 엔티티(상자·스포너), 고정 스포너 구역(요새·마녀 오두막·바다 신전·전초기지),
//    서브청크 블록(팔레트), 높이맵을 읽음
// 사용: node bedread.mjs <월드 폴더> [출력.json]
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// ---------- 공통 ----------
function varint(b, p) { let r = 0, s = 0, x; do { x = b[p.i++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; }
function decompress(type, data) {
  if (type === 0) return data;
  if (type === 2) return zlib.inflateSync(data);
  if (type === 4) return zlib.inflateRawSync(data);
  throw new Error('압축 방식 ' + type + ' 은 지원 안 함 (snappy 등)');
}

// ---------- LevelDB 표 파일(.ldb / .sst) ----------
function readBlock(buf, off, size) {
  const type = buf[off + size];
  return decompress(type, buf.subarray(off, off + size));
}
function blockEntries(blk, cb) {
  const nRestart = blk.readUInt32LE(blk.length - 4), end = blk.length - 4 - nRestart * 4;
  const p = { i: 0 }; let key = Buffer.alloc(0);
  while (p.i < end) {
    const shared = varint(blk, p), nonShared = varint(blk, p), vlen = varint(blk, p);
    key = Buffer.concat([key.subarray(0, shared), blk.subarray(p.i, p.i + nonShared)]); p.i += nonShared;
    const val = blk.subarray(p.i, p.i + vlen); p.i += vlen;
    cb(key, val);
  }
}
function readTable(file, put) {
  const buf = fs.readFileSync(file);
  if (buf.length < 48) return;
  const foot = buf.subarray(buf.length - 48), p = { i: 0 };
  varint(foot, p); varint(foot, p);              // metaindex
  const io = varint(foot, p), is = varint(foot, p); // index
  const index = readBlock(buf, io, is);
  blockEntries(index, (k, v) => {
    const q = { i: 0 }; const off = varint(v, q), size = varint(v, q);
    let blk; try { blk = readBlock(buf, off, size); } catch (e) { put.err++; return; }
    blockEntries(blk, (ik, val) => {
      const n = ik.length - 8; if (n < 0) return;
      const tag = ik.readBigUInt64LE(n), seq = tag >> 8n, kind = Number(tag & 0xffn);
      put(Buffer.from(ik.subarray(0, n)), kind === 1 ? Buffer.from(val) : null, seq);
    });
  });
}

// ---------- LevelDB 기록 파일(.log) ----------
function readLog(file, put) {
  const buf = fs.readFileSync(file); const recs = []; let cur = null;
  for (let b = 0; b < buf.length; b += 32768) {
    let p = b; const lim = Math.min(b + 32768, buf.length);
    while (p + 7 <= lim) {
      const len = buf.readUInt16LE(p + 4), type = buf[p + 6]; const data = buf.subarray(p + 7, p + 7 + len); p += 7 + len;
      if (type === 0 && len === 0) break;
      if (type === 1) recs.push(Buffer.from(data));
      else if (type === 2) cur = [Buffer.from(data)];
      else if (type === 3 && cur) cur.push(Buffer.from(data));
      else if (type === 4 && cur) { cur.push(Buffer.from(data)); recs.push(Buffer.concat(cur)); cur = null; }
    }
  }
  for (const r of recs) {
    if (r.length < 12) continue;
    let seq = r.readBigUInt64LE(0); const cnt = r.readUInt32LE(8); const p = { i: 12 };
    for (let k = 0; k < cnt && p.i < r.length; k++, seq++) {
      const kind = r[p.i++]; const kl = varint(r, p); const key = Buffer.from(r.subarray(p.i, p.i + kl)); p.i += kl;
      if (kind === 1) { const vl = varint(r, p); put(key, Buffer.from(r.subarray(p.i, p.i + vl)), seq); p.i += vl; }
      else put(key, null, seq);
    }
  }
}
export function openDb(dir) {
  const map = new Map(); // 열쇠(16진) -> {seq, val}
  const put = (k, v, seq) => { const h = k.toString('latin1'); const o = map.get(h); if (!o || o.seq < seq) map.set(h, { seq, val: v }); };
  put.err = 0;
  for (const f of fs.readdirSync(dir)) {
    const fp = path.join(dir, f);
    if (/\.(ldb|sst)$/.test(f)) readTable(fp, put);
    else if (/\.log$/.test(f)) readLog(fp, put);
  }
  const out = new Map(); for (const [k, o] of map) if (o.val) out.set(k, o.val);
  return { kv: out, errors: put.err };
}

// ---------- 리틀 엔디언 NBT ----------
export function readNBT(buf, p = { i: 0 }) {
  const td = new TextDecoder();
  const str = () => { const n = buf.readUInt16LE(p.i); p.i += 2; const s = td.decode(buf.subarray(p.i, p.i + n)); p.i += n; return s; };
  function pay(t) {
    switch (t) {
      case 1: return buf.readInt8(p.i++);
      case 2: { const v = buf.readInt16LE(p.i); p.i += 2; return v; }
      case 3: { const v = buf.readInt32LE(p.i); p.i += 4; return v; }
      case 4: { const v = buf.readBigInt64LE(p.i); p.i += 8; return v; }
      case 5: { const v = buf.readFloatLE(p.i); p.i += 4; return v; }
      case 6: { const v = buf.readDoubleLE(p.i); p.i += 8; return v; }
      case 7: { const n = buf.readInt32LE(p.i); p.i += 4; const v = buf.subarray(p.i, p.i + n); p.i += n; return v; }
      case 8: return str();
      case 9: { const et = buf[p.i++]; const n = buf.readInt32LE(p.i); p.i += 4; const a = []; for (let k = 0; k < n; k++) a.push(pay(et)); return a; }
      case 10: { const o = {}; for (;;) { const tt = buf[p.i++]; if (tt === 0 || tt === undefined) break; const k = str(); o[k] = pay(tt); } return o; }
      case 11: { const n = buf.readInt32LE(p.i); p.i += 4; const a = []; for (let k = 0; k < n; k++) { a.push(buf.readInt32LE(p.i)); p.i += 4; } return a; }
      case 12: { const n = buf.readInt32LE(p.i); p.i += 4; const a = []; for (let k = 0; k < n; k++) { a.push(buf.readBigInt64LE(p.i)); p.i += 8; } return a; }
    }
    throw new Error('NBT 태그 ' + t);
  }
  const t = buf[p.i++]; str(); return pay(t);
}
function readNBTList(buf) { const out = [], p = { i: 0 }; while (p.i < buf.length) { try { out.push(readNBT(buf, p)); } catch (e) { break; } } return out; }

// ---------- 청크 열쇠 ----------
// x(int32) z(int32) [차원 int32: 1 네더, 2 엔드] 태그(byte) [서브청크 번호 byte]
const CHUNK_TAGS = new Set([43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 118, 119]);
export function parseChunkKey(k) {
  const r = parseChunkKey0(k);
  if (!r || !CHUNK_TAGS.has(r.tag) || Math.abs(r.x) > 2000000 || Math.abs(r.z) > 2000000 || r.dim < 0 || r.dim > 2) return null;
  return r;
}
function parseChunkKey0(k) {
  const b = Buffer.from(k, 'latin1'); const L = b.length;
  if (L === 9 || L === 10) return { x: b.readInt32LE(0), z: b.readInt32LE(4), dim: 0, tag: b[8], sub: L === 10 ? b.readInt8(9) : null };
  if (L === 13 || L === 14) return { x: b.readInt32LE(0), z: b.readInt32LE(4), dim: b.readInt32LE(8), tag: b[12], sub: L === 14 ? b.readInt8(13) : null };
  return null;
}
// 서브청크(태그 47): 팔레트 블록 4096개 (순서 x, z, y)
export function readSubChunk(v) {
  const p = { i: 0 }; const ver = v[p.i++]; let n = 1, yIdx = null;
  if (ver === 8 || ver === 9) { n = v[p.i++]; if (ver === 9) yIdx = v.readInt8(p.i++); } else if (ver !== 1) return null;
  const layers = [];
  for (let s = 0; s < n; s++) {
    const hdr = v[p.i++], bits = hdr >> 1; const idx = new Uint16Array(4096);
    if (bits > 0) {
      const per = Math.floor(32 / bits), words = Math.ceil(4096 / per), mask = (1 << bits) - 1;
      for (let w = 0; w < words; w++) { const x = v.readUInt32LE(p.i + w * 4); for (let j = 0; j < per; j++) { const k = w * per + j; if (k < 4096) idx[k] = (x >>> (j * bits)) & mask; } }
      p.i += words * 4;
    }
    const psize = bits > 0 ? v.readInt32LE(p.i) : 1; if (bits > 0) p.i += 4;
    const pal = []; for (let k = 0; k < psize; k++) pal.push(readNBT(v, p));
    layers.push({ idx, pal });
  }
  return { yIdx, layers };
}
// 고정 스포너 구역(태그 57): 1 네더 요새, 2 마녀 오두막, 3 바다 신전, 5 약탈자 전초기지
const HS = { 1: 'fortress', 2: 'swamp_hut', 3: 'monument', 4: 'cat', 5: 'outpost' };
function readHardcoded(v) {
  const n = v.readInt32LE(0), out = []; let p = 4;
  for (let k = 0; k < n && p + 25 <= v.length; k++, p += 25) out.push({ type: HS[v[p + 24]] || v[p + 24], box: [0, 1, 2, 3, 4, 5].map(j => v.readInt32LE(p + j * 4)) });
  return out;
}

// ---------- level.dat ----------
export function readLevelDat(file) { const b = fs.readFileSync(file); return readNBT(b.subarray(8)); }

// ---------- 전체 요약 ----------
const WANT_BLOCKS = new Set(['minecraft:bell', 'minecraft:obsidian', 'minecraft:crying_obsidian', 'minecraft:end_portal_frame', 'minecraft:mob_spawner', 'minecraft:trial_spawner', 'minecraft:vault', 'minecraft:lodestone', 'minecraft:reinforced_deepslate', 'minecraft:cauldron', 'minecraft:dark_prismarine', 'minecraft:sponge', 'minecraft:wet_sponge']);
export function summarize(worldDir, opts = {}) {
  const lv = fs.existsSync(path.join(worldDir, 'level.dat')) ? readLevelDat(path.join(worldDir, 'level.dat')) : null;
  const { kv, errors } = openDb(path.join(worldDir, 'db'));
  const res = { seed: lv ? String(lv.RandomSeed) : null, version: lv && lv.lastOpenedWithVersion ? lv.lastOpenedWithVersion.join('.') : null,
    name: lv && lv.LevelName, chunks: 0, chunkList: [], chests: [], spawners: [], hardcoded: [], blocks: {}, dbErrors: errors, heights: {} };
  const seenChunk = new Set();
  for (const [k, v] of kv) {
    const c = parseChunkKey(k); if (!c) continue;
    const ck = c.dim + ':' + c.x + ',' + c.z;
    if (true) { if (!seenChunk.has(ck)) { seenChunk.add(ck); res.chunks++; res.chunkList.push([c.dim, c.x, c.z]); } }
    try {
      if (c.tag === 49) for (const be of readNBTList(v)) {
        const id = be.id, o = { dim: c.dim, id, x: be.x, y: be.y, z: be.z };
        if (be.LootTable !== undefined) { o.loot = be.LootTable; o.lootSeed = String(be.LootTableSeed); }
        if (/Chest|Barrel|ShulkerBox|Dispenser|DecoratedPot|BrushableBlock/i.test(id)) res.chests.push(o);
        if (/^(Cauldron|FlowerPot|Bell|CreakingHeart|BrewingStand|Skull)$/.test(id)) (res.blocks['be_' + id] = res.blocks['be_' + id] || []).push([c.dim, be.x, be.y, be.z]);   // 블록 개체: 청크 블록 정보가 없어도 남아 있음
        if (/MobSpawner|TrialSpawner/i.test(id)) { o.mob = be.EntityIdentifier || (be.SpawnData && be.SpawnData.TypeId) || ''; res.spawners.push(o); }
      } else if (c.tag === 57) { for (const h of readHardcoded(v)) res.hardcoded.push({ dim: c.dim, ...h }); }
      else if (c.tag === 47 && opts.blocks !== false) {
        const sc = readSubChunk(v); if (!sc) continue; const sy = (sc.yIdx !== null ? sc.yIdx : c.sub) * 16; const L = sc.layers[0]; if (!L) continue;
        if (L.pal.some(e => /^minecraft:purpur_(block|pillar)$/.test(e.name))) (res.blocks.purpur_sub = res.blocks.purpur_sub || []).push([c.dim, c.x, sy, c.z]);   // 엔드 시티: 보라색 블록이 있는 하위 청크
        const want = L.pal.map(e => WANT_BLOCKS.has(e.name) || (opts.extra && opts.extra.has(e.name)));
        if (!want.some(Boolean)) continue;
        for (let i = 0; i < 4096; i++) if (want[L.idx[i]]) {
          const nm = L.pal[L.idx[i]].name.replace('minecraft:', ''), x = c.x * 16 + (i >> 8), z = c.z * 16 + ((i >> 4) & 15), y = sy + (i & 15);
          (res.blocks[nm] = res.blocks[nm] || []).push([c.dim, x, y, z]);
        }
      } else if (c.tag === 43 && c.dim === 0 && opts.heights) {   // Data3D: 높이맵 256칸 (int16, 최소 높이 -64 기준)
        const hs = []; for (let i = 0; i < 256; i++) hs.push(v.readInt16LE(i * 2) - 64); res.heights[c.x + ',' + c.z] = hs;
      }
    } catch (e) { res.dbErrors++; }
  }
  return res;
}

if (process.argv[1] && process.argv[1].endsWith('bedread.mjs')) {
  const dir = process.argv[2]; if (!dir) { console.log('사용: node bedread.mjs <월드 폴더> [출력.json]'); process.exit(1); }
  const r = summarize(dir);
  console.log(`시드 ${r.seed} · 버전 ${r.version} · 청크 ${r.chunks} · 상자 ${r.chests.length} · 스포너 ${r.spawners.length} · 고정 스포너 구역 ${r.hardcoded.length} · 읽기 오류 ${r.dbErrors}`);
  for (const [n, a] of Object.entries(r.blocks)) console.log(`  ${n}: ${a.length}`);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(r, (k, v) => typeof v === 'bigint' ? String(v) : v));
}
