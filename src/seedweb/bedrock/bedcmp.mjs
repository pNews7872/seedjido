// 베드락 월드 파일과 사이트 계산(베드락 모드) 대조
// 사용: node bedcmp.mjs <월드 폴더>
import fs from 'fs'; import { summarize } from './bedread.mjs';
import { execSync } from 'child_process';
let world = process.argv[2];
if (/\.(mcworld|zip)$/i.test(world)) {   // 내보낸 월드 파일(.mcworld)은 zip이라 풀어서 읽음
  const dir = '/tmp/bedworld_' + Date.now(); fs.mkdirSync(dir); execSync(`unzip -q -o "${world}" -d ${dir}`);
  const find = d => fs.existsSync(d + '/level.dat') ? d : fs.readdirSync(d).map(f => d + '/' + f).filter(f => fs.statSync(f).isDirectory()).map(find).find(Boolean);
  world = find(dir);
}
const R = summarize(world);
console.log(`시드 ${R.seed} · 버전 ${R.version} · 청크 ${R.chunks} · 상자 ${R.chests.length} · 고정 스포너 구역 ${R.hardcoded.length}`);
const buf = fs.readFileSync(new URL('../seed3.wasm', import.meta.url)); let mem;
const fdw = (fd, iov, n, nw) => { const v = new DataView(mem.buffer); let t = 0; for (let i = 0; i < n; i++) t += v.getUint32(iov + i * 8 + 4, true); v.setUint32(nw, t, true); return 0; };
const st = new Proxy({ fd_write: fdw }, { get: (o, k) => o[k] || (() => 0) });
const { instance } = await WebAssembly.instantiate(buf, { wasi_snapshot_preview1: st, env: st }); const ex = instance.exports; mem = ex.memory;
const seed = BigInt.asUintN(64, BigInt(R.seed)); const lo = Number(seed & 0xffffffffn), hi = Number(seed >> 32n);
const MCV = +(process.env.MCV || 35); ex.set_mcv(MCV); ex.set_ed(1); if (ex.set_bedexact) ex.set_bedexact(process.env.EXACT === undefined ? 1 : +process.env.EXACT);
// 근거 → 구조물 종류 (상자 표 이름, 고정 스포너 구역, 종)
const LOOT2ST = [[/village\//, 5], [/ruined_portal/, 11], [/shipwreck/, 7], [/desert_pyramid/, 1], [/jungle_temple/, 2], [/igloo/, 4], [/pillager_outpost/, 10],
  [/buried_?treasure/, 14], [/abandoned_camp/, 26], [/trail_ruins/, 24], [/ocean_ruins/, 6], [/underwater_ruin/, 6], [/woodland_mansion/, 9], [/stronghold/, 27], [/nether_bridge/, 18], [/bastion/, 19], [/end_city/, 21], [/ancient_city/, 13], [/trial_chambers/, 25], [/abandoned_mineshaft/, 15]];
const NAME = { 24: '길의 잔해', 26: '버려진 캠프', 1: '사막 피라미드', 2: '정글 사원', 3: '마녀 오두막', 4: '이글루', 5: '마을', 6: '바다 유적', 7: '난파선', 8: '바다 신전', 9: '삼림 대저택', 10: '전초기지', 11: '폐허가 된 차원문', 12: '네더 폐허 차원문', 13: '고대 도시', 14: '묻힌 보물', 15: '폐광', 18: '네더 요새', 19: '보루 잔해', 21: '엔드 도시', 25: '시련의 방', 27: '엔드 유적' };
const ev = []; // {st, dim, x, z, src}
for (const c of R.chests) if (c.loot) { const m = LOOT2ST.find(([re]) => re.test(c.loot)); if (m) ev.push({ st: m[1] === 11 && c.dim === 1 ? 12 : m[1], dim: c.dim, x: c.x, z: c.z, src: c.loot.split('/').pop() }); }
for (const h of R.hardcoded) { const st = { fortress: 18, swamp_hut: 3, monument: 8, outpost: 10 }[h.type]; if (st) ev.push({ st, dim: h.dim, x: (h.box[0] + h.box[3]) >> 1, z: (h.box[2] + h.box[5]) >> 1, src: '고정 스포너 구역' }); }
for (const b of (R.blocks.bell || [])) ev.push({ st: 5, dim: b[0], x: b[1], z: b[3], src: '종' });
for (const s of (R.spawners || [])) if (/cave_spider/.test(s.mob || '')) ev.push({ st: 15, dim: s.dim, x: s.x, z: s.z, src: '동굴 거미 스포너' });
{ const bells = [...(R.blocks.bell || []), ...(R.blocks.be_Bell || [])], pots = R.blocks.be_FlowerPot || [];
  for (const b of [...(R.blocks.cauldron || []), ...(R.blocks.be_Cauldron || [])]) if (!bells.some(q => Math.hypot(q[1] - b[1], q[3] - b[3]) < 150) && pots.some(q => Math.hypot(q[1] - b[1], q[3] - b[3]) < 10) && !(R.blocks.be_BrewingStand || []).some(q => Math.hypot(q[1] - b[1], q[3] - b[3]) < 10) && !R.chests.some(c => c.loot && /woodland_mansion/.test(c.loot) && Math.hypot(c.x - b[1], c.z - b[3]) < 120)) ev.push({ st: 3, dim: b[0], x: b[1], z: b[3], src: '가마솥+화분' }); }
for (const b of (R.blocks.be_Bell || [])) ev.push({ st: 5, dim: b[0], x: b[1], z: b[3], src: '종' });
for (const k of ['sponge', 'wet_sponge', 'dark_prismarine']) for (const b of (R.blocks[k] || [])) ev.push({ st: 8, dim: b[0], x: b[1], z: b[3], src: '젖은 스펀지' });
// 탐험한 범위
const ext = {}; for (const [d, x, z] of R.chunkList) { const e = ext[d] || (ext[d] = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, set: new Set() }); e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.z0 = Math.min(e.z0, z); e.z1 = Math.max(e.z1, z); e.set.add(x + ',' + z); }
const DIMN = { 0: 0, 1: -1, 2: 1 };
const sts = [...new Set(ev.map(e => e.st + ':' + e.dim))];
const ALL = { 0: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 24, 25, 26], 1: [18, 19, 12], 2: [21] };
for (const d of Object.keys(ext).map(Number)) {
  const e = ext[d]; ex.set_seed_dim(lo, hi, MCV, DIMN[d]);
  console.log(`\n== 차원 ${d === 0 ? '오버월드' : d === 1 ? '네더' : '엔드'} · 탐험 청크 ${e.set.size} (청크 ${e.x0}..${e.x1}, ${e.z0}..${e.z1})`);
  for (const sid of ALL[d] || []) {
    const n = ex.structs_rect(sid, e.x0 * 16 - 256, e.z0 * 16 - 256, e.x1 * 16 + 256, e.z1 * 16 + 256, 2048);
    const a = n > 0 ? new Int32Array(mem.buffer, ex.rect_ptr(), n * 4).slice() : [];
    const all = []; for (let k = 0; k < n; k++) all.push([a[k * 4], a[k * 4 + 2]]);
    const pred = all.filter(p => e.set.has((p[0] >> 4) + ',' + (p[1] >> 4)));
    const raw = ev.filter(q => q.st === sid && q.dim === d), span = sid === 13 ? 200 : sid === 25 ? 150 : sid === 5 ? 120 : sid === 8 ? 100 : sid === 15 ? 100 : sid === 18 ? 170 : sid === 21 ? 150 : 64, evs = [];
    for (const q of raw) { const g = evs.find(e => Math.hypot(e.x - q.x, e.z - q.z) < span); if (g) g.n++; else evs.push({ ...q, n: 1 }); }
    if (!pred.length && !evs.length) continue;
    const lines = []; let hit = 0;
    for (const q of evs) { let best = null; for (const p of all) { const dd = Math.hypot(q.x - p[0], q.z - p[1]); if (!best || dd < best.d) best = { d: dd, p }; }
      if (best && best.d < span) { hit++; q.ok = best.p; lines.push(`   맞음 월드 ${q.x},${q.z} ↔ 계산 ${best.p[0]},${best.p[1]} (${q.src}, ${Math.round(best.d)}칸)`); }
      else lines.push(`   계산에 없음: 월드 ${q.x},${q.z} (${q.src})${best ? ' · 가장 가까운 계산 ' + Math.round(best.d) + '칸' : ''}`); }
    const noev = pred.filter(p => !evs.some(q => Math.hypot(q.x - p[0], q.z - p[1]) < span));
    for (const p of noev) lines.push(`   월드에 근거 없음: 계산 ${p[0]},${p[1]}`);
    console.log(` ${NAME[sid] || sid}: 월드 근거 ${evs.length} · 계산과 맞음 ${hit} · 계산에 없음 ${evs.length - hit} · 탐험한 곳의 계산 중 근거 없음 ${noev.length}`);
    for (const l of lines.filter(l => !l.startsWith('   맞음') || process.env.ALL).slice(0, +(process.env.LINES || 12))) console.log(l);
  }
}
