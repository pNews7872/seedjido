var JIG_SRC = "// \uc870\uac01 \uc870\ub9bd\uc2dd(\uc9c0\uadf8\uc18c) \uad6c\uc870\ubb3c \uc870\ub9bd\uae30 \u2014 \uc790\ubc14 \uc5d0\ub514\uc158 JigsawPlacement\ub97c \uadf8\ub300\ub85c \ub530\ub77c \ud568.\n// \uc9c0\uae08\uc740 \uace0\ub300 \ub3c4\uc2dc(\ubaa8\ub4e0 \uc870\uac01 rigid, \ub192\uc774 \uace0\uc815)\uc5d0 \ud544\uc694\ud55c \ubd80\ubd84\ub9cc \uad6c\ud604.\n// data = { T: {\ud15c\ud50c\ub9bf \uc774\ub984: {s:[\ud06c\uae30], j:[[x,y,z,front,top,name,target,pool,joint,selPri,placePri]], c:[[x,y,z,lootTable,block]]}},\n//          P: {\ud480 \uc774\ub984: {fb: \ub300\uccb4 \ud480, el: [[\uac00\uc911\uce58, \uc694\uc18c]]}} }\n\n// ---------- \uc790\ubc14 Random (LegacyRandomSource) ----------\nconst M48 = (1n << 48n) - 1n, MUL = 0x5DEECE66Dn;\nclass JRandom {\n  constructor(seed) { this.setSeed(seed); }\n  setSeed(seed) { const v = (BigInt.asUintN(64, BigInt(seed)) ^ MUL) & M48; this.h = Number(v >> 24n); this.l = Number(v & 0xffffffn); }   // 48\ube44\ud2b8\ub97c 24\ube44\ud2b8 \ub458\ub85c (\ud070 \uc815\uc218\ubcf4\ub2e4 \ube60\ub984)\n  next(bits) {\n    const x = this.l * 0xECE66D + 11, l = x % 16777216, y = this.h * 0xECE66D + this.l * 0x5DE + (x - l) / 16777216, h = y % 16777216; this.l = l; this.h = h;\n    return bits === 31 ? h * 128 + (l >>> 17) : bits === 32 ? (h * 256 + (l >>> 16)) | 0 : Math.floor((h * 16777216 + l) / 2 ** (48 - bits));\n  }\n  nextInt(bound) {\n    if ((bound & (bound - 1)) === 0) return Math.floor(this.next(31) / (2147483648 / bound));\n    let i, j;\n    do { i = this.next(31); j = i % bound; } while (((i - j + (bound - 1)) | 0) < 0);\n    return j;\n  }\n  nextLong() { return BigInt.asIntN(64, (BigInt(this.next(32)) << 32n) + BigInt(this.next(32))); }\n  // WorldgenRandom.setLargeFeatureSeed\n  setLargeFeatureSeed(worldSeed, cx, cz) {\n    this.setSeed(worldSeed);\n    const a = this.nextLong(), b = this.nextLong();\n    this.setSeed(BigInt.asIntN(64, BigInt(cx) * a) ^ BigInt.asIntN(64, BigInt(cz) * b) ^ BigInt.asIntN(64, BigInt(worldSeed)));\n  }\n}\n// Mth.getSeed(x, y, z)\nfunction mthSeed(x, y, z) {\n  let l = BigInt.asIntN(64, BigInt(Math.imul(x, 3129871)) ^ (BigInt(z) * 116129781n) ^ BigInt(y));\n  l = BigInt.asIntN(64, l * l * 42317861n + l * 11n);\n  return l >> 16n;\n}\n// \ud480 \ubcc4\uce6d (\uc2dc\ub828\uc758 \ubc29 \uc0dd\uc131\uae30 \ubab9 \uc885\ub958): RandomSource.create(seed).forkPositional().at(pos)\nfunction aliasLookup(aliases, worldSeed, pos) {\n  const map = {};\n  if (!aliases || !aliases.length) return map;\n  const r0 = new JRandom(worldSeed), fs = r0.nextLong();\n  const r = new JRandom(BigInt.asIntN(64, mthSeed(pos[0], pos[1], pos[2]) ^ fs));\n  const pick = list => { const tot = list.reduce((a, b) => a + b.weight, 0); let i = r.nextInt(tot); for (const e of list) { i -= e.weight; if (i < 0) return e.data; } };\n  const res = b => {\n    const t = b.type.replace('minecraft:', '');\n    if (t === 'direct') map[b.alias.replace('minecraft:', '')] = b.target.replace('minecraft:', '');\n    else if (t === 'random') map[b.alias.replace('minecraft:', '')] = pick(b.targets).replace('minecraft:', '');\n    else if (t === 'random_group') pick(b.groups).forEach(res);\n  };\n  aliases.forEach(res);\n  return map;\n}\nfunction shuffleFU(a, rnd) { for (let i = a.length; i-- !== 0;) { const p = rnd.nextInt(i + 1); const t = a[i]; a[i] = a[p]; a[p] = t; } return a; }\nfunction shuffle(list, rnd) { for (let i = list.length; i > 1; i--) { const k = rnd.nextInt(i); const t = list[i - 1]; list[i - 1] = list[k]; list[k] = t; } return list; }\n\n// ---------- \ubc29\ud5a5\u00b7\ud68c\uc804 ----------\nconst ROTS = [0, 1, 2, 3];   // NONE, CLOCKWISE_90, CLOCKWISE_180, COUNTERCLOCKWISE_90\nconst HORIZ = ['north', 'east', 'south', 'west'];\nconst OPP = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };\nconst STEP = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };\nfunction rotDir(d, r) { const i = HORIZ.indexOf(d); return i < 0 ? d : HORIZ[(i + r) % 4]; }\nfunction rotPos(x, y, z, r) { return r === 0 ? [x, y, z] : r === 1 ? [-z, y, x] : r === 2 ? [-x, y, -z] : [z, y, -x]; }\n\n// ---------- \ud480 \uc694\uc18c ----------\nfunction makeAssembler(data) {\n  const T = data.T, P = data.P;\n  const pools = {};\n  for (const [k, p] of Object.entries(P)) { const list = []; for (const [w, e] of p.el) for (let i = 0; i < w; i++) list.push(e); pools[k] = { list, fb: p.fb }; }\n  if (!pools.empty) pools.empty = { list: [], fb: 'empty' };\n  const getPool = (name) => pools[name.replace('minecraft:', '')] || null;\n  const ySpan = e => e.t === 's' ? T[e.l].s[1] : e.t === 'l' ? Math.max(...e.e.map(ySpan)) : 1;\n  const maxSize = p => { if (p.max === undefined) p.max = Math.max(0, ...p.list.filter(e => e.t !== 'e').map(ySpan)); return p.max; };\n\n  function tmplBox(name, pos, r) {\n    const s = T[name].s, a = rotPos(0, 0, 0, r), b = rotPos(s[0] - 1, s[1] - 1, s[2] - 1, r);\n    return [Math.min(a[0], b[0]) + pos[0], Math.min(a[1], b[1]) + pos[1], Math.min(a[2], b[2]) + pos[2], Math.max(a[0], b[0]) + pos[0], Math.max(a[1], b[1]) + pos[1], Math.max(a[2], b[2]) + pos[2]];\n  }\n  function elBox(el, pos, r) {\n    if (el.t === 's') return tmplBox(el.l, pos, r);\n    if (el.t === 'l') { let bb = null; for (const e of el.e) { const b = elBox(e, pos, r); bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.min(bb[2], b[2]), Math.max(bb[3], b[3]), Math.max(bb[4], b[4]), Math.max(bb[5], b[5])] : b; } return bb; }\n    if (el.t === 'f') return [pos[0], pos[1], pos[2], pos[0], pos[1], pos[2]];\n    return [pos[0], pos[1], pos[2], pos[0], pos[1], pos[2]];\n  }\n  // \uc870\uac01 \ud6c4\ubcf4\uc758 \uc5f0\uacb0 \uc790\ub9ac(\uc6d0\uc810 \uae30\uc900)\ub294 \ud68c\uc804\ub9c8\ub2e4 \ud55c \ubc88\ub9cc \ub9cc\ub4e4\uc5b4 \ub460. \uc11e\ub294 \uac83\uc740 \ubd80\ub974\ub294 \ucabd\uc5d0\uc11c\n  const baseMemo = new Map();\n  function baseJigsaws(el, r) {\n    let m = baseMemo.get(el); if (!m) baseMemo.set(el, m = []); if (m[r]) return m[r];\n    let e = el; while (e.t === 'l') e = e.e[0];\n    const list = e.t !== 's' ? shuffledJigsaws(e, [0, 0, 0], r, null) : T[e.l].j.map(j => {\n      const front = rotDir(j[3], r), top = rotDir(j[4], r);\n      return { p: rotPos(j[0], j[1], j[2], r), front, top, name: j[5], target: j[6], pool: j[7], joint: j[8] || (front === 'up' || front === 'down' ? 'rollable' : 'aligned'), sel: j[9], place: j[10] };\n    });\n    list.mixed = list.some(q => q.sel !== list[0].sel); return m[r] = list;\n  }\n  // \ud68c\uc804\u00b7\uc774\ub3d9\ud55c \uc9c0\uadf8\uc18c \ubaa9\ub85d\uc744 \uc11e\uc5b4\uc11c \ub3cc\ub824\uc90c (\uc790\ubc14\uc640 \uac19\uc740 \ub09c\uc218 \uc18c\ube44)\n  function shuffledJigsaws(el, pos, r, rnd) {\n    if (el.t === 'l') return shuffledJigsaws(el.e[0], pos, r, rnd);\n    if (el.t === 'f') return [{ p: [...pos], front: 'down', top: 'south', name: 'minecraft:bottom', target: 'minecraft:empty', pool: 'empty', joint: 'rollable', sel: 0, place: 0 }];\n    if (el.t !== 's') return [];\n    const list = T[el.l].j.map(j => {\n      const q = rotPos(j[0], j[1], j[2], r);\n      const front = rotDir(j[3], r), top = rotDir(j[4], r);\n      const joint = j[8] || (front === 'up' || front === 'down' ? 'rollable' : 'aligned');\n      return { p: [q[0] + pos[0], q[1] + pos[1], q[2] + pos[2]], front, top, name: j[5], target: j[6], pool: j[7], joint, sel: j[9], place: j[10] };\n    });\n    shuffle(list, rnd);\n    return list.map((v, i) => [v, i]).sort((a, b) => (b[0].sel - a[0].sel) || (a[1] - b[1])).map(v => v[0]);   // \uc120\ud0dd \uc6b0\uc120\uc21c\uc704 \ub0b4\ub9bc\ucc28\uc21c(\uc548\uc815 \uc815\ub82c)\n  }\n  const canAttach = (a, b) => a.front === OPP[b.front] && (a.joint === 'rollable' || a.top === b.top) && a.target === b.name;\n  const inside = (bb, p) => p[0] >= bb[0] && p[0] <= bb[3] && p[1] >= bb[1] && p[1] <= bb[4] && p[2] >= bb[2] && p[2] <= bb[5];\n  // \ube48 \uacf5\uac04 \ubaa8\uc591: \ubc14\uae65 \uc0c1\uc790\uc5d0\uc11c \ub193\uc778 \uc870\uac01 \uc0c1\uc790\ub4e4\uc744 \ube80 \uac83\n  const fits = (shape, bb) => {\n    const c = shape.c;\n    if (bb[0] < c[0] || bb[1] < c[1] || bb[2] < c[2] || bb[3] > c[3] || bb[4] > c[4] || bb[5] > c[5]) return false;\n    for (const r of shape.r) if (bb[3] >= r[0] && bb[0] <= r[3] && bb[4] >= r[1] && bb[1] <= r[4] && bb[5] >= r[2] && bb[2] <= r[5]) return false;\n    return true;\n  };\n\n  // worldSeed: BigInt, (cx, cz) \uc2dc\uc791 \uccad\ud06c, opts: {startPool, startJigsaw, y, maxDepth, maxDist}\n  // opts: {startPool, startJigsaw?, y | yMin..yMax, heightFn?(x,z) \uc9c0\uba74 \ub192\uc774(\uccab \ube48\uce78), maxDepth, maxDist, pad:[\uc544\ub798,\uc704], hack, aliases}\n  return function assemble(worldSeed, cx, cz, opts) {\n    const rnd = new JRandom(0n); rnd.setLargeFeatureSeed(worldSeed, cx, cz);\n    const y0 = opts.yMin !== undefined ? rnd.nextInt(opts.yMax - opts.yMin + 1) + opts.yMin : (opts.y || 0);\n    const pos0 = [cx * 16, y0, cz * 16];\n    const alias = aliasLookup(opts.aliases, worldSeed, pos0);\n    const poolOf = n => { n = n.replace('minecraft:', ''); return getPool(alias[n] || n); };\n    // \uc2dc\uc791 \uc870\uac01: \ubcf4\ud1b5\uc740 \ud68c\uc804 \uba3c\uc800, 1.16 \ubcf4\ub8e8 \uc794\ud574\ub294 \uc870\uac01\uc744 \uba3c\uc800 \ubf51\uc74c (\uc6d4\ub4dc \ub300\uc870\ub85c \ud655\uc778)\n    const sp = poolOf(opts.startPool);\n    let rot, el0;\n    if (opts.elFirst) { el0 = sp.list[rnd.nextInt(sp.list.length)]; rot = rnd.nextInt(4); }\n    else { rot = rnd.nextInt(4); el0 = sp.list[rnd.nextInt(sp.list.length)]; }\n    for (let q = 0; q < (opts.startSkip || 0); q++) rnd.nextInt(2);   // 1.16 \ubcf4\ub8e8 \uc794\ud574: \uc2dc\uc791 \uc870\uac01\uc744 \ubf51\uc740 \ub4a4 \ub09c\uc218\ub97c \ud55c \ubc88 \ub354 \uc500\n    let bp1 = [...pos0], v = [0, 0, 0];\n    if (opts.startJigsaw) {\n      let jp = null;\n      for (const j of shuffledJigsaws(el0, pos0, rot, rnd)) if (j.name === opts.startJigsaw) { jp = j.p; break; }\n      if (!jp) return null;\n      v = [jp[0] - pos0[0], jp[1] - pos0[1], jp[2] - pos0[2]];\n      bp1 = [pos0[0] - v[0], pos0[1] - v[1], pos0[2] - v[2]];\n    }\n    let bb = elBox(el0, bp1, rot);\n    const ci = Math.trunc((bb[3] + bb[0]) / 2), cj = Math.trunc((bb[5] + bb[2]) / 2);\n    const k = opts.heightFn && opts.projectStart ? pos0[1] + opts.heightFn(ci, cj) : bp1[1];\n    const dy = k - (bb[1] + 1);\n    bp1[1] += dy; bb = [bb[0], bb[1] + dy, bb[2], bb[3], bb[4] + dy, bb[5]];\n    const cy = k + v[1];\n    const D = opts.maxDist, pad = opts.pad || [0, 0];\n    const pieces = [{ el: el0, pos: bp1, rot, bb, depth: 0, gld: 1, jn: [] }];\n    const outer = { c: [ci - D, Math.max(cy - D, (opts.minY ?? -64) + pad[0]), cj - D, ci + D, Math.min(cy + D, (opts.maxY ?? 319) - pad[1]), cj + D], r: [bb] };\n    const queue = [{ pc: pieces[0], free: outer, depth: 0, pri: 0, seq: 0 }];\n    let seq = 1;\n    while (queue.length) {\n      // \uc6b0\uc120\uc21c\uc704\uac00 \ub192\uc740 \uac83\ubd80\ud130, \uac19\uc73c\uba74 \uba3c\uc800 \ub4e4\uc5b4\uc628 \uac83\ubd80\ud130\n      let bi = 0; for (let i = 1; i < queue.length; i++) if (queue[i].pri > queue[bi].pri) bi = i;\n      const st = queue.splice(bi, 1)[0];\n      const pc = st.pc, pbb = pc.bb, i0 = pbb[1], pRigid = pc.el.pr !== 't';\n      let own = null;\n      for (const jg of shuffledJigsaws(pc.el, pc.pos, pc.rot, rnd)) {\n        const fs = STEP[jg.front], bp2 = [jg.p[0] + fs[0], jg.p[1] + fs[1], jg.p[2] + fs[2]];\n        const j = jg.p[1] - i0;\n        const pn = jg.pool.replace('minecraft:', '');\n        const pool = poolOf(pn);\n        if (!pool) continue;\n        if (pool.list.length === 0 && (alias[pn] || pn) !== 'empty') continue;\n        const fb = getPool(pool.fb);\n        if (!fb || (fb.list.length === 0 && pool.fb !== 'empty')) continue;\n        const inParent = inside(pbb, bp2);\n        let shape;\n        if (inParent) { if (!own) own = { c: [...pbb], r: [] }; shape = own; } else shape = st.free;\n        let kh = null;\n        const cands = [];\n        // \uc870\uac01 \ud6c4\ubcf4 \uc11e\uae30: 1.16\uc740 fastutil ObjectArrays.shuffle (\uc6d0\uc18c n\uac1c\uba74 \ub09c\uc218 n\ubc88), \uc774\ud6c4 \ubc84\uc804\uc740 \uc790\ubc14 Collections.shuffle (n-1\ubc88)\n        const shufT = opts.fastutil ? shuffleFU : shuffle;\n        if (st.depth !== opts.maxDepth) cands.push(...shufT([...pool.list], rnd));\n        cands.push(...shufT([...fb.list], rnd));\n        let placed = false;\n        for (const el1 of cands) {\n          if (el1.t === 'e') break;\n          const cRigid = el1.pr !== 't';\n          for (const r1 of shuffle([...ROTS], rnd)) {\n            const base = baseJigsaws(el1, r1);\n            if (!base.some(q => canAttach(jg, q))) { for (let i = base.length; i > 1; i--) rnd.nextInt(i); continue; }   // \ubd99\uc744 \uc790\ub9ac\uac00 \uc5c6\uc73c\uba74 \uc11e\ub294 \ub09c\uc218\ub9cc \uc4f0\uace0 \ub118\uae40\n            let js1 = shuffle(base.slice(), rnd);\n            if (base.mixed) js1 = js1.map((v, i) => [v, i]).sort((a, b) => (b[0].sel - a[0].sel) || (a[1] - b[1])).map(v => v[0]);\n            let hack = 0;\n            if (opts.hack) {\n              const b0 = elBox(el1, [0, 0, 0], r1);\n              if (b0[4] - b0[1] + 1 <= 16) for (const q of js1) {\n                const st2 = STEP[q.front], nq = [q.p[0] + st2[0], q.p[1] + st2[1], q.p[2] + st2[2]];\n                if (!inside(b0, nq)) continue;\n                const qp = poolOf(q.pool); if (!qp) continue;\n                const qf = getPool(qp.fb);\n                hack = Math.max(hack, maxSize(qp), qf ? maxSize(qf) : 0);\n              }\n            }\n            for (const j1 of js1) {\n              if (!canAttach(jg, j1)) continue;\n              const bp4 = [bp2[0] - j1.p[0], bp2[1] - j1.p[1], bp2[2] - j1.p[2]];\n              let bb3 = elBox(el1, bp4, r1);\n              const i1 = j1.p[1];\n              let k1;\n              if (pRigid && cRigid) k1 = i0 + (j - i1 + fs[1]);\n              else { if (kh === null) kh = opts.heightFn(jg.p[0], jg.p[2]); k1 = kh - i1; }\n              const l1 = k1 - bb3[1];\n              bb3 = [bb3[0], bb3[1] + l1, bb3[2], bb3[3], bb3[4] + l1, bb3[5]];\n              const pos5 = [bp4[0], bp4[1] + l1, bp4[2]];\n              if (hack > 0) { const i2 = Math.max(hack + 1, bb3[4] - bb3[1]); bb3[4] = Math.max(bb3[4], bb3[1] + i2); }\n              if (!fits(shape, bb3)) continue;\n              shape.r.push(bb3);\n              // \ub545 \ub2e4\ub4ec\uae30(\ube44\uc5b4\ub514\ud30c\uc774\uc5b4)\uc6a9: \ubc14\ub2e5 \ub192\uc774 \ubcf4\uc815\uac12\uacfc \uc5f0\uacb0 \uc9c0\uc810\n              const j1v = j - i1 + fs[1];\n              const gld = cRigid ? pc.gld - j1v : 1;\n              let l2;\n              if (pRigid) l2 = i0 + j;\n              else if (cRigid) l2 = k1 + i1;\n              else { if (kh === null) kh = opts.heightFn(jg.p[0], jg.p[2]); l2 = kh + Math.trunc(j1v / 2); }\n              pc.jn.push([bp2[0], l2 - j + pc.gld, bp2[2]]);\n              const np = { el: el1, pos: pos5, rot: r1, bb: bb3, depth: st.depth + 1, gld, jn: [[jg.p[0], l2 - i1 + gld, jg.p[2]]] };\n              pieces.push(np);\n              if (st.depth + 1 <= opts.maxDepth) queue.push({ pc: np, free: shape, depth: st.depth + 1, pri: jg.place, seq: seq++ });\n              placed = true; break;\n            }\n            if (placed) break;\n          }\n          if (placed) break;\n        }\n      }\n    }\n    return pieces;\n  };\n}\n\n// \uc870\uac01 \ubaa9\ub85d \u2192 \uc0c1\uc790 \ubaa9\ub85d (\uc870\uac01 \uc21c\uc11c, \uc870\uac01 \uc548\uc5d0\uc11c\ub294 \ud15c\ud50c\ub9bf \ube14\ub85d \uc21c\uc11c). \uc0c1\uc790 \uc704\uce58\ub294 \uc6d4\ub4dc \uc88c\ud45c\nfunction piecesChests(data, pieces) {\n  const out = [];\n  const add = (el, pos, r, pi) => {\n    if (el.t === 'l') { for (const e of el.e) add(e, pos, r, pi); return; }\n    if (el.t !== 's') return;\n    for (const c of data.T[el.l].c) { const q = rotPos(c[0], c[1], c[2], r); out.push({ x: q[0] + pos[0], y: q[1] + pos[1], z: q[2] + pos[2], table: c[3], block: c[4], piece: pi }); }\n  };\n  pieces.forEach((p, i) => add(p.el, p.pos, p.rot, i));\n  return out;\n}\n";
const KO = {"i":{"acacia_button":"Bouton en acacia","acacia_door":"Porte en acacia","acacia_fence":"Barrière en acacia","acacia_fence_gate":"Portillon en acacia","acacia_hanging_sign":"Pancarte suspendue en acacia","acacia_leaves":"Feuilles d'acacia","acacia_log":"Bûche d'acacia","acacia_planks":"Planches d'acacia","acacia_pressure_plate":"Plaque de pression en acacia","acacia_sapling":"Pousse d'acacia","acacia_shelf":"Étagère en acacia","acacia_sign":"Pancarte en acacia","acacia_slab":"Dalle en acacia","acacia_stairs":"Escalier en acacia","acacia_trapdoor":"Trappe en acacia","acacia_wall_hanging_sign":"Pancarte suspendue murale en acacia","acacia_wall_sign":"Pancarte murale en acacia","acacia_wood":"Bois d'acacia","activator_rail":"Rails déclencheurs","air":"Air","allium":"Allium","amethyst_block":"Bloc d'améthyste","amethyst_cluster":"Amas d'améthyste","ancient_debris":"Débris antiques","andesite":"Andésite","andesite_slab":"Dalle d'andésite","andesite_stairs":"Escalier en andésite","andesite_wall":"Muret d'andésite","anvil":"Enclume","attached_melon_stem":"Tige de pastèque attachée","attached_pumpkin_stem":"Tige de citrouille attachée","azalea":"Azalée","azalea_leaves":"Feuilles d'azalée","azure_bluet":"Houstonie bleue","bamboo":"Bambou","bamboo_block":"Bloc de bambou","bamboo_button":"Bouton en bambou","bamboo_door":"Porte en bambou","bamboo_fence":"Barrière en bambou","bamboo_fence_gate":"Portillon en bambou","bamboo_hanging_sign":"Pancarte suspendue en bambou","bamboo_mosaic":"Mosaïque de bambou","bamboo_mosaic_slab":"Dalle de mosaïque de bambou","bamboo_mosaic_stairs":"Escalier en mosaïque de bambou","bamboo_planks":"Planches de bambou","bamboo_pressure_plate":"Plaque de pression en bambou","bamboo_sapling":"Pousse de bambou","bamboo_shelf":"Étagère en bambou","bamboo_sign":"Pancarte en bambou","bamboo_slab":"Dalle en bambou","bamboo_stairs":"Escalier en bambou","bamboo_trapdoor":"Trappe en bambou","bamboo_wall_hanging_sign":"Pancarte suspendue murale en bambou","bamboo_wall_sign":"Pancarte murale en bambou","barrel":"Tonneau","barrier":"Barrière invisible","basalt":"Basalte","beacon":"Balise","bedrock":"Bedrock","bee_nest":"Nid d'abeilles","beehive":"Ruche","beetroots":"Betteraves","bell":"Cloche","big_dripleaf":"Grande foliogoutte","big_dripleaf_stem":"Tige de grande foliogoutte","birch_button":"Bouton en bouleau","birch_door":"Porte en bouleau","birch_fence":"Barrière en bouleau","birch_fence_gate":"Portillon en bouleau","birch_hanging_sign":"Pancarte suspendue en bouleau","birch_leaves":"Feuilles de bouleau","birch_log":"Bûche de bouleau","birch_planks":"Planches de bouleau","birch_pressure_plate":"Plaque de pression en bouleau","birch_sapling":"Pousse de bouleau","birch_shelf":"Étagère en bouleau","birch_sign":"Pancarte en bouleau","birch_slab":"Dalle en bouleau","birch_stairs":"Escalier en bouleau","birch_trapdoor":"Trappe en bouleau","birch_wall_hanging_sign":"Pancarte suspendue murale en bouleau","birch_wall_sign":"Pancarte murale en bouleau","birch_wood":"Bois de bouleau","black_banner":"Bannière noire","black_bed":"Lit noir","black_candle":"Bougie noire","black_candle_cake":"Gâteau à bougie noire","black_carpet":"Tapis noir","black_concrete":"Béton noir","black_concrete_powder":"Béton noir en poudre","black_concrete_slab":"Dalle de béton noir","black_concrete_stairs":"Escalier en béton noir","black_glazed_terracotta":"Terre cuite émaillée noire","black_shulker_box":"Boîte de Shulker noire","black_stained_glass":"Verre noir","black_stained_glass_pane":"Vitre noire","black_terracotta":"Terre cuite noire","black_wool":"Laine noire","black_wool_slab":"Dalle de laine noire","black_wool_stairs":"Escalier en laine noire","blackstone":"Roche noire","blackstone_slab":"Dalle de roche noire","blackstone_stairs":"Escalier en roche noire","blackstone_wall":"Muret de roche noire","blast_furnace":"Haut fourneau","blue_banner":"Bannière bleue","blue_bed":"Lit bleu","blue_candle":"Bougie bleue","blue_candle_cake":"Gâteau à bougie bleue","blue_carpet":"Tapis bleu","blue_concrete":"Béton bleu","blue_concrete_powder":"Béton bleu en poudre","blue_concrete_slab":"Dalle de béton bleu","blue_concrete_stairs":"Escalier en béton bleu","blue_glazed_terracotta":"Terre cuite émaillée bleue","blue_ice":"Glace bleue","blue_orchid":"Orchidée bleue","blue_shulker_box":"Boîte de Shulker bleue","blue_stained_glass":"Verre bleu","blue_stained_glass_pane":"Vitre bleue","blue_terracotta":"Terre cuite bleue","blue_wool":"Laine bleue","blue_wool_slab":"Dalle de laine bleue","blue_wool_stairs":"Escalier en laine bleue","bone_block":"Bloc d'os","bookshelf":"Bibliothèque","brain_coral":"Corail cerveau","brain_coral_block":"Bloc de corail cerveau","brain_coral_fan":"Gorgone de corail cerveau","brain_coral_wall_fan":"Gorgone de corail cerveau murale","brewing_stand":"Alambic","brick_slab":"Dalle de briques","brick_stairs":"Escalier en briques","brick_wall":"Muret de briques","bricks":"Briques","brittle_ice":"Glace fragile","brown_banner":"Bannière marron","brown_bed":"Lit marron","brown_candle":"Bougie marron","brown_candle_cake":"Gâteau à bougie marron","brown_carpet":"Tapis marron","brown_concrete":"Béton marron","brown_concrete_powder":"Béton marron en poudre","brown_concrete_slab":"Dalle de béton marron","brown_concrete_stairs":"Escalier en béton marron","brown_glazed_terracotta":"Terre cuite émaillée marron","brown_mushroom":"Champignon brun","brown_mushroom_block":"Bloc de champignon brun","brown_shulker_box":"Boîte de Shulker marron","brown_stained_glass":"Verre marron","brown_stained_glass_pane":"Vitre marron","brown_terracotta":"Terre cuite marron","brown_wool":"Laine marron","brown_wool_slab":"Dalle de laine marron","brown_wool_stairs":"Escalier en laine marron","bubble_column":"Colonne de bulles","bubble_coral":"Corail bulles","bubble_coral_block":"Bloc de corail bulles","bubble_coral_fan":"Gorgone de corail bulles","bubble_coral_wall_fan":"Gorgone de corail bulles murale","budding_amethyst":"Druse d'améthyste","bush":"Buisson","cactus":"Cactus","cactus_flower":"Fleur de cactus","cake":"Gâteau","calcite":"Calcite","calcite_pillar":"Pilier de calcite","calcite_slab":"Dalle de calcite","calcite_stairs":"Escalier en calcite","calcite_wall":"Muret de calcite","calibrated_sculk_sensor":"Capteur sculk calibré","campfire":"Feu de camp","candle":"Bougie","candle_cake":"Gâteau à bougie","carrots":"Carottes","cartography_table":"Table de cartographie","carved_pumpkin":"Citrouille sculptée","cauldron":"Chaudron","cave_air":"Air de caverne","cave_vines":"Lianes des cavernes","cave_vines_plant":"Plante de lianes des cavernes","chain":"Chaîne","chain_command_block":"Bloc de commande en chaîne","cherry_button":"Bouton en cerisier","cherry_door":"Porte en cerisier","cherry_fence":"Barrière en cerisier","cherry_fence_gate":"Portillon en cerisier","cherry_hanging_sign":"Pancarte suspendue en cerisier","cherry_leaves":"Feuilles de cerisier","cherry_log":"Bûche de cerisier","cherry_planks":"Planches de cerisier","cherry_pressure_plate":"Plaque de pression en cerisier","cherry_sapling":"Pousse de cerisier","cherry_shelf":"Étagère en cerisier","cherry_sign":"Pancarte en cerisier","cherry_slab":"Dalle en cerisier","cherry_stairs":"Escalier en cerisier","cherry_trapdoor":"Trappe en cerisier","cherry_wall_hanging_sign":"Pancarte suspendue murale en cerisier","cherry_wall_sign":"Pancarte murale en cerisier","cherry_wood":"Bois de cerisier","chest":"Coffre","chipped_anvil":"Enclume ébréchée","chiseled_bookshelf":"Bibliothèque sculptée","chiseled_cinnabar":"Cinabre sculpté","chiseled_copper":"Cuivre sculpté","chiseled_deepslate":"Ardoise des abîmes sculptée","chiseled_nether_bricks":"Briques du Nether sculptées","chiseled_packed_ice":"Glace compactée sculptée","chiseled_polished_blackstone":"Pierre noire sculptée","chiseled_quartz_block":"Bloc de quartz sculpté","chiseled_red_sandstone":"Grès rouge sculpté","chiseled_resin_bricks":"Briques de résine sculptées","chiseled_sandstone":"Grès sculpté","chiseled_soulshale":"Schiste des âmes sculpté","chiseled_stone_bricks":"Pierre sculptée","chiseled_sulfur":"Soufre sculpté","chiseled_tuff":"Tuf sculpté","chiseled_tuff_bricks":"Tuf taillé sculpté","chorus_flower":"Fleur de chorus","chorus_plant":"Plante de chorus","cinnabar":"Cinabre","cinnabar_brick_slab":"Dalle de cinabre taillé","cinnabar_brick_stairs":"Escalier en cinabre taillé","cinnabar_brick_wall":"Muret de cinabre taillé","cinnabar_bricks":"Cinabre taillé","cinnabar_slab":"Dalle de cinabre","cinnabar_stairs":"Escalier en cinabre","cinnabar_wall":"Muret de cinabre","clay":"Argile","closed_eyeblossom":"Oeilchidée fermée","coal_block":"Bloc de charbon","coal_ore":"Minerai de charbon","coarse_dirt":"Terre stérile","cobbled_deepslate":"Pierres des abîmes","cobbled_deepslate_slab":"Dalle de pierres des abîmes","cobbled_deepslate_stairs":"Escalier en pierres des abîmes","cobbled_deepslate_wall":"Muret de pierres des abîmes","cobblestone":"Pierres","cobblestone_slab":"Dalle de pierres","cobblestone_stairs":"Escalier en pierre","cobblestone_wall":"Muret de pierres","cobweb":"Toile d'araignée","cocoa":"Cacao","command_block":"Bloc de commande","comparator":"Comparateur de redstone","composter":"Composteur","conduit":"Conduit","copper_bars":"Barreaux de cuivre","copper_block":"Bloc de cuivre","copper_bulb":"Ampoule en cuivre","copper_chain":"Chaîne en cuivre","copper_chest":"Coffre en cuivre","copper_door":"Porte en cuivre","copper_golem_statue":"Statue de golem de cuivre","copper_grate":"Grille en cuivre","copper_lantern":"Lanterne en cuivre","copper_ore":"Minerai de cuivre","copper_torch":"Torche de cuivre","copper_trapdoor":"Trappe en cuivre","copper_wall_torch":"Torche de cuivre murale","cornflower":"Bleuet","cracked_deepslate_bricks":"Ardoise des abîmes taillée craquelée","cracked_deepslate_tiles":"Ardoise des abîmes carrelée craquelée","cracked_nether_bricks":"Briques du Nether craquelées","cracked_polished_blackstone_bricks":"Pierre noire taillée craquelée","cracked_stone_bricks":"Pierre taillée craquelée","crafter":"Fabricateur","crafting_table":"Établi","creaking_heart":"Coeur de grinceur","creeper_head":"Tête de Creeper","creeper_wall_head":"Tête de Creeper murale","crimson_button":"Bouton carmin","crimson_door":"Porte carmin","crimson_fence":"Barrière carmin","crimson_fence_gate":"Portillon carmin","crimson_fungus":"Champignon carmin","crimson_hanging_sign":"Pancarte suspendue carmin","crimson_hyphae":"Hyphes carmin","crimson_nylium":"Nylium carmin","crimson_planks":"Planches carmin","crimson_pressure_plate":"Plaque de pression carmin","crimson_roots":"Racines carmin","crimson_shelf":"Étagère carmin","crimson_sign":"Pancarte carmin","crimson_slab":"Dalle carmin","crimson_stairs":"Escalier carmin","crimson_stem":"Tige carmin","crimson_trapdoor":"Trappe carmin","crimson_wall_hanging_sign":"Pancarte suspendue murale carmin","crimson_wall_sign":"Pancarte murale carmin","crying_obsidian":"Obsidienne pleureuse","cut_copper":"Cuivre taillé","cut_copper_slab":"Dalle de cuivre taillé","cut_copper_stairs":"Escalier en cuivre taillé","cut_red_sandstone":"Grès rouge taillé","cut_red_sandstone_slab":"Dalle de grès rouge taillé","cut_sandstone":"Grès taillé","cut_sandstone_slab":"Dalle de grès taillé","cyan_banner":"Bannière cyan","cyan_bed":"Lit cyan","cyan_candle":"Bougie cyan","cyan_candle_cake":"Gâteau à bougie cyan","cyan_carpet":"Tapis cyan","cyan_concrete":"Béton cyan","cyan_concrete_powder":"Béton cyan en poudre","cyan_concrete_slab":"Dalle de béton cyan","cyan_concrete_stairs":"Escalier en béton cyan","cyan_glazed_terracotta":"Terre cuite émaillée cyan","cyan_shulker_box":"Boîte de Shulker cyan","cyan_stained_glass":"Verre cyan","cyan_stained_glass_pane":"Vitre cyan","cyan_terracotta":"Terre cuite cyan","cyan_wool":"Laine cyan","cyan_wool_slab":"Dalle de laine cyan","cyan_wool_stairs":"Escalier en laine cyan","damaged_anvil":"Enclume endommagée","dandelion":"Pissenlit","dark_oak_button":"Bouton en chêne noir","dark_oak_door":"Porte en chêne noir","dark_oak_fence":"Barrière en chêne noir","dark_oak_fence_gate":"Portillon en chêne noir","dark_oak_hanging_sign":"Pancarte suspendue en chêne noir","dark_oak_leaves":"Feuilles de chêne noir","dark_oak_log":"Bûche de chêne noir","dark_oak_planks":"Planches de chêne noir","dark_oak_pressure_plate":"Plaque de pression en chêne noir","dark_oak_sapling":"Pousse de chêne noir","dark_oak_shelf":"Étagère en chêne noir","dark_oak_sign":"Pancarte en chêne noir","dark_oak_slab":"Dalle en chêne noir","dark_oak_stairs":"Escalier en chêne noir","dark_oak_trapdoor":"Trappe en chêne noir","dark_oak_wall_hanging_sign":"Pancarte suspendue murale en chêne noir","dark_oak_wall_sign":"Pancarte murale en chêne noir","dark_oak_wood":"Bois de chêne noir","dark_prismarine":"Prismarine sombre","dark_prismarine_slab":"Dalle de prismarine sombre","dark_prismarine_stairs":"Escalier en prismarine sombre","daylight_detector":"Capteur de lumière","dead_brain_coral":"Corail cerveau mort","dead_brain_coral_block":"Bloc de corail cerveau mort","dead_brain_coral_fan":"Gorgone de corail cerveau morte","dead_brain_coral_wall_fan":"Gorgone de corail cerveau morte murale","dead_bubble_coral":"Corail bulles mort","dead_bubble_coral_block":"Bloc de corail bulles mort","dead_bubble_coral_fan":"Gorgone de corail bulles morte","dead_bubble_coral_wall_fan":"Gorgone de corail bulles morte murale","dead_bush":"Buisson mort","dead_fire_coral":"Corail de feu mort","dead_fire_coral_block":"Bloc de corail de feu mort","dead_fire_coral_fan":"Gorgone de corail de feu morte","dead_fire_coral_wall_fan":"Gorgone de corail de feu morte murale","dead_horn_coral":"Corail corné mort","dead_horn_coral_block":"Bloc de corail corné mort","dead_horn_coral_fan":"Gorgone de corail corné morte","dead_horn_coral_wall_fan":"Gorgone de corail corné morte murale","dead_tube_coral":"Corail tubulaire mort","dead_tube_coral_block":"Bloc de corail tubulaire mort","dead_tube_coral_fan":"Gorgone de corail tubulaire morte","dead_tube_coral_wall_fan":"Gorgone de corail tubulaire morte murale","decorated_pot":"Vase décoré","deepslate":"Ardoise des abîmes","deepslate_brick_slab":"Dalle d'ardoise des abîmes taillée","deepslate_brick_stairs":"Escalier en ardoise des abîmes taillée","deepslate_brick_wall":"Muret d'ardoise des abîmes taillée","deepslate_bricks":"Ardoise des abîmes taillée","deepslate_coal_ore":"Minerai de charbon des abîmes","deepslate_copper_ore":"Minerai de cuivre des abîmes","deepslate_diamond_ore":"Minerai de diamant des abîmes","deepslate_emerald_ore":"Minerai d'émeraude des abîmes","deepslate_gold_ore":"Minerai d'or des abîmes","deepslate_iron_ore":"Minerai de fer des abîmes","deepslate_lapis_ore":"Minerai de lapis-lazuli des abîmes","deepslate_redstone_ore":"Minerai de redstone des abîmes","deepslate_tile_slab":"Dalle d'ardoise des abîmes carrelée","deepslate_tile_stairs":"Escalier en ardoise des abîmes carrelée","deepslate_tile_wall":"Muret d'ardoise des abîmes carrelée","deepslate_tiles":"Ardoise des abîmes carrelée","detector_rail":"Rails détecteurs","diamond_block":"Bloc de diamant","diamond_ore":"Minerai de diamant","diorite":"Diorite","diorite_slab":"Dalle de diorite","diorite_stairs":"Escalier en diorite","diorite_wall":"Muret de diorite","dirt":"Terre","dirt_path":"Chemin de terre","dispenser":"Distributeur","dragon_egg":"Oeuf de dragon","dragon_head":"Tête de dragon","dragon_wall_head":"Tête de dragon murale","dried_ghast":"Ghast desséché","dried_kelp_block":"Bloc d'algues séchées","dripstone_block":"Bloc de spéléothème","dropper":"Dropper","emerald_block":"Bloc d'émeraude","emerald_ore":"Minerai d'émeraude","enchanting_table":"Table d'enchantement","end_gateway":"Passerelle de l'End","end_portal":"Portail de l'End","end_portal_frame":"Cadre de portail de l'End","end_rod":"Barre de l'End","end_stone":"Pierre de l'End","end_stone_brick_slab":"Dalle de pierre taillée de l'End","end_stone_brick_stairs":"Escalier en pierre taillée de l'End","end_stone_brick_wall":"Muret de pierre taillée de l'End","end_stone_bricks":"Pierre taillée de l'End","ender_chest":"Coffre de l'Ender","exposed_chiseled_copper":"Cuivre sculpté exposé","exposed_copper":"Cuivre exposé","exposed_copper_bars":"Barreaux de cuivre exposé","exposed_copper_bulb":"Ampoule en cuivre exposé","exposed_copper_chain":"Chaîne en cuivre exposé","exposed_copper_chest":"Coffre en cuivre exposé","exposed_copper_door":"Porte en cuivre exposé","exposed_copper_golem_statue":"Statue de golem de cuivre exposé","exposed_copper_grate":"Grille en cuivre exposé","exposed_copper_lantern":"Lanterne en cuivre exposé","exposed_copper_trapdoor":"Trappe en cuivre exposé","exposed_cut_copper":"Cuivre taillé exposé","exposed_cut_copper_slab":"Dalle de cuivre taillé exposé","exposed_cut_copper_stairs":"Escalier en cuivre taillé exposé","exposed_lightning_rod":"Paratonnerre exposé","farmland":"Terre labourée","fern":"Fougère","fire":"Feu","fire_coral":"Corail de feu","fire_coral_block":"Bloc de corail de feu","fire_coral_fan":"Gorgone de corail de feu","fire_coral_wall_fan":"Gorgone de corail de feu murale","firefly_bush":"Buisson à lucioles","fletching_table":"Table d'archerie","flower_pot":"Pot de fleurs","flowering_azalea":"Azalée fleurie","flowering_azalea_leaves":"Feuilles d'azalée fleurie","frogspawn":"Oeufs de grenouille","frosted_ice":"Glace givrée","furnace":"Fourneau","gilded_blackstone":"Roche noire dorée","glass":"Verre","glass_pane":"Vitre","glow_lichen":"Lichen lumineux","glowstone":"Pierre lumineuse","gold_block":"Bloc d'or","gold_ore":"Minerai d'or","golden_dandelion":"Pissenlit doré","granite":"Granite","granite_slab":"Dalle de granite","granite_stairs":"Escalier en granite","granite_wall":"Muret de granite","grass":"Herbe","grass_block":"Bloc d'herbe","gravel":"Gravier","gray_banner":"Bannière grise","gray_bed":"Lit gris","gray_candle":"Bougie grise","gray_candle_cake":"Gâteau à bougie grise","gray_carpet":"Tapis gris","gray_concrete":"Béton gris","gray_concrete_powder":"Béton gris en poudre","gray_concrete_slab":"Dalle de béton gris","gray_concrete_stairs":"Escalier en béton gris","gray_glazed_terracotta":"Terre cuite émaillée grise","gray_shulker_box":"Boîte de Shulker grise","gray_stained_glass":"Verre gris","gray_stained_glass_pane":"Vitre grise","gray_terracotta":"Terre cuite grise","gray_wool":"Laine grise","gray_wool_slab":"Dalle de laine grise","gray_wool_stairs":"Escalier en laine grise","green_banner":"Bannière verte","green_bed":"Lit vert","green_candle":"Bougie verte","green_candle_cake":"Gâteau à bougie verte","green_carpet":"Tapis vert","green_concrete":"Béton vert","green_concrete_powder":"Béton vert en poudre","green_concrete_slab":"Dalle de béton vert","green_concrete_stairs":"Escalier en béton vert","green_glazed_terracotta":"Terre cuite émaillée verte","green_shulker_box":"Boîte de Shulker verte","green_stained_glass":"Verre vert","green_stained_glass_pane":"Vitre verte","green_terracotta":"Terre cuite verte","green_wool":"Laine verte","green_wool_slab":"Dalle de laine verte","green_wool_stairs":"Escalier en laine verte","grindstone":"Meule","hanging_roots":"Racines suspendues","hay_block":"Botte de paille","heavy_core":"Noyau lourd","heavy_weighted_pressure_plate":"Plaque de pression pondérée lourde","honey_block":"Bloc de miel","honeycomb_block":"Bloc de rayon de miel","hopper":"Entonnoir","horn_coral":"Corail corné","horn_coral_block":"Bloc de corail corné","horn_coral_fan":"Gorgone de corail corné","horn_coral_wall_fan":"Gorgone de corail corné murale","ice":"Glace","ice_crystal":"Cristal de glace","icicle":"Pointe de glace","infested_chiseled_stone_bricks":"Pierre sculptée infestée","infested_cobblestone":"Pierres infestées","infested_cracked_stone_bricks":"Pierre taillée craquelée infestée","infested_deepslate":"Ardoise des abîmes infestée","infested_mossy_stone_bricks":"Pierre taillée moussue infestée","infested_stone":"Roche infestée","infested_stone_bricks":"Pierre taillée infestée","iron_bars":"Barreaux de fer","iron_block":"Bloc de fer","iron_chain":"Chaîne en fer","iron_door":"Porte en fer","iron_ore":"Minerai de fer","iron_trapdoor":"Trappe en fer","jack_o_lantern":"Citrouille-lanterne","jigsaw":"Bloc de puzzle","jukebox":"Jukebox","jungle_button":"Bouton en acajou","jungle_door":"Porte en acajou","jungle_fence":"Barrière en acajou","jungle_fence_gate":"Portillon en acajou","jungle_hanging_sign":"Pancarte suspendue en acajou","jungle_leaves":"Feuilles d'acajou","jungle_log":"Bûche d'acajou","jungle_planks":"Planches d'acajou","jungle_pressure_plate":"Plaque de pression en acajou","jungle_sapling":"Pousse d'acajou","jungle_shelf":"Étagère en acajou","jungle_sign":"Pancarte en acajou","jungle_slab":"Dalle en acajou","jungle_stairs":"Escalier en acajou","jungle_trapdoor":"Trappe en acajou","jungle_wall_hanging_sign":"Pancarte suspendue murale en acajou","jungle_wall_sign":"Pancarte murale en acajou","jungle_wood":"Bois d'acajou","kelp":"Algue","kelp_plant":"Tige d'algue","ladder":"Échelle","lantern":"Lanterne","lapis_block":"Bloc de lapis-lazuli","lapis_ore":"Minerai de lapis-lazuli","large_amethyst_bud":"Grand cristal d'améthyste","large_fern":"Grande fougère","lava":"Lave","lava_cauldron":"Chaudron de lave","leaf_litter":"Tas de feuilles","lectern":"Pupitre","lever":"Levier","light":"Lumière","light_blue_banner":"Bannière bleu clair","light_blue_bed":"Lit bleu clair","light_blue_candle":"Bougie bleu clair","light_blue_candle_cake":"Gâteau à bougie bleu clair","light_blue_carpet":"Tapis bleu clair","light_blue_concrete":"Béton bleu clair","light_blue_concrete_powder":"Béton bleu clair en poudre","light_blue_concrete_slab":"Dalle de béton bleu clair","light_blue_concrete_stairs":"Escalier en béton bleu clair","light_blue_glazed_terracotta":"Terre cuite émaillée bleu clair","light_blue_shulker_box":"Boîte de Shulker bleu clair","light_blue_stained_glass":"Verre bleu clair","light_blue_stained_glass_pane":"Vitre bleu clair","light_blue_terracotta":"Terre cuite bleu clair","light_blue_wool":"Laine bleu clair","light_blue_wool_slab":"Dalle de laine bleu clair","light_blue_wool_stairs":"Escalier en laine bleu clair","light_gray_banner":"Bannière gris clair","light_gray_bed":"Lit gris clair","light_gray_candle":"Bougie gris clair","light_gray_candle_cake":"Gâteau à bougie gris clair","light_gray_carpet":"Tapis gris clair","light_gray_concrete":"Béton gris clair","light_gray_concrete_powder":"Béton gris clair en poudre","light_gray_concrete_slab":"Dalle de béton gris clair","light_gray_concrete_stairs":"Escalier en béton gris clair","light_gray_glazed_terracotta":"Terre cuite émaillée gris clair","light_gray_shulker_box":"Boîte de Shulker gris clair","light_gray_stained_glass":"Verre gris clair","light_gray_stained_glass_pane":"Vitre gris clair","light_gray_terracotta":"Terre cuite gris clair","light_gray_wool":"Laine gris clair","light_gray_wool_slab":"Dalle de laine gris clair","light_gray_wool_stairs":"Escalier en laine gris clair","light_weighted_pressure_plate":"Plaque de pression pondérée légère","lightning_rod":"Paratonnerre","lilac":"Lilas","lily_of_the_valley":"Muguet","lily_pad":"Nénuphar","lime_banner":"Bannière vert clair","lime_bed":"Lit vert clair","lime_candle":"Bougie vert clair","lime_candle_cake":"Gâteau à bougie vert clair","lime_carpet":"Tapis vert clair","lime_concrete":"Béton vert clair","lime_concrete_powder":"Béton vert clair en poudre","lime_concrete_slab":"Dalle de béton vert clair","lime_concrete_stairs":"Escalier en béton vert clair","lime_glazed_terracotta":"Terre cuite émaillée vert clair","lime_shulker_box":"Boîte de Shulker vert clair","lime_stained_glass":"Verre vert clair","lime_stained_glass_pane":"Vitre vert clair","lime_terracotta":"Terre cuite vert clair","lime_wool":"Laine vert clair","lime_wool_slab":"Dalle de laine vert clair","lime_wool_stairs":"Escalier en laine vert clair","lodestone":"Magnétite","loom":"Métier à tisser","magenta_banner":"Bannière magenta","magenta_bed":"Lit magenta","magenta_candle":"Bougie magenta","magenta_candle_cake":"Gâteau à bougie magenta","magenta_carpet":"Tapis magenta","magenta_concrete":"Béton magenta","magenta_concrete_powder":"Béton magenta en poudre","magenta_concrete_slab":"Dalle de béton magenta","magenta_concrete_stairs":"Escalier en béton magenta","magenta_glazed_terracotta":"Terre cuite émaillée magenta","magenta_shulker_box":"Boîte de Shulker magenta","magenta_stained_glass":"Verre magenta","magenta_stained_glass_pane":"Vitre magenta","magenta_terracotta":"Terre cuite magenta","magenta_wool":"Laine magenta","magenta_wool_slab":"Dalle de laine magenta","magenta_wool_stairs":"Escalier en laine magenta","magma_block":"Bloc de magma","mangrove_button":"Bouton en palétuvier","mangrove_door":"Porte en palétuvier","mangrove_fence":"Barrière en palétuvier","mangrove_fence_gate":"Portillon en palétuvier","mangrove_hanging_sign":"Pancarte suspendue en palétuvier","mangrove_leaves":"Feuilles de palétuvier","mangrove_log":"Bûche de palétuvier","mangrove_planks":"Planches de palétuvier","mangrove_pressure_plate":"Plaque de pression en palétuvier","mangrove_propagule":"Propagule de palétuvier","mangrove_roots":"Racines de palétuvier","mangrove_shelf":"Étagère en palétuvier","mangrove_sign":"Pancarte en palétuvier","mangrove_slab":"Dalle en palétuvier","mangrove_stairs":"Escalier en palétuvier","mangrove_trapdoor":"Trappe en palétuvier","mangrove_wall_hanging_sign":"Pancarte suspendue murale en palétuvier","mangrove_wall_sign":"Pancarte murale en palétuvier","mangrove_wood":"Bois de palétuvier","medium_amethyst_bud":"Cristal moyen d'améthyste","melon":"Pastèque","melon_stem":"Tige de pastèque","moss_block":"Bloc de mousse","moss_carpet":"Tapis de mousse","mossy_cobblestone":"Pierres moussues","mossy_cobblestone_slab":"Dalle de pierres moussues","mossy_cobblestone_stairs":"Escalier en pierres moussues","mossy_cobblestone_wall":"Muret de pierres moussues","mossy_stone_brick_slab":"Dalle de pierre taillée moussue","mossy_stone_brick_stairs":"Escalier en pierre taillée moussue","mossy_stone_brick_wall":"Muret de pierre taillée moussue","mossy_stone_bricks":"Pierre taillée moussue","moving_piston":"Bloc en mouvement","mud":"Boue","mud_brick_slab":"Dalle de briques de terre crue","mud_brick_stairs":"Escalier en briques de terre crue","mud_brick_wall":"Muret de briques de terre crue","mud_bricks":"Briques de terre crue","muddy_mangrove_roots":"Racines de palétuvier boueuses","mushroom_stem":"Tige de champignon","mycelium":"Mycélium","nether_brick_fence":"Barrière en briques du Nether","nether_brick_slab":"Dalle de briques du Nether","nether_brick_stairs":"Escalier en briques du Nether","nether_brick_wall":"Muret de briques du Nether","nether_bricks":"Briques du Nether","nether_gold_ore":"Minerai d'or du Nether","nether_portal":"Portail du Nether","nether_quartz_ore":"Minerai de quartz du Nether","nether_sprouts":"Germes du Nether","nether_wart":"Verrues du Nether","nether_wart_block":"Bloc de verrues du Nether","netherite_block":"Bloc de netherite","netherrack":"Netherrack","note_block":"Bloc musical","oak_button":"Bouton en chêne","oak_door":"Porte en chêne","oak_fence":"Barrière en chêne","oak_fence_gate":"Portillon en chêne","oak_hanging_sign":"Pancarte suspendue en chêne","oak_leaves":"Feuilles de chêne","oak_log":"Bûche de chêne","oak_planks":"Planches de chêne","oak_pressure_plate":"Plaque de pression en chêne","oak_sapling":"Pousse de chêne","oak_shelf":"Étagère en chêne","oak_sign":"Pancarte en chêne","oak_slab":"Dalle en chêne","oak_stairs":"Escalier en chêne","oak_trapdoor":"Trappe en chêne","oak_wall_hanging_sign":"Pancarte suspendue murale en chêne","oak_wall_sign":"Pancarte murale en chêne","oak_wood":"Bois de chêne","observer":"Observateur","obsidian":"Obsidienne","ochre_froglight":"Grelampe ocrée","ominous_banner":"Bannière funeste","open_eyeblossom":"Oeilchidée ouverte","orange_banner":"Bannière orange","orange_bed":"Lit orange","orange_candle":"Bougie orange","orange_candle_cake":"Gâteau à bougie orange","orange_carpet":"Tapis orange","orange_concrete":"Béton orange","orange_concrete_powder":"Béton orange en poudre","orange_concrete_slab":"Dalle de béton orange","orange_concrete_stairs":"Escalier en béton orange","orange_glazed_terracotta":"Terre cuite émaillée orange","orange_poplar_leaves":"Feuilles de peuplier orange","orange_shulker_box":"Boîte de Shulker orange","orange_stained_glass":"Verre orange","orange_stained_glass_pane":"Vitre orange","orange_terracotta":"Terre cuite orange","orange_tulip":"Tulipe orange","orange_wool":"Laine orange","orange_wool_slab":"Dalle de laine orange","orange_wool_stairs":"Escalier en laine orange","oxeye_daisy":"Marguerite","oxidized_chiseled_copper":"Cuivre sculpté oxydé","oxidized_copper":"Cuivre oxydé","oxidized_copper_bars":"Barreaux de cuivre oxydé","oxidized_copper_bulb":"Ampoule en cuivre oxydé","oxidized_copper_chain":"Chaîne en cuivre oxydé","oxidized_copper_chest":"Coffre en cuivre oxydé","oxidized_copper_door":"Porte en cuivre oxydé","oxidized_copper_golem_statue":"Statue de golem de cuivre oxydé","oxidized_copper_grate":"Grille en cuivre oxydé","oxidized_copper_lantern":"Lanterne en cuivre oxydé","oxidized_copper_trapdoor":"Trappe en cuivre oxydé","oxidized_cut_copper":"Cuivre taillé oxydé","oxidized_cut_copper_slab":"Dalle de cuivre taillé oxydé","oxidized_cut_copper_stairs":"Escalier en cuivre taillé oxydé","oxidized_lightning_rod":"Paratonnerre oxydé","packed_ice":"Glace compactée","packed_ice_brick_slab":"Dalle de glace compactée taillée","packed_ice_brick_stairs":"Escalier en glace compactée taillée","packed_ice_brick_wall":"Muret de glace compactée taillée","packed_ice_bricks":"Glace compactée taillée","packed_mud":"Terre crue","pale_hanging_moss":"Mousse pâle suspendue","pale_moss_block":"Bloc de mousse pâle","pale_moss_carpet":"Tapis de mousse pâle","pale_oak_button":"Bouton en chêne pâle","pale_oak_door":"Porte en chêne pâle","pale_oak_fence":"Barrière en chêne pâle","pale_oak_fence_gate":"Portillon en chêne pâle","pale_oak_hanging_sign":"Pancarte suspendue en chêne pâle","pale_oak_leaves":"Feuilles de chêne pâle","pale_oak_log":"Bûche de chêne pâle","pale_oak_planks":"Planches de chêne pâle","pale_oak_pressure_plate":"Plaque de pression en chêne pâle","pale_oak_sapling":"Pousse de chêne pâle","pale_oak_shelf":"Étagère en chêne pâle","pale_oak_sign":"Pancarte en chêne pâle","pale_oak_slab":"Dalle en chêne pâle","pale_oak_stairs":"Escalier en chêne pâle","pale_oak_trapdoor":"Trappe en chêne pâle","pale_oak_wall_hanging_sign":"Pancarte suspendue murale en chêne pâle","pale_oak_wall_sign":"Pancarte murale en chêne pâle","pale_oak_wood":"Bois de chêne pâle","pearlescent_froglight":"Grelampe nacrée","peony":"Pivoine","petrified_oak_slab":"Dalle en chêne pétrifiée","piglin_head":"Tête de Piglin","piglin_wall_head":"Tête de Piglin murale","pink_banner":"Bannière rose","pink_bed":"Lit rose","pink_candle":"Bougie rose","pink_candle_cake":"Gâteau à bougie rose","pink_carpet":"Tapis rose","pink_concrete":"Béton rose","pink_concrete_powder":"Béton rose en poudre","pink_concrete_slab":"Dalle de béton rose","pink_concrete_stairs":"Escalier en béton rose","pink_glazed_terracotta":"Terre cuite émaillée rose","pink_petals":"Pétales roses","pink_shulker_box":"Boîte de Shulker rose","pink_stained_glass":"Verre rose","pink_stained_glass_pane":"Vitre rose","pink_terracotta":"Terre cuite rose","pink_tulip":"Tulipe rose","pink_wool":"Laine rose","pink_wool_slab":"Dalle de laine rose","pink_wool_stairs":"Escalier en laine rose","piston":"Piston","piston_head":"Tête de piston","pitcher_crop":"Plant de planturne","pitcher_plant":"Planturne","player_head":"Tête de joueur","player_wall_head":"Tête de joueur murale","podzol":"Podzol","pointed_dripstone":"Spéléothème pointu","polished_andesite":"Andésite polie","polished_andesite_slab":"Dalle d'andésite polie","polished_andesite_stairs":"Escalier en andésite polie","polished_basalt":"Basalte poli","polished_blackstone":"Pierre noire","polished_blackstone_brick_slab":"Dalle de pierre noire taillée","polished_blackstone_brick_stairs":"Escalier en pierre noire taillée","polished_blackstone_brick_wall":"Muret de pierre noire taillée","polished_blackstone_bricks":"Pierre noire taillée","polished_blackstone_button":"Bouton en pierre noire","polished_blackstone_pressure_plate":"Plaque de pression en pierre noire","polished_blackstone_slab":"Dalle de pierre noire","polished_blackstone_stairs":"Escalier en pierre noire","polished_blackstone_wall":"Muret de pierre noire","polished_calcite":"Calcite polie","polished_calcite_brick_slab":"Dalle de calcite polie taillée","polished_calcite_brick_stairs":"Escalier en calcite polie taillée","polished_calcite_brick_wall":"Muret de calcite polie taillée","polished_calcite_bricks":"Calcite polie taillée","polished_calcite_slab":"Dalle de calcite polie","polished_calcite_stairs":"Escalier en calcite polie","polished_calcite_wall":"Muret de calcite polie","polished_cinnabar":"Cinabre poli","polished_cinnabar_slab":"Dalle de cinabre poli","polished_cinnabar_stairs":"Escalier en cinabre poli","polished_cinnabar_wall":"Muret de cinabre poli","polished_deepslate":"Ardoise des abîmes polie","polished_deepslate_slab":"Dalle d'ardoise des abîmes polie","polished_deepslate_stairs":"Escalier en ardoise des abîmes polie","polished_deepslate_wall":"Muret d'ardoise des abîmes polie","polished_diorite":"Diorite polie","polished_diorite_slab":"Dalle de diorite polie","polished_diorite_stairs":"Escalier en diorite polie","polished_granite":"Granite poli","polished_granite_slab":"Dalle de granite poli","polished_granite_stairs":"Escalier en granite poli","polished_sulfur":"Soufre poli","polished_sulfur_slab":"Dalle de soufre poli","polished_sulfur_stairs":"Escalier en soufre poli","polished_sulfur_wall":"Muret de soufre poli","polished_tuff":"Tuf poli","polished_tuff_slab":"Dalle de tuf poli","polished_tuff_stairs":"Escalier en tuf poli","polished_tuff_wall":"Muret de tuf poli","poplar_button":"Bouton en peuplier","poplar_door":"Porte en peuplier","poplar_fence":"Barrière en peuplier","poplar_fence_gate":"Portillon en peuplier","poplar_hanging_sign":"Pancarte suspendue en peuplier","poplar_leaves":"Feuilles de peuplier","poplar_log":"Bûche de peuplier","poplar_planks":"Planches de peuplier","poplar_pressure_plate":"Plaque de pression en peuplier","poplar_sapling":"Pousse de peuplier","poplar_shelf":"Étagère en peuplier","poplar_sign":"Pancarte en peuplier","poplar_slab":"Dalle en peuplier","poplar_stairs":"Escalier en peuplier","poplar_trapdoor":"Trappe en peuplier","poplar_wall_hanging_sign":"Pancarte suspendue murale en peuplier","poplar_wall_sign":"Pancarte murale en peuplier","poplar_wood":"Bois de peuplier","poppy":"Coquelicot","potatoes":"Pommes de terre","potent_sulfur":"Soufre concentré","potted_acacia_sapling":"Pousse d'acacia en pot","potted_allium":"Allium en pot","potted_azalea_bush":"Azalée en pot","potted_azure_bluet":"Houstonie bleue en pot","potted_bamboo":"Bambou en pot","potted_birch_sapling":"Pousse de bouleau en pot","potted_blue_orchid":"Orchidée bleue en pot","potted_brown_mushroom":"Champignon brun en pot","potted_cactus":"Cactus en pot","potted_cherry_sapling":"Pousse de cerisier en pot","potted_closed_eyeblossom":"Oeilchidée fermée en pot","potted_cornflower":"Bleuet en pot","potted_crimson_fungus":"Champignon carmin en pot","potted_crimson_roots":"Racines carmin en pot","potted_dandelion":"Pissenlit en pot","potted_dark_oak_sapling":"Pousse de chêne noir en pot","potted_dead_bush":"Buisson mort en pot","potted_fern":"Fougère en pot","potted_flowering_azalea_bush":"Azalée fleurie en pot","potted_golden_dandelion":"Pissenlit doré en pot","potted_jungle_sapling":"Pousse d'acajou en pot","potted_lily_of_the_valley":"Muguet en pot","potted_mangrove_propagule":"Propagule de palétuvier en pot","potted_oak_sapling":"Pousse de chêne en pot","potted_open_eyeblossom":"Oeilchidée ouverte en pot","potted_orange_tulip":"Tulipe orange en pot","potted_oxeye_daisy":"Marguerite en pot","potted_pale_oak_sapling":"Pousse de chêne pâle en pot","potted_pink_tulip":"Tulipe rose en pot","potted_poplar_sapling":"Pousse de peuplier en pot","potted_poppy":"Coquelicot en pot","potted_red_mushroom":"Champignon rouge en pot","potted_red_tulip":"Tulipe rouge en pot","potted_spruce_sapling":"Pousse de sapin en pot","potted_torchflower":"Torche-fleur en pot","potted_warped_fungus":"Champignon biscornu en pot","potted_warped_roots":"Racines biscornues en pot","potted_white_tulip":"Tulipe blanche en pot","potted_wither_rose":"Rose de Wither en pot","powder_snow":"Neige poudreuse","powder_snow_cauldron":"Chaudron de neige poudreuse","powered_rail":"Rails de propulsion","prismarine":"Prismarine","prismarine_brick_slab":"Dalle de briques de prismarine","prismarine_brick_stairs":"Escalier en briques de prismarine","prismarine_bricks":"Briques de prismarine","prismarine_slab":"Dalle de prismarine","prismarine_stairs":"Escalier en prismarine","prismarine_wall":"Muret de prismarine","pumpkin":"Citrouille","pumpkin_stem":"Tige de citrouille","purple_banner":"Bannière violette","purple_bed":"Lit violet","purple_candle":"Bougie violette","purple_candle_cake":"Gâteau à bougie violette","purple_carpet":"Tapis violet","purple_concrete":"Béton violet","purple_concrete_powder":"Béton violet en poudre","purple_concrete_slab":"Dalle de béton violet","purple_concrete_stairs":"Escalier en béton violet","purple_glazed_terracotta":"Terre cuite émaillée violette","purple_shulker_box":"Boîte de Shulker violette","purple_stained_glass":"Verre violet","purple_stained_glass_pane":"Vitre violette","purple_terracotta":"Terre cuite violette","purple_wool":"Laine violette","purple_wool_slab":"Dalle de laine violette","purple_wool_stairs":"Escalier en laine violette","purpur_block":"Bloc de purpur","purpur_pillar":"Pilier de purpur","purpur_slab":"Dalle de purpur","purpur_stairs":"Escalier en purpur","quartz_block":"Bloc de quartz","quartz_bricks":"Briques de quartz","quartz_pillar":"Pilier de quartz","quartz_slab":"Dalle de quartz","quartz_stairs":"Escalier en quartz","rail":"Rails","raw_copper_block":"Bloc de cuivre brut","raw_gold_block":"Bloc d'or brut","raw_iron_block":"Bloc de fer brut","red_banner":"Bannière rouge","red_bed":"Lit rouge","red_candle":"Bougie rouge","red_candle_cake":"Gâteau à bougie rouge","red_carpet":"Tapis rouge","red_concrete":"Béton rouge","red_concrete_powder":"Béton rouge en poudre","red_concrete_slab":"Dalle de béton rouge","red_concrete_stairs":"Escalier en béton rouge","red_glazed_terracotta":"Terre cuite émaillée rouge","red_mushroom":"Champignon rouge","red_mushroom_block":"Bloc de champignon rouge","red_nether_brick_slab":"Dalle de briques rouges du Nether","red_nether_brick_stairs":"Escalier en briques rouges du Nether","red_nether_brick_wall":"Muret de briques rouges du Nether","red_nether_bricks":"Briques rouges du Nether","red_poplar_leaves":"Feuilles de peuplier rouges","red_sand":"Sable rouge","red_sandstone":"Grès rouge","red_sandstone_slab":"Dalle de grès rouge","red_sandstone_stairs":"Escalier en grès rouge","red_sandstone_wall":"Muret de grès rouge","red_shrub":"Buisson rouge","red_shulker_box":"Boîte de Shulker rouge","red_stained_glass":"Verre rouge","red_stained_glass_pane":"Vitre rouge","red_terracotta":"Terre cuite rouge","red_tulip":"Tulipe rouge","red_wool":"Laine rouge","red_wool_slab":"Dalle de laine rouge","red_wool_stairs":"Escalier en laine rouge","redstone_block":"Bloc de redstone","redstone_lamp":"Lampe à redstone","redstone_ore":"Minerai de redstone","redstone_torch":"Torche de redstone","redstone_wall_torch":"Torche de redstone murale","redstone_wire":"Câble de redstone","reinforced_deepslate":"Ardoise des abîmes renforcée","repeater":"Répéteur de redstone","repeating_command_block":"Bloc de commande à répétition","resin_block":"Bloc de résine","resin_brick_slab":"Dalle de briques de résine","resin_brick_stairs":"Escalier en briques de résine","resin_brick_wall":"Muret de briques de résine","resin_bricks":"Briques de résine","resin_clump":"Amas de résine","respawn_anchor":"Ancre de réapparition","rooted_dirt":"Terre racineuse","rose_bush":"Rosier","sand":"Sable","sandstone":"Grès","sandstone_slab":"Dalle de grès","sandstone_stairs":"Escalier en grès","sandstone_wall":"Muret de grès","scaffolding":"Échafaudage","sculk":"Sculk","sculk_catalyst":"Catalyseur de sculk","sculk_sensor":"Capteur sculk","sculk_shrieker":"Hurleur sculk","sculk_vein":"Veine de sculk","sea_lantern":"Lanterne aquatique","sea_pickle":"Cornichon de mer","seagrass":"Herbe aquatique","set_spawn":"Point de réapparition défini","shelf_mushroom":"Polypore","short_dry_grass":"Herbes courtes sèches","short_grass":"Herbes courtes","shroomlight":"Champilampe","shulker_box":"Boîte de Shulker","skeleton_skull":"Crâne de squelette","skeleton_wall_skull":"Crâne de squelette mural","slime_block":"Bloc de slime","small_amethyst_bud":"Petit cristal d'améthyste","small_dripleaf":"Petite foliogoutte","smithing_table":"Table de forge","smoker":"Fumoir","smooth_basalt":"Basalte lisse","smooth_quartz":"Bloc de quartz lisse","smooth_quartz_slab":"Dalle de quartz lisse","smooth_quartz_stairs":"Escalier en quartz lisse","smooth_red_sandstone":"Grès rouge lisse","smooth_red_sandstone_slab":"Dalle de grès rouge lisse","smooth_red_sandstone_stairs":"Escalier en grès rouge lisse","smooth_sandstone":"Grès lisse","smooth_sandstone_slab":"Dalle de grès lisse","smooth_sandstone_stairs":"Escalier en grès lisse","smooth_stone":"Roche lisse","smooth_stone_slab":"Dalle de roche lisse","sniffer_egg":"Oeuf de renifleur","snow":"Neige","snow_block":"Bloc de neige","snow_brick_slab":"Dalle de briques de neige","snow_brick_stairs":"Escalier en briques de neige","snow_brick_wall":"Muret de briques de neige","snow_bricks":"Briques de neige","soul_campfire":"Feu de camp des âmes","soul_fire":"Feu des âmes","soul_lantern":"Lanterne des âmes","soul_sand":"Sable des âmes","soul_soil":"Terre des âmes","soul_torch":"Torche des âmes","soul_wall_torch":"Torche des âmes murale","spawner":"Générateur de créatures","sponge":"Éponge","spore_blossom":"Fleur sporifère","spruce_button":"Bouton en sapin","spruce_door":"Porte en sapin","spruce_fence":"Barrière en sapin","spruce_fence_gate":"Portillon en sapin","spruce_hanging_sign":"Pancarte suspendue en sapin","spruce_leaves":"Feuilles de sapin","spruce_log":"Bûche de sapin","spruce_planks":"Planches de sapin","spruce_pressure_plate":"Plaque de pression en sapin","spruce_sapling":"Pousse de sapin","spruce_shelf":"Étagère en sapin","spruce_sign":"Pancarte en sapin","spruce_slab":"Dalle en sapin","spruce_stairs":"Escalier en sapin","spruce_trapdoor":"Trappe en sapin","spruce_wall_hanging_sign":"Pancarte suspendue murale en sapin","spruce_wall_sign":"Pancarte murale en sapin","spruce_wood":"Bois de sapin","sticky_piston":"Piston collant","stone":"Roche","stone_brick_slab":"Dalle de pierre taillée","stone_brick_stairs":"Escalier en pierre taillée","stone_brick_wall":"Muret de pierre taillée","stone_bricks":"Pierre taillée","stone_button":"Bouton en pierre","stone_pressure_plate":"Plaque de pression en pierre","stone_slab":"Dalle de roche","stone_stairs":"Escalier en roche","stonecutter":"Tailleur de pierre","straw_bed":"Lit de paille","stripped_acacia_log":"Bûche d'acacia écorcée","stripped_acacia_wood":"Bois d'acacia écorcé","stripped_bamboo_block":"Bloc de bambou écorcé","stripped_birch_log":"Bûche de bouleau écorcée","stripped_birch_wood":"Bois de bouleau écorcé","stripped_cherry_log":"Bûche de cerisier écorcée","stripped_cherry_wood":"Bois de cerisier écorcé","stripped_crimson_hyphae":"Hyphes carmin dénudées","stripped_crimson_stem":"Tige carmin dénudée","stripped_dark_oak_log":"Bûche de chêne noir écorcée","stripped_dark_oak_wood":"Bois de chêne noir écorcé","stripped_jungle_log":"Bûche d'acajou écorcée","stripped_jungle_wood":"Bois d'acajou écorcé","stripped_mangrove_log":"Bûche de palétuvier écorcée","stripped_mangrove_wood":"Bois de palétuvier écorcé","stripped_oak_log":"Bûche de chêne écorcée","stripped_oak_wood":"Bois de chêne écorcé","stripped_pale_oak_log":"Bûche de chêne pâle écorcée","stripped_pale_oak_wood":"Bois de chêne pâle écorcé","stripped_poplar_log":"Bûche de peuplier écorcée","stripped_poplar_wood":"Bois de peuplier écorcé","stripped_spruce_log":"Bûche de sapin écorcée","stripped_spruce_wood":"Bois de sapin écorcé","stripped_warped_hyphae":"Hyphes biscornues dénudées","stripped_warped_stem":"Tige biscornue dénudée","structure_block":"Bloc de structure","structure_void":"Vide de structure","sugar_cane":"Canne à sucre","sulfur":"Soufre","sulfur_brick_slab":"Dalle de soufre taillé","sulfur_brick_stairs":"Escalier en soufre taillé","sulfur_brick_wall":"Muret de soufre taillé","sulfur_bricks":"Soufre taillé","sulfur_slab":"Dalle de soufre","sulfur_spike":"Pointe de soufre","sulfur_stairs":"Escalier en soufre","sulfur_wall":"Muret de soufre","sunflower":"Tournesol","suspicious_gravel":"Gravier suspect","suspicious_sand":"Sable suspect","sweet_berry_bush":"Buisson à baies sucrées","tall_dry_grass":"Hautes herbes sèches","tall_grass":"Hautes herbes","tall_seagrass":"Hautes herbes aquatiques","target":"Cible","terracotta":"Terre cuite","test_block":"Bloc de test","test_instance_block":"Bloc d'instance de test","tinted_glass":"Verre teinté","tnt":"TNT","torch":"Torche","torchflower":"Torche-fleur","torchflower_crop":"Plant de torche-fleur","trapped_chest":"Coffre piégé","trial_spawner":"Générateur des épreuves","tripwire":"Fil de déclenchement","tripwire_hook":"Crochet","tube_coral":"Corail tubulaire","tube_coral_block":"Bloc de corail tubulaire","tube_coral_fan":"Gorgone de corail tubulaire","tube_coral_wall_fan":"Gorgone de corail tubulaire murale","tuff":"Tuf","tuff_brick_slab":"Dalle de tuf taillé","tuff_brick_stairs":"Escalier en tuf taillé","tuff_brick_wall":"Muret de tuf taillé","tuff_bricks":"Tuf taillé","tuff_slab":"Dalle de tuf","tuff_stairs":"Escalier en tuf","tuff_wall":"Muret de tuf","turtle_egg":"Oeuf de tortue","twisting_vines":"Lianes tortueuses","twisting_vines_plant":"Plante de lianes tortueuses","vault":"Coffre-fort","verdant_froglight":"Grelampe verdoyante","vine":"Lianes","void_air":"Air du vide","wall_torch":"Torche murale","warped_button":"Bouton biscornu","warped_door":"Porte biscornue","warped_fence":"Barrière biscornue","warped_fence_gate":"Portillon biscornu","warped_fungus":"Champignon biscornu","warped_hanging_sign":"Pancarte suspendue biscornue","warped_hyphae":"Hyphes biscornues","warped_nylium":"Nylium biscornu","warped_planks":"Planches biscornues","warped_pressure_plate":"Plaque de pression biscornue","warped_roots":"Racines biscornues","warped_shelf":"Étagère biscornue","warped_sign":"Pancarte biscornue","warped_slab":"Dalle biscornue","warped_stairs":"Escalier biscornu","warped_stem":"Tige biscornue","warped_trapdoor":"Trappe biscornue","warped_wall_hanging_sign":"Pancarte suspendue murale biscornue","warped_wall_sign":"Pancarte murale biscornue","warped_wart_block":"Bloc de verrues biscornues","water":"Eau","water_cauldron":"Chaudron d'eau","waxed_chiseled_copper":"Cuivre sculpté ciré","waxed_copper_bars":"Barreaux de cuivre ciré","waxed_copper_block":"Bloc de cuivre ciré","waxed_copper_bulb":"Ampoule en cuivre ciré","waxed_copper_chain":"Chaîne en cuivre ciré","waxed_copper_chest":"Coffre en cuivre ciré","waxed_copper_door":"Porte en cuivre ciré","waxed_copper_golem_statue":"Statue de golem de cuivre ciré","waxed_copper_grate":"Grille en cuivre ciré","waxed_copper_lantern":"Lanterne en cuivre ciré","waxed_copper_trapdoor":"Trappe en cuivre ciré","waxed_cut_copper":"Cuivre taillé ciré","waxed_cut_copper_slab":"Dalle de cuivre taillé ciré","waxed_cut_copper_stairs":"Escalier en cuivre taillé ciré","waxed_exposed_chiseled_copper":"Cuivre sculpté exposé ciré","waxed_exposed_copper":"Cuivre exposé ciré","waxed_exposed_copper_bars":"Barreaux de cuivre exposé ciré","waxed_exposed_copper_bulb":"Ampoule en cuivre exposé ciré","waxed_exposed_copper_chain":"Chaîne en cuivre exposé ciré","waxed_exposed_copper_chest":"Coffre en cuivre exposé ciré","waxed_exposed_copper_door":"Porte en cuivre exposé ciré","waxed_exposed_copper_golem_statue":"Statue de golem de cuivre exposé ciré","waxed_exposed_copper_grate":"Grille en cuivre exposé ciré","waxed_exposed_copper_lantern":"Lanterne en cuivre exposé ciré","waxed_exposed_copper_trapdoor":"Trappe en cuivre exposé ciré","waxed_exposed_cut_copper":"Cuivre taillé exposé ciré","waxed_exposed_cut_copper_slab":"Dalle de cuivre taillé exposé ciré","waxed_exposed_cut_copper_stairs":"Escalier en cuivre taillé exposé ciré","waxed_exposed_lightning_rod":"Paratonnerre exposé ciré","waxed_lightning_rod":"Paratonnerre ciré","waxed_oxidized_chiseled_copper":"Cuivre sculpté oxydé ciré","waxed_oxidized_copper":"Cuivre oxydé ciré","waxed_oxidized_copper_bars":"Barreaux de cuivre oxydé ciré","waxed_oxidized_copper_bulb":"Ampoule en cuivre oxydé ciré","waxed_oxidized_copper_chain":"Chaîne en cuivre oxydé ciré","waxed_oxidized_copper_chest":"Coffre en cuivre oxydé ciré","waxed_oxidized_copper_door":"Porte en cuivre oxydé ciré","waxed_oxidized_copper_golem_statue":"Statue de golem de cuivre oxydé ciré","waxed_oxidized_copper_grate":"Grille en cuivre oxydé ciré","waxed_oxidized_copper_lantern":"Lanterne en cuivre oxydé ciré","waxed_oxidized_copper_trapdoor":"Trappe en cuivre oxydé ciré","waxed_oxidized_cut_copper":"Cuivre taillé oxydé ciré","waxed_oxidized_cut_copper_slab":"Dalle de cuivre taillé oxydé ciré","waxed_oxidized_cut_copper_stairs":"Escalier en cuivre taillé oxydé ciré","waxed_oxidized_lightning_rod":"Paratonnerre oxydé ciré","waxed_weathered_chiseled_copper":"Cuivre sculpté érodé ciré","waxed_weathered_copper":"Cuivre érodé ciré","waxed_weathered_copper_bars":"Barreaux de cuivre érodé ciré","waxed_weathered_copper_bulb":"Ampoule en cuivre érodé ciré","waxed_weathered_copper_chain":"Chaîne en cuivre érodé ciré","waxed_weathered_copper_chest":"Coffre en cuivre érodé ciré","waxed_weathered_copper_door":"Porte en cuivre érodé ciré","waxed_weathered_copper_golem_statue":"Statue de golem de cuivre érodé ciré","waxed_weathered_copper_grate":"Grille en cuivre érodé ciré","waxed_weathered_copper_lantern":"Lanterne en cuivre érodé ciré","waxed_weathered_copper_trapdoor":"Trappe en cuivre érodé ciré","waxed_weathered_cut_copper":"Cuivre taillé érodé ciré","waxed_weathered_cut_copper_slab":"Dalle de cuivre taillé érodé ciré","waxed_weathered_cut_copper_stairs":"Escalier en cuivre taillé érodé ciré","waxed_weathered_lightning_rod":"Paratonnerre érodé ciré","weathered_chiseled_copper":"Cuivre sculpté érodé","weathered_copper":"Cuivre érodé","weathered_copper_bars":"Barreaux de cuivre érodé","weathered_copper_bulb":"Ampoule en cuivre érodé","weathered_copper_chain":"Chaîne en cuivre érodé","weathered_copper_chest":"Coffre en cuivre érodé","weathered_copper_door":"Porte en cuivre érodé","weathered_copper_golem_statue":"Statue de golem de cuivre érodé","weathered_copper_grate":"Grille en cuivre érodé","weathered_copper_lantern":"Lanterne en cuivre érodé","weathered_copper_trapdoor":"Trappe en cuivre érodé","weathered_cut_copper":"Cuivre taillé érodé","weathered_cut_copper_slab":"Dalle de cuivre taillé érodé","weathered_cut_copper_stairs":"Escalier en cuivre taillé érodé","weathered_lightning_rod":"Paratonnerre érodé","weeping_vines":"Lianes pleureuses","weeping_vines_plant":"Plante de lianes pleureuses","wet_sponge":"Éponge mouillée","wheat":"Blé","white_banner":"Bannière blanche","white_bed":"Lit blanc","white_candle":"Bougie blanche","white_candle_cake":"Gâteau à bougie blanche","white_carpet":"Tapis blanc","white_concrete":"Béton blanc","white_concrete_powder":"Béton blanc en poudre","white_concrete_slab":"Dalle de béton blanc","white_concrete_stairs":"Escalier en béton blanc","white_glazed_terracotta":"Terre cuite émaillée blanche","white_shulker_box":"Boîte de Shulker blanche","white_stained_glass":"Verre blanc","white_stained_glass_pane":"Vitre blanche","white_terracotta":"Terre cuite blanche","white_tulip":"Tulipe blanche","white_wool":"Laine blanche","white_wool_slab":"Dalle de laine blanche","white_wool_stairs":"Escalier en laine blanche","wildflowers":"Fleurs sauvages","wither_rose":"Rose de Wither","wither_skeleton_skull":"Crâne de Wither squelette","wither_skeleton_wall_skull":"Crâne de Wither squelette mural","yellow_banner":"Bannière jaune","yellow_bed":"Lit jaune","yellow_candle":"Bougie jaune","yellow_candle_cake":"Gâteau à bougie jaune","yellow_carpet":"Tapis jaune","yellow_concrete":"Béton jaune","yellow_concrete_powder":"Béton jaune en poudre","yellow_concrete_slab":"Dalle de béton jaune","yellow_concrete_stairs":"Escalier en béton jaune","yellow_glazed_terracotta":"Terre cuite émaillée jaune","yellow_poplar_leaves":"Feuilles de peuplier jaunes","yellow_shulker_box":"Boîte de Shulker jaune","yellow_stained_glass":"Verre jaune","yellow_stained_glass_pane":"Vitre jaune","yellow_terracotta":"Terre cuite jaune","yellow_wool":"Laine jaune","yellow_wool_slab":"Dalle de laine jaune","yellow_wool_stairs":"Escalier en laine jaune","zombie_head":"Tête de zombie","zombie_wall_head":"Tête de zombie murale","abandoned_camp_map":"Carte de camp abandonné","abandoned_campsite_map":"Carte de campement abandonné","acacia_boat":"Bateau en acacia","acacia_chest_boat":"Bateau de stockage en acacia","allay_spawn_egg":"Oeuf d'apparition d'Allay","amethyst_shard":"Éclat d'améthyste","ancient_city_map":"Carte d'ancienne cité","angler_pottery_shard":"Tesson de poterie de pêcheur","angler_pottery_sherd":"Tesson de poterie de pêcheur","apple":"Pomme","archer_pottery_shard":"Tesson de poterie d'archer","archer_pottery_sherd":"Tesson de poterie d'archer","armadillo_scute":"Écaille de tatou","armadillo_spawn_egg":"Oeuf d'apparition de tatou","armor_stand":"Porte-armure","arms_up_pottery_shard":"Tesson de poterie de figure","arms_up_pottery_sherd":"Tesson de poterie de figure","arrow":"Flèche","axolotl_bucket":"Axolotl dans un seau","axolotl_spawn_egg":"Oeuf d'apparition d'axolotl","baked_potato":"Pomme de terre cuite","bamboo_chest_raft":"Radeau de stockage en bambou","bamboo_raft":"Radeau en bambou","bat_spawn_egg":"Oeuf d'apparition de chauve-souris","bee_spawn_egg":"Oeuf d'apparition d'abeille","beef":"Boeuf cru","beetroot":"Betterave","beetroot_seeds":"Graines de betterave","beetroot_soup":"Soupe de betteraves","birch_boat":"Bateau en bouleau","birch_chest_boat":"Bateau de stockage en bouleau","black_bundle":"Sac noir","black_cushion":"Coussin noir","black_dye":"Teinture noire","black_harness":"Harnais noir","blade_pottery_shard":"Tesson de poterie de lame","blade_pottery_sherd":"Tesson de poterie de lame","blaze_powder":"Poudre de Blaze","blaze_rod":"Bâton de Blaze","blaze_spawn_egg":"Oeuf d'apparition de Blaze","blue_bundle":"Sac bleu","blue_cushion":"Coussin bleu","blue_dye":"Teinture bleue","blue_egg":"Oeuf bleu","blue_harness":"Harnais bleu","bogged_spawn_egg":"Oeuf d'apparition d'embourbé","bolt_armor_trim_smithing_template":"Modèle de forge","bone":"Os","bone_meal":"Poudre d'os","book":"Livre","bordure_indented_banner_pattern":"Motif de bordure cannelée pour bannière","bow":"Arc","bowl":"Bol","bread":"Pain","breeze_rod":"Bâton de Breeze","breeze_spawn_egg":"Oeuf d'apparition de Breeze","brewer_pottery_shard":"Tesson de poterie d'alchimiste","brewer_pottery_sherd":"Tesson de poterie d'alchimiste","brick":"Brique","brown_bundle":"Sac marron","brown_cushion":"Coussin marron","brown_dye":"Teinture marron","brown_egg":"Oeuf brun","brown_harness":"Harnais marron","brush":"Pinceau","bucket":"Seau","bundle":"Sac","buried_ancient_city_map":"Carte d'ancienne cité souterraine","buried_mineshaft_map":"Carte de puits de mine souterrain","buried_treasure_map":"Carte au trésor","buried_trial_chambers_map":"Carte de chambres des épreuves souterraines","burn_pottery_shard":"Tesson de poterie de feu","burn_pottery_sherd":"Tesson de poterie de feu","camel_husk_spawn_egg":"Oeuf d'apparition de dromadaire momifié","camel_spawn_egg":"Oeuf d'apparition de dromadaire","carrot":"Carotte","carrot_on_a_stick":"Carotte sur un bâton","cat_spawn_egg":"Oeuf d'apparition de chat","cave_spider_spawn_egg":"Oeuf d'apparition d'araignée venimeuse","chainmail_boots":"Bottes de mailles","chainmail_chestplate":"Cotte de mailles","chainmail_helmet":"Casque de mailles","chainmail_leggings":"Jambières de mailles","charcoal":"Charbon de bois","cherry_boat":"Bateau en cerisier","cherry_chest_boat":"Bateau de stockage en cerisier","chest_minecart":"Wagonnet de stockage","chicken":"Poulet cru","chicken_spawn_egg":"Oeuf d'apparition de poule","chorus_fruit":"Chorus","clay_ball":"Motte d'argile","clock":"Montre","coal":"Charbon","coast_armor_trim_smithing_template":"Modèle de forge","cocoa_beans":"Fèves de cacao","cod":"Morue crue","cod_bucket":"Morue dans un seau","cod_spawn_egg":"Oeuf d'apparition de morue","command_block_minecart":"Wagonnet à bloc de commande","compass":"Boussole","cooked_beef":"Steak","cooked_chicken":"Poulet rôti","cooked_cod":"Morue cuite","cooked_mutton":"Mouton cuit","cooked_porkchop":"Côtelette de porc cuite","cooked_rabbit":"Lapin cuit","cooked_salmon":"Saumon cuit","cookie":"Cookie","copper_axe":"Hache en cuivre","copper_boots":"Bottes en cuivre","copper_chestplate":"Plastron en cuivre","copper_golem_spawn_egg":"Oeuf d'apparition de golem de cuivre","copper_helmet":"Casque en cuivre","copper_hoe":"Houe en cuivre","copper_horse_armor":"Armure en cuivre pour cheval","copper_ingot":"Lingot de cuivre","copper_leggings":"Jambières en cuivre","copper_nautilus_armor":"Armure en cuivre pour nautile","copper_nugget":"Pépite de cuivre","copper_pickaxe":"Pioche en cuivre","copper_shovel":"Pelle en cuivre","copper_spear":"Lance en cuivre","copper_sword":"Épée en cuivre","cow_spawn_egg":"Oeuf d'apparition de vache","creaking_spawn_egg":"Oeuf d'apparition de grinceur","creeper_banner_pattern":"Motif de bannière","creeper_spawn_egg":"Oeuf d'apparition de Creeper","crossbow":"Arbalète","cyan_bundle":"Sac cyan","cyan_cushion":"Coussin cyan","cyan_dye":"Teinture cyan","cyan_harness":"Harnais cyan","danger_pottery_shard":"Tesson de poterie de danger","danger_pottery_sherd":"Tesson de poterie de danger","dark_oak_boat":"Bateau en chêne noir","dark_oak_chest_boat":"Bateau de stockage en chêne noir","debug_stick":"Bâton de débogage","desert_pyramid_map":"Carte de pyramide du désert","desert_village_map":"Carte de village du désert","diamond":"Diamant","diamond_axe":"Hache en diamant","diamond_boots":"Bottes en diamant","diamond_chestplate":"Plastron en diamant","diamond_helmet":"Casque en diamant","diamond_hoe":"Houe en diamant","diamond_horse_armor":"Armure en diamant pour cheval","diamond_leggings":"Jambières en diamant","diamond_nautilus_armor":"Armure en diamant pour nautile","diamond_pickaxe":"Pioche en diamant","diamond_shovel":"Pelle en diamant","diamond_spear":"Lance en diamant","diamond_sword":"Épée en diamant","disc_fragment_5":"Fragment de disque","dolphin_spawn_egg":"Oeuf d'apparition de dauphin","donkey_spawn_egg":"Oeuf d'apparition d'âne","dragon_breath":"Souffle de dragon","dried_kelp":"Algue séchée","drowned_spawn_egg":"Oeuf d'apparition de noyé","dune_armor_trim_smithing_template":"Modèle de forge","echo_shard":"Éclat d'écho","egg":"Oeuf","elder_guardian_spawn_egg":"Oeuf d'apparition de grand gardien","elytra":"Élytres","emerald":"Émeraude","enchanted_book":"Livre enchanté","enchanted_golden_apple":"Pomme dorée enchantée","end_crystal":"Cristal de l'End","ender_dragon_spawn_egg":"Oeuf d'apparition d'Ender Dragon","ender_eye":"Oeil de l'Ender","ender_pearl":"Perle de l'Ender","enderman_spawn_egg":"Oeuf d'apparition d'Enderman","endermite_spawn_egg":"Oeuf d'apparition d'Endermite","evoker_spawn_egg":"Oeuf d'apparition d'évocateur","experience_bottle":"Fiole d'expérience","explorer_pottery_shard":"Tesson de poterie d'explorateur","explorer_pottery_sherd":"Tesson de poterie d'explorateur","eye_armor_trim_smithing_template":"Modèle de forge","feather":"Plume","fermented_spider_eye":"Oeil d'araignée fermenté","field_masoned_banner_pattern":"Motif de champ maçonné pour bannière","filled_map":"Carte","fire_charge":"Charge de feu","firework_rocket":"Fusée de feu d'artifice","firework_star":"Étoile de feu d'artifice","fishing_rod":"Canne à pêche","flint":"Silex","flint_and_steel":"Briquet","flow_armor_trim_smithing_template":"Modèle de forge","flow_banner_pattern":"Motif de bannière","flow_pottery_sherd":"Tesson de poterie de tourbillon","flower_banner_pattern":"Motif de bannière","fox_spawn_egg":"Oeuf d'apparition de renard","friend_pottery_shard":"Tesson de poterie d'ami","friend_pottery_sherd":"Tesson de poterie d'ami","frog_spawn_egg":"Oeuf d'apparition de grenouille","frostbite_spawn_egg":"Oeuf d'apparition de givré","furnace_minecart":"Wagonnet motorisé","ghast_spawn_egg":"Oeuf d'apparition de Ghast","ghast_tear":"Larme de Ghast","glass_bottle":"Fiole","glistering_melon_slice":"Tranche de pastèque scintillante","globe_banner_pattern":"Motif de bannière","glow_berries":"Baies lumineuses","glow_ink_sac":"Poche d'encre luisante","glow_item_frame":"Cadre luisant","glow_squid_spawn_egg":"Oeuf d'apparition de poulpe luisant","glowstone_dust":"Poudre lumineuse","goat_horn":"Corne de chèvre","goat_spawn_egg":"Oeuf d'apparition de chèvre","gold_ingot":"Lingot d'or","gold_nugget":"Pépite d'or","golden_apple":"Pomme dorée","golden_axe":"Hache en or","golden_boots":"Bottes en or","golden_carrot":"Carotte dorée","golden_chestplate":"Plastron en or","golden_helmet":"Casque en or","golden_hoe":"Houe en or","golden_horse_armor":"Armure en or pour cheval","golden_leggings":"Jambières en or","golden_nautilus_armor":"Armure en or pour nautile","golden_pickaxe":"Pioche en or","golden_shovel":"Pelle en or","golden_spear":"Lance en or","golden_sword":"Épée en or","gray_bundle":"Sac gris","gray_cushion":"Coussin gris","gray_dye":"Teinture grise","gray_harness":"Harnais gris","green_bundle":"Sac vert","green_cushion":"Coussin vert","green_dye":"Teinture verte","green_harness":"Harnais vert","guardian_spawn_egg":"Oeuf d'apparition de gardien","gunpowder":"Poudre à canon","guster_banner_pattern":"Motif de bannière","guster_pottery_sherd":"Tesson de poterie de rafaleur","happy_ghast_spawn_egg":"Oeuf d'apparition de Ghast joyeux","harness":"Harnais","heart_of_the_sea":"Coeur de la mer","heart_pottery_shard":"Tesson de poterie de coeur","heart_pottery_sherd":"Tesson de poterie de coeur","heartbreak_pottery_shard":"Tesson de poterie de coeur brisé","heartbreak_pottery_sherd":"Tesson de poterie de coeur brisé","hoglin_spawn_egg":"Oeuf d'apparition de Hoglin","honey_bottle":"Fiole de miel","honeycomb":"Rayon de miel","hopper_minecart":"Wagonnet à entonnoir","horse_spawn_egg":"Oeuf d'apparition de cheval","host_armor_trim_smithing_template":"Modèle de forge","howl_pottery_shard":"Tesson de poterie de loup","howl_pottery_sherd":"Tesson de poterie de loup","husk_spawn_egg":"Oeuf d'apparition de momifié","ice_ball":"Boule de glace","ink_sac":"Poche d'encre","iron_axe":"Hache en fer","iron_boots":"Bottes en fer","iron_chestplate":"Plastron en fer","iron_golem_spawn_egg":"Oeuf d'apparition de golem de fer","iron_helmet":"Casque en fer","iron_hoe":"Houe en fer","iron_horse_armor":"Armure en fer pour cheval","iron_ingot":"Lingot de fer","iron_leggings":"Jambières en fer","iron_nautilus_armor":"Armure en fer pour nautile","iron_nugget":"Pépite de fer","iron_pickaxe":"Pioche en fer","iron_shovel":"Pelle en fer","iron_spear":"Lance en fer","iron_sword":"Épée en fer","item_frame":"Cadre","jungle_boat":"Bateau en acajou","jungle_chest_boat":"Bateau de stockage en acajou","jungle_explorer_map":"Carte d'exploration des jungles","jungle_pyramid_map":"Carte de pyramide de la jungle","knowledge_book":"Livre des connaissances","lapis_lazuli":"Lapis-lazuli","lava_bucket":"Seau de lave","lead":"Laisse","leather":"Cuir","leather_boots":"Bottes en cuir","leather_chestplate":"Tunique en cuir","leather_helmet":"Chapeau en cuir","leather_horse_armor":"Armure en cuir pour cheval","leather_leggings":"Pantalon en cuir","light_blue_bundle":"Sac bleu clair","light_blue_cushion":"Coussin bleu clair","light_blue_dye":"Teinture bleu clair","light_blue_harness":"Harnais bleu clair","light_gray_bundle":"Sac gris clair","light_gray_cushion":"Coussin gris clair","light_gray_dye":"Teinture gris clair","light_gray_harness":"Harnais gris clair","lime_bundle":"Sac vert clair","lime_cushion":"Coussin vert clair","lime_dye":"Teinture vert clair","lime_harness":"Harnais vert clair","lingering_potion":"Potion persistante","llama_spawn_egg":"Oeuf d'apparition de lama","lodestone_compass":"Boussole magnétisée","mace":"Masse","magenta_bundle":"Sac magenta","magenta_cushion":"Coussin magenta","magenta_dye":"Teinture magenta","magenta_harness":"Harnais magenta","magma_cream":"Crème de magma","magma_cube_spawn_egg":"Oeuf d'apparition de cube de magma","mangrove_boat":"Bateau en palétuvier","mangrove_chest_boat":"Bateau de stockage en palétuvier","map":"Carte vierge","melon_seeds":"Graines de pastèque","melon_slice":"Tranche de pastèque","milk_bucket":"Seau de lait","minecart":"Wagonnet","miner_pottery_shard":"Tesson de poterie de mineur","miner_pottery_sherd":"Tesson de poterie de mineur","mineshaft_map":"Carte de puits de mine","mojang_banner_pattern":"Motif de bannière","mooshroom_spawn_egg":"Oeuf d'apparition de Mooshroom","mourner_pottery_shard":"Tesson de poterie de pleureur","mourner_pottery_sherd":"Tesson de poterie de pleureur","mule_spawn_egg":"Oeuf d'apparition de mule","mushroom_stew":"Soupe de champignons","music_disc_11":"Disque de musique","music_disc_13":"Disque de musique","music_disc_5":"Disque de musique","music_disc_blocks":"Disque de musique","music_disc_bounce":"Disque de musique","music_disc_cat":"Disque de musique","music_disc_chirp":"Disque de musique","music_disc_creator":"Disque de musique","music_disc_creator_music_box":"Disque de musique","music_disc_far":"Disque de musique","music_disc_flurry":"Disque de musique","music_disc_lava_chicken":"Disque de musique","music_disc_mall":"Disque de musique","music_disc_mellohi":"Disque de musique","music_disc_otherside":"Disque de musique","music_disc_pigstep":"Disque de musique","music_disc_precipice":"Disque de musique","music_disc_relic":"Disque de musique","music_disc_stal":"Disque de musique","music_disc_strad":"Disque de musique","music_disc_tears":"Disque de musique","music_disc_wait":"Disque de musique","music_disc_ward":"Disque de musique","mutton":"Mouton cru","name_tag":"Étiquette","nautilus_shell":"Coquille de nautile","nautilus_spawn_egg":"Oeuf d'apparition de nautile","nether_brick":"Brique du Nether","nether_star":"Étoile du Nether","netherite_axe":"Hache en netherite","netherite_boots":"Bottes en netherite","netherite_chestplate":"Plastron en netherite","netherite_helmet":"Casque en netherite","netherite_hoe":"Houe en netherite","netherite_horse_armor":"Armure en netherite pour cheval","netherite_ingot":"Lingot de netherite","netherite_leggings":"Jambières en netherite","netherite_nautilus_armor":"Armure en netherite pour nautile","netherite_pickaxe":"Pioche en netherite","netherite_scrap":"Fragments de netherite","netherite_shovel":"Pelle en netherite","netherite_spear":"Lance en netherite","netherite_sword":"Épée en netherite","netherite_upgrade_smithing_template":"Modèle de forge","oak_boat":"Bateau en chêne","oak_chest_boat":"Bateau de stockage en chêne","ocean_explorer_map":"Carte d'exploration des océans","ocean_monument_map":"Carte de monument océanique","ocelot_spawn_egg":"Oeuf d'apparition d'ocelot","ominous_bottle":"Fiole funeste","ominous_trial_key":"Clé des épreuves funeste","orange_bundle":"Sac orange","orange_cushion":"Coussin orange","orange_dye":"Teinture orange","orange_harness":"Harnais orange","painting":"Tableau","pale_oak_boat":"Bateau en chêne pâle","pale_oak_chest_boat":"Bateau de stockage en chêne pâle","panda_spawn_egg":"Oeuf d'apparition de panda","paper":"Papier","parched_spawn_egg":"Oeuf d'apparition de desséché","parrot_spawn_egg":"Oeuf d'apparition de perroquet","phantom_membrane":"Membrane de Phantom","phantom_spawn_egg":"Oeuf d'apparition de Phantom","pig_spawn_egg":"Oeuf d'apparition de cochon","piglin_banner_pattern":"Motif de bannière","piglin_brute_spawn_egg":"Oeuf d'apparition de Piglin barbare","piglin_spawn_egg":"Oeuf d'apparition de Piglin","pillager_spawn_egg":"Oeuf d'apparition de pillard","pink_bundle":"Sac rose","pink_cushion":"Coussin rose","pink_dye":"Teinture rose","pink_harness":"Harnais rose","pitcher_pod":"Gousse de planturne","plains_village_map":"Carte de village des plaines","plenty_pottery_shard":"Tesson de poterie de richesse","plenty_pottery_sherd":"Tesson de poterie de richesse","poisonous_potato":"Pomme de terre empoisonnée","polar_bear_spawn_egg":"Oeuf d'apparition d'ours blanc","poplar_boat":"Bateau en peuplier","poplar_chest_boat":"Bateau de stockage en peuplier","popped_chorus_fruit":"Chorus éclaté","porkchop":"Côtelette de porc crue","potato":"Pomme de terre","potion":"Potion","pottery_shard_archer":"Tesson de poterie d'archer","pottery_shard_arms_up":"Tesson de poterie de figure","pottery_shard_prize":"Tesson de poterie de joyau","pottery_shard_skull":"Tesson de poterie de crâne","powder_snow_bucket":"Seau de neige poudreuse","prismarine_crystals":"Cristaux de prismarine","prismarine_shard":"Éclat de prismarine","prize_pottery_shard":"Tesson de poterie de joyau","prize_pottery_sherd":"Tesson de poterie de joyau","pufferfish":"Poisson-globe","pufferfish_bucket":"Poisson-globe dans un seau","pufferfish_spawn_egg":"Oeuf d'apparition de poisson-globe","pumpkin_pie":"Tarte à la citrouille","pumpkin_seeds":"Graines de citrouille","purple_bundle":"Sac violet","purple_cushion":"Coussin violet","purple_dye":"Teinture violette","purple_harness":"Harnais violet","quartz":"Quartz du Nether","rabbit":"Lapin cru","rabbit_foot":"Patte de lapin","rabbit_hide":"Peau de lapin","rabbit_spawn_egg":"Oeuf d'apparition de lapin","rabbit_stew":"Ragoût de lapin","raiser_armor_trim_smithing_template":"Modèle de forge","ravager_spawn_egg":"Oeuf d'apparition de ravageur","raw_copper":"Cuivre brut","raw_gold":"Or brut","raw_iron":"Fer brut","recovery_compass":"Boussole de récupération","red_bundle":"Sac rouge","red_cushion":"Coussin rouge","red_dye":"Teinture rouge","red_harness":"Harnais rouge","redstone":"Poudre de redstone","resin_brick":"Brique de résine","rib_armor_trim_smithing_template":"Modèle de forge","rotten_flesh":"Chair putréfiée","saddle":"Selle","salmon":"Saumon cru","salmon_bucket":"Saumon dans un seau","salmon_spawn_egg":"Oeuf d'apparition de saumon","savanna_village_map":"Carte de village de la savane","scrape_pottery_sherd":"Tesson de poterie de hache","scute":"Écaille","sentry_armor_trim_smithing_template":"Modèle de forge","shaper_armor_trim_smithing_template":"Modèle de forge","sheaf_pottery_shard":"Tesson de poterie d'épis","sheaf_pottery_sherd":"Tesson de poterie d'épis","shears":"Cisailles","sheep_spawn_egg":"Oeuf d'apparition de mouton","shelter_pottery_shard":"Tesson de poterie d'abri","shelter_pottery_sherd":"Tesson de poterie d'abri","shield":"Bouclier","shulker_shell":"Carapace de Shulker","shulker_spawn_egg":"Oeuf d'apparition de Shulker","sign":"Pancarte","silence_armor_trim_smithing_template":"Modèle de forge","silverfish_spawn_egg":"Oeuf d'apparition de poisson d'argent","skeleton_horse_spawn_egg":"Oeuf d'apparition de cheval-squelette","skeleton_spawn_egg":"Oeuf d'apparition de squelette","skull_banner_pattern":"Motif de bannière","skull_pottery_shard":"Tesson de poterie de crâne","skull_pottery_sherd":"Tesson de poterie de crâne","slime_ball":"Boule de slime","slime_spawn_egg":"Oeuf d'apparition de Slime","smithing_template":"Modèle de forge","sniffer_spawn_egg":"Oeuf d'apparition de renifleur","snort_pottery_shard":"Tesson de poterie de renifleur","snort_pottery_sherd":"Tesson de poterie de renifleur","snout_armor_trim_smithing_template":"Modèle de forge","snow_golem_spawn_egg":"Oeuf d'apparition de golem de neige","snowball":"Boule de neige","snowy_village_map":"Carte de village des neiges","spectral_arrow":"Flèche spectrale","spider_eye":"Oeil d'araignée","spider_spawn_egg":"Oeuf d'apparition d'araignée","spire_armor_trim_smithing_template":"Modèle de forge","splash_potion":"Potion jetable","spruce_boat":"Bateau en sapin","spruce_chest_boat":"Bateau de stockage en sapin","spyglass":"Longue-vue","squid_spawn_egg":"Oeuf d'apparition de poulpe","stick":"Bâton","stone_axe":"Hache en pierre","stone_hoe":"Houe en pierre","stone_pickaxe":"Pioche en pierre","stone_shovel":"Pelle en pierre","stone_spear":"Lance en pierre","stone_sword":"Épée en pierre","stray_spawn_egg":"Oeuf d'apparition de vagabond","strider_spawn_egg":"Oeuf d'apparition d'arpenteur","string":"Ficelle","sugar":"Sucre","sulfur_cube_bucket":"Cube de soufre dans un seau","sulfur_cube_spawn_egg":"Oeuf d'apparition de cube de soufre","suspicious_stew":"Soupe suspecte","swamp_explorer_map":"Carte d'exploration des marais","swamp_hut_map":"Carte de cabane des marais","sweet_berries":"Baies sucrées","tadpole_bucket":"Têtard dans un seau","tadpole_spawn_egg":"Oeuf d'apparition de têtard","taiga_village_map":"Carte de village de la taïga","tide_armor_trim_smithing_template":"Modèle de forge","tipped_arrow":"Flèche à effet","tnt_minecart":"Wagonnet à TNT","torchflower_seeds":"Graines de torche-fleur","totem_of_undying":"Totem d'immortalité","trader_llama_spawn_egg":"Oeuf d'apparition de lama de marchand","trial_explorer_map":"Carte de chambres des épreuves","trial_key":"Clé des épreuves","trident":"Trident","tropical_fish":"Poisson tropical","tropical_fish_bucket":"Poisson tropical dans un seau","tropical_fish_spawn_egg":"Oeuf d'apparition de poisson tropical","turtle_helmet":"Carapace de tortue","turtle_scute":"Écaille de tortue","turtle_spawn_egg":"Oeuf d'apparition de tortue","vex_armor_trim_smithing_template":"Modèle de forge","vex_spawn_egg":"Oeuf d'apparition de Vex","villager_spawn_egg":"Oeuf d'apparition de villageois","vindicator_spawn_egg":"Oeuf d'apparition de vindicateur","wandering_trader_spawn_egg":"Oeuf d'apparition de marchand ambulant","ward_armor_trim_smithing_template":"Modèle de forge","warden_spawn_egg":"Oeuf d'apparition de Warden","warm_ocean_ruins_map":"Carte de ruines océaniques chaudes","warped_fungus_on_a_stick":"Champignon biscornu sur un bâton","water_bucket":"Seau d'eau","wayfinder_armor_trim_smithing_template":"Modèle de forge","wheat_seeds":"Graines de blé","white_bundle":"Sac blanc","white_cushion":"Coussin blanc","white_dye":"Teinture blanche","white_harness":"Harnais blanc","wild_armor_trim_smithing_template":"Modèle de forge","wind_charge":"Charge de vent","witch_spawn_egg":"Oeuf d'apparition de sorcière","wither_skeleton_spawn_egg":"Oeuf d'apparition de Wither squelette","wither_spawn_egg":"Oeuf d'apparition de Wither","wolf_armor":"Armure pour loup","wolf_spawn_egg":"Oeuf d'apparition de loup","wooden_axe":"Hache en bois","wooden_hoe":"Houe en bois","wooden_pickaxe":"Pioche en bois","wooden_shovel":"Pelle en bois","wooden_spear":"Lance en bois","wooden_sword":"Épée en bois","woodland_explorer_map":"Carte d'exploration des bois","woodland_mansion_map":"Carte de manoir des bois","writable_book":"Livre et plume","written_book":"Livre écrit","yellow_bundle":"Sac jaune","yellow_cushion":"Coussin jaune","yellow_dye":"Teinture jaune","yellow_harness":"Harnais jaune","zoglin_spawn_egg":"Oeuf d'apparition de Zoglin","zombie_horse_spawn_egg":"Oeuf d'apparition de cheval-zombie","zombie_nautilus_spawn_egg":"Oeuf d'apparition de nautile-zombie","zombie_spawn_egg":"Oeuf d'apparition de zombie","zombie_villager_spawn_egg":"Oeuf d'apparition de zombie-villageois","zombified_piglin_spawn_egg":"Oeuf d'apparition de Piglin zombifié"},"e":{"aqua_affinity":"Affinité aquatique","bane_of_arthropods":"Fléau des arthropodes","binding_curse":"Malédiction du lien éternel","blast_protection":"Protection contre les explosions","breach":"Brèche","channeling":"Canalisation","density":"Densité","depth_strider":"Agilité aquatique","efficiency":"Efficacité","feather_falling":"Chute amortie","fire_aspect":"Aura de feu","fire_protection":"Protection contre le feu","flame":"Flamme","fortune":"Fortune","frost_walker":"Semelles givrantes","impaling":"Empalement","infinity":"Infinité","knockback":"Recul","looting":"Butin","loyalty":"Loyauté","luck_of_the_sea":"Chance de la mer","lunge":"Élan","lure":"Appât","mending":"Raccommodage","multishot":"Tir multiple","piercing":"Perforation","power":"Puissance","projectile_protection":"Protection contre les projectiles","protection":"Protection","punch":"Frappe","quick_charge":"Charge rapide","respiration":"Apnée","riptide":"Impulsion","sharpness":"Tranchant","silk_touch":"Toucher de soie","smite":"Châtiment","soul_speed":"Agilité des âmes","sweeping":"Affilage","sweeping_edge":"Affilage","swift_sneak":"Furtivité rapide","thorns":"Épines","unbreaking":"Solidité","vanishing_curse":"Malédiction de disparition","wind_burst":"Rafale de vent"},"f":{"absorption":"Absorption","bad_omen":"Mauvais présage","blindness":"Cécité","breath_of_the_nautilus":"Respiration du nautile","conduit_power":"Force de conduit","darkness":"Obscurité","dolphins_grace":"Grâce du dauphin","fire_resistance":"Résistance au feu","freezing":"Gel","glowing":"Surbrillance","haste":"Célérité","health_boost":"Bonus de vie","hero_of_the_village":"Héros du village","hunger":"Faim","infested":"Infestation","instant_damage":"Dégâts instantanés","instant_health":"Soin instantané","invisibility":"Invisibilité","jump_boost":"Sauts améliorés","levitation":"Lévitation","luck":"Chance","mining_fatigue":"Fatigue de minage","nausea":"Nausée","night_vision":"Vision nocturne","oozing":"Viscosité","poison":"Poison","raid_omen":"Présage d'invasion","regeneration":"Régénération","resistance":"Résistance","saturation":"Saturation","slow_falling":"Chute lente","slowness":"Lenteur","speed":"Rapidité","strength":"Force","trial_omen":"Présage d'épreuve","unluck":"Malchance","water_breathing":"Respiration aquatique","weakness":"Faiblesse","weaving":"Tissage","wind_charged":"Souffle","wither":"Décomposition"},"b":{"badlands":"Badlands","bamboo_jungle":"Jungle de bambous","basalt_deltas":"Deltas de basalte","beach":"Plage","birch_forest":"Forêt de bouleaux","cherry_grove":"Bosquet de cerisiers","cold_ocean":"Océan froid","crimson_forest":"Forêt carmin","dappled_forest":"Forêt ambrée","dark_forest":"Forêt sombre","deep_cold_ocean":"Océan froid profond","deep_dark":"Abîmes","deep_frozen_ocean":"Océan gelé profond","deep_lukewarm_ocean":"Océan tiède profond","deep_ocean":"Océan profond","desert":"Désert","dripstone_caves":"Cavernes de spéléothèmes","end_barrens":"Terres stériles de l'End","end_highlands":"Hautes terres de l'End","end_midlands":"Terres moyennes de l'End","eroded_badlands":"Badlands érodées","flower_forest":"Forêt fleurie","forest":"Forêt","frozen_ocean":"Océan gelé","frozen_peaks":"Pics gelés","frozen_river":"Rivière gelée","grove":"Bosquet","ice_caves":"Cavernes de glace","ice_spikes":"Stalagmites de glace","jagged_peaks":"Pics dentelés","jungle":"Jungle","lukewarm_ocean":"Océan tiède","lush_caves":"Cavernes luxuriantes","mangrove_swamp":"Marais à mangroves","meadow":"Prairie","mushroom_fields":"Champs de champignons","nether_wastes":"Terres désolées du Nether","ocean":"Océan","old_growth_birch_forest":"Forêt ancienne de bouleaux","old_growth_pine_taiga":"Taïga ancienne de pins","old_growth_spruce_taiga":"Taïga ancienne de sapins","pale_garden":"Jardin pâle","plains":"Plaines","river":"Rivière","savanna":"Savane","savanna_plateau":"Plateau de savane","small_end_islands":"Petites îles de l'End","snowy_beach":"Plage enneigée","snowy_plains":"Plaines enneigées","snowy_slopes":"Pentes enneigées","snowy_taiga":"Taïga enneigée","soul_sand_valley":"Vallée des âmes","sparse_jungle":"Jungle clairsemée","stony_peaks":"Pics rocheux","stony_shore":"Côte rocheuse","sulfur_caves":"Cavernes de soufre","sunflower_plains":"Plaines de tournesols","swamp":"Marais","taiga":"Taïga","the_end":"L'End","the_void":"Le vide","warm_ocean":"Océan chaud","warped_forest":"Forêt biscornue","windswept_forest":"Forêt venteuse","windswept_gravelly_hills":"Collines graveleuses venteuses","windswept_hills":"Collines venteuses","windswept_savanna":"Savane venteuse","wooded_badlands":"Badlands boisées"},"t":{"bolt":"Ornement des boulons","coast":"Ornement des littoraux","dune":"Ornement des dunes","eye":"Ornement de l'oeil","flow":"Ornement des tourbillons","host":"Ornement des hôtes","raiser":"Ornement des éleveurs","rib":"Ornement des côtes","sentry":"Ornement des sentinelles","shaper":"Ornement des modeleurs","silence":"Ornement du silence","snout":"Ornement des groins","spire":"Ornement des tours","tide":"Ornement des marées","vex":"Ornement des Vex","ward":"Ornement des abîmes","wayfinder":"Ornement des éclaireurs","wild":"Ornement des jungles"},"d":{"creeper_banner_pattern":"Face de Creeper","disc_fragment_5":"Disque de musique - 5","flow_banner_pattern":"Tourbillon","flower_banner_pattern":"Fleur","globe_banner_pattern":"Globe","guster_banner_pattern":"Rafaleur","mojang_banner_pattern":"Symbole","music_disc_11":"C418 - 11","music_disc_13":"C418 - 13","music_disc_5":"Samuel Åberg - 5","music_disc_blocks":"C418 - blocks","music_disc_cat":"C418 - cat","music_disc_chirp":"C418 - chirp","music_disc_creator":"Lena Raine - Creator","music_disc_creator_music_box":"Lena Raine - Creator (boîte à musique)","music_disc_far":"C418 - far","music_disc_mall":"C418 - mall","music_disc_mellohi":"C418 - mellohi","music_disc_otherside":"Lena Raine - otherside","music_disc_pigstep":"Lena Raine - Pigstep","music_disc_precipice":"Aaron Cherof - Precipice","music_disc_relic":"Aaron Cherof - Relic","music_disc_stal":"C418 - stal","music_disc_strad":"C418 - strad","music_disc_wait":"C418 - wait","music_disc_ward":"C418 - ward","piglin_banner_pattern":"Groin","skull_banner_pattern":"Crâne","music_disc_flurry":"Hyper Potions - Flurry"}};
const GPU_WGSL = "// \uc2dc\ub4dc \ucc3e\uae30 GPU 1\ucc28 \uac80\uc0ac (\uc790\ubc14 1.18+ \ubc14\uc774\uc634, \ube60\ub978 \uac80\uc0c9). CPU\uac00 \ud1b5\uacfc\ud55c \uc2dc\ub4dc\ub97c \ub2e4\uc2dc \uc815\ud655\ud788 \ud655\uc778\ud568\n@group(0) @binding(0) var<storage, read> C: array<u32>;\n@group(0) @binding(1) var<storage, read> RNG_: array<vec2<f32>>;\n@group(0) @binding(2) var<storage, read> TR: array<i32>;\n@group(0) @binding(3) var<storage, read> SPL: array<f32>;\n@group(0) @binding(4) var<storage, read> MASK: array<u32>;\n@group(0) @binding(5) var<storage, read_write> OUT: array<atomic<u32>>;\n\nfn add64(a: vec2<u32>, b: vec2<u32>) -> vec2<u32> { let lo = a.x + b.x; return vec2<u32>(lo, a.y + b.y + select(0u, 1u, lo < a.x)); }\nfn shl64(a: vec2<u32>, n: u32) -> vec2<u32> { if (n >= 32u) { return vec2<u32>(0u, a.x << (n - 32u)); } if (n == 0u) { return a; } return vec2<u32>(a.x << n, (a.y << n) | (a.x >> (32u - n))); }\nfn shr64(a: vec2<u32>, n: u32) -> vec2<u32> { if (n >= 32u) { return vec2<u32>(a.y >> (n - 32u), 0u); } if (n == 0u) { return a; } return vec2<u32>((a.x >> n) | (a.y << (32u - n)), a.y >> n); }\nfn rotl64(a: vec2<u32>, n: u32) -> vec2<u32> { return shl64(a, n) | shr64(a, 64u - n); }\nfn lt64(a: vec2<u32>, b: vec2<u32>) -> bool { return a.y < b.y || (a.y == b.y && a.x < b.x); }\nfn mul32(a: u32, b: u32) -> vec2<u32> {\n  let a0 = a & 0xffffu; let a1 = a >> 16u; let b0 = b & 0xffffu; let b1 = b >> 16u;\n  let p00 = a0 * b0; let p01 = a0 * b1; let p10 = a1 * b0; let p11 = a1 * b1;\n  let mid = (p00 >> 16u) + (p01 & 0xffffu) + (p10 & 0xffffu);\n  return vec2<u32>((p00 & 0xffffu) | (mid << 16u), p11 + (p01 >> 16u) + (p10 >> 16u) + (mid >> 16u));\n}\nfn mul64(a: vec2<u32>, b: vec2<u32>) -> vec2<u32> { let r = mul32(a.x, b.x); return vec2<u32>(r.x, r.y + a.x * b.y + a.y * b.x); }\n\nvar<private> S: vec4<u32>;\nfn xset(v: vec2<u32>) {\n  let XL = vec2<u32>(0x7f4a7c15u, 0x9e3779b9u); let XH = vec2<u32>(0xf3bcc909u, 0x6a09e667u);\n  let A = vec2<u32>(0x1ce4e5b9u, 0xbf58476du); let B = vec2<u32>(0x133111ebu, 0x94d049bbu);\n  var l = v ^ XH; var h = add64(l, XL);\n  l = mul64(l ^ shr64(l, 30u), A); h = mul64(h ^ shr64(h, 30u), A);\n  l = mul64(l ^ shr64(l, 27u), B); h = mul64(h ^ shr64(h, 27u), B);\n  l = l ^ shr64(l, 31u); h = h ^ shr64(h, 31u);\n  S = vec4<u32>(l, h);\n}\nfn xnext() -> vec2<u32> {\n  let l = S.xy; var h = S.zw;\n  let n = add64(rotl64(add64(l, h), 17u), l);\n  h = h ^ l;\n  S = vec4<u32>(rotl64(l, 49u) ^ h ^ shl64(h, 21u), rotl64(h, 28u));\n  return n;\n}\nfn xdouble() -> f32 { let n = xnext(); return f32(n.y >> 8u) * (1.0 / 16777216.0); }\nfn xint(n: u32) -> u32 {\n  var r = mul32(xnext().x, n);\n  if (r.x < n) { let thr = (0u - n) % n; while (r.x < thr) { r = mul32(xnext().x, n); } }\n  return r.y;\n}\n\nconst OCT = array<vec2<u32>,17>(vec2<u32>(1712978322u, 3323182966u),vec2<u32>(2451336437u, 2129545050u),vec2<u32>(4184355092u, 4227868622u),vec2<u32>(3193331402u, 3522988549u),vec2<u32>(2818647666u, 2979585635u),vec2<u32>(3158326979u, 265783231u),vec2<u32>(3557752498u, 919807726u),vec2<u32>(4173227569u, 137355861u),vec2<u32>(2231631966u, 251039430u),vec2<u32>(2307028303u, 4044515346u),vec2<u32>(2099111524u, 3843856590u),vec2<u32>(3827926282u, 1836796391u),vec2<u32>(2074195810u, 3180385591u),vec2<u32>(1390069848u, 1406377063u),vec2<u32>(2229757819u, 3030535546u),vec2<u32>(885388808u, 3757712053u),vec2<u32>(1827622268u, 3574007816u));\nconst OCTH = array<vec2<u32>,17>(vec2<u32>(1720825962u, 2504479736u),vec2<u32>(1871553555u, 4072487234u),vec2<u32>(1305214419u, 3076051861u),vec2<u32>(3420299867u, 3693754645u),vec2<u32>(1056421288u, 2072300244u),vec2<u32>(2719697080u, 1956946716u),vec2<u32>(574382954u, 1542049304u),vec2<u32>(585030785u, 1318457758u),vec2<u32>(2725811776u, 1219936147u),vec2<u32>(70299818u, 628759911u),vec2<u32>(855903301u, 1603565735u),vec2<u32>(581060471u, 774923206u),vec2<u32>(430396557u, 3228768212u),vec2<u32>(179723070u, 3167864232u),vec2<u32>(2391389636u, 37747046u),vec2<u32>(3546700969u, 3115742487u),vec2<u32>(3354669833u, 1846956524u));\nstruct PInfo { md5lo: vec2<u32>, md5hi: vec2<u32>, omin: i32, len: i32, amp: f32, s0: u32, n: u32 };\nconst PI_ = array<PInfo,6>(PInfo(vec2<u32>(1935609215u, 1551788841u),vec2<u32>(3161672072u, 4158156571u),-10,6,1.25,0u,4u),PInfo(vec2<u32>(3906737806u, 2176535842u),vec2<u32>(2707620813u, 4056462526u),-8,6,1.1111111111111112,4u,4u),PInfo(vec2<u32>(182691426u, 2206755997u),vec2<u32>(457369773u, 2946906278u),-9,9,1.5,8u,18u),PInfo(vec2<u32>(93286360u, 3492057574u),vec2<u32>(2495707776u, 1200771372u),-9,5,1.3888888888888888,26u,8u),PInfo(vec2<u32>(1794265988u, 134551759u),vec2<u32>(2773478357u, 1061026624u),-3,4,1.25,34u,6u),PInfo(vec2<u32>(907029300u, 4022923085u),vec2<u32>(1242506474u, 468642610u),-7,6,1.25,40u,6u));\nconst PA = array<array<f32,9>,6>(array<f32,9>(1.5,0.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0),array<f32,9>(1.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0),array<f32,9>(1.0,1.0,2.0,2.0,2.0,1.0,1.0,1.0,1.0),array<f32,9>(1.0,1.0,0.0,1.0,1.0,0.0,0.0,0.0,0.0),array<f32,9>(1.0,1.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0),array<f32,9>(1.0,2.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0));\nconst NOCT: u32 = 46u;\n\n\n// \uc2dc\ub4dc \ud558\ub098\ub97c \uc791\uc5c5 \ubb36\uc74c(64\uac1c) \uc804\uccb4\uac00 \ud568\uaed8 \uacc4\uc0b0: \ub178\uc774\uc988 \ud45c\ub294 \ubb36\uc74c\uc774 \uac19\uc774 \uc4f0\ub294 \uba54\ubaa8\ub9ac\uc5d0 \ud55c \ubc8c\ub9cc \ub460\nvar<workgroup> T: array<u32, 2990>;   // 46 octaves \u00d7 65\nvar<workgroup> oa: array<f32, 46>; var<workgroup> ob: array<f32, 46>; var<workgroup> oc: array<f32, 46>;\nvar<workgroup> oamp: array<f32, 46>; var<workgroup> ofl: array<f32, 46>; var<workgroup> oh2: array<u32, 46>;\nvar<workgroup> od2: array<f32, 46>; var<workgroup> ot2: array<f32, 46>;\nvar<private> XLO: vec2<u32>; var<private> XHI: vec2<u32>;\n\nfn tget(base: u32, i: u32) -> u32 { return (T[base + (i >> 2u)] >> ((i & 3u) * 8u)) & 255u; }\nfn tset(base: u32, i: u32, v: u32) { let k = base + (i >> 2u); let sh = (i & 3u) * 8u; T[k] = (T[k] & ~(255u << sh)) | (v << sh); }\nfn fade(d: f32) -> f32 { return d * d * d * (d * (d * 6.0 - 15.0) + 10.0); }\nfn perlinInit(k: u32) {\n  oa[k] = xdouble() * 256.0; ob[k] = xdouble() * 256.0; oc[k] = xdouble() * 256.0;\n  let base = k * 65u;\n  for (var i = 0u; i < 64u; i++) { let b = i * 4u; T[base + i] = b | ((b + 1u) << 8u) | ((b + 2u) << 16u) | ((b + 3u) << 24u); }\n  for (var i = 0u; i < 256u; i++) { let j = xint(256u - i) + i; let a = tget(base, i); let c = tget(base, j); tset(base, i, c); tset(base, j, a); }\n  T[base + 64u] = tget(base, 0u);\n  let fb = floor(ob[k]); oh2[k] = u32(i32(fb)) & 255u; od2[k] = ob[k] - fb; ot2[k] = fade(od2[k]);\n}\n// \uc625\ud0c0\ube0c k \ud558\ub098\ub97c \uc774 \uc2a4\ub808\ub4dc\uac00 \uc900\ube44 (\uc625\ud0c0\ube0c\ub9c8\ub2e4 \ub09c\uc218 \uc904\uae30\uac00 \ub530\ub85c\ub77c \ub098\ub220\uc11c \ud574\ub3c4 \uac19\uc74c)\nfn initOctave(k: u32) {\n  var p = 0u; for (var q = 0u; q < 6u; q++) { if (k >= PI_[q].s0 && k < PI_[q].s0 + PI_[q].n) { p = q; } }\n  let info = PI_[p]; let j = k - info.s0;\n  var nzc = 0u; for (var i = 0; i < info.len; i++) { if (PA[p][i] != 0.0) { nzc++; } }\n  let half = select(0u, 1u, j >= nzc); let jj = j - half * nzc;\n  S = vec4<u32>(XLO ^ info.md5lo, XHI ^ info.md5hi);\n  var ol = xnext(); var oh = xnext(); if (half == 1u) { ol = xnext(); oh = xnext(); }\n  var lac = exp2(f32(info.omin)); let L = info.len; var per = exp2(f32(L - 1)) / (exp2(f32(L)) - 1.0); var cnt = 0u;\n  for (var i = 0; i < L; i++) {\n    let am = PA[p][i];\n    if (am != 0.0) { if (cnt == jj) { let q = u32(16 + info.omin + i); S = vec4<u32>(ol ^ OCT[q], oh ^ OCTH[q]); perlinInit(k); oamp[k] = am * per; ofl[k] = lac * select(1.0, 337.0 / 331.0, half == 1u); } cnt++; }\n    lac *= 2.0; per *= 0.5;\n  }\n}\nconst GX = array<f32,16>(1.,-1.,1.,-1.,1.,-1.,1.,-1.,0.,0.,0.,0.,1.,0.,-1.,0.);\nconst GY = array<f32,16>(1.,1.,-1.,-1.,0.,0.,0.,0.,1.,-1.,1.,-1.,1.,-1.,1.,-1.);\nconst GZ = array<f32,16>(0.,0.,0.,0.,1.,1.,-1.,-1.,1.,1.,-1.,-1.,0.,1.,0.,-1.);\nfn g(i: u32, a: f32, b: f32, c: f32) -> f32 { let k = i & 15u; return GX[k] * a + GY[k] * b + GZ[k] * c; }\nfn perlin(k: u32, x: f32, y: f32, z: f32) -> f32 {\n  let base = k * 65u; var d2 = od2[k]; var h2 = oh2[k]; var t2 = ot2[k];\n  if (y != 0.0) { let yy = y + ob[k]; let fy = floor(yy); h2 = u32(i32(fy)) & 255u; d2 = yy - fy; t2 = fade(d2); }\n  var d1 = x + oa[k]; var d3 = z + oc[k];\n  let i1 = floor(d1); let i3 = floor(d3); d1 -= i1; d3 -= i3;\n  let h1 = u32(i32(i1)) & 255u; let h3 = u32(i32(i3)) & 255u;\n  let t1 = fade(d1); let t3 = fade(d3);\n  let v1a = (tget(base, h1) + h2) & 255u; let v1b = (tget(base, h1 + 1u) + h2) & 255u;\n  let v2a = (tget(base, v1a) + h3) & 255u; let v2b = (tget(base, v1a + 1u) + h3) & 255u;\n  let v3a = (tget(base, v1b) + h3) & 255u; let v3b = (tget(base, v1b + 1u) + h3) & 255u;\n  var l1 = g(tget(base, v2a), d1, d2, d3); var l5 = g(tget(base, v2a + 1u), d1, d2, d3 - 1.0);\n  let l2 = g(tget(base, v3a), d1 - 1.0, d2, d3); let l6 = g(tget(base, v3a + 1u), d1 - 1.0, d2, d3 - 1.0);\n  var l3 = g(tget(base, v2b), d1, d2 - 1.0, d3); var l7 = g(tget(base, v2b + 1u), d1, d2 - 1.0, d3 - 1.0);\n  let l4 = g(tget(base, v3b), d1 - 1.0, d2 - 1.0, d3); let l8 = g(tget(base, v3b + 1u), d1 - 1.0, d2 - 1.0, d3 - 1.0);\n  l1 = mix(l1, l2, t1); l3 = mix(l3, l4, t1); l5 = mix(l5, l6, t1); l7 = mix(l7, l8, t1);\n  l1 = mix(l1, l3, t2); l5 = mix(l5, l7, t2);\n  return mix(l1, l5, t3);\n}\nfn dp(p: u32, x: f32, y: f32, z: f32) -> f32 {\n  let info = PI_[p]; var v = 0.0;\n  for (var k = info.s0; k < info.s0 + info.n; k++) { let f = ofl[k]; v += oamp[k] * perlin(k, x * f, y * f, z * f); }\n  return v * info.amp;\n}\n\n// ---- \uae4a\uc774 \uc2a4\ud50c\ub77c\uc778 (\uc7ac\uadc0 \uc5c6\uc774 4\ub2e8\uacc4) ----\nvar<private> SV: array<f32, 4>;\nfn sp4(n: u32) -> f32 {\n  let b = n * 38u; let len = u32(SPL[b]); if (len == 1u) { return SPL[b + 2u]; }\n  let f = SV[u32(SPL[b + 1u])]; var i = 0u;\n  for (; i < len; i++) { if (SPL[b + 2u + i] >= f) { break; } }\n  if (i == 0u || i == len) { if (i != 0u) { i--; } let c = u32(SPL[b + 26u + i]); let v = SPL[c * 38u + 2u]; return v + SPL[b + 14u + i] * (f - SPL[b + 2u + i]); }\n  var c = u32(SPL[b + 26u + i - 1u]); let nn = SPL[c * 38u + 2u]; c = u32(SPL[b + 26u + i]); let o = SPL[c * 38u + 2u];\n  let gg = SPL[b + 2u + i - 1u]; let h = SPL[b + 2u + i]; let k = (f - gg) / (h - gg); let l = SPL[b + 14u + i - 1u]; let m = SPL[b + 14u + i];\n  let p = l * (h - gg) - (o - nn); let q = -m * (h - gg) + (o - nn);\n  return mix(nn, o, k) + k * (1.0 - k) * mix(p, q, k);\n}\nfn sp3(n: u32) -> f32 {\n  let b = n * 38u; let len = u32(SPL[b]); if (len == 1u) { return SPL[b + 2u]; }\n  let f = SV[u32(SPL[b + 1u])]; var i = 0u;\n  for (; i < len; i++) { if (SPL[b + 2u + i] >= f) { break; } }\n  if (i == 0u || i == len) { if (i != 0u) { i--; } let c = u32(SPL[b + 26u + i]); let v = select(sp4(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); return v + SPL[b + 14u + i] * (f - SPL[b + 2u + i]); }\n  var c = u32(SPL[b + 26u + i - 1u]); let nn = select(sp4(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); c = u32(SPL[b + 26u + i]); let o = select(sp4(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5);\n  let gg = SPL[b + 2u + i - 1u]; let h = SPL[b + 2u + i]; let k = (f - gg) / (h - gg); let l = SPL[b + 14u + i - 1u]; let m = SPL[b + 14u + i];\n  let p = l * (h - gg) - (o - nn); let q = -m * (h - gg) + (o - nn);\n  return mix(nn, o, k) + k * (1.0 - k) * mix(p, q, k);\n}\nfn sp2(n: u32) -> f32 {\n  let b = n * 38u; let len = u32(SPL[b]); if (len == 1u) { return SPL[b + 2u]; }\n  let f = SV[u32(SPL[b + 1u])]; var i = 0u;\n  for (; i < len; i++) { if (SPL[b + 2u + i] >= f) { break; } }\n  if (i == 0u || i == len) { if (i != 0u) { i--; } let c = u32(SPL[b + 26u + i]); let v = select(sp3(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); return v + SPL[b + 14u + i] * (f - SPL[b + 2u + i]); }\n  var c = u32(SPL[b + 26u + i - 1u]); let nn = select(sp3(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); c = u32(SPL[b + 26u + i]); let o = select(sp3(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5);\n  let gg = SPL[b + 2u + i - 1u]; let h = SPL[b + 2u + i]; let k = (f - gg) / (h - gg); let l = SPL[b + 14u + i - 1u]; let m = SPL[b + 14u + i];\n  let p = l * (h - gg) - (o - nn); let q = -m * (h - gg) + (o - nn);\n  return mix(nn, o, k) + k * (1.0 - k) * mix(p, q, k);\n}\nfn sp1(n: u32) -> f32 {\n  let b = n * 38u; let len = u32(SPL[b]); if (len == 1u) { return SPL[b + 2u]; }\n  let f = SV[u32(SPL[b + 1u])]; var i = 0u;\n  for (; i < len; i++) { if (SPL[b + 2u + i] >= f) { break; } }\n  if (i == 0u || i == len) { if (i != 0u) { i--; } let c = u32(SPL[b + 26u + i]); let v = select(sp2(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); return v + SPL[b + 14u + i] * (f - SPL[b + 2u + i]); }\n  var c = u32(SPL[b + 26u + i - 1u]); let nn = select(sp2(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); c = u32(SPL[b + 26u + i]); let o = select(sp2(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5);\n  let gg = SPL[b + 2u + i - 1u]; let h = SPL[b + 2u + i]; let k = (f - gg) / (h - gg); let l = SPL[b + 14u + i - 1u]; let m = SPL[b + 14u + i];\n  let p = l * (h - gg) - (o - nn); let q = -m * (h - gg) + (o - nn);\n  return mix(nn, o, k) + k * (1.0 - k) * mix(p, q, k);\n}\nfn sp0(n: u32) -> f32 {\n  let b = n * 38u; let len = u32(SPL[b]); if (len == 1u) { return SPL[b + 2u]; }\n  let f = SV[u32(SPL[b + 1u])]; var i = 0u;\n  for (; i < len; i++) { if (SPL[b + 2u + i] >= f) { break; } }\n  if (i == 0u || i == len) { if (i != 0u) { i--; } let c = u32(SPL[b + 26u + i]); let v = select(sp1(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); return v + SPL[b + 14u + i] * (f - SPL[b + 2u + i]); }\n  var c = u32(SPL[b + 26u + i - 1u]); let nn = select(sp1(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5); c = u32(SPL[b + 26u + i]); let o = select(sp1(c), SPL[c * 38u + 2u], SPL[c * 38u] < 1.5);\n  let gg = SPL[b + 2u + i - 1u]; let h = SPL[b + 2u + i]; let k = (f - gg) / (h - gg); let l = SPL[b + 14u + i - 1u]; let m = SPL[b + 14u + i];\n  let p = l * (h - gg) - (o - nn); let q = -m * (h - gg) + (o - nn);\n  return mix(nn, o, k) + k * (1.0 - k) * mix(p, q, k);\n}\nfn splineRoot() -> f32 { return sp0(u32(C[30])); }\n\n\n// ---- \ubc14\uc774\uc634 \ud2b8\ub9ac (\uc7ac\uadc0\ub97c \uc2a4\ud0dd\uc73c\ub85c) ----\nvar<private> NP: array<i32, 6>;\nfn tnode(i: u32) -> vec2<u32> { let o = u32(2 * i32(C[41])) + 2u * i; return vec2<u32>(u32(TR[o]), u32(TR[o + 1u])); }\nfn tdist(idx: u32) -> vec2<u32> {\n  let node = tnode(idx); var ds = vec2<u32>(0u, 0u);\n  for (var i = 0u; i < 6u; i++) {\n    let w = select(node.y, node.x, i < 4u); let pi = (w >> ((i & 3u) * 8u)) & 255u;\n    let a = NP[i] - TR[2u * pi + 1u]; let b = TR[2u * pi] - NP[i];\n    var d = 0; if (a > 0) { d = a; } else if (b > 0) { d = b; }\n    let dd = u32(d); ds = add64(ds, mul32(dd, dd));\n  }\n  return ds;\n}\nfn climateToBiome() -> u32 {\n  let order = C[31]; let len = C[32];\n  var fin: array<u32, 8>; var fstep: array<u32, 8>; var fdep: array<u32, 8>; var fleaf: array<u32, 8>;\n  var fds: array<vec2<u32>, 8>; var fi: array<u32, 8>; var fdsi: array<vec2<u32>, 8>;\n  var sp = 0u; var ret = 0u; var have = false;\n  // \ucc98\uc74c \ud638\ucd9c: idx 0, alt 0, ds \ucd5c\ub300, depth 0\n  var cIdx = 0u; var cAlt = 0u; var cDs = vec2<u32>(0xffffffffu, 0xffffffffu); var cDep = 0u; var calling = true;\n  loop {\n    if (calling) {\n      calling = false;\n      if (C[33u + cDep] == 0u) { ret = cIdx; have = true; }\n      else {\n        var d = cDep; var step = 0u;\n        loop { step = C[33u + d]; d++; if (cIdx + step < len) { break; } }\n        fin[sp] = (tnode(cIdx).y >> 16u) & 0xffffu; fstep[sp] = step; fdep[sp] = d; fleaf[sp] = cAlt; fds[sp] = cDs; fi[sp] = 0u; sp++;\n      }\n    }\n    if (have) {\n      if (sp == 0u) { break; }\n      let f = sp - 1u; have = false;\n      let leaf2 = ret; var dl = fdsi[f]; if (fin[f] != leaf2) { dl = tdist(leaf2); }\n      if (lt64(dl, fds[f])) { fds[f] = dl; fleaf[f] = leaf2; }\n      fin[f] += fstep[f]; fi[f]++;\n      if (fin[f] >= len) { ret = fleaf[f]; sp--; have = true; continue; }\n    }\n    let f = sp - 1u;\n    if (fi[f] >= order) { ret = fleaf[f]; sp--; have = true; continue; }\n    let dsi = tdist(fin[f]);\n    if (lt64(dsi, fds[f])) { fdsi[f] = dsi; cIdx = fin[f]; cAlt = fleaf[f]; cDs = fds[f]; cDep = fdep[f]; calling = true; continue; }\n    fin[f] += fstep[f]; fi[f]++;\n    if (fin[f] >= len) { ret = fleaf[f]; sp--; have = true; }\n  }\n  return (tnode(ret).y >> 16u) & 255u;\n}\nfn pv(w: f32) -> f32 { return -(abs(abs(w) - 0.6666667) - 0.33333334) * 3.0; }\n// \uae30\ud6c4 \uac12 (\uae4a\uc774 \ube7c\uace0) at quart (qx, qz): \uc88c\ud45c \ud754\ub4e4\uae30 \ud3ec\ud568\nfn climate(qx: i32, qz: i32) -> vec2<f32> {\n  let x = f32(qx); let z = f32(qz);\n  let px = x + dp(4u, x, 0.0, z) * 4.0; let pz = z + dp(4u, z, x, 0.0) * 4.0;\n  return vec2<f32>(px, pz);\n}\nfn biomeAt(qx: i32, qy: i32, qz: i32) -> u32 {\n  let P = climate(qx, qz);\n  let c = dp(2u, P.x, 0.0, P.y); let e = dp(3u, P.x, 0.0, P.y); let w = dp(5u, P.x, 0.0, P.y);\n  SV = array<f32, 4>(c, e, pv(w), w);\n  let off = splineRoot() + 0.015;\n  let d = 1.0 - f32(qy * 4) / 128.0 - 83.0 / 160.0 + off;\n  let t = dp(0u, P.x, 0.0, P.y); let h = dp(1u, P.x, 0.0, P.y);\n  NP = array<i32, 6>(i32(10000.0 * t), i32(10000.0 * h), i32(10000.0 * c), i32(10000.0 * e), i32(10000.0 * d), i32(10000.0 * w));\n  return climateToBiome();\n}\n\n// ---- \uc2a4\ud3f0 ----\nfn missSq(v: i32, lo: i32, hi: i32) -> u32 { var d = 0; if (v > hi) { d = v - hi; } else if (v < lo) { d = lo - v; } return u32(d) * u32(d); }\nfn missSqS(v: f32, lo: i32, hi: i32) -> u32 { return missSq(i32(10000.0 * v), lo, hi); }\nconst MAXV = vec2<u32>(0xffffffffu, 0xffffffffu);\n// \uc790\ubc14 \uc2a4\ud3f0 \uc801\ud569\ub3c4. bound\ubcf4\ub2e4 \ub098\ube60\uc9c8 \uac8c \ud655\uc2e4\ud558\uba74 \uc911\uac04\uc5d0 \uadf8\ub9cc\ub460 (\uacb0\uacfc\ub294 \uac19\uc74c)\nfn javaFitness(x: i32, z: i32, bound: vec2<u32>) -> vec2<u32> {\n  var lbase = vec2<u32>(u32(x * x) + u32(z * z), 0u);\n  if (C[9] == 1u) { let s = f32(x * x + z * z) / (2500.0 * 2500.0); lbase = vec2<u32>(u32(s * s * 1e8), 0u); }\n  if (!lt64(lbase, bound)) { return MAXV; }\n  let P = climate(x >> 2, z >> 2);\n  var ds = missSqS(dp(2u, P.x, 0.0, P.y), -1100, 10000);\n  let w = i32(10000.0 * dp(5u, P.x, 0.0, P.y));\n  ds += min(missSq(w, -10000, -1600), missSq(w, 1600, 10000));\n  var f = select(add64(shl64(vec2<u32>(ds, 0u), 22u), lbase), add64(lbase, vec2<u32>(ds, 0u)), C[9] == 1u);\n  if (!lt64(f, bound)) { return MAXV; }\n  ds += missSqS(dp(0u, P.x, 0.0, P.y), -10000, 10000) + missSqS(dp(1u, P.x, 0.0, P.y), -10000, 10000) + missSqS(dp(3u, P.x, 0.0, P.y), -10000, 10000);\n  return select(add64(shl64(vec2<u32>(ds, 0u), 22u), lbase), add64(lbase, vec2<u32>(ds, 0u)), C[9] == 1u);\n}\nfn bedScore(x: i32, z: i32, bound: vec2<u32>) -> vec2<u32> {\n  let dist = vec2<u32>(u32(x) * u32(x) + u32(z) * u32(z), 0u);\n  if (!lt64(dist, bound)) { return MAXV; }\n  let P = climate(x >> 2, z >> 2);\n  let base = missSqS(dp(2u, P.x, 0.0, P.y), -1099, 10000);\n  let w = i32(10000.0 * dp(5u, P.x, 0.0, P.y));\n  var best = base + min(missSq(w, -10000, -1599), missSq(w, 1599, 10000));\n  if (!lt64(add64(dist, shl64(vec2<u32>(best, 0u), 22u)), bound)) { return MAXV; }\n  best += missSqS(dp(0u, P.x, 0.0, P.y), -10000, 10000) + missSqS(dp(1u, P.x, 0.0, P.y), -10000, 10000) + missSqS(dp(3u, P.x, 0.0, P.y), -10000, 10000);\n  return add64(dist, shl64(vec2<u32>(best, 0u), 22u));\n}\n@group(0) @binding(9) var<storage, read> BOX: array<vec2<f32>>;   // [p*9 + i] \ubc14\uc774\uc634 i\uc758 \uae30\ud6c4 \ubc94\uc704 (\uc9c0\uc810 \ud558\ub098\ub97c \ubcfc \ub54c\ub77c \uc5ec\uc720\ub294 \uc870\uae08)\nfn inBox(p: u32, v: f32, cand: u32) -> u32 {\n  var c = cand; let x = v * 10000.0;\n  for (var i = 0u; i < C[4]; i++) { let bit = 1u << i; if ((c & bit) == 0u) { continue; } let r = BOX[p * 9u + i]; if (x < r.x || x > r.y) { c &= ~bit; } }\n  return c;\n}\n// \uc9c0\uc810 \ud558\ub098: \uae30\ud6c4 \uac12\uc744 \ud558\ub098\uc529 \uad6c\ud558\uba74\uc11c \ucc3e\ub294 \ubc14\uc774\uc634\uc774 \ub420 \uac00\ub9dd\uc774 \uc5c6\uc73c\uba74 \ubc14\ub85c \uadf8\ub9cc\ub460\nfn biomeIf(qx: i32, qy: i32, qz: i32, cand0: u32) -> u32 {\n  let P = climate(qx, qz);\n  let c = dp(2u, P.x, 0.0, P.y); var cand = inBox(2u, c, cand0); if (cand == 0u) { return 9999u; }\n  let w = dp(5u, P.x, 0.0, P.y); cand = inBox(5u, w, cand); if (cand == 0u) { return 9999u; }\n  let e = dp(3u, P.x, 0.0, P.y); cand = inBox(3u, e, cand); if (cand == 0u) { return 9999u; }\n  let t = dp(0u, P.x, 0.0, P.y); cand = inBox(0u, t, cand); if (cand == 0u) { return 9999u; }\n  let h = dp(1u, P.x, 0.0, P.y); cand = inBox(1u, h, cand); if (cand == 0u) { return 9999u; }\n  SV = array<f32, 4>(c, e, pv(w), w);\n  let d = 1.0 - f32(qy * 4) / 128.0 - 83.0 / 160.0 + splineRoot() + 0.015;\n  cand = inBox(4u, d, cand); if (cand == 0u) { return 9999u; }\n  NP = array<i32, 6>(i32(10000.0 * t), i32(10000.0 * h), i32(10000.0 * c), i32(10000.0 * e), i32(10000.0 * d), i32(10000.0 * w));\n  return climateToBiome();\n}\nfn inMask(i: u32, b: u32) -> bool { return (MASK[i * 8u + (b >> 5u)] & (1u << (b & 31u))) != 0u; }\n\nvar<workgroup> wPts: array<vec2<i32>, 64>; var<workgroup> wN: u32; var<workgroup> wFit: array<vec2<u32>, 64>;\nvar<workgroup> wBest: vec2<u32>; var<workgroup> wBX: i32; var<workgroup> wBZ: i32; var<workgroup> wOK: atomic<u32>;\nvar<workgroup> wGen: vec4<f32>;   // \uc810 \ub9cc\ub4e4\uae30 \uc0c1\ud0dc (rad, ang, ring \ub05d)\nvar<workgroup> wDone: u32;\nfn better(a: vec2<u32>, b: vec2<u32>) -> bool { return lt64(a, b); }\n// \uc2a4\ud3f0: \uace0\ub9ac \uc704 \uc810\ub4e4\uc744 \uc21c\uc11c\ub300\ub85c 64\uac1c\uc529 \uaebc\ub0b4 \ud568\uaed8 \uacc4\uc0b0\ud558\uace0, \uac00\uc7a5 \uc88b\uc740 \uac83(\uac19\uc73c\uba74 \uc55e\uc758 \uac83)\uc744 \uace0\ub984 \u2192 CPU\uc640 \uac19\uc740 \uacb0\uacfc\nfn spawnWG(lid: u32) -> vec2<i32> {\n  let java = C[9] != 3u;\n  if (lid == 0u) { wBX = 0; wBZ = 0; }\n  if (lid == 0u) { if (java) { wBest = javaFitness(0, 0, MAXV); } else { wBest = bedScore(0, 0, MAXV); } }\n  workgroupBarrier();\n  let npass = select(1, 2, java);\n  for (var ps = 0; ps < npass; ps++) {\n    let wb = workgroupUniformLoad(&wBest); if (java && wb.x == 0u && wb.y == 0u) { break; }\n    let maxrad = select(512.0, 2048.0, ps == 0); let st = select(32.0, 512.0, ps == 0);\n    let cx = workgroupUniformLoad(&wBX); let cz = workgroupUniformLoad(&wBZ);\n    if (lid == 0u) { wGen = vec4<f32>(st, 0.0, 0.0, 0.0); wDone = 0u; }\n    workgroupBarrier();\n    loop {\n      if (lid == 0u) {   // \ub2e4\uc74c 64\uac1c \uc810 (CPU\uc640 \uac19\uc740 \uc21c\uc11c\u00b7\uac19\uc740 \uc18c\uc218 \ub204\uc801)\n        var n = 0u; var rad = wGen.x; var ang = wGen.y;\n        if (java) {\n          loop { if (n >= 64u || rad > maxrad) { break; }\n            if (ang <= 6.2831855) { wPts[n] = vec2<i32>(cx + i32(sin(ang) * rad), cz + i32(cos(ang) * rad)); n++; ang += st / rad; }\n            else { rad += st; ang = 0.0; } }\n        } else {\n          loop { if (n >= 64u || rad > 2048.0) { break; }\n            wPts[n] = vec2<i32>(i32(sin(ang) * rad), i32(cos(ang) * rad)); n++;\n            let nx = 512.0 / rad + ang; if (nx > 6.2831855) { ang = 0.0; rad += 512.0; } else { ang = nx; } }\n        }\n        wGen = vec4<f32>(rad, ang, 0.0, 0.0); wN = n; if (n == 0u) { wDone = 1u; }\n      }\n      workgroupBarrier();\n      if (workgroupUniformLoad(&wDone) == 1u) { break; }\n      let n = wN; let bound = wBest;\n      var f = MAXV;\n      if (lid < n) { let p = wPts[lid]; if (java) { f = javaFitness(p.x, p.y, bound); } else { f = bedScore(p.x, p.y, bound); } }\n      wFit[lid] = f;\n      workgroupBarrier();\n      if (lid == 0u) { for (var i = 0u; i < n; i++) { if (better(wFit[i], wBest)) { wBest = wFit[i]; wBX = wPts[i].x; wBZ = wPts[i].y; } } }\n      workgroupBarrier();\n    }\n  }\n  let bx = workgroupUniformLoad(&wBX); let bz = workgroupUniformLoad(&wBZ);\n  if (java) { return vec2<i32>(bx & ~15, bz & ~15); }\n  return vec2<i32>(bx, bz);\n}\n\n@compute @workgroup_size(64)\nfn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) lid: u32) {\n  let si = wid.x + wid.y * 65535u;\n  if (si >= C[2]) { return; }\n  let seed = add64(vec2<u32>(C[0], C[1]), vec2<u32>(si, 0u));\n  xset(seed); XLO = xnext(); XHI = xnext();\n  if (lid < NOCT) { initOctave(lid); }\n  workgroupBarrier();\n  var cx = i32(C[7]); var cz = i32(C[8]);\n  if (C[9] != 0u) { let s = spawnWG(lid); cx = s.x; cz = s.y; }\n  let nb = C[4]; let R = i32(C[5]); let step = i32(C[6]); let all = (1u << nb) - 1u; let R2 = R * R;\n  // 1\ucc28: \uae30\ud6c4 \uac12\ub9c8\ub2e4 \ub530\ub85c (\ube60\ub978 \uac80\uc0c9), \uc9c0\uc810\uc740 \ubb36\uc74c\uc774 \ub098\ub220 \ub9e1\uc74c\n  if (C[10] != 0u) {\n    let S2 = step * 2; let ORD = array<u32, 5>(2u, 0u, 1u, 3u, 5u); let G = (2 * R) / S2 + 1; let NG = u32(G * G);\n    for (var oi = 0u; oi < 5u; oi++) {\n      let p = ORD[oi]; let need = C[24u + p]; if (need == 0u) { continue; }\n      if (lid == 0u) { atomicStore(&wOK, 0u); }\n      workgroupBarrier();\n      for (var q0 = 0u; q0 < NG; q0 += 64u) {\n        let q = q0 + lid;\n        if (q < NG) { let x = -R + i32(q % u32(G)) * S2; let z = -R + i32(q / u32(G)) * S2;\n          if (x * x + z * z <= R2) {\n            let v = dp(p, f32(cx + x) / 4.0, 0.0, f32(cz + z) / 4.0) * 10000.0; var ok = 0u;\n            for (var i = 0u; i < nb; i++) { let bit = 1u << i; if ((need & bit) == 0u) { continue; } let r = RNG_[p * 9u + i]; if (v >= r.x && v <= r.y) { ok |= bit; } }\n            if (ok != 0u) { atomicOr(&wOK, ok); } } }\n        if (workgroupUniformLoad(&wOK) == need) { break; }\n      }\n      if (workgroupUniformLoad(&wOK) != need) { return; }\n    }\n  }\n  // 2\ucc28: \uc2e4\uc81c \ubc14\uc774\uc634 (64\uce78 \uac04\uaca9 \uba3c\uc800, \uadf8\ub2e4\uc74c 32\uce78), \uc9c0\uc810\uc740 \ubb36\uc74c\uc774 \ub098\ub220 \ub9e1\uc74c\n  if (lid == 0u) { atomicStore(&wOK, 0u); }\n  workgroupBarrier();\n  for (var ps = 0; ps < 2; ps++) {\n    let st = select(step, step * 2, ps == 0); let G = (2 * R) / st + 1; let NG = u32(G * G);\n    for (var q0 = 0u; q0 < NG; q0 += 64u) {\n      let q = q0 + lid; let found = atomicLoad(&wOK);\n      if (q < NG && found != all) {\n        let x = -R + i32(q % u32(G)) * st; let z = -R + i32(q / u32(G)) * st;\n        let skip = (ps == 1 && ((x + R) % (2 * step)) == 0 && ((z + R) % (2 * step)) == 0) || x * x + z * z > R2;\n        if (!skip) {\n          var bs = array<i32, 4>(-9, -9, -9, -9); var got = 0u;\n          for (var i = 0u; i < nb; i++) {\n            if ((found & (1u << i)) != 0u) { continue; }\n            let k = C[16u + i];\n            if (bs[k] == -9) {\n              var cm = 0u; for (var j = 0u; j < nb; j++) { if ((found & (1u << j)) == 0u && C[16u + j] == k) { cm |= 1u << j; } }\n              bs[k] = i32(biomeIf((cx + x) >> 2, i32(C[12u + k]) >> 2, (cz + z) >> 2, cm));\n            }\n            if (bs[k] != 9999 && inMask(i, u32(bs[k]))) { got |= 1u << i; }\n          }\n          if (got != 0u) { atomicOr(&wOK, got); }\n        }\n      }\n      if (workgroupUniformLoad(&wOK) == all) { break; }\n    }\n    if (workgroupUniformLoad(&wOK) == all) { break; }\n  }\n  if (lid == 0u && atomicLoad(&wOK) == all) {\n    let o = atomicAdd(&OUT[0], 1u);\n    if (o < C[42]) { atomicStore(&OUT[1u + o * 2u], seed.x); atomicStore(&OUT[2u + o * 2u], seed.y); }\n  }\n}\n\n// \ud655\uc778\uc6a9: \uc2dc\ub4dc \ud558\ub098(C[0],C[1])\ub85c \uc9c0\uc810 \ubaa9\ub85d\uc758 \ubc14\uc774\uc634\uacfc \uc2a4\ud3f0\uc744 \uacc4\uc0b0 (\uc791\uc5c5 \ubb36\uc74c \ud558\ub098\uac00 64\uac1c\uc529)\n@group(0) @binding(8) var<storage, read> DPTS: array<i32>;\n@compute @workgroup_size(64)\nfn dbg(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) lid: u32) {\n  let n = u32(DPTS[0]);\n  xset(vec2<u32>(C[0], C[1])); XLO = xnext(); XHI = xnext();\n  if (lid < NOCT) { initOctave(lid); }\n  workgroupBarrier();\n  if (wid.x == 0u) { let s = spawnWG(lid); if (lid == 0u) { atomicStore(&OUT[1u + n], u32(s.x)); atomicStore(&OUT[2u + n], u32(s.y)); } }\n  let i = wid.x * 64u + lid;\n  if (i < n) { atomicStore(&OUT[1u + i], biomeIf(DPTS[1u + i * 3u], DPTS[2u + i * 3u], DPTS[3u + i * 3u], 0xffu)); }\n  if (lid == 999u) { atomicStore(&OUT[0], MASK[0] + u32(RNG_[0].x)); }   // \ubb36\uc74c \uce78 \ub9de\ucd94\uae30\uc6a9\n}\n";
const COLORS = ["000070","8db360","fa9418","606060","056621","0b6a5f","07f9b2","0000ff","572526","8080ff","7070d6","a0a0ff","ffffff","a0a0a0","ff00ff","a000ff","fade55","d25f12","22551c","163933","72789a","507b0a","2c4205","60930f","000030","a2a284","faf0c0","307444","1f5f32","40511a","31554a","243f36","596651","454f3e","5b7352","bdb25f","a79d64","d94515","b09765","ca8c65","4b4bab","c9c959","b5b536","7070cc","0000ac","000090","202070","000050","000040","202038","404090","2f560f","47840e","789e31","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","b5db88","ffbc40","888888","2d8e49","339287","2fffda","000000","000000","000000","000000","000000","b4dcdc","000000","000000","000000","000000","000000","000000","000000","000000","78a332","000000","88bb37","000000","000000","000000","589c6c","47875a","687942","597d72","000000","818e79","6d7766","839b7a","e5da87","cfc58c","ff6d3d","d8bf8d","f2b48d","849500","5c6c04","4d3a2e","981a11","49907b","645f63","4e3012","283c00","000000","60a445","47726c","c4c4c4","dcdcc8","b0b3ce","7b8f74","031f29","2ccc8e","ff91c8","696d95","c8d232","eb9234","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000","000000"];
COLORS[186] = "c9cac2"; COLORS[189] = "8fd6f2";
// 엔드: 섬이 있는 곳은 엔드 돌 색, 작은 섬 지대는 거의 빈 공간이라 어둡게
COLORS[9] = "d9d29e"; COLORS[41] = "c4bc86"; COLORS[42] = "e0d9a8"; COLORS[43] = "a8a074"; COLORS[40] = "b9b088"; COLORS[-2] = "120f1a";
const BIOMES = [
  {id:-1, name:"Océan (tous)", en:"", g:"Groupes", y:256, color:"2a4fb0"},
  {id:-2, name:"Badlands (tous)", en:"", g:"Groupes", y:256, color:"d25f12"},
  {id:186, name:"Jardin pâle", en:"pale_garden", g:"Rares", y:256},
  {id:184, name:"Marais à mangroves", en:"mangrove_swamp", g:"Rares", y:256},
  {id:185, name:"Bosquet de cerisiers", en:"cherry_grove", g:"Rares", y:256},
  {id:14, name:"Champs de champignons", en:"mushroom_fields", g:"Rares", y:256},
  {id:140, name:"Stalagmites de glace", en:"ice_spikes", g:"Rares", y:256},
  {id:165, name:"Badlands érodées", en:"eroded_badlands", g:"Rares", y:256},
  {id:168, name:"Jungle de bambous", en:"bamboo_jungle", g:"Rares", y:256},
  {id:129, name:"Plaines de tournesols", en:"sunflower_plains", g:"Rares", y:256},
  {id:132, name:"Forêt fleurie", en:"flower_forest", g:"Rares", y:256},
  {id:188, name:"Forêt ambrée", en:"dappled_forest", g:"Rares", y:256},
  {id:1, name:"Plaines", en:"plains", g:"Plaines et forêts", y:256},
  {id:4, name:"Forêt", en:"forest", g:"Plaines et forêts", y:256},
  {id:27, name:"Forêt de bouleaux", en:"birch_forest", g:"Plaines et forêts", y:256},
  {id:155, name:"Forêt ancienne de bouleaux", en:"old_growth_birch_forest", g:"Plaines et forêts", y:256},
  {id:29, name:"Forêt sombre", en:"dark_forest", g:"Plaines et forêts", y:256},
  {id:177, name:"Prairie", en:"meadow", g:"Plaines et forêts", y:256},
  {id:6, name:"Marais", en:"swamp", g:"Plaines et forêts", y:256},
  {id:7, name:"Rivière", en:"river", g:"Plaines et forêts", y:256},
  {id:2, name:"Désert", en:"desert", g:"Chauds", y:256},
  {id:35, name:"Savane", en:"savanna", g:"Chauds", y:256},
  {id:36, name:"Plateau de savane", en:"savanna_plateau", g:"Chauds", y:256},
  {id:163, name:"Savane venteuse", en:"windswept_savanna", g:"Chauds", y:256},
  {id:21, name:"Jungle", en:"jungle", g:"Chauds", y:256},
  {id:23, name:"Jungle clairsemée", en:"sparse_jungle", g:"Chauds", y:256},
  {id:37, name:"Badlands", en:"badlands", g:"Chauds", y:256},
  {id:38, name:"Badlands boisées", en:"wooded_badlands", g:"Chauds", y:256},
  {id:5, name:"Taïga", en:"taiga", g:"Froids", y:256},
  {id:30, name:"Taïga enneigée", en:"snowy_taiga", g:"Froids", y:256},
  {id:32, name:"Taïga ancienne de pins", en:"old_growth_pine_taiga", g:"Froids", y:256},
  {id:160, name:"Taïga ancienne de sapins", en:"old_growth_spruce_taiga", g:"Froids", y:256},
  {id:12, name:"Plaines enneigées", en:"snowy_plains", g:"Froids", y:256},
  {id:11, name:"Rivière gelée", en:"frozen_river", g:"Froids", y:256},
  {id:26, name:"Plage enneigée", en:"snowy_beach", g:"Froids", y:256},
  {id:3, name:"Collines venteuses", en:"windswept_hills", g:"Montagnes", y:256},
  {id:131, name:"Collines graveleuses venteuses", en:"windswept_gravelly_hills", g:"Montagnes", y:256},
  {id:34, name:"Forêt venteuse", en:"windswept_forest", g:"Montagnes", y:256},
  {id:178, name:"Bosquet", en:"grove", g:"Montagnes", y:256},
  {id:179, name:"Pentes enneigées", en:"snowy_slopes", g:"Montagnes", y:256},
  {id:180, name:"Pics dentelés", en:"jagged_peaks", g:"Montagnes", y:256},
  {id:181, name:"Pics gelés", en:"frozen_peaks", g:"Montagnes", y:256},
  {id:182, name:"Pics rocheux", en:"stony_peaks", g:"Montagnes", y:256},
  {id:16, name:"Plage", en:"beach", g:"Côtes et océan", y:256},
  {id:25, name:"Côte rocheuse", en:"stony_shore", g:"Côtes et océan", y:256},
  {id:0, name:"Océan", en:"ocean", g:"Côtes et océan", y:256},
  {id:24, name:"Océan profond", en:"deep_ocean", g:"Côtes et océan", y:256},
  {id:44, name:"Océan chaud", en:"warm_ocean", g:"Côtes et océan", y:256},
  {id:45, name:"Océan tiède", en:"lukewarm_ocean", g:"Côtes et océan", y:256},
  {id:48, name:"Océan tiède profond", en:"deep_lukewarm_ocean", g:"Côtes et océan", y:256},
  {id:46, name:"Océan froid", en:"cold_ocean", g:"Côtes et océan", y:256},
  {id:49, name:"Océan froid profond", en:"deep_cold_ocean", g:"Côtes et océan", y:256},
  {id:10, name:"Océan gelé", en:"frozen_ocean", g:"Côtes et océan", y:256},
  {id:50, name:"Océan gelé profond", en:"deep_frozen_ocean", g:"Côtes et océan", y:256},
  {id:175, name:"Cavernes luxuriantes", en:"lush_caves", g:"Souterrains", y:0, under:true},
  {id:174, name:"Cavernes de spéléothèmes", en:"dripstone_caves", g:"Souterrains", y:0, under:true},
  {id:183, name:"Abîmes", en:"deep_dark", g:"Souterrains", y:-40, under:true},
  {id:187, name:"Cavernes de soufre", en:"sulfur_caves", g:"Souterrains", y:0, under:true},
  {id:189, name:"Cavernes de glace", en:"ice_caves", g:"Souterrains", y:0, under:true},
];
// 바이옴 이름도 게임 한국어판 공식 이름으로
if (typeof KO !== "undefined") for (const b of BIOMES) if (b.en && KO.b[b.en]) b.name = KO.b[b.en];
const NAME = {}; for (const b of BIOMES) if (b.id >= 0) NAME[b.id] = b.name;
Object.assign(NAME, { [-2]: "Le vide", 8: "Terres désolées du Nether", 170: "Vallée des âmes", 171: "Forêt carmin", 172: "Forêt biscornue", 173: "Deltas de basalte", 9: "L'End", 40: "Petites îles de l'End", 41: "Terres moyennes de l'End", 42: "Hautes terres de l'End", 43: "Terres stériles de l'End" });
const colorOf = b => "#" + (b.color || COLORS[b.id] || "888888");
const STRUCTS = [
  {id:5,  name:"Village", ic:"V", c:"#b7791f"},
  {id:13, name:"Cité antique", ic:"A", c:"#1f3b57"},
  {id:25, name:"Chambres des épreuves", ic:"T", c:"#b8642c"},
  {id:27, name:"Fort", ic:"S", c:"#6b3fa0"},
  {id:9,  name:"Manoir des bois", ic:"M", c:"#5a3a22"},
  {id:8,  name:"Monument sous-marin", ic:"O", c:"#1b8a8f"},
  {id:7,  name:"Épave", ic:"W", c:"#7a5b3a"},
  {id:6,  name:"Ruines sous-marines", ic:"R", c:"#3d7a6a"},
  {id:14, name:"Trésor enfoui", ic:"B", c:"#c49a12"},
  {id:2,  name:"Temple de la jungle", ic:"J", c:"#4c7a1e"},
  {id:1,  name:"Temple du désert", ic:"P", c:"#c9a347"},
  {id:3,  name:"Cabane de sorcière", ic:"H", c:"#4a5a3a"},
  {id:4,  name:"Igloo", ic:"I", c:"#8fb3c9"},
  {id:10, name:"Avant-poste de pillards", ic:"O", c:"#5b5f66"},
  {id:11, name:"Portail en ruine", ic:"P", c:"#7b3fbf"},
  {id:24, name:"Ruines de piste", ic:"T", c:"#9a6b4f"},
  {id:26, name:"Campement abandonné", ic:"C", c:"#c0562a"},
  // 지도 전용 (시드 찾기 조건에는 안 들어감)
  {id:200, name:"Entrée de grotte", map:true},
  {id:201, name:"Donjon", map:true},
  {id:401, name:"Donjon à squelettes", map:true, dsub:0}, {id:402, name:"Donjon à zombies", map:true, dsub:1}, {id:403, name:"Donjon à araignées", map:true, dsub:3},   // 던전 몹별 칩 (계산은 201 하나로)
  {id:202, name:"Lac de lave souterrain", map:true},
  {id:203, name:"Lac de lave en surface", map:true},
  {id:204, name:"Ravin", map:true},
  {id:205, name:"Tronçon de slime", map:true},
  {id:206, name:"Point d’apparition", map:true},
  {id:207, name:"Île centrale (piliers, portail, plateforme)", map:true, dim:1},
  {id:208, name:"Portails du dragon (reliés)", map:true, dim:1},
  {id:210, name:"Générateur (fichier du monde)", map:true, anyDim:true, scan:true},
  {id:211, name:"Lave à l’air (fichier du monde)", map:true, anyDim:true, scan:true},
  {id:212, name:"Lave souterraine (fichier du monde)", map:true, anyDim:true, scan:true},
  {id:15, name:"Mine abandonnée", map:true},
  {id:17, name:"Géode d’améthyste", map:true},
  {id:16, name:"Puits du désert", map:true},
  {id:213, name:"Fossile", map:true},
  {id:100, name:"Générateur (araignée venimeuse)", map:true},
  {id:101, name:"Générateur (poisson d’argent)", map:true},
  {id:18, name:"Forteresse du Nether", dim:-1, map:true},
  {id:19, name:"Vestiges de bastion", dim:-1, map:true},
  {id:12, name:"Portail en ruine", dim:-1, map:true},
  {id:20, name:"Fossile du Nether", dim:-1, map:true},
  {id:102, name:"Générateur (blaze)", dim:-1, map:true},
  {id:21, name:"Cité de l’End", dim:1, map:true},
  {id:121, name:"Cité de l’End (avec navire)", dim:1, map:true},
  {id:22, name:"Passerelle de l'End", dim:1, map:true},
];
for (const s of STRUCTS) s.dim = s.dim || 0;
// 시드 찾기 조건: 기본 구조물 + 지도 전용 구조물·지형(확장 조건, 작업자에서 따로 검사)
const EXT_ORDER = [205, 15, 17, 204, 100, 27, 101, 18, 19, 12, 20, 102, 21, 121, 22, 201, 202, 203, 200];
const EXT_SET = new Set(EXT_ORDER);
const SLOW_ST = new Set([200, 201, 202, 203]);
const SEARCH_NAME = { 12: "Portail en ruine (Nether)", 200: "Grande entrée de grotte", 205: "Tronçon de slime 2×2" };
// 상자 아이템 조건 (300번부터): 오버월드 구조물 상자 안에 그 아이템이 있는 곳
const LOOT_SEARCH = [
  { name: "Diamant", m: "diamond" }, { name: "Pomme dorée enchantée", m: "enchanted_golden_apple" }, { name: "Pomme dorée", m: "golden_apple" },
  { name: "Équipement en diamant", m: "diamond_*" }, { name: "Livre enchanté", m: "@book" }, { name: "Modèle de forge (garniture)", m: "*_armor_trim_smithing_template" },
  { name: "Émeraude", m: "emerald" }, { name: "Selle", m: "saddle" }, { name: "Étiquette", m: "name_tag" }, { name: "Obsidienne", m: "obsidian" }];
LOOT_SEARCH.forEach((it, k) => { const id = 300 + k; EXT_ORDER.push(id); EXT_SET.add(id); SLOW_ST.add(id); });
// 세부 종류 조건 (320번부터): 지하실 있는 이글루, 마을 종류, 버려진 마을
const SUB_SEARCH = [
  { name: "Igloo (avec sous-sol)", st: 4, f: "basement" }, { name: "Village des plaines", st: 5, f: 0 }, { name: "Village du désert", st: 5, f: 1 }, { name: "Village de savane", st: 5, f: 2 },
  { name: "Village de taïga", st: 5, f: 3 }, { name: "Village enneigé", st: 5, f: 4 }, { name: "Village abandonné", st: 5, f: "zombie" }];
SUB_SEARCH.forEach((it, k) => { const id = 320 + k; EXT_ORDER.splice(1, 0, id); EXT_SET.add(id); });
const LOOT_ITEMS = LOOT_SEARCH.map(it => it.m);
const SEARCH_STRUCTS = STRUCTS.filter(s => !s.map || EXT_SET.has(s.id)).concat(LOOT_SEARCH.map((it, k) => ({ id: 300 + k, name: it.name, dim: 0, map: true, loot: true })))
  .concat(SUB_SEARCH.map((it, k) => ({ id: 320 + k, name: it.name, dim: 0, map: true, loot: true, iconOf: it.st })));
const SEARCH_GROUP = id => { if (id >= 320) return "Surface"; if (id >= 300) return "Objets de coffre (coffres des structures de surface)"; const st = SBY[id]; if (st.dim === -1) return "Nether (depuis le point d’apparition ÷ 8)"; if (st.dim === 1) return "End (depuis la sortie du premier portail du dragon)";
  if ([13, 25, 27, 200, 201, 202, 203, 100, 101, 15, 17, 213].includes(id)) return "Souterrain"; if (id === 204 || id === 205) return "Relief"; return "Surface"; };
const SEARCH_GROUPS = ["Surface", "Souterrain", "Relief", "Nether (depuis le point d’apparition ÷ 8)", "End (depuis la sortie du premier portail du dragon)", "Objets de coffre (coffres des structures de surface)"];
const SMALL_ST = new Set([17, 100, 20, 15, 22, 200, 201, 202, 203, 204, 210, 211, 212]); // 아주 촘촘한 것은 항상 작게
const GLOBAL_ST = new Set([27, 101]); // 월드 전체를 한 번에 계산하는 것 (지하 요새 128개)
const SNAME = {}; const SBY = {}; for (const s of STRUCTS) { SNAME[s.id] = s.name; SBY[s.id] = s; }
for (const s of SEARCH_STRUCTS) if (s.loot) { SNAME[s.id] = s.name; SBY[s.id] = s; }
SNAME[209] = "Où mène le portail";
// 구조물 아이콘: 16×16 도트. 각 구조물의 대표 특징(종, 차원문 틀, 열쇠 등)을 단순하게 새로 그림
const PIX_PAL = {"①": "#5f5a57", "②": "#6d6764", "③": "#7c7672", "④": "#7f7f7f", "⑤": "#8d8682", "⑥": "#999999", "⑦": "#b0b0b0", "ⓕ": "#a2824e", "Ⓐ": "#efe2ad", "Ⓑ": "#d8c27e", "Ⓒ": "#b09752", "Ⓓ": "#3f76e4", "Ⓔ": "#8db7f5", "Ⓕ": "#efe8d2", "Ⓖ": "#c4bb9a", "ℂ": "#f1d6ee", "ℙ": "#d6409f", "k": "#17181b", "w": "#f4f4f4", "y": "#f2c230", "Y": "#b07d12", "o": "#e07b28", "O": "#a24d14", "b": "#8a5a2c", "B": "#4e2f15", "g": "#5fae3c", "G": "#2e6a28", "t": "#35d0c0", "T": "#11615f", "p": "#a35ae0", "P": "#4b1c7a", "s": "#9a9a9a", "S": "#5c5c5c", "d": "#3b3f47", "D": "#24272d", "c": "#9fe8ff", "n": "#ecd796", "N": "#c9a55a", "r": "#d63a3a", "R": "#8e1f1f", "m": "#6f8f4c", "i": "#eef6fa", "I": "#b3c9d6", "v": "#63b8a6", "V": "#2c6e64", "e": "#d9d6a4", "E": "#97946a", "l": "#3fd69c", "x": "#0d0d12", "q": "#4fa08b", "Q": "#2b6656", "u": "#4fd3f2", "L": "#5dffb0", "j": "#1d8f5c", "h": "#b86a43", "H": "#7f4428", "z": "#c8b39a", "Z": "#8f8172", "a": "#3a8fd6", "f": "#7a4a2a", "F": "#4a2a16", "1": "#5a2428", "2": "#33151a", "3": "#2b2731", "4": "#45404d", "5": "#b38ab3", "6": "#7d5a82", "7": "#e8e2f0", "8": "#c9a24a", "9": "#3e2a6b", "0": "#d49df2", "!": "#8c5bd1", "@": "#f4f0e0", "#": "#bdb59a", "$": "#6b6b6b", "%": "#2a3a4a", "^": "#c23b3b", "&": "#f0c23a", "*": "#ff9d2e", "(": "#a0a0a8", ")": "#55565c", "-": "#1a1a20", "+": "#2e8b8b", "Ж": "#4f8a3a", "ж": "#2f5a22", "Ч": "#e6e6e0", "ч": "#a8a8a0", "Ш": "#ff6a1a", "ш": "#ffb347", "Щ": "#c2410c", "α": "#cfe3ef", "β": "#8aa1ae", "γ": "#4f6470", "δ": "#c23b3b", "ε": "#7b7b84", "ζ": "#e9d7ff", "η": "#c79bf2", "θ": "#9a5fe0", "ι": "#6a3aa8", "κ": "#3e2170", "λ": "#7a7a7a", "μ": "#5e5e5e", "ν": "#8f8f8f", "ξ": "#4f7d3a", "ο": "#6f9c4a", "π": "#b8b8b8", "ρ": "#8e8e8e", "σ": "#d6d6d6", "τ": "#5a5a5a", "υ": "#fff27a", "φ": "#f6c22a", "χ": "#e48a14", "ψ": "#a85a0c", "ω": "#3a1f0a", "Α": "#3b1519", "Β": "#5a2026", "Γ": "#7a2c31", "Δ": "#2a0e12", "Ε": "#2b2731", "Ζ": "#3a3542", "Η": "#4a4453", "Θ": "#f2c230", "Ι": "#ff7a1a", "Κ": "#14101c", "Λ": "#3b2466", "Μ": "#8a4ad6", "Ν": "#f6d23a", "Ξ": "#b07d12", "Ο": "#efe6cf", "Π": "#cfc3a4", "Ρ": "#a99a78", "Σ": "#9d9cb4", "Τ": "#6f6e8c", "Υ": "#c9c8dc", "Φ": "#4b4a66", "Χ": "#232323", "Ψ": "#3a3a3a", "Ω": "#161616", "ϐ": "#b06ce0", "ϑ": "#e7c6ff", "ϒ": "#2a8f3a", "ϓ": "#5fb043", "ϔ": "#7a5232", "ϕ": "#5a3a22", "ϖ": "#ff6a00", "ϗ": "#ffb03a", "Ϙ": "#c8420a", "ϙ": "#3a3a42", "Ϛ": "#2a2a30", "ϛ": "#4c4c55", "Ϝ": "#4f7c3a", "ϝ": "#3c6a2c", "Ϟ": "#6fa04f", "ϟ": "#26401d", "Ϡ": "#e4e4e4", "ϡ": "#c4c4c4", "Ϣ": "#9a9a9a", "ϣ": "#8b8b8b", "Ϥ": "#6b6b6b", "ϥ": "#a3a3a3", "ȧ": "#353535", "ȁ": "#787878", "ȃ": "#828282", "ȅ": "#888888", "ȇ": "#8c8c8c", "ȉ": "#828298", "ȋ": "#8c8ca2", "ȍ": "#8e8ea4", "ȏ": "#9191c4", "ȑ": "#8f8fb3", "ȓ": "#88889e", "ɐ": "#a77ae0", "ɑ": "#c9a3f5", "ɒ": "#7d4fc4", "ɓ": "#5a3497", "ɔ": "#efbfe6", "ɕ": "#f1edc8", "ɖ": "#ffe24a", "ɗ": "#ffc21c", "ɘ": "#f39c12", "ə": "#c86a0a", "ɚ": "#8a4206", "ɛ": "#2b1606", "ɜ": "#fff7a8", "ɝ": "#5d8f3c", "ɞ": "#4a7a2e", "ɟ": "#6ea84a", "ɠ": "#2f5520", "ɡ": "#1e3514", "ɢ": "#e8e8e8", "ɣ": "#cfcfcf", "ɤ": "#b3b3b3", "ɥ": "#2a2a2a", "ɦ": "#5c5c5c", "ɧ": "#5c5c5c", "ɯ": "#3a2a5a", "ɰ": "#261a3d", "ɱ": "#6a3cc0", "ɨ": "#9c9c9c", "ɩ": "#bababa", "ɪ": "#747474", "ɫ": "#494949", "ɬ": "#6f7f88", "ɭ": "#8c9b8c", "ɮ": "#818181", "ʙ": "#383340", "ʚ": "#2b2731", "ʛ": "#46404d", "ʜ": "#6b6870", "ʝ": "#8d8a91", "ʞ": "#f0c020", "ʟ": "#ff7a1a", "ʠ": "#ffb03a", "ʡ": "#5a4f53", "ʢ": "#3a3236", "ʣ": "#9a8a8e", "ʤ": "#a01818", "ʥ": "#e04848", "ʦ": "#5a1010", "ʧ": "#c98a6a", "ʨ": "#8a5a40", "ʩ": "#f0e8d8", "ʪ": "#fff27a", "ʫ": "#b07d12", "ʬ": "#652828", "ʭ": "#723232", "ʮ": "#854242", "ʯ": "#340e0e", "ʰ": "#511515", "ʱ": "#209ab8", "ʲ": "#60e8e8", "ʳ": "#4bc9c9", "ʴ": "#be3f4a", "ʵ": "#a62530", "ʶ": "#5c141a", "ʷ": "#4e1116", "ʸ": "#cfa0f3", "ʹ": "#fecbe6", "ʺ": "#b38ef3", "ʻ": "#8d6acc", "ʼ": "#fffdd5", "ʽ": "#7a5bb5", "ʾ": "#64479e", "ʿ": "#15101f", "ˀ": "#2a1f3d", "ˁ": "#3d2c5a", "˂": "#7a3ad0", "˃": "#a35ae0", "˄": "#f6d23a", "˅": "#c99a12", "ˆ": "#fff08a", "ˇ": "#efe6cf", "ˈ": "#cfc3a4", "ˉ": "#a99a78", "˒": "#8ccf6a", "˓": "#6fb54d", "˔": "#4f8f35", "˕": "#2d5a1e", "˖": "#c8f0b0", "ˠ": "#a06a44", "ˡ": "#c89466", "ˢ": "#3e7d2a", "ˣ": "#6fb54d", "ˤ": "#f6b73c", "˥": "#061820", "˦": "#29dfeb", "˧": "#0f3a48", "˨": "#e8d64a", "˩": "#a89a22", "˪": "#a39787", "˫": "#7c7064", "ˬ": "#2e2724", "˭": "#7fc6e0", "ˮ": "#5e544d", "˯": "#7a5a3a", "˰": "#5e4430", "˱": "#3a8fd6", "˲": "#2d74b8", "˳": "#e3d6a2", "˴": "#c9b878", "˵": "#3f8f2a", "˶": "#2e6e1e", "˷": "#8b8b8b", "˸": "#6e6e6e", "˹": "#7a2b2b", "˺": "#5a1f1f", "˻": "#6aa84a"};
const PIX = {"5": ["................", ".......kk.......", "......kYYk......", ".....kyyyyk.....", "....kyyyyyyk....", "....kywyyyyk....", "....kywyyyyk....", "....kyyyyyyk....", "...kyyyyyyyyk...", "...kyyyyyyyyk...", "..kyyyyyyyyyyk..", "..kYYYYYYYYYYk..", "...kkkkkkkkkk...", ".......kYk......", "........k.......", "................"], "13": ["................", "................", "kkkkkkkkkkkkkkkk", "kswswswswswswswk", "kwkkkkkkkkkkkksk", "kskDDDDDDDDDDkwk", "kwkDDTDDDDDDDksk", "kskDDDDDDDTDDkwk", "kwkDDDDDDDDDDksk", "kskkkkkkkkkkkkwk", "kswswswswswswswk", "kkkkkkkkkkkkkkkk", ".k..k..k..k..k..", "kck.kck.kck.kck.", "kuukuuukuuukuuuk", "kkkkkkkkkkkkkkkk"], "25": ["................", "................", "...kkkk.........", "..kooook........", ".kooyyook.......", ".kok..kokkkkkkk.", ".kyk..koooooooyk", ".kok..kokkkkokok", ".koOkkOok..kokok", "..kOooOk...kkkk.", "...kkkk.........", "................", "................", "................", "................", "................"], "27": ["..kkkkkkkkkkk...", "..keLEeLEeLEk...", "kkkEjEEjEEjEkkk.", "keExxxxxxxxxEek.", "kLjxxcxxxxxxjLk.", "kEExxxxxxcxxEEk.", "keExxxxxxxxxEek.", "kLjxxxxxxxxxjLk.", "kEExcxxxxxxxEEk.", "keExxxxxcxxxEek.", "kLjxxxxxxxcxjLk.", "kEExxxxxxxxxEEk.", "kkkEjEEjEEjEkkk.", "..keLEeLEeLEk...", "..kkkkkkkkkkk...", "................"], "9": ["................", "................", "......kkkkkkkkk.", ".....kBBBBBBBBBk", ".....kkkkkkkkkkk", "......kbcbbbcbk.", "......kSSSSSSSk.", "kkkkkkkkkkkkkkkk", "kBBBBBBBBBBBBBBk", "kkkkkkkkkkkkkkkk", "kbcbbcbbcbbcbbck", "kSSSSSSSSSSSSSSk", "kbbbbbbkkbbbbbbk", "kbbbbbbkkbbbbbbk", "kSSSSSSSSSSSSSSk", "kkkkkkkkkkkkkkkk"], "8": ["................", "................", ".......kk.......", "......kwwk......", ".....kvVVvk.....", "....kkkkkkkk....", "...kwvvVVvvwk...", "...kkkkkkkkkk...", "..kwvVvvvvVvwk..", "..kkkkkkkkkkkk..", ".kwvvVvvvvVvvwk.", ".kvVvvvVVvvvVvk.", ".kkkkkkkkkkkkkk.", "................", "................", "................"], "7": [".....B..........", ".....B..........", ".....B....B.....", "..BBBBBBBBBBBB..", ".....B....B.....", ".....B....B.....", "..BBBBBB..B.....", ".k...B....B.....", "kfk..B....B.kk..", "kffkkBkkkkBkffkk", "kfffffffffffffkf", ".kfFfffffffffffk", "..kfffFffffffkfk", "...kfffffFfffkk.", "....kfffffffkfk.", ".....kFFFFFk.k.."], "6": ["..kk..kkkk..kk..", ".k④④kk⑦⑦⑦⑦kk④④k.", ".k④④kk⑦⑦⑦⑦kk④④k.", ".k⑥④⑦⑦⑦⑦⑦⑦⑦⑦④⑥k.", ".k⑥④⑦⑦⑦⑦⑦⑦⑦⑦④⑥k.", "..kk④④④④④④④④kkk.", "...k⑥⑥⑥⑥⑥⑥⑥⑥kkGk", ".k.k⑥⑥⑥⑥⑥⑥⑥⑥kkgk", "kgkk⑥⑥⑥⑥⑥⑥⑥⑥kkgk", "kGkk⑥⑥⑥⑥⑥⑥⑥⑥①①Gk", "kgkk⑥⑥⑥⑥⑥⑥⑥⑥①①gk", "kg②①⑥④⑤⑤④⑥⑥⑥①①gk", "kG②①⑥④⑤⑤④⑥⑥⑥①①Gk", "kg③②⑤⑤⑤⑤⑤⑤②③①②gk", "kg③②⑤⑤⑤⑤⑤⑤②③①②gk", "kkkkkkkkkkkkkkk."], "14": ["................", "................", "..kkkkkkkkkkkk..", ".kbbbbbbbbbbbbk.", ".kbBBBBBBBBBBbk.", ".kbbbbbbbbbbbbk.", ".kSbbbbbbbbbbSk.", ".kkkkkyyyykkkkk.", ".kSbbbyYYybbbSk.", ".kbbbbyyyybbbbk.", ".kbbbbbkkbbbbbk.", ".kbbbbbbbbbbbbk.", ".kBBBBBBBBBBBBk.", ".kSBBBBBBBBBBSk.", ".kkkkkkkkkkkkkk.", "................"], "2": ["................", "................", "...kkkkkkkkkk...", "...ksgssgsSsk...", "...kGsSssssGk...", "...kGssgsssGk...", "...ksssSsgssk...", "kkkkkkkkkkkkkkkk", "kssgsSssssssgssk", "kGsssgsssSssssGk", "kGssssxxxxsSssGk", "kGsSgsxxxxssgsGk", "kGssssxxxxssssGk", "kssgssxxxxSsssgk", "kGssssxxxxssgsGk", "kkkkkkkkkkkkkkkk"], "1": ["................", ".kkk........kkk.", "kknkk......kknkk", "knnnk......knnnk", "koook..kk..koook", "konok.knNk.konok", "koookknnnNkkoook", "knonknnnnNNknonk", "knnnkkkkkkkknnnk", "knonknonnonknonk", "knnnknnkknnknnnk", "knonknkxxknknonk", "knnnknkxxknknnnk", "knNnknkxxknknNnk", "knNNknkxxknknNNk", "kkkkkkkkkkkkkkkk"], "3": ["................", "................", ".kkkkkkkkkkkkkk.", "kBBBBBBBBBBBBBBk", "kkkkkkkkkkkkkkkk", "..kbbbbbbbbbbk..", "..kbkkkbbbkkbk..", "..kbkpkbbbkxbk..", "..kbkkkbbbkxbk..", "..kbbbbbbbkxbk..", "..kkkkkkkkkkkk..", "...kbk....kbk...", "...kbk....kbk...", "qqqkbkqqqqkbkqqq", "QqqQqqqQqqqQqqqQ", "QQQQQQQQQQQQQQQQ"], "4": ["................", "................", ".....kkkkkk.....", "...kkiiiiiikk...", "..kiiIiiiiiIik..", ".kiiiiiiiiiiiik.", ".kiIiiiiIiiiiik.", "kiiiiiiiiiiiIiik", "kiiiIiiiiiiiiiik", "kiiiiiiiikkkkiik", "kiIiiiiikiiiikIk", "kiiiiiiikIccIkik", "kiiiiIiikIccIkik", "kkkkkkkkkkkkkkkk", "................", "................"], "10": [".....kkkkkk.....", "...kkBBBBBBkk...", "..kBBBBBBBBBBk..", "..kkkkkkkkkkkk..", "..kBkbkbbkbkBk..", "..kBnnnnnnnnBk..", "..kkkkkkkkkkkk..", "....kBbBBbBk....", "....kBbBBbBk....", "....kSbBBbSk....", "....kBbBBbBk....", ".kk.kBbBBbBk.kk.", ".kBkkkkkkkkkkBk.", ".kBsSssSssSssBk.", ".kBssSssssSssBk.", ".kkkkkkkkkkkkkk."], "11": ["........ˆ˄......", "........˄˅......", "..ʿˀʿˀʿˀ˂ˁʿˀ....", "..ʿʿʿʿʿʿˁ˂ʿʿ....", "..ʿˀ......ʿˀ....", "..ʿʿ......ʿʿ....", "..˂ˁ......˂ˁ....", "..ˁ˂......ˁ˂....", "..........ʿˀ....", "..........ʿʿ....", "..ʿˀ......ʿˀ....", "..ʿʿ......ʿʿ....", "..˂ˁ......ʿˀ....", "..ˁ˂......ʿʿ....", "..ʿˀʿˀ˂ˁ..ʿˀbb..", "..ʿʿʿʿˁ˂..ʿʿBy.."], "24": ["................", "................", ".kkkkk..........", ".khhHk..........", ".kHhhk...kkkkkk.", ".khhHk...khHhhk.", ".kHhhk...khhhHk.", ".khhHk...kHaahk.", ".kHhhkk..khayhk.", ".khhHhk..khhhHk.", "kkkkkkkkkkkkkkkk", "kzZzzzZzzzzZzzZk", "kZzzZzzzZzzzzZzk", "kzzZzzzZzzZzzzzk", "kkkkkkkkkkkkkkkk", "................"], "26": ["................", "................", "................", ".......kk.......", "......kwwk......", ".....kwwIwk.....", "....kwwxxIwk....", "...kwwxxxxIwk...", "..kwwⓕxxxxⓕIwk..", ".kwwxⓕxxxxⓕxIwk.", "kwwxxⓕxxxxⓕxxIIk", "kwxxxⓕxxxxⓕxxxIk", "kkkkkkkkkkkkkkkk", "................", "................", "................"], "spawn": ["................", "................", ".....kkkkkk.....", "...kkγγγγγγkk...", "..kγγααααααγγk..", ".kγγααααααααγγk.", ".kγααααδδααααγk.", ".kγααααδδααααγk.", ".kγααααεεααααγk.", ".kγααααεεααααγk.", ".kγγααααααααγγk.", "..kγγααααααγγk..", "...kkγγγγγγkk...", ".....kkkkkk.....", "................", "................"], "15": ["................", "kkkkkkkkkkkkkkkk", "kbbbbbbbbbbbbbbk", "kBBBBBBBBBBBBBBk", "kkkkkkkkkkkkkkkk", ".kbBk......kbBk.", ".kbBkxxxxxxkbBk.", ".kbBkxxxxxxkbBk.", ".kbBkxsxxsxkbBk.", ".kbBkbsbbsbkbBk.", ".kbBkxsxxsxkbBk.", ".kbBkbsbbsbkbBk.", ".kbBkxsxxsxkbBk.", "kbBkbbsbbsbbkbBk", "kbBkxxsxxsxxkbBk", "kkkkkkkkkkkkkkkk"], "17": [".......k........", "......kʸk.......", ".....kʸʹʺk......", "....kʸʸʹʻʸk.....", "...kʸʸʸʹʻʻʸk....", "...kʸʹʼʼʺʻʸk....", ".kkkʽʺʺʸʽʻʽk.kk.", "kʹʸkkʽʻʸʽʽʾkkʸʹk", "kʸʹʸkʽʽʺʽʽʾkʸʹʸk", "kʸʼʸʸʾʽʻʺʽkʸʸʼʸk", "kʸʻʹʽʾʽʽʺʾʻʻʸʻʸk", ".kʻʽʸʽʾʽʻʾʽʸʽʻk.", ".kʸʽʽʽʽʾʻʾʻʽʽʻk.", "..kʻʽʾʽʾʸʻʾʽʻk..", "..kʽʾʾʾʻʸʾʾʾʽk..", "...kkkkkkkkkk..."], "18": ["................", "kkkkkk..........", "k1k1k1k.........", "k11111k.........", "k1kk11k.........", "k11111k.........", "kkkkkkkkkkkkkkkk", "k11211121112111k", "k21112111211121k", "kkkkkkkkkkkkkkkk", ".k1k..k1k..k1k..", ".k1kkkk1kkkk1k..", ".k1k22k1k22k1k..", ".k2k..k2k..k2k..", ".k1k..k1k..k1k..", ".kkk..kkk..kkk.."], "19": ["kʝʜʝʝʜk.........", "kʜʜʜʜʜk.........", "kʙʛʜʛʜk.........", "kʙʙʜʚʜkkkkkkkkkk", "kʙʙʚʙʙʟʚʟʟʚʟʟʚʟʜ", "kʙʙʙʛʙʟʟʚʟʟʚʟʟʚʜ", "kʛʙʙʙʛʜʜʙʜʛʙʙʜʜʙ", "kʛʙʙʚʛʜkkkkkkkkk", "kʙʛʚʙʛʚk-ʬʭʭʭʬ-k", "kʙʙʙʚʙʙkʬʭʮʱʮʭʯk", "kʚʙʛʙʙʛkʬʭʱʲʱʭʯk", "kʚʚʙʛʙʙkʬʱʲʲʳʱʯk", "kʛʙʙʛʛʙkʬʭʮʳʮʭʯk", "kʛʛʙʚʙʙkʯʰʭʭʭʰʯk", "kʚʙʛʙʛʙk-ʯʯʯʯʯ-k", "kʙʙʛʚʙʚkkkkkkkkk"], "20": ["......kkkkkkk...", ".....kˇˇˇˇˇˇˇk..", "....kˇˉˉˉˉˉˉˉˇk.", "...kˇˉkkkkkkkˉˇk", "...kkkkkkk..kˉˇk", "..kˇˇˇˇˇˇˇk.kˉˇk", ".kˇˈˈˈˈˈˈˈˇkkˉˇk", "kˇˈkkkkkkkˈˇkˉˇk", "kˇˈkˇˉkk.kˈˇkˉˇk", "kˇˈkkˇˉˉkkˈˇkˇk.", "kˇˈk.kˇˇkkˈˇkk..", "kˇˈk..kk.kˈˇk...", "kˇˈkk...kkˈˇk...", ".kˇˈˈk.kˈˈˇk....", "..kˇˇk.kˇˇk.....", "...kk...kk......"], "21": ["....kkkkkkkk....", "...k55555555k...", "..k5555555555k..", "..kkkkkkkkkkkk..", ".....k5665k.....", ".....k6xx6k.....", "...kkk5665kkk...", "..k5555555555k..", "..kkkkk66kkkkk..", ".....k5665k.....", ".....k5xx5k.....", ".....k5665k.....", ".....k6556k.....", ".....k5xx5k.....", ".....k5665k.....", ".....kkkkkk....."], "121": ["................", "................", "....ȧȧȧȧȧȧȧȧ....", "..ȧȧȅȏȧȧȧȧȏȅȧȧ..", ".ȧȁȃȅȏȧ..ȧȏȅȃȁȧ.", ".ȧȉȋȍȏȧ..ȧȏȍȋȉȧ.", ".ȧȁȅȇȏȧ..ȧȏȇȅȁȧ.", ".ȧȉȓȍȑȧ..ȧȑȍȓȉȧ.", ".ȧȁȃȇȑȧ..ȧȑȇȃȁȧ.", "..ȧȉȋȋȧ..ȧȋȋȉȧ..", "..ȧȁȃȋȧ..ȧȋȃȁȧ..", "..ȧȉȓȃȧ..ȧȃȓȉȧ..", "...ȧȁȧ....ȧȁȧ...", "...ȧȧ......ȧȧ...", "................", "................"], "22": [".......ϐϑ.......", ".......ϐϑ.......", "......kϐϑk......", "....kkΧΨΧΩkk....", "...kΨΧΩΧΨΧΩΨk...", "...kΧΩΨΧΩΨΧΩk...", "....kkk--kkk....", "......k-+k......", "......k+-k......", "....kkk--kkk....", "...kΩΧΨΩΧΨΩΧk...", "...kΨΩΧΨΩΧΨΩk...", "....kkΧΨΩΧkk....", "......kϐϑk......", ".......ϐϑ.......", ".......ϐϑ......."], "100": ["kkkkkkkkkkkkk...", "k$$$$$$$$$$$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$$$$$$$$$$$k...", "k$-)-)-)-)-$k...", "k$-)-)-kkkkkkkkk", "k$-)-)-k%%%%%%%k", "k$$$$$$k%^%%%^%k", "k$-)-)-k%%^%^%%k", "k$$$$$$k%%%%%%%k", "kkkkkkkk%^^%^^%k", ".......k%%%%%%%k", ".......k-%-%-%-k", ".......kkkkkkkkk"], "101": ["kkkkkkkkkkkkk...", "k$$$$$$$$$$$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$$$$$$$$$$$k...", "k$-)-ɫɫɫɫɫɫɫk...", "kɬ-ɬɫɩɩɭɩɬɨɮɫ.ɬ.", "kɬɬɫɧɬɮɧɧɧɧɧɫɬ..", "kɫɫɩɧɩɧɩɩɨɨɭɨɫ..", "ɫɨɧɭɧɨɧɩɭɬɬɬɮɫ.ɬ", "kɬɧɮɧɨɧɬɮɧɧɧɧɫɬ.", "kɪɫɪɫɭɧɨɧɮɭɮɮɮɫ.", ".ɫɫɫɫɪɫɪɧɫkɮɫkɫ.", ".....ɫɫɪɫkkɮkkɫ.", ".......ɫɫɫɫɫɫɫ.."], "102": ["kkkkkkkkkkkkk...", "k$$$$$$$$$$$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$-)-)-)-)-$k...", "k$$$$$$$$$$$k...", "k$-)-)kkkkkkkkkk", "k$-)-)kɖɜɖɖɗɖɜɖk", "k$-)-)kɗɖɗɖɖɗɖɗk", "k$$$$$kɖɗɖɗɗɖɗɖk", "k$-)-)kɗɛɜɗɗɛɜɗk", "k$$$$$kɘɗɘɗɗɘɗɘk", "kkkkkkkɘəɘɛɛɘəɘk", "......kəɘəɘɘəɘək", "......kɚəɚəəɚəɚk", "......kkkkkkkkkk"], "12": ["........ˆ˄......", "........˄˅......", "..ʿˀʿˀʿˀ˂ˁʿˀ....", "..ʿʿʿʿʿʿˁ˂ʿʿ....", "..ʿˀ......ʿˀ....", "..ʿʿ......ʿʿ....", "..˂ˁ......˂ˁ....", "..ˁ˂......ˁ˂....", "..........ʿˀ....", "..........ʿʿ....", "..ʿˀ......ʿˀ....", "..ʿʿ......ʿʿ....", "..˂ˁ......ʿˀ....", "..ˁ˂......ʿʿ....", "..ʿˀʿˀ˂ˁ..ʿˀbb..", "..ʿʿʿʿˁ˂..ʿʿBy.."], "200": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣxxϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤxxϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣxxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣxxxxϣϣϣϤϣϣ", "ϣϣϣϣϤϣxxxxϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "201_1": ["kkkkkkkkkkkkk...", "kλλξλλολοξμλk...", "kνξξλλμξλλξλk...", "kμνλμλλμμλοοk...", "kομομλλμμομμk...", "kμνλξοξνομνμk...", "kμνλξλkkkkkkkkkk", "kμονοξkɠɠɡɠɠɠɡɠk", "kλμμνοkɠɞɠɠɞɠɠɞk", "kοξμλμkɝɟɝɝɝɞɟɝk", "kλολμλkɝɝɝɟɝɝɝɝk", "kλνμλλkɝkkɝɝkkɝk", "kkkkkkkɝɝɝɞɞɝɝɝk", "......kɝɝɞɠɠɞɝɝk", "......kɞɝɝɝɝɝɝɞk", "......kkkkkkkkkk"], "201_0": ["kkkkkkkkkkkkk...", "kλλξλλολοξμλk...", "kνξξλλμξλλξλk...", "kμνλμλλμμλοοk...", "kομομλλμμομμk...", "kμνλξοξνομνμk...", "kμνλξλkkkkkkkkkk", "kμονοξkɣɢɢɣɢɢɢɣk", "kλμμνοkɢɢɣɢɢɣɢɢk", "kοξμλμkɢɢɢɢɢɢɢɢk", "kλολμλkɣɢɢɢɢɢɢɣk", "kλνμλλkɢɥɥɢɢɥɥɢk", "kkkkkkkɢɢɢɦɦɢɢɢk", "......kɢɥɥɥɥɥɥɢk", "......kɣɢɤɢɢɤɢɣk", "......kkkkkkkkkk"], "201_3": ["kkkkkkkkkkkkk...", "kλλξλλολοξμλk...", "kνξξλλμξλλξλk...", "kμνλμλλμμλοοk...", "kομομλλμμομμk...", "kμνλξοξνομνμk...", "kμνλξλξλομμλk...", "kμονοξνkkkkkkkkk", "kλμμνονk-------k", "kοξμλμλk-^---^-k", "kλολμλμk--^-^--k", "kλνμλλμk-------k", "kkkkkkkk-^^-^^-k", ".......k-------k", ".......k)-)-)-)k", ".......kkkkkkkkk"], "201": ["kkkkkkkkkkkkk...", "kλλξλλολοξμλk...", "kνξξλλμξλλξλk...", "kμνλμλλμμλοοk...", "kομομλλμμομμk...", "kμνλξοξνομνμk...", "kμνλξλkkkkkkkkkk", "kμονοξkɠɠɡɠɠɠɡɠk", "kλμμνοkɠɞɠɠɞɠɠɞk", "kοξμλμkɝɟɝɝɝɞɟɝk", "kλολμλkɝɝɝɟɝɝɝɝk", "kλνμλλkɝkkɝɝkkɝk", "kkkkkkkɝɝɝɞɞɝɝɝk", "......kɝɝɞɠɠɞɝɝk", "......kɞɝɝɝɝɝɝɞk", "......kkkkkkkkkk"], "202": [".kkkkkkkkkkkkkk.", "kϛϙϛϛϙϙϙϙϙϛϚϙϙϙk", "kϛϚϙϙϙϚϚϙϙϛϛϚϚϙk", "kϚϙϙϙϙϙϙϙϙϙϙϙϛϚk", "kϛϙϙϙϙxxxxϚϙϛϚϚk", "kϛϙϙxxxxxxxxϙϙϛk", "kϙϚxxxxxxxxxxϚϛk", "kϛϙxxxxxxxxxxϛϙk", "kϙϙϖϗϖϖϗϖϖϗϖϖϛϙk", "kϙϚϖϖϖϖϖϖϖϖϖϖϙϚk", "kϙϙϖϖϘϖϖϘϖϖϘϖϚϙk", "kϙϚϚϘϖϖϘϖϖϘϖϙϙϚk", "kϚϙϛϙϙϛϙϙϛϙϚϙϚϙk", "kϙϙϚϙϙϚϚϙϙϚϛϛϙϙk", "kϛϙϙϙϙϙϚϙϚϚϛϚϛϙk", ".kkkkkkkkkkkkkk."], "203": [".kkkkkkkkkkkkkk.", "kϓϒϓϓϓϓϓϓϓϓϓϒϒϓk", "kϓϒϒϒϒϓϓϒϓϓϓϒϒϓk", "kϓϒϒϓϓϒϓϒϒϓϓϒϓϓk", "kϓϓϒϓϒϣϣϣϣϓϒϒϓϓk", "kϓϒϒϣϣϖϖϖϖϣϣϓϓϓk", "kϒϒϒϣϖϖϖϘϗϖϣϓϓϓk", "kϓϓϣϖϖϘϗϖϖϖϘϣϒϓk", "kϓϓϣϘϗϖϖϖϘϖϖϣϓϓk", "kϒϓϣϖϖϖϘϖϖϗϖϣϓϓk", "kϒϓϓϣϘϖϖϗϖϘϣϒϓϒk", "kϒϓϒϣϣϗϖϘϖϣϣϓϓϓk", "kϓϓϓϓϓϣϣϣϣϓϒϓϒϓk", "kϒϓϒϓϓϒϒϓϓϓϓϓϓϓk", "kϓϓϓϓϓϓϓϓϓϓϓϓϓϓk", ".kkkkkkkkkkkkkk."], "19_0": ["kʜkʝʜkʜk........", "kʜʜʜʙʜʜk........", "kʚʙʙʙʛʙk........", "kʙʛʛʙʙʙk........", "kʙʛʟʙʙʙk.kk.k..k", "kʙʚʙʚʛʙʝkʝʜkʜkkʝ", "kʛʛʛʙʛʙʜʜʟʜʜʜʜʜʜ", "kʚʙʙʙʛʚkkkkkkkkk", "kʚʛʚʛʙʙk-ʴʵ-ʵʶ-k", "kʙʚʙʙʛʚk-ʵʵ-ʶʷ-k", "kʙʚʙʚʙʙk-ʶʷʵʶ-ʵk", "kʚʟʙʙʙʙkʴʵʶʶʷ-ʴk", "kʙʚʚʙʙʚkʷʶʶʴʵʶʶk", "kʛʙʚʙʛʙk-ʵʷʶʶ--k", "kʙʚʛʛʙʙk-ʶʷ-ʵʶ-k", "kʙʙʙʛʙʙkkkkkkkkk"], "19_1": ["kʝʜʜʜʝk..kʝkʜʜʜk", "kʜʜʜʜʜk..kʜʙʚʜʜk", "kʜʜʙʜʜk..kʜʚʙʜʜk", "kʙʜʚʜʜk..kʜʙʚʜʛk", "kʚʙʙʚʚk..kʙʙʚʚʙk", "kʙʙʚʚʚk.kkʙʙʛʚʙk", "ʝʛʙʛkʙʜkʜʝʙʙʚkʙʜ", "ʜʙʙʙʙʚʙkkkkkkkkk", "ʜʚʚʙʛʙʙkʨʧʧʧʧʧʨk", "ʜʚʙʙʚʙʛkʧkʧʧʧkʧk", "ʙʙʙʙʙʙʙkʧʧʧʧʧʧʧk", "ʙʙʚʛʙʛʙkʩʨʧʧʧʨʩk", "ʛʙʛʙʙʙʚkʩʨkʨkʨʩk", "ʙʚʙʙʙʛʙkʧʨʨʨʨʨʧk", "ʛʚʛʙʙʚʚkʨʧʧʧʧʧʨk", "ʚʙʙʛʙʛʛkkkkkkkkk"], "19_2": ["kʝʜʝʝʜk.........", "kʜʜʜʜʜk.........", "kʙʛʜʛʜk.........", "kʙʙʜʚʜkkkkkkkkkk", "kʙʙʚʙʙʟʚʟʟʚʟʟʚʟʜ", "kʙʙʙʛʙʟʟʚʟʟʚʟʟʚʜ", "kʛʙʙʙʛʜʜʙʜʛʙʙʜʜʙ", "kʛʙʙʚʛʜkkkkkkkkk", "kʙʛʚʙʛʚk-ʬʭʭʭʬ-k", "kʙʙʙʚʙʙkʬʭʮʱʮʭʯk", "kʚʙʛʙʙʛkʬʭʱʲʱʭʯk", "kʚʚʙʛʙʙkʬʱʲʲʳʱʯk", "kʛʙʙʛʛʙkʬʭʮʳʮʭʯk", "kʛʛʙʚʙʙkʯʰʭʭʭʰʯk", "kʚʙʛʙʛʙk-ʯʯʯʯʯ-k", "kʙʙʛʚʙʚkkkkkkkkk"], "19_3": ["........kʜʜʝʝkʜʜ", "........kʜʜʜʟʜʜʛ", ".kk.....kʜʜʚʟʜʙʚ", "kʞʞk.kk.kʜʙʚʠʜʛʛ", "ʜkʜʝkʜʝkʝʚʙʙʟʙʙʙ", "ʙʜʚʜʚʜʜʙʙʙʚʙʟʙʙʚ", "kʙkkkʙkkkʙʙʙʠʛʙʚ", "kʛk.kʛkkkkkkkkkk", "kʙk.kʙkkʪʪʪʪʪʪʞk", "kʛk.kʛkkʪʞʞʞʞʞʫk", "kʙk.kʙkkʪʞʪʪʞʞʫk", "kʛk.kʛkkʪʞʪʞʞʞʫk", "kʙk.kʙkkʪʞʞʞʞʞʫk", "kʛk.kʛkkʪʞʞʞʞʫʫk", "kʙk.kʙkkʞʫʫʫʫʫʫk", "kʛk.kʛkkkkkkkkkk"], "200_big": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔxxxxxxxxxxϔϔϓ", "ϔϣϤxxxxxxxxxxϣϣϔ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϤϣ", "ϤϣxxxxxxxxxxxxϣϤ", "ϣϤxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϤϣ", "kkkkkkkkkkkkkkkk"], "204": ["................", "................", "kkkkkkkkkkkkkkkk", "ϓϒϓϒxxxxxxxxϓϒϓϒ", "ϔϔϔϔϔxxxxxxϔϔϔϔϔ", "ϔϔϔϔϔxxxxxxϔϔϔϔϔ", "ϣϣϤϣϣϣxxxxxϣϣϣϣϣ", "ϤϣϣϣϣϣxxxxϣϣϣϣϤϣ", "ϣϣϣϣϣϤxxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣϣxxxϤϣϣϣϣϣ", "ϣϤϣϣϣϣϣxxxϣϣϣϣϣϤ", "ϣϣϣϣϣϣϤxxϣϣϣϣϤϣϣ", "ϣϣϣϣϤϣϣxxϣϣϤϣϣϣϣ", "ϣϣϤϣϣϣϣaaϤϣϣϣϣϣϣ", "ϤϣϣϣϣϣϣϤϣϣϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "205": [".kkkkkkkkkkkkkk.", "k˖˒˒˒˒˒˒˒˒˒˒˒˒˓k", "k˒˒˒˒˒˒˒˒˒˒˒˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˔˕˕˔˔˔˔˕˕˒˒˓k", "k˒˒˔˕˖˔˔˔˔˕˖˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˔˔˔˔˔˕˔˔˔˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˔˔˔˔˔˔˔˔˔˒˒˓k", "k˒˒˒˒˒˒˒˒˒˒˒˒˒˓k", "k˒˒˒˒˒˒˒˒˒˒˒˒˒˓k", "k˓˓˓˓˓˓˓˓˓˓˓˓˓˔k", ".kkkkkkkkkkkkkk."], "200_0_0": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣxxϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤxxϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣxxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣxxxxϣϣϣϤϣϣ", "ϣϣϣϣϤϣxxxxϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_0_1": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣxˠϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤxxϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣˠxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣxxxxϣϣϣϤϣϣ", "ϣϣϣϣϤϣxˠxxϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_0_2": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣxˢϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤxxϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣˢxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣxxxxϣϣϣϤϣϣ", "ϣϣϣϣϤϣˣˣˣˣϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_0_3": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣ˥˥ϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤ˥˥ϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣ˥˥˥˥ϣϣϤϣϣϣ", "ϣϣϣϤϣϣ˥˥˥˥ϣϣϣϤϣϣ", "ϣϣϣϣϤϣ˦˧˦˧ϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_0_4": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣϣϣϤϣϣϣϣϔϒk", "kϔϣϣϤϣϣϣϣϤϣϣϣϣϔk", "ϒϣϣϣϣϤϣxxϣϤϣϣϣϣϓ", "ϔϤϣϣϣϣϤxxϣϣϤϣϣϣϔ", "ϣϣϤϣϣϣxxxxϣϣϤϣϣϣ", "ϣϣϣϤϣϣx˨x˨ϣϣϣϤϣϣ", "ϣϣϣϣϤϣ˨˩˨˩ϣϣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_1_0": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣxxxxϣϣϣϔϒk", "kϔϣϣϤxxxxxxϣϣϣϔk", "ϒϣϣϣxxxxxxxxϣϣϣϓ", "ϔϤϣϣxxxxxxxxϣϣϣϔ", "ϣϣϤϣxxxxxxxxϤϣϣϣ", "ϣϣϣϤxxxxxxxxϣϤϣϣ", "ϣϣϣϣxxxxxxxxϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_1_1": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣˠxˠxϣϣϣϔϒk", "kϔϣϣϤxxxˡxˠϣϣϣϔk", "ϒϣϣϣˠxxxxxxxϣϣϣϓ", "ϔϤϣϣˡxxxxxxxϣϣϣϔ", "ϣϣϤϣxxxxxxxxϤϣϣϣ", "ϣϣϣϤxˡxxˡxxˡϣϤϣϣ", "ϣϣϣϣxˠxxˠxxˠϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_1_2": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣˢxˢxϣϣϣϔϒk", "kϔϣϣϤxˢxˢxˢϣϣϣϔk", "ϒϣϣϣˢxˢxˤxˢxϣϣϣϓ", "ϔϤϣϣˢxxxxxˢxϣϣϣϔ", "ϣϣϤϣˤxxxxxxxϤϣϣϣ", "ϣϣϣϤxxxxxxxxϣϤϣϣ", "ϣϣϣϣˣˣˣˣˣˣˣˣϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_1_3": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣ˥˥˦˥ϣϣϣϔϒk", "kϔϣϣϤ˥˥˥˥˥˥ϣϣϣϔk", "ϒϣϣϣ˥˥˥˥˥˥˥˥ϣϣϣϓ", "ϔϤϣϣ˥˥˥˥˥˥˥˥ϣϣϣϔ", "ϣϣϤϣ˥˥˥˥˥˥˥˥Ϥϣϣϣ", "ϣϣϣϤ˥˧˥˥˧˥˥˧ϣϤϣϣ", "ϣϣϣϣ˦˧˦˧˦˧˦˧ϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_1_4": ["................", "................", "................", "................", ".....kkkkkk.....", "...kkϓϒϓϒϓϒkk...", "..kϓϒϔϔϔϔϔϔϓϒk..", ".kϒϔϔϣϣϤϣϣϣϔϔϓk.", "kϓϔϤϣϣx˩xxϣϣϣϔϒk", "kϔϣϣϤxxxxx˩ϣϣϣϔk", "ϒϣϣϣ˩xxxxxxxϣϣϣϓ", "ϔϤϣϣxxxxxxxxϣϣϣϔ", "ϣϣϤϣxxxxxxxxϤϣϣϣ", "ϣϣϣϤx˨x˨x˨x˨ϣϤϣϣ", "ϣϣϣϣ˨˩˨˩˨˩˨˩ϣϣϤϣ", "kkkkkkkkkkkkkkkk"], "200_2_0": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔxxxxxxxxxxϔϔϓ", "ϔϣϤxxxxxxxxxxϣϣϔ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϤϣ", "ϤϣxxxxxxxxxxxxϣϤ", "ϣϤxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϤϣ", "kkkkkkkkkkkkkkkk"], "200_2_1": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔxˠxˠxˠxˠxˠϔϔϓ", "ϔϣϤxxxˡxxxˡxxϣϣϔ", "ϣϣˠxxxxxxxxxxxϣϣ", "ϣϣˡxxxxxxxxxxxϤϣ", "ϤϣxxxxxxxxxxxxϣϤ", "ϣϤxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxˡxxˡxxˡxxˡxϣϣ", "ϣϣxˠxxˠxxˠxxˠxϤϣ", "kkkkkkkkkkkkkkkk"], "200_2_2": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔxˢxˢxˢxˢxˢϔϔϓ", "ϔϣϤxˢxˢxˢxˢxˢϣϣϔ", "ϣϣˢxˢxˤxˢxˤxˢxϣϣ", "ϣϣˢxxxxxxxxxxxϤϣ", "ϤϣˤxxxxxxxxxxxϣϤ", "ϣϤxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣˣˣˣˣˣˣˣˣˣˣˣˣϤϣ", "kkkkkkkkkkkkkkkk"], "200_2_3": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔ˥˥˥˥˥˦˥˥˥˥ϔϔϓ", "ϔϣϤ˥˥˥˥˥˥˥˥˥˥ϣϣϔ", "ϣϣ˥˥˥˥˥˥˥˥˥˥˥˥ϣϣ", "ϣϣ˥˥˥˥˥˥˥˥˥˥˥˥Ϥϣ", "Ϥϣ˥˥˥˥˥˥˥˥˥˥˥˥ϣϤ", "ϣϤ˥˥˥˥˥˥˥˥˥˥˥˥ϣϣ", "ϣϣ˥˥˥˥˥˥˥˥˥˥˥˥ϣϣ", "ϣϣ˥˧˥˥˧˥˥˧˥˥˧˥ϣϣ", "ϣϣ˦˧˦˧˦˧˦˧˦˧˦˧Ϥϣ", "kkkkkkkkkkkkkkkk"], "200_2_4": ["................", "................", "....kkkkkkkk....", "...kϒϓϒϓϒϓϒϓk...", ".kkϓϔϔϔϔϔϔϔϔϒkk.", "kϓϒϔϣϤϣϣϣϣϤϣϔϓϒk", "ϒϔϔxx˩xx˩xx˩xϔϔϓ", "ϔϣϤxxxxxxxxxxϣϣϔ", "ϣϣ˩xxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϤϣ", "ϤϣxxxxxxxxxxxxϣϤ", "ϣϤxxxxxxxxxxxxϣϣ", "ϣϣxxxxxxxxxxxxϣϣ", "ϣϣx˨x˨x˨x˨x˨x˨ϣϣ", "ϣϣ˨˩˨˩˨˩˨˩˨˩˨˩Ϥϣ", "kkkkkkkkkkkkkkkk"], "206": ["................", "................", ".....kkkkkk.....", "...kkγγγγγγkk...", "..kγγααααααγγk..", ".kγγααααααααγγk.", ".kγααααδδααααγk.", ".kγααααδδααααγk.", ".kγααααεεααααγk.", ".kγααααεεααααγk.", ".kγγααααααααγγk.", "..kγγααααααγγk..", "...kkγγγγγγkk...", ".....kkkkkk.....", "................", "................"], "20_g": ["......kkkkkkk...", ".....kˇˇˇˇˇˇˇk..", "....kˇˉˉˉˉˉˉˉˇk.", "...kˇˉkkkkkkkˉˇk", "...kkkkkkk..kˉˇk", "..kˇˇˇˇˇˇˇk.kˉˇk", ".kˇˈˈˈˈˈˈˈˇkkˉˇk", "kˇˈkkkkkkkˈˇkˉˇk", "kˇˈkˇˉkkkkkkkkkk", "kˇˈkkˇˉˉk˪˪˪˪˪˪k", "kˇˈk.kˇˇkˬˬ˪˪ˬˬk", "kˇˈk..kkk˭˪˪˪˪˭k", "kˇˈkk...k˪˪˪˪˪˪k", ".kˇˈˈk.kk˫˪ˮˮ˪˫k", "..kˇˇk.kkˮ˫˫˫˫ˮk", "...kk...kkkkkkkk"], "rp_1_0_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_1_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯ˆ˄ˆ˄˯˯˯˰˯k", "k˯˰˯˯˯˄˅˄˅˯˯˯˯˯k", "k˯˯˯ʿˀ˂ˁʿˀ˯˯˰˯˯k", "k˰˯˯ʿʿˁ˂ʿʿ˯˯˯˯˯k", "k˯˯˯ʿˀ˯˯˯˯˯˰˯˯˯k", "k˯˯˯ʿʿ˯˰˯˯˯˯˯˯˰k", "k˯˯˰ʿˀ˯˯˯˯˰˯˯˯˯k", "k˯˯˯ʿʿ˰˯˯˯˯˯˯˰˯k", "k˯˰˯ʿˀ˯˯˯˰ʿˀ˯˯˯k", "k˯˯˯ʿʿ˯˯˯˯ʿʿ˰˯˯k", "k˰˯˯˂ˁʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ˁ˂ʿʿʿʿʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_1_1_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_1_2_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_1_3_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_1_4_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_1_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯ˆ˄ˆ˄˯˯˯˰˯k", "k˯˰˯˯˯˄˅˄˅˯˯˯˯˯k", "k˯˯˯ʿˀ˂ˁʿˀ˯˯˰˯˯k", "k˰˯˯ʿʿˁ˂ʿʿ˯˯˯˯˯k", "k˯˯˯ʿˀ˯˯˯˯˯˰˯˯˯k", "k˯˯˯ʿʿ˯˰˯˯˯˯˯˯˰k", "k˯˯˰ʿˀ˯˯˯˯˰˯˯˯˯k", "k˯˯˯ʿʿ˰˯˯˯˯˯˯˰˯k", "k˯˰˯ʿˀ˯˯˯˰ʿˀ˯˯˯k", "k˯˯˯ʿʿ˯˯˯˯ʿʿ˰˯˯k", "k˰˯˯˂ˁʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ˁ˂ʿʿʿʿʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_1_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱ˆ˄ˆ˄˱˱˱˲˱k", "k˱˲˱˱˱˄˅˄˅˱˱˱˱˱k", "k˱˱˱ʿˀ˂ˁʿˀ˱˱˲˱˱k", "k˲˱˱ʿʿˁ˂ʿʿ˱˱˱˱˱k", "k˱˱˱ʿˀ˱˱˱˱˱˲˱˱˱k", "k˱˱˱ʿʿ˱˲˱˱˱˱˱˱˲k", "k˱˱˲ʿˀ˱˱˱˱˲˱˱˱˱k", "k˱˱˱ʿʿ˲˱˱˱˱˱˱˲˱k", "k˱˲˱ʿˀ˱˱˱˲ʿˀ˱˱˱k", "k˱˱˱ʿʿ˱˱˱˱ʿʿ˲˱˱k", "k˲˱˱˂ˁʿˀʿˀʿˀ˱˱˱k", "k˱˱˱ˁ˂ʿʿʿʿʿʿ˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_1_6_0": ["................", "................", "......ˆ˄ˆ˄......", "......˄˅˄˅......", "....ʿˀ˂ˁʿˀ......", "....ʿʿˁ˂ʿʿ......", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ..........", "....ʿʿ..........", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_2_0_0": ["................", "................", "................", "......ˆ.........", "................", ".....ʿˀˁʿ.......", ".....ˀ..ˁ.......", ".....ʿ..........", ".....ˁ..........", ".....ˀ..........", "................", ".........ˀ......", ".......ˆ.ˁ......", "................", "..............bb", "..............By"], "rp_2_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯ˆ˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯ʿˀˁʿ˯˯˯˯˯˯k", "k˯˯˯˰ˀ˯˯ˁ˯˯˰˯˯˯k", "k˯˯˯˯ʿ˯˰˯˯˯˯˯˯˰k", "k˯˯˰˯ˁ˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯ˀ˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯ˀ˯˯˰˯˯k", "k˰˯˯˯˯˯ˆ˰ˁ˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_2_1_0": ["................", "................", "................", "......ˆ.........", "................", ".....ʿˀˁʿ.......", ".....ˀ..ˁ.......", ".....ʿ..........", ".....ˁ..........", ".....ˀ..........", "................", ".........ˀ......", ".......ˆ.ˁ......", "................", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_2_2_0": ["................", "................", "................", "......ˆ.........", "......˵.........", ".....ʿˀˁʿ.......", ".....ˀ.˵ˁ.......", ".....ʿ.˶˵.......", ".....ˁ..˶.......", ".....ˀ..........", ".....˵..........", ".....˶...ˀ......", ".......ˆ.ˁ......", "................", "..............bb", "..............By"], "rp_2_3_0": ["................", "................", "................", "......ˆ.........", "......˵.........", ".....ʿˀˁʿ.......", ".....ˀ.˵ˁ.......", ".....ʿ.˶˵.......", ".....ˁ..˶.......", ".....ˀ..........", ".....˵..........", ".....˶...ˀ......", ".......ˆ.ˁ......", "................", "..............bb", "..............By"], "rp_2_4_0": ["................", "................", "................", "......ˆ.........", "................", ".....ʿˀˁʿ.......", ".....ˀ..ˁ.......", ".....ʿ..........", ".....ˁ..........", ".....ˀ..........", "................", ".........ˀ......", ".......ˆ.ˁ......", "................", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_2_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯ˆ˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯ʿˀˁʿ˯˯˯˯˯˯k", "k˯˯˯˰ˀ˯˯ˁ˯˯˰˯˯˯k", "k˯˯˯˯ʿ˯˰˯˯˯˯˯˯˰k", "k˯˯˰˯ˁ˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯ˀ˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯ˀ˯˯˰˯˯k", "k˰˯˯˯˯˯ˆ˰ˁ˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_2_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱˱˲˱k", "k˱˲˱˱˱ˆ˱˱˲˱˱˱˱˱k", "k˱˱˱˱˲˱˱˱˱˱˱˲˱˱k", "k˲˱˱˱ʿˀˁʿ˱˱˱˱˱˱k", "k˱˱˱˲ˀ˱˱ˁ˱˱˲˱˱˱k", "k˱˱˱˱ʿ˱˲˱˱˱˱˱˱˲k", "k˱˱˲˱ˁ˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱ˀ˲˱˱˱˱˱˱˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱˱˱˱k", "k˱˱˱˱˲˱˱˱ˀ˱˱˲˱˱k", "k˲˱˱˱˱˱ˆ˲ˁ˱˱˱˱˱k", "k˱˱˱˲˱˱˱˱˱˱˲˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_2_6_0": ["................", "................", "................", "......ˆ.........", "................", ".....ʿˀˁʿ.......", ".....ˀ..ˁ.......", ".....ʿ..........", ".....ˁ..........", ".....ˀ..........", "................", ".........ˀ......", ".......ˆ.ˁ......", "................", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_3_0_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "..............bb", "..............By"], "rp_3_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯ʿˀʿˀ˯˰˯k", "k˯˰˯˯˯˯˯ʿʿʿʿ˯˯˯k", "k˯˯˯˯˰˯˯˯˯ʿˀ˰˯˯k", "k˰˯˯˯˯˯˯˰˯ʿʿ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿˀ˯˯˯k", "k˯˯˯˯˯˯˰˯˯ʿʿ˯˯˰k", "k˯˯˰˯˯˯˯˯˯˂ˁ˯˯˯k", "k˯˯˯˯˯˰˯˯˯ˁ˂˯˰˯k", "k˯˰˯ʿˀʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ʿʿʿʿʿʿʿʿ˰˯˯k", "k˰˯˯˂ˁ˯˯˰˯˯˯˯˯˯k", "k˯˯˯ˁ˂˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_3_1_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_3_2_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "........˶.ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "..............bb", "..............By"], "rp_3_3_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "........˶.ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "..............bb", "..............By"], "rp_3_4_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_3_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯ʿˀʿˀ˯˰˯k", "k˯˰˯˯˯˯˯ʿʿʿʿ˯˯˯k", "k˯˯˯˯˰˯˯˯˯ʿˀ˰˯˯k", "k˰˯˯˯˯˯˯˰˯ʿʿ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿˀ˯˯˯k", "k˯˯˯˯˯˯˰˯˯ʿʿ˯˯˰k", "k˯˯˰˯˯˯˯˯˯˂ˁ˯˯˯k", "k˯˯˯˯˯˰˯˯˯ˁ˂˯˰˯k", "k˯˰˯ʿˀʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ʿʿʿʿʿʿʿʿ˰˯˯k", "k˰˯˯˂ˁ˯˯˰˯˯˯˯˯˯k", "k˯˯˯ˁ˂˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_3_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱ʿˀʿˀ˱˲˱k", "k˱˲˱˱˱˱˱ʿʿʿʿ˱˱˱k", "k˱˱˱˱˲˱˱˱˱ʿˀ˲˱˱k", "k˲˱˱˱˱˱˱˲˱ʿʿ˱˱˱k", "k˱˱˱˲˱˱˱˱˱ʿˀ˱˱˱k", "k˱˱˱˱˱˱˲˱˱ʿʿ˱˱˲k", "k˱˱˲˱˱˱˱˱˱˂ˁ˱˱˱k", "k˱˱˱˱˱˲˱˱˱ˁ˂˱˲˱k", "k˱˲˱ʿˀʿˀʿˀʿˀ˱˱˱k", "k˱˱˱ʿʿʿʿʿʿʿʿ˲˱˱k", "k˲˱˱˂ˁ˱˱˲˱˱˱˱˱˱k", "k˱˱˱ˁ˂˱˱˱˱˱˲˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_3_6_0": ["................", "................", "........ʿˀʿˀ....", "........ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀʿˀʿˀʿˀ....", "....ʿʿʿʿʿʿʿʿ....", "....˂ˁ..........", "....ˁ˂..........", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_4_0_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "..............bb", "..............By"], "rp_4_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˂ˁ˯˯˰˯˯˯˯˯˯˰˯k", "k˯ˁ˂˯˯˯˯˯˰˯˯˯˯˯k", "k˯ʿˀ˯˰˯˯ʿˀ˯˯˰˯˯k", "k˰ʿʿ˯˯˯˯ʿʿ˯˯˯˯˯k", "k˯ʿˀ˰˯˯˯ʿˀ˯˰˯˯˯k", "k˯ʿʿ˯˯˯˰ʿʿ˯˯˯˯˰k", "k˯ʿˀʿˀʿˀ˂ˁ˰˯˯˯˯k", "k˯ʿʿʿʿʿʿˁ˂˯˯˯˰˯k", "k˯˰˯˯˯ʿˀ˯˰˯˯ˆ˄˯k", "k˯˯˯˯˰ʿʿ˯˯˯˯˄˅˯k", "k˰˯˯˯˯˯˯˰˯ʿˀ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_4_1_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_4_2_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "..............bb", "..............By"], "rp_4_3_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "..............bb", "..............By"], "rp_4_4_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_4_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˂ˁ˯˯˰˯˯˯˯˯˯˰˯k", "k˯ˁ˂˯˯˯˯˯˰˯˯˯˯˯k", "k˯ʿˀ˯˰˯˯ʿˀ˯˯˰˯˯k", "k˰ʿʿ˯˯˯˯ʿʿ˯˯˯˯˯k", "k˯ʿˀ˰˯˯˯ʿˀ˯˰˯˯˯k", "k˯ʿʿ˯˯˯˰ʿʿ˯˯˯˯˰k", "k˯ʿˀʿˀʿˀ˂ˁ˰˯˯˯˯k", "k˯ʿʿʿʿʿʿˁ˂˯˯˯˰˯k", "k˯˰˯˯˯ʿˀ˯˰˯˯ˆ˄˯k", "k˯˯˯˯˰ʿʿ˯˯˯˯˄˅˯k", "k˰˯˯˯˯˯˯˰˯ʿˀ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_4_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˂ˁ˱˱˲˱˱˱˱˱˱˲˱k", "k˱ˁ˂˱˱˱˱˱˲˱˱˱˱˱k", "k˱ʿˀ˱˲˱˱ʿˀ˱˱˲˱˱k", "k˲ʿʿ˱˱˱˱ʿʿ˱˱˱˱˱k", "k˱ʿˀ˲˱˱˱ʿˀ˱˲˱˱˱k", "k˱ʿʿ˱˱˱˲ʿʿ˱˱˱˱˲k", "k˱ʿˀʿˀʿˀ˂ˁ˲˱˱˱˱k", "k˱ʿʿʿʿʿʿˁ˂˱˱˱˲˱k", "k˱˲˱˱˱ʿˀ˱˲˱˱ˆ˄˱k", "k˱˱˱˱˲ʿʿ˱˱˱˱˄˅˱k", "k˲˱˱˱˱˱˱˲˱ʿˀ˱˱˱k", "k˱˱˱˲˱˱˱˱˱ʿʿ˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_4_6_0": ["................", "................", "..˂ˁ............", "..ˁ˂............", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀ....ʿˀ......", "..ʿʿ....ʿʿ......", "..ʿˀʿˀʿˀ˂ˁ......", "..ʿʿʿʿʿʿˁ˂......", "......ʿˀ....ˆ˄..", "......ʿʿ....˄˅..", "..........ʿˀ....", "..........ʿʿ....", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_5_0_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "......ˆ˄......bb", "......˄˅......By"], "rp_5_0_1": ["˂ˁkkkkkkkkkkkkkk", "ˁ˂˯˰˯˯˯˯˯˯˰˯˯˯˯k", "ʿˀ˯˯˯˯˰˯˯˯˯˯˯˰˯k", "ʿʿ˰˯˯˯˯˯˯˰˯˯˯˯˯k", "ʿˀ˯˯˯˰˯˯˯˯˯˯˰˯˯k", "ʿʿ˯˯˯˯˯˯˰˯˯˯˯˯˯k", "ʿˀ˯˯˰˯˯˯˯˯˯˰˯˯˯k", "ʿʿ˯˯˯˯˯˰˯˯˯˯˯˯˰k", "ʿˀ˯˰˯˯˯˯˯˯˰˯˯˯˯k", "ʿʿ˯˯˯˯˰˯˯˯˯˯˯˰˯k", "˂ˁ˰˯˯˯ʿˀʿˀ˂ˁʿˀ˯k", "ˁ˂˯˯˯˰ʿʿʿʿˁ˂ʿʿ˯k", "k˰˯˯˯˯˯˯˰˯˯˯ˆ˄ˆ˄", "k˯˯˯˰˯˯˯˯˯˯˰˄˅˄˅", "k˯˯˯˯˯ˆ˄˯˯˯˯˯˯˰k", "kkkkkk˄˅kkkkkkkk"], "rp_5_1_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "˳˴˳˳˴˳ˆ˄˳˳˴˳˳˴bb", "˴˳˳˴˳˳˄˅˳˴˳˳˴˳By"], "rp_5_2_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "......ˆ˄......bb", "......˄˅......By"], "rp_5_3_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "......ˆ˄......bb", "......˄˅......By"], "rp_5_4_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "˷˸˷˷˸˷ˆ˄˷˷˸˷˷˸bb", "˸˷˷˸˷˷˄˅˷˸˷˷˸˷By"], "rp_5_4_1": ["˂ˁkkkkkkkkkkkkkk", "ˁ˂˯˰˯˯˯˯˯˯˰˯˯˯˯k", "ʿˀ˯˯˯˯˰˯˯˯˯˯˯˰˯k", "ʿʿ˰˯˯˯˯˯˯˰˯˯˯˯˯k", "ʿˀ˯˯˯˰˯˯˯˯˯˯˰˯˯k", "ʿʿ˯˯˯˯˯˯˰˯˯˯˯˯˯k", "ʿˀ˯˯˰˯˯˯˯˯˯˰˯˯˯k", "ʿʿ˯˯˯˯˯˰˯˯˯˯˯˯˰k", "ʿˀ˯˰˯˯˯˯˯˯˰˯˯˯˯k", "ʿʿ˯˯˯˯˰˯˯˯˯˯˯˰˯k", "˂ˁ˰˯˯˯ʿˀʿˀ˂ˁʿˀ˯k", "ˁ˂˯˯˯˰ʿʿʿʿˁ˂ʿʿ˯k", "k˰˯˯˯˯˯˯˰˯˯˯ˆ˄ˆ˄", "k˯˯˯˰˯˯˯˯˯˯˰˄˅˄˅", "k˯˯˯˯˯ˆ˄˯˯˯˯˯˯˰k", "kkkkkk˄˅kkkkkkkk"], "rp_5_5_0": ["˂ˁkkkkkkkkkkkkkk", "ˁ˂˱˲˱˱˱˱˱˱˲˱˱˱˱k", "ʿˀ˱˱˱˱˲˱˱˱˱˱˱˲˱k", "ʿʿ˲˱˱˱˱˱˱˲˱˱˱˱˱k", "ʿˀ˱˱˱˲˱˱˱˱˱˱˲˱˱k", "ʿʿ˱˱˱˱˱˱˲˱˱˱˱˱˱k", "ʿˀ˱˱˲˱˱˱˱˱˱˲˱˱˱k", "ʿʿ˱˱˱˱˱˲˱˱˱˱˱˱˲k", "ʿˀ˱˲˱˱˱˱˱˱˲˱˱˱˱k", "ʿʿ˱˱˱˱˲˱˱˱˱˱˱˲˱k", "˂ˁ˲˱˱˱ʿˀʿˀ˂ˁʿˀ˱k", "ˁ˂˱˱˱˲ʿʿʿʿˁ˂ʿʿ˱k", "k˲˱˱˱˱˱˱˲˱˱˱ˆ˄ˆ˄", "k˱˱˱˲˱˱˱˱˱˱˲˄˅˄˅", "k˱˱˱˱˱ˆ˄˱˱˱˱˱˱˲k", "kkkkkk˄˅kkkkkkkk"], "rp_5_6_0": ["˂ˁ..............", "ˁ˂..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "ʿˀ..............", "ʿʿ..............", "˂ˁ....ʿˀʿˀ˂ˁʿˀ..", "ˁ˂....ʿʿʿʿˁ˂ʿʿ..", "............ˆ˄ˆ˄", "............˄˅˄˅", "˹˺˹˹˺˹ˆ˄˹˹˺˹˹˺bb", "˺˹˹˺˹˹˄˅˹˺˹˹˺˹By"], "rp_6_0_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ..ʿˀʿˀ...", "...ʿʿˁ˂..ʿʿʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "..............bb", "..............By"], "rp_6_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰ˆ˄˯˯˯˯˰˯k", "k˯˰˯˯˯˯˄˅˰˯˯˯˯˯k", "k˯˯ʿˀ˂ˁ˯˯ʿˀʿˀ˯˯k", "k˰˯ʿʿˁ˂˯˰ʿʿʿʿ˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯ʿˀ˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯ʿʿ˯˰k", "k˯˯ʿˀ˯˯˯˯˯˰ʿˀ˯˯k", "k˯˯ʿʿ˯˰˯˯˯˯ʿʿ˰˯k", "k˯˰ʿˀ˯˯˯˯˰˯˂ˁ˯˯k", "k˯˯ʿʿ˰˯˯˯˯˯ˁ˂˯˯k", "k˰˯˂ˁʿˀʿˀʿˀʿˀ˯˯k", "k˯˯ˁ˂ʿʿʿʿʿʿʿʿ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_6_1_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ..ʿˀʿˀ...", "...ʿʿˁ˂..ʿʿʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_6_2_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ˶˵ʿˀʿˀ...", "...ʿʿˁ˂.˶ʿʿʿʿ...", "...ʿˀ˶....˶ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "..............bb", "..............By"], "rp_6_3_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ˶˵ʿˀʿˀ...", "...ʿʿˁ˂.˶ʿʿʿʿ...", "...ʿˀ˶....˶ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "..............bb", "..............By"], "rp_6_4_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ..ʿˀʿˀ...", "...ʿʿˁ˂..ʿʿʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_6_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰ˆ˄˯˯˯˯˰˯k", "k˯˰˯˯˯˯˄˅˰˯˯˯˯˯k", "k˯˯ʿˀ˂ˁ˯˯ʿˀʿˀ˯˯k", "k˰˯ʿʿˁ˂˯˰ʿʿʿʿ˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯ʿˀ˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯ʿʿ˯˰k", "k˯˯ʿˀ˯˯˯˯˯˰ʿˀ˯˯k", "k˯˯ʿʿ˯˰˯˯˯˯ʿʿ˰˯k", "k˯˰ʿˀ˯˯˯˯˰˯˂ˁ˯˯k", "k˯˯ʿʿ˰˯˯˯˯˯ˁ˂˯˯k", "k˰˯˂ˁʿˀʿˀʿˀʿˀ˯˯k", "k˯˯ˁ˂ʿʿʿʿʿʿʿʿ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_6_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲ˆ˄˱˱˱˱˲˱k", "k˱˲˱˱˱˱˄˅˲˱˱˱˱˱k", "k˱˱ʿˀ˂ˁ˱˱ʿˀʿˀ˱˱k", "k˲˱ʿʿˁ˂˱˲ʿʿʿʿ˱˱k", "k˱˱ʿˀ˱˱˱˱˱˱ʿˀ˱˱k", "k˱˱ʿʿ˱˱˲˱˱˱ʿʿ˱˲k", "k˱˱ʿˀ˱˱˱˱˱˲ʿˀ˱˱k", "k˱˱ʿʿ˱˲˱˱˱˱ʿʿ˲˱k", "k˱˲ʿˀ˱˱˱˱˲˱˂ˁ˱˱k", "k˱˱ʿʿ˲˱˱˱˱˱ˁ˂˱˱k", "k˲˱˂ˁʿˀʿˀʿˀʿˀ˱˱k", "k˱˱ˁ˂ʿʿʿʿʿʿʿʿ˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_6_6_0": ["................", "................", ".......ˆ˄.......", ".......˄˅.......", "...ʿˀ˂ˁ..ʿˀʿˀ...", "...ʿʿˁ˂..ʿʿʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_7_0_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ...........", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "..............bb", "..............By"], "rp_7_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯ˆ˄˯˯˯˯˯˯˰˯k", "k˯˰˯˯˄˅˯˯˰˯˯˯˯˯k", "k˯˯ʿˀ˂ˁʿˀ˯˯˯˰˯˯k", "k˰˯ʿʿˁ˂ʿʿ˯˯˯˯˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯˰˯˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯˯˯˯˰k", "k˯˯ʿˀ˯˯˯˯˂ˁ˯˯˯˯k", "k˯˯ʿʿ˯˰˯˯ˁ˂˯˯˰˯k", "k˯˰ʿˀˆ˄˯˯ʿˀ˂ˁ˯˯k", "k˯˯ʿʿ˄˅˯˯ʿʿˁ˂˯˯k", "k˰˯˂ˁʿˀʿˀ˯˯˯˯˯˯k", "k˯˯ˁ˂ʿʿʿʿ˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_7_1_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ...........", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_7_2_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ˶..˶.......", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "..............bb", "..............By"], "rp_7_3_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ˶..˶.......", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "..............bb", "..............By"], "rp_7_4_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ...........", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_7_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯ˆ˄˯˯˯˯˯˯˰˯k", "k˯˰˯˯˄˅˯˯˰˯˯˯˯˯k", "k˯˯ʿˀ˂ˁʿˀ˯˯˯˰˯˯k", "k˰˯ʿʿˁ˂ʿʿ˯˯˯˯˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯˰˯˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯˯˯˯˰k", "k˯˯ʿˀ˯˯˯˯˂ˁ˯˯˯˯k", "k˯˯ʿʿ˯˰˯˯ˁ˂˯˯˰˯k", "k˯˰ʿˀˆ˄˯˯ʿˀ˂ˁ˯˯k", "k˯˯ʿʿ˄˅˯˯ʿʿˁ˂˯˯k", "k˰˯˂ˁʿˀʿˀ˯˯˯˯˯˯k", "k˯˯ˁ˂ʿʿʿʿ˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_7_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱ˆ˄˱˱˱˱˱˱˲˱k", "k˱˲˱˱˄˅˱˱˲˱˱˱˱˱k", "k˱˱ʿˀ˂ˁʿˀ˱˱˱˲˱˱k", "k˲˱ʿʿˁ˂ʿʿ˱˱˱˱˱˱k", "k˱˱ʿˀ˱˱˱˱˱˱˲˱˱˱k", "k˱˱ʿʿ˱˱˲˱˱˱˱˱˱˲k", "k˱˱ʿˀ˱˱˱˱˂ˁ˱˱˱˱k", "k˱˱ʿʿ˱˲˱˱ˁ˂˱˱˲˱k", "k˱˲ʿˀˆ˄˱˱ʿˀ˂ˁ˱˱k", "k˱˱ʿʿ˄˅˱˱ʿʿˁ˂˱˱k", "k˲˱˂ˁʿˀʿˀ˱˱˱˱˱˱k", "k˱˱ˁ˂ʿʿʿʿ˱˱˲˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_7_6_0": ["................", "................", ".....ˆ˄.........", ".....˄˅.........", "...ʿˀ˂ˁʿˀ.......", "...ʿʿˁ˂ʿʿ.......", "...ʿˀ...........", "...ʿʿ...........", "...ʿˀ....˂ˁ.....", "...ʿʿ....ˁ˂.....", "...ʿˀˆ˄..ʿˀ˂ˁ...", "...ʿʿ˄˅..ʿʿˁ˂...", "...˂ˁʿˀʿˀ.......", "...ˁ˂ʿʿʿʿ.......", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_8_0_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", ".....ʿˀ˂ˁʿˀ...bb", ".....ʿʿˁ˂ʿʿ...By"], "rp_8_0_1": ["kkkkkkkkkkkʿˀkkk", "k˯˯˰˯˯˯˯˯˯˰ʿʿ˯˯k", "k˯˯ʿˀ˯˰˯˯˯˯ʿˀ˰˯k", "k˯˰ʿʿ˯˯˯˯˰˯ʿʿ˯˯k", "k˯˯ʿˀ˰˯˯˯˯˯ʿˀ˯˯k", "k˰˯ʿʿ˯˯˯˰˯˯ʿʿ˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯ʿˀ˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯ʿʿ˯˰k", "k˯˯ʿˀ˯˯˯˯˯˰˂ˁ˯˯k", "k˯˯ʿʿ˯˰˯˯˯˯ˁ˂˰˯k", "k˯˰˂ˁʿˀʿˀʿˀʿˀ˯˯k", "k˯˯ˁ˂ʿʿʿʿʿʿʿʿ˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯ʿˀ˂ˁʿˀ˯˯˯˰k", "kkkkkʿʿˁ˂ʿʿkkkkk"], "rp_8_1_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", "˳˴˳˳˴ʿˀ˂ˁʿˀ˳˳˴bb", "˴˳˳˴˳ʿʿˁ˂ʿʿ˳˴˳By"], "rp_8_2_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", ".....ʿˀ˂ˁʿˀ...bb", ".....ʿʿˁ˂ʿʿ...By"], "rp_8_3_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", ".....ʿˀ˂ˁʿˀ...bb", ".....ʿʿˁ˂ʿʿ...By"], "rp_8_4_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", "˷˸˷˷˸ʿˀ˂ˁʿˀ˷˷˸bb", "˸˷˷˸˷ʿʿˁ˂ʿʿ˷˸˷By"], "rp_8_4_1": ["kkkkkkkkkkkʿˀkkk", "k˯˯˰˯˯˯˯˯˯˰ʿʿ˯˯k", "k˯˯ʿˀ˯˰˯˯˯˯ʿˀ˰˯k", "k˯˰ʿʿ˯˯˯˯˰˯ʿʿ˯˯k", "k˯˯ʿˀ˰˯˯˯˯˯ʿˀ˯˯k", "k˰˯ʿʿ˯˯˯˰˯˯ʿʿ˯˯k", "k˯˯ʿˀ˯˯˯˯˯˯ʿˀ˯˯k", "k˯˯ʿʿ˯˯˰˯˯˯ʿʿ˯˰k", "k˯˯ʿˀ˯˯˯˯˯˰˂ˁ˯˯k", "k˯˯ʿʿ˯˰˯˯˯˯ˁ˂˰˯k", "k˯˰˂ˁʿˀʿˀʿˀʿˀ˯˯k", "k˯˯ˁ˂ʿʿʿʿʿʿʿʿ˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯ʿˀ˂ˁʿˀ˯˯˯˰k", "kkkkkʿʿˁ˂ʿʿkkkkk"], "rp_8_5_0": ["kkkkkkkkkkkʿˀkkk", "k˱˱˲˱˱˱˱˱˱˲ʿʿ˱˱k", "k˱˱ʿˀ˱˲˱˱˱˱ʿˀ˲˱k", "k˱˲ʿʿ˱˱˱˱˲˱ʿʿ˱˱k", "k˱˱ʿˀ˲˱˱˱˱˱ʿˀ˱˱k", "k˲˱ʿʿ˱˱˱˲˱˱ʿʿ˱˱k", "k˱˱ʿˀ˱˱˱˱˱˱ʿˀ˱˱k", "k˱˱ʿʿ˱˱˲˱˱˱ʿʿ˱˲k", "k˱˱ʿˀ˱˱˱˱˱˲˂ˁ˱˱k", "k˱˱ʿʿ˱˲˱˱˱˱ˁ˂˲˱k", "k˱˲˂ˁʿˀʿˀʿˀʿˀ˱˱k", "k˱˱ˁ˂ʿʿʿʿʿʿʿʿ˱˱k", "k˲˱˱˱˱˱˱˲˱˱˱˱˱˱k", "k˱˱˱˲˱˱˱˱˱˱˲˱˱˱k", "k˱˱˱˱ʿˀ˂ˁʿˀ˱˱˱˲k", "kkkkkʿʿˁ˂ʿʿkkkkk"], "rp_8_6_0": ["...........ʿˀ...", "...........ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......ʿˀ...", "...ʿʿ......ʿʿ...", "...ʿˀ......˂ˁ...", "...ʿʿ......ˁ˂...", "...˂ˁʿˀʿˀʿˀʿˀ...", "...ˁ˂ʿʿʿʿʿʿʿʿ...", "................", "................", "˹˺˹˹˺ʿˀ˂ˁʿˀ˹˹˺bb", "˺˹˹˺˹ʿʿˁ˂ʿʿ˹˺˹By"], "rp_9_0_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_9_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯ˆ˄˯˯˯˰˯k", "k˯˰˯˯˯˯˯˄˅˯˯˯˯˯k", "k˯˯˯˯˰˂ˁʿˀʿˀ˰˯˯k", "k˰˯˯˯˯ˁ˂ʿʿʿʿ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿˀ˯˯˯k", "k˯˯˯˯˯˯˰˯˯ʿʿ˯˯˰k", "k˯˯˰˯˯˯˯˯˯˂ˁ˯˯˯k", "k˯˯˯˯˯˰˯˯˯ˁ˂˯˰˯k", "k˯˰˯ʿˀ˯˯˯˰ʿˀ˯˯˯k", "k˯˯˯ʿʿ˯˯˯˯ʿʿ˰˯˯k", "k˰˯˯˂ˁʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ˁ˂ʿʿʿʿʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_9_1_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_9_2_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "........˶.ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_9_3_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "........˶.ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "..............bb", "..............By"], "rp_9_4_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_9_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯ˆ˄˯˯˯˰˯k", "k˯˰˯˯˯˯˯˄˅˯˯˯˯˯k", "k˯˯˯˯˰˂ˁʿˀʿˀ˰˯˯k", "k˰˯˯˯˯ˁ˂ʿʿʿʿ˯˯˯k", "k˯˯˯˰˯˯˯˯˯ʿˀ˯˯˯k", "k˯˯˯˯˯˯˰˯˯ʿʿ˯˯˰k", "k˯˯˰˯˯˯˯˯˯˂ˁ˯˯˯k", "k˯˯˯˯˯˰˯˯˯ˁ˂˯˰˯k", "k˯˰˯ʿˀ˯˯˯˰ʿˀ˯˯˯k", "k˯˯˯ʿʿ˯˯˯˯ʿʿ˰˯˯k", "k˰˯˯˂ˁʿˀʿˀʿˀ˯˯˯k", "k˯˯˯ˁ˂ʿʿʿʿʿʿ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_9_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱ˆ˄˱˱˱˲˱k", "k˱˲˱˱˱˱˱˄˅˱˱˱˱˱k", "k˱˱˱˱˲˂ˁʿˀʿˀ˲˱˱k", "k˲˱˱˱˱ˁ˂ʿʿʿʿ˱˱˱k", "k˱˱˱˲˱˱˱˱˱ʿˀ˱˱˱k", "k˱˱˱˱˱˱˲˱˱ʿʿ˱˱˲k", "k˱˱˲˱˱˱˱˱˱˂ˁ˱˱˱k", "k˱˱˱˱˱˲˱˱˱ˁ˂˱˲˱k", "k˱˲˱ʿˀ˱˱˱˲ʿˀ˱˱˱k", "k˱˱˱ʿʿ˱˱˱˱ʿʿ˲˱˱k", "k˲˱˱˂ˁʿˀʿˀʿˀ˱˱˱k", "k˱˱˱ˁ˂ʿʿʿʿʿʿ˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_9_6_0": ["................", "................", "........ˆ˄......", "........˄˅......", "......˂ˁʿˀʿˀ....", "......ˁ˂ʿʿʿʿ....", "..........ʿˀ....", "..........ʿʿ....", "..........˂ˁ....", "..........ˁ˂....", "....ʿˀ....ʿˀ....", "....ʿʿ....ʿʿ....", "....˂ˁʿˀʿˀʿˀ....", "....ˁ˂ʿʿʿʿʿʿ....", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_10_0_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ........ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "..............bb", "..............By"], "rp_10_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "˂ˁ˯˯˯˰ʿˀʿˀ˂ˁ˰˯˯k", "ˁ˂˯˯˯˯ʿʿʿʿˁ˂˯˯˯k", "ʿˀ˯˯˰˯˯˯˯˯ʿˀˆ˄˯k", "ʿʿ˯˯˯˯˯˰˯˯ʿʿ˄˅˰k", "ʿˀ˯˰˯˯˯˯˯˯ʿˀ˯˯ˆ˄", "ʿʿ˯˯˯˯˰˯˯˯ʿʿ˯˰˄˅", "ʿˀ˰˯ʿˀ˯˯ʿˀʿˀ˯˯˯k", "ʿʿ˯˯ʿʿ˯˯ʿʿʿʿ˰˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_10_1_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ........ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "˳˴˳˳˴˳˳˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_10_2_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ.....˶..ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "..............bb", "..............By"], "rp_10_3_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ.....˶..ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "..............bb", "..............By"], "rp_10_4_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ........ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "˷˸˷˷˸˷˷˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_10_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "˂ˁ˯˯˯˰ʿˀʿˀ˂ˁ˰˯˯k", "ˁ˂˯˯˯˯ʿʿʿʿˁ˂˯˯˯k", "ʿˀ˯˯˰˯˯˯˯˯ʿˀˆ˄˯k", "ʿʿ˯˯˯˯˯˰˯˯ʿʿ˄˅˰k", "ʿˀ˯˰˯˯˯˯˯˯ʿˀ˯˯ˆ˄", "ʿʿ˯˯˯˯˰˯˯˯ʿʿ˯˰˄˅", "ʿˀ˰˯ʿˀ˯˯ʿˀʿˀ˯˯˯k", "ʿʿ˯˯ʿʿ˯˯ʿʿʿʿ˰˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_10_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱˱˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱˱˱˱k", "˂ˁ˱˱˱˲ʿˀʿˀ˂ˁ˲˱˱k", "ˁ˂˱˱˱˱ʿʿʿʿˁ˂˱˱˱k", "ʿˀ˱˱˲˱˱˱˱˱ʿˀˆ˄˱k", "ʿʿ˱˱˱˱˱˲˱˱ʿʿ˄˅˲k", "ʿˀ˱˲˱˱˱˱˱˱ʿˀ˱˱ˆ˄", "ʿʿ˱˱˱˱˲˱˱˱ʿʿ˱˲˄˅", "ʿˀ˲˱ʿˀ˱˱ʿˀʿˀ˱˱˱k", "ʿʿ˱˱ʿʿ˱˱ʿʿʿʿ˲˱˱k", "k˲˱˱˱˱˱˱˲˱˱˱˱˱˱k", "k˱˱˱˲˱˱˱˱˱˱˲˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_10_6_0": ["................", "................", "................", "................", "˂ˁ....ʿˀʿˀ˂ˁ....", "ˁ˂....ʿʿʿʿˁ˂....", "ʿˀ........ʿˀˆ˄..", "ʿʿ........ʿʿ˄˅..", "ʿˀ........ʿˀ..ˆ˄", "ʿʿ........ʿʿ..˄˅", "ʿˀ..ʿˀ..ʿˀʿˀ....", "ʿʿ..ʿʿ..ʿʿʿʿ....", "................", "................", "˹˺˹˹˺˹˹˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_11_0_0": ["........ˆˆ......", "................", "................", ".....ˁʿʿˀ.......", ".....ʿ..........", ".....ʿ..........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", ".........ˀʿ..ʿbb", "..............By"], "rp_11_0_1": ["kkkkkkkkˆˆkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯ˁʿʿˀ˰˯˯˯˯˯k", "k˯˯˯˯ʿ˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯ʿ˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰ˀ˯˯˯˯˯˰ʿ˯˯k", "k˯˯˯˯ʿ˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ˀ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ʿ˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯ˁ˯˯k", "k˯˯˯˯ʿ˯˯˯˯˯˯ˀ˯˯k", "k˰˯˯˯ˀʿʿˀˁʿˀʿ˯˯k", "k˯ʿ˯˰˯˯˯˯˯ˁ˰˯ˀ˯k", "k˯˯˯˯˯˯˰˯ˀʿ˯˯ʿ˰k", "kkkkkkkkkkkkkkkk"], "rp_11_1_0": ["........ˆˆ......", "................", "................", ".....ˁʿʿˀ.......", ".....ʿ..........", ".....ʿ..........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", "˳˴˳˳˴˳˳˴˳ˀʿ˳˳ʿbb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_11_2_0": ["........ˆˆ......", "........˵.......", "........˶.......", ".....ˁʿʿˀ.......", ".....ʿ˵.........", ".....ʿ˶.........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", ".........ˀʿ..ʿbb", "..............By"], "rp_11_3_0": ["........ˆˆ......", "........˵.......", "........˶.......", ".....ˁʿʿˀ.......", ".....ʿ˵.........", ".....ʿ˶.........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", ".........ˀʿ..ʿbb", "..............By"], "rp_11_4_0": ["........ˆˆ......", "................", "................", ".....ˁʿʿˀ.......", ".....ʿ..........", ".....ʿ..........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", "˷˸˷˷˸˷˷˸˷ˀʿ˷˷ʿbb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_11_4_1": ["kkkkkkkkˆˆkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯ˁʿʿˀ˰˯˯˯˯˯k", "k˯˯˯˯ʿ˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯ʿ˯˯˰˯˯˯˯˯˯k", "k˯˯˯˰ˀ˯˯˯˯˯˰ʿ˯˯k", "k˯˯˯˯ʿ˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ˀ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ʿ˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯ˁ˯˯k", "k˯˯˯˯ʿ˯˯˯˯˯˯ˀ˯˯k", "k˰˯˯˯ˀʿʿˀˁʿˀʿ˯˯k", "k˯ʿ˯˰˯˯˯˯˯ˁ˰˯ˀ˯k", "k˯˯˯˯˯˯˰˯ˀʿ˯˯ʿ˰k", "kkkkkkkkkkkkkkkk"], "rp_11_5_0": ["kkkkkkkkˆˆkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱˱˲˱k", "k˱˲˱˱ˁʿʿˀ˲˱˱˱˱˱k", "k˱˱˱˱ʿ˱˱˱˱˱˱˲˱˱k", "k˲˱˱˱ʿ˱˱˲˱˱˱˱˱˱k", "k˱˱˱˲ˀ˱˱˱˱˱˲ʿ˱˱k", "k˱˱˱˱ʿ˱˲˱˱˱˱ʿ˱˲k", "k˱˱˲˱˱˱˱˱˱˲˱ˀ˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱ʿ˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱ˁ˱˱k", "k˱˱˱˱ʿ˱˱˱˱˱˱ˀ˱˱k", "k˲˱˱˱ˀʿʿˀˁʿˀʿ˱˱k", "k˱ʿ˱˲˱˱˱˱˱ˁ˲˱ˀ˱k", "k˱˱˱˱˱˱˲˱ˀʿ˱˱ʿ˲k", "kkkkkkkkkkkkkkkk"], "rp_11_6_0": ["........ˆˆ......", "................", "................", ".....ˁʿʿˀ.......", ".....ʿ..........", ".....ʿ..........", ".....ˀ......ʿ...", ".....ʿ......ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿ......ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿ.......ˁ..ˀ..", "˹˺˹˹˺˹˹˺˹ˀʿ˹˹ʿbb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_12_0_0": ["................", "........ˆˆ......", "................", "................", ".....ˁ..ˀʿ..ʿ...", ".....ʿ......ʿ...", ".....ʿ......ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿʿ..ʿ.......bb", "..............By"], "rp_12_0_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯ˆˆ˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯ˁ˯˯ˀʿ˯˯ʿ˯˯k", "k˰˯˯˯ʿ˯˯˰˯˯˯ʿ˯˯k", "k˯˯˯˰ʿ˯˯˯˯˯˰ˁ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ʿ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ˀ˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯ʿ˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯ˁ˯˯k", "k˰˯˯˯ʿˀ˯˰˯˯˯ˀ˯˯k", "k˯˯˯˰ˀʿʿˀˁʿˀʿ˯˯k", "k˯ʿʿ˯˯ʿ˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_12_1_0": ["................", "........ˆˆ......", "................", "................", ".....ˁ..ˀʿ..ʿ...", ".....ʿ......ʿ...", ".....ʿ......ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "˳˴ʿʿ˴˳ʿ˴˳˳˴˳˳˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_12_2_0": ["................", "........ˆˆ......", "........˵.......", "........˶.......", ".....ˁ..ˀʿ..ʿ...", ".....ʿ..˵...ʿ...", ".....ʿ..˶...ˁ...", ".....˶......ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿʿ..ʿ.......bb", "..............By"], "rp_12_3_0": ["................", "........ˆˆ......", "........˵.......", "........˶.......", ".....ˁ..ˀʿ..ʿ...", ".....ʿ..˵...ʿ...", ".....ʿ..˶...ˁ...", ".....˶......ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "..ʿʿ..ʿ.......bb", "..............By"], "rp_12_4_0": ["................", "........ˆˆ......", "................", "................", ".....ˁ..ˀʿ..ʿ...", ".....ʿ......ʿ...", ".....ʿ......ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "˷˸ʿʿ˸˷ʿ˸˷˷˸˷˷˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_12_4_1": ["kkkkkkkkkkkkkkkk", "k˯˯˰˯˯˯˯ˆˆ˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯ˁ˯˯ˀʿ˯˯ʿ˯˯k", "k˰˯˯˯ʿ˯˯˰˯˯˯ʿ˯˯k", "k˯˯˯˰ʿ˯˯˯˯˯˰ˁ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ʿ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ˀ˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯ʿ˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯ˁ˯˯k", "k˰˯˯˯ʿˀ˯˰˯˯˯ˀ˯˯k", "k˯˯˯˰ˀʿʿˀˁʿˀʿ˯˯k", "k˯ʿʿ˯˯ʿ˰˯˯˯˯˯˯˰k", "kkkkkkkkkkkkkkkk"], "rp_12_5_0": ["kkkkkkkkkkkkkkkk", "k˱˱˲˱˱˱˱ˆˆ˲˱˱˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱˱˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱˱˱˱k", "k˱˱˱˱ˁ˱˱ˀʿ˱˱ʿ˱˱k", "k˲˱˱˱ʿ˱˱˲˱˱˱ʿ˱˱k", "k˱˱˱˲ʿ˱˱˱˱˱˲ˁ˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱ʿ˱˲k", "k˱˱˲˱˱˱˱˱˱˲˱ʿ˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱ˀ˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱ʿ˱˱k", "k˱˱˱˱˲˱˱˱˱˱˱ˁ˱˱k", "k˲˱˱˱ʿˀ˱˲˱˱˱ˀ˱˱k", "k˱˱˱˲ˀʿʿˀˁʿˀʿ˱˱k", "k˱ʿʿ˱˱ʿ˲˱˱˱˱˱˱˲k", "kkkkkkkkkkkkkkkk"], "rp_12_6_0": ["................", "........ˆˆ......", "................", "................", ".....ˁ..ˀʿ..ʿ...", ".....ʿ......ʿ...", ".....ʿ......ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", "............ˁ...", ".....ʿˀ.....ˀ...", ".....ˀʿʿˀˁʿˀʿ...", "˹˺ʿʿ˺˹ʿ˺˹˹˺˹˹˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "rp_13_0_0": [".........ˆ......", "................", "..........ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.....", "..ʿ....ˆˆ.ˁˆ....", "............ˆ.bb", "..............By"], "rp_13_0_1": ["kkkkkkkkkˆkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯ʿ˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯ˁ˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰ʿ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ˀ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ʿ˰˯k", "k˯˰˯˯ʿ˯˯˯˰ˀ˯ˁ˯˯k", "k˯ʿ˯˯ʿˀʿˁˀʿʿˀ˯˯k", "k˰ˀ˯˯ˀʿ˯˰˯ʿ˯˯˯˯k", "k˯ʿ˯˰˯˯ˆˆ˯ˁˆ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ˆ˯˰k", "kkkkkkkkkkkkkkkk"], "rp_13_1_0": [".........ˆ......", "................", "..........ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.....", "..ʿ....ˆˆ.ˁˆ....", "˳˴˳˳˴˳˳˴˳˳˴˳ˆ˴bb", "˴˳˳˴˳˳˴˳˳˴˳˳˴˳By"], "rp_13_2_0": [".........ˆ......", ".........˵......", ".........˶ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.˶...", "..ʿ....ˆˆ.ˁˆ....", "............ˆ.bb", "..............By"], "rp_13_3_0": [".........ˆ......", ".........˵......", ".........˶ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.˶...", "..ʿ....ˆˆ.ˁˆ....", "............ˆ.bb", "..............By"], "rp_13_4_0": [".........ˆ......", "................", "..........ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.....", "..ʿ....ˆˆ.ˁˆ....", "˷˸˷˷˸˷˷˸˷˷˸˷ˆ˸bb", "˸˷˷˸˷˷˸˷˷˸˷˷˸˷By"], "rp_13_4_1": ["kkkkkkkkkˆkkkkkk", "k˯˯˰˯˯˯˯˯˯˰˯˯˯˯k", "k˯˯˯˯˯˰˯˯˯ʿ˯˯˰˯k", "k˯˰˯˯˯˯˯˯˰˯˯˯˯˯k", "k˯˯˯˯˰˯˯˯˯˯˯˰˯˯k", "k˰˯˯˯˯˯˯˰˯˯˯ˁ˯˯k", "k˯˯˯˰˯˯˯˯˯˯˰ʿ˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ʿ˯˰k", "k˯˯˰˯˯˯˯˯˯˰˯ˀ˯˯k", "k˯˯˯˯˯˰˯˯˯˯˯ʿ˰˯k", "k˯˰˯˯ʿ˯˯˯˰ˀ˯ˁ˯˯k", "k˯ʿ˯˯ʿˀʿˁˀʿʿˀ˯˯k", "k˰ˀ˯˯ˀʿ˯˰˯ʿ˯˯˯˯k", "k˯ʿ˯˰˯˯ˆˆ˯ˁˆ˯˯˯k", "k˯˯˯˯˯˯˰˯˯˯˯ˆ˯˰k", "kkkkkkkkkkkkkkkk"], "rp_13_5_0": ["kkkkkkkkkˆkkkkkk", "k˱˱˲˱˱˱˱˱˱˲˱˱˱˱k", "k˱˱˱˱˱˲˱˱˱ʿ˱˱˲˱k", "k˱˲˱˱˱˱˱˱˲˱˱˱˱˱k", "k˱˱˱˱˲˱˱˱˱˱˱˲˱˱k", "k˲˱˱˱˱˱˱˲˱˱˱ˁ˱˱k", "k˱˱˱˲˱˱˱˱˱˱˲ʿ˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱ʿ˱˲k", "k˱˱˲˱˱˱˱˱˱˲˱ˀ˱˱k", "k˱˱˱˱˱˲˱˱˱˱˱ʿ˲˱k", "k˱˲˱˱ʿ˱˱˱˲ˀ˱ˁ˱˱k", "k˱ʿ˱˱ʿˀʿˁˀʿʿˀ˱˱k", "k˲ˀ˱˱ˀʿ˱˲˱ʿ˱˱˱˱k", "k˱ʿ˱˲˱˱ˆˆ˱ˁˆ˱˱˱k", "k˱˱˱˱˱˱˲˱˱˱˱ˆ˱˲k", "kkkkkkkkkkkkkkkk"], "rp_13_6_0": [".........ˆ......", "................", "..........ʿ.....", "................", "................", "............ˁ...", "............ʿ...", "............ʿ...", "............ˀ...", "............ʿ...", ".....ʿ....ˀ.ˁ...", "..ʿ..ʿˀʿˁˀʿʿˀ...", "..ˀ..ˀʿ...ʿ.....", "..ʿ....ˆˆ.ˁˆ....", "˹˺˹˹˺˹˹˺˹˹˺˹ˆ˺bb", "˺˹˹˺˹˹˺˹˹˺˹˹˺˹By"], "ec_0": ["................", "................", "................", "................", "................", "................", "....kkkkkkkk....", "...k55555555k...", "...kkkkkkkkkk...", ".....k5565k.....", ".....k5565k.....", ".....k5xx5k.....", ".....k5565k.....", ".....k5565k.....", ".....k5565k.....", ".....k5565k....."], "ec_1": ["................", "................", "..kkkkkkkk......", ".k55555555k.....", ".kkkkkkkkkk.....", "...k5565k.......", "...k5565k.......", "...k5xx5kkkkkkk.", "...k5565k555555k", "...k5565kkkkkkkk", "...k5565k.k55k..", "...k5xx5k.k55k..", "...k5565k.kxxk..", "...k5565k.k55k..", "...k5565k.k55k..", "...k5565k.k55k.."], "ec_2": ["................", ".kkkkkk.........", "k555555k........", "kkkkkkkk.kkkkkk.", "..k55k..k555555k", "..k55k..kkkkkkkk", "..kxxk....k55k..", "..k55kkkkkk55k..", "..k55k56565xxk..", "..k55kkkkkk55k..", "..kxxk....k55k..", "..k55k....k55k..", "..k55k....kxxk..", "..k55k....k55k..", "..kxxk....k55k..", "..k55k....k55k.."], "ec_3": [".....kkkkkk.....", "....k555555k....", "....kkkkkkkk....", "......k55k......", "......k55kkkkkk.", "kkkkkkkxk555555k", "555555k5kkkkkkkk", "kkkkkkk55k565k..", ".k55k.k55kk55k..", ".k55kkkxxkkxxk..", ".kxxk6555kk55k..", ".k55kkk55kk55k..", ".k55k.k55kk55k..", ".k55k.kxxkkxxk..", ".kxxk.k55kk55k..", ".k55k.k55kk55k.."], "ec_0s": ["................", "................", "................", "................", "................", "................", "....kkkkkkkk....", "...k55555555k...", "...kkkkkkkkkk...", ".....k5565kkkkk.", ".....k556kȅȅkȅȅk", ".....k5xxkȅȏkȏȅk", ".....k556kȅȏkȏȅk", ".....k556kȅȅkȅȅk", ".....k5565kȅ.ȅk.", ".....k5565kk.k.."], "ec_1s": ["................", "................", "..kkkkkkkk......", ".k55555555k.....", ".kkkkkkkkkk.....", "...k5565k.......", "...k5565k.......", "...k5xx5kkkkkkk.", "...k5565k555555k", "...k5565kkkkkkkk", "...k5565kkȅȅkȅȅk", "...k5xx5kkȅȏkȏȅk", "...k5565kkȅȏkȏȅk", "...k5565kkȅȅkȅȅk", "...k5565k.kȅ5ȅk.", "...k5565k.kk5k.."], "ec_2s": ["................", ".kkkkkk.........", "k555555k........", "kkkkkkkk.kkkkkk.", "..k55k..k555555k", "..k55k..kkkkkkkk", "..kxxk....k55k..", "..k55kkkkkk55k..", "..k55k56565xxk..", "..k55kkkkkkkkkk.", "..kxxk...kȅȅkȅȅk", "..k55k...kȅȏkȏȅk", "..k55k...kȅȏkȏȅk", "..k55k...kȅȅkȅȅk", "..kxxk....kȅ5ȅk.", "..k55k....kk5k.."], "ec_3s": [".....kkkkkk.....", "....k555555k....", "....kkkkkkkk....", "......k55k......", "......k55kkkkkk.", "kkkkkkkxk555555k", "555555k5kkkkkkkk", "kkkkkkk55k565k..", ".k55k.k55kk55k..", ".k55kkkxxkkkkkk.", ".kxxk6555kȅȅkȅȅk", ".k55kkk55kȅȏkȏȅk", ".k55k.k55kȅȏkȏȅk", ".k55k.kxxkȅȅkȅȅk", ".kxxk.k55kkȅ5ȅk.", ".k55k.k55kkk5k.."], "sp": ["................", "......kℂk.......", ".....kℂℙℂk......", "......kℂk.......", ".....kkkkk......", ".....kʿˀʿk......", ".....kʿʿˀk......", ".....kˀʿʿk......", ".....kʿʿˀk......", ".....kʿˀʿk......", ".....kʿʿˀk......", ".....kˀʿʿk......", ".....kʿʿˀk......", ".....kʿˀʿk......", ".....kʿʿʿk......", ".....kkkkk......"], "spc": ["...ʜʜʜʜʜʜʜʜʜ....", "...ʜ.......ʜ....", "...ʜ..kℂk..ʜ....", "...ʜ.kℂℙℂk.ʜ....", "...ʜ..kℂk..ʜ....", "...ʜ.kkkkk.ʜ....", ".....kʿˀʿk......", ".....kʿʿˀk......", ".....kˀʿʿk......", ".....kʿʿˀk......", ".....kʿˀʿk......", ".....kʿʿˀk......", ".....kˀʿʿk......", ".....kʿʿˀk......", ".....kʿʿʿk......", ".....kkkkk......"], "ep": ["................", "................", "................", ".......kk.......", ".......ɦɦ.......", ".......ɦɦ.......", "...kkkkɦɦkkkk...", "..kɦɦɦɦɦɦɦɦɦɦk..", ".kɦxxxxɦɦxxxxɦk.", ".kɦxxxxɦɦxxxxɦk.", ".kɦɦɦɦɦɦɦɦɦɦɦɦk.", "..kkkkkkkkkkkk..", "................", "................", "................", "................"], "op": ["................", "................", "................", "...kkkkkkkkkk...", "...kʿˀʿʿˀʿʿˀk...", "...kʿʿʿˀʿʿʿʿk...", "...kˀʿʿʿʿˀʿʿk...", "...kʿʿˀʿʿʿʿˀk...", "...kʿʿʿʿˀʿʿʿk...", "...kˀʿʿʿʿʿˀʿk...", "...kʿʿˀʿʿʿʿʿk...", "...kʿˀʿʿˀʿʿˀk...", "...kkkkkkkkkk...", "................", "................", "................"], "207": ["................", "......k˖k.......", ".....k˖ɢ˖k......", "......k˖k.......", ".....kkkkkk.....", ".....kʿˀʿʿk.....", ".....kʿʿʿˀk.....", ".....kˀʿʿʿk.....", ".....kʿʿˀʿk.....", ".....kʿˀʿʿk.....", ".....kʿʿʿˀk.....", ".....kˀʿʿʿk.....", ".....kʿʿˀʿk.....", ".....kʿˀʿʿk.....", ".....kʿʿʿʿk.....", ".....kkkkkk....."], "208": [".......ϐϑ.......", ".......ϐϑ.......", "......kϐϑk......", "....kkΧΨΧΩkk....", "...kΨΧΩΧΨΧΩΨk...", "...kΧΩΨΧΩΨΧΩk...", "....kkk--kkk....", "......k-+k......", "......k+-k......", "....kkk--kkk....", "...kΩΧΨΩΧΨΩΧk...", "...kΨΩΧΨΩΧΨΩk...", "....kkΧΨΩΧkk....", "......kϐϑk......", ".......ϐϑ.......", ".......ϐϑ......."], "213": ["................", "........kkkkk...", "........kⒻⒻⒻkk..", "........kⒻⒻⒻⒻkk.", ".......kkⒻⒻⒻⒻⒻk.", "......kkⒻⒻⒻⒻⒻⒻk.", ".....kkⒻⒻⒻⒻⒻⒻⒼk.", "....kkⒻⒻⒻⒻⒼkkkk.", ".kkkkⒻⒻⒻⒻⒼkk....", ".kⒻⒻⒻⒻⒻⒻⒼkk.....", ".kⒻⒻⒻⒻⒻⒼkk......", ".kⒻⒻⒻⒻⒻkk.......", ".kkⒻⒻⒻⒻk........", "..kkⒻⒻⒼk........", "...kkkkk........", "................"], "16": ["................", ".kkkkkkkkkkkkkk.", ".kⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶk.", ".kⒷⒷⒷⒷⒷⒷⒷⒷⒷⒷⒷⒷk.", ".kkkkkkkkkkkkkk.", "...kⒷk....kⒷk...", "...kⒷk....kⒷk...", "...kⒷk....kⒷk...", "...kⒷk....kⒷk...", ".kkkⒷkkkkkkⒷkkk.", ".kⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶⒶk.", ".kⒷkkkkkkkkkkⒷk.", ".kⒷkⒹⒹⒺⒹⒹⒹⒹⒹkⒷk.", ".kⒷkⒹⒹⒹⒹⒹⒺⒹⒹkⒷk.", ".kⒸⒸⒸⒸⒸⒸⒸⒸⒸⒸⒸⒸk.", ".kkkkkkkkkkkkkk."]};
const ICONS = {}, ICON_URL = {};
for (const s of [...STRUCTS, { id: "spawn" }, { id: "201_0" }, { id: "201_1" }, { id: "201_3" }, { id: "200_big" }, { id: "20_g" }, { id: "sp" }, { id: "spc" }, { id: "ep" }, { id: "op" }, { id: "ec_0" }, { id: "ec_1" }, { id: "ec_2" }, { id: "ec_3" }, { id: "ec_0s" }, { id: "ec_1s" }, { id: "ec_2s" }, { id: "ec_3s" }, ...[{"id": "rp_1_0_0"}, {"id": "rp_1_0_1"}, {"id": "rp_1_1_0"}, {"id": "rp_1_2_0"}, {"id": "rp_1_3_0"}, {"id": "rp_1_4_0"}, {"id": "rp_1_4_1"}, {"id": "rp_1_5_0"}, {"id": "rp_1_6_0"}, {"id": "rp_2_0_0"}, {"id": "rp_2_0_1"}, {"id": "rp_2_1_0"}, {"id": "rp_2_2_0"}, {"id": "rp_2_3_0"}, {"id": "rp_2_4_0"}, {"id": "rp_2_4_1"}, {"id": "rp_2_5_0"}, {"id": "rp_2_6_0"}, {"id": "rp_3_0_0"}, {"id": "rp_3_0_1"}, {"id": "rp_3_1_0"}, {"id": "rp_3_2_0"}, {"id": "rp_3_3_0"}, {"id": "rp_3_4_0"}, {"id": "rp_3_4_1"}, {"id": "rp_3_5_0"}, {"id": "rp_3_6_0"}, {"id": "rp_4_0_0"}, {"id": "rp_4_0_1"}, {"id": "rp_4_1_0"}, {"id": "rp_4_2_0"}, {"id": "rp_4_3_0"}, {"id": "rp_4_4_0"}, {"id": "rp_4_4_1"}, {"id": "rp_4_5_0"}, {"id": "rp_4_6_0"}, {"id": "rp_5_0_0"}, {"id": "rp_5_0_1"}, {"id": "rp_5_1_0"}, {"id": "rp_5_2_0"}, {"id": "rp_5_3_0"}, {"id": "rp_5_4_0"}, {"id": "rp_5_4_1"}, {"id": "rp_5_5_0"}, {"id": "rp_5_6_0"}, {"id": "rp_6_0_0"}, {"id": "rp_6_0_1"}, {"id": "rp_6_1_0"}, {"id": "rp_6_2_0"}, {"id": "rp_6_3_0"}, {"id": "rp_6_4_0"}, {"id": "rp_6_4_1"}, {"id": "rp_6_5_0"}, {"id": "rp_6_6_0"}, {"id": "rp_7_0_0"}, {"id": "rp_7_0_1"}, {"id": "rp_7_1_0"}, {"id": "rp_7_2_0"}, {"id": "rp_7_3_0"}, {"id": "rp_7_4_0"}, {"id": "rp_7_4_1"}, {"id": "rp_7_5_0"}, {"id": "rp_7_6_0"}, {"id": "rp_8_0_0"}, {"id": "rp_8_0_1"}, {"id": "rp_8_1_0"}, {"id": "rp_8_2_0"}, {"id": "rp_8_3_0"}, {"id": "rp_8_4_0"}, {"id": "rp_8_4_1"}, {"id": "rp_8_5_0"}, {"id": "rp_8_6_0"}, {"id": "rp_9_0_0"}, {"id": "rp_9_0_1"}, {"id": "rp_9_1_0"}, {"id": "rp_9_2_0"}, {"id": "rp_9_3_0"}, {"id": "rp_9_4_0"}, {"id": "rp_9_4_1"}, {"id": "rp_9_5_0"}, {"id": "rp_9_6_0"}, {"id": "rp_10_0_0"}, {"id": "rp_10_0_1"}, {"id": "rp_10_1_0"}, {"id": "rp_10_2_0"}, {"id": "rp_10_3_0"}, {"id": "rp_10_4_0"}, {"id": "rp_10_4_1"}, {"id": "rp_10_5_0"}, {"id": "rp_10_6_0"}, {"id": "rp_11_0_0"}, {"id": "rp_11_0_1"}, {"id": "rp_11_1_0"}, {"id": "rp_11_2_0"}, {"id": "rp_11_3_0"}, {"id": "rp_11_4_0"}, {"id": "rp_11_4_1"}, {"id": "rp_11_5_0"}, {"id": "rp_11_6_0"}, {"id": "rp_12_0_0"}, {"id": "rp_12_0_1"}, {"id": "rp_12_1_0"}, {"id": "rp_12_2_0"}, {"id": "rp_12_3_0"}, {"id": "rp_12_4_0"}, {"id": "rp_12_4_1"}, {"id": "rp_12_5_0"}, {"id": "rp_12_6_0"}, {"id": "rp_13_0_0"}, {"id": "rp_13_0_1"}, {"id": "rp_13_1_0"}, {"id": "rp_13_2_0"}, {"id": "rp_13_3_0"}, {"id": "rp_13_4_0"}, {"id": "rp_13_4_1"}, {"id": "rp_13_5_0"}, {"id": "rp_13_6_0"}], ...[0, 1, 2].flatMap(t => [0, 1, 2, 3, 4].map(k => ({ id: `200_${t}_${k}` }))), { id: "19_0" }, { id: "19_1" }, { id: "19_2" }, { id: "19_3" }]) {
  if (s.id === 213) PIX[213] = PIX[20]; if (s.id === 401) PIX[401] = PIX["201_0"]; if (s.id === 402) PIX[402] = PIX["201_1"]; if (s.id === 403) PIX[403] = PIX["201_3"];
  if (s.id === 210) PIX[210] = PIX["201_1"]; if (s.id === 211) PIX[211] = PIX[203]; if (s.id === 212) PIX[212] = PIX[202];
  const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16; const c = cv.getContext("2d");
  (PIX[s.id] || []).forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { c.fillStyle = PIX_PAL[ch]; c.fillRect(x, y, 1, 1); } }));
  ICON_URL[s.id] = cv.toDataURL();
  // 지도용: 바깥에 반투명 흰 테두리 1칸 (18×18)
  const mv = document.createElement("canvas"); mv.width = 18; mv.height = 18; const m = mv.getContext("2d");
  const rows = PIX[s.id] || [], on = (x, y) => y >= 0 && y < 16 && x >= 0 && x < 16 && rows[y] && rows[y][x] !== ".";
  m.fillStyle = "rgba(255,255,255,0.72)";
  for (let y = -1; y <= 16; y++) for (let x = -1; x <= 16; x++) {
    if (on(x, y)) continue;
    let n = false; for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) { n = true; break; }
    if (n) m.fillRect(x + 1, y + 1, 1, 1);
  }
  m.drawImage(cv, 1, 1); mv._core = cv;   // 테두리 없는 원본 (선택 강조용)
  ICONS[s.id] = mv;
}
for (const s of SEARCH_STRUCTS) if (s.loot) { const src = s.iconOf || 14; ICONS[s.id] = ICONS[src]; ICON_URL[s.id] = ICON_URL[src]; }
ICON_URL[209] = ICON_URL[22]; ICONS[209] = ICONS[22];
{ const i = 320 + SUB_SEARCH.findIndex(it => it.f === "basement"); ICONS[i] = iglooIcon(1); ICON_URL[i] = ICON_URL["4_b"]; }   // 시드 찾기 "이글루 (지하실 있음)"도 같은 아이콘   // 관문이 이어지는 곳은 엔드 관문 아이콘
/* 25칸 아이콘 (너비 25 + 흰 테두리 = 27칸, 기본 크기에서 한 칸이 1px). 높이는 자유: 세로로 긴 것은 밑동을 좌표에 맞춤(_tall). 줄은 가운데 정렬, "_"는 뚫린 구멍 */
function icon25(key, rows, pal, tall) {
  const H = rows.length, N = Math.max(25, ...rows.map(r => r.length)), g = rows.map(r => { return (".".repeat((N - r.length) >> 1) + r).padEnd(N, "."); });
  const cv = document.createElement("canvas"); cv.width = N; cv.height = H; const c = cv.getContext("2d");
  g.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { c.fillStyle = pal[ch]; c.fillRect(x, y, 1, 1); } }));
  const mv = document.createElement("canvas"); mv.width = N + 2; mv.height = H + 2; const m = mv.getContext("2d");
  const on = (x, y) => y >= 0 && y < H && x >= 0 && x < N && g[y][x] !== ".";
  m.fillStyle = "rgba(255,255,255,0.72)";
  for (let y = -1; y <= H; y++) for (let x = -1; x <= N; x++) { if (on(x, y)) continue; let n = false; for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) { n = true; break; } if (n) m.fillRect(x + 1, y + 1, 1, 1); }
  m.drawImage(cv, 1, 1); mv._core = cv; mv._tall = !!tall; mv._wide = (N + 2) / 27; ICONS[key] = mv; ICON_URL[key] = cv.toDataURL();
}
/* 엔드 흑요석 기둥: 반지름(2~5)마다 굵기와 높이가 다름, 게임 비율. spc = 철 창살 */
{ const pal = {"0":"#1b1429","1":"#2c2142","2":"#453268","3":"#0f0b18","C":"#c98fd0","G":"#4a4a4e","I":"#6b6872","c":"#f6dcf3","g":"#6f6f73","i":"#a9a7b0","k":"#17181b","p":"#d6409f","q":"#ff9bd8"}, G = {"sp_2":["k","kck","kcqck","kcpqpCk","kcpCk","kCk","k","GgGgG","kkkkkkk","k22222k","k10003k","k10003k","k10113k","k10003k","k11103k","k10003k","k10003k","k11103k","k10003k","k11103k","k10003k","k11103k","k10003k","k12103k","k10003k","k11103k","k10003k","k12103k","k10003k","k10003k","kkkkkkk"],"sp_3":["k","kck","kcqck","kcpqpCk","kcpCk","kCk","k","GgGgG","kkkkkkkkk","k2222222k","k1000003k","k1110003k","k1000003k","k1110003k","k1000003k","k1000003k","k1110003k","k1000003k","k1001103k","k1000003k","k1001103k","k1000003k","k1011003k","k1000003k","k1210003k","k1000003k","k1000113k","k1000003k","k1000213k","k1000003k","k1021003k","k1000003k","k1011003k","k1000003k","k1110003k","k1000003k","k1000113k","k1000003k","k1210003k","k1000003k","k1000003k","kkkkkkkkk"],"sp_4":["k","kck","kcqck","kcpqpCk","kcpCk","kCk","k","GgGgG","kkkkkkkkkkk","k222222222k","k100000003k","k100000003k","k121000113k","k100000003k","k121000113k","k100000003k","k100011003k","k100000003k","k100021003k","k100000003k","k111001103k","k100000003k","k111001103k","k100000003k","k100000113k","k101100003k","k100000113k","k100000003k","k102100213k","k100000003k","k100000003k","k100021003k","k100000003k","k102100113k","k100000003k","k101100113k","k100000003k","k100011003k","k100000003k","k121000213k","k100000003k","k102100113k","k100000003k","k100110003k","k100000003k","k100001103k","k111000003k","k100000003k","k111001103k","k100000003k","k100000003k","kkkkkkkkkkk"],"sp_5":["k","kck","kcqck","kcpqpCk","kcpCk","kCk","k","GgGgG","kkkkkkkkkkkkk","k22222222222k","k10000000003k","k10021000003k","k10000001103k","k12100000003k","k10000000113k","k10001100003k","k10000000113k","k10000000003k","k10110011003k","k10000000003k","k11100000003k","k10000210003k","k11100000003k","k10000000003k","k10000001103k","k10110000003k","k10000000113k","k12100000003k","k10000001103k","k10000000003k","k12100001103k","k10000000003k","k10001100213k","k10000000003k","k11100210003k","k10000000003k","k10000000113k","k10110000003k","k10000000213k","k10000000003k","k10021000003k","k10000002103k","k12100000003k","k10000000003k","k11100001103k","k10000000003k","k11100000003k","k10000000113k","k10000000003k","k10110001103k","k10000000003k","k10011000213k","k10000000003k","k11100000213k","k10000000003k","k10011000003k","k10000000113k","k10000000003k","kkkkkkkkkkkkk"],"spc_2":["kkkkkkkkkkk","kiiiiiiiiik","ki.i.k.i.ik","ki.ikcki.ik","ki.icpci.ik","kikipqpikik","ki.icpCi.ik","ki.ikCki.ik","ki.i.k.i.ik","kIIIIIIIIIk","kkkkkkkkk","k2222222k","k1000003k","k1210003k","k1000003k","k1110003k","k1000003k","k1001103k","k1000003k","k1110003k","k1000003k","k1011003k","k1000003k","k1001103k","k1000003k","k1011003k","k1000003k","k1000003k","k1210003k","k1000003k","k1000003k","kkkkkkkkk"]};
  for (const k in G) icon25(k, G[k], pal, true); }
{ icon25("isle", ["........k.......k........",".......kpk.....kpk.......","......kpqpk...kpqpk......",".......kpk.....kpk.......","......kkkkk...kkkkk......","......kʿʿʿk...kʿʿʿk......","..k...kˀʿʿk...kˀʿʿk...k..",".kpk..kʿʿʿk...kʿʿʿk..kpk.","kpqpk.kʿʿˀk...kʿʿˀk.kpqpk",".kpk..kʿʿʿk...kʿʿʿk..kpk.","kkkkk.kʿˀʿk...kʿˀʿk.kkkkk","kʿʿʿk.kʿʿʿk.k.kʿʿʿk.kʿʿʿk","kˀʿʿk.kʿʿʿk.ɦ.kʿʿʿk.kˀʿʿk","kʿʿʿk.kkkkk.ɦ.kkkkk.kʿʿʿk","kʿʿˀk....kkkɦkkk....kʿʿˀk","kʿʿʿk..kkɦɦɦɦɦɦɦkk..kʿʿʿk","kʿˀʿk.kɦɦgTgɦgGgɦɦk.kʿˀʿk","kʿʿʿkkɦɦTgggɦggwgɦɦkkʿʿʿk","kˀʿʿkkɦɦggGgggTgGɦɦkkˀʿʿk","kʿʿʿkkEɦɦgggTgggɦɦEkkʿʿʿk","kʿʿʿk.kEEɦɦɦɦɦɦɦEEk.kʿʿʿk","kkkkk..kkEEEEEEEkk..kkkkk",".........kkkkkkk.........",".........................","........................."], {"E":"#47474b","G":"#17595f","T":"#4fd6c6","g":"#041113","k":"#17181b","p":"#e055b0","q":"#ffd3f0","w":"#d8fff8","ɦ":"#5c5c5c","ʿ":"#15101f","ˀ":"#2a1f3d"}); ICON_URL[207] = ICON_URL.isle; ICONS[207] = ICONS.isle; }   // 엔드 중앙 섬: 축소했을 때와 버튼에 쓰는 묶음 아이콘
/* 동굴 입구: 땅을 세로로 자른 모양. 열쇠 200_{입구}{동공}{입구 물}{동공 물}_{타입}, 크기 0작음 1중간 2큼 */
function caveRows(e, c, we, wc, k) {
  const EW = [3, 7, 15], CW = [9, 15, 21], CH = [5, 9, 14], TOP = 8, w = CW[c], h = CH[c], lim = [99, 5, 3, 2, 1];
  const T = [null, ["ˠ", "ˡ"], ["ˣ", "ˢ"], ["D", "E"], ["U", "V"], ["I", "J"]][k];
  const g = Array.from({ length: 25 }, () => Array(25).fill(".")), hole = new Map(), has = (x, y) => hole.has(y * 25 + x);
  for (let y = 0; y < 25; y++) { const cut = y < 5 ? [5, 3, 2, 1, 1][y] : 0; for (let x = cut; x < 25 - cut; x++) g[y][x] = y === 0 || y === 24 || x === cut || x === 24 - cut || (y < 5 && (x < lim[y] || x > 24 - lim[y])) ? "k" : y === 1 && x % 2 ? "ϓ" : y <= 2 ? "ϒ" : y <= 4 ? "ϔ" : (x * 5 + y * 7) % 17 ? "ϣ" : "Ϥ"; }
  const w0 = EW[e], w1 = Math.min(EW[e], w - 4);
  for (let y = 0; y < TOP; y++) { const t = (w0 + (w1 - w0) * y / (TOP - 1)) / 2 - .5, f = Math.floor(t), r = t - f > .5 || (t - f === .5 && f % 2) ? f + 1 : f; for (let x = 12 - r; x <= 12 + r; x++) hole.set(y * 25 + x, "s"); }
  for (let j = 0; j < h; j++) { const d = Math.min(j, h - 1 - j), cut = c < 2 ? [2, 1, 0][Math.min(d, 2)] : [4, 2, 1, 1, 0][Math.min(d, 4)]; for (let x = 12 - (w >> 1) + cut; x < 13 + (w >> 1) - cut; x++) hole.set((TOP + j) * 25 + x, "c"); }
  const lvl = TOP + Math.floor(h * 2 / 5);
  for (const [q, p] of hole) { const x = q % 25, y = q / 25 | 0; g[y][x] = y === 0 ? "." : p === "s" ? (we ? (y === 1 ? "w" : "W") : "x") : wc && (we || y >= lvl) ? (!we && y === lvl ? "w" : "W") : we && !wc && y === TOP + h - 1 ? "W" : "x"; }
  if (!k) return g.map(r => r.join(""));
  const [a, b] = T, C = [...hole].filter(v => v[1] === "c").map(v => [v[0] % 25, v[0] / 25 | 0]), top = {}, bot = {}, n = [1, 3, 5][c];
  for (const [x, y] of C) { top[x] = Math.min(top[x] ?? 99, y); bot[x] = Math.max(bot[x] ?? 0, y);
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (!has(X, Y) && X > 0 && X < 24 && Y > 4 && Y < 24) g[Y][X] = (k === 3 || (X + Y) % 4) ? a : b; } }
  const mod = (v, m) => ((v % m) + m) % m;
  for (const s in top) { const x = +s, i = x - 12, t = top[x], u = bot[x]; let L = 0;
    if (!has(x, t - 1)) { L = k === 1 ? (mod(i, 4) === 2 ? n : mod(i, 2) ? Math.max(0, n - 2) : 0) : k === 2 ? (mod(i, 3) ? 0 : n) : k === 5 ? (mod(i, 3) ? 0 : Math.max(1, n - 1)) : k === 4 ? (mod(i, 4) ? 0 : Math.max(1, n >> 1)) : 0;
      for (let j = 0; j < L; j++) g[t + j][x] = k === 2 && j === L - 1 ? "O" : a; }
    L = k === 1 ? (mod(i, 4) ? 0 : Math.max(1, n - 1)) : k === 4 ? (mod(i, 4) === 2 ? Math.max(1, n - 1) : mod(i, 2)) : k === 5 ? +(mod(i, 5) === 2) : 0;
    for (let j = 0; j < L; j++) g[u - j][x] = a;
    if (k === 3 && [-9, -7, -3, 0, 2, 6, 9].includes(i)) g[u + 1][x] = b;
    if (k === 3 && [-8, -4, 3, 8].includes(i) && c) g[t - 1][x] = has(x, t - 1) ? "x" : b; }
  return g.map(r => r.join(""));
}
const CAVE_PAL = Object.assign(Object.fromEntries([..."kxϓϒϔϣϤˠˡˢˣ"].map(c => [c, PIX_PAL[c]])), { w: "#6f9cf2", W: "#2f62d8", D: "#0d3b45", E: "#29dfeb", U: "#e3cf3f", V: "#b39a24", I: "#b9defa", J: "#8dbdf0", O: "#f3a02c" });
/* 동굴 입구 flag: 깊이 8비트, 칸 수(4×4칸) <<8 12비트, 타입 <<20 3비트, 동공 크기 <<23 2비트, 입구 잠김 <<25, 동공 물 <<26, 동공을 계산했는지 <<27.
 * 동공 값이 없는 버전은 예전 16칸 아이콘(얼음 그림이 없어서 일반 동굴로) */
/* 버려진 야영지 아이콘: 천막 그림 하나에 기둥(P) 색만 나무 종류대로 바꿔 씀. 순서는 BED_CAMP와 같고, 나무가 둘인 곳은 시작 천막 번호로 정함(1,3~6번 천막은 앞의 나무. 목록 순서가 자바는 1,2,…,10, 베드락은 1,10,2,…,9) */
const CAMP_ROWS = [".........................",".........................",".........................",".........................","............k............","...........kwk...........","..........kwwwk..........",".........kwwwIwk.........","........kwwwfIIwk........",".......kwwwxfxIIwk.......","......kwwwxxfxxIIwk......",".....kwwwxxfffxxIIwk.....","....kwwwPxfcCcfxPIIwk....","...kwwwPPxfCCCfxPPIIwk...","..kwwwPPPxfcCcfxPPPIIwk..",".kwwwxPPPxxfffxxPPPxIIwk.","kwwwxxPPPxxxxxxxPPPxxIIwk","kwwwxxPPPxxxxxxxPPPxxIIwk","kwwwxxPPPxxxxxxxPPPxxIIwk","kwwwxxPPPxxxxxxxPPPxxIIwk","kkkkkkkkkkkkkkkkkkkkkkkkk",".........................",".........................",".........................","........................."], CAMP_PAL = {"k":"#17181b","w":"#f4f4f4","I":"#b3c9d6","x":"#0d0d12","f":"#4f9a80","c":"#8fe0b0","C":"#e6ffe2"}, CAMP_WOOD = {"oak":"#a2824e","birch":"#c0af79","spruce":"#725430","jungle":"#a07350","bamboo":"#c1ad50","cherry":"#e2b2ac","acacia":"#a85a32","pale_oak":"#e3d9d8","poplar":"#958a7d"};
const CAMP_USE = ["bamboo", "birch", "cherry", "poplar", "oak birch", "oak birch", "oak birch", "birch", "spruce", "spruce", "pale_oak", "acacia", "spruce", "jungle", "oak", "spruce", "oak spruce", "oak"].map(v => v.split(" "));
const campMs = () => hoverPC.matches ? 10 : 4;
const campWoods = new Map(), CAMP_BUDGET = { t: 0, used: 0 };
function campWood(x, z) {   // 아직 모르면 null
  const k = [MCV, ED, mapState.lo, mapState.hi, x, z].join(); let w = campWoods.get(k); if (w) return w;
  if (moving()) return null;
  const t0 = performance.now(); if (t0 - CAMP_BUDGET.t > 60) { CAMP_BUDGET.t = t0; CAMP_BUDGET.used = 0; }
  if (CAMP_BUDGET.used > campMs()) { scheduleDraw(); return null; }   // 한 번에 약 10ms(휴대폰은 4ms)까지만 계산하고 나머지는 다음 그리기에
  const u = CAMP_USE[campType(x, z)]; if (!u) return null;
  w = u[0];
  if (u[1]) { const r = new JRandom(0n); r.setLargeFeatureSeed(BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0)), x >> 4, z >> 4); r.nextInt(4); w = u[(ED ? [0, 3, 4, 5, 6] : [0, 2, 3, 4, 5]).includes(r.nextInt(10)) ? 0 : 1]; }
  if (campWoods.size > 20000) campWoods.clear(); campWoods.set(k, w); CAMP_BUDGET.used += performance.now() - t0; return w;
}
// 야영지에 실제로 있는 것: 1 숨겨진 녹슨 구리 상자, 2 녹슨 구리 랜턴. 조립 자료(jigsaw)로 시작 천막과 야영지 터를 이어 보고 찾음. 자료를 받기 전에는 0
const CAMP_LANTERN = new Set("campsite_default_special_1 campsite_default_special_15 tent_bamboo_jungle_4 tent_bamboo_jungle_8 tent_cherry_grove_7 tent_dappled_forest_4 tent_dappled_forest_8 tent_flower_forest_4 tent_forest_4 tent_meadow_1 tent_meadow_4 tent_meadow_5 tent_old_growth_birch_forest_8 tent_old_growth_spruce_taiga_4 tent_pale_garden_4 tent_savanna_1 tent_savanna_8 tent_snowy_taiga_4 tent_snowy_taiga_8 tent_sparse_jungle_4 tent_sparse_jungle_8 tent_windswept_forest_8 tent_wooded_badlands_4".split(" "));
const campJig = {}, campCop = new Map();
function campHas(x, z) {
  const f = jigFile(26); if (!f) return 0;
  if (!(f in campJig)) { campJig[f] = null; jigsawData(f).then(d => { campJig[f] = d; scheduleDraw(); }).catch(() => {}); }
  const D = campJig[f], t = D ? campType(x, z) : -1; if (t < 0) return 0;
  const k = [MCV, ED, mapState.lo, mapState.hi, x, z].join(); let v = campCop.get(k); if (v !== undefined) return v;
  if (moving()) return 0;
  const t0 = performance.now(); if (CAMP_BUDGET.used > campMs() && t0 - CAMP_BUDGET.t <= 60) { scheduleDraw(); return 0; }
  const seed = BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0));
  const P = D.asm(seed, x >> 4, z >> 4, { startPool: "abandoned_camp/tent/" + BED_CAMP[t], y: 0, heightFn: () => 70, projectStart: true, maxDepth: 2, maxDist: 80, hack: true }) || [];
  v = 0;
  for (const p of P) { const n = p.el && p.el.l, q = D.d.T[n]; if (!q) continue; if (q.c && q.c.some(c => c[3] === "chests/abandoned_camp_secret_chest")) v |= 1; if (CAMP_LANTERN.has(n.split("/").pop())) v |= 2; }
  if (campCop.size > 20000) campCop.clear(); campCop.set(k, v); CAMP_BUDGET.used += performance.now() - t0; return v;
}
const CAMP_ROWS_C = [".............................", ".............................", ".............................", ".............................", "..............k..............", ".............kwk.............", "............kwwwk............", "...........kwwwIwk...........", "..........kwwwfIIwk..........", ".........kwwwxfxIIwk.........", "........kwwwxxfxxIIwk........", ".......kwwwxxfffxxIIwk.......", "......kwwwPxfcCcfxPIIwk......", ".....kwwwPPxfCCCfxPPIIwk.....", "....kwwwPPPxfcCcfxPPPIIwk....", "...kwwwxPPPxxfffxxPPPxIIwk...", "..kwwwxxPPPxxxxxxxPPPxkkkkkkk", "..kwwwxxPPPxxxxxxxPPPxkhhhhhk", "..kwwwxxPPPxxxxxxxPPPxkoooook", "..kwwwxxPPPxxxxxxxPPPxkkkHkkk", "..kkkkkkkkkkkkkkkkkkkkkoooook", "......................kdddddk", "......................kkkkkkk", ".............................", "............................."];   // 상자가 있는 야영지: 천막은 그대로 두고 오른쪽 아래에 7칸 상자를 얹음. 25칸 밖으로 나가서 양옆을 2칸씩 넓힌 29칸 (사용자 확정)
function campIcon(x, z) {
  const w = campWood(x, z) || "oak", h = campHas(x, z), key = "camp_" + w + "_" + h;
  if (!ICONS[key]) {
    let r = h & 1 ? CAMP_ROWS_C : CAMP_ROWS; if (!(h & 2)) r = r.map(v => v.replace(/[fcC]/g, "x"));   // 랜턴이 없으면 그 자리를 비움
    icon25(key, r, { ...CAMP_PAL, P: CAMP_WOOD[w], h: "#7fd0ae", o: "#52a284", d: "#3b7a63", H: "#d6f8e6" });
  }
  return ICONS[key];
}
/* 난파선 아이콘 20종. 번호: 0 돛대, 1~3 뒤집힘(전체·앞·뒤), 4~6 옆으로 누움, 7~9 똑바로, +10 낡음. "_"는 구멍(뒤가 비침). 뒤집힌 배는 똑바로 선 배를 위아래로 뒤집어 씀 */
const SHIP_ROWS = ["............B............/............B............/............B............/.........BBBBBBB........./........B...B...B......../........B...B...B......../........B...B...B......../......BBBBB.B.BBBBB....../........B...B...B......../........B.BBBBB.Bkkkkkkk./kkk.....B...B...khhhhhhhk/khhkk...B...B...kfffffFFk/.kkhhkk.B...B...kfwwfwwFk/...kkhhkk...B..kkfwwfwwFk/.....kkhhkkkB.khhfwwfwwFk/....kkffhhhhkkhhfffffffFk/....kffffffhhhhffffffffFk/....kfffffffffffffffffFFk/.....kbbbbbbbbbbbbbbbbFk./.....kffDDffDDffDDffffFkk/......kfDDffDDffDDfffFkFk/......kfffffffffffffFFkFk/.......kFfffffffffffFFkFk/........kFFFFFFFFFFFFkkFk/.........kkkkkkkkkkkkk.kk",0,0,0,"........................./........................./........................./........................./........................./........................./.............kkkkkkk...../..........kFFFFFFFFk...../........kbbFbbbbbbFbk..../.......kffffffffffffk.kkk/.....kbbbFbbbbbbFbbbkkkbk/kkkkkkFFFFFFFFFFFFFFhDhhk/khhhhhBBBBBBBBBBBBBBhDhhk/kkkkkkFFFFFFFFFFFFFFhDhhk/.....kbbbbbbFbbbbbbFkkkbk/.......kffffffffffffk.kkk/........kbFbbbbbbFbbk..../..........kFFFFFFFFk...../.............kkkkkkk...../........................./........................./........................./........................./........................./.........................","........................./........................./........................./........................./............kkkkkkk....../..........kFFFFFFFFDk..../.........kffffffffDk...../.......kffffffffnk......./......kbbbbFbbbbbbDk...../.....kffffffffffffffDk.../.....kbbbFbbbbbbFnk....../kkkkkkFFFFFFFFFFDk......./khhhhhBBBBBBBBBBBBBnk..../kkkkkkFFFFFFFFFFFFDk...../.....kbbbbbbFbbbbnk....../.....kfffffffffffffDk..../......kbbbFbbbbbDk......./.......kffffffffffnk...../.........kfffffffffDk..../..........kFFFFFFDk....../............kkkkkkkk...../........................./........................./........................./.........................","........................./........................./........................./........................./.....kkkkkkkkkkkkkk....../...kDFFFFFFFFFFFFFk....../....kDfffffffffffffk...../......knfffffffffffk...../....kDbbbbbFbbbbbbFk...../..kDfffffffffffffffk.kkkk/.....knbbFbbbbbbFbbkkkbbk/......kDFFFFFFFFFFFhDhhhk/...knBBBBBBBBBBBBBBhDhhhk/....kDFFFFFFFFFFFFFhDhhhk/.....knbbbbbFbbbbbbkkkbbk/...kDffffffffffffffk.kkkk/......kDbbFbbbbbbFbk...../....knfffffffffffffk...../...kDffffffffffffffk...../.....kDFFFFFFFFFFFk....../....kkkkkkkkkkkkkkk....../........................./........................./........................./.........................","........................./........................./........................./........................./........................./.................kkkkkkk./kkk.............khhhhhhhk/khhkk...........kfffffFFk/.kkhhkk.........kfwwfwwFk/...kkhhkk......kkfwwfwwFk/.....kkhhkkk..khhfwwfwwFk/....kkffhhhhkkhhfffffffFk/....kffffffhhhhffffffffFk/....kfffffffffffffffffFFk/.....kbbbbbbbbbbbbbbbbFk./.....kffDDffDDffDDffffFkk/......kfDDffDDffDDfffFkFk/......kfffffffffffffFFkFk/.......kFfffffffffffFFkFk/........kFFFFFFFFFFFFkkFk/.........kkkkkkkkkkkkk.kk/........................./........................./........................./.........................","........................./........................./........................./........................./kkk....................../khhkk..................../.khhhkk................../..kkhhhkk................/....kkhhhkk............../....kkfhhhhkkkkk........./....kffffhhhhhhhkkkkk..../....kffffffffhhhhhhhkkk../....kffffffffffffffDnnnk./.....kfffffffffffffDkkk../.....kbbbbbbbbbbbbbDk..../.....kbbbbbbbbbbbbbDDk.../......kffDDDffDDDffDDkkk./......kffDDDffDDDfffDnnnk/.......kffffffffffffDkkk./........kffffffffffDDk.../.........kFFFFFFFFFFnnk../..........kkkkkkkkkkkk.../........................./........................./.........................","........................./........................./........................./..........kkkkkkkkkkkk.../.........khhhhhhhhhhhhk../.........kkffffffffffkk../..........kffffffffffFk../..........kfkkkkfkkkkFk../..........kfkwwkfkwwkFk../........kkkfkwwkfkwwkFk../......kkhhhfkwwkfkwwkFk../.....khhffffkkkkfkkkkFk../.....kffffffffffffffFFk../.kkk.kfffffffffffffffFk../knnnkkbbbbbbbbbbbbbbbFk../.kkkkDbbbbbbbbbbbbbbbFkkk/....kDDffDDDffDDDffffFkFk/...kkDfffDDDffDDDffffFkFk/.kknnkffffffffffffffFFkFk/knnnkkffffffffffffffFFkFk/.kkk.kFFFFFFFFFFFFFFFFkFk/......kkkkkkkkkkkkkkkkkFk/.......................kk/........................./.........................","........................./........................./............B............/.........BBBB............/........B...B............/........B...B............/........B...B...B......../......BBBBB.B.BBBBB....../........B...B...B......../........B.BBBBB.Bkkk...../kkk.....B...B...khhkk..../khhkk...B...B...kfffkk.../.kkhhkk.B...B...kfwwfwwk./...kkhhkk...B..kkfwwfwwkk/.....kkhhkkkB.khhfwwfwwFk/....kkfDDhDhkkhhfffffffFk/....kfD__D_DhhhffffffffFk/....kfD_____DfffffffffFFk/.....kbD____DbbbbbbbbbFk./.....kfD_D__DDffDDffffFkk/......kfDDDDDDfD__DffFkFk/......kfffffffD___DfFFkFk/.......kFfffffD_DDffFFkFk/........kFFFFFFDFFFFFkkFk/.........kkkkkkkkkkkkk.kk",0,0,0,"........................./........................./........................./........................./........................./........................./.............kkkkkkk...../..........kDDFDFFFFk...../........kbD__D_DbbFbk..../.......kffD_____Dfffk.kkk/.....kbbbFbD____Dbbbkkkbk/kkkkkkFFFFFD_D__DFFFhDhhk/khhhhhBBBBBBDBDDBBBBhDhhk/kkkkkkFFFFDDFFFFFFFFhDhhk/.....kbbbD__DbbbbbbFkkkbk/.......kD___Dfffffffk.kkk/........k_kkkkbbbFbbk..../.............kFFFFFk...../.............kkkkkkk...../........................./........................./........................./........................./........................./.........................","........................./........................./........................./........................./............k....kk....../..........kFk....kFDk..../.........kffkkkkkkDk...../.......kffDDffffnk......./......kbbD__DbbbbbDk...../.....kffD___DfffffffDk.../.....kbbD_DDbbbbFnk....../kkkkkkFFFDFFFFFFDk......./khhhhhBBBBDDBDBBBBBnk..../kkkkkkFFFD__D_DFFFDk...../.....kbbbD_____Dbnk....../.....kffffD____DfffDk..../......kbbbD_D__DDk......./.......kfffDfDDfffnk...../.........kfffffffffDk..../..........kFFFFFFDk....../............kkkkkkkk...../........................./........................./........................./.........................","........................./........................./........................./........................./.....kkkkkkkkkkk........./...kDFFFFFFFFFFk........./....kDffffDDfffkkk......./......knfD__Dffffkkk...../....kDbbD___DbbbbbFk...../..kDffffD_DDfffffffk.kkkk/.....knbbDbbbbbbFbbkkkbbk/......kDFFFFFFFFFFFhDhhhk/...knBBBBDDBDBBBBBBhDhhhk/....kDFFD__D_DFFFFFhDhhhk/.....knbD_____Dbbbbkkkbbk/...kDffffD____Dffffk.kkkk/......kDbD_D__DbbFbk...../....knffffDfDDfffffk...../...kDffffffffffffffk...../.....kDFFFFFFFFFFFk....../....kkkkkkkkkkkkkkk....../........................./........................./........................./.........................","........................./........................./........................./........................./........................./.................kkk...../kkk.............khhkk..../khhkk...........kfffkk.../.kkhhkk.........kfwwfwwk./...kkhhkk......kkfwwfwwkk/.....kkhhkkk..khhfwwfwwFk/....kkfDDhDhkkhhfffffffFk/....kfD__D_DhhhffffffffFk/....kfD_____DfffffffffFFk/.....kbD____DbbbbbbbbbFk./.....kfD_D__DDffDDffffFkk/......kfDDDDDDfD__DffFkFk/......kfffffffD___DfFFkFk/.......kFfffffD_DDffFFkFk/........kFFFFFFDFFFFFkkFk/.........kkkkkkkkkkkkk.kk/........................./........................./........................./.........................","........................./........................./........................./........................./kkk....................../khhkk..................../.khhhkk................../..kkhhhkk................/....kkhhhkk............../....kkfhhhhkk............/....kffffhhhk....kkkk..../....kffDDfDfkk..kkhhkkk../....kfD__D_DfkkkkffDnnnk./.....kD_____DffffffDkkk../.....kbD____DbbbbbbDk..../.....kbD_D__DbbbbbbDDk.../......kfDDDDffDDDffDDkkk./......kffDDDffD__DffDnnnk/.......kfffffD___DffDkkk./........kffffD_DDffDDk.../.........kFFFFDFFFFFnnk../..........kkkkkkkkkkkk.../........................./........................./.........................","........................./........................./........................./.............kkkkkkkkk.../.............khhhhhhhhk../............kkfffffffkk../..........kkkffffffffFk../..........kfkkkkfkkkkFk../..........kfkwwkfkwwkFk../........kkkfkwwkfkwwkFk../......kkhhhfkwwkfkwwkFk../.....khhffffkkkkfkkkkFk../.....kffffffffffffffFFk../.kkk.kfDDfDffffffffffFk../knnnkkD__D_DbbbbbbbbbFk../.kkkkDD_____DbbbbbbbbFkkk/....kDDD____DfDDDDDffFkFk/...kkDfD_D__DfDDD__DfFkFk/.kknnkffDfDDfffD___DFFkFk/knnnkkfffffffffD_DDfFFkFk/.kkk.kFFFFFFFFFFDFFFFFkFk/......kkkkkkkkkkkkkkkkkFk/.......................kk/........................./........................."], SHIP_PAL = {"B":"#3d2412","D":"#2a1a10","F":"#5a3419","b":"#b3753f","f":"#8a5630","h":"#d09a5b","k":"#17181b","n":"#e2b877","w":"#ffd95e"};
function shipIcon(flag) {
  const n = flag & 31, k = n % 10, key = "ship_" + n; if (n > 19) return ICONS[7];
  if (!ICONS[key]) { const r = SHIP_ROWS[k >= 1 && k <= 3 ? n + 6 : n].split("/"); icon25(key, k >= 1 && k <= 3 ? r.reverse() : r, SHIP_PAL); }
  return ICONS[key];
}
/* 화석 아이콘: 그림 8개(척추 1~4번은 위에서, 해골 1~4번은 앞에서 본 게임 속 모양)에 박힌 광석(a, b) 색만 석탄·다이아몬드로 바꿔 씀 */
const FOSSIL_ROWS = ["...........kkk.........../.........kkLLMkk........./........kLLLLLLLk......../........kMMMMMMMk......../.........kkLLMkk........./.........kkLLMkk........./........kLLLLLLLk......../........kMMMMMMMk......../.........kkbaakk........./.........kkaaakk........./........kLLLLLLLk......../........kMMMMMMMk......../.........kkbaakk........./.........kkaaakk........./........kLLLLLLLk......../........kMMMMMMMk......../.........kkLLMkk........./.........kkLLMkk........./........kLLLLLbak......../........kMMMMMaak......../.........kkLLMkk........./.........kkLLMkk........./........kbaLLLLLk......../........kaaMMMMMk......../.........kkkkkkk.........","...........kkk.........../.........kkLLMkk........./.......kkLLLLLLLkk......./......kLLMMMMMMMLLk....../......kMMkkLLMkkMMk....../.......kkkkLLMkkkk......./.......kkLLLLLLLkk......./......kLLMMMMMMMLLk....../......kMMkkbaakkMMk....../.......kkkkaaakkkk......./.......kkLLLLLLLkk......./......kbaMMMMMMMLLk....../......kaakkLLMkkMMk....../.......kkkkLLMkkkk......./.......kkLLLLLLLkk......./......kLLMMMMMMMbak....../......kMMkkLLMkkaak....../.......kkkkLLMkkkk......./.......kkbaLLLLLkk......./......kLLaaMMMMMLLk....../......kMMkkLLMkkMMk....../.......kkkkLLMkkkk......./.......kkLLLLLbakk......./......kLLMMMMMaaLLk....../......kMMkkkkkkkMMk......","...........kkk.........../......kkkkkLLMkkkkk....../....kkLLLbaLLLLLLLLkk..../...kLLMMMaaMMMMMMMMLLk.../...kMMkkkkkLLMkkkkkMMk.../....kkkkkkkLLMkkkkkkk..../....kkbaaLLLLLLLLLLkk..../...kLLaaaMMMMMMMMMMLLk.../...kMMkkkkkLLMkkkkkMMk.../....kkkkkkkLLMkkkkkkk..../....kkLLLLLLLLLLLLLkk..../...kLLMMMMMMMMMMMMMLLk.../...kMMkkkkkLLMkkkkkMMk.../....kkkkkkkLLMkkkkkkk..../....kkLLLLLLLLLLLLLkk..../...kbaMMMMMMMMMMMMMLLk.../...kaakkkkkLLMkkkkkMMk.../....kkkkkkkLLMkkkkkkk..../....kkLLLLLLLLLLbaakk..../...kLLMMMMMMMMMMaaaLLk.../...kMMkkkkkbaakkkkkMMk.../....kkkkkkkaaakkkkkkk..../....kkLLLLLLLLLLLLLkk..../...kLLMMMMMMMMMMMMMbak.../...kMMkkkkkkkkkkkkkaak...","...........kkk.........../...kkkkkkkkLLMkkkkkkkk.../.kkLLLbaaLLLLLLLLLLLLLkk./kLLMMMaaaMMMMMMMMMMMMMLLk/kMMkkkkkkkkbaakkkkkkkkMMk/.kkkkkkkkkkaaakkkkkkkkkk./.kkLLLLLLLLLLLLLLLLLLLkk./kLLMMMMMMMMMMMMMMMMMMMLLk/kMMkkkkkkkkbaakkkkkkkkMMk/.kkkkkkkkkkaaakkkkkkkkkk./.kkLLLLLLLLLLLLLLLLbaLkk./kLLMMMMMMMMMMMMMMMMaaMLLk/kMMkkkkkkkkLLMkkkkkkkkMMk/.kkkkkkkkkkLLMkkkkkkkkkk./.kkLLLLLLLLLLLLLLLLLLLkk./kbaaMMMMMMMMMMMMMMMMMMLLk/kaakkkkkkkkLLMkkkkkkkkMMk/.kkkkkkkkkkLLMkkkkkkkkkk./.kkLLLLLLLLLLLbaLLLLLLkk./kLLMMMMMMMMMMMaaMMMMMMLLk/kMMkkkkkkkkLLMkkkkkkkkMMk/.kkkkkkkkkkLLMkkkkkkkkkk./.kkLLLLLLLLLLLLLLLLLLLkk./kLLMMMMMMMMMMMMMMMMMMbaak/kMMkkkkkkkkkkkkkkkkkkkaak","........................./........................./........................./........................./......kkkkkkkkkkkk......./.....kMMMMMMbaaMMMk....../.....kMMMMMMaaaMMMk....../...kkkMMMMMMabaMMMkkk..../..kMMMkkkLLLLLLkkkMMMk.../..kMMMkkkLLLLLLkkkMMMk.../..kMMMkkkLLLLLLkkkMMMk.../..kbaaLLLLLLLLLLLLMMMk.../..kaaaLLLLLLLLLLLLMMMk.../..kabaLLLLLLLLLLLLMMMk.../..kMMMLLLkkkkkkLLLbaak.../..kMMMLLLkkkkkkLLLaaak.../..kMMMLLLkkkkkkLLLabak.../...kkkbaaMMMMMMMMMkkk..../.....kaaaMMMMMMMMMk....../.....kabaMMMMMMMMMk....../......kkkkkkkkkkkk......./........................./........................./........................./.........................","........................./........................./........................./........................./.....kkkkkkkkkkkkkkk...../....kMMMLLLbaaLLLMMMk..../....kMMMLLLaaaLLLMMMk..../..kkkMMMLLLabaLLLMMMkkk../.kbaaLLLkkkLLLkkkLLLMMMk./.kaaaLLLkkkLLLkkkLLLMMMk./.kabaLLLkkkLLLkkkLLLMMMk./.kMMMLLLLLLLLLLLLLLLMMMk./.kMMMLLLLLLLLLLLLLLLMMMk./.kMMMLLLLLLLLLLLLLLLMMMk./.kMMMLLLkkkkkkkkkbaaMMMk./.kMMMLLLkkkkkkkkkaaaMMMk./.kMMMLLLkkkkkkkkkabaMMMk./..kkkMMMbaaMMMMMMMMMkkk../....kMMMaaaMMMMMMMMMk..../....kMMMabaMMMMMMMMMk..../.....kkkkkkkkkkkkkkk...../........................./........................./........................./.........................","........................./........................./........................./........................./........................./.....kkkkkkkkkkkkkkk...../....kLLLLLLbaaLLLLLLk..../....kLLLLLLaaaLLLLLLk..../....kLLLLLLabaLLLLLLk..../....kLLLkkkLLLkkkLLLk..../....kLLLkkkLLLkkkLLLk..../....kLLLkkkLLLkkkLLLk..../....kbaaLLLLLLLLLLLLk..../....kaaaLLLLLLLLLLLLk..../....kabaLLLLLLLLLLLLk..../....kLLLMMMMMMbaaLLLk..../....kLLLMMMMMMaaaLLLk..../....kLLLMMMMMMabaLLLk..../.....kkkkkkkkkkkkkkk...../........................./........................./........................./........................./........................./.........................","........................./........................./........................./........................./........................./......kkkkkkkkkkkk......./.....kbaaLLLLLLLLLk....../.....kaaaLLLLLLLLLk....../.....kabaLLLLLLLLLk....../.....kLLLkkkkkkLLLk....../.....kLLLkkkkkkLLLk....../.....kLLLkkkkkkLLLk....../.....kLLLLLLLLLbaak....../.....kLLLLLLLLLaaak....../.....kLLLLLLLLLabak....../.....kLLLbaaMMMLLLk....../.....kLLLaaaMMMLLLk....../.....kLLLabaMMMLLLk....../......kkkkkkkkkkkk......./........................./........................./........................./........................./........................./........................."], FOSSIL_PAL = { k: "#17181b", L: "#efe6cf", M: "#a99a78" }, FOSSIL_ORE = [["#7b7d84","#1f1f23"],["#19b9b4","#8ff7ee"]];
function fossilIcon(flag) {
  const n = flag & 15, key = "fossil_" + n, o = FOSSIL_ORE[n >> 3];
  if (!ICONS[key]) icon25(key, FOSSIL_ROWS[n & 7].split("/"), { ...FOSSIL_PAL, a: o[0], b: o[1] });
  return ICONS[key];
}
/* 바다 폐허 아이콘 4종: 게임 구조물을 밖에서 똑바로 본 모양. 번호 = 1 따뜻한 바다(사암) | 2 큰 것. 베드락은 크기를 몰라서 작은 그림 */
const RUIN_ROWS = [".kkk...kkkkkk...kkk./kaaak.kbbbbbbk.kaaak/kaaak.kbbbbbbk.kaaak/kaaakkkbbbbbbkkkaaak/kccabbbbbbbbbbbbacck/kccabbbbbbbbbbbbacck/kccabbbbbbbbbbbbacck/.kkkaaaaaaaaaaaakkk./...kcccccccccccck.../...kcccccccccccck.../...kcccccccccccck.../...kcccccccccccck.../...kcccccccccccckkk./...kccccccccccccdddk/...kccccccccccccdddk/.kkkccccccccccccdddk/keedccafffacccccdddk/keedccafffacccccdddk/keedccafffacccccdddk/kggefffffffffeggdeek/kggefffffffffeggdeek/kggefffffffffeggdeek/.kkkkkkkkkkkkkkkkkk.",".......kkkkkkkkk......./......khhhiiihhhk....../......khhhiiihhhk....../....kkkhhhiiihhhkkk..../...khhjlllmmmllljhhk.../...khhjlllmmmllljhhk.../...khhjlllmmmllljhhk.../...kiinmmmkkkmmmniik.../...kiinmmmkokmmmniik.../...kiinmmmkkkmmmniik.../...kiinmmmpqpmmmniik.../...kiinmmmpqpmmmniik.../.kkkiinmmmpqpmmmniikkk./krrrsssrrrrrrrrrrrrpqqk/krrrsssrrrrrrrrrrrrpqqk/krrrsssrrrrrrrrrrrrpqqk/.kkkkkkkkkkkkkkkkkkkkk.","...kkkkkkkkkkkk.........../..katcccccccctak........../.kkatcccccccctakk........./katcccabbbbaccctak......../katcccabbbbaccctak......../kcccabbkkkkbbaccck......../kcccabbkookbbaccck......../.kkcckkooookkcckk........./..kcckooooookcck........../..kcckooooookcck........../.kkcckokkkkokcckk........./katcckkbbbbkkcctak......../katcckkbbbbkkcctak.kk...../kcccabbbbbbbbaccckkttk..../kcccabbbbbbbbaccckkttkkkk./kcccabbbbbbbbacccttathhttk/kcccabbbbbbbbacccttathhttk/kcccabbbbbbbbaccchhttccttk/kcccabbbbbbbbaccchhttccttk/kcccabbbbbbbbffacccttccttk/kcccabbbbbbbbffacccttccttk/kgeffffffffffffffffeeffegk/kgeffffffffffffffffeeffegk/.kkkkkkkkkkkkkkkkkkkkkkkk.","...........kkkk.........../..........kjjjjk........../.......kkkkjjjjkkkk......./......kjuiiiiiiiiujk....../...kkkkjuiiiiiiiiujkkkk.../..kjuiiiiiiiiiiiiiiiiujk../..kjuiiiiiiiiiiiiiiiiujk../..kiiiiiiiikkkkiiiiiiiik../..kiiiiiiiikookiiiiiiiik../..kiivviikkooookkiivviik../..kiivviikooooookiivviik../..kiivviikooooookiivviik../.kkiivviikooooookiivviikk./kllnivvllkooooookllvviihhk/kllnivvllkooooookllvviihhk/kmmnivvmmkooooookmmvvinmmk/kmmnivvmmkkkkkkkkmmvvinmmk/kmmniinmmqwwwppqpmmqwwqmmk/kmmniinmmqwwwppqpmmqwwqmmk/krrrrrrrrrrrrrrrrrrrrrrrrk/krrrrrrrrrrrrrrrrrrrrrrrrk/.kkkkkkkkkkkkkkkkkkkkkkkk."], RUIN_PAL = {"k":"#17181b","a":"#7f7f7f","b":"#b0b0b0","c":"#999999","d":"#5f5a57","e":"#6d6764","f":"#8d8682","g":"#7c7672","h":"#a96f5c","i":"#e2d39c","j":"#955f4e","l":"#bd7f6a","m":"#f3e7b8","n":"#c9b780","o":"#1d3a7a","p":"#9c8b5c","q":"#b3a06c","r":"#d2c08a","s":"#d9641e","t":"#646464","u":"#7d4f41","v":"#a8976a","w":"#c4b27c"};
function ruinIcon(flag) {
  const n = flag & 3, key = "ruin_" + n;
  if (!ICONS[key]) icon25(key, RUIN_ROWS[n].split("/"), RUIN_PAL);
  return ICONS[key];
}
const caveCalc = flag => (flag >> 27) & 1;
function caveIcon(flag) {
  const e = caveTier(flag), k = Math.min(5, (flag >> 20) & 7);
  if (!caveCalc(flag)) return ICONS[`200_${e}_${k}`] || ICONS[`200_${e}_0`];
  const c = Math.min(2, (flag >> 23) & 3), a = (flag >> 25) & 1, b = (flag >> 26) & 1, key = `200c${e}${c}${a}${b}_${k}`;
  if (!ICONS[key]) icon25(key, caveRows(e, c, a, b, k), CAVE_PAL);
  return ICONS[key];
}
/* 아이콘 크기 설정값은 그림 25칸의 크기. 지도에는 테두리까지(27칸) 정수 픽셀로 그림 */
const ICON_DEF = 25, iconS = v => Math.round(v * 27 / 25);
/* 출구 차원문(ep 열림+드래곤 알, epc 틀만), 흑요석 발판, 엔드 관문(기존 몸통 도트 그대로, 빛기둥만 길게: 고치지 말 것). 관문 버튼 그림은 기존 16칸 그대로 */
{ const pal = {"+":"#2e8b8b","-":"#1a1a20","E":"#47474b","G":"#17595f","T":"#4fd6c6","U":"#9a5fe0","g":"#041113","k":"#17181b","u":"#4a1d78","w":"#d8fff8","x":"#0d0d12","ɦ":"#5c5c5c","ʿ":"#15101f","ˀ":"#2a1f3d","Χ":"#232323","Ψ":"#3a3a3a","Ω":"#161616","ϐ":"#b06ce0","ϑ":"#e7c6ff"}, G = {"ep":[".........................",".........................",".........................",".........................","............u............","...........UuU...........","...........uUu...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","........kkkɦɦɦkkk........",".....kkkɦɦɦɦɦɦɦɦɦkkk.....","..kkkɦɦɦgTgɦɦɦgGgɦɦɦkkk..",".kɦɦɦgTggGgɦɦɦgggwggɦɦɦk.",".kɦɦɦgggTggɦɦɦgTgggGɦɦɦk.",".kɦɦɦGgggGggTggggTggɦɦɦk.",".kEEEɦɦɦggwggggGgɦɦɦEEEk.",".kEEEEEEɦɦɦɦɦɦɦɦɦEEEEEEk.","..kkkEEEEEEEEEEEEEEEkkk..",".....kkkEEEEEEEEEkkk.....","........kkkkkkkkk........",".........................","........................."],"epc":[".........................",".........................",".........................",".........................",".........................",".........................","...........kkk...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","...........ɦɦɦ...........","........kkkɦɦɦkkk........",".....kkkɦɦɦɦɦɦɦɦɦkkk.....","..kkkɦɦɦxxxɦɦɦxxxɦɦɦkkk..",".kɦɦɦxxxxxxɦɦɦxxxxxxɦɦɦk.",".kɦɦɦxxxxxxɦɦɦxxxxxxɦɦɦk.",".kɦɦɦxxxxxxxxxxxxxxxɦɦɦk.",".kEEEɦɦɦxxxxxxxxxɦɦɦEEEk.",".kEEEEEEɦɦɦɦɦɦɦɦɦEEEEEEk.","..kkkEEEEEEEEEEEEEEEkkk..",".....kkkEEEEEEEEEkkk.....","........kkkkkkkkk........",".........................","........................."],"op":[".........................",".........................",".........................",".........................","....kkkkkkkkkkkkkkkkk....","....kʿˀʿʿˀʿʿˀʿˀʿʿˀʿʿk....","....kʿʿʿˀʿʿʿʿʿʿʿˀʿʿʿk....","....kˀʿʿʿʿˀʿʿˀʿʿʿʿˀʿk....","....kʿʿˀʿʿʿʿˀʿʿˀʿʿʿʿk....","....kʿʿʿʿˀʿʿʿʿʿʿʿˀʿʿk....","....kˀʿʿʿʿʿˀʿˀʿʿʿʿʿˀk....","....kʿʿˀʿʿʿʿʿʿʿˀʿʿʿʿk....","....kʿˀʿʿˀʿʿˀʿˀʿʿˀʿʿk....","....kʿʿʿˀʿʿʿʿʿʿʿˀʿʿʿk....","....kˀʿʿʿʿˀʿʿˀʿʿʿʿˀʿk....","....kʿʿˀʿʿʿʿˀʿʿˀʿʿʿʿk....","....kʿʿʿʿˀʿʿʿʿʿʿʿˀʿʿk....","....kˀʿʿʿʿʿˀʿˀʿʿʿʿʿˀk....","....kʿʿˀʿʿʿʿʿʿʿˀʿʿʿʿk....","....kʿˀʿʿˀʿʿˀʿˀʿʿˀʿʿk....","....kkkkkkkkkkkkkkkkk....",".........................",".........................",".........................","........................."],"22":["............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","...........kϐϑk..........",".........kkΧΨΧΩkk........","........kΨΧΩΧΨΧΩΨk.......","........kΧΩΨΧΩΨΧΩk.......",".........kkk--kkk........","...........k-+k..........","...........k+-k..........",".........kkk--kkk........","........kΩΧΨΩΧΨΩΧk.......","........kΨΩΧΨΩΧΨΩk.......",".........kkΧΨΩΧkk........","...........kϐϑk..........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ...........","............ϐϑ..........."]}, u = ICON_URL[22];
  for (const k in G) icon25(k, G[k], pal); for (const k of [208, 209]) ICONS[k] = ICONS[22]; for (const k of [22, 208, 209]) ICON_URL[k] = u; }
const spikeIcon = (r, cage) => ICONS[(cage ? "spc_" : "sp_") + r] || ICONS[cage ? "spc_2" : "sp_" + Math.max(2, Math.min(5, r))];
/* 마우스에서 아이콘까지의 거리: 세로로 긴 아이콘은 기둥 전체에서 잼 */
const hitD = (h, px, py) => Math.hypot(h.px - px, h.tall ? Math.max(h.py - h.tall + h.r - py, 0, py - h.py) : h.py - py);
/* 종류별 아이콘: 기본 그림의 일부 색만 바꿔서 만듦 (처음 쓸 때 한 번) */
function iconVariant(key, baseId, pal, extra) {
  if (ICONS[key]) return ICONS[key];
  const rows = PIX[baseId] || [], P = Object.assign({}, PIX_PAL, pal);
  const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16; const c = cv.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { c.fillStyle = P[ch]; c.fillRect(x, y, 1, 1); } }));
  if (extra) extra(c);
  ICON_URL[key] = cv.toDataURL();
  const mv = document.createElement("canvas"); mv.width = 18; mv.height = 18; const m = mv.getContext("2d");
  const A = c.getImageData(0, 0, 16, 16).data, on = (x, y) => y >= 0 && y < 16 && x >= 0 && x < 16 && A[(y * 16 + x) * 4 + 3] > 0;   // 덧그린 것(거미줄 등)까지 테두리
  m.fillStyle = "rgba(255,255,255,0.72)";
  for (let y = -1; y <= 16; y++) for (let x = -1; x <= 16; x++) { if (on(x, y)) continue; let n = false; for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) { n = true; break; } if (n) m.fillRect(x + 1, y + 1, 1, 1); }
  m.drawImage(cv, 1, 1); mv._core = cv; ICONS[key] = mv; return mv;
}
/* 마을 종: 평원 노랑 · 사막 사암 · 사바나 아카시아 주황 · 타이가 가문비 갈색 · 눈 덮인 하양. 버려진 마을은 종류와 상관없이 좀비색 종과 거미줄 */
const VILLAGE_PAL = [null, { y: "#e3c27d", Y: "#a8803a" }, { y: "#e07a3c", Y: "#9c4520" }, { y: "#9a6a40", Y: "#5e3c20" }, { y: "#e9f1f8", Y: "#9fb4c8" }];
const VILLAGE_ZOMBIE = { y: "#5d8f3c", Y: "#2f5520", w: "#9ccb74" };   // 좀비 얼굴 아이콘과 같은 초록
function villageIcon(flag) {
  const ty = flag & 7, ab = (flag & 8) ? 1 : 0;
  if (!ty && !ab) return ICONS[5];
  return iconVariant(ab ? "5_z" : `5_${ty}_0`, 5, ab ? VILLAGE_ZOMBIE : VILLAGE_PAL[ty] || {}, ab ? c => {
    c.fillStyle = "#2f5520"; for (const [x, y] of [[5, 8], [6, 9], [4, 10], [7, 4], [9, 6], [8, 8]]) c.fillRect(x, y, 1, 1);   // 얼룩
    // 오른쪽 아래 거미줄 (7×7): 검은 테두리 위에 흰 실
    const W = ["W..W..W", ".W.W.W.", "..WWW..", "WWW.WWW", "..WWW..", ".W.W.W.", "W..W..W"], ox = 9, oy = 9;
    c.fillStyle = "#17181b";
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (W[y][x] === "W") for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X > 6 || Y > 6 || W[Y][X] !== "W") c.fillRect(ox + X, oy + Y, 1, 1); }
    c.fillStyle = "#f4f4f4"; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (W[y][x] === "W") c.fillRect(ox + x, oy + y, 1, 1);
  } : null);
}
/* 지하실 있는 이글루: 오른쪽 위에 사다리 (윗방에서 사다리를 타고 지하실로 내려감, 문은 보이게) */
function iglooIcon(flag) {
  if (!(flag & 1)) return ICONS[4];
  return iconVariant("4_b", 4, {}, c => {
    const ox = 10, oy = 0;
    c.fillStyle = "#17181b"; c.fillRect(ox, oy, 6, 8);
    c.fillStyle = "#8a5a2b"; c.fillRect(ox + 1, oy + 1, 1, 6); c.fillRect(ox + 4, oy + 1, 1, 6);
    c.fillStyle = "#c08a4a"; for (const y of [1, 3, 5]) c.fillRect(ox + 2, oy + y, 2, 1);
  });
}
/* 악지 폐광: 기존 폐광 그림에서 나무는 짙은 참나무 색, 굴 안쪽 벽은 테라코타 층 (땅 밖으로 드러난 경우가 많음). flag 1 = 악지 */
const MINE_BAND = ["#c4632f", "#a34a27", "#d8b48a", "#c4632f", "#8e3b22", "#c4632f", "#a34a27", "#c4632f", "#8e3b22"];
function mineIcon(flag) {
  if (!(flag & 1) || !can("kind", 15)) return ICONS[15];
  return iconVariant("15_m", 15, { b: "#54381f", B: "#2e1c0e" }, c => PIX[15].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "x") { c.fillStyle = MINE_BAND[y - 6]; c.fillRect(x, y, 1, 1); } })));
}
const iconTag = (st, px) => ICON_URL[st] ? `<img alt="" width="${px}" height="${px}" style="display:block;flex:none;image-rendering:pixelated" src="${ICON_URL[st]}">` : "";
/* ---------------- wasm + workers ---------------- */
function b64ToBytes(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function wasiImports() {   // 오류 출력(fd_write)을 "다 썼다"고 답해 줘야 wasm 안에서 출력이 무한 반복되지 않음
  let mem = null; const fdw = (fd, iov, n, nw) => { if (!mem) return 0; const v = new DataView(mem.buffer); let t = 0; for (let i = 0; i < n; i++) t += v.getUint32(iov + i * 8 + 4, true); v.setUint32(nw, t, true); return 0; };
  const st = new Proxy({ fd_write: fdw }, { get: (o, k) => o[k] || (() => 0) });
  return { imp: { wasi_snapshot_preview1: st, env: st }, bind: ex => { mem = ex.memory; return ex; } }; }
let wasmModule, mainEx;
// 베드락 자수정 정동: 시작점(청크 모서리)이 시련의 회당이나 고대 도시 전체를 감싸는 상자 안이면 안 생김 (월드: 회당 28곳 중 27곳, 도시 99곳 모두 없음. 폐광은 엔진이 봄)
// GEO_J = { tc: 회당 조각 자료, ac: 고대 도시 조각 자료 } (지금은 26.71만)
let GEO_J = null;
// 회당·고대 도시 하나를 조립: 전체 상자 b, 땅 다듬기에 쓸 조각 상자 rig, 이음매 jn (한 번 만든 것은 기억해 둠)
function bedGeoPcs(E, st, x, z) {
  const J = GEO_J, C = J.C || (J.C = new Map()), lo = E.seed_lo() >>> 0, hi = E.seed_hi() >>> 0, key = lo + ":" + hi + ":" + st + ":" + x + ":" + z; let o = C.get(key); if (o) return o;
  if (!J.t) { J.t = makeAssembler(J.tc); J.a = bedACAssembler(J.ac); }
  const P = st === 13 ? J.a.assemble(lo, hi, x >> 4, z >> 4) : J.t(BigInt.asIntN(64, (BigInt(hi) << 32n) | BigInt(lo)), x >> 4, z >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: J.tc.A }) || [];
  o = { b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], rig: [], jn: [] };
  for (const p of P) { for (let q = 0; q < 3; q++) { o.b[q] = Math.min(o.b[q], p.bb[q]); o.b[q + 3] = Math.max(o.b[q + 3], p.bb[q + 3]); } o.rig.push(...p.bb, p.gld, st === 13 ? 3 : 4); for (const j of p.jn) o.jn.push(...j); }
  o.pc = P.map(p => [p.el ? p.el.l : p.l, p.pos[0], p.pos[1], p.pos[2], p.rot, p.bb]);
  if (C.size > 1000) C.clear(); C.set(key, o); return o;
}
function bedGeodeCut(E, x0, z0, x1, z1, n, gt) {   // 정동(17)과 화석(213). 화석의 시작점 = 청크 모서리, 높이는 깃발 8번 비트부터 (+64)
  const A = new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4).slice(), B = [];
  for (const [st, r] of [[25, 130], [13, 180]]) {
    const k = srect(E, st, x0 - r, z0 - r, x1 + r, z1 + r, 1024), a = k > 0 ? new Int32Array(E.memory.buffer, E.rect_ptr(), k * 4).slice() : [];
    for (let i = 0; i < a.length; i += 4) {
      const x = a[i], z = a[i + 2]; let near = false; for (let j = 0; j < A.length && !near; j += 4) near = Math.abs(A[j] - x) < r && Math.abs(A[j + 2] - z) < r;
      if (near) B.push(bedGeoPcs(E, st, x, z).b);
    }
  }
  const O = new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4); let m = 0;
  for (let i = 0; i < A.length; i += 4) { const f = gt === 213, x = f ? A[i] >> 4 << 4 : A[i] - 6, y = f ? (A[i + 3] >> 8) - 64 : A[i + 1] - 6, z = f ? A[i + 2] >> 4 << 4 : A[i + 2] - 6; if (B.some(b => x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5])) continue; for (let k = 0; k < 4; k++) O[m * 4 + k] = A[i + k]; m++; }
  return m;
}
// 베드락 던전: 게임은 회당 둘레를 돌로 메우고 고대 도시 둘레를 파내므로, 256칸 구역 근처의 것을 엔진에 알려 줌
function bedVilPcs(E, a, b) {   // 마을 하나의 조각 (기억해 둠)
  const J = GEO_J, lo = E.seed_lo() | 0, hi = E.seed_hi() | 0, k = lo + ":" + hi + ":" + a + ":" + b, C = J.VC || (J.VC = new Map()); if (C.size > 200) C.clear(); if (!J.va) J.va = bedVillageAssembler(J.vl);
  if (!C.has(k)) C.set(k, (bedVillagePcs(E, lo, hi, a, b, J.va) || []).map((p, i) => i || p.rg ? p : Object.assign(p, { rg: [] }))); return C.get(k);
}
function bedBeard(E, x0, z0) {
  const J = GEO_J, rig = [], jn = [], ins = [];
  for (const [st, r] of [[13, 210], [25, 160]]) {   // 겹치면 회당이 위
    const k = srect(E, st, x0 - r, z0 - r, x0 + 256 + r, z0 + 256 + r, 256), a = k > 0 ? new Int32Array(E.memory.buffer, E.rect_ptr(), k * 4).slice() : [];
    for (let i = 0; i < a.length; i += 4) { const o = bedGeoPcs(E, st, a[i], a[i + 2]), b = o.b; if (b[0] - 28 > x0 + 256 || b[3] + 28 < x0 || b[2] - 28 > z0 + 256 || b[5] + 28 < z0) continue; for (const v of o.rig) rig.push(v); for (const v of o.jn) jn.push(v);
      if (J.is) for (const [l, x, y, z, t, q] of o.pc) { if (q[0] > x0 + 304 || q[3] < x0 - 48 || q[2] > z0 + 304 || q[5] < z0 - 48) continue; const m = bedInside(E, l); if (m) ins.push(x, y, z, t, ...m); } }
  }
  if (J.vl) for (const [a, b] of bedRect(E, 5, x0 + 128, z0 + 128, 280)) {   // 마을이 다듬은 땅 (얕은 던전과 용암 호수)
    const P = bedVilPcs(E, a, b); if (P.length) for (let i = 0; i + 7 < P[0].rg.length; i += 8) { const g = P[0].rg; if (g[i] > x0 + 300 || g[i + 3] < x0 - 44 || g[i + 2] > z0 + 300 || g[i + 5] < z0 - 44) continue; for (let k = 0; k < 8; k++) rig.push(g[i + k]); }
  }
  if (E.inside_set) { const p = E.malloc(ins.length * 4 + 4); new Int32Array(E.memory.buffer, p, ins.length).set(ins); E.inside_set(p, ins.length / 8); E.free(p); }
  const M = J.M || (J.M = new WeakMap()), L = rig.length + jn.length; let m = M.get(E); if (!m || m.n < L) { if (m) E.free(m.p); m = { n: L + 4096, p: E.malloc((L + 4096) * 4) }; M.set(E, m); }
  const h = new Int32Array(E.memory.buffer, m.p, L); h.set(rig); h.set(jn, rig.length); E.beard_set(m.p, rig.length / 8, m.p + rig.length * 4, jn.length / 3, 0);
}
// 회당·고대 도시 조각의 안쪽 지도(월드에서 다수결로 만듦)를 엔진 메모리에 풀어 둠: [크기 x, y, z, 주소]
function bedInside(E, l) {
  const J = GEO_J, M = J.im || (J.im = new WeakMap()); let C = M.get(E); if (!C) M.set(E, C = {}); if (l in C) return C[l]; const t = J.is[l]; if (!t) return C[l] = null;
  const n = t[0][0] * t[0][1] * t[0][2], p = E.malloc(n), h = new Uint8Array(E.memory.buffer, p, n); let i = 0;
  for (const q of t[1].match(/\d[a-zA-Z]?/g)) { const k = q.length > 1 ? "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(q[1]) + 2 : 1; h.fill(+q[0], i, i += k); }
  return C[l] = [...t[0], p];
}
// 베드락 마을 건물의 지붕: 조각마다 [x, z, 맨 위 단단한 칸] (풀·잎은 빼고 셈)
function bedRoof(J, l) {
  const R = J.vr || (J.vr = {}); if (R[l]) return R[l];
  const t = J.vl.T[l], [sx, , sz] = t.s, m = new Map(); let i = 0;
  for (const q of (t.o || "").match(/\d[a-zA-Z]?/g) || []) { let n = q.length > 1 ? "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(q[1]) + 2 : 1; if ("058".includes(q[0])) { i += n; continue; } for (; n > 0; n--, i++) m.set(i % (sx * sz), i / (sx * sz) | 0); }
  return R[l] = [...m].map(([k, y]) => [k % sx, k / sx | 0, y]);
}
// 베드락 오버월드 차원문 계산: 마을이 먼저 지어지므로, 가까운 마을이 다듬은 땅과 건물 지붕을 엔진에 알려 준 뒤 계산 (월드 8개의 상자 1,077개 중 씨앗 일치 997 → 1,036)
function bedOP(E, lo, hi, x, z) {
  E.set_seed_dim(lo, hi, E.mc_wd(), 0); const J = GEO_J, rg = [], rf = [];
  if (J && J.vl) {
    const C = J.VC || (J.VC = new Map()); if (C.size > 200) C.clear(); if (!J.va) J.va = bedVillageAssembler(J.vl);
    for (const [a, b] of bedRect(E, 5, x, z, 150)) {
      const k = lo + ":" + hi + ":" + a + ":" + b; if (!C.has(k)) C.set(k, bedVillagePcs(E, lo, hi, a, b, J.va) || []); const P = C.get(k); if (!P.length) continue;
      for (const v of P[0].rg || []) rg.push(v);
      for (const p of P) { if (p.el.t === "f" || p.el.pr === "t" || p.bb[0] > x + 32 || p.bb[3] < x - 32 || p.bb[2] > z + 32 || p.bb[5] < z - 32) continue;
        for (const [u, w, h] of bedRoof(J, p.el.l)) { const q = rotPos(u, 0, w, p.rot); rf.push(p.pos[0] + q[0], p.pos[2] + q[2], p.pos[1] + h, p.bb[4]); } }
    }
  }
  const m = E.malloc((rg.length + rf.length) * 4 + 4), h = new Int32Array(E.memory.buffer, m, rg.length + rf.length); h.set(rg); h.set(rf, rg.length);
  E.beard_set(m, rg.length / 8, m, 0, 0); E.bed_oportal_roof(m + rg.length * 4, rf.length / 4);
  const y = E.bed_oportal(x, z); E.beard_set(0, 0, 0, 0, 0); E.bed_oportal_roof(0, 0); E.free(m); return y;
}
/* 자바 26.4: 시련의 회당·고대 도시·마을이 바꾼 땅과 회당 블록을 엔진에 알려 줌. 던전, 정동, 거미, 상자, 우물, 화석, 동굴 입구, 스폰이 이 땅을 봄
 * GEO_J = { tc: 회당, ac: 고대 도시, vl: 마을 조각 자료, land: { tv: 회당 칸, tp: 이미 있는 상자·생성기를 남기는 회당 조각, tk: 던전이 못 지우는 회당 칸(상자 등), vv: 사막 마을 칸, tr: 나무 } } */
function javaPcs(E, st, x, z) {
  const J = GEO_J, C = J.C || (J.C = new Map()), lo = E.seed_lo() >>> 0, hi = E.seed_hi() >>> 0, key = lo + ":" + hi + ":" + st + ":" + x + ":" + z; let o = C.get(key); if (o) return o;
  if (!J.t) { J.t = makeAssembler(J.tc); J.a = makeAssembler(J.ac); J.v = makeAssembler(J.vl); J.ti = Object.fromEntries(Object.keys(J.tc.T).map((n, i) => [n, i])); J.vi = Object.fromEntries(Object.keys(J.land.vv).map((n, i) => [n, i])); }
  const s = BigInt.asIntN(64, (BigInt(hi) << 32n) | BigInt(lo)), cx = x >> 4, cz = z >> 4, ty = st === 5 ? ["plains", "desert", "savanna", "taiga", "snowy"][E.subtype_flag(5, x, z) & 7] || "plains" : "";
  const P = (st === 5 ? J.v(s, cx, cz, { startPool: "village/" + ty + "/town_centers", y: 0, heightFn: (a, b) => E.wg_height(a, b), projectStart: true, maxDepth: 6, maxDist: 80, hack: true })
    : st === 25 ? J.t(s, cx, cz, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: J.tc.A })
    : J.a(s, cx, cz, { startPool: "ancient_city/city_center", startJigsaw: "minecraft:city_anchor", y: -27, maxDepth: 7, maxDist: 116 })) || [];
  const g0 = P.length ? P[0].bb[1] + 1 : 0; o = { b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], rig: [], jn: [], pc: [], vil: [], kp: [] };
  for (const p of P) { for (let q = 0; q < 3; q++) { o.b[q] = Math.min(o.b[q], p.bb[q]); o.b[q + 3] = Math.max(o.b[q + 3], p.bb[q + 3]); }
    if (!(st === 5 && p.el.pr === "t")) o.rig.push(...p.bb, p.gld ?? (st === 13 ? g0 - p.bb[1] : 1), st === 13 ? 3 : st === 5 ? 2 : 4); for (const j of p.jn || []) o.jn.push(...j);
    if (st === 25 && p.el.t === "s") for (const k of J.land.tk[p.el.l] || []) { const [a, , b] = J.tc.T[p.el.l].s, u = k % a, w = (k / a | 0) % b, q = [[u, w], [-w, u], [-u, -w], [w, -u]][p.rot]; o.kp.push(p.pos[0] + q[0], p.pos[1] + (k / (a * b) | 0), p.pos[2] + q[1]); }
    if (st === 25 && p.el.t === "s") o.pc.push(J.ti[p.el.l], ...p.pos, p.rot, ...p.bb); if (ty === "desert" && p.el.t === "s" && J.vi[p.el.l] !== undefined) o.vil.push(J.vi[p.el.l], ...p.pos, p.rot, ...p.bb, p.el.pr === "t" ? 1 : 0); }
  if (C.size > 1000) C.clear(); C.set(key, o); return o;
}
function javaBeard(E, x0, z0, w) {   // 한 변 w칸 구역의 둘레까지. 같은 구역을 다시 부르면 건너뜀
  const J = GEO_J, M = J.M || (J.M = new WeakMap()), key = [E.seed_lo(), E.seed_hi(), x0, z0, w].join(); let m = M.get(E); if (m && m.key === key) return;
  if (!m) { m = { n: 0, p: 0 }; M.set(E, m); const up = (T, V, set, pro) => { const N = Object.keys(V), B = N.map(n => Uint8Array.from(atob(V[n]), c => c.charCodeAt(0))), t = E.malloc(N.length * 16 + 4), v = E.malloc(B.reduce((a, b) => a + b.length, 0) + 4); let o = 0; N.forEach((n, i) => { new Int32Array(E.memory.buffer, t + i * 16, 4).set([...T[n].s, pro && pro.includes(n) ? o | 1 << 30 : o]); new Uint8Array(E.memory.buffer, v + o, B[i].length).set(B[i]); o += B[i].length; }); set(t, v); };
    up(J.tc.T, Object.fromEntries(Object.keys(J.tc.T).map(n => [n, J.land.tv[n] || ""])), E.jb_tpl, J.land.tp); up(J.vl.T, J.land.vv, E.jv_tpl); }
  const rig = [], jn = [], pc = [], vil = [], kp = [];
  for (const [st, r] of [[25, 160], [13, 190], [5, 160]]) {
    const k = E.structs_rect(st, x0 - r, z0 - r, x0 + w + r, z0 + w + r, 256), a = k > 0 ? new Int32Array(E.memory.buffer, E.rect_ptr(), k * 4).slice() : [];
    for (let i = 0; i < a.length; i += 4) { const o = javaPcs(E, st, a[i], a[i + 2]), b = o.b; if (b[0] - 28 > x0 + w || b[3] + 28 < x0 || b[2] - 28 > z0 + w || b[5] + 28 < z0) continue; for (const [A, B] of [[rig, o.rig], [jn, o.jn], [pc, o.pc], [vil, o.vil], [kp, o.kp]]) for (const v of B) A.push(v); } }
  const L = rig.length + jn.length + pc.length + vil.length + kp.length + 4; if (m.n < L) { if (m.p) E.free(m.p); m.n = L + 4096; m.p = E.malloc(m.n * 4); }
  const h = new Int32Array(E.memory.buffer, m.p, L); let o = 0; const at = [rig, jn, pc, vil, kp].map(A => { h.set(A, o); o += A.length; return m.p + (o - A.length) * 4; });
  E.jb_set(at[0], rig.length / 8, at[1], jn.length / 3, at[2], pc.length / 11); E.jb_keep(at[4], kp.length / 3); E.jv_set(at[3], vil.length / 12); m.key = key;
}
function edgeRect(E, st, x0, z0, x1, z1, cap) {   // 자바 정동·네더 화석: 표시 자리가 청크 모서리에서 밀려 있어서(정동 +5칸, 네더 화석은 크기만큼 앞으로), 옆 청크에서 경계를 넘어온 것까지
  const a = st === 17 ? 5 : st === 22 ? 24 : 16, b = st === 17 || st === 22 ? 0 : 16, n = E.structs_rect(st, x0 - a, z0 - a, x1 + b, z1 + b, cap); if (n < 0 || n >= cap) return E.structs_rect(st, x0, z0, x1, z1, cap);
  const A = new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4); let m = 0; for (let i = 0; i < n * 4; i += 4) if (A[i] >= x0 && A[i] <= x1 && A[i + 2] >= z0 && A[i + 2] <= z1) { if (m !== i) A.copyWithin(m, i, i + 4); m += 4; } return m / 4;
}
function javaRect(E, st, x0, z0, x1, z1, cap) {   // 우물·정동·거미·화석: 512칸씩 나눠 땅을 알려 주고 계산
  const out = [], S = 512, few = n => { E.well_cand(1); const k = E.structs_rect(16, ...n, 1); E.well_cand(0); return k < 1; }; for (let a = Math.floor(x0 / S); a <= Math.floor(x1 / S); a++) for (let b = Math.floor(z0 / S); b <= Math.floor(z1 / S); b++) { const q = [Math.max(x0, a * S), Math.max(z0, b * S), Math.min(x1, a * S + S - 1), Math.min(z1, b * S + S - 1)]; if (st === 16 && few(q)) continue;   // 사막이 없으면 건너뜀
    javaBeard(E, a * S, b * S, S); const n = st === 17 ? edgeRect(E, st, ...q, 4096) : E.structs_rect(st, ...q, 4096); if (n < 0) return n; for (const v of new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4)) out.push(v); }
  const m = Math.min(out.length / 4, cap, 4096); new Int32Array(E.memory.buffer, E.rect_ptr(), m * 4).set(out.slice(0, m * 4)); return m;
}
const javaLand = E => !ED && GEO_J && GEO_J.land && E.jb_set;
function javaNear(E, st, x, z) { if (javaLand(E) && (st === 15 || st === 27 || st === 201)) javaBeard(E, st === 201 ? x >> 8 << 8 : x - 200, st === 201 ? z >> 8 << 8 : z - 200, st === 201 ? 256 : 400); }   // 상자를 계산하기 전에
// 스폰: 마을이 고른 땅과 물 위로 뻗은 나뭇잎까지. 결과는 spawn_xz와 같은 자리에 (공식 서버 1,200곳 대조)
function javaSpawnFix(E) {
  if (!javaLand(E)) return; const o = E.out_ptr() >> 2, get = () => { const m = new Int32Array(E.memory.buffer); return [m[o + 80], m[o + 81]]; };
  E.spawn_xz(); let p = get(); javaBeard(E, p[0] >> 8 << 8, p[1] >> 8 << 8, 256); E.spawn_est(); const e = get(); E.spawn_xz(); p = get();
  const T = javaTrees(E, GEO_J.land.tr, vRng, BigInt.asUintN(64, (BigInt(E.seed_hi() >>> 0) << 32n) | BigInt(E.seed_lo() >>> 0))); try { p = T.spawn(p[0], p[1], e[0] >> 4 << 4, e[1] >> 4 << 4); } finally { T.free(); } new Int32Array(E.memory.buffer).set(p, o + 80);
}
/* 자바 26.4의 나무 (TreeFeature, FallenTreeFeature, 거대 버섯). 물 위로 뻗은 나뭇잎이 있으면 스폰이 그 위로 잡혀서 필요함.
 * 26.4.1 서버 코드의 난수 차례를 그대로 따르고 서버가 놓은 블록과 대조함 (2026-12-27). 자료: jigsaw/java_land_26_4.json의 tr
 * 칸 종류: 0 공기 1 돌 4 물 7 잔디 8 모래 9 흙·포드졸 10 나뭇잎 11 통나무 12 덩굴 13 낙엽·풀 14 버섯·벌집 15 맹그로브 뿌리 16 진흙 17 그 밖의 식물 18 이끼 카펫 19 물에 잠긴 잎 20 점토 21 거친 흙·회백토 22 수련잎 */
function javaTrees(E, D, vRng, seed) {
  const f32 = Math.fround, DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], chunks = new Map(), done = new Set(), base = vRng(seed), a0 = base.long() | 1n, b0 = base.long() | 1n, M = (1n << 64n) - 1n;
  const SOLID = [0, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1], bp = E.malloc(384);
  const chunk = (x, z) => { const k = (x >> 4) * 67108864 + (z >> 4); let c = chunks.get(k); if (!c) chunks.set(k, c = { b: new Uint8Array(98304), h: new Int16Array(256).fill(-999), g: new Int16Array(256), o: new Int16Array(256) }); return c; };
  const col = (x, z) => { const c = chunk(x, z), i = (z & 15) * 16 + (x & 15); if (c.h[i] === -999) { E.vil_col(x, z, bp); const v = new Uint8Array(E.memory.buffer, bp, 384); let t = -65, o = -65; for (let y = 0; y < 384; y++) if (v[y]) { c.b[y * 256 + i] = v[y]; t = y - 64; if (SOLID[v[y]]) o = t; } c.h[i] = c.g[i] = t; c.o[i] = o; } return c; };
  const get = (x, y, z) => y < -64 || y > 319 ? 0 : col(x, z).b[(y + 64) * 256 + (z & 15) * 16 + (x & 15)];
  let decos = null; const vines = new Map(), loose = new Set(), K3 = (x, y, z) => x + "," + y + "," + z;
  const put = (x, y, z, v) => { if (y < -64 || y > 319) return; const c = col(x, z), i = (z & 15) * 16 + (x & 15), j = (y + 64) * 256 + i; if (decos) decos.push([x, y, z]); if ((c.b[j] === 12 && v !== 12) || (c.b[j] === 10 && v !== 10) || c.b[j] === 17) { vines.delete(K3(x, y, z)); loose.add(K3(x, y - 1, z)); } c.b[j] = v; if (v && y > c.h[i]) c.h[i] = y; };
  const top = (x, z, ok) => { const c = col(x, z), i = (z & 15) * 16 + (x & 15); let y = c.h[i]; for (; y >= -64; y--) if (ok(c.b[(y + 64) * 256 + i])) break; return y + 1; };   // 높이표: 맨 위 칸 + 1
  const floor = (x, z) => top(x, z, v => SOLID[v]), surf = (x, z) => top(x, z, v => v);
  // 덩굴: 붙은 방향을 적어 두고, 나무 하나가 끝날 때마다 그 나무에 닿은 덩굴 중 붙을 곳을 잃은 것을 지움 (StructureTemplate.updateShapeAtEdge)
  const vine = (x, y, z, a, c) => { put(x, y, z, 12); vines.set(K3(x, y, z), [a, c]); };
  const held = (x, y, z) => { const d = vines.get(K3(x, y, z)); if (!d) return true; if (d === 1) { const v = get(x, y + 1, z); return v === 10 || v === 19; } const v = get(x + d[0], y, z + d[1]); if (SOLID[v] || v === 19) return true; const u = vines.get(K3(x, y + 1, z)); return !!u && u[0] === d[0] && u[1] === d[1]; };
  const shed = cells => { for (const k of loose) { const p = k.split(",").map(Number); if (!vines.has(k) || held(p[0], p[1], p[2])) loose.delete(k); } if (!loose.size) return;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of cells) for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; }
    const n = [0, 1, 2].map(i => hi[i] - lo[i] + 1), full = new Uint8Array(n[0] * n[1] * n[2]); for (const p of cells) full[((p[0] - lo[0]) * n[1] + p[1] - lo[1]) * n[2] + p[2] - lo[2]] = 1;
    const chk = p => { if (!held(p[0], p[1], p[2])) { vines.delete(K3(p[0], p[1], p[2])); put(p[0], p[1], p[2], 0); } };
    for (const [A, B, C] of [[0, 1, 2], [2, 0, 1], [1, 2, 0]]) { const q = [0, 0, 0]; for (q[A] = 0; q[A] < n[A]; q[A]++) for (q[B] = 0; q[B] < n[B]; q[B]++) { let was = 0; for (let c = 0; c <= n[C]; c++) { q[C] = c; const f = c < n[C] ? full[(q[0] * n[1] + q[1]) * n[2] + q[2]] : 0;
      if (f !== was) { const p = [q[0] + lo[0], q[1] + lo[1], q[2] + lo[2]], o = p.slice(); if (f) o[C]--; else { p[C]--; } if (C !== 1 || !f) chk(p); if (C !== 1 || f) chk(o); } was = f; } } } };   // 아래쪽 이웃이 바뀐 것은 덩굴에 영향 없음
  let R;
  const num = p => { if (typeof p === "number") return p; if (Array.isArray(p)) return p[0] + R.int(p[1] - p[0] + 1); let t = 0; for (const q of p.w) t += q[1]; t = R.int(t); for (const q of p.w) if ((t -= q[1]) < 0) return num(q[0]); };
  const pick = p => { if (p[0]) R.int(p[0]); return p[1]; };
  const shuffle = a => { a = a.slice(); for (let i = a.length; i > 1; i--) { const j = R.int(i), t = a[i - 1]; a[i - 1] = a[j]; a[j] = t; } return a; };
  const valid = v => v === 0 || v === 4 || v === 10 || v === 12 || v === 13 || v === 19, soil = v => v === 7 || v === 9 || v === 16 || v === 21 || v === 27, wet = (x, y, z, v) => { const q = get(x, y, z); return v === 10 && (q === 4 || q === 19) ? 19 : v; };
  // 자바 HashSet을 도는 순서 → 높이순(같은 높이는 그대로)
  const order = (set, flat) => { const a = [...set.values()]; let n = 16; while (a.length > n * 0.75) n *= 2; a.forEach((p, i) => { const h = (Math.imul(p[1] + Math.imul(p[2], 31), 31) + p[0]) | 0; p[3] = (h ^ (h >>> 16)) & (n - 1); p[4] = i; }); return a.sort((p, q) => (flat ? 0 : p[1] - q[1]) || p[3] - q[3] || p[4] - q[4]); };
  const add = (set, x, y, z) => { const k = x + "," + y + "," + z; if (!set.has(k)) set.set(k, [x, y, z]); };

  // 창백한 이끼 땅 (VegetationPatchFeature)
  const patch = (x, y, z) => { const a = 3 + R.int(3), b = 3 + R.int(3), S = new Map(); for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) { const e = Math.abs(i) === a, f = Math.abs(j) === b; if ((e && f) || ((e || f) && R.float() > 0.75)) continue;
      const X = x + i, Z = z + j; let Y = y; for (let k = 0; k < 5 && !get(X, Y, Z); k++) Y--; for (let k = 0; k < 5 && get(X, Y, Z); k++) Y++; const v = get(X, Y - 1, Z); if (get(X, Y, Z) || !(v === 1 || v === 7 || v === 9 || v === 16 || v === 27)) continue; put(X, Y - 1, Z, 27); add(S, X, Y - 1, Z); }
    for (const [X, Y, Z] of order(S, true)) if (R.float() < f32(0.3)) { const w = R.int(60); if (w >= 50 && get(X, Y + 2, Z)) continue; put(X, Y + 1, Z, w < 25 ? 18 : 13); if (w >= 50) put(X, Y + 2, Z, 13); } return S.size > 0; };

  function decorate(list, trunks, leaves, roots) {
    const L = order(trunks), F = order(leaves), Q = order(roots), air = (x, y, z) => get(x, y, z) === 0;
    const lowest = () => !Q.length ? L : L.length && Q[0][1] === L[0][1] ? L.concat(Q) : Q;
    for (const d of list) switch (d.t) {
      case "trunk_vine": for (const [x, y, z] of L) for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (R.int(3) > 0 && air(x + a, y, z + c)) vine(x + a, y, z + c, -a, -c); break;
      case "leave_vine": { const p = f32(d.probability); for (const [x, y, z] of F) for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (R.float() < p && air(x + a, y, z + c)) { vine(x + a, y, z + c, -a, -c); for (let i = 1; i <= 4 && air(x + a, y - i, z + c); i++) vine(x + a, y - i, z + c, -a, -c); } break; }
      case "cocoa": if (R.float() >= f32(d.probability) || !L.length) break; for (const [x, y, z] of L) if (y - L[0][1] <= 2) for (let i = 0; i < 4; i++) if (R.float() <= 0.25 && air(x - DX[i], y, z - DZ[i])) { R.int(3); put(x - DX[i], y, z - DZ[i], 17); } break;
      case "beehive": { if (!L.length || R.float() >= f32(d.probability)) break; const h = F.length ? Math.max(F[0][1] - 1, L[0][1] + 1) : Math.min(L[0][1] + 1 + R.int(3), L[L.length - 1][1]); let a = [];
        for (const [x, y, z] of L) if (y === h) a.push([x + 1, y, z], [x, y, z + 1], [x - 1, y, z]); if (!a.length) break; a = shuffle(a); const q = a.find(([x, y, z]) => air(x, y, z) && air(x, y, z + 1)); if (q) { put(q[0], q[1], q[2], 14); const n = 2 + R.int(2); for (let i = 0; i < n; i++) R.int(599); } break; }
      case "alter_ground": { const a = lowest(); if (!a.length) break; const circle = (x, y, z) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) !== 2 || Math.abs(j) !== 2) for (let q = 2; q >= -3; q--) { const v = get(x + i, y + q, z + j); if (soil(v)) { put(x + i, y + q, z + j, 21); break; } if (v && q < 0) break; } };
        for (const [x, y, z] of a) if (y === a[0][1]) { circle(x - 1, y, z - 1); circle(x + 2, y, z - 1); circle(x - 1, y, z + 2); circle(x + 2, y, z + 2); for (let i = 0; i < 5; i++) { const p = R.int(64), u = p % 8, w = p >> 3; if (u === 0 || u === 7 || w === 0 || w === 7) circle(x - 3 + u, y, z - 3 + w); } } break; }
      case "attached_to_leaves": case "attached_to_logs": { const lv = d.t === "attached_to_leaves", no = new Set(), p = f32(d.probability), V = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] };
        for (const [x, y, z] of shuffle(lv ? F : L)) { const [a, b, c] = V[d.directions[R.int(d.directions.length)]], X = x + a, Y = y + b, Z = z + c;
          if (!lv) { if (R.float() <= p && air(X, Y, Z)) put(X, Y, Z, pick(d.b)); continue; }
          if (no.has(X + "," + Y + "," + Z) || !(R.float() < p)) continue; let ok = true; for (let i = 1; i <= d.required_empty_blocks && ok; i++) ok = air(x + a * i, y + b * i, z + c * i); if (!ok) continue;
          for (let i = -d.exclusion_radius_xz; i <= d.exclusion_radius_xz; i++) for (let j = -d.exclusion_radius_y; j <= d.exclusion_radius_y; j++) for (let q = -d.exclusion_radius_xz; q <= d.exclusion_radius_xz; q++) no.add((X + i) + "," + (Y + j) + "," + (Z + q)); put(X, Y, Z, pick(d.b)); if (d.b[1] === 17) vines.set(K3(X, Y, Z), 1); } break; }
      case "place_on_ground": { const a = lowest(); if (!a.length) break; const y = a[0][1]; let x0 = a[0][0], x1 = x0, z0 = a[0][2], z1 = z0; for (const p of a) if (p[1] === y) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
        const r = d.radius ?? 2, h = d.height ?? 1, n = d.tries ?? 128; for (let i = 0; i < n; i++) { const X = x0 - r + R.int(x1 - x0 + 2 * r + 1), Y = y - h + R.int(2 * h + 1), Z = z0 - r + R.int(z1 - z0 + 2 * r + 1), u = get(X, Y + 1, Z), v = get(X, Y, Z);
          if ((u === 0 || u === 12) && (v === 1 || v === 7 || v === 8 || v === 9 || v === 11 || v === 14 || v === 16 || v === 21 || v === 27) && top(X, Z, q => q === 4 || (SOLID[q] && q !== 10 && q !== 19)) <= Y + 1) put(X, Y + 1, Z, pick(d.b)); } break; }
      case "shelf_mushroom": { if (R.float() >= f32(d.probability) || !L.length) break; const free = (x, y, z) => { const v = get(x, y, z); return (v === 0 || v === 12 || v === 13) && ![[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1]].some(([a, c]) => get(x + a, y, z + c) === 4); }, S = new Set(), K = (x, y, z) => x + "," + y + "," + z, side = (x, y, z) => [0, 1, 2, 3].some(i => S.has(K(x + DX[i], y, z + DZ[i])));
        const set = (x, y, z) => { R.int(2); put(x, y, z, 13); S.add(K(x, y, z)); };
        if (L[0][1] === L[L.length - 1][1]) { const ds = L[0][0] !== L[L.length - 1][0] ? [0, 2] : [1, 3]; for (const [x, y, z] of L) for (const i of ds) if (!(R.float() > 0.25)) { const X = x + DX[i], Z = z + DZ[i]; if (free(X, y, Z) && !side(X, y, Z) && !side(x, y, z)) set(X, y, Z); } }
        else { const q = R.int(4), ds = [q, (q + 1) & 3]; for (const [x, y, z] of L) { const h = y - L[0][1]; if (h < 1 || h > 4) continue; for (const i of ds) { if (R.float() > 0.25) continue; const X = x + DX[i], Z = z + DZ[i]; if (!free(X, y, Z) || S.has(K(X, y - 1, Z))) continue; set(X, y, Z); break; } } } break; }
      case "creaking_heart": if (L.length && R.float() < f32(d.probability)) shuffle(L); break;   // 심장은 통나무 속이라 난수만 맞춤
      case "pale_moss": { const q = shuffle(L); if (!L.length) break; if (R.float() < f32(d.ground_probability)) { let m = q[0]; for (const p of q) if (p[1] < m[1]) m = p; patch(m[0], m[1] + 1, m[2]); } const hang = (x, y, z) => { while (air(x, y - 1, z) && !(R.float() < 0.5)) put(x, y--, z, 17); put(x, y, z, 17); };
        for (const [A, p] of [[L, f32(d.trunk_probability)], [F, f32(d.leaves_probability)]]) for (const [x, y, z] of A) if (R.float() < p && air(x, y - 1, z)) hang(x, y - 1, z); break; }
    }
  }

  function tree(T, ox, oy, oz) {
    const trunks = new Map(), leaves = new Map(), roots = new Map(), man = T.k === "upwards_branching";
    const okLog = (x, y, z) => { const v = get(x, y, z); return valid(v) || (man && (v === 16 || v === 15 || v === 11 || v === 17 || v === 18)); }, isFree = (x, y, z) => okLog(x, y, z) || get(x, y, z) === 11;
    const log = (x, y, z) => { if (!okLog(x, y, z)) return false; put(x, y, z, pick(T.w)); add(trunks, x, y, z); return true; };
    const below = (x, y, z) => { const v = get(x, y, z); if (T.u === "podzol" ? soil(v) : v !== 9 && v !== 16 && v !== 21 && v !== 27) { put(x, y, z, T.u === "podzol" ? 21 : 9); add(trunks, x, y, z); } };
    const leaf = (x, y, z) => { if (!valid(get(x, y, z))) return false; put(x, y, z, wet(x, y, z, pick(T.b))); add(leaves, x, y, z); return true; };
    const H = T.h[0] + R.int(T.h[1] + 1) + R.int(T.h[2] + 1);
    let fh; switch (T.l) { case "spruce": fh = Math.max(4, H - num(T.f_trunk_height)); break; case "acacia": fh = 0; break; case "dark_oak": fh = 4; break; case "mega_pine": fh = num(T.f_crown_height); break; case "random_spread": fh = num(T.f_foliage_height); break; default: fh = num(T.f_height); }
    let lr = num(T.r); if (T.l === "pine") lr += R.int(Math.max(H - fh + 1, 1));
    const ty = T.rp === undefined ? oy : oy + num(T.rp);
    if (Math.min(oy, ty) < -63 || Math.max(oy, ty) + H + 1 > 320) return false;
    const S = T.s, size = y => y < S[1] ? S[3] : S[0] ? (y >= H - S[2] ? S[5] : S[4]) : S[5]; let th = H;
    free: for (let y = 0; y <= H + 1; y++) { const r = size(y); for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (!isFree(ox + x, ty + y, oz + z) || (!T.iv && get(ox + x, ty + y, oz + z) === 12)) { th = y - 2; break free; } }
    if (th < H && !(S[6] >= 0 && th >= S[6])) return false;
    if (T.rp !== undefined) {   // 맹그로브 뿌리
      const can = (x, y, z) => { const v = get(x, y, z); return valid(v) || v === 15 || v === 16 || v === 17 || v === 18; }, all = [[ox, ty - 1, oz]]; for (let y = oy; y < ty; y++) if (!can(ox, y, oz)) return false;
      const sim = (x, y, z, i, out, n) => { if (n === 15 || out.length > 15) return false; const w = Math.abs(x - ox) + Math.abs(y - ty) + Math.abs(z - oz), dn = [x, y - 1, z], nx = [x + DX[i], y, z + DZ[i]], sk = f32(0.2);
        const P = w > 5 && w <= 8 ? (R.float() < sk ? [dn, [nx[0], y - 1, nx[2]]] : [dn]) : w > 8 ? [dn] : R.float() < sk ? [dn] : R.bool() ? [nx] : [dn];
        for (const p of P) if (can(...p)) { out.push(p); if (!sim(p[0], p[1], p[2], i, out, n + 1)) return false; } return true; };
      for (let i = 0; i < 4; i++) { const out = []; if (!sim(ox + DX[i], ty, oz + DZ[i], i, out, 0)) return false; all.push(...out, [ox + DX[i], ty, oz + DZ[i]]); }
      for (const [x, y, z] of all) { const v = get(x, y, z); if (v === 16) { put(x, y, z, 16); add(roots, x, y, z); continue; } if (!can(x, y, z)) continue; put(x, y, z, 15); add(roots, x, y, z); if (R.float() < 0.5 && get(x, y + 1, z) === 0) { put(x, y + 1, z, 18); add(roots, x, y + 1, z); } }
    }
    const at = [], A = (x, y, z, r = 0, dbl = false) => at.push([x, y, z, r, dbl]); oy = ty;
    switch (T.k) {
      case "straight": below(ox, oy - 1, oz); for (let y = 0; y < th; y++) log(ox, oy + y, oz); A(ox, oy + th, oz); break;
      case "forking": { below(ox, oy - 1, oz); const d = R.int(4), lh = th - R.int(4) - 1; let ls = 3 - R.int(3), x = ox, z = oz, e = null; for (let y = 0; y < th; y++) { if (y >= lh && ls > 0) { x += DX[d]; z += DZ[d]; ls--; } if (log(x, oy + y, z)) e = oy + y + 1; } if (e !== null) A(x, e, z, 1);
        x = ox; z = oz; const b = R.int(4); if (b !== d) { let y = lh - R.int(2) - 1, n = 1 + R.int(3); e = null; for (; y < th && n > 0; n--, y++) if (y >= 1) { x += DX[b]; z += DZ[b]; if (log(x, oy + y, z)) e = oy + y + 1; } if (e !== null) A(x, e, z, 0); } break; }
      case "dark_oak": { below(ox, oy - 1, oz); below(ox + 1, oy - 1, oz); below(ox, oy - 1, oz + 1); below(ox + 1, oy - 1, oz + 1); const d = R.int(4), lh = th - R.int(4); let ls = 2 - R.int(3), x = ox, z = oz; const e = oy + th - 1;
        for (let y = 0; y < th; y++) { if (y >= lh && ls > 0) { x += DX[d]; z += DZ[d]; ls--; } const v = get(x, oy + y, z); if (v === 0 || v === 10 || v === 19) { log(x, oy + y, z); log(x + 1, oy + y, z); log(x, oy + y, z + 1); log(x + 1, oy + y, z + 1); } } A(x, e, z, 0, true);
        for (let a = -1; a <= 2; a++) for (let c = -1; c <= 2; c++) if ((a < 0 || a > 1 || c < 0 || c > 1) && R.int(3) <= 0) { const n = R.int(3) + 2; for (let i = 0; i < n; i++) log(ox + a, e - i - 1, oz + c); A(ox + a, e, oz + c); } break; }
      case "giant": case "mega_jungle": { below(ox, oy - 1, oz); below(ox + 1, oy - 1, oz); below(ox, oy - 1, oz + 1); below(ox + 1, oy - 1, oz + 1); for (let y = 0; y < th; y++) { log(ox, oy + y, oz); if (y < th - 1) { log(ox + 1, oy + y, oz); log(ox + 1, oy + y, oz + 1); log(ox, oy + y, oz + 1); } } A(ox, oy + th, oz, 0, true); if (T.k === "giant") break;
        const sn = i => f32(Math.sin((i & 65535) * Math.PI * 2 / 65536)); for (let h = th - 2 - R.int(4); h > Math.trunc(th / 2); h -= 2 + R.int(4)) { const g = f32(R.float() * f32(Math.PI * 2)); let x = 0, z = 0; for (let b = 0; b < 5; b++) { x = Math.trunc(f32(1.5 + f32(sn(Math.trunc(g * 10430.378350470453 + 16384)) * b))); z = Math.trunc(f32(1.5 + f32(sn(Math.trunc(g * 10430.378350470453)) * b))); log(ox + x, oy + h - 3 + (b >> 1), oz + z); } A(ox + x, oy + h, oz + z, -2); } break; }
      case "bending": { const d = R.int(4), lh = th - 1; let x = ox, y = oy, z = oz; below(ox, oy - 1, oz); for (let i = 0; i <= lh; i++) { if (i + 1 >= lh + R.int(2)) { x += DX[d]; z += DZ[d]; } log(x, y, z); if (i >= T.min_height_for_leaves) A(x, y, z); y++; } const n = num(T.bend_length); for (let i = 0; i <= n; i++) { log(x, y, z); A(x, y, z); x += DX[d]; z += DZ[d]; } break; }
      case "upwards_branching": for (let i = 0; i < th; i++) { const y = oy + i; if (log(ox, y, oz) && i < th - 1 && R.float() < f32(T.place_branch_per_log_probability)) { const d = R.int(4), len = num(T.extra_branch_length), p0 = Math.max(0, len - num(T.extra_branch_length) - 1); let n = num(T.extra_branch_steps), x = ox, z = oz, e = y + p0;
          for (let q = p0; q < th && n > 0; q++, n--) if (q >= 1) { x += DX[d]; z += DZ[d]; e = y + q; if (log(x, y + q, z)) e = y + q + 1; A(x, y + q, z); } if (e - y > 1) { A(x, e, z); A(x, e - 2, z); } } if (i === th - 1) A(ox, y + 1, oz); } break;
      case "poplar": { below(ox, oy - 1, oz); const u = th - num(T.trunk_height_above_branches); for (let y = 0; y < th; y++) { log(ox, oy + y, oz); const ds = shuffle([-1, -1, 0, 2, 3, 1]).filter(q => q >= 0); if (u - 1 === y) { const n = num(T.branch_amount); for (let i = 0; i < n; i++) log(ox + DX[ds[i]], oy + y, oz + DZ[ds[i]]); } } A(ox, oy + u, oz); break; }
      case "cherry": { below(ox, oy - 1, oz); const s = T.branch_start_offset_from_top, b1 = Math.max(0, th - 1 + num(s)); let b2 = Math.max(0, th - 1 + num([s[0], s[1] - 1])); if (b2 >= b1) b2++; const n = num(T.branch_count), h = n === 3 ? th : n >= 2 ? Math.max(b1, b2) + 1 : b1 + 1; for (let y = 0; y < h; y++) log(ox, oy + y, oz); if (n === 3) A(ox, oy + h, oz); const d = R.int(4);
        const br = (i, off, up) => { let x = ox, y = oy + off, z = oz; const end = th - 1 + num(T.branch_end_offset_from_top), ext = up || end < off, dist = num(T.branch_horizontal_length) + (ext ? 1 : 0), ex = ox + DX[i] * dist, ez = oz + DZ[i] * dist, ey = oy + end; for (let k = ext ? 2 : 1; k > 0; k--) { x += DX[i]; z += DZ[i]; log(x, y, z); } const vd = ey > y ? 1 : -1;
          for (;;) { const m = Math.abs(x - ex) + Math.abs(y - ey) + Math.abs(z - ez); if (!m) return A(ex, ey + 1, ez); if (R.float() < f32(Math.abs(ey - y) / m)) y += vd; else { x += DX[i]; z += DZ[i]; } log(x, y, z); } }; br(d, b1, b1 < h - 1); if (n >= 2) br((d + 2) & 3, b2, b2 < h - 1); break; }
      case "fancy": { const h = th + 2, tr = Math.floor(h * 0.618), tt = oy + tr, fc = []; below(ox, oy - 1, oz); const n = Math.min(1, Math.floor(1.382 + Math.pow(h / 13, 2))); let ry = h - 5; fc.push([ox, oy + ry, oz, tt]);
        const limb = (a, b, put) => { if (!put && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) return true; const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], st = Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z)), dx = f32(X / st), dy = f32(Y / st), dz = f32(Z / st); for (let i = 0; i <= st; i++) { const x = a[0] + Math.floor(f32(0.5 + f32(i * dx))), y = a[1] + Math.floor(f32(0.5 + f32(i * dy))), z = a[2] + Math.floor(f32(0.5 + f32(i * dz))); if (put) log(x, y, z); else if (!isFree(x, y, z)) return false; } return true; };
        const shape = y => { if (y < f32(h * f32(0.3))) return -1; const r = h / 2, a = r - y; if (a === 0) return f32(r * 0.5); if (Math.abs(a) >= r) return 0; return f32(f32(Math.sqrt(r * r - a * a)) * 0.5); };
        for (; ry >= 0; ry--) { const s = shape(ry); if (s < 0) continue; for (let i = 0; i < n; i++) { const r = s * (R.float() + 0.328), g = f32(R.float() * 2) * Math.PI, c = [ox + Math.floor(r * Math.sin(g) + 0.5), oy + ry - 1, oz + Math.floor(r * Math.cos(g) + 0.5)]; if (!limb(c, [c[0], c[1] + 5, c[2]], false)) continue; const a = ox - c[0], b = oz - c[2], bh = c[1] - Math.sqrt(a * a + b * b) * 0.381, bt = bh > tt ? tt : Math.trunc(bh), q = [ox, bt, oz]; if (limb(q, c, false)) fc.push([...c, bt]); } }
        limb([ox, oy, oz], [ox, oy + tr, oz], true); for (const c of fc) if (!(c[0] === ox && c[1] === c[3] && c[2] === oz) && c[3] - oy >= h * 0.2) limb([ox, c[3], oz], c, true); for (const c of fc) if (c[3] - oy >= h * 0.2) A(c[0], c[1], c[2]); break; }
    }
    const row = (x, y, z, r, dbl, skip) => { const o = dbl ? 1 : 0; for (let a = -r; a <= r + o; a++) for (let c = -r; c <= r + o; c++) { const u = dbl ? Math.min(Math.abs(a), Math.abs(a - 1)) : Math.abs(a), w = dbl ? Math.min(Math.abs(c), Math.abs(c - 1)) : Math.abs(c); if (!skip(u, w, a, c)) leaf(x + a, y, z + c); } };
    for (const [x, y, z, ro, dbl] of at) { const o = num(T.o), corner = r => (u, w) => u === r && w === r && r > 0;
      switch (T.l) {
        case "blob": for (let q = o; q >= o - fh; q--) { const r = Math.max(lr + ro - 1 - Math.trunc(q / 2), 0); row(x, y + q, z, r, dbl, (u, w) => u === r && w === r && (R.int(2) === 0 || q === 0)); } break;
        case "bush": for (let q = o; q >= o - fh; q--) { const r = lr + ro - 1 - q; row(x, y + q, z, r, dbl, (u, w) => u === r && w === r && R.int(2) === 0); } break;
        case "fancy": for (let q = o; q >= o - fh; q--) { const r = lr + (q !== o && q !== o - fh ? 1 : 0); row(x, y + q, z, r, dbl, (u, w) => (u + 0.5) * (u + 0.5) + (w + 0.5) * (w + 0.5) > r * r); } break;
        case "spruce": { let r = R.int(2), mx = 1, mn = 0; for (let q = o; q >= -fh; q--) { row(x, y + q, z, r, dbl, corner(r)); if (r >= mx) { r = mn; mn = 1; mx = Math.min(mx + 1, lr + ro); } else r++; } break; }
        case "pine": { let r = 0; for (let q = o; q >= o - fh; q--) { row(x, y + q, z, r, dbl, corner(r)); if (r >= 1 && q === o - fh + 1) r--; else if (r < lr + ro) r++; } break; }
        case "acacia": row(x, y + o - 1 - fh, z, lr + ro, dbl, corner(lr + ro)); row(x, y + o - fh, z, lr - 1, dbl, fh === 0 ? (u, w) => (u > 1 || w > 1) && u !== 0 && w !== 0 : corner(lr - 1)); row(x, y + o, z, lr + ro - 1, dbl, (u, w) => (u > 1 || w > 1) && u !== 0 && w !== 0); break;
        case "dark_oak": { const g = (r, q) => row(x, y + o + q, z, r, dbl, (u, w, a, c) => { if (q === 0 && dbl && (a === -r || a >= r) && (c === -r || c >= r)) return true; if (q === -1 && !dbl) return u === r && w === r; return q === 1 ? u + w > r * 2 - 2 : false; }); if (dbl) { g(lr + 2, -1); g(lr + 3, 0); g(lr + 2, 1); if (R.bool()) g(lr, 2); } else { g(lr + 2, -1); g(lr + 1, 0); } break; }
        case "jungle": { const h = dbl ? fh : 1 + R.int(2); for (let q = o; q >= o - h; q--) { const r = lr + ro + 1 - q; row(x, y + q, z, r, dbl, (u, w) => u + w >= 7 || u * u + w * w > r * r); } break; }
        case "mega_pine": { let pr = 0; for (let Y = y - fh + o; Y <= y + o; Y++) { const q = y - Y, sr = lr + ro + Math.floor(f32(f32(q / fh) * 3.5)), r = q > 0 && sr === pr && (Y & 1) === 0 ? sr + 1 : sr; row(x, Y, z, r, dbl, (u, w) => u + w >= 7 || u * u + w * w > r * r); pr = sr; } break; }
        case "random_spread": for (let i = 0; i < T.f_leaf_placement_attempts; i++) { const a = R.int(lr) - R.int(lr), b = R.int(fh) - R.int(fh), c = R.int(lr) - R.int(lr); leaf(x + a, y + b, z + c); } break;
        case "cherry": { const Y = y + o, r0 = lr + ro - 1, wb = f32(T.f_wide_bottom_layer_hole_chance), ch = f32(T.f_corner_hole_chance), g = (r, q) => row(x, Y + q, z, r, dbl, (u, w) => { if (q === -1 && (u === r || w === r) && R.float() < wb) return true; const k = u === r && w === r; return r > 2 ? k || (u + w > r * 2 - 2 && R.float() < ch) : k && R.float() < ch; });
          const hang = (r, q) => { g(r, q); const ex = (c, a, b, e) => Math.abs(a - x) + Math.abs(b - Y + 1) + Math.abs(e - z) < 7 && !(R.float() > c) && leaf(a, b, e); for (let i = 0; i < 4; i++) { const t = (i + 1) & 3, m = (t === 1 || t === 2) && dbl ? r + 1 : r; let a = x + DX[t] * m - DX[i] * r, e = z + DZ[t] * m - DZ[i] * r; for (let k = -r; k < r + (dbl ? 1 : 0); k++) { if (leaves.has(a + "," + (Y + q) + "," + e) && ex(f32(T.f_hanging_leaves_chance), a, Y + q - 1, e)) ex(f32(T.f_hanging_leaves_extension_chance), a, Y + q - 2, e); a += DX[i]; e += DZ[i]; } } };
          g(r0 - 2, fh - 3); g(r0 - 1, fh - 4); for (let q = fh - 5; q >= 0; q--) g(r0, q); hang(r0, -1); hang(r0 - 1, -2); break; }
        case "poplar": { const Y = y + o, r0 = lr + ro - 1, flip = R.bool(), sh = f32(T.f_side_hole_chance), part = q => fh - 1 === q || fh - 2 === q, cut = (a, c, r, q) => (flip ? (a > 0 && c > 0) || (c < 0 && a < 0) : (a > 0 && c < 0) || (c > 0 && a < 0)) ? r - 1 : part(q) ? r + 1 : r;
          const g = (r, q) => { for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const u = Math.abs(a), w = Math.abs(c); if (part(q) && (u === r || w === r)) continue; const s = R.float() <= sh ? 1 : 0; if (u + w <= r * 2 - (cut(a, c, r, q) + s)) leaf(x + a, Y + q, z + c); } };
          g(r0 - 2, fh - 1); g(r0 - 1, fh - 2); g(r0 - 1, fh - 3); for (let q = fh - 4; q >= 1; q--) g(r0, q);
          { const q = fh - 4; for (let a = -r0; a <= r0; a++) for (let c = -r0; c <= r0; c++) { const u = Math.abs(a), w = Math.abs(c); if (u + w <= r0 * 2 - (cut(a, c, r0, q) + 2) && ((w === 0 && r0 - u >= 4) || (u === 0 && r0 - w >= 4)) && get(x + a, Y + q, z + c) === 10) { put(x + a, Y + q, z + c, 11); add(leaves, x + a, Y + q, z + c); } } }
          g(r0 - 1, 0); g(Math.min(Math.max(r0 - 2, 1), 2), -1); break; }
      } }
    if (trunks.size || leaves.size) { decos = []; if (T.d.length) decorate(T.d, trunks, leaves, roots); const d = decos; decos = null; if (loose.size) shed([...trunks.values(), ...leaves.values(), ...roots.values(), ...d]); return true; } return false;
  }
  const fallen = (T, x, y, z) => {
    const one = new Map(), sturdy = v => v === 1 || v === 7 || v === 8 || v === 9 || v === 11 || (v >= 14 && v <= 16) || v === 20 || v === 21 || v === 24 || v === 25 || v === 27; put(x, y, z, 11); add(one, x, y, z); if (T.sd.length) decorate(T.sd, one, new Map(), new Map());
    const d = R.int(4), n = num(T.n) - 2, q = 2 + R.int(2), X = x + DX[d] * q, Z = z + DZ[d] * q; let Y = y + 1; for (let i = 0; i < 6; i++) { if (valid(get(X, Y, Z)) && sturdy(get(X, Y - 1, Z))) break; Y--; }
    let gap = 0; for (let i = 0; i < n; i++) { if (!valid(get(X + DX[d] * i, Y, Z + DZ[d] * i))) return true; if (!sturdy(get(X + DX[d] * i, Y - 1, Z + DZ[d] * i))) { if (++gap > 2) return true; } else gap = 0; }
    const L = new Map(); for (let i = 0; i < n; i++) { put(X + DX[d] * i, Y, Z + DZ[d] * i, 11); add(L, X + DX[d] * i, Y, Z + DZ[d] * i); } if (T.ld.length) decorate(T.ld, L, new Map(), new Map()); return true; };
  const mushroom = (T, x, y, z) => {
    let h = R.int(3) + 4; if (R.int(12) === 0) h *= 2; const red = T.t === "huge_red_mushroom", r = T.r, set = (a, b, c) => { const v = get(a, b, c); if (valid(v) || v === 14) put(a, b, c, 14); }; if (!soil(get(x, y - 1, z))) return false;
    for (let q = 0; q <= h; q++) { const k = red ? 0 : q <= 3 ? 0 : r; for (let a = -k; a <= k; a++) for (let c = -k; c <= k; c++) { const v = get(x + a, y + q, z + c); if (v !== 0 && v !== 10 && v !== 19) return false; } }
    if (red) for (let q = h - 3; q <= h; q++) { const k = q < h ? r : r - 1; for (let a = -k; a <= k; a++) for (let c = -k; c <= k; c++) if (q >= h || (Math.abs(a) === k) !== (Math.abs(c) === k)) set(x + a, y + q, z + c); }
    else for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.abs(a) !== r || Math.abs(c) !== r) set(x + a, y + h, z + c);
    for (let q = 0; q < h; q++) set(x, y + q, z); return true; };
  const azalea = (T, x, y, z) => { if (get(x, y, z)) return false; let Y = y; const on = v => soil(v) || v === 8; for (let i = 0; i < 100; i++) { Y++; if (surf(x, z) < Y) return true; const v = get(x, Y, z); if (!valid(v) || !on(get(x, Y - 1, z))) continue; let ok = true; for (let q = 1; q <= 3 && ok; q++) { const u = get(x, Y + q, z); ok = u === 0 || (q + 1 <= 2 && (u === 4 || u === 19)); } if (!ok) continue;
      if (placed(T.f, x, Y, z)) { for (let q = 0; q < i * 20 * 4; q++) R.int(3); for (let q = 0; q < 20; q++) { R.int(3); R.int(3); R.int(2); R.int(2); R.int(3); R.int(3); } return true; } } return true; };
  // 풀·꽃이 놓일 수 있는 칸인지 (placed_feature의 조건)
  const pool = (x, y, z) => [0, 1, 2, 3].some(i => { const v = get(x + DX[i], y, z + DZ[i]); return v === 4 || v === 19; });
  const fits = (k, x, y, z) => { const v = get(x, y, z), u = get(x, y - 1, z); if (k === "snow") return u === 25 || u === 26; if (k === "melon") return (v === 0 || v === 13 || v === 12) && u === 7; if (v) return false;
    return k === "air" || (k === "nopod" ? u !== 21 : k === "grass" ? u === 7 : k === "mush" ? u === 21 || y < motion(x, z) : k === "cane" ? (soil(u) || u === 8) && pool(x, y - 1, z) : k === "wet" ? soil(u) && pool(x, y - 1, z) : u === 8 && ![0, 1, 2, 3].some(i => SOLID[get(x + DX[i], y, z + DZ[i])]) && get(x, y + 1, z) !== 4); };
  // 대나무 (BambooFeature): 나무가 들어갈 자리를 막음
  const bamboo = (T, x, y, z) => { if (get(x, y, z)) return false; const u = get(x, y - 1, z); if (!soil(u) && u !== 8 && u !== 23) return true; const h = R.int(12) + 5; let i = 0;
    if (R.float() < f32(T.p)) { const r = R.int(4) + 1; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (a * a + c * c <= r * r) { const q = surf(x + a, z + c) - 1; if (soil(get(x + a, q, z + c))) put(x + a, q, z + c, 21); } }
    for (; i < h && !get(x, y + i, z); i++) put(x, y + i, z, 23); if (i >= 3) put(x, y + i, z, 23); return true; };
  const feature = (f, x, y, z) => { const T = typeof f === "string" ? D.F[f] : f; switch (T.t) {
    case "tree": return tree(T, x, y, z); case "fallen_tree": return fallen(T, x, y, z); case "huge_red_mushroom": case "huge_brown_mushroom": return mushroom(T, x, y, z); case "root_system": return azalea(T, x, y, z);
    case "sel": for (const [c, p] of T.c) if (R.float() < f32(c)) return placed(p, x, y, z); return placed(T.e, x, y, z);
    case "wsel": { let t = 0; for (const q of T.c) t += q[0]; t = R.int(t); for (const q of T.c) if ((t -= q[0]) < 0) return placed(q[1], x, y, z); return false; }
    case "bamboo": return bamboo(T, x, y, z);     case "patch": return patch(x, y, z); case "pick": return placed(T.c[R.int(T.c.length)], x, y, z);
    case "plant": { if (T.r > 0) R.int(T.r); else if (T.r < 0 && R.float() < f32(1 / 3)) R.int(4); const v = get(x, y - 1, z); if (T.on === "any" ? !SOLID[v] || v === 10 || v === 19 || v === 23 : !soil(v) && !(T.on === "dry" && (v === 8 || v === 24))) return false; if (T.d && get(x, y + 1, z)) return false; put(x, y, z, T.k); if (T.d) put(x, y + 1, z, T.k); return true; }
    case "column": { let n = 0; for (const h of T.h) if (h[0] === "b") n += h[1] + R.int(R.int(h[2] - h[1] + 1) + 1); else { let t = 0; for (const q of h[1]) t += q[1]; t = R.int(t); for (const q of h[1]) if ((t -= q[1]) < 0) { n += q[0]; break; } } for (let i = 0; i < n && !get(x, y + i, z); i++) put(x, y + i, z, T.k); return true; }
    case "bool": return placed(R.bool() ? T.a : T.b, x, y, z); } return false; };
  const placed = (p, x, y, z, bio) => { const P = typeof p === "string" ? D.P[p] || { f: p, p: [] } : p, L = P.p; if (!L.length) return feature(P.f, x, y, z); let any = false; const st = [[x, y, z, 0]];
    while (st.length) { let [a, b, c, i] = st.pop(), n = 1; const m = L[i]; switch (m[0]) {
      case "count": n = num(m[1]); break; case "rare": if (!(R.float() < f32(1 / m[1]))) n = 0; break; case "in_square": a += R.int(16); c += R.int(16); break;
      case "depth": if (surf(a, c) - floor(a, c) > m[1]) n = 0; break; case "height": b = m[1] === "OCEAN_FLOOR" ? floor(a, c) : m[1] === "MOTION" ? motion(a, c) : m[1] === "NL" ? top(a, c, v => v !== 10 && v !== 19 && (v === 4 || SOLID[v])) : m[1] === "WG" ? col(a, c).g[(c & 15) * 16 + (a & 15)] + 1 : surf(a, c); if (b <= -64) n = 0; break;
      case "biome": if (bio && !bio(a, b, c)) n = 0; break; case "live": { const v = get(a, b - 1, c); if (!soil(v) && !(v === 20 && m[1] === "mangrove_propagule")) n = 0; break; }
      case "powder": { let k = 0; for (; k < 8 && get(a, b, c) === 26; k++) b++; if (get(a, b, c) === 26) n = 0; break; }
      case "info": n = Math.ceil((E.info_noise(a / m[1], c / m[1]) + m[2]) * m[3]); break; case "near": a += tz(m[1]); b += tz(m[2]); c += tz(m[1]); break; case "countc": n = Math.min(m[4], Math.max(m[3], m[1] + R.int(m[2] - m[1] + 1))); break;
      case "ntc": n = E.info_noise(a / 200, c / 200) < m[1] ? m[2] : m[3]; break; case "is": if (!fits(m[1], a, b, c)) n = 0; break;
      case "height_range": b = R.int(321) - 64; break; case "offset": b--; break;
      case "environment_scan": if (!bio) break; if (get(a, b, c)) { n = 0; break; } { let k = 0; for (; k < 12; k++) { b++; if (b > 319) { n = 0; break; } if (get(a, b, c)) break; } n = b <= 319 && SOLID[get(a, b, c)] ? 1 : 0; } break;
      default: n = 0; }   // 눈 덮인 숲의 눈 위 나무는 아직 넣지 않음
      if (i + 1 < L.length) { for (let k = 0; k < n; k++) st.push([a, b, c, i + 1]); } else for (let k = 0; k < n; k++) any = feature(P.f, a, b, c) || any; } return any; };
  // 나무보다 먼저 놓여서 나무 자리를 막거나 난수에 영향을 주는 꽃. tz(n) = 가운데가 많이 나오는 -n~n
  const tz = n => R.int(n + 1) - R.int(n + 1), motion = (x, z) => top(x, z, v => v === 4 || SOLID[v]);
  const flower = (n, X, Z, ids) => { const on = (x, y, z) => ids.includes(E.blk_biome(x, y, z)), petals = (x, y, z, k) => { for (let i = 0; i < k; i++) { const a = x + tz(6), b = y + tz(2), c = z + tz(6); if (get(a, b, c)) continue; R.int(16); if (soil(get(a, b - 1, c))) put(a, b, c, 17); } };
    if (n.startsWith("disk_")) {   // 물가의 모래·점토·자갈 원판 (6단계): 나무가 설 흙을 바꿈
      const [cnt, r0, r1, hh, from, to] = { disk_grass: [1, 2, 6, 2, [9, 16], 7], disk_sand: [3, 2, 6, 2, [7, 9], 8], disk_clay: [1, 2, 3, 1, [9, 20], 20], disk_gravel: [1, 2, 5, 2, [7, 9], 1] }[n];
      for (let k = 0; k < cnt; k++) { const x = X + R.int(16), z = Z + R.int(16), y = col(x, z).o[(z & 15) * 16 + (x & 15)] + 1 - (to === 7 ? 1 : 0); if (get(x, y, z) !== (to === 7 ? 16 : 4) || !on(x, y, z)) continue; const r = r0 + R.int(r1 - r0 + 1); for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (a * a + c * c <= r * r) for (let b = hh; b >= -hh; b--) if (from.includes(get(x + a, y + b, z + c))) { const u = get(x + a, y + b + 1, z + c); put(x + a, y + b, z + c, to === 7 && (u === 4 || SOLID[u]) ? 9 : to); } } return; }
    if (n === "forest_rock") { for (let k = 0; k < 2; k++) { let x = X + R.int(16), z = Z + R.int(16), y = motion(x, z); if (!on(x, y, z)) continue; while (y > -61 && !(soil(get(x, y - 1, z)) || get(x, y - 1, z) === 1)) y--; if (y <= -61) continue;   // 이끼 낀 바위 (2단계 장식)
      for (let q = 0; q < 3; q++) { const a = R.int(2), b = R.int(2), c = R.int(2), t = f32(f32((a + b + c) * f32(0.333)) + 0.5); for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) for (let w = -c; w <= c; w++) if (i * i + j * j + w * w <= f32(t * t)) put(x + i, y + j, z + w, 1); x += R.int(2) - 1; y -= R.int(2); z += R.int(2) - 1; } } return; }
    if (n === "patch_waterlily") { for (let k = 0; k < 4; k++) { const x = X + R.int(16), z = Z + R.int(16), y = col(x, z).g[(z & 15) * 16 + (x & 15)] + 1; if (on(x, y, z)) for (let i = 0; i < 10; i++) { const a = x + tz(7), b = y + tz(3), c = z + tz(7), v = get(a, b - 1, c); if (!get(a, b, c) && (v === 4 || v === 19)) put(a, b, c, 22); } } return; }   // 수련잎: 맹그로브 뿌리를 막음. 높이는 장식 전의 땅
  };
  const deco = (cx, cz) => { const k = cx + "," + cz; if (done.has(k)) return; done.add(k); const X = cx * 16, Z = cz * 16, pop = BigInt.asUintN(64, (BigInt(X) * a0 + BigInt(Z) * b0) ^ seed), near = new Set(); for (let a = -2; a <= 17; a += 4) for (let c = -2; c <= 17; c += 4) near.add(E.blk_biome(X + a, floor(X + a, Z + c), Z + c));
    for (const n in D.B) { const [idx, ids] = D.B[n]; if (n !== "rooted_azalea_tree" && !ids.some(i => near.has(i))) continue; R = vRng((pop + BigInt(idx) + 90000n) & M); if (!D.P[n]) { flower(n, X, Z, ids); continue; } placed(n, X, -64, Z, (x, y, z) => ids.includes(E.blk_biome(x, y, z))); } };
  // 그 칸 맨 위에 설 수 있으면 true (PlayerSpawnFinder)
  const stand = (x, z) => { const t = top(x, z, v => v === 4 || SOLID[v]) - 1, w = surf(x, z) - 1, o = floor(x, z) - 1; if (t < -64 || (w <= t && w > o)) return false; for (let y = t + 1; y >= -64; y--) { const v = get(x, y, z); if (v === 4 || v === 19) return false; if (SOLID[v] && v !== 23) return true; } return false; };
  const spawn = (px, pz, sx, sz) => {   // px, pz: 나무를 빼고 찾은 스폰. sx, sz: 기후로 고른 청크의 모퉁이
    if (px === (sx >> 4) * 16 && pz === (sz >> 4) * 16) return [px, pz];   // 첫 칸이 바로 땅이면 볼 것 없음
    let j = 0, k = 0, u = 0, v = -1; for (let i = 0; i < 121; i++) {
      if (j >= -5 && j <= 5 && k >= -5 && k <= 5) { const cx = (sx >> 4) + j, cz = (sz >> 4) + k; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) deco(cx + a, cz + b);
        for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) { const x = cx * 16 + a, z = cz * 16 + b; if (x === px && z === pz) return [px, pz]; if (stand(x, z)) return [x, z]; } }
      if (j === k || (j < 0 && j === -k) || (j > 0 && j === 1 - k)) { const t = u; u = -v; v = t; } j += u; k += v; }
    return [px, pz]; };
  return { spawn, deco, get, free: () => E.free(bp) };
}
function featTile(E, tx, tz) { if (javaLand(E)) javaBeard(E, tx * 256, tz * 256, 256); const on = ED && GEO_J; if (on) bedBeard(E, tx * 256, tz * 256); const n = E.features_tile(tx, tz); if (on) E.beard_set(0, 0, 0, 0, 0); return n; }
function bedDch(E, x, z) { if (GEO_J) bedBeard(E, (x - 8) >> 8 << 8, (z - 8) >> 8 << 8); const n = E.bed_dchests(x, z); if (GEO_J) E.beard_set(0, 0, 0, 0, 0); return n; }
// 자료 받기: 실패하면 알리고, 실패한 것은 기억하지 않아서 다음에 다시 받음
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
function keepOK(box, key, make) { if (!box[key]) { const p = box[key] = make(); p.catch(() => { if (box[key] === p) delete box[key]; }); } return box[key]; }
const geoFiles = () => ED && verIn({ b: "26.71~" }) && jigFile(25) && jigFile(13) ? Promise.all([jigFile(25), jigFile(13), jigFile(5), "inside_bedrock"].map(q => getJSON("../jigsaw/" + q + ".json"))).then(([tc, ac, vl, is]) => ({ tc, ac, vl, is })).catch(() => undefined)
  : !ED && verIn({ j: "26.3~" }) && typeof AC_DATA !== "undefined" ? Promise.all([jigFile(25), jigFile(5), "java_land_26_4"].map(q => getJSON("../jigsaw/" + q + ".json"))).then(([tc, vl, land]) => ({ tc, vl, land, ac: AC_DATA })).catch(() => undefined) : Promise.resolve(null);
let geoP = null, geoV = -1;
function geoLoad() { const v = VER.id; if (geoV !== v || !geoP) { geoV = v; const p = geoP = geoFiles(); p.then(g => { if (g === undefined && geoP === p) geoP = null; }); } return geoP.then(g => { if (VER.id === v) GEO_J = g; return g && { tc: g.tc, ac: g.ac, vl: g.vl, land: g.land, is: g.is }; }); }   // 일꾼에게는 자료만 보냄 (조립 함수는 못 보냄)
const geoSend = w => { const v = VER.id; return geoLoad().then(g => { if (VER.id === v) w.postMessage({ type: "geo", ed: ED, g }); }); };   // 일꾼에게 조각 자료 (정동을 계산하기 전에 이것부터 기다림)
// 베드락 고대 도시: 청크 모서리 쿼트에서 Y -27(깊이는 블록 높이 그대로) 바이옴이 깊은 어둠이어야 생김 (실제 월드 231곳 전부 일치)
function srect(E, st, x0, z0, x1, z1, cap) {
  if ((st === 16 || st === 17 || st === 100 || st === 213) && javaLand(E) && (x1 - x0) * (z1 - z0) < 5e7) return javaRect(E, st, x0, z0, x1, z1, cap);
  if (ED ? st === 22 : st === 17 || st === 20) return edgeRect(E, st, x0, z0, x1, z1, cap);
  const n = E.structs_rect(st, x0, z0, x1, z1, cap); if (ED && (st === 17 || st === 213) && n > 0 && GEO_J) return bedGeodeCut(E, x0, z0, x1, z1, n, st); if (!(ED && st === 13) || n <= 0) return n;
  const A = new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4); let m = 0;
  for (let i = 0; i < n; i++) { if ((E.biome_qy ? E.biome_qy((A[i * 4] >> 4) * 16, (A[i * 4 + 2] >> 4) * 16, -27) : E.biome_at((A[i * 4] >> 4) * 16 - 4, (A[i * 4 + 2] >> 4) * 16 + 4, -27)) !== 183) continue; if (m !== i) for (let k = 0; k < 4; k++) A[m * 4 + k] = A[i * 4 + k]; m++; }
  return m;
}
// 자바 26.4: 바뀐 상자 표 2개(고대 도시, 이글루)만 작은 엔진 loot264.wasm으로 계산 (seed.wasm은 26.3 표 그대로)
let J264 = false, l264Module = null, l264Ex = null, l264P = null;
function l264Ready() { if (!l264P) l264P = (WebAssembly.compileStreaming ? WebAssembly.compileStreaming(fetch("../loot264.wasm")).catch(() => null) : Promise.resolve(null)).then(m => m || fetch("../loot264.wasm").then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b))).then(async m => { l264Module = m; const w = wasiImports(); l264Ex = w.bind((await WebAssembly.instantiate(m, w.imp)).exports); }).catch(e => { l264P = null; throw e; }); return l264P; }
function l264Read(lx, q) { const u = new Uint8Array(lx.memory.buffer, q); let n = 0; while (u[n]) n++; return new TextDecoder().decode(u.slice(0, n)); }
function l264Text(lx, table, lo, hi) { new Uint8Array(lx.memory.buffer, lx.name_ptr(), 128).set(new TextEncoder().encode(table + "\0")); return lx.has264() ? l264Read(lx, lx.loot_named(lo, hi)) : null; }
// 계산 엔진은 seed.wasm 파일에서 불러옴: 받으면서 바로 번역(compileStreaming), 안 되는 환경이면 다 받은 뒤 번역
const ready = (WebAssembly.compileStreaming ? WebAssembly.compileStreaming(fetch("../seed.wasm")).catch(() => null) : Promise.resolve(null)).then(m => m || fetch("../seed.wasm").then(r => { if (!r.ok) throw new Error("seed.wasm " + r.status); return r.arrayBuffer(); }).then(b => WebAssembly.compile(b))).then(async m => {
  wasmModule = m; { const w = wasiImports(); mainEx = w.bind((await WebAssembly.instantiate(m, w.imp)).exports); }
});

// 베드락 상자 내용물: 청크 MT로 상자 씨앗 → 베드락 상자 규칙(베드락 공식 표)으로 뽑고 빈칸에 나눠 담기
// (베드락 서버 분석 오픈소스 sapling 방식, 실제 월드의 열어 본 상자와 대조)
let BED_LOOT = bedTables();   // 고른 버전의 상자 표 (versions.js)
function bedMT(s) { const m = new Uint32Array(624); m[0] = s >>> 0; for (let i = 1; i < 624; i++) { const p = m[i - 1] ^ (m[i - 1] >>> 30); m[i] = (Math.imul(1812433253, p) + i) >>> 0; } let k = 624;
  return () => { if (k >= 624) { for (let i = 0; i < 624; i++) { const y = (m[i] & 0x80000000) | (m[(i + 1) % 624] & 0x7fffffff); m[i] = m[(i + 397) % 624] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0); } k = 0; }
    let y = m[k++]; y ^= y >>> 11; y = (y ^ ((y << 7) & 0x9d2c5680)) >>> 0; y = (y ^ ((y << 15) & 0xefc60000)) >>> 0; y ^= y >>> 18; return y >>> 0; }; }
// 상자 표의 바이옴 조건에 쓰는 태그 → 바이옴 번호. BED_AT = 지금 계산하는 상자 자리의 바이옴
const BED_TAG = { dappled_forest: [188], bamboo: [168], cherry_grove: [185], birch: [27, 155], flower_forest: [132], pale_garden: [186], swamp: [6], extreme_hills: [3, 34, 131] }; let BED_AT = -1;
function bedLootFill(tb, seed) {
  const slots = tb.startsWith("pots/") ? 0 : tb.startsWith("dispensers/") ? 9 : 27;   // 항아리는 칸에 나누지 않음
  const nx = bedMT(seed), F32 = new Float32Array(1);
  const int = n => n > 0 ? nx() % n : 0, flt = () => { F32[0] = nx() * 2.3283064365386963e-10; return F32[0]; };
  const num = v => typeof v === "number" ? (int(1), Math.max(0, v | 0)) : (v.min || 0) + int(Math.max(0, (v.max || 0) - (v.min || 0)) + 1);
  const holds = cs => (cs || []).every(c => c.condition === "random_chance" ? flt() < Math.fround(c.chance) : c.condition === "biome_has_tag" ? (BED_TAG[c.tag] || []).includes(BED_AT) === (c.operator !== "!=") : false);
  const items = [];
  const run = name => { for (const pool of BED_LOOT[name] || []) {
    if (!holds(pool.conditions)) continue;
    const n = num(pool.rolls === undefined ? 1 : pool.rolls); flt();
    for (let r = 0; r < n; r++) {
      const es = pool.entries.filter(e => holds(e.conditions)), tw = es.reduce((s, e) => s + (e.weight || 1), 0); if (tw < 1) continue;
      let at = int(tw), e = es.find(q => (at -= q.weight || 1) < 0); if (e && e.type === "loot_table") { run(e.name); continue; } if (!e || e.type !== "item") continue;
      const it = { id: e.name, count: 1 };
      for (const f of e.functions || []) { const fn = f.function;
        if (fn === "set_count" && holds(f.conditions)) it.count = num(f.count);
        else if (fn === "enchant_randomly" && holds(f.conditions)) { int(30); it.ench = 1; }
        else if (fn === "enchant_with_levels") { nx(); it.ench = 1; }   // 난수는 레벨 하나만 씀. 어떤 마법인지는 게임이 따로 정함
        else if (fn === "specific_enchants") { const q = f.enchants[0]; it.ench = 1; it.en = [q.id, q.level[0] + int(q.level[1] - q.level[0] + 1)]; }   // 신속한 잠행: 단계까지 씨앗으로 정해짐
        else if (fn === "enchant_book_for_trading") { const q = f.enchantments[int(f.enchantments.length)]; it.ench = 1; it.en = [q.name, q.min + int(q.max - q.min + 1)]; }   // 회당 보상 책: 마법과 단계까지 씨앗으로 정해짐
        else if (fn === "set_damage" || fn === "set_ominous_bottle_amplifier" || fn === "set_stew_effect" || fn === "random_aux_value") nx();
        else if (fn === "set_potion") it.potion = f.id;
        else if (fn === "exploration_map") it.map = f.destination;
        else if (fn === "set_data") it.data = num(f.data); }   // 값이 하나로 고정돼 있어도 난수를 하나 씀
      if (it.count > 1 && /^((splash_|lingering_)?potion|suspicious_stew|cake)$/.test(it.id)) for (let q = 0; q < it.count; q++) items.push({ ...it, count: 1 });   // 겹쳐지지 않는 아이템은 먼저 하나씩 나뉨
      else if (it.count > 0) items.push(it);
    }
  } };
  run(tb); if (!slots) return items;
  // 빈칸 섞기 → 여러 개짜리를 쪼개기 → 섞어서 빈칸 뒤에서부터 담기 (칸이 모자라면 남는 건 이미 담긴 칸에 합쳐짐: 월드의 꽉 찬 상자도 총개수는 그대로)
  const shuf = a => { for (let i = 1; i < a.length; i++) { const j = nx() % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } };
  const free = Array.from({ length: slots }, (_, i) => i); shuf(free);
  let split = items.filter(i => i.count > 1); const stacks = items.filter(i => i.count === 1);
  if (free.length > stacks.length) while (split.length) {
    const it = split.splice(int(split.length), 1)[0], part = int(it.count >> 1) + 1;
    for (const c of [it.count - part, part]) { const p = { ...it, count: c }; if (c > 1 && (nx() & (1 << 27))) split.push(p); else stacks.push(p); }
  }
  stacks.push(...split); shuf(stacks);
  const out = []; for (const s of stacks) out.push({ ...s, slot: free.length ? free.pop() : -1 });
  return out;
}
// 청크 씨앗 MT((a·cx + b·cz) ^ 시드)의 k번째 값 >> 1 = 상자 씨앗 (a, b는 MT(시드)의 처음 두 값을 홀수로)
function bedChunkSeed(lo, cx, cz, k) {
  lo >>>= 0; const m0 = bedMT(lo), a = (m0() >>> 1) | 1, b = (m0() >>> 1) | 1;
  const m = bedMT(((Math.imul(a, cx) + Math.imul(b, cz)) ^ lo) >>> 0); if (k < 0) return m; let v = 0; for (let i = 0; i <= k; i++) v = m(); return v;   // k < 0이면 난수 자체
}
// 베드락의 새 방식 구조물(시련의 회당·버려진 야영지·길의 잔해) 상자 씨앗: 자바와 같은 xoroshiro128++, 청크 난수 = (a·청크x + b·청크z) ^ 시드 (블록 좌표가 아닌 청크 번호, 염분값 없음)
// 상자마다 nextLong의 아래 32비트. 놓이는 순서대로 하나씩 (월드 용기 2,637개 모두 일치)
function bedChunkLongs(lo, hi, cx, cz) {
  const M = (1n << 64n) - 1n, rl = (x, k) => ((x << k) | (x >> (64n - k))) & M;
  const mix = v => { v = ((v ^ (v >> 30n)) * 0xbf58476d1ce4e5b9n) & M; v = ((v ^ (v >> 27n)) * 0x94d049bb133111ebn) & M; return v ^ (v >> 31n); };
  const rnd = s => { const q = (s & M) ^ 0x6a09e667f3bcc909n; let l = mix(q), h = mix((q + 0x9e3779b97f4a7c15n) & M);
    return () => { const r = (rl((l + h) & M, 17n) + l) & M; h ^= l; l = rl(l, 49n) ^ h ^ ((h << 21n) & M); h = rl(h, 28n); return r; }; };
  const seed = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0), g = rnd(seed), a = g() | 1n, b = g() | 1n;
  const n = rnd(((a * BigInt(cx) + b * BigInt(cz)) & M) ^ seed); return () => Number(n() & 0xffffffffn);
}
// 베드락 시련의 회당 상자: 표가 없는 통·항아리·발사기도 난수를 하나씩 씀 (호퍼는 안 씀)
function bedTCChests(D, pcs, lo, hi) {
  const g = {}, o = [];
  for (const c of piecesChests(D, pcs)) { const k = (c.x >> 4) + "," + (c.z >> 4), s = (g[k] || (g[k] = bedChunkLongs(lo, hi, c.x >> 4, c.z >> 4)))(); if (c.table) o.push([c.table, c.x, c.y, c.z, s]); }
  return o;
}
// 베드락 마을 상자: 상자 씨앗 = 상자가 있는 청크 난수의 k번째 값. k = 그 청크에 먼저 놓인 조각이 쓴 개수
// 길·끝조각 0, 상자 1, 집·중심은 그 청크를 덮는 칸 중 바닥에 땅이나 블록이 있는 칸 수 (T[].n = 빈칸이라 안 셈, T[].v = 파일에 없어서 땅이 있을 때만 셈). 식물이 먼저 놓이면 bedPlantUse로 세고, 알 수 없으면 씨앗이 없음 (-1)
// 식물 하나가 쓰는 난수 개수. R = 식물 차례부터의 청크 난수, w(x, y, z) = 그 자리의 칸 (다듬은 땅 + 먼저 놓인 조각의 블록: 0 빈칸 1 꽉 찬 블록 2 그 밖 3 흙·모래·돌 땅 4 풀·꽃 5 길·경작지 7 물·용암), put = 놓은 블록 적기. 알 수 없으면 NaN
// 규칙은 서버 파일(definitions/features)과 같음: 1/80 쓰러진 나무, 1/12 덩굴 나무, 벌집은 바이옴에 따라. 더미는 자바 BlockPileFeature, 덤불의 삼각 분포는 a%n + b%n - (n-1) (식물 245개 중 약 232개 일치. 틀리는 것은 대부분 선인장·덤불). 더미는 먼저 놓인 풀을 밀어내지 않음
function bedPlantUse(k, [X, Y, Z], r, R, w, bio, put) {
  const ox = (X & 15) + [-1, 1, 1, -1][r], oz = (Z & 15) + [-1, -1, 1, 1][r], F = 4294967296;
  if (ox < 0 || ox > 15 || oz < 0 || oz > 15) return 0;   // 상자가 뒤집혀 있어서, 한 칸 옆이 청크 밖이면 아예 안 놓임
  if (k === "f") return 1;
  if ("oaps".includes(k)) {
    // 자리: 맨 아래는 자기 칸, 중간은 반지름 1, 꼭대기 두 층은 반지름 2. 소나무가 아니면 땅은 뚫고 자람
    const ok = H => { if (w(X, Y - 1, Z) !== 3) return false; for (let y = 0; y <= H + 1; y++) { const q = y === 0 ? 0 : y >= H - 1 ? 2 : 1; for (let a = -q; a <= q; a++) for (let c = -q; c <= q; c++) { const t = w(X + a, Y + y, Z + c); if (t && !(t === 3 && k !== "p")) return false; } } return true; };
    if (k === "p") return ok(7 + R[0] % 5) ? 3 : 1;
    if (k === "a") return ok(5 + R[0] % 3 + R[1] % 3) ? R[5] % 4 === R[2] % 4 ? 6 : 8 : 2;
    const vine = R[1] % 12 === 0; if (R[0] % 80 === 0) return NaN;
    if (!ok((k === "s" ? 6 : 4) + R[2] % (k === "s" ? 4 : 3))) return vine ? NaN : 3;
    if (k === "s") return 8;
    const b = bio(X, Z, Y), bee = [1, 129].includes(b) ? 0.05 : [4, 27, 28, 132, 155, 156].includes(b) ? 0.04 : 0;
    return vine || !bee ? 15 : R[15] / F < bee ? NaN : 16;
  }
  let i = 0;
  if (k === "b") {
    for (let t = 0; t < 96; t++, i += 6) { const z = Z + R[i++] % 8 + R[i++] % 8 - 7, y = Y + R[i++] % 4 + R[i++] % 4 - 3, x = X + R[i++] % 8 + R[i++] % 8 - 7; if (w(x, y, z) === 0 && w(x, y - 1, z) === 3) { put(x, y, z, 2); i++; } }
    return i;
  }
  if (k === "c") {
    for (let t = 0; t < 10; t++) { const z = Z + R[i++] % 8 - R[i++] % 8, y = Y + R[i++] % 4 - R[i++] % 4, x = X + R[i++] % 8 - R[i++] % 8; if (w(x, y, z)) continue;
      const H = 1 + R[i + 1] % (R[i] % 3 + 1), u = w(x, y - 1, z); i += 2;
      if ((u === 3 || u === 9) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, c]) => w(x + a, y, z + c) === 0)) { for (let q = 0; q < H; q++) put(x, y + q, z, 9); i++; } }
    return i;
  }
  const a = 2 + R[i++] % 2, b = 2 + R[i++] % 2;
  for (let x = -a; x <= a; x++) for (let y = 0; y < 2; y++) for (let z = -b; z <= b; z++) {
    const A = R[i++], B = R[i++]; if (!(x * x + z * z <= A / F * 10 - B / F * 6) && !(R[i++] / F < 0.031)) continue;
    if (w(X + x, Y + y, Z + z) !== 0 || ![1, 3, 5].includes(w(X + x, Y + y - 1, Z + z))) continue;
    put(X + x, Y + y, Z + z, 1); if ("hki".includes(k)) i++; }
  return i;
}
const BED_PLANT = { plains: "oh", desert: "cccchhhh", savanna: "aaaahhhhm", taiga: "ppppkkffffb", snowy: "sssswwwwi", snowyZ: "sssswwwwiiii" };   // 마을 장식 목록에서 식물 차례: 참나무, 건초, 선인장, 아카시아, 수박, 소나무, 호박, 풀, 열매, 가문비나무, 눈, 얼음
function bedVillageChests(D, pcs, lo, E) {
  const used = {}, o = [], need = new Set(), gd = {}, vo = [], risk = {}, m = new Map(), sl = {}, hs = {};
  const at = (p, x, z) => { const q = rotPos(x, 0, z, p.rot); return [p.pos[0] + q[0], p.pos[2] + q[2]]; }, ck = (x, z) => (x >> 4) + "," + (z >> 4);
  for (const p of pcs) if (p.el.t !== "f") for (const c of D.T[p.el.l].c) need.add(ck(...at(p, c[0], c[2])));   // 상자가 있는 청크만 셈
  if (!need.size) return o;
  // 구조물 파일에 없는 바닥 칸은 게임이 그 자리에 땅이 있을 때만 셈 → 다듬은 땅에서 미리 확인 (엔진이 256칸 구역마다 동굴을 다시 계산하므로 구역끼리 모음)
  for (const p of pcs) if (p.el.t !== "f" && p.el.pr !== "t") for (const i of D.T[p.el.l].v || []) { const s = D.T[p.el.l].s, [x, z] = at(p, i / s[2] | 0, i % s[2]); if (need.has(ck(x, z))) vo.push([x, p.pos[1], z, (x >> 8) + "," + (z >> 8)]); }
  vo.sort((a, b) => a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0);
  bedVilBeard(E, pcs); const bf = E.malloc(256);
  for (const [x, y, z] of vo) { E.slice_area(x, z, 1, 1, y, bf); gd[x + "," + y + "," + z] = new Uint8Array(E.memory.buffer, bf, 1)[0] !== 1; }
  const h = (x, z) => { const u = x >> 3, w = z >> 3, k = u + "," + w; if (!hs[k]) { E.surf_area(u * 8, w * 8, 8, 8, bf, bf + 128); hs[k] = new Int16Array(E.memory.buffer, bf, 64).slice(); } return hs[k][(z & 7) * 8 + (x & 7)]; };
  const cell = (x, y, z) => { const c = m.get(x + "," + y + "," + z); if (c !== undefined) return c; const u = x >> 4, w = z >> 4, k = u + "," + y + "," + w; if (!sl[k]) { E.slice_area(u * 16, w * 16, 16, 16, y, bf); sl[k] = new Uint8Array(E.memory.buffer, bf, 256).slice(); } return [3, 0, 7, 7][sl[k][(z & 15) * 16 + (x & 15)]]; };
  const put = (x, y, z, v) => m.set(x + "," + y + "," + z, v), fs = pcs.filter(p => p.el.t === "f" && p.el.k !== "f" && need.has(ck(p.pos[0], p.pos[2])));
  // 조각의 블록: T[].o = y, z, x 순서의 칸. 숫자 = 칸 종류(8 = 파일에 없음), 뒤의 글자 = 이어지는 개수 (a = 2)
  const build = p => { const t = D.T[p.el.l], [sx, , sz] = t.s; let i = 0;
    for (const q of (t.o || "").match(/\d[a-zA-Z]?/g) || []) { let n = q.length > 1 ? "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(q[1]) + 2 : 1; if (q[0] === "8") { i += n; continue; }
      for (; n > 0; n--, i++) { const [x, z] = at(p, i % sx, (i / sx | 0) % sz), y = i / (sx * sz) | 0; m.set(x + "," + (p.el.pr === "t" ? h(x, z) - 1 + y : p.pos[1] + y) + "," + z, +q[0]); } } };
  for (const p of pcs) {
    const t = p.el.l;
    if (p.el.t === "f") {
      const cx = p.pos[0] >> 4, cz = p.pos[2] >> 4, k = cx + "," + cz, n = used[k] === undefined ? 0 : used[k];
      if (n === n && need.has(k)) { const mt = bedChunkSeed(lo, cx, cz, -1), R = []; for (let i = 0; i < n + 1400; i++) { const v = mt(); if (i >= n) R.push(v); }
        used[k] = n + bedPlantUse(p.el.k, p.pos, p.rot, R, cell, (x, z, y) => E.biome_at(x, z, y), put); if ("cb".includes(p.el.k)) risk[k] = true; }   // 선인장·덤불은 5개 중 1개쯤 틀리므로 표시
      continue;
    }
    for (const c of D.T[t].c) { const [x, z] = at(p, c[0], c[2]), k = ck(x, z), n = used[k] === undefined ? 0 : used[k]; o.push([c[3], x, p.pos[1] + c[1], z, n === n ? bedChunkSeed(lo, x >> 4, z >> 4, n) >>> 1 : -1, -1, n === n && !!risk[k]]); used[k] = n + 1; }
    if (fs.some(f => f.pos[0] + 9 >= p.bb[0] && f.pos[0] - 9 <= p.bb[3] && f.pos[2] + 9 >= p.bb[2] && f.pos[2] - 9 <= p.bb[5])) build(p);
    if (p.el.pr === "t") continue;
    const s = D.T[t].s, no = new Set(D.T[t].n), v = new Set(D.T[t].v);
    for (let i = 0; i < s[0] * s[2]; i++) { const [x, z] = at(p, i / s[2] | 0, i % s[2]), k = ck(x, z); if (need.has(k) && (v.has(i) ? gd[x + "," + p.pos[1] + "," + z] : !no.has(i))) used[k] = (used[k] === undefined ? 0 : used[k]) + 1; }
  }
  E.free(bf); E.beard_set(0, 0, 0, 0, 0); return o;
}
// 게임이 마을 둘레 땅을 다듬는 식 (월드 땅 90,417칸 중 98.4% 일치). 자바와 같은 beard_thin이지만 조각 상자를 옆으로 2칸씩 넓힘. 길·끝조각은 빠지고 장식·동물·식물(뒤집힌 상자)은 들어감
// 땅 높이 = 길에 붙은 조각은 이음새 높이, 집에 붙은 조각은 그 집의 땅 높이, 중심은 1, 식물·동물은 0. 자료는 조립할 때 첫 조각의 rg에 담음
function bedVilBeard(E, pcs) {
  const r = pcs && pcs[0] && pcs[0].rg || [], q = E.malloc(r.length * 4 + 4); new Int32Array(E.memory.buffer, q, r.length).set(r); E.beard_set(q, r.length / 8, q, 0, 0); E.free(q);
}
function bedVillagePcs(E, lo, hi, x, z, asm) {
  E.set_seed_dim(lo, hi, E.mc_wd(), 0); const f = E.subtype_flag(5, x, z);
  return asm(lo, hi, x >> 4, z >> 4, ["plains", "desert", "savanna", "taiga", "snowy"][f & 7] || "plains", (a, b) => E.wg_height(a, b), (f & 8) > 0);
}
// 베드락 지하 요새·네더 요새·엔드 도시 상자: 조각을 놓이는 순서대로 훑으며 청크마다 난수를 몇 개 썼는지 셈 → [표, x, y, z, 씨앗] (월드 상자 871개 중 867개 일치, 4개는 나란한 두 상자의 씨앗이 서로 바뀜)
// 지하 요새: 벽돌 하나마다 난수를 써서 조각마다 쓰는 개수가 정해져 있음 (청크 경계에 걸친 조각도 전체 개수). 네더 요새: 상자만 셈. 엔드 도시: 조각이 그 청크에 놓는 상자 수만큼 먼저 쓰고, 그다음이 씨앗
const BED_SH_N = { SHS: 134, SHPH: 318, SHLT: 98, SHRT: 98, SHRC: 442, SHSSD: 278, SHSD: 194, SH5C: 595, SHCC: 130, SHPR: 772, SHFC: 0 };
const BED_EC_CH = { "end_city/third_floor_2": [[6, 5, 2]], "end_city/fat_tower_top": [[3, 1, 11], [5, 1, 13]], "end_city/ship": [[5, 4, 7], [7, 4, 7]] };
function bedPieceChests(st, pcs, lo) {
  const used = {}, o = [], add = (tb, x, y, z, k) => o.push([tb, x, y, z, bedChunkSeed(lo, x >> 4, z >> 4, k) >>> 1]);
  for (const p of pcs) {
    const n = p.el.l, b = p.bb, at = ([x, y, z]) => [[b[0] + x, b[1] + y, b[2] + z], [b[3] - z, b[1] + y, b[2] + x], [b[0] + x, b[1] + y, b[5] - z], [b[0] + z, b[1] + y, b[2] + x]][p.rot & 3];
    if (st === 27) {
      const lib = n === "SHLi", tall = b[4] - b[1] > 6, c = lib ? (tall ? 1426 : 1156) : BED_SH_N[n] || 0;
      const ch = (lib ? (tall ? [[3, 3, 5], [12, 8, 1]] : [[3, 3, 5]]) : n === "SHCC" ? [[3, 2, 3]] : n === "SHRC" && p.v === 2 ? [[3, 4, 8]] : []).map(at);
      for (let cx = b[0] >> 4; cx <= b[3] >> 4; cx++) for (let cz = b[2] >> 4; cz <= b[5] >> 4; cz++) {
        const k = cx + "," + cz; used[k] = (used[k] || 0) + c;
        for (const q of ch) if (q[0] >> 4 === cx && q[2] >> 4 === cz) add(lib ? "stronghold_library" : n === "SHCC" ? "stronghold_corridor" : "stronghold_crossing", q[0], q[1], q[2], used[k]++);
      }
    } else if (st === 18) {
      if (!p.v) continue; const q = at([n === "NeSCLT" ? 3 : 1, 2, 3]), k = (q[0] >> 4) + "," + (q[2] >> 4);
      used[k] = used[k] || 0; add("nether_bridge", q[0], q[1], q[2], used[k]++);
    } else {
      const g = {};
      for (const [x, y, z] of BED_EC_CH[n] || []) { const d = [[x, z], [-z, x], [-x, -z], [z, -x]][p.rot & 3], q = [p.pos[0] + d[0], p.pos[1] + y, p.pos[2] + d[1]], k = (q[0] >> 4) + "," + (q[2] >> 4); (g[k] || (g[k] = [])).push(q); }
      for (const k in g) { const u = used[k] || 0; g[k].forEach((q, i) => add("end_city_treasure", q[0], q[1], q[2], u + g[k].length + i)); used[k] = u + 2 * g[k].length; }
    }
  }
  return o;
}
const BED_AC_TB = ["ancient_city", "ancient_city_ice_box"];   // 베드락 고대 도시 상자 종류
// 상자 자리: [표, 상자 x, 상자 z, 청크 값 순번, (씨앗 청크 x, z: 없으면 상자 청크)]
function bedSpots(lo, st, x, z) {
  const list = [];
  if (st === 14) list.push(["buried_treasure", x, z, 1]);   // 묻힌 보물: 상자 = 표시 위치 (월드 225곳 일치)
  else if (st === 1) { const cx = x + 2, cz = z + 2;   // 사막 피라미드: 가운데 둘레 4개, 남·서·북·동 순서로 2~5번째 값 (월드 피라미드 3곳 12개 일치)
    list.push(["desert_pyramid", cx, cz + 2, 1], ["desert_pyramid", cx - 2, cz, 2], ["desert_pyramid", cx, cz - 2, 3], ["desert_pyramid", cx + 2, cz, 4]); }
  else if (st === 10) {   // 약탈자 전초기지: 방향 = 지역 난수(80청크) 5번째 % 4, 상자 청크의 2번째 값 (26.71 월드 8개 1,000곳 자리 모두 일치)
    const R = c => BigInt(Math.floor((c >> 4) / 80)), m = bedMT(Number((R(x) * 341873128712n + R(z) * 132897987541n + BigInt(lo >>> 0) + 165745296n) & 0xffffffffn)); let r = 0; for (let i = 0; i < 5; i++) r = m() % 4; const o = [[1, 2], [-18, 1], [-17, -18], [2, -17]][r];
    list.push(["pillager_outpost", x + o[0], z + o[1], 1]); }
  else if (st === 4 && bedChunkSeed(lo, x >> 4, z >> 4, 1) >= 0x80000000) {   // 이글루 지하실: 방향 = 시작 청크 첫 값 % 4, 상자 씨앗 = 시작 청크의 5번째 값 (월드 이글루 11곳 일치)
    const o = [[-7, -4], [-12, -7], [-9, -12], [-4, -9]][bedChunkSeed(lo, x >> 4, z >> 4, 0) % 4];
    list.push(["igloo_chest", x + o[0], z + o[1], 4, x >> 4, z >> 4]); }
  return list;
}
// 화면에 보여 줄 자리: 베드락 이글루·피라미드·전초기지는 계산 위치(청크 가운데)에서 실제 이글루(사다리 뚜껑 자리)로 옮겨서 보여 줌 (월드 이글루 2곳 블록으로 확인)
function dispXZ(st, x, z) {
  if (typeof ED === "undefined" || !ED) return [x, z];
  if (st === 4) { const o = [[-5, -3], [-13, -5], [-11, -13], [-3, -11]][bedChunkSeed(mapState.lo, x >> 4, z >> 4, 0) % 4]; return [x + o[0], z + o[1]]; }
  if (st === 1) return [x + 2, z + 2];   // 사막 피라미드: 가운데 (상자 4개 둘레의 가운데, 월드 피라미드 3곳)
  if (st === 10) { const o = [[-15, -15], [-1, -1], [-15, -1], [-1, -15]][bedChunkSeed(mapState.lo, x >> 4, z >> 4, 2) % 4]; return [x + o[0], z + o[1]]; }   // 약탈자 전초기지: 탑 가운데 (월드 탑 블록 + 상자 방향 6곳으로 회전)
  return [x, z];
}
const BED_CAMP = ["bamboo_jungle", "birch_forest", "cherry_grove", "dappled_forest", "flower_forest", "forest", "meadow", "old_growth_birch_forest", "old_growth_pine_taiga", "old_growth_spruce_taiga", "pale_garden", "savanna", "snowy_taiga", "sparse_jungle", "swamp", "taiga", "windswept_forest", "wooded_badlands"];
const BED_SHIP = [[28,["shipwreck_supply",4,3,9],["shipwreck_map",5,3,18],["shipwreck_treasure",6,5,24]],[28,["shipwreck_supply",4,6,8],["shipwreck_map",3,6,17],["shipwreck_treasure",2,3,24]],[22,["shipwreck_supply",4,6,8],["shipwreck_map",3,6,17]],[16,["shipwreck_map",3,6,5],["shipwreck_treasure",2,3,12]],[28,["shipwreck_supply",5,4,8],["shipwreck_map",6,4,19],["shipwreck_treasure",3,3,24]],[24,["shipwreck_supply",5,4,8]],[17,["shipwreck_map",6,4,8],["shipwreck_treasure",3,3,13]],[28,["shipwreck_supply",4,3,8],["shipwreck_map",5,3,18],["shipwreck_treasure",6,5,24]],[24,["shipwreck_supply",4,3,8]],[16,["shipwreck_map",5,3,6],["shipwreck_treasure",6,5,12]]];
const bedPosHash = p => p.reduce((s, v) => { let h = 0x84222325; for (let i = 0; i < 32; i += 8) h = Math.imul(h ^ (v >>> i & 255), 0x1b3); return s ^ (h + 0x9e3779b9 + (s << 6) + (s >>> 2)); }, 0) & 7;
const workerSrc = `
// 베드락 고대 도시: 청크 모서리 쿼트에서 Y -27(깊이는 블록 높이 그대로) 바이옴이 깊은 어둠이어야 생김 (실제 월드 231곳 전부 일치)
function srect(E, st, x0, z0, x1, z1, cap) {
  if ((st === 16 || st === 17 || st === 100 || st === 213) && javaLand(E) && (x1 - x0) * (z1 - z0) < 5e7) return javaRect(E, st, x0, z0, x1, z1, cap);
  if (ED ? st === 22 : st === 17 || st === 20) return edgeRect(E, st, x0, z0, x1, z1, cap);
  const n = E.structs_rect(st, x0, z0, x1, z1, cap); if (ED && (st === 17 || st === 213) && n > 0 && GEO_J) return bedGeodeCut(E, x0, z0, x1, z1, n, st); if (!(ED && st === 13) || n <= 0) return n;
  const A = new Int32Array(E.memory.buffer, E.rect_ptr(), n * 4); let m = 0;
  for (let i = 0; i < n; i++) { if ((E.biome_qy ? E.biome_qy((A[i * 4] >> 4) * 16, (A[i * 4 + 2] >> 4) * 16, -27) : E.biome_at((A[i * 4] >> 4) * 16 - 4, (A[i * 4 + 2] >> 4) * 16 + 4, -27)) !== 183) continue; if (m !== i) for (let k = 0; k < 4; k++) A[m * 4 + k] = A[i * 4 + k]; m++; }
  return m;
}
let ex, MC, MCV = 0, ED = 0, running = false, cfg, cursor = 0n, lxM = null, lx = null;   // lx: 자바 26.4 상자 표 엔진
function wasiImports() {   // 오류 출력(fd_write)을 "다 썼다"고 답해 줘야 wasm 안에서 출력이 무한 반복되지 않음
  let mem = null; const fdw = (fd, iov, n, nw) => { if (!mem) return 0; const v = new DataView(mem.buffer); let t = 0; for (let i = 0; i < n; i++) t += v.getUint32(iov + i * 8 + 4, true); v.setUint32(nw, t, true); return 0; };
  const st = new Proxy({ fd_write: fdw }, { get: (o, k) => o[k] || (() => 0) });
  return { imp: { wasi_snapshot_preview1: st, env: st }, bind: ex => { mem = ex.memory; return ex; } }; }
const RELIEF_MAX = 16, RELIEF_2D = 64;   // 정밀 땅 높이를 쓰는 가장 큰 축척: 3D, 지도
// 정밀 땅 높이(둘레 2칸 포함 69×69) → 높이·물 여부·빛을 받는 기울기. 높이에 1000이 더해진 칸은 수면보다 낮지만 물이 없는 곳
function reliefTile(a, s) {
  const W = 69, h = new Float32Array(W * W), w = new Uint8Array(W * W), o = { h: new Float32Array(4096), sl: new Float32Array(4096), wet: new Uint8Array(4096) };
  for (let i = 0; i < W * W; i++) { const v = a[i], dry = v > 500; h[i] = dry ? v - 1000 : v; w[i] = !dry && v < 62 ? 1 : 0; }
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const k = (z + 2) * W + x + 2, i = z * 64 + x, wet = w[k], h0 = h[k];
    // 땅에서는 물을 수면 높이로, 물에서는 땅을 수면 높이로 봐서 물가의 비탈만 남김
    const H = q => wet ? (h[q] < 62 ? h[q] : 62) : (w[q] ? 62 : h[q]);
    const gx = (H(k + 1 - W) - H(k - 1 - W) + 2 * (H(k + 1) - H(k - 1)) + H(k + 1 + W) - H(k - 1 + W)) / 8, gz = (H(k + W - 1) - H(k - W - 1) + 2 * (H(k + W) - H(k - W)) + H(k + W + 1) - H(k - W + 1)) / 8;
    const c = H(k); o.h[i] = h0; o.wet[i] = wet; o.sl[i] = -((gx + gz) * .7 + (H(k + 1) + H(k + W) - 2 * c) * .3) / s * .7;
  }
  return o;
}
const I32 = () => new Int32Array(ex.memory.buffer);
const NEAR_SLOW = new Set([17, 100]); let nearReq = -1;
let GEO_J = null, geoWait = null, geoGo = null;   // 베드락 정동이 회당·고대 도시와 겹치는지 볼 조각 자료
self.addEventListener("unhandledrejection", e => setTimeout(() => { throw e.reason; }, 0));   // 계산하다 난 오류를 화면 쪽 onerror로
onmessage = async (ev) => {
  const d = ev.data;
  if (d.type === "init") {
    { const w = wasiImports(); ex = w.bind((await WebAssembly.instantiate(d.module, w.imp)).exports); }
    if (MCV) ex.set_mcv(MCV); ex.set_ed(ED); MC = ex.mc_wd(); postMessage({ type: "ready" });
  } else if (d.type === "geo") { GEO_J = d.ed === ED ? d.g : null; if (geoGo) geoGo(); }
  else if (d.type === "mcv") {   // 버전 바꾸기
    MCV = d.v; ED = d.ed || 0; GEO_J = null; if (geoGo) geoGo(); geoWait = new Promise(r => geoGo = r); if (ex) { ex.set_mcv(d.v); ex.set_ed(ED); MC = d.v; }
  } else if (d.type === "run") {
    cfg = d.cfg; cfg.dirN = BigInt(cfg.dir || 1); cursor = BigInt(cfg.start) + BigInt(d.index) * cfg.dirN;
    if (cfg.mcv) { ex.set_mcv(cfg.mcv); MC = cfg.mcv; } ex.set_ed(cfg.ed || 0); if (cfg.bloot) BED_LOOT = cfg.bloot; GEO_J = cfg.geo || null; ED = cfg.ed || 0;
    if (cfg.l264) { if (lxM !== cfg.l264) { const w = wasiImports(); lx = w.bind((await WebAssembly.instantiate(cfg.l264, w.imp)).exports); lxM = cfg.l264; } } else { lx = null; lxM = null; }
    const m = I32(); const ip = ex.ids_ptr() >> 2, yp = ex.ys_ptr() >> 2, sp = ex.sids_ptr() >> 2;
    cfg.ids.forEach((v, i) => { m[ip + i] = v; m[yp + i] = cfg.ys[i]; });
    cfg.sids.forEach((v, i) => { m[sp + i] = v; });
    running = true; if (!cfg.gpu) loop();   // GPU 검색: 그래픽카드가 고른 시드만 받아서 정확히 확인
  } else if (d.type === "list") {
    const L = d.seeds; for (let i = 0; i < L.length && running; i += 2) checkOne(L[i], L[i + 1]);
    postMessage({ type: "listdone" });
  } else if (d.type === "stop") { running = false; }
  else if (d.type === "tile" && d.cave !== undefined) {
    // 동굴 단면: 0 돌 / 1 동굴 / 2 지표 위. 동굴 칸은 그 높이의 바이옴까지
    ex.set_seed_dim(d.lo, d.hi, MC, 0);
    const step = d.s / 4, y = d.cave;
    ex.cave_slice(d.tx * 16 * d.s, d.tz * 16 * d.s, 64, 64, step, y);
    const c = new Int32Array(ex.memory.buffer, ex.cave_ptr(), 4096).slice();
    const ids = new Int32Array(4096);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const k = j * 64 + i, v = c[k];
      if (v === 0) ids[k] = y < 0 ? -11 : -10;
      else if (v === 2) ids[k] = y < 63 ? -12 : -13;
      else if (v === 4) ids[k] = -14;
      else if (v === 5) ids[k] = -15;
      else ids[k] = 5000 + ex.biome_at(d.tx * 64 * d.s + i * d.s + 2, d.tz * 64 * d.s + j * d.s + 2, y);
    }
    postMessage({ type: "tile", key: d.key, ids }, [ids.buffer]);
  }
  else if (d.type === "pv") {   // 시드 찾기 미리보기: 줄 j0..j1의 바이옴
    ex.set_seed(d.lo, d.hi, d.mc); const ids = new Int32Array((d.j1 - d.j0) * d.M);
    for (let j = d.j0; j < d.j1; j++) for (let i = 0; i < d.M; i++) ids[(j - d.j0) * d.M + i] = ex.biome_at(Math.round(d.x0 + (i + .5) * d.per), Math.round(d.z0 + (j + .5) * d.per), 256);
    postMessage({ type: "pv", req: d.req, j0: d.j0, ids }, [ids.buffer]);
  }
  else if (d.type === "v3c") {
    // 3D 동굴 조각(64칸): 2칸 간격 칸마다 돌과 맞닿은 빈 곳의 면을 만듦. 둘레 한 칸을 더 계산해서 옆 조각과 이어짐. 땅 위 지형(4칸 간격)도 같이
    ex.set_seed_dim(d.lo, d.hi, MC, 0);
    const R = 2, W = 34, Y0 = -64, NY = 132, n = ex.cave_voxt(d.x0 - R, d.z0 - R, R, Y0, NY, W), F = []; let empty = 0;
    if (n) {
      const v = new Uint8Array(ex.memory.buffer, ex.vox_ptr(), W * W * NY).slice(), bc = new Map(), hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)], col = new Map();
      // 면의 방향마다 밝기 (땅 위와 같은 빛: 위에서 비스듬히)
      const DIR = [[1, 1, 0, 0], [-1, -1, 0, 0], [W * W, 0, 1, 0], [-W * W, 0, -1, 0], [W, 0, 0, 1], [-W, 0, 0, -1]], LN = Math.hypot(.6, 1, .5), LT = DIR.map(q => .42 + .58 * Math.max(0, (-.6 * q[1] + q[2] - .5 * q[3]) / LN)), AB = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < NY; k++) for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) {
        const m = (k * W + j) * W + i, o = v[m]; if (o < 2) continue; empty++; let c = null;
        for (let q = 0; q < 6; q++) {
          if ((q === 2 && k === NY - 1) || (q === 3 && !k) || v[m + DIR[q][0]] !== 0) continue;
          if (!c) { let id = o; if (o > 3) { const bx = (d.x0 + (i - 1) * R) >> 2, bz = (d.z0 + (j - 1) * R) >> 2, y = Y0 + k * R + 1, key = ((y >> 2) + 64) * 4096 + (bx & 63) * 64 + (bz & 63); let b = bc.get(key); if (b === undefined) bc.set(key, b = ex.biome_at(bx * 4 + 2, bz * 4 + 2, y)); id = d.col[b] ? 10 + b : y < 1 ? 4 : 5; }
            c = col.get(id); if (!c) col.set(id, c = hex(id === 2 ? "3d7fd6" : id === 3 ? "ff7a1a" : id === 4 ? "b9b2a6" : id === 5 ? "e6dfcf" : d.col[id - 10])); }
          const X = i - 1, Z = j - 1, l = LT[q];
          for (const [a, b] of AB) { if (q < 2) F.push(X + 1 - q, k + a, Z + b, 0); else if (q < 4) F.push(X + a, k + 3 - q, Z + b, 0); else F.push(X + a, k + b, Z + 5 - q, 0); F.push(c[0] * l, c[1] * l, c[2] * l, 255); }
        }
      }
    }
    const M = 17, p = ex.gen_area(4, d.x0 / 4, d.z0 / 4, M, M, 64), ids = p ? new Int32Array(ex.memory.buffer, p, M * M).slice() : new Int32Array(M * M), h = new Float32Array(ex.memory.buffer, ex.relief_area ? ex.relief_area(d.x0, d.z0, M, M, 4) || ex.heights_area(d.x0 >> 2, d.z0 >> 2, M, M, 1) : ex.heights_area(d.x0 >> 2, d.z0 >> 2, M, M, 1), M * M).slice();
    for (let i = 0; i < h.length; i++) if (h[i] > 500) h[i] = 62;
    const faces = Uint8Array.from(F); postMessage({ type: "v3c", key: d.key, faces, empty, ids, hs: h }, [faces.buffer, ids.buffer, h.buffer]);
  }
  else if (d.type === "endc") {
    ex.set_seed_dim(d.lo, d.hi, MC, 1); const q = ex.end_center() >> 2, a = new Int32Array(ex.memory.buffer).slice(q, q + 151);
    postMessage({ type: "endc", req: d.req, a }, [a.buffer]);
  }
  else if (d.type === "tile") {
    ex.set_seed_dim(d.lo, d.hi, MC, d.dim);
    if (d.dim === 1) {   // 엔드: 지도 = 바이옴 색 섬, 지형 = 바이옴 색 + 섬 높이 음영
      ex.set_end_margin(d.shade ? -1 : 0);   // 음영이 없으면 섬 높이를 안 구함
      const p = ex.gen_area(d.s, d.tx * 64, d.tz * 64, 65, 65, 64), ids = new Int32Array(64 * 64); let hs = null;
      if (p) { const a = new Int32Array(ex.memory.buffer, p, 65 * 65); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const v = a[j * 65 + i]; ids[j * 64 + i] = v; } }
      else ids.fill(-1);
      if (d.shade && p) {   // 섬 높이를 섬 안쪽끼리만 두 번 고르게 펴서, 8칸 셀마다 꺾여 보이는 것을 없앰
        let h = new Float32Array(ex.memory.buffer, ex.end_hptr(), 65 * 65).slice();
        for (let pass = 0, np = d.s <= 1 ? 5 : d.s <= 4 ? 2 : 1; pass < np; pass++) { const o = new Float32Array(h);
          for (let z = 0; z < 65; z++) for (let x = 0; x < 65; x++) { const k = z * 65 + x; if (!h[k]) continue; let s = 0, n = 0;
            for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx > 64 || zz > 64) continue; const v = h[zz * 65 + xx]; if (v) { s += v; n++; } }
            o[k] = s / n; }
          h = o; }
        hs = h;
      }
      postMessage({ type: "tile", key: d.key, ids, hs }, hs ? [ids.buffer, hs.buffer] : [ids.buffer]);
      return;
    }
    // 옛 버전(층 방식)은 256칸 단위까지만 있어서, 더 넓은 단위는 256칸으로 구한 뒤 띄엄띄엄 고름
    const thin = d.s > 256 && d.dim === 0 && !ex.gpu_mode(MC, 0) ? d.s / 256 : 0;
    const p = thin ? ex.gen_area(256, d.tx * 64 * thin, d.tz * 64 * thin, 64 * thin, 64 * thin, 64) : ex.gen_area(d.s, d.tx * 64, d.tz * 64, 64, 64, d.s === 1 ? (d.dim === -1 ? 64 : 256) : (d.dim === -1 ? 16 : 64));   // 높이 y는 그 축척 단위
    let ids = p ? new Int32Array(ex.memory.buffer, p, 64 * 64) : new Int32Array(64 * 64).fill(-1);
    if (p && thin) { const a = new Int32Array(ex.memory.buffer, p, 4096 * thin * thin); ids = Int32Array.from({ length: 4096 }, (_, i) => a[((i >> 6) * thin + (thin >> 1)) * 64 * thin + (i & 63) * thin + (thin >> 1)]); }
    else ids = ids.slice();
    let hs = null, fine = 0, h3 = null; const pick = (a, W, o) => { h3 = new Int16Array(1089); for (let j = 0; j < 33; j++) for (let i = 0; i < 33; i++) { const v = a[(j * 2 + o) * W + i * 2 + o]; h3[j * 33 + i] = (v > 500 ? 62 : v) * 16; } };   // h3: 기울인 지도용 높이(1/16칸)
    if (d.shade && d.dim === 0 && d.s <= RELIEF_2D && ex.relief_area) {   // 정밀 땅 높이: 물 밑바닥까지 (62보다 낮으면 물)
      const o = d.s > 4 ? d.s >> 1 : 0, q = ex.relief_area((d.tx * 64 - 2) * d.s + o, (d.tz * 64 - 2) * d.s + o, 69, 69, d.s);   /* 칸의 가운데에서 잼 (모서리에서 재면 축소할 때마다 해안이 반 칸씩 밀림) */ if (q) { const a = new Float32Array(ex.memory.buffer, q, 69 * 69); pick(a, 69, 2); fine = reliefTile(a, d.s); fine.sea = new Uint8Array(ex.memory.buffer, ex.shore_sea(d.tx * 64 * d.s + o, d.tz * 64 * d.s + o, d.s), 4096).slice(); hs = fine.h; }
    }
    if (fine) ; else if (d.shade && d.dim === 0 && d.s === 1) {   // 블록 단위 타일: 4칸 단위 높이를 부드러운 곡선(캣멀-롬)으로 4배 늘림 → 칸마다 꺾여 보이지 않게
      const q = ex.heights_area(d.tx * 16 - 1, d.tz * 16 - 1, 20, 20, 1);
      if (q) { const h2 = new Float32Array(ex.memory.buffer, q, 20 * 20).slice(); hs = new Float32Array(65 * 65);
        const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
        for (let z = 0; z < 65; z++) for (let x = 0; x < 65; x++) {
          const fx = x / 4, fz = z / 4, x0 = Math.min(15, Math.floor(fx)) + 1, z0 = Math.min(15, Math.floor(fz)) + 1, ax = fx - (x0 - 1), az = fz - (z0 - 1);
          const row = k => cr(h2[k * 20 + x0 - 1], h2[k * 20 + x0], h2[k * 20 + x0 + 1], h2[k * 20 + x0 + 2], ax);
          hs[z * 65 + x] = cr(row(z0 - 1), row(z0), row(z0 + 1), row(z0 + 2), az);
        } }
    } else if (d.shade && d.dim === 0) {   // 음영용 높이: 반 해상도(33×33)로 구해서 사이를 채움 (4배 빠름)
      const st = d.s / 4, q = ex.heights_area(d.tx * 64 * st, d.tz * 64 * st, 33, 33, st * 2);
      if (q) { const h2 = new Float32Array(ex.memory.buffer, q, 33 * 33); hs = new Float32Array(65 * 65);
        for (let z = 0; z < 65; z++) for (let x = 0; x < 65; x++) { const x0 = x >> 1, z0 = z >> 1, x1 = Math.min(32, x0 + (x & 1)), z1 = Math.min(32, z0 + (z & 1));
          hs[z * 65 + x] = (h2[z0 * 33 + x0] + h2[z0 * 33 + x1] + h2[z1 * 33 + x0] + h2[z1 * 33 + x1]) / 4; } }
    }
    if (!h3 && hs && d.dim === 0) pick(hs, 65, 0); postMessage({ type: "tile", key: d.key, ids, hs, fine, h3 }, fine ? [ids.buffer, hs.buffer, fine.sl.buffer, fine.wet.buffer, fine.sea.buffer] : hs ? [ids.buffer, hs.buffer] : [ids.buffer]);
  } else if (d.type === "structs") {
    if (geoWait && d.types.some(t => t === 17 || (!ED && (t === 16 || t === 100 || t === 213)))) await geoWait;
    ex.set_seed_dim(d.lo, d.hi, MC, d.dim);
    const out = {};
    for (const st of d.types) {
      const n = srect(ex, st, d.x0, d.z0, d.x1, d.z1, 4096);
      if (n < 0) { out[st] = null; continue; }
      const r = ex.rect_ptr() >> 2; out[st] = Array.from(I32().slice(r, r + n * 4));
    }
    postMessage({ type: "structs", req: d.req, tx: d.tx, tz: d.tz, out });
  } else if (d.type === "near") {
    if (geoWait) await geoWait; ex.set_seed(d.lo, d.hi, MC); ex.spawn_xz(); javaSpawnFix(ex);
    let o = ex.out_ptr() >> 2; const sx = I32()[o + 80], sz = I32()[o + 81];
    const sp = ex.sids_ptr() >> 2; const m = I32(); d.types.forEach((v, i) => m[sp + i] = v);
    ex.nearest(0, d.R, 32, sx, sz, 0, d.types.length);
    o = ex.out_ptr() >> 2; const mm = I32();
    postMessage({ type: "near", req: d.req, spawn: [sx, sz], out: Array.from(mm.slice(o, o + d.types.length * 3)) });
  } else if (d.type === "entr") {
    // 동굴 입구: 256칸 타일 하나를 4칸 간격으로 훑고, 붙어 있는 칸끼리 묶어서 하나의 입구로
    if (geoWait) await geoWait; ex.set_seed_dim(d.lo, d.hi, MC, 0);
    const out = entrTile(d.tx, d.tz);
    postMessage({ type: "entr", req: d.req, tx: d.tx, tz: d.tz, out });
  } else if (d.type === "feat") {
    // 던전·용암 호수: 256칸 타일 하나
    if (geoWait) await geoWait;
    ex.set_seed_dim(d.lo, d.hi, MC, 0);
    const n = featTile(ex, d.tx, d.tz);
    const out = Array.from(new Int32Array(ex.memory.buffer, ex.feat_ptr(), n * 4));
    postMessage({ type: "feat", req: d.req, tx: d.tx, tz: d.tz, out });
  } else if (d.type === "near2") {
    // 지도 전용 구조물: 중심에서 R 안의 사각형을 훑어 가장 가까운 것
    nearReq = d.req;
    if (geoWait && d.types.some(t => t === 17 || (!ED && (t === 16 || t === 100 || t === 213)))) { await geoWait; if (nearReq !== d.req) return; }
    ex.set_seed_dim(d.lo, d.hi, MC, d.dim);
    const rows = []; let t0 = performance.now();
    for (const st of d.types) {
      if (NEAR_SLOW.has(st) || (ED && st === 20)) {   // 정동·동굴 거미·베드락 네더 화석(자바 네더 화석은 빠르고, 나누면 경계에서 빠짐): 가까운 128칸 구역부터 보다가, 더 가까운 것이 나올 수 없으면 멈춤
        let b = null;
        for (const t of tileOrder(d.cx, d.cz, d.R, 128)) {
          if (t.md > d.R || (b && t.md >= b.dd)) break;
          if (performance.now() - t0 > 12) {   // 쉬는 동안 밀린 지도 조각을 처리. 그 일이 시드를 바꿔 놓으므로 다시 넣음
            await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
            if (nearReq !== d.req) return;   // 시드·차원·버전이 바뀌면 그만둠
            t0 = performance.now(); ex.set_seed_dim(d.lo, d.hi, MC, d.dim);
          }
          const x0 = t.tx * 128, z0 = t.tz * 128, g = st === 17 && !ED ? 16 : 0;   // 자바 정동은 앞 청크에서 경계를 넘어오는 것이 있어 앞쪽 여유를 둠
          const n = srect(ex, st, x0 - g, z0 - g, x0 + 127, z0 + 127, 4096); if (n <= 0) continue;
          const r = ex.rect_ptr() >> 2, m = I32();
          for (let i = 0; i < n; i++) { const x = m[r + i*4], z = m[r + i*4 + 2], dd = Math.hypot(x - d.cx, z - d.cz); if (dd <= d.R && (!b || dd < b.dd)) b = { id: st, x, z, dist: Math.round(dd), dd }; }
        }
        if (b) rows.push({ id: b.id, x: b.x, z: b.z, dist: b.dist }); continue;
      }
      const n = srect(ex, st, d.cx - d.R, d.cz - d.R, d.cx + d.R, d.cz + d.R, 4096);
      if (n <= 0) continue;
      const r = ex.rect_ptr() >> 2, m = I32(); let best = null;
      for (let i = 0; i < n; i++) { const x = m[r + i*4], z = m[r + i*4 + 2], dd = Math.hypot(x - d.cx, z - d.cz); if (dd <= d.R && (!best || dd < best.dist)) best = { id: st, x, z, dist: Math.round(dd) }; }
      if (best) rows.push(best);
    }
    postMessage({ type: "near2", req: d.req, rows });
  } else if (d.type === "nearStop") { nearReq = -1;
  }
};
const CAV_MIN = 1;   // 동공에 물·용암이 이만큼(칸) 있으면 깃발 28번(물), 29번(용암)을 켬
function entrTile(tx, tz, lite) {
    if (javaLand(ex)) javaBeard(ex, tx * 256, tz * 256, 256); ex.cave_lite(lite ? 1 : 0); const cn = ex.cave_full(tx, tz);   // 입구와 동공을 엔진이 한 번에 (cave_full.h). 아직 안 되는 에디션·버전은 -1이라 아래의 예전 방식으로
    if (cn >= 0) { const o = new Int32Array(ex.memory.buffer, ex.cave_full_ptr(), cn * 8), r = []; for (let i = 0; i < cn; i++) r.push(o[i * 8], o[i * 8 + 1], o[i * 8 + 2], o[i * 8 + 3] | (lite ? 0 : (o[i * 8 + 5] >= CAV_MIN) << 28 | (o[i * 8 + 6] >= CAV_MIN) << 29)); return r; }
    ex.cave_entrances(tx * 64, tz * 64, 64, 64, 1);
    const a = new Int32Array(ex.memory.buffer, ex.cave_ptr(), 4096).slice();
    const seen = new Uint8Array(4096), out = [];
    for (let k = 0; k < 4096; k++) {
      if (!a[k] || seen[k]) continue;
      const st = [k]; seen[k] = 1; let n = 0, best = k, bd = 0;
      while (st.length) {
        const q = st.pop(); n++; const dep = a[q] >> 16; if (dep > bd) { bd = dep; best = q; }
        const qi = q % 64, qj = (q / 64) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ni = qi + di, nj = qj + dj; if (ni < 0 || nj < 0 || ni > 63 || nj > 63) continue;
          const nk = nj * 64 + ni; if (a[nk] && !seen[nk]) { seen[nk] = 1; st.push(nk); }
        }
      }
      if (!((n >= 3 && bd >= 12) || bd >= 20)) continue; // 얕거나 아주 작은 건 그냥 움푹 팬 곳일 가능성이 커서 뺌
      const bi = best % 64, bj = (best / 64) | 0, top = (a[best] & 0xffff) - 64;
      // 동굴 종류: 입구 바닥부터 조금 아래까지의 지하 바이옴 (1 점적석, 2 무성한, 3 깊은 어둠, 4 유황, 5 얼음)
      const ex_ = tx * 256 + bi * 4 + 2, ez_ = tz * 256 + bj * 4 + 2, bot = top;
      let kind = 0; for (let y = bot; y >= bot - 16 && y >= -60; y -= 4) { const bb = ex.biome_at(ex_, ez_, y); const kk = { 174: 1, 175: 2, 183: 3, 187: 4, 189: 5 }[bb]; if (kk) { kind = kk; break; } }
      out.push(ex_, top + bd, ez_, Math.min(255, bd) | (Math.min(4095, n) << 8) | (kind << 20));
    }
    return out;
}

// 시드 찾기 확장 조건: 지도 전용 구조물·지형. 가벼운 것부터 검사하고 하나라도 없으면 바로 탈락
const EXT_ORDER = [205, 15, 17, 204, 100, 27, 101, 18, 19, 12, 20, 102, 21, 121, 22, 201, 202, 203, 200];
function nearRect(st, cx, cz, R, filt) {
  const n = srect(ex, st, cx - R, cz - R, cx + R, cz + R, 4096);
  if (n <= 0) return null;
  const r = ex.rect_ptr() >> 2, m = I32(); let best = null;
  for (let i = 0; i < n; i++) { const x = m[r + i*4], z = m[r + i*4 + 2], dd = Math.hypot(x - cx, z - cz); if (dd <= R && (!best || dd < best.d) && (!filt || filt(m[r + i*4 + 3]))) best = { x, z, d: Math.round(dd) }; }
  return best;
}
// 반경에 걸치는 타일을 가까운 차례로. md = 그 타일에서 가장 가까운 칸까지의 거리 (가까운 구조물 목록도 같이 씀)
function tileOrder(cx, cz, R, T) {
  const t0x = Math.floor((cx - R) / T), t1x = Math.floor((cx + R) / T), t0z = Math.floor((cz - R) / T), t1z = Math.floor((cz + R) / T), tl = [];
  for (let tz = t0z; tz <= t1z; tz++) for (let tx = t0x; tx <= t1x; tx++) {
    const dx = Math.max(tx * T - cx, 0, cx - (tx * T + T - 1)), dz = Math.max(tz * T - cz, 0, cz - (tz * T + T - 1));
    tl.push({ tx, tz, md: Math.hypot(dx, dz) });
  }
  return tl.sort((a, b) => a.md - b.md);
}
// 256칸 타일 단위로 계산하는 것(던전·용암 호수·동굴 입구): 가까운 타일부터, 더 가까운 게 나올 수 없으면 멈춤
function nearTiles(cx, cz, R, getTile, T = 256) {
  let best = null;
  for (const t of tileOrder(cx, cz, R, T)) {
    if (t.md > R || (best && t.md >= best.d)) break;
    for (const [x, z] of getTile(t.tx, t.tz)) { const dd = Math.hypot(x - cx, z - cz); if (dd <= R && (!best || dd < best.d)) best = { x, z, d: dd }; }
  }
  if (best) best.d = Math.round(best.d); return best;   // 비교는 반올림하기 전의 거리로
}
const NEAR_T = 256;   // 엔진이 동굴 판 땅을 256칸 단위로 기억하므로 같은 크기로
function nearCell(st, tx, tz, cx, cz, R) {   // 구역 하나에서 반경 안에 걸친 부분만
  const x0 = tx * NEAR_T, z0 = tz * NEAR_T, n = srect(ex, st, Math.max(x0, Math.floor(cx - R)), Math.max(z0, Math.floor(cz - R)), Math.min(x0 + NEAR_T - 1, Math.ceil(cx + R)), Math.min(z0 + NEAR_T - 1, Math.ceil(cz + R)), 4096), a = n > 0 ? I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4) : [], r = []; for (let i = 0; i < a.length; i += 4) r.push([a[i], a[i + 2]]); return r;
}
// 상자 아이템: 반경 안 오버월드 구조물(폐광 제외)의 상자를 계산해서, 그 아이템이 든 가장 가까운 구조물
const LOOT_OW = [14, 1, 2, 4, 7, 10, 11, 26];
const lootCache = new Map();
function lootMatch(line, pat) {
  const f = line.split("|"); if (f[0] !== "I") return false; const id = f[1].replace("minecraft:", "");
  if (pat === "@book") return id === "book" && !!f[3];
  if (pat.startsWith("*")) return id.endsWith(pat.slice(1));
  if (pat.endsWith("*")) return id.startsWith(pat.slice(0, -1));
  return id === pat;
}
// 조립식 구조물(고대 도시·시련의 회당·마을) 상자: 지도에서 쓰는 것과 같은 조립기로 조각을 맞추고, 청크 장식 난수를 조각 순서대로 나눠 줌
const jigAsm = {};
function rdq(q) { const u = new Uint8Array(ex.memory.buffer, q); let n = 0; while (u[n]) n++; return new TextDecoder().decode(u.slice(0, n)); }
function jigLines(st, lo, hi, x, z) {
  const D = cfg.jig && cfg.jig[st]; if (!D || typeof makeAssembler === "undefined") return null;
  const asm = jigAsm[st] || (jigAsm[st] = makeAssembler(D));
  const seed = BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0));
  const VT = ["plains", "desert", "savanna", "taiga", "snowy"], VSALT = { desert: 40039, plains: 40040, savanna: 40041, snowy: 40042, taiga: 40043 };
  let pcs, salt;
  if (st === 13) { pcs = asm(seed, x >> 4, z >> 4, { startPool: "ancient_city/city_center", startJigsaw: "minecraft:city_anchor", y: -27, maxDepth: 7, maxDist: 116 }); salt = 70000; }
  else if (st === 25) { pcs = asm(seed, x >> 4, z >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: D.A }); salt = 30004; }
  else if (st === 26) { const t = ex.java_camp(x, z); if (t < 0) return [];   // 버려진 야영지: 지도의 상자 창과 같은 조립 (26.4)
    pcs = asm(seed, x >> 4, z >> 4, { startPool: "abandoned_camp/tent/" + BED_CAMP[t], y: 0, heightFn: (a, b) => ex.wg_height(a, b), projectStart: true, maxDepth: 2, maxDist: 80, hack: true }); salt = 40000 + t; }
  else { const ty = VT[ex.subtype_flag(5, x, z) & 7] || "plains", old = MC < 22;   // 1.16: 지형·섞기 방식·상자 난수 번호가 다름
    pcs = asm(seed, x >> 4, z >> 4, { startPool: "village/" + ty + "/town_centers", y: 0, heightFn: old ? (a, b) => ex.rp_height(a, b) : (a, b) => ex.wg_height(a, b), projectStart: true, maxDepth: 6, maxDist: 80, hack: true, fastutil: old }); salt = old ? 40011 : VSALT[ty]; }
  if (!pcs) return [];
  if (!jigLines.nb) jigLines.nb = ex.malloc(128);
  const seqs = {}, used = {}, out = [], ty5 = st === 5 ? VT[ex.subtype_flag(5, x, z) & 7] || "plains" : "", vf = st === 5 && cfg.vox ? villageFix(ex, lo, hi, D, cfg.vox, pcs, salt, ty5 === "desert") : null;
  for (const c of piecesChests(D, pcs)) {
    const cx = c.x >> 4, cz = c.z >> 4, k = cx + "," + cz;
    if (!seqs[k]) seqs[k] = rdq(ex.salt_longs(cx * 16, cz * 16, salt, st === 13 ? 16 : 64)).trim().split(" ");
    used[k] = used[k] || 0;
    let ls = BigInt.asUintN(64, BigInt(seqs[k][used[k]++]));
    if (!c.table && st === 13) { out.push("C|chests/ancient_city|" + c.x + "|" + c.z, "I|minecraft:golden_apple|1"); continue; }   // 도시 중심 2번의 상자: 표 없이 황금 사과 1개가 고정 (자바 26.4.1 월드 확인, 씨앗 난수는 똑같이 하나 씀)
    if (!c.table) continue;
    const tb = c.table.replace("minecraft:", "");
    // 같은 청크 앞쪽에 지형 장식 조각이 있으면 이 상자는 확실하지 않아서 뺌
    if (st === 5 && pcs.slice(0, c.piece).some(q => q.el.t === "f" && (q.pos[0] >> 4) === cx && (q.pos[2] >> 4) === cz)) {
      const v = vf && vf.chest(c); if (!v || v[1] !== null) continue; ls = v[0]; }   // 26.4: 장식까지 계산. 옆 청크에 따라 갈리는 상자만 뺌
    out.push("C|" + tb + "|" + c.x + "|" + c.z);
    if (st === 13 && lx && tb === "chests/ancient_city") { new Uint8Array(lx.memory.buffer, lx.name_ptr(), 128).set(new TextEncoder().encode(tb + "\0")); const q = lx.loot_named(Number(ls & 0xffffffffn), Number(ls >> 32n)), u = new Uint8Array(lx.memory.buffer, q); let n = 0; while (u[n]) n++; out.push(new TextDecoder().decode(u.slice(0, n)).trim()); }
    else if (st === 13) out.push(rdq(ex.loot_seed(tb === "chests/ancient_city_ice_box" ? 1 : 0, Number(ls & 0xffffffffn), Number(ls >> 32n))).trim());
    else { new Uint8Array(ex.memory.buffer, jigLines.nb, 128).set(new TextEncoder().encode(c.table + "\0")); out.push(rdq(ex.loot_named(jigLines.nb, Number(ls & 0xffffffffn), Number(ls >> 32n))).trim()); }
  }
  if (vf) vf.done();
  return out.join(String.fromCharCode(10)).split(String.fromCharCode(10));
}
// 베드락 이름표: 다른 상자에는 없어서 던전 상자에서 찾음. 가까운 128칸 구역부터 계산하고, 더 가까운 것이 나올 수 없으면 멈춤
function bedDunNear(lo, hi, cx, cz, R, pat) {
  ex.set_seed_dim(lo, hi, MC, 0);
  return nearTiles(cx, cz, R, (tx, tz) => {
    ex.feat_win(tx * 8, tz * 8, tx * 8 + 7, tz * 8 + 7);
    const n = featTile(ex, tx >> 1, tz >> 1), a = I32().slice(ex.feat_ptr() >> 2, (ex.feat_ptr() >> 2) + n * 4), r = []; ex.feat_win(1, 0, 0, 0);
    for (let i = 0; i < n * 4; i += 4) { if ((a[i + 3] & 15) !== 1) continue;
      const k = bedDch(ex, a[i], a[i + 2]), q = I32().slice(ex.out_ptr() >> 2, (ex.out_ptr() >> 2) + k * 4);
      for (let j = 0; j < k; j++) if (bedLootFill("simple_dungeon", q[j * 4 + 3] >>> 0).some(it => lootMatch("I|" + (BED_ALIAS[it.id] || it.id) + "|1|" + (it.ench ? "?" : ""), pat))) { r.push([a[i], a[i + 2]]); break; } }
    return r;
  }, 128);
}
// 베드락 폐허가 된 차원문: 틀과 상자 흑요석. 어림인 곳은 뺌
function bedRpList(lo, hi, cx, cz, R) {
  ex.set_seed_dim(lo, hi, MC, 0);
  const n = srect(ex, 11, cx - R, cz - R, cx + R, cz + R, 512), out = []; if (n <= 0) return out;
  const a = I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4);
  for (let i = 0; i < n; i++) {
    const x = a[i * 4], z = a[i * 4 + 2], d = Math.hypot(x - cx, z - cz); if (d > R) continue;
    const y = bedOP(ex, lo, hi, x, z), o = I32().slice(ex.out_ptr() >> 2, (ex.out_ptr() >> 2) + 20); if (!o[15] || o[11] >= 99) continue;
    out.push({ st: 11, x, z, d, f: [o[11], y, o[12], o[10] === 5 ? 4 : 0, 0], lines: o[16] ? [] : bedLootFill("ruined_portal", o[5] >>> 0).map(it => "I|" + (BED_ALIAS[it.id] || it.id) + "|" + it.count + "|") });
  }
  ex.set_seed_dim(lo, hi, MC, 0); return out;
}
function lootList(lo, hi, cx, cz, R) {
  ex.set_seed_dim(lo, hi, MC, 0);
  const key = lo + ":" + hi + ":" + R + ":" + MC + ":" + (lx ? 1 : 0); let list = lootCache.get(key);
  if (!list) {   // 한 시드에서 여러 아이템 조건을 걸어도 상자 계산은 한 번만
    list = [];
    if (cfg.ed) {   // 베드락: 지도의 상자 창과 같은 계산. 다를 수 있다고 표시되는 상자와 씨앗을 모르는 상자는 뺌
      if (cfg.bjig && !jigAsm.bed) { jigAsm.bed = bedACAssembler(cfg.bjig[13]); jigAsm.bed25 = makeAssembler(cfg.bjig[25]); jigAsm.bed5 = bedVillageAssembler(cfg.bjig[5]); jigAsm.bed26 = makeAssembler(cfg.bjig[26]); }
      const raw = L => L.filter(q => q[4] >= 0 && !q[6]).map(q => [q[0], q[4], q[5]]);
      for (const st of cfg.bst || [14, 1, 10, 4]) {
        ex.set_seed_dim(lo, hi, MC, 0);
        const n = srect(ex, st, cx - R, cz - R, cx + R, cz + R, 512); if (n <= 0) continue;
        const a = I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4);
        for (let i = 0; i < n; i++) {
          const x = a[i * 4], z = a[i * 4 + 2], d = Math.hypot(x - cx, z - cz); if (d > R) continue;
          const lines = [];
          const sp = st === 13 ? jigAsm.bed.assemble(lo, hi, x >> 4, z >> 4).ch.filter(q => !q.u).map(q => q.kind < 2 ? [BED_AC_TB[q.kind], q.seed] : null)   // 고대 도시: 스컬크 때문에 다를 수 있는 상자는 뺌
            : st === 25 ? bedTCChests(cfg.bjig[25], jigAsm.bed25(BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)), x >> 4, z >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: cfg.bjig[25].A }) || [], lo, hi).map(q => [q[0], q[4]])
            : st === 5 ? raw(bedVillageChests(cfg.bjig[5], bedVillagePcs(ex, lo, hi, x, z, jigAsm.bed5), lo, ex))
            : st === 26 ? raw(bedCampRaw(ex, lo, hi, x, z, cfg.bjig[26], jigAsm.bed26, cfg.bjig[25], jigAsm.bed25))
            : st === 2 ? raw(bedJungleRaw(null, lo, hi, x, z)) : st === 7 ? raw(bedShipRaw(ex, lo, hi, x, z))
            : st === 11 ? (bedOP(ex, lo, hi, x, z), I32()[(ex.out_ptr() >> 2) + 16] ? [] : [["ruined_portal", I32()[(ex.out_ptr() >> 2) + 5] >>> 0]])
            : bedSpots(lo, st, x, z).map(([tb, qx, qz, k, sx, sz]) => [tb, bedChunkSeed(lo, sx ?? qx >> 4, sz ?? qz >> 4, k) >>> 1]);
          for (const q of sp) for (const it of q ? (BED_AT = q[2] === undefined ? -1 : q[2], bedLootFill(q[0], q[1])) : [{ id: "golden_apple", count: 1 }])
            lines.push("I|" + (BED_ALIAS[it.id + ":" + it.data] || BED_ALIAS[it.id] || it.id) + "|" + it.count + "|" + (it.ench ? "?" : ""));
          list.push({ st, x, z, d, lines });
        }
      }
      if (lootCache.size > 4) lootCache.clear(); lootCache.set(key, list); return list;
    }
    for (const st of LOOT_OW.filter(s => !cfg.jig || !cfg.jig[s]).concat(cfg.jig ? Object.keys(cfg.jig).map(Number) : [])) {
      ex.set_seed_dim(lo, hi, MC, 0);
      const n = srect(ex, st, cx - R, cz - R, cx + R, cz + R, 512); if (n <= 0) continue;
      const a = I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4);
      for (let i = 0; i < n; i++) {
        const x = a[i * 4], z = a[i * 4 + 2], d = Math.hypot(x - cx, z - cz); if (d > R) continue;
        if (st === 13 || st === 25 || st === 5 || (st === 26 && cfg.jig && cfg.jig[26])) { ex.set_seed_dim(lo, hi, MC, 0); const L = jigLines(st, lo, hi, x, z); if (L) list.push({ st, x, z, d, lines: L }); continue; }
        const E2 = lx && st === 4 ? lx : ex, q = E2 === lx ? lx.igloo(lo, hi, x, z) : (javaNear(ex, st, x, z), ex.loot_struct(st, x, z, 12)), u = new Uint8Array(E2.memory.buffer, q); let k = 0; while (u[k]) k++;
        list.push({ st, x, z, d, lines: sureLoot(new TextDecoder().decode(u.slice(0, k)).split(String.fromCharCode(10))) });
      }
    }
    if (lootCache.size > 4) lootCache.clear(); lootCache.set(key, list);
  }
  return list;
}
// 자바 이름표: 폐광 상자(가까운 곳부터)와, 던전 상자를 계산할 수 있는 버전이면 던전 상자까지. 다를 수 있다고 표시되는 상자는 뺌
function javaTagNear(lo, hi, cx, cz, R, pat) {
  ex.set_seed_dim(lo, hi, MC, 0); let best = null;
  const has = t => { let u = false; return t.split(String.fromCharCode(10)).some(l => { const f = l.split("|"); if (f[0] === "C") { u = f[5] === "u"; return false; } return !u && lootMatch(l, pat); }); };
  const n = srect(ex, 15, cx - R, cz - R, cx + R, cz + R, 512), a = n > 0 ? I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4) : [], ms = [];
  for (let i = 0; i < a.length; i += 4) { const d = Math.hypot(a[i] - cx, a[i + 2] - cz); if (d <= R) ms.push([d, a[i], a[i + 2]]); }
  for (const [d, x, z] of ms.sort((p, q) => p[0] - q[0])) if ((javaNear(ex, 15, x, z), has(rdq(ex.loot_struct(15, x, z, 60))))) { best = { x, z, d: Math.round(d) }; break; }
  if (!cfg.jdun) return best;
  if (!jigLines.nb) jigLines.nb = ex.malloc(128);
  const q = nearTiles(cx, cz, best ? best.d : R, (tx, tz) => {
    const k = featTile(ex, tx, tz), t = I32().slice(ex.feat_ptr() >> 2, (ex.feat_ptr() >> 2) + k * 4), r = [];
    for (let i = 0; i < k * 4; i += 4) { if ((t[i + 3] & 15) !== 1) continue;
      const c = (javaNear(ex, 201, t[i], t[i + 2]), ex.java_dchests(t[i], t[i + 2])), v = I32().slice(ex.out_ptr() >> 2, (ex.out_ptr() >> 2) + Math.max(0, c) * 5);
      for (let j = 0; j < v.length; j += 5) { new Uint8Array(ex.memory.buffer, jigLines.nb, 128).set(new TextEncoder().encode("chests/simple_dungeon\0")); if (has(rdq(ex.loot_named(jigLines.nb, v[j + 3] >>> 0, v[j + 4] >>> 0)))) { r.push([t[i], t[i + 2]]); break; } } }
    return r;
  });
  return q || best;
}
function lootNear(lo, hi, cx, cz, R, pat) {
  if (cfg.ed && cfg.bdun && cfg.bdun.includes(pat)) return bedDunNear(lo, hi, cx, cz, R, pat);
  if (!cfg.ed && pat === "name_tag") return javaTagNear(lo, hi, cx, cz, R, pat);
  const list = lootList(lo, hi, cx, cz, R);
  let best = null;
  for (const it of list) if ((!best || it.d < best.d) && it.lines.some(l => lootMatch(l, pat))) best = { x: it.x, z: it.z, d: Math.round(it.d) };
  return best;
}
function extNear(st, lo, hi, cx, cz, R) {
  if (st === 205) { ex.set_seed_dim(lo, hi, MC, 0); const d = ex.slime_near(R, cx, cz); if (d < 0) return null; const o = ex.out_ptr() >> 2, m = I32(); return { x: m[o + 90], z: m[o + 91], d }; }
  if (st === 17 || st === 100) { ex.set_seed_dim(lo, hi, MC, 0); return nearTiles(cx, cz, R, (tx, tz) => nearCell(st, tx, tz, cx, cz, R), NEAR_T); }   // 하나에 오래 걸려서 가까운 곳부터
  if (st === 15 || st === 204) { ex.set_seed_dim(lo, hi, MC, 0); return nearRect(st, cx, cz, R); }
  // 지하 요새는 스폰에서 최소 1280칸 떨어져 생기니 반경을 1500칸으로 넓혀서 찾음
  if (st === 27 || st === 101) { ex.set_seed_dim(lo, hi, MC, 0); const d = ex.sh_near(Math.max(R, 1500), cx, cz, st === 101 ? 1 : 0); if (d < 0) return null; const o = ex.out_ptr() >> 2, m = I32(); return { x: m[o + 90], z: m[o + 91], d }; }
  if ([18, 19, 12, 20, 102].includes(st)) { ex.set_seed_dim(lo, hi, MC, -1); return nearRect(st, Math.floor(cx / 8), Math.floor(cz / 8), R); }
  if ([21, 121, 22].includes(st)) {
    ex.set_seed_dim(lo, hi, MC, 1);
    ex.end_gate1(); const q = ex.out_ptr() >> 2, m = I32(), gx = m[q + 90], gz = m[q + 91];   // 첫 번째 드래곤 관문으로 나가는 곳
    return nearRect(st, gx, gz, R);
  }
  if (st === 201 || st === 202 || st === 203) {
    ex.set_seed_dim(lo, hi, MC, 0);
    return nearTiles(cx, cz, R, (tx, tz) => { const n = featTile(ex, tx, tz), a = new Int32Array(ex.memory.buffer, ex.feat_ptr(), n * 4), r = [];
      for (let i = 0; i < n * 4; i += 4) if ((a[i + 3] & 15) === st - 200) r.push([a[i], a[i + 2]]); return r; });
  }
  if (st >= 320) { const sb = cfg.subs[st - 320]; ex.set_seed_dim(lo, hi, MC, 0);
    return nearRect(sb.st, cx, cz, R, sb.f === "basement" ? (f => (f & 1) === 1) : sb.f === "zombie" ? (f => (f & 8) === 8) : (f => (f & 7) === sb.f)); }
  if (st >= 300) return lootNear(lo, hi, cx, cz, R, cfg.lootItems[st - 300]);
  if (st === 200) {   // 큰 동굴 입구만
    ex.set_seed_dim(lo, hi, MC, 0);
    return nearTiles(cx, cz, R, (tx, tz) => { const o = entrTile(tx, tz, 1), r = [];
      for (let i = 0; i < o.length; i += 4) { if (((o[i + 3] >> 8) & 4095) >= 40) r.push([o[i], o[i + 2]]); } return r; });
  }
  return null;
}
// 스피드런 조건: 가벼운 것(네더 요새)부터, 하나라도 안 맞으면 바로 탈락
function srCheck(lo, hi, cx, cz) {
  const s = cfg.sr, cols = [], chests = []; let fo = null;
  if (s.fo || s.ba) {
    ex.set_seed_dim(lo, hi, MC, -1);
    const nx = Math.floor(cx / 8), nz = Math.floor(cz / 8);
    if (s.ba) {   // 보루 잔해 조건이 있으면: 반경 안 요새 중 보루가 가까이 있는 것
      const n = srect(ex, 18, nx - (s.fo || 1000), nz - (s.fo || 1000), nx + (s.fo || 1000), nz + (s.fo || 1000), 256); if (n <= 0) return null;
      const a = I32().slice(ex.rect_ptr() >> 2, (ex.rect_ptr() >> 2) + n * 4), fl = [];
      for (let i = 0; i < n; i++) { const d = Math.hypot(a[i*4] - nx, a[i*4+2] - nz); if (d <= (s.fo || 1000)) fl.push({ x: a[i*4], z: a[i*4+2], d: Math.round(d) }); }
      fl.sort((p, q) => p.d - q.d); let ba = null;
      for (const f of fl) { const b = nearRect(19, f.x, f.z, s.ba); if (b) { fo = f; ba = b; break; } }
      if (!ba) return null;
      cols.push(fo, ba);
    } else { fo = nearRect(18, nx, nz, s.fo); if (!fo) return null; cols.push(fo); }
  }
  if (s.sh) {
    ex.set_seed_dim(lo, hi, MC, 0); const d = ex.sh_near(s.sh, cx, cz, 0); if (d < 0) return null;
    const o = ex.out_ptr() >> 2, m = I32(); cols.unshift({ x: m[o + 90], z: m[o + 91], d });
  }
  if (s.rp) {   // 폐허가 된 차원문 틀: (필요한 흑요석 - 그 차원문 상자 흑요석)이 가장 적은 것
    const list = cfg.ed ? bedRpList(lo, hi, cx, cz, s.itR) : lootList(lo, hi, cx, cz, s.itR); let best = null;
    if (!cfg.ed) ex.set_seed_dim(lo, hi, MC, 0);
    for (const L of list) { if (L.st !== 11) continue;
      const need = cfg.ed ? L.f[0] : ex.rp_frame(L.x, L.z); if (need < 0 || need >= 99) continue;
      const o = I32(), q = ex.out_ptr() >> 2, [y, cry, vp, risk] = cfg.ed ? L.f.slice(1) : [o[q + 100], o[q + 104], o[q + 101], o[q + 113]];
      if (s.rpW && vp === 4) continue;   // 물 밑 차원문 빼기
      let ob = 0; for (const l of L.lines) { const f = l.split("|"); if (f[0] === "I" && f[1].replace("minecraft:", "") === "obsidian") ob += +f[2] || 1; }
      const left = Math.max(0, need - ob);
      if (left <= s.rpN && (!best || left < best.left || (left === best.left && L.d < best.d))) best = { x: L.x, z: L.z, d: Math.round(L.d), left, need, ob, cry, y, risk, L };
    }
    if (!best) return null;
    cols.push({ x: best.x, z: best.z, d: best.d, t: (best.left ? best.left + ' manquants' : 'Peut être allumé') + ' <span class="sub">(' + best.d + ' blocs, il manque au cadre ' + best.need + '' + (best.cry ? ' · obsidienne pleureuse ' + best.cry : '') + ', obsidienne du coffre ' + best.ob + (best.risk ? ', jusqu’à ' + best.risk + ' de plus peuvent se perdre' : '') + ')</span>' });
    chests.push([11, best.x, best.z]);
  }
  if (s.items.length) {
    const list = lootList(lo, hi, cx, cz, s.itR), used = new Set();
    for (const it of s.items) {
      let cnt = 0, far = 0, nst = 0;
      for (const L of list) { let c = 0; for (const l of L.lines) { const f = l.split("|"); if (f[0] === "I" && f[1].replace("minecraft:", "") === it.k) c += +f[2] || 1; }
        if (c) { cnt += c; nst++; far = Math.max(far, L.d); used.add(L); } }
      if (cnt < it.n) return null;
      cols.push({ x: 0, z: 0, d: Math.round(far), t: cnt + ' <span class="sub">(structures ' + nst + ', la plus loin ' + Math.round(far) + ' blocs)</span>' });
    }
    for (const L of used) chests.push([L.st, L.x, L.z]);
  }
  return { cols, chests };
}
const rnd = new Uint32Array(2);
function checkOne(lo, hi) {
  const n = cfg.ids.length, ns = cfg.sids.length;
  // 스피드런: 네더 요새가 원점 근처에 없으면 스폰 계산 전에 바로 탈락 (스폰은 원점에서 멀어야 수백 칸이라 네더로는 수십 칸)
  if (cfg.sr && cfg.sr.fo && !cfg.sr.ba) { ex.set_seed_dim(lo, hi, MC, -1); if (!nearRect(18, Math.floor(cfg.cx / 8), Math.floor(cfg.cz / 8), cfg.sr.fo + (cfg.spawn ? 64 : 0))) return; }
  if (ex.test_seed(lo, hi, MC, n, cfg.R, cfg.step, cfg.cx, cfg.cz, cfg.spawn, cfg.fast, ns)) {
    let cx = cfg.cx, cz = cfg.cz;
    if (cfg.xs.length) {
      if (cfg.spawn) { ex.spawn_xz(); const o = ex.out_ptr() >> 2; cx = I32()[o + 80]; cz = I32()[o + 81]; }
      const xr = {}; let ok = true;
      for (const st of cfg.xs) { const b = extNear(st, lo, hi, cx, cz, cfg.R); if (!b) { ok = false; break; } xr[st] = b; }
      if (!ok) return;
      ex.set_seed(lo, hi, MC);
      cfg.xres = xr;
    }
    let srr = null;
    if (cfg.sr) {
      let sx = cfg.cx, sz = cfg.cz;
      if (cfg.spawn) { ex.set_seed(lo, hi, MC); ex.spawn_xz(); const o = ex.out_ptr() >> 2; sx = I32()[o + 80]; sz = I32()[o + 81]; }
      srr = srCheck(lo, hi, sx, sz); if (!srr) return;
      ex.set_seed(lo, hi, MC);
    }
    ex.nearest(n, cfg.R, Math.max(8, cfg.step >> 1), cfg.cx, cfg.cz, cfg.spawn, ns);
    const o = ex.out_ptr() >> 2; const m = I32();
    const base = Array.from(m.slice(o, o + (n + ns) * 3)), out = base.slice(0, n * 3);
    // 검사는 빠른 스폰 추정으로, 결과는 정확한 스폰으로 다시 재서, 반경 경계에서 어긋나면(-1) 뺌
    { let miss = false; for (let q = 0; q < n + ns; q++) if (base[q * 3 + 2] < 0) miss = true; if (miss) return; }
    // 열 순서는 고른 순서(cfg.order) 그대로: 기본 구조물은 nearest 결과, 확장 조건은 위에서 찾은 값
    let k = 0; for (const st of cfg.order) { if (cfg.xs.includes(st)) { const b = cfg.xres[st]; out.push(b.x, b.z, b.d); } else { out.push(base[(n + k) * 3], base[(n + k) * 3 + 1], base[(n + k) * 3 + 2]); k++; } }
    postMessage({ type: "hit", lo, hi, out, center: [m[o + 80], m[o + 81]], sr: srr });
  }
}
function loop() {
  if (!running) return;
  let checked = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < 120) {
    let lo, hi;
    if (cfg.mode === "random") { crypto.getRandomValues(rnd); lo = rnd[0]; hi = rnd[1]; }
    else { const s = BigInt.asUintN(64, cursor); lo = Number(s & 0xffffffffn); hi = Number(s >> 32n); cursor += BigInt(cfg.stride) * cfg.dirN; }
    checked++;
    checkOne(lo, hi);
  }
  postMessage({ type: "progress", checked });
  setTimeout(loop, 0);
}`;
const workerURL = URL.createObjectURL(new Blob([workerSrc, "\nlet BED_LOOT = {}; const BED_ALIAS = " + JSON.stringify(BED_ALIAS) + ";\n" + "let BED_AT = -1; const BED_AC_TB = " + JSON.stringify(BED_AC_TB) + ", BED_TAG = " + JSON.stringify(BED_TAG) + ", BED_CAMP = " + JSON.stringify(BED_CAMP) + ", BED_SHIP = " + JSON.stringify(BED_SHIP) + ", BED_PLANT = " + JSON.stringify(BED_PLANT) + ", bedPosHash = " + bedPosHash + ";\n" + [bedMT, bedLootFill, bedChunkSeed, bedSpots, bedACAssembler, bedChunkLongs, bedTCChests, bedGeodeCut, bedGeoPcs, bedBeard, bedVilPcs, bedInside, bedOP, bedRoof, javaPcs, javaBeard, edgeRect, javaRect, "const javaLand = " + javaLand + ";", javaNear, javaSpawnFix, javaTrees, featTile, bedDch, bedVillageAssembler, bedPlantUse, bedVilBeard, bedVillageChests, bedVillagePcs, bedRect, bedCampRaw, bedJungleRaw, bedShipOrder, bedShipRaw, vRng, villageFix, sureLoot].join("\n") + "\n", typeof JIG_SRC === "string" ? JIG_SRC : ""], { type: "text/javascript" }));

const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("ko-KR");
const seedStr = (lo, hi) => BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)).toString();
function parseSeed(text) {
  const t = String(text).trim();
  if (/^-?\d+$/.test(t)) { try { const b = BigInt(t); if (b >= -(2n ** 63n) && b < 2n ** 63n) return BigInt.asUintN(64, b); } catch (e) {} }
  if (!t) return 0n;
  let h = 0; for (let i = 0; i < t.length; i++) h = (Math.imul(31, h) + t.charCodeAt(i)) | 0; // Java String.hashCode
  return BigInt.asUintN(64, BigInt(h));
}
const split = u => [Number(u & 0xffffffffn), Number(u >> 32n)];

/* ---------------- tabs ---------------- */
var PH = { on: false, cur: null, top: 0, bot: 0 };   // 휴대폰 지도 화면의 상태 (맨 아래에서 만듦). top, bot: 위아래로 가려지는 높이
const TABS = ["map", "search", "research"], TAB_ID = { map: ["tabMap", "viewMap"], search: ["tabSearch", "viewSearch"], research: ["tabResearch", "viewResearch"] };
const INK_DIM = "linear-gradient(90deg, var(--ink) 50%, var(--dim) 50%)", DIM_INK = "linear-gradient(90deg, var(--dim) 50%, var(--ink) 50%)";
function paintTab(b, img, pos, anim) { b.style.transition = anim ? "" : "none"; b.style.backgroundImage = img; b.style.backgroundPosition = pos; }
function showTab(which) {
  const map = which === "map";
  const was = TABS.find(t => !$(TAB_ID[t][1]).hidden) || "map";
  if (was !== which) {   // 오른쪽 탭으로 가면 오른쪽에서, 왼쪽 탭으로 가면 왼쪽에서 밀려 들어옴
    const right = TABS.indexOf(which) > TABS.indexOf(was), cls = right ? "inR" : "inL";
    [$(TAB_ID[which][1]), document.querySelector(`.hdesc[data-for="${which}"]`)].forEach(el => { el.classList.remove("inR", "inL"); void el.offsetWidth; el.classList.add(cls); el.addEventListener("animationend", () => el.classList.remove(cls), { once: true }); });
    // 글자색이 가는 방향으로 옮겨 가도록: 떠나는 탭과 들어오는 탭의 그라데이션을 방향에 맞게 먼저 바꿔 두고 움직임
    const L = $(TAB_ID[was][0]), E = $(TAB_ID[which][0]);
    if (document.querySelector(".htitle.pill")) {} else if (right) { paintTab(L, DIM_INK, "100% 0", false); paintTab(E, INK_DIM, "100% 0", false); }
    else { paintTab(L, INK_DIM, "0% 0", false); paintTab(E, DIM_INK, "0% 0", false); }
    if (!document.querySelector(".htitle.pill")) { void L.offsetWidth;
    const to = right ? "0% 0" : "100% 0";
    paintTab(L, L.style.backgroundImage, to, true); paintTab(E, E.style.backgroundImage, to, true); }
  }
  document.querySelectorAll(".hdesc").forEach(p => p.hidden = p.dataset.for !== which);
  document.querySelector(".hseed").hidden = !map;   // 시드 입력은 지도에서만 (찾기는 버전만)
  document.querySelector(".hver").hidden = which === "research";   // 연구 탭에는 버전 고르기도 필요 없음
  TABS.forEach(t => { $(TAB_ID[t][0]).setAttribute("aria-selected", t === which ? "true" : "false"); $(TAB_ID[t][1]).hidden = t !== which; });
  placePill(true);
  if (map) { if (!mapState.loaded) openMapSeed($("mapSeed").value); else resizeMap(); }
}
function placePill(anim) {   // 탭 글자 뒤 진한 사각형을 고른 탭 자리로 (글자 모양대로만 보임)
  const h = document.querySelector(".htitle.pill"); if (!h) return;
  const b = h.querySelector('button[aria-selected="true"]'); if (!b) return;
  if (!anim) h.classList.add("still");
  h.style.setProperty("--px", b.offsetLeft - h.clientLeft + "px"); h.style.setProperty("--pw", b.offsetWidth + "px");
  if (!anim) { void h.offsetWidth; h.classList.remove("still"); }
}
window.addEventListener("resize", () => placePill(false));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placePill(false));
$("tabSearch").addEventListener("click", () => showTab("search"));
$("tabMap").addEventListener("click", () => showTab("map"));
$("tabResearch").addEventListener("click", () => showTab("research"));

/* ---------------- search: chips ---------------- */
let selected = [], selS = [];
var renderChips = function () {
  const el = $("chips"); el.innerHTML = ""; let lastG = "";
  const gord = [...new Set(BIOMES.map(b => b.g))];
  const blist = BIOMES.slice().sort((a, b) => gord.indexOf(a.g) - gord.indexOf(b.g) || a.name.localeCompare(b.name, "ko"));
  const bOk = b => !(b.id >= 0 && b.id < 256) || typeof mainEx === "undefined" || !mainEx || !mainEx.biome_ok || mainEx.biome_ok(b.id);
  for (const b of blist) {
    if (!bOk(b)) continue;   // 고른 버전에 없는 바이옴
    if (b.g !== lastG) { lastG = b.g; const h = document.createElement("div"); h.className = "grp"; h.textContent = b.g; el.appendChild(h); }
    const c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.title = b.en || "";
    c.setAttribute("aria-pressed", selected.includes(b.id) ? "true" : "false");
    c.innerHTML = `<span class="sw" style="background:${colorOf(b)}"></span>${b.name}`;
    c.addEventListener("click", () => { if (running) return; if (selected.includes(b.id)) selected = selected.filter(x => x !== b.id); else if (selected.length < 8) selected.push(b.id); renderChips(); });
    el.appendChild(c);
  }
  const s = $("schips"); s.innerHTML = "";
  const snm = st => SEARCH_NAME[st.id] || st.name;
  let lastSG = "";
  for (const st of SEARCH_STRUCTS.slice().sort((a, b) => SEARCH_GROUPS.indexOf(SEARCH_GROUP(a.id)) - SEARCH_GROUPS.indexOf(SEARCH_GROUP(b.id)) || snm(a).localeCompare(snm(b), "ko"))) {
    if (!verOK(st.id)) continue;   // 고른 버전에 없는 구조물
    const g = SEARCH_GROUP(st.id);
    if (g !== lastSG) { lastSG = g; const h = document.createElement("div"); h.className = "grp"; h.textContent = g; s.appendChild(h); }
    const c = document.createElement("button"); c.type = "button"; c.className = "chip";
    c.setAttribute("aria-pressed", selS.includes(st.id) ? "true" : "false");
    if (SLOW_ST.has(st.id)) c.title = "Lourd à calculer. Le choisir seul ralentit beaucoup la recherche. Avec d’autres conditions, pas de souci : il ne tourne que sur les graines qui les passent.";
    c.innerHTML = `${iconTag(st.id, 16)}${snm(st)}${SLOW_ST.has(st.id) ? ' <span class="tag">Lent</span>' : ""}`;
    c.addEventListener("click", () => { if (running) return; if (selS.includes(st.id)) selS = selS.filter(x => x !== st.id); else if (selS.length < 8) selS.push(st.id); renderChips(); });
    s.appendChild(c);
  }
  $("bCount").textContent = `${selected.length}/8`; $("sCount").textContent = `${selS.length}/8`;
}
// 시드 찾기에서 고른 것·설정 기억
const SEARCH_KEYS = ["radius", "target", "center", "cx", "cz", "mode", "start", "fast"];
function saveSearchSet() { try { const o = { selected, selS }; for (const k of SEARCH_KEYS) { const el = $(k); o[k] = el.type === "checkbox" ? el.checked : el.value; } localStorage.setItem("searchSet2", JSON.stringify(o)); } catch (e) {} }
function rangeHint() { $("rangeHint").textContent = `Vérifie tous les 32 blocs dans un rayon de ${$("radius").value || 500} blocs autour du point de référence, avec autant de cœurs que possible, jusqu’à trouver ${$("target").value || 10} graines.`; }
try { const o = JSON.parse(localStorage.getItem("searchSet2") || "null");
  if (o) { if (Array.isArray(o.selected)) selected = o.selected.filter(id => BIOMES.some(b => b.id === id)); if (Array.isArray(o.selS)) selS = o.selS.filter(id => SEARCH_STRUCTS.some(st => st.id === id));
    for (const k of SEARCH_KEYS) if (o[k] !== undefined) { const el = $(k); if (el.type === "checkbox") el.checked = !!o[k]; else el.value = o[k]; }
    $("cx").disabled = $("cz").disabled = $("center").value !== "coord"; if (typeof searchFieldVis === "function") searchFieldVis(); } } catch (e) {}
for (const k of SEARCH_KEYS) $(k).addEventListener("change", () => { if (k === "radius") $("radius").value = Math.max(50, Math.min(5000, +$("radius").value || 500)); if (k === "target") $("target").value = Math.max(1, Math.min(200, Math.round(+$("target").value || 10))); rangeHint(); saveSearchSet(); });
rangeHint();
const _renderChips0 = renderChips; renderChips = function () { _renderChips0(); saveSearchSet(); };
renderChips();
$("bNone").addEventListener("click", () => { if (running) return; selected = []; renderChips(); });
$("sNone").addEventListener("click", () => { if (running) return; selS = []; renderChips(); });

// ---------- 스피드런 조건 ----------
const SR_ITEMS = [ { k: "flint_and_steel", n: 1, on: 1 }, { k: "obsidian", n: 2, on: 1 }, { k: "flint", n: 1 }, { k: "fire_charge", n: 1 }, { k: "iron_ingot", n: 3 }, { k: "gold_ingot", n: 5 } ];
function srItemName(k) { return (typeof koItem === "function" && koItem(k)) || k; }
$("srItems").innerHTML = SR_ITEMS.map((it, i) => `<div class="srrow"><label><input type="checkbox" id="srI${i}"${it.on ? " checked" : ""}> ${srItemName(it.k)}</label><span><input type="number" id="srN${i}" min="1" max="64" value="${it.n}"> ou plus</span></div>`).join("");
const SR_KEYS = ["srOn", "srSh", "srShR", "srFo", "srFoR", "srBa", "srBaR", "srRp", "srRpN", "srRpW", "srItR", ...SR_ITEMS.flatMap((it, i) => ["srI" + i, "srN" + i])];
const SR_BED = [' blocs', 'Parmi les portails en ruine dans le rayon ci-dessous, trouve ceux qui, après avoir comblé les trous et les blocs d’obsidienne pleureuse du cadre avec l’obsidienne du coffre du portail, gardent au plus ce nombre de trous. Les 4 coins du cadre ne sont pas nécessaires pour l’allumer et ne comptent pas. Les portails au résultat seulement approximatif sont ignorés. Bedrock est pris en charge à partir de la 26.71.', 'Les objets de coffre additionnent le vrai butin des coffres de ces structures, avec les tables de butin de Bedrock : @. Les coffres signalés comme pouvant différer ne sont pas comptés. Non inclus : #. Bedrock est pris en charge à partir de la 26.71.'];   // 베드락: 반경 뒤 글자, 안내
function srSync() {
  $("srBox").hidden = !$("srOn").checked;
  const bOK = verOK(19); $("srBaRow").hidden = $("srBaHint").hidden = !bOK;
  const lOK = can("etc", "srItems");
  document.querySelectorAll("#srItems, #srBox .srrow.items, #srItHint").forEach(e => e.hidden = !lOK);
  const rOK = can("etc", "srPortal"), row = $("srItRow"), hint = $("srRpHint");
  if (row) {
    row.hidden = !lOK && !rOK; const b = row.querySelector("b"), u = row.querySelector("span").lastChild;
    if (!row._t) row._t = [b.textContent, u.data, hint.innerHTML];
    b.textContent = lOK ? row._t[0] : SBY[11].name; u.data = lOK ? row._t[1] : SR_BED[0]; hint.innerHTML = ED ? SR_BED[1] : row._t[2];
    const ih = $("srItHint"), nm = L => L.map(i => SBY[i].name).join(", "); if (!ih._t) ih._t = ih.innerHTML; ih.innerHTML = ED ? SR_BED[2].replace("@", nm([11, 7, 14, 1, 2, 10, 4, 26, 5, 13, 25])).replace("#", nm([201, 27, 15])) : ih._t;
  }
  $("srRpRow").hidden = $("srRpHint").hidden = $("srRpWRow").hidden = !rOK;
  document.querySelectorAll("#srBox .srrow").forEach(r => { const c = r.querySelector("input[type=checkbox]"); if (c) r.classList.toggle("off", !c.checked); });
  try { const o = {}; for (const k of SR_KEYS) { const el = $(k); o[k] = el.type === "checkbox" ? el.checked : el.value; } localStorage.setItem("srSet", JSON.stringify(o)); } catch (e) {}
}
try { const o = JSON.parse(localStorage.getItem("srSet") || "null"); if (o) for (const k of SR_KEYS) if (o[k] !== undefined && $(k)) { const el = $(k); if (el.type === "checkbox") el.checked = !!o[k]; else el.value = o[k]; } } catch (e) {}
for (const k of SR_KEYS) $(k).addEventListener("change", srSync);
srSync();
function srConfig() {
  if (!$("srOn").checked) return null;
  const num = (id, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(+$(id).value || d)));
  const sr = { sh: $("srSh").checked ? num("srShR", 1300, 3000, 1700) : 0, fo: $("srFo").checked ? num("srFoR", 16, 1000, 150) : 0,
    ba: verOK(19) && $("srBa").checked ? num("srBaR", 16, 1000, 150) : 0, itR: num("srItR", 50, 1000, 300),
    rp: can("etc", "srPortal") && $("srRp").checked ? 1 : 0, rpN: num("srRpN", 0, 20, 0), rpW: $("srRpW").checked ? 1 : 0,
    items: !can("etc", "srItems") ? [] : SR_ITEMS.map((it, i) => ({ k: it.k, n: num("srN" + i, 1, 999, it.n), on: $("srI" + i).checked })).filter(it => it.on) };
  if (!sr.sh && !sr.fo && !sr.ba && !sr.rp && !sr.items.length) return null;
  return sr;
}
function srCols(sr) {
  const c = [];
  if (sr.sh) c.push({ kind: "s", id: 27, name: "Fort", sr: "sh" });
  if (sr.fo || sr.ba) c.push({ kind: "s", id: 18, name: "Forteresse du Nether (coords du Nether)", dim: -1, sr: "fo", nw: 1 });
  if (sr.ba) c.push({ kind: "s", id: 19, name: "Vestiges de bastion (depuis la forteresse)", dim: -1, sr: "ba", nw: 1 });
  if (sr.rp) c.push({ kind: "s", id: 11, name: "Cadre de portail en ruine", sr: "rp", nw: 1 });
  for (const it of sr.items) c.push({ kind: "i", id: it.k, name: `${srItemName(it.k)} ${it.n}+`, sr: "it", nw: 1 });
  return c;
}

// 베드락: 찾는 아이템이 상자 표에 아예 없는 구조물은 계산하지 않음 (지도에 보이는 상자 전체가 아니라 찾는 아이템만 필요)
const BED_LOOT_ST = [[14, /^buried_treasure$/], [1, /^desert_pyramid$/], [10, /^pillager_outpost$/], [4, /^igloo_chest$/], [2, /^jungle_temple$/], [7, /^shipwreck_/], [11, /^ruined_portal$/], [26, /abandoned_camp/], [5, /village/], [13, /^ancient_city/], [25, /trial_chambers/]];
function bedLootStructs(p) {
  const hit = e => { const id = BED_ALIAS[e.name] || e.name; return e.type === "item" && (p === "@book" ? id === "book" : p.startsWith("*") ? id.endsWith(p.slice(1)) : p.endsWith("*") ? id.startsWith(p.slice(0, -1)) : id === p); };
  const has = n => (BED_LOOT[n] || []).some(q => q.entries.some(e => e.type === "loot_table" ? has(e.name) : hit(e)));
  return BED_LOOT_ST.filter(([st, re]) => (st === 13 && p === "golden_apple") || Object.keys(BED_LOOT).some(n => re.test(n) && has(n))).map(q => q[0]);
}

/* ---------------- search: run ---------------- */
let running = false, workers = [], results = [], cols = [], checkedTotal = 0, t0 = 0, target = 10, selIndex = -1;
function setState(on, text) { $("state").classList.toggle("on", on); $("stateText").textContent = text; }
function colDefs(bids, sids) { return [...bids.map(id => ({ kind: "b", ...BIOMES.find(b => b.id === id) })), ...sids.map(id => ({ kind: "s", ...SBY[id], name: SEARCH_NAME[id] || SBY[id].name }))]; }
function colSwatch(c) { if (c.kind === "i") return `<span class="sw" style="background:#e08a2c"></span>`; return c.kind === "s" ? iconTag(c.id, 16) : `<span class="sw" style="background:${colorOf(c)}"></span>`; }

function renderTable() {
  const t = $("results");
  if (!results.length) { t.innerHTML = `<tr><td class="empty">Aucune graine trouvée pour l’instant. Choisissez des conditions et lancez une recherche.</td></tr>`; return; }
  const bySeed = $("resSort").value !== "dist";
  const sorted = results.map((r, i) => ({ r, i })).sort((a, b) => bySeed ? (a.r.example - b.r.example) || (BigInt(a.r.seed) < BigInt(b.r.seed) ? -1 : BigInt(a.r.seed) > BigInt(b.r.seed) ? 1 : 0) : a.r.worst - b.r.worst);
  const hc = results[results.length - 1].cols;
  let h = `<thead><tr><th></th><th>Graine</th><th>Point de référence</th>${hc.map(c => `<th>${c.name}</th>`).join("")}<th>Plus loin</th></tr></thead><tbody>`;
  for (const { r, i } of sorted) {
    h += `<tr class="row${i === selIndex ? " sel" : ""}" data-i="${i}">`+`<td class="act"><button class="mini" type="button" data-copy="${r.seed}">Copier</button> <button class="mini" type="button" data-map="${i}">Carte</button> <button class="mini" type="button" data-save="${i}">${isSaved(r.seed) ? "Enregistrée" : "Enregistrer"}</button></td><td><span class="seed">${r.seed}</span>${r.example ? '<span class="tag">Exemple</span>' : ""}</td><td class="num">${r.spawn ? "Apparition " : ""}(${r.center[0]}, ${r.center[1]})</td>`;
    r.pts.forEach(p => { h += `<td class="num">${p.t ? p.t : p.d < 0 ? "-" : `${fmt(p.d)} blocs <span class="sub">(${p.x}, ${p.z})</span>`}</td>`; });
    h += `<td class="num">${fmt(r.worst)} blocs</td></tr>`;
  }
  t.innerHTML = h + "</tbody>";
}
/* 검색이 끝나면 표의 맨 위 시드를 골라 미리보기에 띄우고 표를 맨 위로 */
function selectTopResult() {
  const row = $("results").querySelector("tr.row"); if (!row) return;
  const i = +row.dataset.i; if (i !== selIndex) { selIndex = i; renderTable(); drawPreview(results[i]); }
  const w = $("results").closest(".tablewrap"); if (w) { w.scrollTop = 0; w.scrollLeft = 0; }
}
// 찾은 시드 저장 (이 브라우저에 남음)
function loadSaved() { try { const a = JSON.parse(localStorage.getItem("savedSeeds") || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function storeSaved(a) { try { localStorage.setItem("savedSeeds", JSON.stringify(a)); } catch (e) {} }
function isSaved(seed) { return loadSaved().some(v => v.seed === String(seed)); }
function renderSaved() {
  const a = loadSaved(), t = $("savedSeeds"); $("savedCount").textContent = a.length ? `${a.length}` : "";
  if (!a.length) { t.innerHTML = `<tr><td class="empty">Appuyez sur « Enregistrer » sur un résultat pour le garder ici. Il reste même si vous rouvrez le site.</td></tr>`; return; }
  t.innerHTML = `<thead><tr><th>Graine</th><th>Conditions</th><th>Enregistrée le</th><th></th></tr></thead><tbody>` + a.map((v, i) => `<tr><td><span class="seed">${v.seed}</span></td><td>${(v.what || "").replace(/[<&]/g, "")}</td><td class="num">${v.when || ""}</td><td><button class="mini" type="button" data-scopy="${i}">Copier</button> <button class="mini" type="button" data-smap="${i}">Carte</button> <button class="mini" type="button" data-sdel="${i}">Supprimer</button></td></tr>`).join("") + "</tbody>";
}
$("savedSeeds").addEventListener("click", e => {
  const a = loadSaved(), b = e.target.closest("button"); if (!b) return;
  if (b.dataset.scopy !== undefined) navigator.clipboard.writeText(a[+b.dataset.scopy].seed).then(() => { b.textContent = "Copié"; setTimeout(() => b.textContent = "Copier", 1200); }).catch(() => {});
  if (b.dataset.smap !== undefined) { const sd = a[+b.dataset.smap].seed; $("mapSeed").value = sd; showTab("map"); openMapSeed(sd); }
  if (b.dataset.sdel !== undefined) { a.splice(+b.dataset.sdel, 1); storeSaved(a); renderSaved(); renderTable(); }
});
renderSaved();
$("results").addEventListener("click", (e) => {
  const sv = e.target.closest("[data-save]");
  if (sv) { e.stopPropagation(); const r = results[+sv.dataset.save], a = loadSaved(), k = a.findIndex(v => v.seed === String(r.seed));
    if (k >= 0) a.splice(k, 1); else { const d = new Date(); a.unshift({ seed: String(r.seed), what: (r.cols || []).map(c => c.name).join(", "), when: `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` }); }
    storeSaved(a); renderSaved(); renderTable(); return; }
  const c = e.target.closest("[data-copy]");
  if (c) { e.stopPropagation(); navigator.clipboard.writeText(c.dataset.copy).then(() => { c.textContent = "Copié"; setTimeout(() => c.textContent = "Copier", 1200); }).catch(() => { c.textContent = "Copiez à la main"; }); return; }
  const mp = e.target.closest("[data-map]");
  if (mp) { e.stopPropagation(); const r = results[+mp.dataset.map]; openResultMap(r); return; }
  const row = e.target.closest("tr.row");
  if (row) { selIndex = +row.dataset.i; renderTable(); drawPreview(results[selIndex]); }
});
/* 결과를 큰 지도로: 시드 찾기는 오버월드 조건이라 항상 오버월드로, 보기는 결과 창에서 고른 지도/지형 */
async function openResultMap(r) {
  if (r.cfg.ver !== undefined && r.cfg.ver !== VER.id) await setVersion(r.cfg.ver, false);
  $("mapSeed").value = r.seed; showTab("map");
  if (v3.on) set3D(false);
  if (mapState.dim !== 0) setDim(0);
  const vm = $("resView").value; if (viewMode !== vm) setViewMode(vm);
  await openMapSeed(r.seed);
}
try { const v = localStorage.getItem("resView"); if (v === "flat" || v === "shade") $("resView").value = v; const s = localStorage.getItem("resSort"); if (s === "seed" || s === "dist") $("resSort").value = s; } catch (e) {}
$("resView").addEventListener("change", e => { try { localStorage.setItem("resView", e.target.value); } catch (er) {} });
$("resSort").addEventListener("change", e => { try { localStorage.setItem("resSort", e.target.value); } catch (er) {} renderTable(); });
$("pvOpen").addEventListener("click", async () => { const r = results[selIndex]; if (!r) return; await openResultMap(r);
  if (PV.r === r) { mapState.cx = PV.cx; mapState.cz = PV.cz; mapState.bpp = clampB(Math.max(1, PV.span / Math.max(300, viewRect().W))); scheduleDraw(); } });   // 미리보기에서 보던 곳을 그대로 큰 지도로

function addResult(lo, hi, out, cfg, example, center, cdefs, sr) {
  const nb = cdefs.filter(c => !c.sr).length;
  const pts = cdefs.map((c, k) => k < nb ? ({ x: out[k*3], z: out[k*3+1], d: out[k*3+2] }) : (sr && sr.cols[k - nb]) || { d: -1 });
  const r = { lo, hi, seed: seedStr(lo, hi), pts, worst: Math.max(0, ...pts.filter((p, k) => !cdefs[k].nw).map(p => p.d)), chests: sr ? sr.chests : [], cfg, cols: cdefs, example: !!example, center: center || [cfg.cx, cfg.cz], spawn: !!cfg.spawn };
  results.push(r);
  $("found").textContent = fmt(results.filter(x => !x.example).length);
  if (selIndex < 0 || results[selIndex].example) { selIndex = results.length - 1; drawPreview(r); }
  renderTable();
}

// 미리보기: 작은 지도처럼 끌기·확대 가능, 바이옴 이름은 마우스를 올리거나 누르면 보임
const PV = { r: null, cx: 0, cz: 0, span: 0 };
let pvSize = 1; try { pvSize = +localStorage.getItem("pvSize") || 1; } catch (e) {}
function biomeName(id) { const b = BIOMES.find(v => v.id === id); return b ? b.name : (typeof KO !== "undefined" && BIOME_EN && KO.b[BIOME_EN[id]]) || "Biome inconnu"; }
var BIOME_EN = null;
// 미리보기 바이옴 계산은 지도 워커들에게 줄 단위로 나눠 맡기고, 다 오면 그림 (화면이 멈추지 않게)
let pvJob = null;
function drawPreview(r, keepView) {
  if (!r || !mainEx) return;
  if (r.cfg.ver !== undefined && r.cfg.ver !== VER.id) {   // 찾은 뒤에 버전을 바꿨으면, 결과를 찾은 버전으로 되돌려서 보여 줌
    if (!drawPreview.sw) { drawPreview.sw = true; setVersion(r.cfg.ver, true).finally(() => { drawPreview.sw = false; drawPreview(r, keepView); }); }
    return; }
  if (!keepView || PV.r !== r) { PV.r = r; PV.cx = r.center[0]; PV.cz = r.center[1]; PV.span = r.cfg.R * 2.3; }
  const N = $("preview").width, M = Math.min(N, 200), cx = PV.cx, cz = PV.cz, span = PV.span, per = span / M;
  const job = { req: (pvJob ? pvJob.req : 0) + 1, r, cx, cz, span, M, ids: new Int32Array(M * M), left: 0 };
  if (pvJob && pvJob.left > 0) { pvJob.next = job; return; }   // 계산 중이면 끝난 뒤 마지막 요청만 이어서
  pvStart(job);
}
function pvStart(job) {
  pvJob = job;
  ensureMapWorkers().then(() => {
    if (pvJob !== job) return;
    const nw = mapWorkers.length, rows = Math.ceil(job.M / nw), per = job.span / job.M;
    job.left = 0;
    for (let k = 0; k < nw; k++) { const j0 = k * rows, j1 = Math.min(job.M, j0 + rows); if (j0 >= j1) continue; job.left++;
      mapWorkers[k].postMessage({ type: "pv", req: job.req, lo: job.r.lo, hi: job.r.hi, mc: MCV, M: job.M, j0, j1, x0: job.cx - job.span / 2, z0: job.cz - job.span / 2, per }); }
  });
}
function pvGot(d) {
  const job = pvJob; if (!job || d.req !== job.req) return;
  job.ids.set(d.ids, d.j0 * job.M);
  if (--job.left > 0) return;
  paintPreview(job);
  if (job.next) { const n = job.next; job.next = null; n.req = job.req + 1; pvStart(n); }
}
function paintPreview(job) {
  const r = job.r; if (!r) return;
  const cv = $("preview"), ctx = cv.getContext("2d"), N = cv.width;
  const R = r.cfg.R, cx = job.cx, cz = job.cz, span = job.span, M = job.M;
  const off = drawPreview.off || (drawPreview.off = document.createElement("canvas")); off.width = off.height = M;
  const octx = off.getContext("2d"), img = octx.createImageData(M, M), cnt = new Map();
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const b = job.ids[j * M + i];
    cnt.set(b, (cnt.get(b) || 0) + 1);
    const hex = COLORS[b] || "888888"; const k = (j * M + i) * 4;
    img.data[k] = parseInt(hex.slice(0, 2), 16); img.data[k+1] = parseInt(hex.slice(2, 4), 16); img.data[k+2] = parseInt(hex.slice(4, 6), 16); img.data[k+3] = 255;
  }
  octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, N, N);
  const pp = span / N, toPx = (x, z) => [(x - (cx - span / 2)) / pp, (z - (cz - span / 2)) / pp];
  const [ox, oz] = toPx(r.center[0], r.center[1]);
  ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.arc(ox, oz, R / pp, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.moveTo(ox - 6, oz); ctx.lineTo(ox + 6, oz); ctx.moveTo(ox, oz - 6); ctx.lineTo(ox, oz + 6); ctx.stroke();
  r.pts.forEach((p, k) => {
    const c = r.cols[k]; if (p.d < 0 || c.kind === "i" || (c.kind === "s" && c.dim)) return; const [px, py] = toPx(p.x, p.z);
    ctx.lineWidth = 2; ctx.strokeStyle = "#111";
    if (c.kind === "s") { ctx.imageSmoothingEnabled = false; ctx.drawImage(ICONS[c.id], Math.round(px - 9), Math.round(py - 9), 18, 18); }
    else { ctx.fillStyle = colorOf(c); ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  });
  for (const [st, x, z] of r.chests || []) { const [px, py] = toPx(x, z); if (ICONS[st]) ctx.drawImage(ICONS[st], Math.round(px - 9), Math.round(py - 9), 18, 18); }
  $("pvTitle").textContent = `Aperçu · graine ${r.seed}`;
  $("legend").innerHTML = r.cols.map((c, k) => `<div>${colSwatch(c)}${c.name}: ${r.pts[k].t ? r.pts[k].t.replace(/<[^>]+>/g, "") : r.pts[k].d < 0 ? "-" : `${fmt(r.pts[k].d)} blocs, (${r.pts[k].x}, ${r.pts[k].z})`}</div>`).join("")
    + `<div style="color:var(--muted)">Zone visible : environ ${fmt(Math.round(span))} blocs de large · centre (${Math.round(cx)}, ${Math.round(cz)})</div>`;
  const tot = M * M, list = [...cnt.entries()].sort((a, c) => c[1] - a[1]).filter(([, n]) => n / tot >= 0.005);
  $("pvBiomes").innerHTML = `<div class="hint" style="width:100%">Biomes visibles</div>` + list.map(([b, n]) => `<span><i style="background:#${COLORS[b] || "888888"}"></i>${biomeName(b)} ${Math.round(n / tot * 100) || "<1"}%</span>`).join("");
}
{ // 미리보기 조작: 끌기 옮기기, 휠·두 손가락 확대, 마우스 올리면(누르면) 바이옴 이름
  const cv = $("preview"), pts = new Map(); let drag = null, pinch = null, moved = false, raf = 0;
  const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; drawPreview(PV.r, true); }); };
  const world = (e) => { const b = cv.getBoundingClientRect(); return [PV.cx - PV.span / 2 + (e.clientX - b.left) / b.width * PV.span, PV.cz - PV.span / 2 + (e.clientY - b.top) / b.height * PV.span]; };
  const tip = (e) => { if (!PV.r) return; const [x, z] = world(e); mainEx.set_seed(PV.r.lo, PV.r.hi, mainEx.mc_wd()); const b = mainEx.biome_at(Math.round(x), Math.round(z), 256);
    const t = $("pvTip"); t.hidden = false; t.textContent = `${biomeName(b)} · X ${Math.round(x)}\u00a0 Z ${Math.round(z)}`; };
  const zoom = (f) => { PV.span = Math.max(64, Math.min(40000, PV.span * f)); redraw(); };
  let pvMulti = false;
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = false; if (pts.size >= 2) pvMulti = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null; } else drag = [e.clientX, e.clientY]; });
  cv.addEventListener("pointermove", e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 0) zoom(pinch / d); pinch = d; moved = true; return; }
    if (drag && PV.r) { const bx = cv.getBoundingClientRect(), dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      if (moved) { PV.cx -= dx / bx.width * PV.span; PV.cz -= dy / bx.height * PV.span; drag = [e.clientX, e.clientY]; redraw(); } return; }
    if (e.pointerType === "mouse") tip(e);
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { if (!moved && !pvMulti) tip(e); drag = null; pvMulti = false; } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") $("pvTip").hidden = true; });
  cv.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2); }, { passive: false });
  $("pvIn").onclick = () => zoom(1 / 1.4); $("pvOut").onclick = () => zoom(1.4); $("pvReset").onclick = () => { if (PV.r) drawPreview(PV.r); };
  const setSize = f => { pvSize = f; document.documentElement.style.setProperty("--pvs", f); const n = Math.round(320 * f); cv.width = cv.height = n;
    document.querySelectorAll("[data-pvs]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.pvs === f ? "true" : "false")); try { localStorage.setItem("pvSize", f); } catch (e) {} if (PV.r) drawPreview(PV.r, true); };
  document.querySelectorAll("[data-pvs]").forEach(b => b.onclick = () => setSize(+b.dataset.pvs));
  setSize(pvSize);
}

/* 순서대로 찾기: 일꾼마다 속도가 달라서, 개수를 채워도 뒤처진 일꾼이 앞쪽 시드를 아직 못 봤을 수 있음.
 * 자리(off) = 시작 시드에서 몇 번째인지. front() 앞쪽은 모두 확인이 끝난 곳 */
let seq = null;
function seqNew(cfg, nW) {
  const start = BigInt(cfg.start), dir = BigInt(cfg.dir);
  const q = { mode: $("mode").value, done: new Array(nW).fill(0), pos: 0n, pend: Array.from({ length: nW }, () => []), next: null };
  q.off = r => BigInt.asUintN(64, (BigInt(r.seed) - start) * dir);
  q.seed = off => start + off * dir;
  q.front = i => cfg.gpu ? (q.pend[i].length && q.pend[i][0] < q.pos ? q.pend[i][0] : q.pos) : BigInt(i) + BigInt(q.done[i]) * BigInt(nW);
  q.frontAll = () => q.done.map((_, i) => q.front(i)).reduce((m, v) => v < m ? v : m);
  q.last = () => results.map(q.off).sort((a, b) => a < b ? -1 : a > b ? 1 : 0)[target - 1];   // 앞에서부터 target번째 결과의 자리
  return q;
}
/* 앞에서부터 target개가 확정됐으면 그것만 남기고 true */
function seqFull(q) {
  if (results.length < target) return false;
  const last = q.last(); if (q.frontAll() <= last) return false;
  results = results.filter(r => q.off(r) <= last); selIndex = -1; q.next = last + 1n;
  $("found").textContent = fmt(results.length); renderTable();
  return true;
}
let startBusy = false, searchId = 0;   // searchId: 검색 번호 (멈추거나 다시 찾으면 바뀜)
async function start() {
  if (running || startBusy) return;   // 준비 중에 또 눌러도 검색이 겹치지 않게
  startBusy = true; $("go").disabled = true;
  const st = { on: false }; let err = false;
  try { await start0(st); } catch (e) { err = true; }
  if (!st.on) { startBusy = false; $("go").disabled = false; if (err) setState(false, "Une erreur s’est produite pendant le calcul."); }
  else if (err && running && st.id === searchId) stop("Une erreur s’est produite pendant le calcul.");
}
async function start0(st) {
  const sr = srConfig();
  if (!selected.length && !selS.length && !sr) { setState(false, "Choisissez au moins une condition de biome, de structure ou de speedrun."); return; }
  await ready; const ver0 = VER;
  const cdefs = colDefs(selected, selS).concat(sr ? srCols(sr) : []);
  const bcols = cdefs.filter(c => c.kind === "b");
  const cfg = {
    ids: bcols.map(c => c.id), ys: bcols.map(c => c.y), sids: selS.filter(id => !EXT_SET.has(id)), order: selS.slice(),
    xs: EXT_ORDER.filter(id => selS.includes(id)), lootItems: LOOT_ITEMS, subs: SUB_SEARCH,
    R: Math.max(64, Math.min(5000, +$("radius").value || 500)), step: +$("step").value,
    cx: Math.round(+$("cx").value || 0), cz: Math.round(+$("cz").value || 0),
    spawn: $("center").value === "spawn" ? 1 : 0, fast: $("fast").checked ? 1500 : 0,
    mode: $("mode").value === "random" ? "random" : "seq", dir: $("mode").value === "down" || $("mode").value === "big" ? -1 : 1, start: seedStart(), mcv: MCV, ed: ED, sr, ver: VER.id, bloot: ED ? BED_LOOT : null, jdun: !ED && can("loot", 201),
  };
  cfg.geo = await geoLoad();
  if (J264) { await l264Ready(); cfg.l264 = l264Module; }   // 자바 26.4 상자 표 엔진을 일꾼에게도
  // 상자 아이템 조건이 있으면 조립식 구조물(고대 도시·시련의 회당·마을) 상자도 계산 (지금은 최신 버전 데이터만 있음)
  const needLoot = selS.some(id => id >= 300 && id < 320) || (sr && (sr.items.length || sr.rp));
  if (needLoot && !ED && verIn({ j: "26.3~" }) && typeof AC_DATA !== "undefined") {
    setState(true, "Téléchargement des données de pièces de structures…");
    const [tv, tt] = await Promise.all([jigsawData(jigFile(5)), jigsawData(jigFile(25))]);
    cfg.jig = { 13: AC_DATA, 25: tt.d, 5: tv.d }; if (jigFile("v5")) cfg.vox = await villageBlocks(); if (jigFile(26)) cfg.jig[26] = (await jigsawData(jigFile(26))).d;
  } else if (needLoot && ED && can("loot", 13)) { const [a, t] = await Promise.all([getJSON("../jigsaw/" + jigFile(13) + ".json"), jigsawData(jigFile(25))]), [v, c] = await Promise.all([jigsawData(jigFile(5)), jigsawData(jigFile(26))]); cfg.bjig = { 13: a, 25: t.d, 5: v.d, 26: c.d }; const L = selS.filter(id => id >= 300 && id < 320).map(id => LOOT_ITEMS[id - 300]).concat(sr ? sr.items.map(it => it.k) : []), Q = L.map(bedLootStructs), S = new Set(Q.flat());
    cfg.bst = BED_LOOT_ST.map(q => q[0]).filter(st => S.has(st)); cfg.bdun = L.filter((_, i) => !Q[i].length); }
  else if (needLoot && !ED && jigFile(5)) {   // 1.16.1: 마을만 (그 버전 설계도)
    setState(true, "Téléchargement des données de pièces de structures…");
    cfg.jig = { 5: (await jigsawData(jigFile(5))).d };
  }
  if (VER !== ver0) { setState(false, "Arrêté."); return; }   // 준비하는 동안 버전을 바꿈
  target = Math.max(1, Math.min(200, +$("target").value || 10));
  const nW = Math.max(1, Math.min(32, +$("threads").value || 4)); cfg.stride = nW;
  const sq = seq = cfg.mode === "random" ? null : seqNew(cfg, nW);
  results = []; selIndex = -1; checkedTotal = 0; t0 = performance.now();
  $("checked").textContent = "0"; $("found").textContent = "0"; $("rate").textContent = "0"; renderTable();
  running = true; startBusy = false; st.on = true; const my = st.id = ++searchId; $("go").disabled = true; $("stop").disabled = false;
  setState(true, "Recherche…");
  workers = [];
  window.__lastCfg = cfg; gpuRunId++;
  const useG = gpuUsable(cfg) && await gpuInit() && GPUS.ok; if (my !== searchId) return;   // 그래픽카드를 준비하는 동안 멈춤
  cfg.gpu = !!useG; t0All = performance.now();
  if (useG) setState(true, "Recherche… (carte graphique" + (GPUS.name ? ": " + GPUS.name : "") + ")");
  let readyN = 0;
  for (let i = 0; i < nW; i++) {
    const w = new Worker(workerURL); workers.push(w);
    w.onerror = () => { if (running && my === searchId) stop("Une erreur s’est produite pendant le calcul."); };
    w.onmessage = (ev) => {
      const d = ev.data;
      if (d.type === "ready") { w.postMessage({ type: "run", cfg, index: i }); if (cfg.gpu && ++readyN === nW) gpuRun(cfg, nW).catch(() => { if (my !== searchId) return; GPUS.ok = false; stop("La carte graphique a rencontré un problème et la recherche s’est arrêtée. Désactivez la recherche par carte graphique et réessayez."); }); }
      else if (d.type === "progress" && !cfg.gpu) {
        if (sq) sq.done[i] += d.checked;
        checkedTotal += d.checked; $("checked").textContent = fmt(checkedTotal);
        $("rate").textContent = fmt(Math.round(checkedTotal / Math.max((performance.now() - t0) / 1000, .001)));
      } else if (d.type === "hit" && running && !(sq && results.length >= target && sq.off({ seed: seedStr(d.lo, d.hi) }) > sq.last())) {
        addResult(d.lo, d.hi, d.out, cfg, false, d.center, cdefs, d.sr);
        if (!sq && results.length >= target) stop("Arrêté après avoir trouvé assez de graines.");
      } else if (d.type === "listdone" && sq) sq.pend[i].shift();
      if (sq && running && seq === sq && d.type !== "ready" && seqFull(sq)) stop("Arrêté après avoir trouvé assez de graines.");
    };
    w.postMessage({ type: "init", module: wasmModule });
  }
}

/* ---------------- GPU 검색 ----------------
 * 그래픽카드가 시드 묶음을 먼저 훑어(스폰·기후 1차·실제 바이옴) 통과한 것만 CPU 일꾼에게 넘기고,
 * CPU가 지금과 똑같이 정확히 확인함 (그래서 결과는 언제나 정확). 그래픽카드가 없거나 안 되면 예전 방식 */
const GPUS = { ok: null, dev: null, pipe: null, name: "" };
function gpuInit() { if (!GPUS.init) GPUS.init = gpuInit0(); return GPUS.init; }   // 미리 준비와 검색 시작이 겹쳐도 한 번만
async function gpuInit0() {
  try {
    if (!navigator.gpu || GPU_WGSL.length < 100) throw new Error("no webgpu");
    const ad = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!ad) throw new Error("no adapter");
    const info = ad.info || {}; GPUS.name = [info.vendor, info.architecture].filter(Boolean).join(" ");
    if (/swiftshader|llvmpipe/i.test(GPUS.name + (info.description || "")) && !window.__gpuSoft) throw new Error("software");
    GPUS.dev = await ad.requestDevice();
    GPUS.dev.lost.then(info => { GPUS.ok = false; GPUS.init = null; window.__gpuLost = info && info.message; });
    GPUS.dev.onuncapturederror = ev => { window.__gpuErr = (window.__gpuErr || "") + ev.error.message + "\n"; };
    const mod = GPUS.dev.createShaderModule({ code: GPU_WGSL });
    const ci = await mod.getCompilationInfo(); if (ci.messages.some(m => m.type === "error")) throw new Error("wgsl");
    GPUS.pipe = await GPUS.dev.createComputePipelineAsync({ layout: "auto", compute: { module: mod, entryPoint: "main" } });
    GPUS.ok = true;
  } catch (e) { GPUS.ok = false; }
  return GPUS.ok;
}
function gpuUsable(cfg) { return $("useGpu").checked && cfg.ids.length >= 1 && cfg.ids.length <= 8 && mainEx && mainEx.gpu_mode(MCV, ED) > 0; }
let t0All = 0;
/* 그래픽카드 준비: 조건(바이옴·범위·빠른 검색)을 버퍼에 올리고 계산 묶음을 만듦 */
function gpuPrep(cfg) {
  const ex = mainEx, dev = GPUS.dev;
  ex.set_mcv(MCV); ex.set_ed(ED);
  const n = cfg.ids.length; { const m = new Int32Array(ex.memory.buffer), ip = ex.ids_ptr() >> 2; cfg.ids.forEach((v, i) => m[ip + i] = v); }
  const C = new Uint32Array(64);
  const tn = ex.gpu_tree(MCV); const tree = new Int32Array(ex.memory.buffer, ex.gpu_buf(), tn).slice();
  const sn = ex.gpu_spline(); const spl = new Float32Array(ex.memory.buffer, ex.gpu_buf(), sn * 38).slice(); const root = new Int32Array(ex.memory.buffer, ex.gpu_buf() + sn * 38 * 4, 1)[0];
  const masks = new Uint32Array(8 * 8); cfg.ids.forEach((id, i) => { ex.gpu_mask(id); masks.set(new Uint32Array(ex.memory.buffer, ex.gpu_buf(), 8), i * 8); });
  // 빠른 검색 범위 (CPU prefilter와 같음)
  const rng = new Float32Array(6 * 9 * 2), box = new Float32Array(6 * 9 * 2).map((_, q) => q & 1 ? 1e18 : -1e18), need = new Uint32Array(6), IMIN = -2147483648, IMAX = 2147483647;
  ex.prefilter_info(MCV, n); { const o = new Int32Array(ex.memory.buffer, ex.out_ptr(), 128).slice();
    for (let i = 0; i < n; i++) { const has = o[i * 13], L = o.slice(i * 13 + 1, i * 13 + 13);
      for (let p = 0; p < 6; p++) { if (has && (L[2 * p] !== IMIN || L[2 * p + 1] !== IMAX)) need[p] |= 1 << i;
        rng[(p * 9 + i) * 2] = L[2 * p] === IMIN ? -1e18 : L[2 * p] - (cfg.fast || 0); rng[(p * 9 + i) * 2 + 1] = L[2 * p + 1] === IMAX ? 1e18 : L[2 * p + 1] + (cfg.fast || 0);
        // 지점마다 미리 거르는 범위: 빠른 검색일 때만 (같은 여유), 아니면 거르지 않음
        const on = cfg.fast && has, TM = 200; box[(p * 9 + i) * 2] = on && L[2 * p] !== IMIN ? L[2 * p] - TM : -1e18; box[(p * 9 + i) * 2 + 1] = on && L[2 * p + 1] !== IMAX ? L[2 * p + 1] + TM : 1e18; } } }
  const ylist = []; const yidx = cfg.ys.map(y => { let k = ylist.indexOf(y); if (k < 0 && ylist.length < 4) { ylist.push(y); k = ylist.length - 1; } return k < 0 ? 0 : k; });
  C[4] = n; C[5] = cfg.R; C[6] = cfg.step; C[7] = cfg.cx >>> 0; C[8] = cfg.cz >>> 0; C[9] = cfg.spawn ? ex.gpu_mode(MCV, ED) : 0; C[10] = cfg.fast ? 1 : 0;
  C[11] = ylist.length; ylist.forEach((y, k) => C[12 + k] = y >>> 0); yidx.forEach((k, i) => C[16 + i] = k);
  for (let p = 0; p < 6; p++) C[24 + p] = need[p];
  C[30] = root; C[31] = tree[0]; C[32] = tree[1]; for (let i = 0; i < 8; i++) C[33 + i] = tree[3 + i]; C[41] = tree[11];
  const CAP = 8192, MCAP = 1 << 18; C[42] = CAP;
  const mk = d => { const b = dev.createBuffer({ size: Math.max(16, d.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); dev.queue.writeBuffer(b, 0, d); return b; };
  const cBuf = mk(C), outBuf = dev.createBuffer({ size: (1 + CAP * 2) * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const rdBuf = dev.createBuffer({ size: (1 + CAP * 2) * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const all = [cBuf, mk(rng), mk(tree.slice(12)), mk(spl), mk(masks), outBuf, null, null, null, mk(box)];
  const bg = dev.createBindGroup({ layout: GPUS.pipe.getBindGroupLayout(0), entries: [0, 1, 2, 3, 4, 5, 9].map(i => ({ binding: i, resource: { buffer: all[i] } })) });
  return { ex, dev, C, CAP, MCAP, cBuf, outBuf, rdBuf, bg, free: () => [...all, rdBuf].forEach(b => b && b.destroy()) };
}
/* 시드 묶음 하나를 그래픽카드로 거름 → [통과 개수, lo0, hi0, lo1, hi1, …] */
async function gpuScan(P, lo, hi, B) {
  const { dev, C, CAP, cBuf, outBuf, rdBuf, bg } = P;
  C[0] = lo; C[1] = hi; C[2] = B; dev.queue.writeBuffer(cBuf, 0, C, 0, 4); dev.queue.writeBuffer(outBuf, 0, new Uint32Array(1));
  const e = dev.createCommandEncoder(); const pa = e.beginComputePass();
  pa.setPipeline(GPUS.pipe); pa.setBindGroup(0, bg); pa.dispatchWorkgroups(Math.min(B, 65535), Math.ceil(B / 65535)); pa.end();   // 시드 하나 = 작업 묶음 하나
  e.copyBufferToBuffer(outBuf, 0, rdBuf, 0, (1 + CAP * 2) * 4); dev.queue.submit([e.finish()]);
  await rdBuf.mapAsync(GPUMapMode.READ); const r = new Uint32Array(rdBuf.getMappedRange().slice(0)); rdBuf.unmap();
  return r;
}
let gpuRunId = 0;
async function gpuRun(cfg, nW) {
  window.__gpuRuns = (window.__gpuRuns || 0) + 1;
  const myRun = ++gpuRunId;   // 멈췄다 바로 다시 찾을 때, 예전 그래픽카드 반복이 새 검색에 끼어들지 않게
  const P = gpuPrep(cfg), { dev, CAP, MCAP } = P;
  t0All = performance.now(); checkedTotal = 0;   // 준비가 끝난 뒤부터 속도를 잼
  let B = GPUS.lastB || 512, cursor = BigInt(cfg.start); const pend = new Array(workers.length).fill(0), zero = new Uint32Array(1), rnd = new Uint32Array(2);
  workers.forEach((w, i) => w.addEventListener("message", ev => { if (ev.data.type === "listdone") pend[i]--; }));
  while (running && GPUS.ok && myRun === gpuRunId) {
    let lo, hi; const at = cursor;
    if (cfg.mode === "random") { crypto.getRandomValues(rnd); lo = rnd[0]; hi = rnd[1]; }
    else if ((cfg.dir || 1) < 0) { const s = BigInt.asUintN(64, cursor - BigInt(B) + 1n); lo = Number(s & 0xffffffffn); hi = Number(s >> 32n); cursor -= BigInt(B); }   // 내려가기: 묶음 [cursor-B+1, cursor]
    else { const s = BigInt.asUintN(64, cursor); lo = Number(s & 0xffffffffn); hi = Number(s >> 32n); cursor += BigInt(B); }
    const t0 = performance.now();
    const r = await gpuScan(P, lo, hi, B);
    const ms = performance.now() - t0, cnt = Math.min(r[0], CAP);
    if (window.__gpuStat) window.__gpuStat.push([B, r[0], Math.round(ms)]);
    GPUS.last = `lot ${fmt(B)}, ${Math.round(ms)}ms`; GPUS.lastB = B;
    if (!running || myRun !== gpuRunId) break;
    if (r[0] > CAP) {   // 통과한 시드가 담을 칸보다 많으면 넘친 시드를 잃음 → 같은 자리를 더 작은 묶음으로 다시
      if (cfg.mode !== "random") cursor += (cfg.dir || 1) < 0 ? BigInt(B) : -BigInt(B);
      B = Math.max(64, Math.floor(B * CAP * 0.5 / r[0] / 64) * 64); continue;
    }
    // 통과한 시드를 CPU 일꾼에게 나눠 줌 (일꾼이 밀리면 잠깐 기다림)
    for (let k = 0; k < cnt; k += 16) {
      while (running && Math.min(...pend) > 8) await new Promise(res => setTimeout(res, 5));
      if (!running || myRun !== gpuRunId) break;   // 기다리는 동안 멈춤
      let best = 0; for (let j = 1; j < pend.length; j++) if (pend[j] < pend[best]) best = j;
      if (seq) seq.pend[best].push((at - BigInt(cfg.start)) * BigInt(cfg.dir));
      pend[best]++; workers[best].postMessage({ type: "list", seeds: r.slice(1 + k * 2, 1 + Math.min(cnt, k + 16) * 2) });
    }
    if (!running || myRun !== gpuRunId) break;
    if (seq) seq.pos = (cursor - BigInt(cfg.start)) * BigInt(cfg.dir);   // 이 묶음은 모두 일꾼에게 넘김
    if (seq && seqFull(seq)) { stop("Arrêté après avoir trouvé assez de graines."); break; }
    checkedTotal += B; $("checked").textContent = fmt(checkedTotal);
    $("rate").textContent = fmt(Math.round(checkedTotal / Math.max((performance.now() - t0All) / 1000, .001)));
    setState(true, "Recherche… (carte graphique : " + GPUS.last + ")");
    B = Math.max(window.__gpuMinB || 64, Math.min(window.__gpuMaxB || MCAP, Math.round(B * Math.min(2, Math.max(.5, 50 / Math.max(ms, 1))) / 64) * 64));
    if (r[0] > CAP * 0.5) B = Math.max(64, Math.min(B, Math.floor(B * CAP * 0.5 / r[0] / 64) * 64));   // 통과가 많으면 다음 묶음을 줄여서 넘치지 않게
    await new Promise(res => setTimeout(res, 4));   // 묶음 사이에 그래픽카드를 잠깐 쉬게 해서 화면·입력이 버벅이지 않게
  }
  P.free();
  if (running && myRun === gpuRunId && !GPUS.ok) throw new Error("gpu lost");   // 그래픽카드가 끊김: 검색을 멈추고 알림
}
function stop(msg) {
  running = false; searchId++; workers.forEach(w => { w.postMessage({ type: "stop" }); w.terminate(); }); workers = [];
  if (typeof pump === "function" && mapWorkers.length) pump();   // 멈춘 지도 계산 다시
  $("go").disabled = false; $("stop").disabled = true;
  setState(false, msg || "Arrêté.");
  selectTopResult();
  if (results.length && seq && $("mode").value === seq.mode && seq.mode !== "big") {   // 다음 검색은 이어서
    $("start").value = seq.seed(seq.next !== null ? seq.next : seq.frontAll()).toString();   // 확인이 끝난 곳 바로 다음부터 (건너뛰는 시드 없음)
  }
}
/* 시작 시드: 64비트 정수로 (음수 가능). 큰 숫자부터면 가장 큰 시드에서 */
function seedStart() {
  if ($("mode").value === "big") return "9223372036854775807";
  let v; try { v = BigInt(String($("start").value).trim() || "0"); } catch (e) { v = 0n; }
  if (v > 9223372036854775807n) v = 9223372036854775807n; if (v < -9223372036854775808n) v = -9223372036854775808n;
  return v.toString();
}
function searchFieldVis() { const on = $("center").value === "coord"; $("cx").disabled = !on; $("cz").disabled = !on; $("centerXZ").hidden = !on; $("startF").hidden = $("mode").value !== "small" && $("mode").value !== "down"; }
$("center").addEventListener("change", searchFieldVis); $("mode").addEventListener("change", searchFieldVis); searchFieldVis();
$("go").addEventListener("click", start);
/* 그래픽카드 검증: 같은 조건을 일반(CPU) / 그래픽카드 / 그래픽카드+빠른 / 빠른 으로 각각 찾아서 시드가 같은지 비교 */
const GC_CASES = [
  { n: "Bosquet de cerisiers", b: ["Bosquet de cerisiers"], r: 300, k: 40 },
  { n: "Mangrove + Forêt", b: ["Marais à mangroves", "Forêt"], r: 500, k: 12 },
  { n: "Jardin pâle + Mangrove", b: ["Jardin pâle", "Marais à mangroves"], r: 300, k: 5 },
  { n: "Champs de champignons", b: ["Champs de champignons"], r: 500, k: 5 },
  { n: "Grottes luxuriantes + Désert", b: ["Cavernes luxuriantes", "Désert"], r: 400, k: 8 },
  { n: "Pics gelés + Jungle + Océan", b: ["Pics gelés", "Jungle", "Océan"], r: 600, k: 5 },
  { n: "Cavernes de glace", b: ["Cavernes de glace"], r: 300, k: 20 },
  { n: "Cavernes de glace + Forêt", b: ["Cavernes de glace", "Forêt"], r: 500, k: 12 },
];
async function gcRunOne(c, gpu, fast) {
  $("bNone").click();
  for (const ch of document.querySelectorAll("#chips .chip")) if (c.b.includes(ch.textContent.trim())) ch.click();
  $("useGpu").checked = gpu; $("fast").checked = fast; $("radius").value = c.r; $("target").value = c.k; $("mode").value = "small"; $("start").value = 0; $("center").value = "spawn";
  const g0 = window.__gpuRuns || 0, t0 = performance.now();
  $("go").click();
  /* 검색 시작 준비(데이터 받기·그래픽카드 준비)가 끝나 실제로 돌기 시작할 때까지 기다린 뒤, 끝날 때까지 기다림 */
  for (let i = 0; i < 600 && !running; i++) await new Promise(r => setTimeout(r, 50));
  while (running) await new Promise(r => setTimeout(r, 200));
  return { seeds: results.map(r => BigInt(r.seed)).sort((a, b) => (a < b ? -1 : 1)), ms: performance.now() - t0, used: (window.__gpuRuns || 0) > g0 };
}
/* 그래픽카드가 거른 시드 목록 (0 ~ maxSeed 전부) */
async function gpuPassSet(cfg, maxSeed) {
  const P = gpuPrep(cfg), out = new Set(); let cur = 0n, B = Math.min(4096, Math.ceil((Number(maxSeed) + 1) / 64) * 64);
  while (cur <= maxSeed) {
    const r = await gpuScan(P, Number(cur & 0xffffffffn), Number(cur >> 32n), B);
    if (r[0] > P.CAP) { B = Math.max(64, B >> 1); continue; }   // 통과가 너무 많으면 묶음을 줄여서 다시
    for (let k = 0; k < r[0]; k++) out.add(((BigInt(r[2 + k * 2]) << 32n) | BigInt(r[1 + k * 2])).toString());
    cur += BigInt(B);
  }
  return out;
}
/* CPU 빠른 검색 판정 (일꾼과 같은 함수) */
function cpuFastPass(cfg, s) {
  const ex = mainEx; ex.set_mcv(MCV); ex.set_ed(ED); const MCw = ex.mc_wd();
  const m = new Int32Array(ex.memory.buffer), ip = ex.ids_ptr() >> 2, yp = ex.ys_ptr() >> 2, sp = ex.sids_ptr() >> 2;
  cfg.ids.forEach((v, i) => { m[ip + i] = v; m[yp + i] = cfg.ys[i]; }); cfg.sids.forEach((v, i) => { m[sp + i] = v; });
  return !!ex.test_seed(Number(s & 0xffffffffn), Number(s >> 32n), MCw, cfg.ids.length, cfg.R, cfg.step, cfg.cx, cfg.cz, cfg.spawn, 1500, cfg.sids.length);
}
$("gpuCheck").addEventListener("click", async () => {
  if (running) return;
  const box = document.createElement("div"); box.className = "gcbox";
  box.innerHTML = '<div class="gcin"><h3>Vérification de la carte graphique</h3><p class="hint">Pour chaque condition, trouve les bonnes graines avec la recherche normale et vérifie que la carte graphique et la recherche rapide les laissent toutes passer. Ne cliquez sur rien d’autre pendant ce temps.</p><table class="gct"><thead><tr><th>Condition</th><th>Correctes (recherche normale)</th><th>Carte graphique</th><th>GPU + rapide</th><th>Rapide</th></tr></thead><tbody></tbody></table><p class="gcsum"></p><button type="button" class="mini gccp">Copier les résultats</button> <button type="button" class="mini gcx">Fermer</button></div>';
  document.body.appendChild(box); box.querySelector(".gcx").onclick = () => { if (!running) box.remove(); };
  box.querySelector(".gccp").onclick = () => { const txt = [...box.querySelectorAll("tr")].map(r => [...r.children].map(c => c.innerText.replace(/\n/g, " ")).join(" | ")).join("\n") + "\n" + box.querySelector(".gcsum").innerText; navigator.clipboard && navigator.clipboard.writeText(txt).then(() => { box.querySelector(".gccp").textContent = "Copié"; }); };
  const tb = box.querySelector("tbody"); let all = true, gpuOk = false;
  const sec = ms => (ms / 1000).toFixed(1) + "Bougie";
  const verdict = (S, miss, extra) => miss.length ? `❌ Manquées ${miss.length}<br><span class="hint">${miss.slice(0, 12).join(", ")}${miss.length > 12 ? " …" : ""}</span>` : `✅ Rien de manqué${extra ? `<br><span class="hint">${extra}</span>` : ""}`;
  const chips = [...document.querySelectorAll("#chips .chip")].filter(ch => ch.offsetParent || !ch.hidden).map(ch => ch.textContent.trim());
  for (const c of GC_CASES) {
    if (!c.b.every(n => chips.includes(n))) continue;   // 이 버전에 없는 바이옴은 건너뜀
    const tr = document.createElement("tr"); tr.innerHTML = `<td>${c.n}<br><span class="hint">Rayon ${c.r}</span></td><td>…</td><td></td><td></td><td></td>`; tb.appendChild(tr);
    const base = await gcRunOne(c, false, false), cfg = window.__lastCfg;
    const S = base.seeds; if (!S.length || !cfg) { tr.children[1].textContent = "Aucune bonne graine trouvée"; continue; }
    const maxS = S[S.length - 1];
    tr.children[1].innerHTML = `${S.length}<br><span class="hint">0 ~ ${maxS} · ${sec(base.ms)}</span>`;
    for (const [i, fast] of [[2, 0], [3, 1500]]) {
      tr.children[i].textContent = "…";
      const cg = Object.assign({}, cfg, { fast });
      if (!(await gpuInit()) || !GPUS.ok || !(mainEx.gpu_mode(MCV, ED) > 0) || cg.ids.length < 1 || cg.ids.length > 8) { tr.children[i].textContent = "Carte graphique indisponible"; continue; }
      const t1 = performance.now(), pass = await gpuPassSet(cg, maxS); gpuOk = true;
      const miss = S.filter(s => !pass.has(s.toString())).map(String); if (miss.length) all = false;
      tr.children[i].innerHTML = verdict(S, miss, `Réussies ${pass.size} / ${fmt(Number(maxS) + 1)} · ${sec(performance.now() - t1)}`);
    }
    const missF = S.filter(s => !cpuFastPass(cfg, s)).map(String); if (missF.length) all = false;
    tr.children[4].innerHTML = verdict(S, missF, "");
    await new Promise(r => setTimeout(r, 0));
  }
  box.querySelector(".gcsum").innerHTML = (all ? "✅ Aucune bonne graine n’a été manquée." : "❌ Des graines ont été manquées. Signalez-le avec Copier les résultats.") + (gpuOk ? "" : "<br>⚠️ Cet ordinateur ou ce navigateur ne peut pas utiliser la carte graphique, la colonne carte graphique n’a donc pas été vérifiée.");
});
// 도움말 ?: 컴퓨터는 마우스를 올리면, 휴대폰은 눌러야 보임. 접기 상태는 기억
const qtip = document.createElement("div"); qtip.id = "qtip"; qtip.setAttribute("role", "tooltip"); document.body.appendChild(qtip);
let qOn = null;
const hoverPC = matchMedia("(hover: hover) and (pointer: fine)");
function qShow(q) {
  const tb = q.querySelector(".tipbox"); if (!tb) return;
  if (qOn && qOn !== q) qOn.classList.remove("open");
  qOn = q; q.classList.add("open"); qtip.innerHTML = tb.innerHTML; qtip.classList.add("on");
  const r = q.getBoundingClientRect(), w = qtip.offsetWidth, h = qtip.offsetHeight;
  let x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8), y = r.bottom + 8;
  if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
  qtip.style.left = x + "px"; qtip.style.top = y + "px";
}
function qHide() { if (qOn) qOn.classList.remove("open"); qOn = null; qtip.classList.remove("on"); }
document.addEventListener("mouseover", e => { if (!hoverPC.matches) return; const q = e.target.closest(".qm"); if (q) qShow(q); });
document.addEventListener("mouseout", e => { if (!hoverPC.matches) return; const q = e.target.closest(".qm"); if (q && !q.contains(e.relatedTarget)) qHide(); });
document.addEventListener("click", e => {
  const q = e.target.closest(".qm");
  if (q) { e.preventDefault(); e.stopPropagation(); if (!hoverPC.matches) { if (qOn === q) qHide(); else qShow(q); } return; }   // 접기 제목 안의 ?를 눌러도 접히지 않게
  if (!hoverPC.matches) qHide();
}, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") qHide(); });
document.addEventListener("focusin", e => { const q = e.target.closest && e.target.closest(".qm"); if (q && hoverPC.matches) qShow(q); });
document.addEventListener("focusout", e => { if (e.target.closest && e.target.closest(".qm")) qHide(); });
addEventListener("scroll", qHide, true); addEventListener("resize", qHide);
document.querySelectorAll("details.fold[id]").forEach(d => {
  try { const v = localStorage.getItem("fold2:" + d.id); if (v !== null) d.open = v === "1"; } catch (e) {}
  d.addEventListener("toggle", () => { try { localStorage.setItem("fold2:" + d.id, d.open ? "1" : "0"); } catch (e) {} });
});

if (navigator.gpu) { $("gpuRow").hidden = false;
  // 그래픽카드 준비(셰이더 번역)는 몇 초 걸려서, 페이지가 뜬 뒤 미리 해 둠 → 검색을 누르면 바로 시작
  const warm = () => { if ($("useGpu").checked) gpuInit(); };
  if ("requestIdleCallback" in window) requestIdleCallback(() => setTimeout(warm, 1500)); else setTimeout(warm, 3000);
  $("useGpu").addEventListener("change", warm); }
$("stop").addEventListener("click", () => stop());

/* ---------------- map ---------------- */
// 축소했을 때 계산량이 큰(흔한) 구조물은 숨김: 블록/픽셀이 이 값보다 크면 표시 안 함
const MAXBPP = { 16: 8, 213: 4, 204: 4, 205: 4, 210: 16, 211: 16, 212: 8, 201: 2, 202: 2, 203: 4, 200: 3, 15: 8, 17: 2, 100: 4, 101: 1e9, 18: 32, 19: 32, 12: 16, 20: 2, 102: 16, 21: 32, 121: 64, 22: 16, 6: 12, 7: 12, 14: 6, 11: 12, 24: 24, 26: 24, 3: 32, 4: 32, 1: 32, 2: 32, 10: 32, 5: 48, 25: 48, 13: 64, 8: 64, 9: 256, 27: 1e9 };
const STILE = 2048;

// 다녀온 구조물: 시드별로 브라우저에 저장 (저장이 막혀 있으면 이번 방문 동안만 기억)
const VISITED = {};
function visitedSet() {
  const k = mapState.seed; if (VISITED[k]) return VISITED[k];
  let arr = []; try { arr = JSON.parse(localStorage.getItem("visited:" + k) || "[]"); } catch (e) {}
  return (VISITED[k] = new Set(arr));
}
/* 평면도 상자 "열어 봄": 시드·판(자바/베드락)별로 상자 좌표 저장 */
const LOOTED = {};
function lootedSet() {
  const k = (ED ? "b:" : "j:") + mapState.seed; if (LOOTED[k]) return LOOTED[k];
  let arr = []; try { arr = JSON.parse(localStorage.getItem("looted:" + k) || "[]"); } catch (e) {}
  return (LOOTED[k] = new Set(arr));
}
const chestKey = c => `${c.x},${c.y},${c.z}`;
function setLooted(c, on) {
  const s = lootedSet(), k = chestKey(c); if (on) s.add(k); else s.delete(k);
  try { localStorage.setItem("looted:" + (ED ? "b:" : "j:") + mapState.seed, JSON.stringify([...s])); } catch (e) {}
}
function setVisited(key, on) {
  const s = visitedSet(); if (on) s.add(key); else s.delete(key);
  try { localStorage.setItem("visited:" + mapState.seed, JSON.stringify([...s])); } catch (e) {}
}
const mapState = { loaded: false, lo: 0, hi: 0, seed: "", cx: 0, cz: 0, bpp: 4, spawn: [0, 0], show: new Set([206, 207]), dim: 0, globals: {}, cave: false, caveY: 0, req: 0, tiles: new Map(), queue: [], inflight: 0, gen: 0, sc: new Map(), squeue: [], sinflight: 0, strongholds: null };
const big = $("bigmap"), bctx = big.getContext("2d");
let mapWorkers = [], mapReady, hoverEx = null;
/* 지도 일꾼이 오류로 멈추면: 일꾼을 새로 만들고 보던 곳을 다시 계산 (계속 되풀이되지 않게 3번까지) */
function mapCrash() {
  if (mapCrash.busy || (mapCrash.n = (mapCrash.n || 0) + 1) > 3) return;
  const was = mapState.loaded; mapCrash.busy = true; mapState.loaded = false;
  mapWorkers.forEach(w => w.terminate()); mapWorkers = []; mapReady = null; pvJob = null;
  mapState.inflight = mapState.sinflight = 0; mapState.queue = []; mapState.squeue = [];
  ensureMapWorkers().then(() => { mapCrash.busy = false; if (!was) return;
    mapState.initView = { d: mapState.dim, x: mapState.cx, z: mapState.cz, b: mapState.bpp }; return openMapSeed(mapState.seed); });
}
function ensureMapWorkers() {
  if (mapReady) return mapReady;
  mapReady = ready.then(async () => {
    { const w = wasiImports(); hoverEx = w.bind((await WebAssembly.instantiate(wasmModule, w.imp)).exports); hoverEx.set_mcv(MCV); hoverEx.set_ed(ED); }
    await Promise.all(Array.from({ length: Math.max(2, Math.min(matchMedia("(pointer: fine)").matches ? 12 : 6, (navigator.hardwareConcurrency || 4) - 1)) }, () => new Promise(res => {
      const w = new Worker(workerURL); w.busy = 0; w.onerror = mapCrash;
      w.onmessage = (ev) => onMapMsg(w, ev.data, res);
      w.postMessage({ type: "init", module: wasmModule }); w.postMessage({ type: "mcv", v: MCV, ed: ED }); geoSend(w); mapWorkers.push(w);
    })));
  });
  return mapReady;
}
function onMapMsg(w, d, res) {
  if (d.type === "ready") { res(); return; }
  if (d.type === "endc") { w.busy = Math.max(0, w.busy - 4); pump(); if (d.req === mapState.endcReq) { const a = d.a; mapState.endc = { spikes: [...Array(10)].map((_, i) => a.slice(i * 5, i * 5 + 5)), portalY: a[50], gates: [...Array(20)].map((_, i) => [...a.slice(51 + i * 4, 55 + i * 4), a[131 + i]]) }; scheduleDraw(); } return; }
  if (d.type === "pv") { pvGot(d); return; }
  if (d.type === "v3c") { gotCave(d, w); return; }
  if (d.type === "tile") {
    w.busy--; mapState.inflight--;
    if (mapState.tiles.has(d.key)) { PAINT.push(d); scheduleDraw(); } pump();
  } else if (d.type === "structs") {
    w.busy--; mapState.sinflight--;
    if (d.req === mapState.req) {
      for (const st in d.out) {
        if (GLOBAL_ST.has(+st)) { mapState.globals[st] = d.out[st] || []; continue; }
        mapState.sc.set(`${st}:${d.tx}:${d.tz}`, d.out[st] || []);
      }
      scheduleDraw();
    }
    pump();
  } else if (d.type === "feat") {
    w.busy--; mapState.sinflight--;
    if (d.req === mapState.req) { mapState.sc.set(`f:${d.tx}:${d.tz}`, d.out); scheduleDraw(); }
    pump();
  } else if (d.type === "entr") {
    w.busy--; mapState.sinflight--;
    if (d.req === mapState.req) { mapState.sc.set(`e:${d.tx}:${d.tz}`, d.out); scheduleDraw(); }
    pump();
  } else if (d.type === "near") {
    if (d.req !== mapState.req) return;
    const ids = STRUCTS.filter(s => !s.map).map(s => s.id);
    if (d.spawn && mapState.dim === 0 && (d.spawn[0] !== mapState.spawn[0] || d.spawn[1] !== mapState.spawn[1])) {   // 일꾼이 마을과 나무까지 보고 다시 구한 스폰
      const o = mapState.spawn; mapState.spawn = d.spawn; mapState.nearCenter = d.spawn; if (mapState.cx === o[0] && mapState.cz === o[1]) { mapState.cx = d.spawn[0]; mapState.cz = d.spawn[1]; } scheduleDraw(); }
    mapState.nearRows = ids.map((id, k) => ({ id, x: d.out[k*3], z: d.out[k*3+1], dist: d.out[k*3+2] })).filter(r => r.dist >= 0);
    renderNear();
  } else if (d.type === "near2") {
    if (d.req !== mapState.req) return;
    mapState.nearRows = (mapState.nearRows || []).concat(d.rows); if (--mapState.near2left <= 0) mapState.near2done = true;
    renderNear();
  }
}
const PAINT = [];   // 받았지만 아직 색칠하지 않은 지도 조각
function paintSome() {   // 한 번 그릴 때 약 5ms까지만(손가락이나 마우스로 움직이는 중이 아니면 10ms). 남으면 다음 그리기에
  if (!PAINT.length) return; const t0 = performance.now(), ms = pointers.size || !hoverPC.matches ? 5 : 10; let n = 0;
  while (n < PAINT.length && (!n || performance.now() - t0 < ms)) paintTile(PAINT[n++]);
  PAINT.splice(0, n); if (PAINT.length) scheduleDraw();
}
function paintTile(d) {
    const t = mapState.tiles.get(d.key); if (!t) return;
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
    const c2 = cv.getContext("2d"); const img = c2.createImageData(64, 64);
    const hs = d.hs, sc = t.s || 4;
    for (let i = 0; i < 4096; i++) {
      const rgb = tileRGB(d.ids[i]); let r = rgb[0], g = rgb[1], b = rgb[2];
      if (hs && d.fine) {
        [r, g, b] = reliefRGB(rgb, d.ids[i], hs[i], d.fine.sl[i], d.fine.wet[i], sc, d.fine.sea[i]);
      } else if (hs && mapState.dim === 0) {   // 멀리 축소했을 때: 어림 높이, 물은 바이옴으로. 색은 가까이 볼 때와 같은 방식
        const x = i & 63, z = i >> 6, h0 = hs[z * 65 + x], wet = AQUA.has(d.ids[i]);
        [r, g, b] = reliefRGB(rgb, d.ids[i], wet ? Math.min(h0, 58) : Math.max(h0, 62), -(hs[z * 65 + x + 1] + hs[(z + 1) * 65 + x] - 2 * h0) / sc * .7, wet, sc);
      } else if (hs) {
        // 지형 음영: 북서쪽에서 빛이 온다고 보고 경사에 따라 밝기 조절 (물 밑은 약하게)
        const x = i & 63, z = i >> 6, h0 = hs[z * 65 + x];
        const dx = hs[z * 65 + x + 1] - h0, dz = hs[(z + 1) * 65 + x] - h0;
        if (mapState.dim === 1 && d.ids[i] === -2) { /* 허공은 그대로 */ } else {
        let k = -(dx + dz) / sc * (sc <= 4 ? 2.2 : sc <= 16 ? 1.4 : 1.0) * (mapState.dim === 1 ? 1.6 : 1); if (h0 < 62 && mapState.dim !== 1) k *= 0.35;
        k = Math.max(-0.42, Math.min(0.32, k));
        const f = 1 + k; r = Math.min(255, r * f); g = Math.min(255, g * f); b = Math.min(255, b * f); }
      }
      img.data[i*4] = r; img.data[i*4+1] = g; img.data[i*4+2] = b; img.data[i*4+3] = 255;
    }
    c2.putImageData(img, 0, 0); t.canvas = cv; t.state = 2; t.fine = d.fine || null; t.h = d.h3 || null; if (t.h && !d.fine) for (let i = 0; i < 1089; i++) if (AQUA.has(d.ids[Math.min(63, Math.floor(i / 33) * 2) * 64 + Math.min(63, i % 33 * 2)])) t.h[i] = Math.min(t.h[i], 58 * 16);
}
/* 지형 보기 색: 물과 땅은 실제 높이로 가르고, 물은 깊을수록 어둡게, 땅은 북서쪽 빛의 음영.
 * 비탈이 약한 해안도 보이고 가파른 산도 뭉개지지 않게, 기울기에 따라 밝기가 천천히 한계에 다가감 */
const AQUA = new Set([0, 24, 44, 47, 45, 48, 46, 49, 10, 50, 7, 11]);   // 바다와 강 바이옴
const MARSH = new Set([6, 134, 184]);   // 늪: 물이 원래 자기 바이옴
const SNOWY = new Set([12, 13, 26, 30, 31, 140, 158, 178, 179, 180, 181]);   // 물가까지 어는 눈 바이옴
/* 물가(지상 바이옴인데 물): 기본 색은 이어진 바다·강의 색. 게임 색은 실제처럼 기본 물 색이고, 눈 바이옴이면 언 강의 색 (26.4 월드에서 97% 넘게 얼음) */
function shoreRGB(id, sea) {
  if (mapState.palette === "game") return MARSH.has(id) ? (id === 184 ? [58, 122, 106] : [97, 123, 100]) : tileRGB(SNOWY.has(id) ? 11 : 7);
  return MARSH.has(id) ? null : tileRGB(sea !== 255 ? sea : 7);
}
function reliefRGB(rgb, id, h, S, wet, s, sea = 255) {
  let [r, g, b] = rgb; const c = s <= 1 ? .34 : s <= 4 ? .32 : s <= 8 ? .28 : .24;
  let k = S / Math.sqrt(S * S + c * c); k *= k < 0 ? .5 : .32; let f;
  if (wet) {
    if (!AQUA.has(id)) { const w = shoreRGB(id, sea), m = sea !== 255 ? 1 : .88; if (w) { r += (w[0] - r) * m; g += (w[1] - g) * m; b += (w[2] - b) * m; } }
    // 기본 색은 바다 종류가 모두 비슷한 남색이라, 물 깊이 효과를 약하게 해서 종류의 차이가 안 묻히게 함 (게임 색은 그대로)
    const dep = 62 - h, soft = mapState.palette !== "game", sh = soft ? .25 * Math.exp(-dep / 2.5) : .5 * Math.exp(-dep / 5) + .14 * Math.exp(-dep / 22);
    r += (150 - r) * sh; g += (215 - g) * sh; b += (255 - b) * sh;   // 물가로 올수록 밝은 물빛
    f = soft ? 1 + k * .35 : (.8 + .2 * Math.exp(-dep / 25)) * (1 + k * .8);
  } else {
    if (AQUA.has(id)) { r += (196 - r) * .72; g += (186 - g) * .72; b += (142 - b) * .72; }   // 강·바다 바이옴인데 물 위로 나온 땅
    f = (1 + k) * (h < 62 ? .72 : .97 + Math.min(.13, (h - 62) / 1100));   // 수면보다 낮은 마른 협곡은 어둡게
  }
  return [Math.min(255, r * f), Math.min(255, g * f), Math.min(255, b * f)];
}
const CAVE_COL = { [-15]: "3d7fd6", [-14]: "e8641e", [-10]: "4a4950", [-11]: "34333a", [-12]: "2d5a96", [-13]: "a9c6dc", 175: "7fd451", 174: "c4884e", 183: "1f8f9e", 187: "e0cf45", 189: "7df0ec" };
// 게임 색: 위에서 내려다봤을 때 실제로 보이는 색 (풀·나뭇잎 바이옴 색조, 모래, 눈, 물 색)
const GAME_COLORS = {
  0: "3f76e4", 24: "3a6bd0", 44: "43d5ee", 47: "3cc2dc", 45: "45adf2", 48: "3e9ddf", 46: "3d57d6", 49: "374fc2", 10: "a7c2f6", 50: "9db8ef", 7: "3f76e4", 11: "b3cbf8",
  1: "91bd59", 129: "91bd59", 2: "dbd3a0", 130: "dbd3a0", 3: "8ab689", 131: "8f9a8c", 162: "8f9a8c", 34: "5e8f55", 4: "59ae30", 132: "6cbe48", 27: "6ba941", 155: "64a33c",
  29: "3f6b25", 5: "619961", 30: "d9e6e2", 32: "5d8a56", 160: "5a8752", 6: "6a7039", 184: "7aa12a", 21: "30bb0b", 23: "40b915", 168: "2fb40a", 35: "bfb755", 36: "b0a84e",
  163: "aaa24b", 37: "c0692c", 165: "b5562b", 38: "8f7a3c", 12: "f4f8f8", 140: "b4cdf8", 26: "eef1e4", 16: "dbd3a0", 25: "8a8a8a", 14: "7b6d73", 177: "83bb6d", 178: "dbe6e3",
  179: "f4f9f9", 180: "eef3f6", 181: "c3d6f4", 182: "8d8d8d", 185: "f1bcd3", 186: "a7aba1", 188: "6aa84a",
  8: "6f2b2b", 170: "54412f", 171: "8a1e1e", 172: "167e86", 173: "4a4a50",
  9: "dcdca0", 40: "dcdca0", 41: "dcdca0", 42: "dcdca0", 43: "dcdca0"
};
const RGB_CACHE = new Map();   // 바이옴 번호 -> [r,g,b] (색 문자열을 칸마다 해석하지 않게)
let RGB_OF = [];
function tileRGB(id) { if (RGB_OF[0] !== mapState.palette || RGB_OF[1] !== MCV || RGB_OF[2] !== ED) { RGB_OF = [mapState.palette, MCV, ED]; RGB_CACHE.clear(); } const k = id; let c = RGB_CACHE.get(k); if (!c) { const hex = tileColor(id); c = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]; RGB_CACHE.set(k, c); } return c; }
function tileColor(id) {
  if (id >= 5000) return CAVE_COL[id - 5000] || "ece6d6"; // 일반 동굴은 밝은 베이지
  if (id <= -10) return CAVE_COL[id];
  if (id === -3) return "4a2e2e";
  if (id === -4) return "3a3550";   // 베드락 엔드 바깥: 섬 모양 모름   // 베드락 네더: 바이옴 모름
  if (mapState.palette === "game" && GAME_COLORS[id]) return GAME_COLORS[id];
  return COLORS[id] || "222222";
}
// 크게 확대하면(1픽셀 ≤ 1칸) 바이옴을 블록 단위(게임처럼 경계를 흐트러뜨린 1:1)로 그림. 엔드·동굴 단면은 4칸 단위까지
// 1.18+ 오버월드·네더는 2배 간격(4·8·16·32·64·128·256·512)으로 바꿔서 축소할 때 화질이 덜 툭툭 떨어지게. 옛 버전·엔드·동굴 단면은 4배 간격
function fineScales() { return !caveOn() && (mapState.dim === 1 || (mainEx && mainEx.gpu_mode(MCV, 0) > 0)); }   // 엔드는 섬 모양을 칸마다 직접 계산해서 어느 단위든 됨
function scaleFor(bpp) {
  if (bpp <= 1 && !caveOn()) return 1;
  if (fineScales()) { for (const s of [4, 8, 16, 32, 64, 128, 256]) if (bpp <= s) return s; return 512; }
  return bpp <= 4 ? 4 : bpp <= 16 ? 16 : bpp <= 64 ? 64 : bpp <= 256 ? 256 : 512;
}
function tileKey(s, tx, tz) { return `${mapState.gen}:${mapState.palette === "game" ? "g" : "k"}:${caveOn() && s <= 16 ? 'c' + mapState.caveY : 'b' + (shadeOn() && mapState.dim !== -1 ? 'h' : '')}:${s}:${tx}:${tz}`; }
function caveOn() { return mapState.cave && mapState.dim === 0 && !tilted(); }
function pump() {
  // 시드 찾기 중에는 컴퓨터 힘을 검색에 몰아줌: 지도가 안 보이면 지도 계산을 멈추고, 보이면 한 번에 하나씩만
  const searching = running && workers.length, mapShown = $("bigmap").offsetParent !== null;
  if (searching && !mapShown) return;
  const cap = searching ? 1 : moving() ? Math.max(1, mapWorkers.length >> 1) : mapWorkers.length * 2;
  // 구조물 아이콘이 지도 칸이 다 그려질 때까지 기다리지 않게: 구조물 일이 있으면 자리를 하나(또는 1/4) 먼저 내줌
  const sres = searching ? 0 : Math.max(1, cap >> 2);
  while (mapState.queue.length && mapState.inflight + mapState.sinflight < cap - (mapState.squeue.length && mapState.sinflight < sres ? sres - mapState.sinflight : 0)) {
    const job = mapState.queue.shift(); const t = mapState.tiles.get(job.key);
    if (!t || t.state !== 0) continue;
    const w = mapWorkers.reduce((a, b) => (a.busy <= b.busy ? a : b));
    t.state = 1; w.busy++; mapState.inflight++;
    w.postMessage({ type: "tile", key: job.key, s: job.s, tx: job.tx, tz: job.tz, lo: mapState.lo, hi: mapState.hi, dim: mapState.dim, cave: job.cave, shade: shadeOn() && !job.cave });
  }
  while (mapState.squeue.length && mapState.inflight + mapState.sinflight < cap) {
    const job = mapState.squeue.shift();
    if (job.feat) {
      if (mapState.sc.has(`f:${job.tx}:${job.tz}`)) continue;
      mapState.sc.set(`f:${job.tx}:${job.tz}`, null);
      const w = mapWorkers.reduce((a, b) => (a.busy <= b.busy ? a : b)); w.busy++; mapState.sinflight++;
      w.postMessage({ type: "feat", req: mapState.req, lo: mapState.lo, hi: mapState.hi, tx: job.tx, tz: job.tz });
      continue;
    }
    if (job.entr) {
      if (mapState.sc.has(`e:${job.tx}:${job.tz}`)) continue;
      mapState.sc.set(`e:${job.tx}:${job.tz}`, null);
      const w = mapWorkers.reduce((a, b) => (a.busy <= b.busy ? a : b)); w.busy++; mapState.sinflight++;
      w.postMessage({ type: "entr", req: mapState.req, lo: mapState.lo, hi: mapState.hi, tx: job.tx, tz: job.tz });
      continue;
    }
    const glob = job.global;
    const types = glob ? job.types : job.types.filter(st => !mapState.sc.has(`${st}:${job.tx}:${job.tz}`));
    if (!types.length) continue;
    if (!glob) types.forEach(st => mapState.sc.set(`${st}:${job.tx}:${job.tz}`, null));
    const w = mapWorkers.reduce((a, b) => (a.busy <= b.busy ? a : b)); w.busy++; mapState.sinflight++;
    w.postMessage({ type: "structs", req: mapState.req, lo: mapState.lo, hi: mapState.hi, dim: mapState.dim, types, tx: job.tx, tz: job.tz,
      x0: glob ? -1e8 : job.tx * job.S, z0: glob ? -1e8 : job.tz * job.S, x1: glob ? 1e8 : job.tx * job.S + job.S - 1, z1: glob ? 1e8 : job.tz * job.S + job.S - 1 });
  }
  if (mapState.nearGo && !mapState.queue.length && !mapState.inflight) mapState.nearGo();
}
/* 지도 칸 안쪽(테두리 제외)의 화면 픽셀 수. 캔버스의 픽셀 수와 보이는 크기가 1픽셀이라도 다르면 브라우저가 전체를 늘리거나 줄여서 도트가 뭉개짐 */
function stagePx() {
  const e = $("stage"), r = e.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  return { dpr, W: Math.max(1, Math.round((r.width - e.offsetWidth + e.clientWidth) * dpr)), H: Math.max(1, Math.round((r.height - e.offsetHeight + e.clientHeight) * dpr)) };
}
function fitCanvas(cv, q) { if (cv.width !== q.W) cv.width = q.W; if (cv.height !== q.H) cv.height = q.H; cv.style.width = q.W / q.dpr + "px"; cv.style.height = q.H / q.dpr + "px"; alignCanvas(cv); }
/* 화면 배율이 125%, 150%처럼 정수가 아니면 지도 칸이 픽셀 중간에서 시작할 수 있음. 그만큼(1픽셀 미만) 옮겨서 픽셀에 딱 맞춤 */
function alignCanvas(cv) {
  const D = window.devicePixelRatio || 1; if (D > 2) return;
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  for (const [k, v] of [["left", r.left], ["top", r.top]]) { const off = Math.round(v * D) / D - v; if (Math.abs(off) > 0.01) cv.style[k] = (parseFloat(cv.style[k]) || 0) + off + "px"; }
}
function resizeMap() {
  const q = stagePx(); fitCanvas(big, q); big.dpr = q.dpr;
  scheduleDraw(); if (typeof v3 !== "undefined" && v3.on && v3.caveOn) draw3D();
}
window.addEventListener("resize", () => { if (!$("viewMap").hidden) resizeMap(); });
let drawPending = false;
/* 지도 쪽에서 가운데가 바뀌면(이동·가까운 구조물·검색 결과 등) 3D도 그 자리로 */
let sync3DT = 0;
function sync3D() {
  if (typeof v3 === "undefined" || !v3 || !v3.on || !v3.caveOn || !v3.c0) return;
  const u = 4, x = v3.c0[0] + (v3.tx || 0) * u, z = v3.c0[1] + (v3.tz || 0) * u;
  if (Math.hypot(mapState.cx - x, mapState.cz - z) < 4) return;
  clearTimeout(sync3DT); sync3DT = setTimeout(() => { if (v3.on && v3.caveOn) reqCave3D(); }, 120);
}
function scheduleDraw() { sync3D(); if (drawPending) return; drawPending = true; requestAnimationFrame(() => { drawPending = false; drawMap(); }); }
function viewRect() { if (typeof v3 !== "undefined" && v3 && tilted()) return tiltRect(); const W = big.width / (big.dpr || 1), H = big.height / (big.dpr || 1); const b = mapState.bpp; return { x0: mapState.cx - W / 2 * b, z0: mapState.cz - H / 2 * b, x1: mapState.cx + W / 2 * b, z1: mapState.cz + H / 2 * b, W, H }; }
// 지도에서 구조물을 계산하는 구역의 크기(칸). 오래 걸리는 것은 잘게 나눠 가운데부터 나오게 하고, 멀리서도 보이는 드문 것은 크게 묶음
const ST_BIG = { 5: 4096, 25: 4096, 8: 4096, 13: 4096, 121: 4096, 9: 8192 }, ST_SLOW = [{ 17: 256, 100: 256, 213: 256 }, { 17: 256, 20: 256, 213: 256, 22: 1024 }];
const isSlow = st => !!ST_SLOW[ED ? 1 : 0][st], stSize = st => ST_SLOW[ED ? 1 : 0][st] || ST_BIG[st] || STILE;
const tileRange = (v, S, r = 0) => [Math.floor(v.x0 / S) - r, Math.floor(v.x1 / S) + r, Math.floor(v.z0 / S) - r, Math.floor(v.z1 / S) + r];
const featBpp = () => (mapState.show.has(203) && !mapState.show.has(201) && !mapState.show.has(202)) ? 4 : 2;
// 화면에 보이는 구역 가운데 계산이 끝난 수. { far } = 더 확대해야 나옴, { n, all } = all곳 중 n곳 끝남, null = 이 차원에 없거나 계산이 필요 없는 것
function structLoad(st, v = viewRect()) {
  if (st >= 401 && st <= 403) st = 201;
  if (!mapState.loaded || !SBY[st] || SBY[st].dim !== mapState.dim || (st >= 205 && st <= 212)) return null;
  if (GLOBAL_ST.has(st)) return { n: mapState.globals[st] ? 1 : 0, all: 1 };
  const f = st >= 201 && st <= 203, far = f ? featBpp() : MAXBPP[st] || 64; if (mapState.bpp > far) return { far };
  const S = f || st === 200 ? 256 : stSize(st), k = f ? "f" : st === 200 ? "e" : st, [a, b, c, e] = tileRange(v, S); let n = 0;
  for (let z = c; z <= e; z++) for (let x = a; x <= b; x++) if (mapState.sc.get(`${k}:${x}:${z}`)) n++;
  return { n, all: (b - a + 1) * (e - c + 1) };
}
/* 계산할 구조물을 줄 세움: 보이는 곳의 빠른 것 → 전체를 한 번에 찾는 것 → 보이는 곳의 느린 것 → 화면 밖 한 겹(빠른 것, 느린 것).
 * 같은 순위에서는 화면 가운데에서 가까운 구역부터. 화면이 바뀌면 아직 일꾼에게 주지 않은 일은 버리고 다시 세움 */
function wantStructs(v) {
  const M = mapState, sig = [M.req, M.dim, ED, M.bpp, v.x0, v.z0, v.x1, v.z1, [...M.show]].join(); if (M.sqSig === sig) return; M.sqSig = sig;
  const inDim = st => SBY[st] && SBY[st].dim === M.dim, jobs = [], groups = new Map();
  const tiles = (S, ring, miss, add) => {   // 구역마다: 아직 안 한 것이 있으면 일을 만듦. ring = 화면 밖 한 겹도
    const [a, b, c, e] = tileRange(v, S), r = ring ? 1 : 0; if ((b - a + 1) * (e - c + 1) > 3000) return;
    for (let tz = c - r; tz <= e + r; tz++) for (let tx = a - r; tx <= b + r; tx++) { const t = miss(tx, tz); if (t) jobs.push(Object.assign({ tx, tz, out: tx < a || tx > b || tz < c || tz > e, d: Math.hypot((tx + .5) * S - M.cx, (tz + .5) * S - M.cz) }, add(t))); }
  };
  for (const st of M.show) {
    if (!inDim(st) || (st >= 401 && st <= 403) || (st >= 200 && st <= 203) || (st >= 205 && st <= 208)) continue;
    if (GLOBAL_ST.has(st)) { if (!M.sc.has("g" + st)) { M.sc.set("g" + st, 1); jobs.push({ types: [st], tx: 0, tz: 0, global: true, p: 1, d: 0 }); } continue; }
    if (M.bpp > (MAXBPP[st] || 64)) continue;
    const k = isSlow(st) ? "s" + st : stSize(st); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(st);
  }
  for (const [k, types] of groups) {
    const S = stSize(types[0]), slow = typeof k === "string";
    tiles(S, true, (x, z) => { const t = types.filter(st => !M.sc.has(`${st}:${x}:${z}`)); return t.length && t; }, t => ({ types: t, S, p: slow ? 2 : 0 }));
  }
  if (M.dim === 0) {
    if (M.show.has(200) && M.bpp <= MAXBPP[200]) tiles(256, false, (x, z) => !M.sc.has(`e:${x}:${z}`), () => ({ entr: true, types: [200], p: 2 }));
    if ((M.show.has(201) || M.show.has(202) || M.show.has(203)) && M.bpp <= featBpp()) tiles(256, false, (x, z) => !M.sc.has(`f:${x}:${z}`), () => ({ feat: true, types: [201], p: 2 }));
  }
  for (const j of jobs) if (j.out) j.p = j.p ? 4 : 3;
  const all = jobs.concat(M.squeue.filter(j => j.global)); all.sort((a, b) => a.p - b.p || a.d - b.d);
  M.squeue = M.squeue.filter(j => j.keep).concat(all);
}
// 켜 둔 구조물 버튼에 아직 계산 중인지, 더 확대해야 나오는지 표시. 계산은 0.5초 넘게 걸릴 때만 보여서 금방 끝나는 것은 깜빡이지 않음
const LD = { t: 0, at: new Map() }, LT = { busy: "Calcul en cours", far: "Zoomez pour voir" };
function loadOf(ids, v) {   // "far" = 켠 것이 모두 더 확대해야 나옴, "busy" = 화면 안에 아직 안 끝난 곳이 있음
  const a = ids.filter(id => mapState.show.has(id)).map(id => structLoad(id, v)).filter(Boolean); if (!a.length) return "";
  return a.every(r => r.far) ? "far" : a.some(r => !r.far && r.n < r.all) ? "busy" : "";
}
function loadMarks() {
  if (!mapState.loaded) return; const v = viewRect(), now = performance.now(), M = new Map(); let wait = false;
  for (const c of document.querySelectorAll("#mchips .chip, .phfav .chip")) {
    const k = c.dataset.ids; if (!M.has(k)) { let s = c.getAttribute("aria-pressed") === "true" ? loadOf(k.split(",").map(Number), v) : "";
      if (s === "busy") { wait = true; if (!LD.at.has(k)) LD.at.set(k, now); if (now - LD.at.get(k) < 500) s = ""; } else LD.at.delete(k); M.set(k, s); }
    const s = M.get(k); if ((c.dataset.ld || "") === s) continue;
    if (s) { c.dataset.ld = s; c.title = LT[s]; c.setAttribute("aria-description", LT[s]); } else { delete c.dataset.ld; c.removeAttribute("title"); c.removeAttribute("aria-description"); }
  }
  if (wait) markSoon();
}
function markSoon() { if (!LD.t) LD.t = setTimeout(() => { LD.t = 0; loadMarks(); }, 200); }
var BODY_FONT = ""; const setTxt = (e, t) => { if (e.textContent !== t) e.textContent = t; };   // 바뀌었을 때만 넣음
function drawMap() {
  if (!mapState.loaded) return;
  if (window.devicePixelRatio % 1) alignCanvas(big);
  const dpr = big.dpr || 1; bctx.setTransform(dpr, 0, 0, dpr, 0, 0); bctx.imageSmoothingEnabled = false;
  paintSome();
  const tl = tilted(); if (tl) drawTilt(); const v = viewRect(); const b = mapState.bpp; const s = scaleFor(b); const tb = 64 * s, at = tl ? tiltAt : (x, z) => [(x - v.x0) / b, (z - v.z0) / b]; let ox, oz;
  if (tl) { bctx.clearRect(0, 0, v.W, v.H); wantStructs(v); pump(); } else {
  bctx.fillStyle = "#0b0f0d"; bctx.fillRect(0, 0, v.W, v.H);
  const tx0 = Math.floor(v.x0 / tb), tx1 = Math.floor(v.x1 / tb), tz0 = Math.floor(v.z0 / tb), tz1 = Math.floor(v.z1 / tb);
  const want = [];
  for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) {
    const key = tileKey(s, tx, tz); let t = mapState.tiles.get(key);
    const sx = (tx * tb - v.x0) / b, sy = (tz * tb - v.z0) / b, sw = tb / b;
    if (!t) { t = { state: 0, s }; mapState.tiles.set(key, t); want.push({ key, s, tx, tz, cave: caveOn() && s <= 16 ? mapState.caveY : undefined, d: Math.hypot((tx + .5) * tb - mapState.cx, (tz + .5) * tb - mapState.cz) }); }
    if (t.state === 2) bctx.drawImage(t.canvas, sx, sy, sw + 0.5, sw + 0.5);
    else drawFallback(tx * tb, tz * tb, tb, v, b, s);
  }
  // 빠른 밑그림: 한 단계 거친 타일(4배 넓음)을 먼저 받아서 화면 전체를 금방 채우고, 그 위에 자세한 타일을 가운데부터 채움
  const cs = s * 4;
  const heavy = mapState.dim !== 0 || (mainEx && mainEx.gpu_mode(MCV, 0) > 0);   // 옛 버전 지상은 계산이 가벼워서 넓은 밑그림이 필요 없음
  if ((heavy || s < 256) && !(caveOn() && s <= 16)) { const ctb = 64 * cs;
    for (let tz = Math.floor(v.z0 / ctb); tz <= Math.floor(v.z1 / ctb); tz++) for (let tx = Math.floor(v.x0 / ctb); tx <= Math.floor(v.x1 / ctb); tx++) {
      const key = tileKey(cs, tx, tz); if (mapState.tiles.has(key)) continue; mapState.tiles.set(key, { state: 0, s: cs });
      want.push({ key, s: cs, tx, tz, coarse: true, d: Math.hypot((tx + .5) * ctb - mapState.cx, (tz + .5) * ctb - mapState.cz) }); } }
  if (mapState.queue.length) mapState.queue = mapState.queue.filter(j => { if (j.s === s || j.s === cs) return true; const t = mapState.tiles.get(j.key); if (t && t.state === 0) mapState.tiles.delete(j.key); return false; });
  if (want.length || mapState.queue.length) {
    const all = want.concat(mapState.queue), seen = new Set(), cx = mapState.cx, cz = mapState.cz;
    mapState.queue = all.filter(j => { if (seen.has(j.key)) return false; seen.add(j.key); const t = mapState.tiles.get(j.key); return t && t.state === 0; });
    for (const j of mapState.queue) { const tb2 = 64 * j.s; j.d = (j.coarse ? -1e12 : j.s === s ? 0 : 1e12) + Math.hypot((j.tx + .5) * tb2 - cx, (j.tz + .5) * tb2 - cz); }
    mapState.queue.sort((a, c) => a.d - c.d);
  }
  wantStructs(v); pump();
  // 타일 저장 한도: 화면에 보이는 타일은 절대 지우지 않고, 화면에서 먼 것부터 지움 (넓은 화면에서 움직일 때마다 다시 불러오던 문제)
  { const vis = (tx1 - tx0 + 1) * (tz1 - tz0 + 1), cap = Math.max(3000, vis * 3);
    if (mapState.tiles.size > cap) {
      const cur = `:${s}:`, cand = [];
      for (const [k, t] of mapState.tiles) { if (t.state !== 2) continue; const f = k.split(":"), ts = +f[3], tx = +f[4], tz = +f[5];
        if (ts === s && tx >= tx0 && tx <= tx1 && tz >= tz0 && tz <= tz1) continue;   // 지금 보이는 것
        if (ts === s * 4 && tx >= Math.floor(tx0 / 4) && tx <= Math.floor(tx1 / 4) && tz >= Math.floor(tz0 / 4) && tz <= Math.floor(tz1 / 4)) continue;   // 지금 보이는 밑그림 (지우면 다시 받느라 계속 계산하게 됨)
        const d = ts !== s ? 1e12 : Math.hypot((tx + .5) * tb - mapState.cx, (tz + .5) * tb - mapState.cz); cand.push([d, k]); }
      cand.sort((a, c) => c[0] - a[0]);
      for (const [, k] of cand) { if (mapState.tiles.size <= cap * 2 / 3) break; mapState.tiles.delete(k); }
    } }
  bctx.strokeStyle = "rgba(255,255,255,.18)"; bctx.lineWidth = 1;
  ox = (0 - v.x0) / b; oz = (0 - v.z0) / b;
  bctx.beginPath(); bctx.moveTo(ox, 0); bctx.lineTo(ox, v.H); bctx.moveTo(0, oz); bctx.lineTo(v.W, oz); bctx.stroke();
  // 월드 파일로 불러온 범위 (점선)
  { const sc = mapState.scan && mapState.scan[mapState.dim];
    if (sc && sc.regions.length) {
      bctx.save(); bctx.setLineDash([4, 4]); bctx.strokeStyle = "rgba(47,158,85,.9)"; bctx.lineWidth = 1.5;
      for (const [rx, rz] of sc.regions) { const px = (rx * 512 - v.x0) / b, pz = (rz * 512 - v.z0) / b; if (px > v.W || pz > v.H || px + 512 / b < 0 || pz + 512 / b < 0) continue; bctx.strokeRect(px, pz, 512 / b, 512 / b); }
      bctx.restore();
    } }
  // grid lines: chunk (16 blocks) when zoomed in, region (512 blocks) otherwise
  const gridLines = (step, style) => {
    bctx.beginPath();
    for (let x = Math.ceil(v.x0 / step) * step; x <= v.x1; x += step) { const p = Math.round((x - v.x0) / b) + 0.5; bctx.moveTo(p, 0); bctx.lineTo(p, v.H); }
    for (let z = Math.ceil(v.z0 / step) * step; z <= v.z1; z += step) { const p = Math.round((z - v.z0) / b) + 0.5; bctx.moveTo(0, p); bctx.lineTo(v.W, p); }
    bctx.strokeStyle = style; bctx.lineWidth = 1; bctx.stroke();
  };
  const cpx = 16 / b, rpx = 512 / b;
  if (cpx >= 10) gridLines(16, `rgba(255,255,255,${Math.min(0.32, 0.12 + (cpx - 10) / 14 * 0.2)})`);
  else if (rpx >= 20) gridLines(512, "rgba(255,255,255,0.28)");
  if (cpx >= 10) gridLines(512, "rgba(255,255,255,0.45)");   // 확대했을 때도 512칸 선은 진하게
  // 0, 0 축은 조금 더 진하게
  bctx.beginPath(); bctx.moveTo(Math.round(ox) + 0.5, 0); bctx.lineTo(Math.round(ox) + 0.5, v.H); bctx.moveTo(0, Math.round(oz) + 0.5); bctx.lineTo(v.W, Math.round(oz) + 0.5);
  bctx.strokeStyle = "rgba(255,255,255,0.5)"; bctx.lineWidth = 1; bctx.stroke();
  }
  // structures (cached per 2048-block tile, so panning never makes them blink)
  mapState.hits = [];
  const iconPx = mapState.iconPx;
  const [sx0, sx1, sz0, sz1] = tileRange(v, STILE, 1);
  const hidden = []; const visited = visitedSet();
  if (mapState.show.has(205) && mapState.dim === 0) {
    if (b > MAXBPP[205] / (tl ? 2 : 1)) hidden.push("Tronçon de slime");
    else {
      bctx.fillStyle = "rgba(80,210,70,0.42)";
      for (let cz = Math.floor(v.z0 / 16); cz <= Math.floor(v.z1 / 16); cz++) for (let cx = Math.floor(v.x0 / 16); cx <= Math.floor(v.x1 / 16); cx++)
        if (isSlime(cx, cz)) { if (!tl) { bctx.fillRect((cx * 16 - v.x0) / b, (cz * 16 - v.z0) / b, 16 / b, 16 / b); continue; }
          const q = [[0, 0], [16, 0], [16, 16], [0, 16]].map(([i, j]) => tiltAt(cx * 16 + i, cz * 16 + j)); if (q.some(p => p[0] < -9e4)) continue; bctx.beginPath(); q.forEach((p, i) => i ? bctx.lineTo(...p) : bctx.moveTo(...p)); bctx.fill(); }
    }
  }
  // 아이콘 겹침 순서: 흔한 구조물을 먼저(뒤에) 그리고 드문 구조물을 나중(앞)에 그림. 생성 간격·빈도·바이옴 제한으로 매긴 대략적 순위
  const RARE = [204, 202, 203, 210, 211, 212, 15, 17, 200, 201, 100, 101, 102, 14, 7, 6, 20, 25, 5, 11, 12, 26, 1, 3, 4, 2, 24, 8, 10, 22, 19, 18, 13, 21, 121, 9, 27, 207, 208];
  const rank = st => { const i = RARE.indexOf(st); return i < 0 ? RARE.length / 2 : i; };
  KS.n.clear(); const kn = k => KS.n.set(k, (KS.n.get(k) || 0) + 1);
  for (const st of [...mapState.show].sort((a, c) => rank(a) - rank(c))) {
    const img = ICONS[st]; const name = SNAME[st], K = kindOf(st), kSee = K && (KS.open === String(st) || kindAnyOff(st));
    if (st >= 401 && st <= 403) continue;   // 던전 몹 칩은 201을 그릴 때 거름
    if (!SBY[st] || (SBY[st].dim !== mapState.dim && !SBY[st].anyDim)) continue;
    const put = (x, y, z, flag) => {
      const [ix, iz] = dispXZ(st, x, z); let [px, py, far] = at(ix, iz), size = iconPx; if (tl) { size = Math.round(iconPx * Math.max(.6, Math.min(1, Math.sqrt(far || 1)))) | 1; py -= size * .45; }   // 기울인 지도: 땅 위에 서 있게, 먼 것은 조금 작게
      if (px < -20 || py < -20 || px > v.W + 20 || py > v.H + 20) return;
      if (kSee) { const k = K.f(flag, x, z); if (k >= 0) { kn(st + ":" + k); if (KS.off.has(st + ":" + k)) return; } } else if (!K && st !== 201) kn(String(st));
      const vis = visited.has(`${st}:${x}:${z}`);
      const im = KS.plain && st !== 210 ? (st === 201 ? ICONS["201_1"] : st === 121 ? ICONS[21] : img) : st === 201 ? ICONS["201_" + ([0, 1, 1, 3][(flag >> 4) & 3])] : st === 210 ? ICONS[MOB_ICON[flag] || 210]
        : st === 19 && flagOK(19) ? ICONS["19_" + (flag & 3)] : st === 5 ? villageIcon(flag) : st === 4 ? iglooIcon(flag) : st === 200 ? caveIcon(flag) : st === 26 ? campIcon(x, z) : st === 7 ? shipIcon(flag) : st === 6 ? ruinIcon(flag) : st === 15 ? mineIcon(flag) : st === 213 ? fossilIcon(flag) : st === 20 && (flag & 1) ? ICONS["20_g"] : (st === 21 || st === 121) ? (ICONS[`ec_${(flag >>> 24) & 3}${st === 121 ? "s" : ""}`] || img) : (st === 11 || st === 12) && flagOK(st) ? (ICONS[`rp_${((flag >> 5) & 1) * 10 + (flag >> 8)}_${flag & 15}_${(flag >> 4) & 1}`] || img) : img;
      { const S = Math.round(iconS(size) * (im._wide || 1)), H = Math.round(S * im.height / im.width); bctx.globalAlpha = vis ? 0.35 : 1; bctx.drawImage(im, Math.round(px - S / 2), Math.round(py - H / 2), S, H); bctx.globalAlpha = 1; }
      mapState.hits.push({ px, py, r: size / 2 + 2, label: `${name} (${ix}, ${iz})${vis ? " · visité" : ""}`, st, x, y, z, flag, img: im });
    };
    if (st >= 210 && st <= 212) {
      const sc = mapState.scan && mapState.scan[mapState.dim]; if (!sc) continue;
      if (b > MAXBPP[st]) { hidden.push(name); continue; }
      const arr = st === 210 ? sc.spawners : st === 211 ? sc.lavaSky : sc.lavaIn;
      for (const e of arr) if (e[0] >= v.x0 - 40 && e[0] <= v.x1 + 40 && e[2] >= v.z0 - 40 && e[2] <= v.z1 + 40) put(e[0], e[1], e[2], e[3]);
      continue;
    }
    if (st === 205 || st === 206 || st === 207 || st === 208) continue;
    if (st === 204) {
      if (b > MAXBPP[st]) { hidden.push(name); continue; }
      bctx.lineCap = "round"; bctx.lineJoin = "round";
      for (let tz = sz0; tz <= sz1; tz++) for (let tx = sx0; tx <= sx1; tx++) {
        const arr = mapState.sc.get(`204:${tx}:${tz}`); if (!arr) continue;
        for (let i = 0; i + 27 < arr.length; i += 28) {
          const pts = []; for (let k = 1; k <= 6; k++) pts.push([arr[i + k * 4], arr[i + k * 4 + 1], arr[i + k * 4 + 2]]);
          bctx.beginPath(); if (!tl) pts.forEach((q, k) => { const X = (q[0] - v.x0) / b, Y = (q[2] - v.z0) / b; k ? bctx.lineTo(X, Y) : bctx.moveTo(X, Y); });
          else { let pen = false; for (let k = 0; k < 5; k++) for (let m = 0; m < 12; m++) { const e = m / 12, [X, Y] = tiltAt(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * e, pts[k][2] + (pts[k + 1][2] - pts[k][2]) * e); if (X < -9e4) { pen = false; continue; } pen ? bctx.lineTo(X, Y) : bctx.moveTo(X, Y); pen = true; } }   // 땅을 따라 굽게
          bctx.strokeStyle = "rgba(255,255,255,0.55)"; bctx.lineWidth = Math.min(tl ? 7 : 99, Math.max(4, 9 / b)); bctx.stroke();
          bctx.strokeStyle = "rgba(25,18,14,0.85)"; bctx.lineWidth = Math.min(tl ? 4 : 99, Math.max(2, 6 / b)); bctx.stroke();
          const n0 = mapState.hits.length;
          put(arr[i], arr[i + 1], arr[i + 2], arr[i + 3]);
          if (mapState.hits.length > n0) mapState.hits[mapState.hits.length - 1].path = pts;
        }
      }
      continue;
    }
    if (st === 201 || st === 202 || st === 203) {
      if (b > MAXBPP[st]) { hidden.push(name); continue; }
      for (let tz = Math.floor(v.z0 / 256) - 1; tz <= Math.floor(v.z1 / 256) + 1; tz++) for (let tx = Math.floor(v.x0 / 256) - 1; tx <= Math.floor(v.x1 / 256) + 1; tx++) {
        const a = mapState.sc.get(`f:${tx}:${tz}`); if (!a) continue;
        for (let i = 0; i < a.length; i += 4) { const kind = a[i + 3] & 15; if (kind !== st - 200) continue;
          if (st === 201) { const m = [401, 402, 402, 403][(a[i + 3] >> 4) & 3], [X, Y] = at(a[i], a[i + 2]); if (X > -20 && Y > -20 && X < v.W + 20 && Y < v.H + 20) kn(String(m)); if (!mapState.show.has(m)) continue; }   // 몹 종류 칩이 꺼져 있으면 건너뜀
          put(a[i], a[i + 1], a[i + 2], a[i + 3]); }
      }
      continue;
    }
    if (st === 200) {
      if (b > MAXBPP[200]) { hidden.push(name); continue; }
      for (let tz = Math.floor(v.z0 / 256) - 1; tz <= Math.floor(v.z1 / 256) + 1; tz++) for (let tx = Math.floor(v.x0 / 256) - 1; tx <= Math.floor(v.x1 / 256) + 1; tx++) {
        const a = mapState.sc.get(`e:${tx}:${tz}`); if (!a) continue;
        for (let i = 0; i < a.length; i += 4) put(a[i], a[i + 1], a[i + 2], a[i + 3]);
      }
      continue;
    }
    if (GLOBAL_ST.has(st)) { const a = mapState.globals[st] || []; for (let i = 0; i < a.length; i += 4) put(a[i], a[i + 1], a[i + 2], a[i + 3]); continue; }
    if (b > (MAXBPP[st] || 64)) { hidden.push(name); continue; }
    const [ra, rb, rc, re] = tileRange(v, stSize(st), 1); for (let tz = rc; tz <= re; tz++) for (let tx = ra; tx <= rb; tx++) {
      const arr = mapState.sc.get(`${st}:${tx}:${tz}`); if (!arr) continue;
      for (let i = 0; i < arr.length; i += 4) put(arr[i], arr[i + 1], arr[i + 2], arr[i + 3]);
    }
  }
  kindCounts();
  setTxt($("hiddenNote"), hidden.length ? `Zoomez pour voir : ${hidden.join(", ")}` : "");
  markSoon();
  $("caveHint").style.color = "var(--warn, #b45309)";
  setTxt($("caveHint"), caveOn() && s > 16 ? "Zoomez davantage pour voir la coupe des grottes (jusqu’à 1:16)." : "");
  // spawn
  if (mapState.dim === 0 && mapState.show.has(206)) {
    const S = iconS(iconPx); let [spx, spy] = at(mapState.spawn[0], mapState.spawn[1]); if (tl) spy -= S * .45;
    bctx.drawImage(ICONS.spawn, Math.round(spx - S / 2), Math.round(spy - S / 2), S, S);
    mapState.hits.push({ px: spx, py: spy, r: S / 2, label: `Apparition (${mapState.spawn[0]}, ${mapState.spawn[1]})`, st: 206, x: mapState.spawn[0], z: mapState.spawn[1], img: ICONS.spawn });
  }
  if (mapState.dim === 1 && mapState.endc) drawEndCenter(v, b, iconPx);
  drawBm(v, b, at);
  drawLink(v, b, at);
  drawSelRing();
  if (!tl) { // 좌표 눈금 (구조물 아이콘보다 위에 그려서 가려지지 않게): 512의 배수 (멀리서는 1024, 2048 … 로 성기게). 위쪽에 X, 왼쪽에 Z
    let st = 512; while (st / b < 70) st *= 2;
    bctx.save(); bctx.font = "11px ui-monospace, Menlo, monospace"; bctx.textBaseline = "middle";
    const lab = (t, x, y, al) => { bctx.textAlign = al; const w = bctx.measureText(t).width; const lx = al === "center" ? x - w / 2 : x;
      bctx.fillStyle = "rgba(12,16,14,.72)"; bctx.fillRect(lx - 3, y - 8, w + 6, 16); bctx.fillStyle = "#e8eee9"; bctx.fillText(t, x, y); };
    for (let x = Math.ceil(v.x0 / st) * st; x <= v.x1; x += st) { const p = (x - v.x0) / b; if (p < 30 || p > v.W - 60) continue; lab(String(x), p, 12 + PH.top, "center"); }
    for (let z = Math.ceil(v.z0 / st) * st; z <= v.z1; z += st) { const p = (z - v.z0) / b; if (p < 30 + PH.top || p > v.H - 46 - PH.bot) continue; lab(String(z), 4, p, "left"); }
    // 원점 표시
    if (ox > -20 && oz > -20 && ox < v.W + 20 && oz < v.H + 20) {
      const endMid = mapState.dim === 1 && mapState.show.has(207) && mapState.endc;   // 엔드 중앙 섬 아이콘이 원점에 있으면 점은 빼고 글자는 아이콘 아래로
      if (!endMid) { bctx.beginPath(); bctx.arc(ox, oz, 3, 0, Math.PI * 2); bctx.fillStyle = "#fff"; bctx.fill(); bctx.lineWidth = 1.5; bctx.strokeStyle = "#111"; bctx.stroke(); }
      if (endMid) lab("0, 0", ox, oz + iconS(iconPx) / 2 + 10, "center"); else lab("0, 0", ox + 7, oz + 11, "left");
    }
    bctx.restore();
  }
  if (mapState.hovKey) {   // 마우스가 가까이 간 아이콘: 조금 키우고 흰 테두리 (정보 창을 연 아이콘은 노란 테두리 그대로)
    const h = (mapState.hits || []).find(h => h.st + ":" + h.x + ":" + h.z === mapState.hovKey);
    if (h && !(popHit && h.st === popHit.st && h.x === popHit.x && h.z === popHit.z)) drawBigIcon(h, "#ffffff");
  }
  if (mapState.pin && mapState.pin.d === mapState.dim) {   // 누른 지점 / 이동한 지점 표시
    const [px, py] = at(mapState.pin.fx ?? mapState.pin.x + 0.5, mapState.pin.fz ?? mapState.pin.z + 0.5);   // 누른 점 그대로 (좌표로 이동했을 때는 칸 가운데)
    drawTack(bctx, px, py, mapState.pin.t, 1.2, true);
  }
  if (PH.label) PH.label(); if (tl) return;
  const nice = [16, 32, 64, 128, 256, 512, 1000, 2000, 5000, 10000, 20000, 50000]; let len = nice[0];
  for (const n of nice) if (n / b <= 140) len = n;
  bctx.fillStyle = "rgba(12,16,14,.78)"; bctx.fillRect(v.W - len / b - 22, v.H - 30 - PH.bot, len / b + 12, 20);
  bctx.fillStyle = "#e8eee9"; bctx.fillRect(v.W - len / b - 16, v.H - 16 - PH.bot, len / b, 3);
  bctx.font = "11px " + (BODY_FONT = BODY_FONT || getComputedStyle(document.body).fontFamily); bctx.textAlign = "right"; bctx.fillText(`${fmt(len)} blocs`, v.W - 16, v.H - 21 - PH.bot);
}
function drawFallback(wx, wz, tb, v, b, s) {
  for (const cs of [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048]) {
    if (cs <= s) continue; if (caveOn() && s <= 16 && cs > 16) break; const ctb = 64 * cs;
    const t = mapState.tiles.get(tileKey(cs, Math.floor(wx / ctb), Math.floor(wz / ctb)));
    if (t && t.state === 2) {
      const ox = (wx - Math.floor(wx / ctb) * ctb) / cs, oz = (wz - Math.floor(wz / ctb) * ctb) / cs, w = tb / cs;
      bctx.drawImage(t.canvas, ox, oz, w, w, (wx - v.x0) / b, (wz - v.z0) / b, tb / b + 0.5, tb / b + 0.5); return;
    }
  }
}
const DIM_NAME = { 0: "Surface", "-1": "Nether", 1: "L'End" };
function resetDimCaches() {
  mapState.gen++; mapState.req++; for (const t of tiltLive) tiltFree(t); if (v3.on && v3.caveOn) setTimeout(reqCave3D, 50); v3.jump = true;
  mapState.tiles.clear(); mapState.queue = []; mapState.sc.clear(); mapState.squeue = []; mapState.globals = {};
  mapState.nearRows = []; mapState.near2done = false;
}
// 지금 차원의 중심 기준으로 가까운 구조물 목록을 다시 계산
function requestNear() {
  const d = mapState.dim, w = mapWorkers[mapWorkers.length - 1];
  const extra = STRUCTS.filter(s => s.dim === d && s.map && !GLOBAL_ST.has(s.id) && s.id < 200).map(s => s.id);
  const c = d === 0 ? mapState.spawn : d === -1 ? [Math.round(mapState.spawn[0] / 8), Math.round(mapState.spawn[1] / 8)] : [0, 0];
  mapState.nearCenter = c;
  $("nearTitle").textContent = d === 0 ? "Structures près du point d’apparition" : d === -1 ? "Structures près du point d’apparition du Nether (÷8)" : "Structures près de l’île centrale (0, 0)";
  $("nearList").innerHTML = `<span class="hint">Calcul…</span>`;
  if (d === 0) mapWorkers.reduce((a, b) => (a.busy <= b.busy ? a : b)).postMessage({ type: "near", req: mapState.req, lo: mapState.lo, hi: mapState.hi, R: 6000, types: STRUCTS.filter(s => !s.map).map(s => s.id) });   // 기본 구조물만 (wasm 쪽 칸이 16개뿐)
  const R = d === 1 ? 3000 : 1500, small = extra.filter(st => st === 22), rest = extra.filter(st => st !== 22);
  mapState.near2left = (rest.length ? 1 : 0) + (small.length ? 1 : 0);
  const req = mapState.req; w.postMessage({ type: "nearStop" });
  // 지도를 먼저 그리고 목록은 그 뒤에 (pump에서 부름). 지도가 안 보이는 등으로 5초를 넘기면 그냥 시작
  const go = mapState.nearGo = () => {
    if (mapState.nearGo !== go) return; mapState.nearGo = null; if (req !== mapState.req) return;
    if (rest.length) w.postMessage({ type: "near2", req: mapState.req, lo: mapState.lo, hi: mapState.hi, dim: d, cx: c[0], cz: c[1], R, types: rest });
    if (small.length) w.postMessage({ type: "near2", req: mapState.req, lo: mapState.lo, hi: mapState.hi, dim: d, cx: c[0], cz: c[1], R: 1500, types: small });
  };
  if (d === 0 || (d === -1 && ED)) setTimeout(go, 5000); else go();   // 느린 구조물이 없는 차원은 바로
  if (!mapState.near2left) mapState.near2done = true;
}
async function openMapSeed(text) {
  lastSeedText = String(text).trim();
  closePop(); mapState.pin = null;
  await ensureMapWorkers();
  const u = parseSeed(text); const [lo, hi] = split(u);
  mapState.lo = lo; mapState.hi = hi; mapState.seed = seedStr(lo, hi);
  resetDimCaches();
  hoverEx.set_seed(lo, hi, hoverEx.mc_wd()); hoverEx.spawn_xz();   // 자바는 마을과 나무까지 본 자리가 일꾼에게서 곧 옴 (near)
  const o = hoverEx.out_ptr() >> 2; const m = new Int32Array(hoverEx.memory.buffer);
  mapState.spawn = [m[o + 80], m[o + 81]];
  // 엔드 중앙 섬: 기둥 10개, 출구 차원문, 드래곤 관문 20개와 연결된 바깥 관문
  // 엔드 중앙 섬 계산은 오래 걸려서(베드락은 몇 초) 일꾼에게 맡기고, 끝나면 그림 (그동안 화면이 멈추지 않게)
  mapState.endc = null; mapState.endcReq = (mapState.endcReq || 0) + 1;
  { const w = mapWorkers[mapWorkers.length - 1]; w.busy = (w.busy || 0) + 4; w.postMessage({ type: "endc", req: mapState.endcReq, lo, hi }); }   // 바쁜 일꾼으로 표시해서 타일은 다른 일꾼이 먼저 받음
  if (mapState.dim !== 0) hoverEx.set_seed_dim(lo, hi, hoverEx.mc_wd(), mapState.dim);
  const home = homeOf(mapState.dim); mapState.cx = home[0]; mapState.cz = home[1]; mapState.bpp = mapState.dim === 1 ? 8 : 4;
  { const iv = mapState.initView; mapState.initView = null;   // 새로고침 전에 보던 곳
    if (iv && iv.d === mapState.dim) { if (Number.isFinite(iv.x) && Number.isFinite(iv.z)) { mapState.cx = clampXZ(iv.x); mapState.cz = clampXZ(iv.z); } if (iv.b > 0) mapState.bpp = clampB(iv.b); } }
  mapState.loaded = true;
  const isNum = /^-?\d+$/.test(String(text).trim());
  $("mapMsg").textContent = isNum ? "" : `Graine textuelle "${String(text).trim()}" convertie en graine numérique ${mapState.seed}.`;
  requestNear();
  loadScan();
  renderBm();
  resizeMap();
}
function homeOf(d) { return d === 0 ? mapState.spawn : d === -1 ? [Math.round(mapState.spawn[0] / 8), Math.round(mapState.spawn[1] / 8)] : [0, 0]; }
function setDim(d) {
  if (d === mapState.dim) return;
  closePop(); clearPin(); if (d !== 0 && v3.on) set3D(false);
  const prev = mapState.dim;
  // 오버월드 ↔ 네더는 좌표를 8배로 맞춰서 같은 곳을 보여 줌
  if (prev === 0 && d === -1) { mapState.cx /= 8; mapState.cz /= 8; }
  else if (prev === -1 && d === 0) { mapState.cx *= 8; mapState.cz *= 8; }
  else { const h = homeOf(d); mapState.cx = h[0]; mapState.cz = h[1]; mapState.bpp = d === 1 ? 8 : 4; }
  mapState.dim = d; applyDimView();
  document.querySelectorAll("#dimSeg button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.dim === d ? "true" : "false"));
  $("caveBox").hidden = d !== 0; $("scanBox").hidden = true;   /* 월드 파일 읽기: 쓸 일이 적어서 숨김 (코드는 남겨 둠) */ $("dragonBox").hidden = d !== 1;
  scanSummary();
  renderMapChips();
  if (!mapState.loaded) return;
  resetDimCaches();
  hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), d);
  requestNear();
  scheduleDraw();
}
document.querySelectorAll("#dimSeg button").forEach(b => b.addEventListener("click", () => setDim(+b.dataset.dim)));
function renderNear() {
  const visited = visitedSet(), c = mapState.nearCenter || [0, 0];
  const rows = (mapState.nearRows || []).filter(r => SBY[r.id] && SBY[r.id].dim === mapState.dim).sort((a, b) => a.dist - b.dist);
  const R = mapState.dim === 0 ? "6,000" : mapState.dim === 1 ? "3,000" : "1,500";
  $("nearList").innerHTML = rows.length ? rows.map(r => `<button type="button" data-x="${r.x}" data-z="${r.z}"${visited.has(`${r.id}:${r.x}:${r.z}`) ? ' style="opacity:.45"' : ''}>${iconTag(r.id, 16)}<span>${SBY[r.id].name} <span class="d">(${dispXZ(r.id, r.x, r.z).join(", ")})</span></span><span class="d">${fmt(r.dist)} blocs</span></button>`).join("") + (mapState.near2done ? "" : `<span class="hint">Calcul de la suite…</span>`) : `<span class="hint">${mapState.near2done ? `${R} blocs.` : "Calcul…"}</span>`;
}
$("nearList").addEventListener("click", (e) => { const bt = e.target.closest("button[data-x]"); if (!bt) return; mapState.cx = +bt.dataset.x; mapState.cz = +bt.dataset.z; mapState.bpp = Math.min(mapState.bpp, 2); scheduleDraw(); });
// 내 월드에서 아이템 찾기: 지도 가운데에서 가까운 구역부터 상자를 계산해서(설명 창의 상자와 같은 계산) 이름이 맞는 것을 모음
const FIT = {"h": "Chercher un objet", "ph": "Chercher par nom", "stop": "Arrêter", "hint": "Touchez un nom pour chercher dans les coffres à partir du centre de la carte. Les coffres de donjon ne sont pas inclus.", "mine": "Inclure les wagonnets des mines (lent)", "run": "Recherche… jusqu’à @ blocs", "none": "Rien dans un rayon de @ blocs. Essayez aussi une autre dimension.", "done": "Trouvé dans un rayon de @ blocs.", "elytra": "cadre dans le navire de l’End", "pop": "Souvent cherchés", "all": "Tout afficher", "less": "Réduire", "items": "Objets", "ench": "Enchantements", "again": "Chercher autre chose", "sim": "Noms proches", "nom": "Aucun nom proche."};
// 상자에서 실제로 나오는 것 (차원별, 자바와 베드락을 합침)과 먼저 보여 줄 것. e: = 마법
const FI_IDS = { "0": "abandoned_camp_map acacia_planks acacia_sapling activator_rail amethyst_shard apple arrow baked_potato bamboo bamboo_hanging_sign bamboo_planks barrel beef beetroot_seeds beetroot_soup bell black_wool blue_ice bolt_armor_trim_smithing_template bone bone_meal book bow bowl bread bucket bundle buried_ancient_city_map buried_mineshaft_map buried_treasure_map buried_trial_chambers_map cactus cake candle carrots chiseled_soulshale clay_ball clock coal coast_armor_trim_smithing_template cobweb cod compass cooked_cod cooked_salmon copper_axe copper_boots copper_chestplate copper_horse_armor copper_ingot copper_leggings copper_nautilus_armor copper_spear copper_sword creeper_banner_pattern crossbow dandelion dark_oak_log dead_bush desert_pyramid_map detector_rail diamond diamond_axe diamond_block diamond_chestplate diamond_hoe diamond_horse_armor diamond_leggings diamond_nautilus_armor diamond_pickaxe disc_fragment_5 dune_armor_trim_smithing_template echo_shard egg emerald emerald_block enchanted_book enchanted_golden_apple ender_pearl experience_bottle eye_armor_trim_smithing_template feather fern filled_map fire_charge fishing_rod flint flint_and_steel flower_pot furnace glass_bottle glistering_melon_slice glow_berries goat_horn gold_block gold_ingot gold_nugget golden_apple golden_axe golden_boots golden_carrot golden_chestplate golden_helmet golden_hoe golden_horse_armor golden_leggings golden_nautilus_armor golden_pickaxe golden_shovel golden_sword green_dye gunpowder heart_of_the_sea honey_bottle honeycomb ink_sac iron_axe iron_block iron_boots iron_chestplate iron_helmet iron_horse_armor iron_ingot iron_leggings iron_nautilus_armor iron_nugget iron_pickaxe iron_shovel iron_spear iron_sword jungle_pyramid_map lapis_lazuli large_fern lead leather leather_boots leather_chestplate leather_helmet leather_leggings light_weighted_pressure_plate lingering_potion lodestone map melon_seeds milk_bucket moss_block music_disc_13 music_disc_cat music_disc_creator_music_box music_disc_flurry music_disc_otherside music_disc_precipice mutton name_tag oak_sapling oak_sign obsidian ominous_bottle packed_ice paper poisonous_potato poppy porkchop potatoes potion powered_rail prismarine_crystals pumpkin pumpkin_pie pumpkin_seeds rabbit_hide rail redstone rotten_flesh saddle sand scaffolding sculk sculk_catalyst sculk_sensor sentry_armor_trim_smithing_template shears shield short_grass silence_armor_trim_smithing_template smooth_stone snow_block snowball soul_torch spider_eye splash_potion spruce_log spruce_sapling spruce_sign spyglass stick stone stone_axe stone_bricks stone_pickaxe straw_bed string suspicious_stew sweet_berries tall_grass tipped_arrow tnt torch trial_key trident tripwire_hook tuff ward_armor_trim_smithing_template warm_ocean_ruins_map water_bucket wheat wheat_seeds white_candle white_cushion wild_armor_trim_smithing_template wind_charge wooden_axe woodland_mansion_map yellow_dye", "-1": "ancient_debris arrow bell bone_block clock cooked_porkchop copper_horse_armor creeper_banner_pattern crimson_fungus crimson_nylium crimson_roots crossbow crying_obsidian diamond diamond_boots diamond_chestplate diamond_helmet diamond_horse_armor diamond_leggings diamond_pickaxe diamond_shovel diamond_spear diamond_sword enchanted_book enchanted_golden_apple fire_charge flint flint_and_steel gilded_blackstone glistering_melon_slice glowstone gold_block gold_ingot gold_nugget golden_apple golden_axe golden_boots golden_carrot golden_chestplate golden_helmet golden_hoe golden_horse_armor golden_leggings golden_pickaxe golden_shovel golden_sword iron_block iron_chain iron_horse_armor iron_ingot iron_nugget iron_sword leather light_weighted_pressure_plate lodestone magma_cream music_disc_pigstep nether_wart netherite_ingot netherite_scrap netherite_upgrade_smithing_template obsidian porkchop quartz rib_armor_trim_smithing_template saddle snout_armor_trim_smithing_template soul_sand spectral_arrow string", "1": "beetroot_seeds copper_horse_armor diamond diamond_boots diamond_chestplate diamond_helmet diamond_horse_armor diamond_leggings diamond_pickaxe diamond_shovel diamond_spear diamond_sword emerald gold_ingot golden_horse_armor iron_boots iron_chestplate iron_helmet iron_horse_armor iron_ingot iron_leggings iron_pickaxe iron_shovel iron_sword saddle spire_armor_trim_smithing_template" };
const FI_TOP = { 0: "enchanted_golden_apple golden_apple diamond emerald iron_ingot gold_ingot obsidian saddle name_tag diamond_horse_armor heart_of_the_sea trident echo_shard experience_bottle e:mending e:swift_sneak", "-1": "netherite_upgrade_smithing_template netherite_ingot netherite_scrap ancient_debris enchanted_golden_apple golden_apple diamond gold_block obsidian saddle music_disc_pigstep snout_armor_trim_smithing_template rib_armor_trim_smithing_template e:soul_speed", 1: "elytra diamond diamond_sword diamond_pickaxe diamond_chestplate emerald iron_ingot gold_ingot saddle spire_armor_trim_smithing_template e:mending e:protection" };
const fiName = k => k.startsWith("e:") ? koEnch(k.slice(2)) : koItem(k);
const fiIds = d => [...FI_IDS[d].split(" "), ...(d === 0 && lootOK(9) ? ["vex_armor_trim_smithing_template", "chainmail_chestplate", "resin_clump", "stone_spear"] : [])];   // 뒤의 것은 대저택과 바다 폐허의 상자에서만
function fiList() {   // 지금 차원에서 찾을 수 있는 것. 베드락의 마법은 미리 알 수 없어서 뺌
  const d = mapState.dim, by = (a, b) => fiName(a).localeCompare(fiName(b), document.documentElement.lang || "ko"), uniq = L => { const s = new Set(); return L.filter(k => { const n = fiName(k); return !s.has(n) && s.add(n); }); };
  return { top: FI_TOP[d].split(" ").filter(k => !ED || !k.startsWith("e:")), items: uniq([...fiIds(d), ...(d === 1 ? ["elytra"] : [])]).sort(by), ench: ED || typeof KO === "undefined" ? [] : uniq(Object.keys(KO.e).map(k => "e:" + k)).sort(by) };
}
// 이름 견주기: 띄어쓰기, 대소문자, 악센트는 무시. 한글은 자모로 풀어서 한두 글쇠가 틀려도 찾고, 초성만 적어도 찾음. 영어 이름(아이디)도 받음
const fiKey = s => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u3099\u309a]/g, "").replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[^\p{L}\p{N}]/gu, "");
const fiCho = s => [...s.replace(/[^가-힣]/g, "")].map(c => String.fromCharCode(0x1100 + Math.floor((c.charCodeAt(0) - 0xac00) / 588))).join("");
const FI_AL = {};   // 흔히 쓰는 다른 이름
const fiSub = (q, t) => { let i = 0; for (const c of t) if (c === q[i]) i++; return i === q.length; };   // 글자가 차례대로 다 들어 있는지 (마법 황금 사과)
function fiDist(q, t) {   // q가 t의 어느 부분과 가장 비슷한지: 고쳐야 하는 글쇠 수
  let p = new Array(t.length + 1).fill(0);
  for (let i = 1; i <= q.length; i++) { const c = [i]; for (let j = 1; j <= t.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (q[i - 1] === t[j - 1] ? 0 : 1)); p = c; }
  return Math.min(...p);
}
function fiMatch(text, L) {   // 비슷한 차례로
  const cho = /^[ㄱ-ㅎ\s]+$/.test(text), q = fiKey(text); if (!q) return []; const max = cho ? 0 : q.length < 3 ? 0 : Math.max(1, Math.floor(q.length * .3)), o = [];
  for (const k of L) { const n = fiName(k); let s = 99;
    for (const t of cho ? [fiCho(n)] : [fiKey(n), fiKey(k.replace(/^e:/, "")), ...(FI_AL[k] || "").split(" ").filter(Boolean).map(fiKey)]) { const i = t.indexOf(q); if (i >= 0) s = Math.min(s, (i ? .3 : 0) + (t.length - q.length) * .002); else if (max) { const d = fiDist(q, t); if (d <= max) s = Math.min(s, d + Math.abs(t.length - q.length) * .03); } if (!cho && q.length > 4 && fiSub(q, t)) s = Math.min(s, 2 + (t.length - q.length) * .01); }
    if (s < 99) o.push([s, k]); }
  o.sort((a, b) => a[0] - b[0]); const near = o.length && o[0][0] < 1; return o.filter(v => !near || v[0] < 1).slice(0, 12).map(v => v[1]);
}
const FI_ST = { 0: [5, 13, 25, 27, 14, 1, 2, 4, 7, 10, 11, 26, 9, 6, 15], "-1": [18, 19, 12], 1: [21] }, FI_T = 1024, FI_N = 12, FI_MORE = 130;   // FI_MORE: 상자가 구조물 좌표에서 떨어질 수 있는 거리
let fiRun = 0;
const fiNorm = s => s.replace(/<[^>]*>/g, "").toLowerCase().trim();
function fiNames() {   // 아이템·마법 이름 추천 목록
  const K = typeof KO !== "undefined" ? KO : {}, s = new Set([...Object.keys(K.i || {}).map(koItem), ...Object.keys(K.e || {}).map(koEnch)]);
  return [...s].filter(Boolean).sort((a, b) => a.localeCompare(b));
}
function fiTiles(cx, cz, R) {   // 반경에 걸치는 구역을 가까운 차례로. md = 그 구역에서 가장 가까운 칸까지의 거리
  const T = FI_T, o = []; for (let tz = Math.floor((cz - R) / T); tz * T <= cz + R; tz++) for (let tx = Math.floor((cx - R) / T); tx * T <= cx + R; tx++) o.push({ tx, tz, md: Math.hypot(Math.max(tx * T - cx, 0, cx - tx * T - T + 1), Math.max(tz * T - cz, 0, cz - tz * T - T + 1)) });
  return o.sort((a, b) => a.md - b.md);
}
const FI_HAS = { 5: "acacia_sapling apple arrow barrel beef beetroot_seeds beetroot_soup black_wool blue_ice book bread brown_wool bucket bundle cactus clay_ball coal cod compass copper_horse_armor copper_spear dandelion dead_bush diamond diamond_horse_armor egg emerald enchanted_book feather fern flint flower_pot furnace gold_ingot gold_nugget golden_horse_armor gray_wool green_dye iron_boots iron_chestplate iron_helmet iron_horse_armor iron_ingot iron_leggings iron_nugget iron_pickaxe iron_shovel iron_spear iron_sword lapis_lazuli large_fern leather leather_boots leather_chestplate leather_helmet leather_leggings light_gray_wool map mutton oak_sapling obsidian paper poppy porkchop potato pumpkin_pie pumpkin_seeds redstone rotten_flesh saddle salmon shears short_grass smooth_stone snow_block snowball spruce_log spruce_sapling spruce_sign stick stone stone_bricks sweet_berries tall_grass torch water_bucket wheat wheat_seeds white_wool yellow_dye", 13: "amethyst_shard baked_potato bone book candle chiseled_soulshale coal compass diamond_hoe diamond_horse_armor diamond_leggings disc_fragment_5 echo_shard enchanted_book enchanted_golden_apple experience_bottle glow_berries golden_apple golden_carrot iron_leggings lead leather music_disc_13 music_disc_cat music_disc_otherside packed_ice potion sculk sculk_catalyst sculk_sensor silence_armor_trim_smithing_template snowball soul_torch suspicious_stew ward_armor_trim_smithing_template", 25: "acacia_planks amethyst_shard arrow baked_potato bamboo_hanging_sign bamboo_planks bolt_armor_trim_smithing_template bone_meal book bow bucket cake compass crossbow diamond diamond_axe diamond_block diamond_chestplate diamond_pickaxe egg emerald emerald_block enchanted_book enchanted_golden_apple ender_pearl fire_charge flow_armor_trim_smithing_template flow_banner_pattern glow_berries golden_apple golden_axe golden_carrot golden_pickaxe guster_banner_pattern heavy_core honey_bottle honeycomb iron_axe iron_block iron_chestplate iron_ingot lingering_potion milk_bucket moss_block music_disc_creator music_disc_creator_music_box music_disc_precipice ominous_bottle potion scaffolding shield snowball splash_potion stick stone_axe stone_pickaxe tipped_arrow torch trial_key trident tuff water_bucket wind_charge wooden_axe", 27: "apple book bread coal compass copper_horse_armor diamond diamond_horse_armor enchanted_book ender_pearl eye_armor_trim_smithing_template gold_ingot golden_apple golden_horse_armor iron_boots iron_chestplate iron_helmet iron_horse_armor iron_ingot iron_leggings iron_pickaxe iron_sword leather map music_disc_otherside paper redstone saddle", 14: "cooked_cod cooked_salmon copper_nautilus_armor diamond diamond_nautilus_armor emerald gold_ingot golden_nautilus_armor heart_of_the_sea iron_ingot iron_nautilus_armor iron_spear iron_sword leather_chestplate potion prismarine_crystals tnt", 1: "bone book copper_horse_armor diamond diamond_horse_armor dune_armor_trim_smithing_template emerald enchanted_book enchanted_golden_apple gold_ingot golden_apple golden_horse_armor gunpowder iron_horse_armor iron_ingot leather rotten_flesh saddle sand spider_eye string", 2: "arrow bamboo bone book copper_horse_armor diamond diamond_horse_armor emerald enchanted_book gold_ingot golden_horse_armor iron_horse_armor iron_ingot leather rotten_flesh saddle wild_armor_trim_smithing_template", 4: "apple coal emerald gold_nugget golden_apple music_disc_flurry rotten_flesh stone_axe wheat", 7: "bamboo book buried_treasure_map carrot clock coal coast_armor_trim_smithing_template compass copper_nautilus_armor diamond diamond_nautilus_armor emerald enchanted_book experience_bottle feather filled_map gold_ingot gold_nugget golden_nautilus_armor gunpowder iron_ingot iron_nautilus_armor iron_nugget lapis_lazuli leather_boots leather_chestplate leather_helmet leather_leggings map moss_block paper poisonous_potato potato pumpkin rotten_flesh suspicious_stew tnt wheat", 10: "arrow book carrot crossbow dark_oak_log enchanted_book experience_bottle goat_horn iron_ingot potato sentry_armor_trim_smithing_template string tripwire_hook wheat", 11: "bell clock enchanted_golden_apple fire_charge flint flint_and_steel glistering_melon_slice gold_block gold_ingot gold_nugget golden_apple golden_axe golden_boots golden_carrot golden_chestplate golden_helmet golden_hoe golden_horse_armor golden_leggings golden_pickaxe golden_shovel golden_sword iron_nugget light_weighted_pressure_plate lodestone obsidian", 26: "abandoned_camp_map arrow bone bow bowl bread bucket bundle buried_ancient_city_map buried_mineshaft_map buried_trial_chambers_map coal cobweb compass copper_axe copper_boots copper_chestplate copper_ingot copper_leggings copper_spear copper_sword desert_pyramid_map diamond fishing_rod flint_and_steel glass_bottle gold_ingot gunpowder iron_axe iron_boots iron_ingot iron_leggings iron_spear jungle_pyramid_map lead leather map potion rabbit_hide saddle shears spyglass straw_bed string warm_ocean_ruins_map wheat white_candle white_cushion wooden_axe woodland_mansion_map", 15: "activator_rail beetroot_seeds book bread coal detector_rail diamond enchanted_book enchanted_golden_apple glow_berries gold_ingot golden_apple iron_ingot iron_pickaxe lapis_lazuli melon_seeds music_disc_bounce name_tag powered_rail pumpkin_seeds rail redstone torch", 6: "book buried_treasure_map coal copper_nautilus_armor diamond_nautilus_armor emerald enchanted_book fishing_rod gold_nugget golden_apple golden_helmet golden_nautilus_armor iron_nautilus_armor leather_chestplate rotten_flesh stone_axe stone_spear wheat", 9: "beetroot_seeds bone book bread bucket chainmail_chestplate coal diamond_chestplate diamond_hoe enchanted_book enchanted_golden_apple gold_ingot golden_apple gunpowder iron_ingot lead melon_seeds music_disc_13 music_disc_cat pumpkin_seeds redstone resin_clump rotten_flesh string vex_armor_trim_smithing_template wheat", 18: "copper_horse_armor diamond diamond_horse_armor flint_and_steel gold_ingot golden_chestplate golden_horse_armor golden_sword iron_horse_armor iron_ingot nether_wart obsidian rib_armor_trim_smithing_template saddle", 19: "ancient_debris arrow bone_block book chain cooked_porkchop crimson_fungus crimson_nylium crimson_roots crossbow crying_obsidian diamond diamond_boots diamond_chestplate diamond_helmet diamond_leggings diamond_pickaxe diamond_shovel diamond_spear diamond_sword enchanted_book enchanted_golden_apple gilded_blackstone glowstone gold_block gold_ingot gold_nugget golden_apple golden_axe golden_boots golden_carrot golden_chestplate golden_helmet golden_hoe golden_leggings golden_sword iron_block iron_chain iron_ingot iron_nugget iron_sword leather lodestone magma_cream music_disc_pigstep netherite_ingot netherite_scrap netherite_upgrade_smithing_template obsidian piglin_banner_pattern porkchop quartz saddle snout_armor_trim_smithing_template soul_sand spectral_arrow string", 12: "bell clock enchanted_golden_apple fire_charge flint flint_and_steel glistering_melon_slice gold_block gold_ingot gold_nugget golden_apple golden_axe golden_boots golden_carrot golden_chestplate golden_helmet golden_hoe golden_horse_armor golden_leggings golden_pickaxe golden_shovel golden_sword iron_nugget light_weighted_pressure_plate lodestone obsidian" };   // 자바의 구조물마다 상자에서 나올 수 있는 아이템 (버전 모두 합친 것). 없는 아이템을 찾을 때는 건너뜀
async function fiSearch(q, mine, R, onRow, onStep) {
  const my = ++fiRun, d = mapState.dim, lo = mapState.lo, hi = mapState.hi, V = VER, cx = mapState.cx, cz = mapState.cz, rows = [], seen = new Set();
  const live = () => my === fiRun && mapState.dim === d && mapState.lo === lo && mapState.hi === hi && VER === V, rest = () => new Promise(r => setTimeout(r));
  const whole = fiNames().some(n => n.toLowerCase() === q), tmap = q === fiNorm(koItem("buried_treasure_map")), hit = k => { const t = fiNorm(k); if (tmap && t.startsWith(fiNorm("Carte au trésor") + " →")) return true; return whole ? t === q || t.startsWith(q + " (") || t.startsWith(q + " →") || t.includes("(") && t.slice(t.indexOf("(") + 1).replace(/\)$/, "").split(", ").some(v => v.replace(/ [ivx]+$/, "") === q) : t.includes(q); };   // 이름을 다 적었으면 그 아이템만 (다이아몬드 → 다이아몬드 검은 뺌)
  const ely = d === 1 && hit(koItem("elytra")), push = r => { rows.push(r); rows.sort((a, b) => a.dist - b.dist); onRow(rows.slice(0, FI_N)); };
  const isIt = !ED && fiIds(d).some(k => fiNorm(koItem(k)) === q), skip = st => isIt && FI_HAS[st] && !FI_HAS[st].split(" ").some(k => fiNorm(koItem(k)) === q);
  let t0 = performance.now(), far = 0;
  for (const t of fiTiles(cx, cz, R)) {
    if (t.md > R || (rows.length >= FI_N && t.md - FI_MORE > rows[FI_N - 1].dist)) break;
    far = Math.max(far, t.md);
    for (const st of FI_ST[d]) {
      if (!lootOK(st) && !(st === 21 && ely) || (st === 15 && !mine) || skip(st)) continue;
      if (performance.now() - t0 > 30) { onStep(Math.round(far)); await rest(); if (!live()) return null; t0 = performance.now(); }
      const x0 = t.tx * FI_T, z0 = t.tz * FI_T, read = s => { hoverEx.set_seed_dim(lo, hi, hoverEx.mc_wd(), d); const n = srect(hoverEx, s, x0, z0, x0 + FI_T - 1, z0 + FI_T - 1, 4096); return n > 0 ? Array.from(new Int32Array(hoverEx.memory.buffer, hoverEx.rect_ptr(), n * 4)) : []; };
      const A = read(st), ship = st === 21 && ely ? read(121) : [];
      for (let i = 0; i < ship.length; i += 4) { const dist = Math.hypot(ship[i] - cx, ship[i + 2] - cz); if (dist <= R) push({ st: 121, hit: ship.slice(i, i + 4), x: ship[i], z: ship[i + 2], dist, txt: koItem("elytra") + " · " + FIT.elytra }); }
      for (let i = 0; i < A.length; i += 4) {
        const key = `${st}:${A[i]}:${A[i + 2]}`, near = Math.hypot(A[i] - cx, A[i + 2] - cz); if (seen.has(key) || !lootOK(st) || near > R + FI_MORE || (rows.length >= FI_N && near - FI_MORE > rows[FI_N - 1].dist)) continue; seen.add(key);
        if (performance.now() - t0 > 30) { onStep(Math.round(far)); await rest(); if (!live()) return null; t0 = performance.now(); }
        let ch = []; try { ch = await lootChests(st, A[i], A[i + 2]); } catch (e) {} if (!live()) return null;
        const got = new Map(); let best = null;
        for (const c0 of ch) {   // 후보가 갈리는 상자는 후보마다 보고, 아이템이 나올 비율을 더함 (한 후보에만 있으면 목록에 % 표시)
          const H = (c0.cd || (c0.alt && c0.alt.p ? [[1 - c0.alt.p, c0], [c0.alt.p, c0.alt]] : [[1, c0]])).map(([p, c]) => [p, c, [...c.items].filter(([n]) => hit(n))]).filter(h => h[2].length); if (!H.length) continue;
          const p = Math.min(1, H.reduce((a, h) => a + h[0], 0)), [, c, k] = H.reduce((a, h) => h[0] > a[0] ? h : a), sure = p > .995;
          for (const [n, v] of k) { const m = n.replace(/<[^>]*>/g, ""); got.set(m, (got.get(m) || 0) + v); } const dd = Math.hypot(c.x - cx, c.z - cz); if (!best || sure > best.sure || (sure === best.sure && dd < best.dd)) best = { dd, c, p, sure }; }
        if (best && best.dd <= R) push({ st, hit: A.slice(i, i + 4), x: best.c.x, y: best.c.y, z: best.c.z, dist: best.dd, txt: [...got].slice(0, 3).map(([n, v]) => n + (v > 1 ? " ×" + v : "")).join(", ") + (got.size > 3 ? " …" : "") + (best.sure ? "" : " · " + splTag(best.p).replace(/<[^>]*>/g, "")) });
      }
    }
  }
  return live() ? { rows: rows.slice(0, FI_N), R: rows.length >= FI_N ? Math.ceil(rows[FI_N - 1].dist) : R } : null;
}
var fiDraw = null;
(() => {
  const at = $("fNear"); if (!at) return;
  const el = document.createElement("details"); el.className = "fold panel"; el.id = "fItem";
  el.innerHTML = `<summary><h2>${FIT.h}</h2></summary><div class="fbody"><div id="fiPick"><input id="fiQ" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="${FIT.ph}" placeholder="${FIT.ph}"><div id="fiSug"></div><label class="check" for="fiMine" id="fiMineL"><input id="fiMine" type="checkbox"> <span>${FIT.mine}</span></label><p class="hint">${FIT.hint}</p></div><div id="fiRes" hidden><div class="fihead"><b id="fiWhat"></b><button type="button" class="mini" id="fiBack"></button></div><p class="hint" id="fiMsg" role="status"></p><div class="list" id="fiOut"></div></div></div>`;
  at.after(el);
  const num = n => n.toLocaleString(document.documentElement.lang || "ko"), msg = (k, n) => { $("fiMsg").textContent = FIT[k].replace("@", n === undefined ? "" : num(n)); }; let rows = [], all = false, sig = "";
  const draw = r => { rows = r; $("fiOut").innerHTML = r.map((v, i) => `<button type="button" data-i="${i}">${iconTag(v.st, 16)}<span>${SNAME[v.st]}<span class="d"> ${escH(v.txt)}</span><span class="d fixyz">${[v.x, v.y, v.z].filter(n => n !== undefined).join("&nbsp; ")}</span></span><span class="d">${num(Math.round(v.dist))}</span></button>`).join(""); };
  const dimBtn = d => document.querySelector(`#dimSeg [data-dim="${d}"]`), chips = (L, d) => `<div class="fichips">${L.map(k => `<button type="button" class="chip" data-k="${k}"${d === undefined ? "" : ` data-d="${d}"`}>${escH(fiName(k))}</button>`).join("")}</div>`, head = t => `<div class="cgrp-h">${t}</div>`;
  function pick() {
    const L = fiList(), t = $("fiQ").value.trim(); $("fiMineL").hidden = mapState.dim !== 0 || !lootOK(15);
    if (t) { const M = fiMatch(t, [...L.items, ...L.ench]), exact = k => [fiKey(fiName(k)), fiKey(k), fiCho(fiName(k)), fiKey(FI_AL[k] || "")].some(n => n.includes(fiKey(t)));
      let h = M.length ? (exact(M[0]) ? "" : head(FIT.sim)) + chips(M) : "";
      if (!M.length || !exact(M[0])) for (const d of [0, -1, 1]) if (d !== mapState.dim) { const N = fiMatch(t, [...fiIds(d), ...(d === 1 ? ["elytra"] : [])].filter(k => !L.items.includes(k))).filter(k => exact(k) || !M.length).slice(0, 6); if (N.length) { const g = head(dimBtn(d).textContent.trim()) + chips(N, d); h = exact(N[0]) ? g + h : h + g; } }   // 다른 차원에서만 나오는 것
      $("fiSug").innerHTML = h || `<p class="hint">${FIT.nom}</p>`; return; }
    $("fiSug").innerHTML = (all ? head(FIT.items) + chips(L.items) + (L.ench.length ? head(FIT.ench) + chips(L.ench) : "") : head(FIT.pop) + chips(L.top)) + `<button type="button" class="mini" id="fiAll" aria-expanded="${all}">${all ? FIT.less : FIT.all}</button>`;
  }
  const back = () => { fiRun++; $("fiRes").hidden = true; $("fiPick").hidden = false; draw([]); pick(); };
  async function run(k, d) {
    if (!hoverEx) return; if (d !== undefined) { dimBtn(d).click(); fiDraw(); } const name = fiName(k); $("fiPick").hidden = true; $("fiRes").hidden = false; $("fiWhat").textContent = name; $("fiBack").textContent = FIT.stop; draw([]); msg("run", 0);
    let r = null; const me = fiRun + 1;
    try { r = await fiSearch(fiNorm(name), $("fiMine").checked && !$("fiMineL").hidden, mapState.dim === 0 ? 5000 : 3000, draw, n => msg("run", n)); } catch (x) { console.error(x); }
    if (fiRun !== me) return; if (!r) { back(); return; } $("fiBack").textContent = FIT.again; msg(r.rows.length ? "done" : "none", r.R);
  }
  fiDraw = () => { const s = [mapState.dim, ED, MCV].join(); if (s !== sig) { sig = s; back(); } };   // 차원이나 버전이 바뀌면 처음부터
  el.addEventListener("toggle", () => { if (el.open && !$("fiSug").firstChild) fiDraw(); });
  $("fiQ").addEventListener("input", pick);
  $("fiQ").addEventListener("keydown", e => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); const b = $("fiQ").value.trim() && $("fiSug").querySelector(".chip"); if (b) { e.target.blur(); run(b.dataset.k, b.dataset.d); } });
  $("fiSug").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.id === "fiAll") { all = !all; pick(); } else run(b.dataset.k, b.dataset.d); });
  $("fiBack").addEventListener("click", back);
  $("fiOut").addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (!b) return; const v = rows[+b.dataset.i], [x, y, z, flag] = v.hit; mapState.cx = v.x; mapState.cz = v.z; mapState.bpp = Math.min(mapState.bpp, 1); scheduleDraw(); openPop({ st: v.st, x, y, z, flag }, 0, 0); });
})();
// 칩 묶음: [제목, [[칩 이름(없으면 구조물 이름), 대표 id, 같이 켜고 끌 id들...], ...]]
const CHIP_LAYOUT = [
  ["Structures", [[null, 5], [null, 9], [null, 8], [null, 7], [null, 6], [null, 14], [null, 2], [null, 1], [null, 3], [null, 4], [null, 10], [null, 11], [null, 24], [null, 26], [null, 16], [null, 206],
    [null, 18], [null, 19], [null, 12], [null, 20], [SBY[21].name, 21, 121], [null, 22], [null, 207], [null, 208]]],
  ["Souterrain", [[null, 13], [null, 25], [null, 27], [null, 200], ["Lac de lave", 202, 203], [null, 15], [null, 17], [null, 213]]],
  ["Donjon / générateur", [[SBY[201].name, 402, 401, 403], ["Générateur (araignée venimeuse)", 100], ["Générateur (poisson d’argent)", 101], ["Générateur (blaze)", 102]], "keep"],   // keep: 이름순으로 섞지 않음
  ["Relief", [[null, 204], [null, 205]]],
];
// 종류: 구조물 버튼의 화살표로 펼쳐서 따로 켜고 끔. f = 지도 값(flag)에서 종류 번호(-1이면 모름: 늘 보임), nm = 이름, ic = 그림
const KT = {"sw": "Icônes par type", "swt": "Si désactivé, les structures identiques ont toutes la même icône", "pick": "Choisir les types", "nob": "Igloo (sans sous-sol)", "warm": "Océan chaud", "cold": "Océan froid", "pn": "Taille normale", "pg": "Portail géant", "b0": "Logements", "b1": "Écuries de hoglins", "b2": "Salle au trésor", "b3": "Pont", "north": "Mettre le nord en haut", "top": "Vue du dessus", "tilt": "Vue inclinée", "dry": "Vider l’eau", "wet": "Remettre l’eau", "n3": "glisser : déplacer · glisser clic droit (Ctrl) : tourner et incliner · deux doigts : zoomer, tourner, incliner", "nc": "glisser pour déplacer"};
const shipBase = i => SHIP_KO(i).split(" · ")[0];
const KIND = {
  5: { n: 6, f: f => f & 8 ? 5 : f & 7, nm: i => SUB_SEARCH[i + 1].name, ic: i => villageIcon(i === 5 ? 8 : i) },
  7: { n: 4, f: f => { const n = (f & 31) % 10; return (f & 31) > 19 ? -1 : n === 0 ? 0 : n > 6 ? 1 : n > 3 ? 2 : 3; }, nm: i => shipBase([0, 7, 4, 1][i]), ic: i => shipIcon([0, 7, 4, 1][i]) },
  6: { n: 2, f: f => f & 1 ? 0 : 1, nm: i => i ? KT.cold : KT.warm, ic: i => ruinIcon(i ? 0 : 1) },
  4: { n: 2, f: f => f & 1 ? 0 : 1, nm: i => i ? KT.nob : SUB_SEARCH[0].name, ic: i => iglooIcon(i ? 0 : 1) },
  11: { n: 2, f: f => f & 32 ? 1 : 0, nm: i => i ? KT.pg : KT.pn, ic: i => ICONS[i ? "rp_11_0_0" : "rp_1_0_0"] || ICONS[11] },
  12: { n: 2, f: f => f & 32 ? 1 : 0, nm: i => i ? KT.pg : KT.pn, ic: i => ICONS[i ? "rp_11_6_0" : "rp_1_6_0"] || ICONS[12] },
  26: { n: 18, f: (f, x, z) => moving() && !campTypes.has([MCV, ED, mapState.lo, mapState.hi, x, z].join()) ? -1 : campType(x, z), nm: i => (BIOMES.find(v => v.en === BED_CAMP[i]) || {}).name || BED_CAMP[i], ic: i => campKindIcon(i) },
  15: { n: 2, ok: () => can("kind", 15), f: f => f & 1, nm: i => i ? IV.bad : IV.norm, ic: i => mineIcon(i) },
  213: { n: 2, f: f => f & 8 ? 1 : 0, nm: i => i ? IV.dia : IV.coal, ic: i => fossilIcon(i * 8) },
  200: { n: 6, f: f => Math.min(5, (f >> 20) & 7), nm: i => CAVE_KIND[i], ic: i => ICONS[`200_1_${i}`] || ICONS[200] },
  19: { n: 4, f: f => f & 3, nm: i => KT["b" + i], ic: i => ICONS["19_" + i] || ICONS[19] },
  20: { n: 2, f: f => f & 1 ? 0 : 1, nm: i => `${IL.ghast}: ${i ? IV.no : IV.yes}`, ic: i => i ? ICONS[20] : ICONS["20_g"] },
};
function campKindIcon(i) { const w = CAMP_USE[i][0], key = "camp_" + w + "_0"; if (!ICONS[key]) icon25(key, CAMP_ROWS.map(v => v.replace(/[fcC]/g, "x")), { ...CAMP_PAL, P: CAMP_WOOD[w] }); return ICONS[key]; }
const kindOf = st => { const K = KIND[st]; return K && !(ED && st === 20) && (!K.ok || K.ok()) ? K : null; };
const KS = { off: new Set(), open: null, plain: false, n: new Map(), last: {} };   // off: 꺼 둔 종류 "구조물:번호", open: 펼친 버튼, plain: 종류별 아이콘 끔, n: 화면에 있는 개수
try { const a = JSON.parse(localStorage.getItem("kindOff") || "[]"); if (Array.isArray(a)) KS.off = new Set(a.filter(v => typeof v === "string")); KS.plain = localStorage.getItem("kindIcon") === "0"; } catch (e) {}
const kindSave = () => { try { localStorage.setItem("kindOff", JSON.stringify([...KS.off])); } catch (e) {} };
const kindAnyOff = st => { for (const v of KS.off) if (v.startsWith(st + ":")) return true; return false; };
// (이름과 그림은 펼칠 때만 만듦: 처음 그릴 때는 아직 준비되지 않은 표가 있음)
// 버튼 하나의 종류들: [{ key, name, url, on, set(켜기) }]. 구조물 번호가 여럿인 버튼(던전, 용암 호수, 엔드 도시)은 번호마다 한 종류
function kindRows(it) {
  const url = im => (im._url = im._url || (im._core || im).toDataURL());
  if (it.ids.length > 1) return it.ids.map(id => ({ key: String(id), name: SBY[id].name, url: ICON_URL[id], on: mapState.show.has(id), set: v => v ? mapState.show.add(id) : mapState.show.delete(id) }));
  const st = it.ids[0], K = kindOf(st); if (!K) return null;
  const live = mapState.show.has(st);
  return Array.from({ length: K.n }, (_, i) => { const key = st + ":" + i; return { key, get name() { return K.nm(i); }, get url() { return url(K.ic(i)); }, on: live && !KS.off.has(key), set: v => v ? KS.off.delete(key) : KS.off.add(key) }; });
}
function kindToggle(it, i) {
  const rows = kindRows(it), one = it.ids.length === 1 && it.ids[0], fresh = one && !mapState.show.has(one);
  if (fresh) { mapState.show.add(one); rows.forEach((r, k) => r.set(k === i)); }   // 꺼져 있던 구조물: 고른 종류만 켬
  else rows[i].set(!rows[i].on);
  if (one && kindRows(it).every(r => !r.on)) { mapState.show.delete(one); rows.forEach(r => r.set(true)); }   // 모두 끄면 구조물을 끔
  kindSave(); syncDungeon(); saveShow(); renderMapChips(); scheduleDraw();
}
function kindCounts() {   // 지금 화면에 있는 개수를 펼친 목록에 적음
  if (KS.open === null) return;
  document.querySelectorAll("#mchips .kn").forEach(e => { const n = KS.n.get(e.dataset.k), t = n ? n.toLocaleString() : ""; if (e.textContent !== t) e.textContent = t; });
}
function renderMapChips() {
  const el = $("mchips"), fo = el.contains(document.activeElement) && document.activeElement.dataset.f; el.innerHTML = "";   // 다시 그려도 누르던 자리에 초점이 남게
  const ow = mapState.dim === 0; // 네더·엔드는 몇 개 안 되니 묶음 제목 없이, 월드 파일 칩도 빼고
  for (const [title, items, keep] of CHIP_LAYOUT) {
    if (!ow && title.startsWith("Fichier du monde")) continue;
    const vis = items.map(it => ({ name: it[0], ids: it.slice(1).filter(id => SBY[id] && (SBY[id].dim === mapState.dim || SBY[id].anyDim) && verOK(id)) })).filter(it => it.ids.length);
    const nm = it => it.ids.length > 1 && it.name || (it.name && it.ids[0] < 200 ? it.name : SBY[it.ids[0]].name);   // 이 판에 한 종류만 있으면 그 이름으로
    if (!keep) vis.sort((a, b) => (b.ids[0] === 206) - (a.ids[0] === 206) || nm(a).localeCompare(nm(b), "ko"));
    if (!vis.length) continue;
    if (ow) { const h = document.createElement("div"); h.className = "cgrp-h"; h.textContent = title; el.appendChild(h); }
    for (const it of vis) {
      const on = it.ids.some(id => mapState.show.has(id)), rows = kindRows(it), key = it.ids.join(), name = nm(it), nOn = rows ? rows.filter(r => r.on).length : 0;
      const c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.dataset.f = "c" + key; c.dataset.ids = key;
      c.setAttribute("aria-pressed", on ? "true" : "false");
      c.innerHTML = `${iconTag(it.ids[0], 16)}${name}${on && rows && nOn < rows.length ? `<span class="kfr">${nOn}/${rows.length}</span>` : ""}`;   // 일부 종류만 켰으면 3/5처럼
      c.addEventListener("click", () => {
        if (on) { KS.last[key] = it.ids.filter(id => mapState.show.has(id)); for (const id of it.ids) mapState.show.delete(id); }
        else for (const id of KS.last[key] || it.ids) mapState.show.add(id);   // 다시 켜면 아까 골라 둔 종류 그대로
        syncDungeon(); saveShow(); renderMapChips(); scheduleDraw(); if (PH.note) PH.note(!on && mapState.loaded && loadOf(it.ids, viewRect()) === "far" ? `${name}: ${LT.far}` : ""); });
      if (!rows) { el.appendChild(c); continue; }
      const w = document.createElement("span"), a = document.createElement("button"), open = KS.open === key; w.className = "chipw";
      a.type = "button"; a.className = "karr"; a.dataset.f = "a" + key; a.setAttribute("aria-expanded", String(open)); a.setAttribute("aria-label", `${name}: ${KT.pick}`); a.title = KT.pick; if (on) a.classList.add("on");
      a.innerHTML = '<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      a.addEventListener("click", () => { KS.open = open ? null : key; renderMapChips(); scheduleDraw(); });
      w.append(c, a); el.appendChild(w);
      if (!open) continue;
      const b = document.createElement("div"); b.className = "kbox"; b.setAttribute("role", "group"); b.setAttribute("aria-label", `${name}: ${KT.pick}`);
      rows.forEach((r, i) => { const l = document.createElement("label"); l.innerHTML = `<input type="checkbox"${r.on ? " checked" : ""} data-f="k${r.key}"><img alt="" src="${r.url}"><span class="kt"></span><span class="kn" data-k="${r.key}"></span>`;
        l.querySelector(".kt").textContent = r.name; l.querySelector("input").addEventListener("change", () => kindToggle(it, i)); b.appendChild(l); });
      el.appendChild(b);
    }
  }
  if (PH.chips) PH.chips(); if (fiDraw && $("fItem").open) fiDraw();
  loadMarks();
  kindCounts(); if (fo) { const e = el.querySelector(`[data-f="${fo}"]`); if (e) e.focus({ preventScroll: true }); }
}
renderMapChips();
// 던전 몹 칩(401~403) 중 하나라도 켜져 있으면 던전 계산(201)을 켬
function syncDungeon() { if ([401, 402, 403].some(id => mapState.show.has(id))) mapState.show.add(201); else mapState.show.delete(201); }
function saveShow() { try { localStorage.setItem("showSet2", JSON.stringify([...mapState.show])); } catch (e) {} }
try { const t = localStorage.getItem("showSet2"); if (t) { const a = JSON.parse(t); if (Array.isArray(a)) { mapState.show = new Set(a.filter(Number.isFinite)); if (mapState.show.has(201) && ![401, 402, 403].some(id => mapState.show.has(id))) for (const id of [401, 402, 403]) mapState.show.add(id); renderMapChips(); } } } catch (e) {}
{ const l = document.createElement("label"); l.className = "ksw"; l.title = KT.swt; l.innerHTML = `<input type="checkbox" id="kindIcon"${KS.plain ? "" : " checked"}>${KT.sw}`; $("mNone").after(l);   // 17번: 종류별 아이콘 끄고 켜기
  $("kindIcon").addEventListener("change", e => { KS.plain = !e.target.checked; try { localStorage.setItem("kindIcon", KS.plain ? "0" : "1"); } catch (x) {} scheduleDraw(); }); }
$("mAll").addEventListener("click", () => { for (const st of STRUCTS) if ((st.dim === mapState.dim || st.anyDim) && verOK(st.id)) mapState.show.add(st.id); for (const v of [...KS.off]) if ((SBY[v.split(":")[0]] || {}).dim === mapState.dim) KS.off.delete(v); kindSave(); syncDungeon(); saveShow(); renderMapChips(); scheduleDraw(); });
$("mNone").addEventListener("click", () => { for (const st of STRUCTS) if (st.dim === mapState.dim || st.anyDim) mapState.show.delete(st.id); syncDungeon(); saveShow(); renderMapChips(); scheduleDraw(); });
// 시드를 입력하면 잠깐(0.5초) 멈춘 뒤 자동으로 지도를 다시 계산. 엔터는 바로
var seedTimer = 0, lastSeedText = null;
function autoOpenSeed(now) {
  clearTimeout(seedTimer);
  const go = () => { const t = $("mapSeed").value.trim(); if (!t || t === lastSeedText) return; lastSeedText = t; if ($("viewMap").hidden) showTab("map"); openMapSeed(t); };
  if (now) go(); else seedTimer = setTimeout(go, 500);
}
$("mapSeed").addEventListener("input", () => autoOpenSeed(false));
// 무작위 시드: 자바 시드 범위(부호 있는 64비트) 전체에서 고름
$("mapRand").addEventListener("click", () => {
  const r = new Uint32Array(2); crypto.getRandomValues(r);
  const v = BigInt.asIntN(64, (BigInt(r[1]) << 32n) | BigInt(r[0])).toString();
  $("mapSeed").value = v; if ($("viewMap").hidden) showTab("map"); openMapSeed(v);
});
// 지도 전체 화면
function setMapFull(on) { document.body.classList.toggle("mapfull", on); $("zfull").textContent = on ? "✕" : "⛶"; $("zfull").title = on ? "Quitter le plein écran (Échap)" : "Carte en plein écran (Échap pour quitter)"; resizeMap(); }
$("zfull").addEventListener("click", () => setMapFull(!document.body.classList.contains("mapfull")));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("mapfull")) setMapFull(false); });
/* ---------------- 월드 파일(.mca) 읽기 ---------------- */
const scanSrc = "// \uc6d4\ub4dc region(.mca) \ud30c\uc77c \uc77d\uae30: \uc0dd\uc131\uae30(\ubab9 \uc885\ub958), \ud558\ub298\uc5d0 \ub4dc\ub7ec\ub09c \uc6a9\uc554 \uc6d0\ucc9c, \ub545\uc18d \uc6a9\uc554 \uc6d0\ucc9c\uc744 \ubf51\uc74c\nconst td = new TextDecoder();\nasync function inflate(bytes, kind) {\n  const fmt = kind === 1 ? \"gzip\" : \"deflate\";\n  const ds = new DecompressionStream(fmt);\n  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));\n  return new Uint8Array(await out.arrayBuffer());\n}\n// \ucd5c\uc18c NBT \ud30c\uc11c: \uae34 \ubc30\uc5f4\uc740 \ubcf5\uc0ac\ud558\uc9c0 \uc54a\uace0 \uc704\uce58\ub9cc \uae30\uc5b5\nfunction parseNBT(u8) {\n  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let p = 0;\n  const str = () => { const n = dv.getUint16(p); p += 2; const s = td.decode(u8.subarray(p, p + n)); p += n; return s; };\n  function payload(t) {\n    switch (t) {\n      case 1: return dv.getInt8(p++);\n      case 2: { const v = dv.getInt16(p); p += 2; return v; }\n      case 3: { const v = dv.getInt32(p); p += 4; return v; }\n      case 4: { p += 8; return 0; }\n      case 5: { const v = dv.getFloat32(p); p += 4; return v; }\n      case 6: { const v = dv.getFloat64(p); p += 8; return v; }\n      case 7: { const n = dv.getInt32(p); p += 4; p += n; return null; }\n      case 8: return str();\n      case 9: { const et = dv.getUint8(p++); const n = dv.getInt32(p); p += 4; const a = new Array(Math.max(0, n)); for (let i = 0; i < n; i++) a[i] = payload(et); return a; }\n      case 10: { const o = {}; for (;;) { const tt = dv.getUint8(p++); if (tt === 0) break; const k = str(); o[k] = payload(tt); } return o; }\n      case 11: { const n = dv.getInt32(p); p += 4; const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = dv.getInt32(p + i * 4); p += n * 4; return a; }\n      case 12: { const n = dv.getInt32(p); p += 4; const r = { dv, off: p, n }; p += n * 8; return r; }\n    }\n    throw new Error(\"bad tag \" + t);\n  }\n  const t = dv.getUint8(p++); str(); return payload(t);\n}\n// \ubb36\uc778 \uc815\uc218 \ubc30\uc5f4(long \ubc30\uc5f4, \uce78\uc774 long \uacbd\uacc4\ub97c \ub118\uc9c0 \uc54a\ub294 1.16+ \ubc29\uc2dd)\uc5d0\uc11c i\ubc88\uc9f8 \uac12\nfunction packed(la, bits, i) {\n  const vpl = Math.floor(64 / bits), li = Math.floor(i / vpl), off = (i % vpl) * bits;\n  const hi = la.dv.getUint32(la.off + li * 8), lo = la.dv.getUint32(la.off + li * 8 + 4), mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1;\n  if (off + bits <= 32) return (lo >>> off) & mask;\n  if (off >= 32) return (hi >>> (off - 32)) & mask;\n  return ((lo >>> off) | (hi << (32 - off))) & mask;\n}\nfunction scanChunk(root, dim, out) {\n  const lvl = root.Level || root; // \uc61b \ud615\uc2dd \ub300\ube44\n  const cx = lvl.xPos, cz = lvl.zPos; if (cx === undefined) return;\n  const status = lvl.Status || \"\"; if (status && !/full|features|light|spawn|heightmaps/.test(status)) return;\n  out.chunks++; out.cl.push(cx, cz);\n  const minX = cx * 16, minZ = cz * 16;\n  for (const be of (lvl.block_entities || [])) {\n    if (be.id === \"minecraft:mob_spawner\") {\n      const sd = be.SpawnData && (be.SpawnData.entity || be.SpawnData); const mob = sd && sd.id ? String(sd.id).replace(\"minecraft:\", \"\") : \"?\";\n      out.spawners.push([be.x, be.y, be.z, mob]);\n    }\n  }\n  // \ud558\ub298\uc5d0 \ub4dc\ub7ec\ub0ac\ub294\uc9c0: MOTION_BLOCKING \ub192\uc774\ub9f5 (\uc6a9\uc554\ub3c4 \ub9c9\ub294 \ube14\ub85d\uc774\ub77c \ub9e8 \uc704\uac00 \uc6a9\uc554\uc774\uba74 \ub192\uc774 = \uc6a9\uc554y+1)\n  const hm = lvl.Heightmaps && (lvl.Heightmaps.MOTION_BLOCKING || lvl.Heightmaps.WORLD_SURFACE);\n  const minY = dim === 0 ? -64 : 0, hbits = dim === 0 ? 9 : 8;\n  for (const sec of (lvl.sections || [])) {\n    const bs = sec.block_states; if (!bs || !bs.palette) continue;\n    const pal = bs.palette, lavaIdx = [];\n    // 26.x \ud314\ub808\ud2b8\ub294 \ubb38\uc790\uc5f4 \"minecraft:stone\"(\uae30\ubcf8 \uc0c1\ud0dc), {\"\": \u2026}, {id, properties} \uac00 \uc11e\uc77c \uc218 \uc788\uc74c. \uc608\uc804\uc740 {Name, Properties}\n    pal.forEach((e, i) => { const nm = typeof e === \"string\" ? e : (e.Name || e.id || e[\"\"]), pr = typeof e === \"string\" ? null : (e.Properties || e.properties); if (nm === \"minecraft:lava\" && (!pr || String(pr.level) === \"0\")) lavaIdx.push(i); });\n    if (!lavaIdx.length) continue;\n    const sy = sec.Y * 16;\n    if (pal.length === 1 || !bs.data) { // \uc139\uc158 \uc804\uccb4\uac00 \uc6a9\uc554\n      for (let k = 0; k < 4096; k++) add(k);\n      continue;\n    }\n    const bits = Math.max(4, Math.ceil(Math.log2(pal.length))), set = new Set(lavaIdx);\n    for (let k = 0; k < 4096; k++) if (set.has(packed(bs.data, bits, k))) add(k);\n    function add(k) {\n      const x = k & 15, z = (k >> 4) & 15, y = sy + (k >> 8);\n      let top = null; if (hm) top = packed(hm, hbits, z * 16 + x) + minY - 1;\n      const exposed = top !== null && top === y;\n      if (y <= (dim === 0 ? -54 : 32)) return; // \uae4a\uc740 \uacf3 \uc6a9\uc554 \ubc14\ub2e4(\ub300\uc218\uce35)\u00b7\ub124\ub354 \uc6a9\uc554 \ubc14\ub2e4\ub294 \uc81c\uc678\n      (exposed ? out.lavaSky : out.lavaIn).push(minX + x, y, minZ + z);\n    }\n  }\n}\n// \uc774\uc5b4\uc9c4 \uc6a9\uc554 \uc6d0\ucc9c\ub07c\ub9ac \ubb36\uc5b4\uc11c \ub369\uc5b4\ub9ac \ud558\ub098\ub85c\nfunction cluster(flat, minN) {\n  const n = flat.length / 3, key = new Map(), par = new Int32Array(n);\n  for (let i = 0; i < n; i++) { par[i] = i; key.set(flat[i*3] + \",\" + flat[i*3+1] + \",\" + flat[i*3+2], i); }\n  const f = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };\n  for (let i = 0; i < n; i++) {\n    const x = flat[i*3], y = flat[i*3+1], z = flat[i*3+2];\n    for (const [dx, dy, dz] of [[1,0,0],[0,0,1],[0,1,0],[1,0,1],[1,0,-1]]) {\n      const j = key.get((x+dx) + \",\" + (y+dy) + \",\" + (z+dz)); if (j !== undefined) { const a = f(i), b = f(j); if (a !== b) par[a] = b; }\n    }\n  }\n  const g = new Map();\n  for (let i = 0; i < n; i++) { const r = f(i); let c = g.get(r); if (!c) g.set(r, c = { n: 0, sx: 0, sz: 0, top: -999 }); c.n++; c.sx += flat[i*3]; c.sz += flat[i*3+2]; c.top = Math.max(c.top, flat[i*3+1]); }\n  const res = []; for (const c of g.values()) if (c.n >= minN) res.push([Math.round(c.sx / c.n), c.top, Math.round(c.sz / c.n), c.n]);\n  return res;\n}\nonmessage = async (ev) => {\n  const { files, dim } = ev.data;\n  const out = { chunks: 0, cl: [], spawners: [], lavaSky: [], lavaIn: [], regions: [], errors: 0 };\n  let done = 0;\n  for (const file of files) {\n    const m = /r\\.(-?\\d+)\\.(-?\\d+)\\.mca$/.exec(file.name); if (!m) { done++; continue; }\n    out.regions.push([+m[1], +m[2]]);\n    const buf = new Uint8Array(await file.arrayBuffer()); if (buf.length < 8192) { done++; continue; }\n    const dv = new DataView(buf.buffer);\n    for (let i = 0; i < 1024; i++) {\n      const loc = dv.getUint32(i * 4), off = (loc >>> 8) * 4096; if (!off) continue;\n      try {\n        const len = dv.getUint32(off), kind = buf[off + 4];\n        if (kind !== 1 && kind !== 2) { out.errors++; continue; } // LZ4\u00b7\uc678\ubd80 \ud30c\uc77c\uc740 \uac74\ub108\ub700\n        const raw = await inflate(buf.subarray(off + 5, off + 4 + len), kind);\n        scanChunk(parseNBT(raw), dim, out);\n      } catch (e) { out.errors++; }\n    }\n    done++; postMessage({ type: \"progress\", done, total: files.length, chunks: out.chunks });\n  }\n  const sky = cluster(out.lavaSky, 1), under = cluster(out.lavaIn, 1);\n  postMessage({ type: \"done\", dim, chunks: out.chunks, cl: out.cl, regions: out.regions, errors: out.errors, spawners: out.spawners,\n    lavaSky: sky, lavaIn: under.filter(c => c[3] >= 12) });\n};\n";
const scanURL = URL.createObjectURL(new Blob([scanSrc], { type: "text/javascript" }));
function scanKey(dim) { return `scan:${mapState.seed}:${dim}`; }
function loadScan() {
  mapState.scan = {};
  for (const d of [0, -1, 1]) { try { const t = localStorage.getItem(scanKey(d)); if (t) mapState.scan[d] = JSON.parse(t); } catch (e) {} }
  scanSummary();
}
function saveScan(d) { try { localStorage.setItem(scanKey(d), JSON.stringify(mapState.scan[d])); } catch (e) {} }
function scanSummary(extra) {
  const sc = mapState.scan && mapState.scan[mapState.dim];
  $("scanDimName").textContent = DIM_NAME[mapState.dim];
  if (!sc) { $("scanMsg").textContent = extra || ""; return; }
  const by = {}; for (const s of sc.spawners) by[s[3]] = (by[s[3]] || 0) + 1;
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${MOB_KO[m] || m} ${n}`).join(", ");
  $("scanMsg").textContent = `Tronçons chargés ${fmt(sc.chunks)} · générateurs ${sc.spawners.length}${list ? " (" + list + ")" : ""} · lave à l’air ${sc.lavaSky.length} · lave souterraine ${sc.lavaIn.length}` + (extra ? "\n" + extra : "");
}
async function runScan(fileList) {
  const files = [...fileList].filter(f => /r\.-?\d+\.-?\d+\.mca$/.test(f.name));
  if (!files.length) { $("scanMsg").textContent = "Aucun fichier r.X.Z.mca trouvé. Choisissez le dossier region dans le dossier du monde."; return; }
  if (!mapState.loaded) await openMapSeed($("mapSeed").value);
  const dim = mapState.dim, nw = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  const parts = Array.from({ length: nw }, () => []); files.forEach((f, i) => parts[i % nw].push(f));
  let done = 0; const res = { chunks: 0, cl: [], spawners: [], lavaSky: [], lavaIn: [], regions: [], errors: 0 };
  $("scanMsg").textContent = `Lecture… 0 / ${files.length}`;
  await Promise.all(parts.filter(p => p.length).map(p => new Promise(ok => {
    const w = new Worker(scanURL);
    w.onmessage = (ev) => {
      const d = ev.data;
      if (d.type === "progress") { done++; $("scanMsg").textContent = `Lecture… ${done} / ${files.length}`; }
      else if (d.type === "done") { res.chunks += d.chunks; res.cl.push(...d.cl); res.errors += d.errors; res.spawners.push(...d.spawners); res.lavaSky.push(...d.lavaSky); res.lavaIn.push(...d.lavaIn); res.regions.push(...d.regions); w.terminate(); ok(); }
    };
    w.onerror = () => { w.terminate(); ok(); };
    w.postMessage({ files: p, dim });
  })));
  const prev = mapState.scan[dim];
  if (prev) { // 같은 차원에 더 불러오면 합치기 (같은 region은 새 결과로)
    const keep = (e) => !res.regions.some(([rx, rz]) => Math.floor(e[0] / 512) === rx && Math.floor(e[2] / 512) === rz);
    res.spawners.push(...prev.spawners.filter(keep)); res.lavaSky.push(...prev.lavaSky.filter(keep)); res.lavaIn.push(...prev.lavaIn.filter(keep));
    for (const r of prev.regions) if (!res.regions.some(q => q[0] === r[0] && q[1] === r[1])) res.regions.push(r);
    for (let i = 0; i < (prev.cl || []).length; i += 2) if (!res.regions.some(([rx, rz]) => Math.floor(prev.cl[i] / 32) === rx && Math.floor(prev.cl[i + 1] / 32) === rz)) res.cl.push(prev.cl[i], prev.cl[i + 1]);
    res.chunks = res.cl.length / 2;
  }
  mapState.scan[dim] = res; saveScan(dim);
  for (const id of [210, 211]) mapState.show.add(id);
  saveShow(); renderMapChips(); scheduleDraw();
  scanSummary(res.errors ? `Tronçons illisibles ${res.errors} (autre compression, etc.) ignorés.` : "");
}
// 불러온 범위 안에서 계산 예측(던전·용암 호수)과 실제를 맞대어 보기
async function compareScan() {
  const sc = mapState.scan && mapState.scan[0];
  if (mapState.dim !== 0 || !sc) { scanSummary("Chargez d’abord les fichiers region de la Surface."); return; }
  const tiles = []; for (const [rx, rz] of sc.regions) for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) tiles.push([rx * 2 + a, rz * 2 + c]);
  for (const [tx, tz] of tiles) if (!mapState.sc.has(`f:${tx}:${tz}`)) mapState.squeue.unshift({ feat: true, keep: true, types: [201], tx, tz, d: 0 });
  pump();
  for (;;) {
    const left = tiles.filter(([tx, tz]) => !mapState.sc.get(`f:${tx}:${tz}`)).length;
    scanSummary(`Calcul… sections restantes ${left} / ${tiles.length}`);
    if (!left) break; await new Promise(r => setTimeout(r, 400)); pump();
  }
  const pred = { 1: [], 2: [], 3: [] }, loaded = new Set();
  for (let i = 0; i < (sc.cl || []).length; i += 2) loaded.add(sc.cl[i] + "," + sc.cl[i + 1]);
  for (const [tx, tz] of tiles) { const a = mapState.sc.get(`f:${tx}:${tz}`); for (let i = 0; i < a.length; i += 4) { const k = a[i + 3] & 15; if (pred[k] && loaded.has((a[i] >> 4) + "," + (a[i + 2] >> 4))) pred[k].push([a[i], a[i + 1], a[i + 2], a[i + 3]]); } }
  const dun = sc.spawners.filter(s => s[3] === "zombie" || s[3] === "skeleton" || s[3] === "spider");
  const MOBS = ["skeleton", "zombie", "zombie", "spider"];
  let dm = 0, mm = 0;
  for (const p of pred[1]) { const a = dun.find(s => s[0] === p[0] && s[2] === p[2] && Math.abs(s[1] - p[1]) <= 1); if (a) { dm++; if (MOBS[(p[3] >> 4) & 3] === a[3]) mm++; } }
  const inBox = (c, p, y0, y1) => c[0] >= p[0] - 1 && c[0] <= p[0] + 16 && c[2] >= p[2] - 1 && c[2] <= p[2] + 16 && c[1] >= y0 && c[1] <= y1;
  const sm = pred[3].filter(p => sc.lavaSky.some(c => inBox(c, p, p[1] - 6, p[1] + 1))).length;
  const um = pred[2].filter(p => sc.lavaIn.some(c => inBox(c, p, p[1] - 6, p[1] + 1)) || sc.lavaSky.some(c => inBox(c, p, p[1] - 6, p[1] + 1))).length;
  const pct = (a, b) => b ? `${Math.round(a / b * 100)}%` : "-";
  scanSummary(`[Prévision vs réel] Donjons : sur ${dun.length} réels, bien prévus ${dm} (${pct(dm, dun.length)}), sur ${pred[1].length} prévus, réels ${pct(dm, pred[1].length)}, type de créature identique ${mm}/${dm}\nLacs de lave en surface : sur ${pred[3].length} prévus, réels ${sm} (${pct(sm, pred[3].length)})\nLacs de lave souterrains : sur ${pred[2].length} prévus, réels ${um} (${pct(um, pred[2].length)})`);
}
$("scanCmp").addEventListener("click", compareScan);
$("scanFiles").addEventListener("change", (e) => runScan(e.target.files));
$("scanDir").addEventListener("change", (e) => runScan(e.target.files));
$("scanClear").addEventListener("click", () => { if (!mapState.scan) return; delete mapState.scan[mapState.dim]; try { localStorage.removeItem(scanKey(mapState.dim)); } catch (e) {} scheduleDraw(); scanSummary(); });
let caveTimer = 0;
// 기다리던 타일 요청을 버리고, 아직 안 만든 타일 자리도 지워서 다음 그리기 때 새로 요청되게
function dropQueue() { for (const j of mapState.queue) { const t = mapState.tiles.get(j.key); if (t && t.state === 0) mapState.tiles.delete(j.key); } mapState.queue = []; }
function setCaveY(y, fromNum) {
  y = Math.max(-64, Math.min(319, Math.round(+y || 0)));
  if (!fromNum) $("caveYn").value = y; $("caveY").value = Math.min(200, y);
  mapState.caveY = y; clearTimeout(caveTimer);
  caveTimer = setTimeout(() => { if (caveOn()) { dropQueue(); scheduleDraw(); } }, 120);
}
$("caveOn").addEventListener("change", (e) => { mapState.cave = e.target.checked; dropQueue(); scheduleDraw(); });
$("caveY").addEventListener("input", (e) => setCaveY(e.target.value));
// 드래곤 처치 횟수: 처음엔 1번 관문만, 막대로 늘리면 그 횟수만큼 관문과 연결을 보여 줌
mapState.dragonN = 1; try { const v = +localStorage.getItem("dragonN"); if (v >= 1 && v <= 20) mapState.dragonN = v; } catch (e) {}
const setDragonN = (v) => { mapState.dragonN = v; $("dragonN").value = v; $("dragonNN").textContent = v; $("dragonNN2").textContent = v; try { localStorage.setItem("dragonN", v); } catch (e) {} scheduleDraw(); };
setDragonN(mapState.dragonN);
$("dragonN").addEventListener("input", (e) => setDragonN(+e.target.value));
// 보기 방식: 지도(평면) / 지형(음영) / 3D — 브라우저에 기억
mapState.shade = false; var viewMode = "flat"; try { const vm = localStorage.getItem("viewMode2"); if (vm === "flat" || vm === "shade") viewMode = vm; } catch (e) {}   // 기본: 지도 (예전 저장값 "viewMode"는 안 씀 → 모두 한 번 새 기본값)
// 차원마다 보기: 오버월드 = 지도(기본)·지형·3D, 네더 = 지도만(지형 계산이 없어서 줄 자체를 숨김), 엔드 = 지도(기본, 바이옴 색 섬)·지형(섬 높이 음영)
var endView = "flat"; try { if (localStorage.getItem("endView2") === "shade") endView = "shade"; } catch (e) {}
function applyDimView() {
  const d = mapState.dim, tok = typeof terrainOK === "function" ? terrainOK() : true;
  $("viewRow").hidden = d === -1;
  $("caveBox").hidden = d !== 0;   // 동굴 단면은 오버월드만
  const b3 = $("viewSeg").querySelector('[data-v="3d"]'), bs = $("viewSeg").querySelector('[data-v="shade"]');
  b3.hidden = d !== 0 || !tok; bs.hidden = d === 0 ? !tok : false;
  const vm = d === 1 ? endView : d === -1 ? "flat" : (tok ? viewMode : "flat");
  if (v3 && v3.on && (d !== 0 || !tok)) set3D(false);   // 3D가 안 되는 차원이나 옛 버전으로 바꾸면 끔
  for (const b of $("viewSeg").children) b.setAttribute("aria-pressed", String(b.dataset.v === (v3 && v3.on ? "3d" : vm)));
  const sh = vm === "shade"; if (sh !== mapState.shade) { mapState.shade = sh; dropQueue(); }
  palIcons(); document.querySelector(".mtool").dataset.dim = d; document.body.dataset.dim = d;   // 차원 색 (테이프·구조물 칩·드래그 바)
  if (typeof fitToolbar === "function") fitToolbar();
}
// 색 버튼 아이콘: 지금 차원의 대표 바이옴 4개를 지도 색 / 게임 속 실제 색으로 (2×2 칸)
const PAL_ICON_BIOMES = { 0: [1, 4, 0, 2], "-1": [8, 171, 172, 170], 1: [9, 42, 40, 43] };
function palIcons() {
  const ids = PAL_ICON_BIOMES[mapState.dim] || PAL_ICON_BIOMES[0];
  for (const b of $("palSeg").children) {
    if (!b.dataset.pal) continue;
    const col = id => "#" + ((b.dataset.pal === "game" && GAME_COLORS[id]) || COLORS[id] || "888888");
    const sq = ids.map((id, i) => `<rect x="${i % 2 ? 8.5 : 1.5}" y="${i < 2 ? 1.5 : 8.5}" width="6" height="6" rx="1.2" fill="${col(id)}" stroke="rgba(0,0,0,.45)" stroke-width=".7"/>`).join("");
    const old = b.querySelector("svg"); const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("aria-hidden", "true"); s.innerHTML = sq;
    if (old) old.replaceWith(s); else b.prepend(s);
  }
}
function setViewMode(vm) {
  if (vm === "3d" && mapState.dim !== 0) return;
  if (mapState.dim === 1) { endView = vm; try { localStorage.setItem("endView2", vm); } catch (e) {} applyDimView(); scheduleDraw(); return; }
  for (const b of $("viewSeg").children) b.setAttribute("aria-pressed", String(b.dataset.v === vm));
  if (vm === "3d") { if (!v3.on) set3D(true); return; }
  viewMode = vm; try { localStorage.setItem("viewMode2", vm); } catch (e) {}
  const sh = vm === "shade"; if (sh !== mapState.shade) { mapState.shade = sh; dropQueue(); }
  if (v3.on) set3D(false); else scheduleDraw();
}
// 아이콘 크기: 모든 아이콘 같은 크기, 브라우저에 기억
// 저장된 값은 13~49의 홀수. 예전 값(짝수·소수)은 가까운 홀수로, 예전 기본값 24 근처의 소수는 기본값으로
mapState.iconPx = ICON_DEF; try { const v = +localStorage.getItem("iconPx"); if (v >= 12 && v <= 49 && Number.isInteger(v)) mapState.iconPx = v % 2 ? v : v + 1; else if (v) localStorage.removeItem("iconPx"); } catch (e) {}
function iconPxLabel() { $("iconPxN").textContent = mapState.iconPx; $("iconPxD").innerHTML = mapState.iconPx === ICON_DEF ? '<span class="dtag">Par défaut</span>' : '<button type="button" class="dtag dbtn" id="iconPxReset">Rétablir par défaut</button>'; const r = $("iconPxReset"); if (r) r.onclick = ev => { ev.preventDefault(); $("iconPx").value = ICON_DEF; $("iconPx").dispatchEvent(new Event("input")); }; }
$("iconPx").value = mapState.iconPx; iconPxLabel();
$("iconPx").addEventListener("input", (e) => { mapState.iconPx = +e.target.value; iconPxLabel(); try { localStorage.setItem("iconPx", mapState.iconPx); } catch (er) {} scheduleDraw(); });
$("caveYn").addEventListener("change", (e) => setCaveY(e.target.value, true));
$("mapSeed").addEventListener("keydown", (e) => { if (e.key === "Enter") autoOpenSeed(true); });
const clampB = x => Math.max(0.25, Math.min(512, x));
const clampXZ = v => Math.max(-3e7, Math.min(3e7, v));   // 월드 끝(±3천만)까지만. 너무 큰 좌표는 지도 그리기가 끝나지 않음
function zoomAt(f, px, py) {   // 정보 창은 확대·축소해도 그대로 둠
  tiltAim(); const w = grab(px, py), v0 = tilted() ? tiltCam().vex : 1; mapState.bpp = clampB(mapState.bpp * f); if (tilted()) tcam.ty *= tiltCam().vex / v0; holdAt(w, px, py);
  scheduleDraw();
}
big.addEventListener("wheel", (e) => { e.preventDefault(); const r = big.getBoundingClientRect(); zoomAt(e.deltaY > 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
// ---------- 바이옴 색 선택
mapState.palette = "chunk"; try { if (localStorage.getItem("palette") === "game") mapState.palette = "game"; } catch (e) {}
function setPalette(pl) {
  mapState.palette = pl; try { localStorage.setItem("palette", pl); } catch (e) {}
  for (const b of $("palSeg").children) b.setAttribute("aria-pressed", String(b.dataset.pal === pl));
  dropQueue(); scheduleDraw();
}
for (const b of $("palSeg").children) b.setAttribute("aria-pressed", String(b.dataset.pal === mapState.palette));
$("palSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setPalette(b.dataset.pal); });
// ---------- 3D 보기 (WebGL). 땅 위는 기울인 지도(drawTilt), 땅속은 3D 동굴(draw3D)
var v3 = { on: false, caveOn: false, dry: false, gl: null, yaw: 0, pitch: 0.85, dist: 1.25, tx: 0, tz: 0 };   // yaw, pitch: 돌린 각도, 내려다보는 각도 (동굴도 같이 씀). tx, tz, dist: 동굴
function hex3(h) { return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
function initGL() {
  const gl = $("gl3d").getContext("webgl", { antialias: true }); if (!gl) return null; gl.canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); set3D(false); v3.gl = v3.cg = tiltG = null; tiltLive.clear(); for (const t of mapState.tiles.values()) t.gl = null; });
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 p;attribute vec3 c;attribute vec3 n;uniform mat4 M;varying vec3 vc;varying float vl;void main(){gl_Position=M*vec4(p,1.0);vec3 L=normalize(vec3(-0.6,1.0,-0.5));vl=0.42+0.58*max(dot(normalize(n),L),0.0);vc=c;}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform float A;varying vec3 vc;varying float vl;void main(){gl_FragColor=vec4(vc*vl,A);}"));
  gl.linkProgram(pr); gl.useProgram(pr); v3.pr = pr;
  v3.loc = { p: gl.getAttribLocation(pr, "p"), c: gl.getAttribLocation(pr, "c"), n: gl.getAttribLocation(pr, "n"), M: gl.getUniformLocation(pr, "M"), A: gl.getUniformLocation(pr, "A") };
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST); return gl;
}
const RELIEF_MAX = 16;   // 이 축척까지 정밀 땅 높이 (일꾼 쪽과 같은 값)
const VEX = 1.4; // 높이 과장
// ---------- 기울인 지도: 지도와 같은 조각(색과 음영)을 땅 높이대로 세움. 가까운 곳은 자세한 조각, 먼 곳은 거친 조각
const TF = Math.tan(.3), TQ = 32;   // 화면 각도의 절반, 조각 한 변의 칸 수
const tilted = () => v3.on && !v3.caveOn && !!v3.gl, shadeOn = () => mapState.shade || tilted();
const tcam = { ty: 0 };
function tiltCam() {   // 가운데에서는 지도와 같은 축척(1픽셀 = bpp칸)
  const C = tcam, W = big.width / (big.dpr || 1), H = big.height / (big.dpr || 1), b = mapState.bpp, p = v3.pitch, y = v3.yaw, sp = Math.sin(p), cp = Math.cos(p), sy = Math.sin(y), cy = Math.cos(y);
  C.W = W; C.H = H; C.F = H / 2 / TF; C.D = C.F * b; C.r = [cy, 0, -sy]; C.f = [-cp * sy, -sp, -cp * cy]; C.u = [-sp * sy, cp, -sp * cy];
  C.vex = VEX * Math.max(1, Math.min(5, Math.pow(b / 4, .6))); C.A = Math.max(C.D * .6, C.D + C.ty / sp); C.far = C.A * 3.4; return C;   // 멀리서 볼수록 높이를 더 과장해서 산이 보이게
}
function tiltH(x, z) {   // 그 자리의 땅 높이(물이면 물 표면). 아직 안 온 곳은 물 높이
  for (const s of TLV) { if (s < mapState.bpp * .5) continue; const i = Math.floor(x / s), j = Math.floor(z / s), t = mapState.tiles.get(tileKey(s, i >> 6, j >> 6)); if (!t || !t.h) continue;
    const u = (x / s - (i >> 6) * 64) / 2, w = (z / s - (j >> 6) * 64) / 2, a = Math.min(31, Math.floor(u)), c = Math.min(31, Math.floor(w)), fu = u - a, fw = w - c, h = t.h, k = c * 33 + a, sea = v3.dry && t.fine ? -999 : 62, q = n => Math.max(sea, h[n] / 16);
    return (q(k) * (1 - fu) + q(k + 1) * fu) * (1 - fw) + (q(k + 33) * (1 - fu) + q(k + 34) * fu) * fw; }
  return 62;
}
function tiltAt(x, z, h) {   // 월드 → 화면. 뒤쪽이거나 너무 멀면 화면 밖 값
  const C = tcam, X = x - mapState.cx, Z = z - mapState.cz, Y = ((h === undefined ? tiltH(x, z) : h) - 62) * C.vex - C.ty, w = C.D + X * C.f[0] + Y * C.f[1] + Z * C.f[2];
  if (w < C.A * .03 || w > C.far) return [-1e5, -1e5]; const k = C.F / w; return [C.W / 2 + (X * C.r[0] + Z * C.r[2]) * k, C.H / 2 - (X * C.u[0] + Y * C.u[1] + Z * C.u[2]) * k, C.A / w];
}
function tiltTo(px, py, flat) {   // 화면 → 월드. flat = 그 높이(true면 가운데 높이)의 평평한 땅으로 봄(끌기용), 아니면 실제 땅에 닿는 곳
  const C = tcam, a = (px - C.W / 2) / C.F, c = (C.H / 2 - py) / C.F, dx = C.f[0] + C.r[0] * a + C.u[0] * c, dz = C.f[2] + C.r[2] * a + C.u[2] * c, dy = Math.min(-.06, C.f[1] + C.u[1] * c), ex = -C.f[0] * C.D, ey = -C.f[1] * C.D, ez = -C.f[2] * C.D;
  const hit = Y => { const t = Math.min(C.far * 1.2, (ey - Y) / -dy); return [mapState.cx + ex + dx * t, mapState.cz + ez + dz * t]; };
  if (flat !== undefined && flat !== false) return hit(flat === true ? 0 : Math.min(ey * .6, (flat - 62) * C.vex - C.ty));
  // 카메라에서 나아가며 땅 밑으로 들어가는 첫 자리를 찾음 (산에 가린 뒤쪽을 잡지 않게)
  const L = Math.min(C.far, (ey + 62 * C.vex + C.ty) / -dy); let t0 = 0, t1 = L; const under = t => ey + dy * t < (tiltH(mapState.cx + ex + dx * t, mapState.cz + ez + dz * t) - 62) * C.vex - C.ty;
  for (let i = 1; i <= 64; i++) { const t = L * i / 64; if (under(t)) { t1 = t; break; } t0 = t; }
  for (let i = 0; i < 8; i++) { const m = (t0 + t1) / 2; if (under(m)) t1 = m; else t0 = m; }
  return [mapState.cx + ex + dx * t1, mapState.cz + ez + dz * t1];
}
function tiltRect() {   // 화면에 보이는 땅을 담는 네모 (구조물을 찾을 범위). 지평선 쪽은 적당한 거리에서 자름
  const C = tiltCam(), R = Math.max(C.W, C.H) * C.A / C.F * .85; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [px, py] of [[0, 0], [C.W, 0], [0, C.H], [C.W, C.H], [C.W / 2, 0]]) { let [x, z] = tiltTo(px, py, true); const d = Math.hypot(x - mapState.cx, z - mapState.cz), k = d > R ? R / d : 1; x = mapState.cx + (x - mapState.cx) * k; z = mapState.cz + (z - mapState.cz) * k; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1, W: C.W, H: C.H };
}
// 화면과 월드를 오가는 길. 평평한 지도와 기울인 지도가 같이 씀
const toScr = (x, z) => { if (tilted()) { tiltCam(); return tiltAt(x, z); } const v = viewRect(); return [(x - v.x0) / mapState.bpp, (z - v.z0) / mapState.bpp]; };
const toWorld = (px, py, flat) => { if (tilted()) { tiltCam(); return tiltTo(px, py, flat); } const v = viewRect(); return [v.x0 + px * mapState.bpp, v.z0 + py * mapState.bpp]; };
function holdAt(w, px, py) { const n = toWorld(px, py, w[2] === undefined ? true : w[2]); mapState.cx += w[0] - n[0]; mapState.cz += w[1] - n[1]; }   // 잡은 땅 w가 화면의 (px, py)에 오게 지도를 옮김
function grab(px, py) { if (!tilted()) return toWorld(px, py); const w = toWorld(px, py); return [...w, tiltH(w[0], w[1])]; }   // 화면의 그 자리에 있는 땅을 높이까지 기억. holdAt과 짝
function tiltAim() {   // 보이는 모습은 그대로 두고, 중심만 화면 가운데에 실제로 보이는 땅으로 바꿈 (확대와 돌리기가 그 땅을 기준으로 되게)
  if (!tilted() || v3.jump || mapState.bpp > 4) return; const C = tiltCam(), w = tiltTo(C.W / 2, C.H / 2), Y = (tiltH(w[0], w[1]) - 62) * C.vex, D = (C.ty - C.f[1] * C.D - Y) / -C.f[1], b = D / C.F;
  if (!(b >= .25 && b <= 4)) return; mapState.cx += C.f[0] * (D - C.D); mapState.cz += C.f[2] * (D - C.D); mapState.bpp = b; C.ty = Y; tiltCam();
}
const TLV = [1, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
let tiltG = null, tiltFrame = 0; const tiltLive = new Set();
function tiltGL() {   // 모든 조각이 같이 쓰는 그물: 33×33 점 + 둘레의 치마(자세한 조각과 거친 조각 사이의 틈을 가림)
  const gl = v3.gl, sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 g;attribute float h;uniform mat4 M;uniform vec4 T;uniform vec3 Y;varying vec2 uv;varying float w;void main(){uv=g.xy/32.0;vec4 q=M*vec4(T.x+uv.x*T.z,(max(h/16.0,Y.x)-62.0)*Y.y-Y.z-g.z*T.w,T.y+uv.y*T.z,1.0);w=q.w;gl_Position=q;}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D S;uniform vec2 R;varying vec2 uv;varying float w;void main(){gl_FragColor=vec4(mix(texture2D(S,uv).rgb,vec3(.7,.81,.92),smoothstep(R.x,R.y,w)),1.0);}"));
  gl.linkProgram(pr); const g = [], I = []; for (let j = 0; j <= TQ; j++) for (let i = 0; i <= TQ; i++) g.push(i, j, 0);
  for (let j = 0; j < TQ; j++) for (let i = 0; i < TQ; i++) { const a = j * 33 + i; I.push(a, a + 33, a + 1, a + 1, a + 33, a + 34); }
  const ring = []; for (let i = 0; i < TQ; i++) ring.push(i); for (let j = 0; j < TQ; j++) ring.push(j * 33 + TQ); for (let i = TQ; i > 0; i--) ring.push(TQ * 33 + i); for (let j = TQ; j > 0; j--) ring.push(j * 33);
  const n0 = 33 * 33; ring.forEach((a, k) => { g.push(a % 33, Math.floor(a / 33), 1); const e = (k + 1) % ring.length, b = ring[e]; I.push(a, n0 + k, b, b, n0 + k, n0 + e); });
  const buf = (t, a) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, a, gl.STATIC_DRAW); return b; }, L = n => gl.getUniformLocation(pr, n);
  return (tiltG = { pr, ring, g: buf(gl.ARRAY_BUFFER, new Float32Array(g)), i: buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I)), n: I.length, ag: gl.getAttribLocation(pr, "g"), ah: gl.getAttribLocation(pr, "h"), M: L("M"), T: L("T"), Y: L("Y"), R: L("R"), an: gl.getExtension("EXT_texture_filter_anisotropic") });
}
function tiltFree(t) { const gl = v3.gl; if (t.gl && gl) { gl.deleteBuffer(t.gl.h); gl.deleteTexture(t.gl.t); } t.gl = null; tiltLive.delete(t); }
function dryCanvas(t) {   // 물을 뺀 그림: 얕으면 모래색, 깊을수록 푸른 회색. 비탈은 지형 보기와 같은 빛
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c = cv.getContext("2d"); c.drawImage(t.canvas, 0, 0); const im = c.getImageData(0, 0, 64, 64), d = im.data, F = t.fine;
  for (let i = 0; i < 4096; i++) { if (!F.wet[i]) continue; const f = Math.min(1, (62 - F.h[i]) / 40), S = F.sl[i], k = 1 + S / Math.sqrt(S * S + .09) * (S < 0 ? .4 : .22); d[i * 4] = Math.min(255, (209 - 128 * f) * k); d[i * 4 + 1] = Math.min(255, (194 - 97 * f) * k); d[i * 4 + 2] = Math.min(255, (140 - 26 * f) * k); }
  c.putImageData(im, 0, 0); return cv;
}
function tiltUp(t) {   // 조각을 그래픽카드로
  const gl = v3.gl, G = tiltG, dry = v3.dry && !!t.fine, n0 = 33 * 33, h = new Float32Array(n0 + G.ring.length); h.set(t.h); G.ring.forEach((a, k) => { h[n0 + k] = t.h[a]; }); tiltFree(t);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, h, gl.STATIC_DRAW);
  const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, dry ? dryCanvas(t) : t.canvas); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  if (G.an) gl.texParameterf(gl.TEXTURE_2D, G.an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  t.gl = { h: b, t: x, dry: v3.dry }; tiltLive.add(t);
}
function drawTilt() {
  const gl = v3.gl, cv = $("gl3d"), q = stagePx(), M = mapState, b = M.bpp; fitCanvas(cv, q); v3Btns(); const G = tiltG || tiltGL(), C = tiltCam(), fr = ++tiltFrame;
  // 카메라 높이: 옮기는 동안에는 그대로. 처음 열거나 다른 곳으로 건너뛰었을 때만 가운데 땅에 맞추고, 산에 부딪힐 것 같으면 부드럽게 올라감(내려오지는 않음)
  { const at = (x, z) => (tiltH(x, z) - 62) * C.vex;
    if (v3.jump) { const t = M.tiles.get(tileKey(scaleFor(b), Math.floor(M.cx / scaleFor(b) / 64), Math.floor(M.cz / scaleFor(b) / 64))), to = at(M.cx, M.cz), d = to - C.ty, far = Math.abs(d) > C.D * .004; C.ty = far && tiltFrame - (v3.jumpF || 0) < 3 ? C.ty + d * .2 : to; if (!far && t && t.h) v3.jump = false; v3.jumpF = tiltFrame; if (far) scheduleDraw(); }
    else if (link.on && !pointers.size && b <= 4) { const d = at(M.cx, M.cz) - C.ty; if (Math.abs(d) > C.D * .01) { C.ty += d * .05; scheduleDraw(); } }
    const ex = M.cx - C.f[0] * C.D, ez = M.cz - C.f[2] * C.D, r = C.A * .1 + 16, ey = C.ty - C.f[1] * C.D; let top = at(ex, ez), need = top; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) need = Math.max(need, at(ex + i * r, ez + j * r));
    const up = Math.max(top + 6 - ey, (need + C.A * .04 + 10 - ey) * .1); if (up > .05) { C.ty += up; tiltCam(); if (gesture && gesture.at) gesture.w = grab(...gesture.at); scheduleDraw(); } }
  const E = [-C.f[0] * C.D, C.ty - C.f[1] * C.D, -C.f[2] * C.D], LV = fineScales() ? TLV : TLV.filter(s => s !== 8 && s !== 32 && s !== 128), want = [], list = [];
  let up = pointers.size ? 10 : 30;
  const see = (x, z, S) => {   // 조각이 화면에 걸치는지: 네 귀퉁이를 낮은 땅과 높은 산으로 두 번
    let l = 0, r = 0, t = 0, o = 0, n = 0, f = 0; for (let k = 0; k < 8; k++) { const X = x + (k & 1) * S, Z = z + (k >> 1 & 1) * S, Y = (k & 4 ? 190 : v3.dry ? -60 : 0) * C.vex - C.ty, w = C.D + X * C.f[0] + Y * C.f[1] + Z * C.f[2], ex = X * C.r[0] + Z * C.r[2], ey = X * C.u[0] + Y * C.u[1] + Z * C.u[2], kx = C.W / 2 / C.F * w, ky = TF * w;
      if (ex < -kx) l++; if (ex > kx) r++; if (ey > ky) t++; if (ey < -ky) o++; if (w < 0) n++; if (w > C.far) f++; }
    return l < 8 && r < 8 && t < 8 && o < 8 && n < 8 && f < 8; };
  const good = t => { t.use = fr; if (t.state !== 2 || !t.h) return false; if (!t.gl || (t.gl.dry !== v3.dry && t.fine)) { if (up <= 0) { scheduleDraw(); return !!t.gl; } up--; tiltUp(t); } return true; };
  const node = (k, tx, tz) => {   // 그릴 수 있으면 그릴 조각들을 돌려줌. 자세한 조각이 다 오기 전에는 거친 조각으로
    const s = LV[k], S = 64 * s, x = tx * S - M.cx, z = tz * S - M.cz; if (!see(x, z, S)) return [];
    const key = tileKey(s, tx, tz); let t = M.tiles.get(key); if (!t) M.tiles.set(key, t = { state: 0, s });
    const dx = Math.max(x - E[0], 0, E[0] - x - S), dz = Math.max(z - E[2], 0, E[2] - z - S), d = Math.hypot(dx, dz, E[1] * .9);
    if (t.state === 0) want.push({ key, s, tx, tz, d: -k * 1e9 + Math.hypot(x + S / 2, z + S / 2) });
    const me = good(t); if (!k || LV[k - 1] * C.F < d * .999) return me ? [[t, x, z, S]] : null;
    const m = s / LV[k - 1], out = []; let ok = true; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const c = node(k - 1, tx * m + i, tz * m + j); if (c) out.push(...c); else ok = false; }
    return ok || !me ? (ok || out.length ? out : null) : [[t, x, z, S]]; };
  let k0 = LV.findIndex(s => s * 64 > C.A * .8); if (k0 < 0) k0 = LV.length - 1; const S0 = LV[k0] * 64, R = C.far;
  for (let tz = Math.floor((M.cz - R) / S0); tz <= Math.floor((M.cz + R) / S0); tz++) for (let tx = Math.floor((M.cx - R) / S0); tx <= Math.floor((M.cx + R) / S0); tx++) { const c = node(k0, tx, tz); if (c) list.push(...c); }
  { const keep = new Set(want.map(j => j.key)); for (const j of M.queue) if (!keep.has(j.key)) { const t = M.tiles.get(j.key); if (t && t.state === 0) M.tiles.delete(j.key); } want.sort((a, c) => a.d - c.d); M.queue = want; }
  gl.viewport(0, 0, q.W, q.H); gl.clearColor(.7, .81, .92, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(G.pr); for (const l of [v3.loc.p, v3.loc.c, v3.loc.n]) gl.disableVertexAttribArray(l);
  const nr = C.A * .02, fa = C.far * 1.3, A = C.F / (C.W / 2), B = 1 / TF, z1 = (fa + nr) / (fa - nr), z2 = -2 * fa * nr / (fa - nr), P = (v, o) => [A * v[0], B * v[1], z1 * v[2] + o, v[2]], c0 = P([C.r[0], C.u[0], C.f[0]], 0), c1 = P([0, C.u[1], C.f[1]], 0), c2 = P([C.r[2], C.u[2], C.f[2]], 0);
  gl.uniformMatrix4fv(G.M, false, new Float32Array([...c0, ...c1, ...c2, 0, 0, z1 * C.D + z2, C.D])); gl.uniform2f(G.R, C.far * .55, C.far * .97); gl.activeTexture(gl.TEXTURE0);
  gl.enableVertexAttribArray(G.ag); gl.enableVertexAttribArray(G.ah); gl.bindBuffer(gl.ARRAY_BUFFER, G.g); gl.vertexAttribPointer(G.ag, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.i);
  for (const [t, x, z, S] of list) { gl.uniform4f(G.T, x, z, S, S * .03 + 6 * C.vex); gl.uniform3f(G.Y, v3.dry && t.fine ? -999 : 62, C.vex, C.ty); gl.bindTexture(gl.TEXTURE_2D, t.gl.t); gl.bindBuffer(gl.ARRAY_BUFFER, t.gl.h); gl.vertexAttribPointer(G.ah, 1, gl.FLOAT, false, 0, 0); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_SHORT, 0); }
  gl.disableVertexAttribArray(G.ag); gl.disableVertexAttribArray(G.ah);
  if (tiltLive.size > 900) for (const t of [...tiltLive].sort((a, c) => a.use - c.use).slice(0, tiltLive.size - 700)) if (t.use < fr) tiltFree(t);
  if (M.tiles.size > 3500) { const o = [...M.tiles].filter(([, t]) => t.state === 2 && (t.use || 0) < fr).sort((a, c) => (a[1].use || 0) - (c[1].use || 0)); for (const [k, t] of o.slice(0, M.tiles.size - 2500)) { tiltFree(t); M.tiles.delete(k); } }
  v3.list = list.length;
}
function mat4mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = v; } return o; }
function camMatrix(W, H) {
  const r = 64 * v3.dist, cy = Math.cos(v3.yaw), sy = Math.sin(v3.yaw), cp = Math.cos(v3.pitch), sp = Math.sin(v3.pitch);
  const T = [v3.tx || 0, 0, v3.tz || 0];
  const eye = [T[0] + r * cp * sy, r * sp, T[2] + r * cp * cy];
  const f = [-(eye[0] - T[0]) / r, -eye[1] / r, -(eye[2] - T[2]) / r]; const up = [0, 1, 0];
  let sx = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]; const sl = Math.hypot(...sx); sx = sx.map(v => v / sl);
  const u = [sx[1] * f[2] - sx[2] * f[1], sx[2] * f[0] - sx[0] * f[2], sx[0] * f[1] - sx[1] * f[0]];
  const V = new Float32Array([sx[0], u[0], -f[0], 0, sx[1], u[1], -f[1], 0, sx[2], u[2], -f[2], 0, -(sx[0] * eye[0] + sx[1] * eye[1] + sx[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2], 1]);
  const fov = 0.9, near = r * 0.05, far = r * 4, tf = 1 / Math.tan(fov / 2), asp = W / H;
  const Pm = new Float32Array([tf / asp, 0, 0, 0, 0, tf, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  return mat4mul(Pm, V);
}
function draw3D() {   // 3D 동굴. 빈 곳만 덩어리로, 그 위에 지표를 반투명하게
  if (!v3.on || !v3.gl || !v3.caveOn) return;
  v3Btns();
  const gl = v3.gl, cv = $("gl3d"), q = stagePx(), W = q.W, H = q.H;
  fitCanvas(cv, q);
  gl.viewport(0, 0, W, H); gl.clearColor(0.55, 0.72, 0.9, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const Mx = camMatrix(W, H);
  const bind = (b) => { for (const [buf, loc] of [[b.p, v3.loc.p], [b.c, v3.loc.c], [b.n, v3.loc.n]]) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); } };
  if (v3.ct && v3.c0) { caveWant(v3.c0[0] + v3.tx * 4, v3.c0[1] + v3.tz * 4); drawCave(Mx, bind); }
}
// ---------- 3D 동굴: 64칸 조각을 가운데부터 계산해 이어 붙임 (2칸 단위, 빈 곳인 동굴·물·용암만 그림). 옮기면 새로 보이는 조각만 더 계산함
const CAVE3_COL = { 175: "7fd451", 174: "c4884e", 183: "1f8f9e", 187: "e0cf45", 189: "7df0ec" }, CT = 64;
const caveHalf = () => matchMedia("(pointer: fine)").matches ? 256 : 128;   // 가운데에서 이만큼(칸)까지
function reqCave3D() {   // 지금 지도의 가운데를 3D의 가운데로. 이미 계산한 조각은 그대로 둠
  const g = [mapState.gen, mapState.lo, mapState.hi, MCV, ED].join(); if (v3.cgen !== g) { caveClear(); v3.cgen = g; }
  v3.c0 = [mapState.cx, mapState.cz]; v3.tx = v3.tz = 0; draw3D();
}
function caveClear() { if (v3.ct) for (const t of v3.ct.values()) caveDrop(t); v3.ct = new Map(); v3.cgen = ""; }
function caveDrop(t) { const gl = v3.gl; if (gl && t.b) for (const b of [t.b, t.s.p, t.s.c, t.s.n]) gl.deleteBuffer(b); t.b = null; }
function caveWant(cx, cz) {   // 보이는 범위의 조각을 가까운 것부터 일꾼에게. 멀어진 조각은 지움
  const H = caveHalf(), T = v3.ct; let want = [], all = 0, done = 0;
  for (let z = Math.floor((cz - H) / CT); z <= Math.floor((cz + H - 1) / CT); z++) for (let x = Math.floor((cx - H) / CT); x <= Math.floor((cx + H - 1) / CT); x++) {
    all++; const t = T.get(x + ":" + z); if (t) { if (t.b) done++; } else want.push([x, z, Math.hypot((x + .5) * CT - cx, (z + .5) * CT - cz)]); }
  for (const [k, t] of T) if (t.b && Math.max(Math.abs((t.x + .5) * CT - cx), Math.abs((t.z + .5) * CT - cz)) > H + CT * 3) { caveDrop(t); T.delete(k); }
  let fly = 0; for (const t of T.values()) if (!t.b) fly++;
  want.sort((a, b) => a[2] - b[2]);
  for (const [x, z] of want) {
    if (fly >= mapWorkers.length * 2) break; fly++;
    // 같은 256칸 타일을 맡았던 일꾼이 한가하면 그 일꾼에게 (파 둔 굴을 다시 씀)
    const rg = (x >> 2) + ":" + (z >> 2), free = mapWorkers.reduce((a, b) => a.busy <= b.busy ? a : b), same = mapWorkers.find(w => w.rg === rg && w.busy <= free.busy + 1), w = same || free;
    w.rg = rg; w.busy++; T.set(x + ":" + z, { x, z, w });
    w.postMessage({ type: "v3c", key: v3.cgen + "|" + x + ":" + z, lo: mapState.lo, hi: mapState.hi, x0: x * CT, z0: z * CT, col: CAVE3_COL });
  }
  const H2 = H * 2, R = 2, empty = [...T.values()].reduce((s, t) => s + (t.b ? t.empty : 0), 0);
  $("v3dNote").textContent = done < all ? "Calcul des grottes 3D… (quelques secondes)" + ` ${done}/${all}` : `Grottes · centre X ${Math.round(cx)}\u00a0 Z ${Math.round(cz)} · ${H2} blocs · ${R}-blocs par cellule · vide ${empty.toLocaleString()} blocs · glisser pour déplacer`;
}
function gotCave(d, w) {
  w.busy = Math.max(0, w.busy - 1); const i = d.key.lastIndexOf("|"), t = v3.ct && d.key.slice(0, i) === v3.cgen && v3.ct.get(d.key.slice(i + 1)); pump(); if (!t || t.b || !v3.gl) return;
  const gl = v3.gl, up = (a) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
  t.b = up(d.faces); t.n = d.faces.length / 32; t.empty = d.empty;
  const M = 17, P = new Float32Array(M * M * 3), C = new Float32Array(M * M * 3), Nn = new Float32Array(M * M * 3);   // 동굴 위에 덮을 반투명 땅 (4칸 단위)
  for (let k = 0; k < M * M; k++) { P[k * 3] = k % M; P[k * 3 + 1] = (d.hs[k] - 64) / 4; P[k * 3 + 2] = Math.floor(k / M); C.set(hex3(tileColor(d.ids[k])), k * 3); Nn[k * 3 + 1] = 1; }
  t.s = { p: up(P), c: up(C), n: up(Nn) };
  if (v3.on && v3.caveOn) { if (!v3.raf) v3.raf = requestAnimationFrame(() => { v3.raf = 0; draw3D(); }); }
}
const CF_MAX = 16383;   // 한 번에 그리는 면 (점 번호가 16비트라서)
function caveGL() {
  const gl = v3.gl, sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec4 p;attribute vec4 c;uniform mat4 M;uniform vec3 O;varying vec3 vc;void main(){gl_Position=M*vec4(p.xyz*0.5+O,1.0);vc=c.rgb;}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying vec3 vc;void main(){gl_FragColor=vec4(vc,1.0);}"));
  gl.linkProgram(pr); const q = new Uint16Array(CF_MAX * 6); for (let i = 0; i < CF_MAX; i++) { const a = i * 4; q.set([a, a + 1, a + 2, a, a + 2, a + 3], i * 6); }
  const M = 17, s = []; for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; s.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
  const ib = (a) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
  return (v3.cg = { pr, p: gl.getAttribLocation(pr, "p"), c: gl.getAttribLocation(pr, "c"), M: gl.getUniformLocation(pr, "M"), O: gl.getUniformLocation(pr, "O"), q: ib(q), s: ib(new Uint16Array(s)), sn: s.length });
}
function drawCave(Mx, bind) {
  const gl = v3.gl, G = v3.cg || caveGL(), cx = v3.c0[0], cz = v3.c0[1], L = [...v3.ct.values()].filter(t => t.b);
  gl.useProgram(G.pr); gl.uniformMatrix4fv(G.M, false, Mx); gl.depthMask(true); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.q); for (const l of [v3.loc.p, v3.loc.c, v3.loc.n]) gl.disableVertexAttribArray(l); gl.enableVertexAttribArray(G.p); gl.enableVertexAttribArray(G.c);
  for (const t of L) {
    gl.uniform3f(G.O, (t.x * CT - cx) / 4, -32, (t.z * CT - cz) / 4); gl.bindBuffer(gl.ARRAY_BUFFER, t.b);
    for (let o = 0; o < t.n; o += CF_MAX) { gl.vertexAttribPointer(G.p, 4, gl.UNSIGNED_BYTE, false, 8, o * 32); gl.vertexAttribPointer(G.c, 4, gl.UNSIGNED_BYTE, true, 8, o * 32 + 4); gl.drawElements(gl.TRIANGLES, Math.min(CF_MAX, t.n - o) * 6, gl.UNSIGNED_SHORT, 0); }
  }
  gl.disableVertexAttribArray(G.p); gl.disableVertexAttribArray(G.c);
  gl.useProgram(v3.pr); gl.uniform1f(v3.loc.A, 0.22); gl.depthMask(false); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.s);
  for (const t of L) { const T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (t.x * CT - cx) / 4, 0, (t.z * CT - cz) / 4, 1]); gl.uniformMatrix4fv(v3.loc.M, false, mat4mul(Mx, T)); bind(t.s); gl.drawElements(gl.TRIANGLES, G.sn, gl.UNSIGNED_SHORT, 0); }
  gl.depthMask(true);
}
function setCave3D(on) {
  v3.caveOn = on; $("zcave").setAttribute("aria-pressed", String(on)); $("zcave").title = on ? "Afficher le relief de surface" : "Afficher les grottes souterraines";
  v3.dist = 1.1; v3.jump = true; show3D();
  if (on) reqCave3D(); else { caveClear(); v3.pitch = pitchOK(v3.pitch); scheduleDraw(); }
}
function set3D(on) {
  if (on && mapState.dim !== 0) on = false; const was = v3.on;
  if (on) { closePop(); if (!v3.gl) v3.gl = initGL(); if (!v3.gl) { on = false; $("v3dNote").textContent = "Ce navigateur ne peut pas afficher la 3D (WebGL)."; } }
  v3.on = on; if (!on) { v3.caveOn = false; caveClear(); $("zcave").setAttribute("aria-pressed", "false"); } dropQueue();
  for (const b of $("viewSeg").children) b.setAttribute("aria-pressed", String(on ? b.dataset.v === "3d" : b.dataset.v === viewMode));
  $("z3").hidden = !on; $("zcave").hidden = !on; show3D();
  clearTimeout(v3.hintT); if (on && !was) { $("v3dNote").textContent = KT.n3; $("v3dNote").hidden = false; v3.hintT = setTimeout(() => { if (!v3.caveOn) $("v3dNote").hidden = true; }, 5000); v3.jump = true;   // 조작법은 잠깐만
    const to = .85, t0 = performance.now(); if (matchMedia("(prefers-reduced-motion: reduce)").matches) v3.pitch = to; else { v3.pitch = 1.5; const id = v3.anim = {}; (function f() { if (v3.anim !== id || !tilted()) return; const k = Math.min(1, (performance.now() - t0) / 450), e = 1 - Math.pow(1 - k, 3); v3.pitch = 1.5 + (to - 1.5) * e; scheduleDraw(); if (k < 1) requestAnimationFrame(f); })(); } }   // 평평한 지도가 눕듯이 시작
  else if (!on && !v3.gl) { $("v3dNote").hidden = false; v3.hintT = setTimeout(() => { $("v3dNote").hidden = true; }, 5000); }
  scheduleDraw();
}
function show3D() {   // 땅 위: 3D 땅 위에 투명한 지도 캔버스(아이콘, 누르기). 동굴: 3D만
  const on = v3.on, cave = on && v3.caveOn; $("stage").classList.toggle("tilt", on && !cave); $("gl3d").hidden = !on; $("v3dNote").hidden = !cave; $("bigmap").style.visibility = $("cursorInfo").style.visibility = cave ? "hidden" : "";
}
$("zcave").addEventListener("click", () => setCave3D(!v3.caveOn));
// 3D에서만 보이는 버튼(왼쪽 위): 나침반(북쪽을 위로), 위에서·비스듬히 보기, 물 빼기
{ const d = document.createElement("div"), S = p => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  d.className = "zoom z3"; d.id = "z3"; d.hidden = true;
  d.innerHTML = `<button type="button" id="z3n">${S('<g id="z3g"><path d="M10 2l3.2 8H6.800z" fill="#e5484d" stroke="#e5484d"/><path d="M10 18l3.200-8H6.800z" fill="#fff" stroke="#fff"/></g>')}</button><button type="button" id="z3t"></button><button type="button" id="z3w" aria-pressed="false">${S('<path d="M10 2.500s5.500 6 5.500 9.700a5.500 5.500 0 0 1-11 0C4.500 8.500 10 2.500 10 2.500z"/><path d="M3 17L17 3"/>')}</button>`;
  $("stage").appendChild(d); const lab = (id, t) => { $(id).title = t; $(id).setAttribute("aria-label", t); };
  lab("z3n", KT.north);
  $("z3n").onclick = () => { v3.yaw = 0; v3.caveOn ? draw3D() : scheduleDraw(); }; $("z3t").onclick = () => { v3.anim = null; v3.pitch = v3.pitch > 1.3 ? 0.85 : 1.5; v3.caveOn ? draw3D() : scheduleDraw(); };
  $("z3w").onclick = () => { v3.dry = !v3.dry; scheduleDraw(); };
  const flat = S('<path d="M3 4h14v12H3z"/>'), tilt = S('<path d="M6 6h8l4 9H2z"/>'); let last = null;
  var v3Btns = () => { $("z3g").setAttribute("transform", `rotate(${v3.yaw * 180 / Math.PI} 10 10)`); $("z3w").hidden = v3.caveOn;
    const k = [v3.pitch > 1.3, v3.dry].join(); if (k === last) return; last = k;
    $("z3t").innerHTML = v3.pitch > 1.3 ? tilt : flat; lab("z3t", v3.pitch > 1.3 ? KT.tilt : KT.top); $("z3w").setAttribute("aria-pressed", String(v3.dry)); lab("z3w", v3.dry ? KT.wet : KT.dry); }; }
$("viewSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setViewMode(b.dataset.v); });
setViewMode(viewMode);
(() => {
  const cv = $("gl3d"); let drag = null;
  // 3D 동굴의 조작. 지도와 같게: 왼쪽 끌기·한 손가락은 옮기기, 오른쪽 끌기나 Ctrl·Shift+끌기는 돌리기와 기울이기
  let pan = false, moved = false;
  const move = (dx, dy) => {   // 잡은 땅이 손가락을 따라오게: 화면 1px이 땅에서 몇 칸인지로 계산
    const k = 64 * v3.dist * 0.966 / (cv.clientHeight || 500), kz = k / Math.max(0.35, Math.sin(v3.pitch)), cy = Math.cos(v3.yaw), sy = Math.sin(v3.yaw);
    v3.tx -= dx * cy * k + dy * sy * kz; v3.tz -= -dx * sy * k + dy * cy * kz; moved = true; };
  const turn = (a, p) => { v3.yaw += a; v3.pitch = Math.max(0.12, Math.min(1.5, v3.pitch + p)); };
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  // 손가락 두 개: 벌리고 오므리면 가까이·멀리, 같이 끌면 옮기기 (휴대폰)
  const pts = new Map(); let pinch = null;
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { pinch = two(); drag = null; return; }
    drag = [e.clientX, e.clientY]; pan = !(e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey); cv.style.cursor = pan ? "grabbing" : "move"; });
  cv.addEventListener("pointermove", (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) {
      const t = two(); if (t.d > 0 && pinch.d > 0) v3.dist = Math.max(0.35, Math.min(3, v3.dist * pinch.d / t.d));
      let da = t.a - pinch.a; if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      turn(da, (t.m[1] - pinch.m[1]) * -0.006); pinch = t; draw3D(); return; }   // 두 손가락: 벌리면 확대, 비틀면 돌리기, 위로 같이 끌면 눕히기
    if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY];
    if (pan) move(dx, dy); else turn(-dx * 0.008, dy * 0.006);
    draw3D();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size === 1) { pinch = null; const [p] = [...pts.values()]; drag = [p[0], p[1]]; pan = true; return; }   // 한 손가락 남으면 이어서 옮기기
    if (pts.size > 0) return;
    pinch = null; drag = null; cv.style.cursor = "grab";
    if (moved && v3.c0) { moved = false;
      // 3D에서 옮긴 만큼 지도 가운데도 같이 옮김 (조금만 옮겨도), 많이 옮기면 새로 계산
      mapState.cx = v3.c0[0] + v3.tx * 4; mapState.cz = v3.c0[1] + v3.tz * 4;
      if (Math.hypot(v3.tx, v3.tz) > 2) reqCave3D();
      scheduleDraw();
    }
    pan = false;
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); v3.dist = Math.max(0.35, Math.min(3, v3.dist * (e.deltaY > 0 ? 1.12 : 1 / 1.12))); draw3D(); }, { passive: false });
})();
$("zin").addEventListener("click", () => { if (v3.caveOn) { v3.dist = Math.max(0.35, v3.dist / 1.25); draw3D(); return; } const v = viewRect(); zoomAt(0.5, v.W / 2, v.H / 2); });
$("zout").addEventListener("click", () => { if (v3.caveOn) { v3.dist = Math.min(3, v3.dist * 1.25); draw3D(); return; } const v = viewRect(); zoomAt(2, v.W / 2, v.H / 2); });
$("zhome").addEventListener("click", () => { if (v3.caveOn) { v3.yaw = 0; v3.pitch = 0.85; v3.dist = 1.25; draw3D(); return; } if (v3.on) { v3.yaw = 0; v3.pitch = .85; v3.jump = true; } const h = homeOf(mapState.dim); mapState.cx = h[0]; mapState.cz = h[1]; mapState.bpp = mapState.dim === 1 ? 8 : 4; scheduleDraw(); });

// 손가락/마우스 조작: 손가락 수가 바뀔 때마다 기준점을 다시 잡아서, 확대 뒤 손을 떼도 지도가 튀지 않게 함
const pointers = new Map(); let gesture = null;
function reanchor() {
  const pts = [...pointers.values()]; const r = big.getBoundingClientRect();
  if (pts.length === 1) gesture = { type: "pan", x: pts[0].x, y: pts[0].y, w: grab(pts[0].x - r.left, pts[0].y - r.top), moved: 0, turn: turnKey && tilted(), yaw: v3.yaw, pitch: v3.pitch };
  else if (pts.length >= 2) {
    const [a, c] = pts, mx = (a.x + c.x) / 2 - r.left, my = (a.y + c.y) / 2 - r.top;
    gesture = { type: "pinch", d0: Math.max(1, Math.hypot(a.x - c.x, a.y - c.y)), a0: Math.atan2(c.y - a.y, c.x - a.x), my0: my, bpp: mapState.bpp, yaw: v3.yaw, pitch: v3.pitch, w: grab(mx, my), mode: tilted() ? "" : "zoom" };
  } else gesture = null;
}
let popWasOpen = false, turnKey = false;
let multiTouch = false;   // 두 손가락이 한 번이라도 닿았으면 그 동작이 끝날 때까지 누르기(점 찍기)로 치지 않음
big.addEventListener("pointerdown", (e) => { popWasOpen = $("pop").style.display === "block"; big.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pointers.size >= 2) multiTouch = true; v3.anim = null; v3.jump = false; tiltAim(); turnKey = e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey; reanchor(); big.classList.add("drag"); });
big.addEventListener("pointermove", (e) => {
  const r = big.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
  if (pointers.has(e.pointerId)) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.values()];
    if (gesture && gesture.type === "pinch" && pts.length >= 2) {
      const [a, c] = pts; const d = Math.max(1, Math.hypot(a.x - c.x, a.y - c.y));
      const mx = (a.x + c.x) / 2 - r.left, my = (a.y + c.y) / 2 - r.top, G = gesture; let tw = Math.atan2(c.y - a.y, c.x - a.x) - G.a0; if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
      if (!G.mode) {   // 기울인 지도: 두 손가락을 나란히 위아래로 끌면 기울이기, 벌리거나 비틀면 확대와 돌리기. 처음 움직임으로 정함
        if (Math.abs(Math.log(d / G.d0)) > .1 || Math.abs(tw) > .16) G.mode = "zoom"; else if (Math.abs(my - G.my0) > 14) { G.mode = "tilt"; G.my0 = my; } else return; }
      if (G.mode === "tilt") { v3.pitch = pitchOK(G.pitch + (my - G.my0) * .006); scheduleDraw(); return; }
      if (tilted()) { if (!G.tw && Math.abs(tw) > .16) G.tw = { a: tw }; if (G.tw) v3.yaw = G.yaw + tw - G.tw.a; }   // 조금 비튼 것은 돌리지 않음
      const v0 = tilted() ? tiltCam().vex : 1; mapState.bpp = clampB(G.bpp * G.d0 / d); if (tilted()) tcam.ty *= tiltCam().vex / v0; G.at = [mx, my]; holdAt(G.w, mx, my); scheduleDraw();
    } else if (gesture && gesture.type === "pan") {
      const G = gesture; G.moved = Math.max(G.moved, Math.hypot(e.clientX - G.x, e.clientY - G.y));
      if (G.turn) { v3.yaw = G.yaw - (e.clientX - G.x) * .008; v3.pitch = pitchOK(G.pitch + (e.clientY - G.y) * .006); } else { G.at = [px, py]; holdAt(G.w, px, py); }
      scheduleDraw();
    }
  }
  if (e.pointerType === "mouse") showInfoAt(px, py, !pointers.size);
});
const pitchOK = p => Math.max(.42, Math.min(1.5, p));
function findHit(px, py) {
  let best = null, bd = 1e9;
  for (const h of mapState.hits || []) { const d = hitD(h, px, py); if (d <= h.r && d <= bd) { bd = d; best = h; } }
  return best;
}
// 구조물 높이: 계산된 값이 있으면 그 값, 고정 높이가 있는 건 그 값, 나머지는 지표면 근사
const NOY = -32768;
// 슬라임 청크 (자바): Random(seed + x²·0x4c1906 + x·0x5ac0db + z²·0x4307a7 + z·0x5f24f ^ 0x3ad8025f).nextInt(10) == 0
const slimeCache = new Map();
function isSlime(cx, cz) {
  if (ED && hoverEx) return hoverEx.slime_bedrock(cx, cz) === 1;   // 베드락은 시드와 상관없는 공식
  const rx = cx >> 5, rz = cz >> 5, key = `${mapState.lo}:${mapState.hi}:${rx}:${rz}`;
  let a = slimeCache.get(key);
  if (!a) {
    a = new Uint8Array(1024); const seed = BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0)), M = (1n << 48n) - 1n;
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const x = rx * 32 + i, z = rz * 32 + j;
      const v = BigInt.asUintN(64, seed + BigInt(Math.imul(Math.imul(x, x), 0x4c1906)) + BigInt(Math.imul(x, 0x5ac0db)) + BigInt(Math.imul(z, z)) * 0x4307a7n + BigInt(Math.imul(z, 0x5f24f))) ^ 0x3ad8025fn;
      let s = (v ^ 0x5DEECE66Dn) & M, r, val;
      do { s = (s * 0x5DEECE66Dn + 0xBn) & M; r = Number(s >> 17n); val = r % 10; } while (r - val + 9 >= 2 ** 31);
      a[j * 32 + i] = val === 0 ? 1 : 0;
    }
    if (slimeCache.size > 4000) slimeCache.clear();
    slimeCache.set(key, a);
  }
  return a[(cz & 31) * 32 + (cx & 31)] === 1;
}
function structY(hit) {
  const { st, x, z, y } = hit;
  if (st === 200) return { y, note: "Surface de l’entrée" };
  if (st === 210) return { y, note: "Générateur" };
  if (st === 211 || st === 212) return { y, note: "Haut de la lave" };
  if (st === 201) return { y, note: "Hauteur du générateur" };
  if (st === 202 || (st === 100 && probOK(100))) return { y, note: "" };
  if (st === 203) return { y, note: "" };
  if (st === 204) return { y, note: "Fond le plus profond" };
  if (st === 13) return { y: -51, note: "" };
  if (st === 25) return { y: -30, note: "Environ -40 à -20" };
  if (st === 101 && ED && y !== undefined && y !== NOY) return { y, note: "Générateur" };   // 베드락은 높이까지 (실제 월드와 일치)
  if (st === 27 || st === 101) return { y: null, note: "Souterrain, hauteur non calculée" };
  if (st === 17) return MCV >= 22 || ED ? { y, note: "Vers le milieu (±4 blocs)" } : { y: null, note: "Entre -58 et 30" };
  if (st === 19) return { y: null, note: "Environ 33" };
  if (st === 20) return { y, note: "Bas du fossile" };
  if (st === 213) return { y, note: "Approx., bas du fossile" };
  if (st === 207) return { y, note: "" };
  if (st === 208) return { y: 75, note: "Fixe" };
  if (st === 209) return { y, note: "Approx." };
  if (st === 12 && ED && lootOK(12) && hoverEx) { hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), -1); return { y: hoverEx.bed_nportal(x, z), note: "Bas du portail" }; }
  if (st === 11 && ED && lootOK(11) && hoverEx) { return { y: bedOP(hoverEx, mapState.lo, mapState.hi, x, z), note: "Bas du portail" }; }
  if (st === 11 && ED) return { y: null, note: "Non calculé" };
  if (st === 12) return { y: null, note: "Non calculé" };
  if (y !== undefined && y !== NOY) return { y, note: st === 18 || st === 102 || st === 15 || st === 100 ? "Approx." : "Approx." };
  if (mapState.dim !== 0 || !hoverEx) return { y: null, note: "" };
  if (!terrainOK()) {   // 1.18 전: 1.16은 그 버전 지형으로, 더 옛날은 높이 계산 안 함
    if (MCV !== 19) return { y: null, note: "Hauteur non calculée pour cette version" };
    if (st === 11) { hoverEx.set_seed(mapState.lo, mapState.hi, MCV); const r = rpInfo(hoverEx, x, z); if (r) return { y: r.y, note: "Bas du portail" }; }
    const h = hoverEx.rp_height(x, z) - 1; return { y: st === 14 ? h - 1 : h, note: "Approx." };
  }
  if (st === 11) { hoverEx.set_seed(mapState.lo, mapState.hi, MCV); const r = rpInfo(hoverEx, x, z); if (r) return { y: r.y, note: "Bas du portail" }; }
  const h = hoverEx.height_at(x, z);
  if (st === 14) return { y: h - 1, note: "Approx." };
  return { y: h, note: "Approx." };
}
const UNDER = { 175: "Cavernes luxuriantes", 174: "Cavernes de spéléothèmes", 183: "Abîmes", 187: "Cavernes de soufre", 189: "Cavernes de glace" };
const CAVE_KIND = ["Grotte normale", "Cavernes de spéléothèmes", "Cavernes luxuriantes", "Abîmes", "Cavernes de soufre", "Cavernes de glace"];
// 입구 크기: 0 작음, 1 중간, 2 큼 (넓이만 봄. 칸 수 n은 4×4칸 단위)
const CAV_SIZE = ["petite cavité", "cavité moyenne", "grande cavité"], CAV_WATER = ["Sans eau", "Eau dans la cavité", "Seule l’entrée est inondée", "Entrée et cavité inondées"];
function caveTier(flag) { const n = (flag >> 8) & 4095; return n >= 40 ? 2 : n >= 10 ? 1 : 0; }   // 160칸², 640칸²
function entrTxt(hit) {
  if (hit.st !== 200) return "";
  const dep = hit.flag & 255, n = (hit.flag >> 8) & 4095, kind = (hit.flag >> 20) & 7;
  const found = [];
  if (hoverEx) for (let y = hit.y - 8; y >= -60; y -= 4) { const b = hoverEx.biome_at(hit.x, hit.z, y); if (UNDER[b] && !found.some(f => f.b === b)) found.push({ b, y }); }
  const f = hit.flag, cc = caveCalc(f), z = i => IV.sz[i];
  return inf([["kind", CAVE_KIND[kind]], ["ent", `${z(caveTier(f))} (${n * 16} blocs²) · ${cc ? (f >> 25) & 1 ? IV.wet : IV.dry : ""}`.replace(/ · $/, "")], cc && ["cav", `${z(Math.min(2, (f >> 23) & 3))} · ${(f >> 26) & 1 ? IV.wet : (f >> 28) & 1 ? IV.some : IV.dry}${(f >> 29) & 1 ? " · " + IV.lava : ""}`],
    ["depth", ivN("more", dep)], found.length && ["below", found.map(f => ivN("dn", UNDER[f.b]).replace("#", f.y)).join("<br>")]]) + `<button type="button" class="cv" data-y="${hit.y - dep}">Voir la coupe à cette profondeur</button>`;
}
const MOB_NAME = ["Squelette", "Zombie", "Zombie", "Araignée"];
const MOB_ICON = { zombie: "201_1", husk: "201_1", drowned: "201_1", skeleton: "201_0", stray: "201_0", spider: "201_3", cave_spider: 100, silverfish: 101, blaze: 102 };
const MOB_KO = { zombie: "Zombie", husk: "Momifié", drowned: "Noyé", skeleton: "Squelette", stray: "Vagabond", spider: "Araignée", cave_spider: "Araignée venimeuse", silverfish: "Poisson d'argent", blaze: "Blaze", magma_cube: "Cube de magma" };
const VILLAGE_KO = ["Plaines", "Désert", "Savane", "Taïga", "Enneigé"];
const SHIP_KO = (i) => {
  if (i > 19) return "Inconnu";
  const k = i % 10, deg = i >= 10;
  const shape = k === 0 ? "Navire avec mât" : ["", "Navire à l’envers", "Navire à l’envers", "Navire à l’envers", "Navire couché sur le flanc", "Navire couché sur le flanc", "Navire couché sur le flanc", "Navire droit", "Navire droit", "Navire droit"][k];
  const part = k === 0 ? "" : ["", "Entier", "Moitié avant", "Moitié arrière"][((k - 1) % 3) + 1];
  return shape + (part ? " · " + part : "") + (deg ? " · abîmé" : "");
};
// 버려진 야영지 종류: 시작 천막 가운데의 바이옴으로 게임이 고른 것 (BED_CAMP 번호, 모르면 -1)
const campTypes = new Map(), moving = () => pointers.size > 0 && !hoverPC.matches;   // 휴대폰에서 손가락으로 지도를 움직이는 중
function campType(x, z) {
  const k = [MCV, ED, mapState.lo, mapState.hi, x, z].join(); let t = campTypes.get(k);
  if (t === undefined) { if (!hoverEx) return -1; hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), mapState.dim); t = ED ? hoverEx.bed_camp(x, z) : hoverEx.java_camp(x, z); if (campTypes.size > 2000) campTypes.clear(); campTypes.set(k, t); }
  return t;
}
/* 구조물 정보 표: [항목, 값]. 값이 없으면 그 줄은 뺌. 여러 곳에서 만든 표는 infoTidy가 하나로 합치고, 같은 항목은 나중 것이 이김 */
const IL = {"acc": "Précision", "kind": "Type", "ent": "Entrée", "cav": "Cavité", "depth": "Profondeur", "below": "En dessous", "size": "Taille", "state": "État", "base": "Sous-sol", "shape": "Forme", "place": "Emplacement", "chest": "Coffres", "wood": "Bois", "piece": "Pièces", "ship": "Vaisseau de l’End", "frame": "Allumage", "ghast": "Ghast desséché", "len": "Longueur", "hgt": "Hauteur", "ends": "Extrémités", "ore": "Minerai", "mob": "Créature", "hole": "Trous du mur", "top": "Sommet", "rad": "Rayon", "cage": "Barreaux", "order": "Ordre", "to": "Destination", "from": "Départ", "ep": "Portail de l’End", "nether": "Nether", "over": "Surface"};
const IV = {"unk": "inconnue", "sz": ["petite", "moyenne", "grande"], "wet": "inondée", "dry": "sans eau", "some": "un peu d’eau par endroits", "lava": "avec de la lave", "more": "@ blocs ou plus", "abt": "environ @ blocs", "yes": "oui", "no": "non", "bad": "Badlands (chêne noir)", "norm": "Normal (chêne)", "dn": "@ (à partir de Y # environ)", "cnt": "@", "acnt": "environ @", "dia": "Minerai de diamant (en profondeur)", "coal": "Minerai de charbon", "cy": "oui (hors d’atteinte des flèches)", "nth": "Victoire n° @", "gate": "Portail n° @ de l’île centrale", "num": "forme n° @", "blk": "@ blocs"};
const ivN = (k, n) => IV[k].replace("@", n);
const inf = rows => `<dl class="inf">${rows.filter(r => r && r[1]).map(([k, v]) => `<dt data-k="${k}">${IL[k]}</dt><dd>${v}</dd>`).join("")}</dl>`;
function infoTidy(pop) {
  const co = pop.querySelector(".co"), all = co ? [...co.querySelectorAll("dl.inf")] : []; if (!all.length) return;
  const M = new Map(); for (const d of all) for (const t of d.querySelectorAll("dt")) M.set(t.dataset.k, [t, t.nextElementSibling]);
  const one = document.createElement("dl"); one.className = "inf"; for (const k of ["nether", "over"]) if (M.has(k)) { const v = M.get(k); M.delete(k); M.set(k, v); }   // 다른 차원 좌표는 맨 아래
  for (const [t, v] of M.values()) one.append(t, v); for (const d of all) d.remove();
  (co.querySelector(".ynote") || [...co.querySelectorAll(".cobox")].find(e => !e.closest(".shroom"))).after(one);
}
function subTxt(hit) {
  if (hit.st === 26) { const t = campType(hit.x, hit.z), b = t >= 0 && BIOMES.find(v => v.en === BED_CAMP[t]), n = b && b.name; return n ? inf([["kind", `${n} (campement)`]]) : ""; }
  if (hit.st === 5) return inf([["kind", `${VILLAGE_KO[hit.flag & 7] || "?"} (village)`], hit.flag & 8 && ["state", "<b>Village abandonné</b>"]]);   // 종류는 ? 뒤로 숨기지 않음
  if (hit.st === 15) return can("kind", 15) ? inf([["kind", hit.flag & 1 ? IV.bad : IV.norm]]) + (hit.flag & 1 ? `<br><span class="d">Peut être visible en surface</span>` : "") : "";
  if (hit.st === 6) return inf([["kind", hit.flag & 1 ? "Océan chaud (grès)" : "Océan froid (pierres taillées)"], ["size", hit.flag & 4 ? IV.unk : IV.sz[hit.flag & 2]]]);
  if (hit.st === 4) return inf([["base", hit.flag & 1 ? IV.yes : IV.no]]) + (hit.flag & 1 ? `<br><span class="d">Alambic, coffre (pomme dorée), un villageois zombie et un villageois enfermés</span>` : "");
  if (hit.st === 7) { const n = hit.flag & 31, WP = ["Chêne et sapin", "Acajou et sapin", "Chêne noir et acajou", "Chêne noir et sapin", "Sapin et chêne", "Sapin et acajou", "Sapin et chêne noir", "Chêne et bouleau", "Sapin et acacia"];
    return inf([["shape", SHIP_KO(n)], hit.flag & 32 && ["place", "navire échoué sur la plage"], n < 20 && ["chest", ivN("cnt", [3, 3, 2, 2, 3, 1, 2, 3, 1, 2][n % 10])], ED && hit.flag >= 256 && !(hit.flag & 32) && ["wood", WP[(hit.flag >> 8) & 15]]]) + (ED && n < 20 ? `<br><span class="d">Seule la moitié des coffres de ravitaillement et au trésor subsiste</span>` : ""); }
  return "";
}
// 자바·베드락 공용 정보 글: 판마다 다른 건 (1) 그 정보가 그 판에서 계산되는지(flagOK) (2) 정확도 설명(자바는 J(...), 베드락은 edNote)뿐
const J = s => ED ? "" : s;
const JAVA_ONLY_FLAG = new Set([20]);   // 난파선 종류·폐허 차원문 모양·마른 가스트: 자바 계산만 있음 (마을 종류·이글루 지하실·보루 종류는 베드락도 계산)
function flagOK(st) { return !ED || !JAVA_ONLY_FLAG.has(st); }
/* 자바 요새: 몬스터 생성기 (좀벌레)에서 엔드 차원문 가운데까지 (차원문 방 구조로 계산, 실제 월드 2곳 일치) */
function portalTxt(hit) {
  if (hit.st !== 101 || !(hit.flag & 1024)) return "";
  const px = hit.x + (hit.flag & 31) - 16, pz = hit.z + ((hit.flag >> 5) & 31) - 16;
  const py = hit.y > -30000 ? `\u00a0 Y ${hit.y}` : "";
  return `${inf([["ep", `X ${px}${py}\u00a0 Z ${pz}`]])}<br><span class="d">Le cadre du portail est à la même hauteur que le générateur. ${ED ? "Correspond exactement à 2 forts dans un vrai monde Bedrock." : "Les coordonnées et la hauteur du générateur et du portail correspondaient exactement à un vrai monde (3 forts)."}</span>`;
}
/* 자바 지하 요새: 차원문 방 좌표 = 차원문 가운데 → 몬스터 생성기 (좀벌레) → 계단을 잇는 줄에서 맨 아래 계단 2칸 뒤 (방 바닥, 밑에 용암 없음).
   차원문 방 안 좌표로 몬스터 생성기 (5,6), 차원문 가운데 (5,10), 계단 z 4~6 → 이 점은 (5,2) = 몬스터 생성기를 기준으로 차원문 가운데를 뒤집은 자리 */
function shRoomTxt(hit) {   // 지도 계산 때 깃발에 넣어 둔 차원문 방 좌표를 꺼내기만 함 (누를 때 다시 계산하지 않아서 바로 뜸)
  if (hit.st !== 27 || !(hit.flag & (1 << 18))) return "";
  const rx = hit.x + (hit.flag & 511) - 256, rz = hit.z + ((hit.flag >> 9) & 511) - 256, ry = hit.flag & (1 << 28) ? ((hit.flag >> 19) & 511) - 64 : null;   // 베드락은 높이까지
  return `<span class="shroom"><span class="rlab">Salle du portail</span>${ry === null ? coordBtn([`X ${rx}`, `Z ${rz}`], `${rx} ~ ${rz}`) : coordBtn([`X ${rx}`, `Y ${ry}`, `Z ${rz}`], `${rx} ${ry} ${rz}`)}</span><span class="d">Sur la ligne passant par le portail, le générateur de poissons d’argent et l’escalier, 2 blocs après la dernière marche (sol de la salle, pas de lave dessous).${ry === null ? " La hauteur n’est pas encore calculée." : " La hauteur est celle où vous vous tenez."}</span>`;
}
// 자바: 비교한 수와 틀리는 까닭을 ? 안에 적음 (예전의 "거의 확실", "높은 확률" 문구 대신)
const RATE_T = { a: "Les @ emplacements comparés au serveur officiel correspondaient tous.", s: "Sur @ emplacements comparés au serveur officiel, # correspondaient.", o: "Toutes les erreurs dépendent de l’ordre de génération des chunks, et la graine seule ne dit pas lequel vient en premier.", x: "La cause des erreurs n’a pas encore été trouvée." };
function rateInfo(hit, h) {
  const st = hit.st, q = ED ? null : measOf(st, hit.flag); if (!q) return h; const n = v => v.toLocaleString(document.documentElement.lang || "ko"), old = [17, 202, 203, 204, 207].includes(st);
  return h.replace(old ? /<br><span class="conf (?:sure|likely)">[^<]*<\/span>(?:<br><span class="d">[^<]*<\/span>)?/ : /<br><span class="conf (?:sure|likely)">[^<]*<\/span>/, "")
    + `<br><span class="d">${RATE_T[q[0] === q[1] ? "a" : "s"].replace("@", n(q[1])).replace("#", n(q[0]))}${q[2] ? " " + RATE_T[q[2]] : ""}</span>`;
}
function infoTxt(hit) { return rateInfo(hit, infoTxt0(hit)); }
function infoTxt0(hit) { return cityTxt(hit) + shipTxt(hit) + entrTxt(hit) + featTxt(hit) + rpTxt(hit) + portalTxt(hit) + shRoomTxt(hit) + (ED ? edNote(hit.st, hit) : hit.st === 17 && !ED && MCV >= 22 ? '<br><span class="conf likely">Probable</span><br><span class="d">Les géodes que le jeu ne génère pas parce qu’elles touchent des grottes, de l’eau ou de la lave sont masquées. 157 géodes sur 158 correspondaient dans un vrai monde Java.</span>' : ""); }
function featTxt(hit) {
  if (!flagOK(hit.st)) return "";
  const st0 = subTxt(hit); if (st0) return st0;
  if (hit.st === 207) {
    const k = hit.flag >> 12;
    if (k === 4) return `<br><span class="d keep">Les 10 piliers d’obsidienne, le portail de sortie et la plateforme d’obsidienne se trouvent ici. Zoomez pour les voir un par un.</span>`;
    if (k === 2) return `<br><span class="d">Le portail de sortie qui s’ouvre à la mort du dragon. Il forme une cuvette de bedrock, avec l’œuf de dragon sur le pilier central.</span><br><span class="d">La hauteur est approximative, d’après la surface centrale.</span>`;
    if (k === 3) return `<br><span class="d">La plateforme d’obsidienne 5×5 où vous arrivez la première fois dans l’End (Y 48, même endroit pour toute graine). L’espace au-dessus est dégagé à chaque entrée.</span>`;
    return `${inf([["top", `Y ${hit.y}`], ["rad", ivN("blk", hit.flag >> 4)], ["cage", hit.flag & 1 ? IV.cy : IV.no]])}<br><span class="d">Un cristal de l’End se trouve au sommet.</span>${J(`<br><span class="conf sure">Presque certain</span><br><span class="d">Les 10 correspondaient à un vrai End, hauteurs et cages comprises.</span>`)}`;
  }
  if (hit.st === 208 && mapState.endc) { const g = mapState.endc.gates[hit.flag]; return `${inf([["order", ivN("nth", hit.flag + 1)], ["to", `${g[2]}, ${g[4] > -9999 ? g[4] : "?"}, ${g[3]}`]])}<br><span class="d">Portail créé par la victoire sur le dragon n°  ${hit.flag + 1}. Sa hauteur est toujours Y 75.</span><br><span class="d">Y entrer mène près de l’île extérieure vers ${g[2]}, ${g[4] > -9999 ? g[4] : '?'}, ${g[3]}  (un portail de retour y apparaît).</span>`; }
  if (hit.st === 209 && mapState.endc) { const g = mapState.endc.gates[hit.flag]; return `${inf([["from", `${ivN("gate", hit.flag + 1)} (${g[0]}, 75, ${g[1]})`]])}<br><span class="d">Arrivée depuis le portail de l’île centrale ${hit.flag + 1} (${g[0]}, 75, ${g[1]}).</span><br><span class="d">${g[4] > -9999 ? 'Le portail de retour apparaît 10 blocs au-dessus du sol le plus haut à proximité.' : 'Il n’y a pas de sol à moins de 16 blocs ; à l’entrée, le jeu crée une petite île et y place le portail (hauteur non calculée).'}</span>`; }
  if (hit.st === 11 || hit.st === 12) {
    const f = hit.flag, env = ["Moyen", "Désert", "Jungle", "Marais", "Montagnes", "Océan", "Nether"][f & 15];
    const kind = (f & 32) ? `Portail géant (forme ${f >> 8})` : `Taille normale (forme ${f >> 8})`;
    const where = (f & 16) ? ((f & 15) === 4 ? "Dans une montagne" : "Enterré sous terre") : (f & 15) === 5 ? "Fond de l’océan" : (f & 15) === 6 ? "Nether" : "En surface";
    const conf = ED && hit.st === 12 && lootOK(12) ? `<br><span class="conf sure">Presque certain</span><br><span class="d">Portails en ruine du Nether en Bedrock : dans des mondes 26.71, la position concordait pour 1 079 sur 1 080 et la hauteur pour 1 075. Le contenu concordait pour 1 479 coffres sur 1 499 sans avertissement d’erreur possible et pour 495 sur 544 avec avertissement. L’avertissement apparaît là où le résultat peut changer si un chunk voisin est généré avant.</span>` : ED && hit.st === 11 && lootOK(11) ? `<br><span class="conf sure">Presque certain</span><br><span class="d">Portails en ruine de l’Overworld en Bedrock : dans des mondes 26.71, la position concordait pour les 1 094 et la hauteur pour 1 063. Le contenu concordait pour 806 coffres sur 816 sans avertissement d’erreur possible et pour 264 sur 278 avec avertissement. L’avertissement apparaît là où le terrain proche est irrégulier.</span>` : ED ? `<br><span class="d">Bedrock : la taille et l’enfouissement correspondaient pour 4 portails en ruine d’un vrai monde. Les numéros de forme ne sont vérifiés que pour les portails du Nether.</span>` : verIn("26.3~") ? `<br><span class="conf sure">Presque certain</span><br><span class="d">Taille, forme, type et enfouissement correspondaient pour 98 portails en ruine d’un vrai monde.</span>`
      : MCV === 19 ? `<br><span class="conf sure">Presque certain</span><br><span class="d">Forme, rotation et hauteur correspondaient pour 8 portails en ruine d’un vrai monde 1.16.1.</span>` : "";
    return inf([["shape", kind], ["kind", `${env}`], ((f & 16) || (f & 15) === 5) && ["place", `<b>${where}</b>`]]) + conf;   // 위치는 보통과 다를 때만 (땅속, 산속, 바다 밑)
  }
  if (hit.st === 20) return hit.flag & 1
    ? `${inf([["ghast", `${hit.x + ((hit.flag >> 4) & 15)}, ${hit.y}, ${hit.z + ((hit.flag >> 8) & 15)}`]])}<br><span class="conf sure">Presque certain</span><br><span class="d">Comparé à un vrai Nether, les 778 ghasts desséchés ont été trouvés au bon endroit, avec 5 erreurs. Plongez-en un dans l’eau et il devient un ghastounet.</span>`
    : inf([["ghast", IV.no]]);
  if (hit.st === 204) {
    const len = (hit.flag >> 4) & 4095, hi = ((hit.flag >> 16) & 0xffff) - 64, p = hit.path || [];
    const ends = p.length ? `${p[0][0]}, ${p[0][2]}<br>${p[5][0]}, ${p[5][2]}` : "";
    return `${inf([["len", ivN("abt", len)], ["hgt", `Y ${hit.y} ~ ${hi}`], ["ends", ends]])}${J(`<br><span class="conf sure">Presque certain</span><br><span class="d">Comparé à de vrais fichiers de monde, 818 des 820 points prévus du tracé étaient bien creusés.</span>`)}<br><span class="d">Sous l’océan ou dans une nappe, il peut être rempli d’eau ou de lave.</span>`;
  }
  if (hit.st === 19) return inf([["kind", ["Logements", "Écuries de hoglins", "Salle au trésor (lave et coffres au centre)", "Pont"][hit.flag & 3]]]);
  if (hit.st === 213) return `${inf([["shape", `${["Colonne vertébrale", "Colonne vertébrale", "Colonne vertébrale", "Colonne vertébrale", "Crâne", "Crâne", "Crâne", "Crâne"][hit.flag & 7]} · ${ivN("num", (hit.flag & 7) % 4 + 1)}`], ["ore", hit.flag & 8 ? IV.dia : IV.coal]])}<br><span class="d">Enterré de 15 à 24 blocs sous terre. N’apparaît pas si l’endroit chevauche trop de grottes ou d’eau.</span>`;
  if (hit.st === 100 && probOK(100)) return '<br><span class="d probn"></span>';
  if (hit.st === 16) return '<br><span class="d">Brossez le sable suspect du puits pour obtenir des objets d’archéologie.</span>';
  if (hit.st === 210) {
    const mob = hit.flag, where = { zombie: "Donjon", skeleton: "Donjon", spider: "Donjon", cave_spider: "Mine abandonnée", silverfish: "Fort (salle du portail)", blaze: "Forteresse du Nether" }[mob];
    return `<br><span class="d">Générateur de créatures (${MOB_KO[mob] || mob})${where ? " · " + where : ""}</span><br><span class="conf sure">Confirmé (fichier du monde)</span>`;
  }
  if (hit.st === 211 || hit.st === 212) return `<br><span class="d">Source de lave ${hit.flag} blocs${hit.st === 211 ? " · à ciel ouvert" : " · souterrain"}</span><br><span class="conf sure">Confirmé (fichier du monde)</span>`;
  if (hit.st === 201) {
    const mob = (hit.flag >> 4) & 3, open = (hit.flag >> 8) & 15;
    return `${inf([["mob", MOB_NAME[mob]], ["hole", ivN("cnt", open)]])}${probOK(201) ? '<br><span class="d probn"></span>' : J(`<br><span class="conf likely">Probable</span><br><span class="d">Comparé à de vrais fichiers de monde, environ 96 % des donjons prévus existaient et environ 96 % des donjons réels ont été trouvés. Le type de créature était le bon dans 953 donjons sur 958 de mondes 26.4.</span>`)}`;
  }
  if (hit.st === 202) return `<br><span class="d">Lac de lave enfoui</span>${J(`<br><span class="conf sure">Presque certain</span><br><span class="d">Environ 99 % correspondaient à de vrais fichiers de monde</span>`)}<br><span class="d">Ne creusez pas tout droit vers le bas.</span>`;
  if (hit.st === 203) return `<br><span class="d">Flaque de lave à l’air libre</span>${J(`<br><span class="conf sure">Presque certain</span><br><span class="d">Comparé à de vrais fichiers de monde, 18 sur 18 correspondaient.</span>`)}`;
  return "";
}
function drawEndCenter(v, b, iconPx) {
  const E = mapState.endc, S = iconS(iconPx), X = x => (x - v.x0) / b, Z = z => (z - v.z0) / b;
  const icon = (img, x, z, hit) => { const px = X(x), py = Z(z), H = S * img.height / img.width, tall = img._tall ? H : 0; if (px < -S || py < -S || px > v.W + S || py > v.H + H) return; bctx.drawImage(img, Math.round(px - S / 2), Math.round(tall ? py - H : py - H / 2), S, H); mapState.hits.push(Object.assign({ px, py, r: S / 2, img, x, z, tall }, hit)); };
  if (mapState.show.has(208)) {
    // 드래곤을 잡을 때마다 생기는 관문(1~20번)과 이어지는 바깥 관문
    bctx.save(); bctx.setLineDash([6, 5]); bctx.lineWidth = 1.5; bctx.strokeStyle = "rgba(200,170,255,.75)";
    const gates = E.gates.slice(0, mapState.dragonN || 1);
    for (const g of gates) { bctx.beginPath(); bctx.moveTo(X(g[0]), Z(g[1])); bctx.lineTo(X(g[2]), Z(g[3])); bctx.stroke(); }
    bctx.restore();
    gates.forEach((g, i) => {
      icon(ICONS[22], g[0], g[1], { st: 208, y: 75, flag: i, label: `Portail du dragon ${i + 1} (${g[0]}, ${g[1]}) → (${g[2]}, ${g[3]})` });
      icon(ICONS[22], g[2], g[3], { st: 209, y: g[4] > -9999 ? g[4] : null, flag: i, label: `${i + 1}e portail mène ici (${g[2]}, ${g[3]})` });
      if (b <= 2) { bctx.font = "bold 11px sans-serif"; bctx.fillStyle = "#fff"; bctx.strokeStyle = "#000"; bctx.lineWidth = 3; bctx.textAlign = "center"; const t = String(i + 1); bctx.strokeText(t, X(g[0]), Z(g[1]) - S / 2 - 2); bctx.fillText(t, X(g[0]), Z(g[1]) - S / 2 - 2); }
    });
  }
  if (mapState.show.has(207) && b * iconPx / ICON_DEF > 0.9) {   // 많이 축소하면 섬 전체를 아이콘 하나로
    icon(ICONS.isle, 0, 0, { st: 207, y: E.portalY, flag: 4 << 12, label: "Île centrale" });
  } else if (mapState.show.has(207)) {
    const mid = E.spikes.slice().sort((p, q) => p[1] - q[1]);   // 북쪽부터 그려서 남쪽 기둥이 앞에 오게
    for (const sp of mid) icon(spikeIcon(sp[2], sp[4]), sp[0], sp[1], { st: 207, y: sp[3], flag: (sp[2] << 4) | (sp[4] ? 1 : 0), label: `Hauteur du pilier d’obsidienne ${sp[3]}${sp[4] ? " · en cage" : ""}` });
    icon(mapState.show.has(208) ? ICONS.ep : ICONS.epc, 0, 0, { st: 207, y: E.portalY, flag: 2 << 12, label: "Portail de sortie (0, 0)" });
    icon(ICONS.op, 100, 0, { st: 207, y: 48, flag: 3 << 12, label: "Plateforme d’obsidienne (100, 0)" });
  }
}
function cityTxt(hit) {
  if (hit.st !== 21 && hit.st !== 121) return "";
  const c = (hit.flag >>> 24) & 3, n = (hit.flag >>> 26) * 4;
  return inf([["size", ["Petite cité d’un bâtiment", "Cité moyenne (quelques ponts)", "Grande cité (plusieurs tours)", "Très grande cité"][c]], ["piece", ivN("acnt", n)]]);
}
function shipTxt(hit) {
  if (hit.st !== 121 || !hit.flag) return "";
  const dz = (hit.flag & 511) - 256, dx = ((hit.flag >> 9) & 511) - 256, by = hit.y + ((hit.flag >> 18) & 63) * 2 - 8;
  return `${inf([["ship", `X ${hit.x + dx}\u00a0 Y environ ${by}~${by + 23}\u00a0 Z ${hit.z + dz}`]])}<br><span class="d">Les élytres sont accrochées dans un cadre au mur de la salle au trésor, à l’arrière du navire. La hauteur est approximative, à 1–3 blocs près.</span>`;
}
/* ---------- 즐겨찾기·이동·차원문 연결 ---------- */
const DIMN = { 0: "Surface", "-1": "Nether", 1: "L'End" };
function bmLoad() { try { const a = JSON.parse(localStorage.getItem("bm:" + mapState.seed) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function bmSave(a) { try { localStorage.setItem("bm:" + mapState.seed, JSON.stringify(a)); } catch (e) {} renderBm(); scheduleDraw(); }
function goTo(x, z, d, name, bmi) {   // bmi: 저장한 곳 번호 → 이름 고치는 작은 창
  if (typeof linkHold === "function") linkHold();   // 게임 연동 따라가기를 잠시 멈춤
  if (d !== undefined && d !== mapState.dim) setDim(d);
  x = clampXZ(x); z = clampXZ(z);
  mapState.cx = x; mapState.cz = z; mapState.bpp = Math.min(mapState.bpp, 2); v3.jump = true; closePop(); scheduleDraw();
  if (!v3.caveOn) { const v = viewRect(); if (bmi !== undefined) openMemoPop(bmi, v.W / 2, v.H / 2); else openPointPop(x, z, v.W / 2, v.H / 2, name); }   // 이동한 곳(지도 가운데)의 좌표 창
}
function linkTxt(x, z) {   // 오버월드 ↔ 네더 같은 자리 (차원문 연결 기준)
  if (mapState.dim === 0) return inf([["nether", `X ${Math.floor(x / 8)}\u00a0 Z ${Math.floor(z / 8)}`]]);
  if (mapState.dim === -1) return inf([["over", `X ${x * 8}\u00a0 Z ${z * 8}`]]);
  return "";
}
function renderBm() {
  const el = $("bmList"); if (!el) return; const a = bmLoad();
  if (!a.length) { el.innerHTML = '<span class="hint">Aucun lieu enregistré pour l’instant.</span>'; return; }
  el.innerHTML = a.map((b, i) => `<div class="bmi" data-i="${i}" title="Cliquer pour y aller · renommer"><span class="n">★ ${b.n.replace(/[<&]/g, c => c === "<" ? "&lt;" : "&amp;")}</span><span class="c">${DIMN[b.d]} ${b.x}, ${b.z}</span><button type="button" class="mini" data-go="${i}">Aller</button><button type="button" class="mini" data-del="${i}" aria-label="Supprimer">×</button></div>`).join("");
}
$("bmList").addEventListener("click", (e) => {
  const g = e.target.closest("[data-go]"), dl = e.target.closest("[data-del]"), a = bmLoad();
  if (dl) { a.splice(+dl.dataset.del, 1); bmSave(a); return; }
  const row = g || e.target.closest(".bmi");   // 줄 아무 데나 왼쪽 클릭 = 그곳으로 가서 이름 고치는 작은 창
  if (row) { const i = +(row.dataset.go ?? row.dataset.i), b = a[i]; if (b) goTo(b.x, b.z, b.d, b.n, i); }
});
$("goBtn").addEventListener("click", () => { const x = clampXZ(Math.round(+$("goX").value)), z = clampXZ(Math.round(+$("goZ").value)); if (!Number.isFinite(x) || !Number.isFinite(z) || $("goX").value === "" || $("goZ").value === "") return; goRecentAdd(x, z); goTo(x, z); });
/* 이동: 최근 좌표 기억 (최근 6개, 마지막 좌표는 칸에 미리 채움) */
function goRecentLoad() { try { const a = JSON.parse(localStorage.getItem("goRecent") || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function goRecentAdd(x, z) { const a = goRecentLoad().filter(p => p[0] !== x || p[1] !== z); a.unshift([x, z]); try { localStorage.setItem("goRecent", JSON.stringify(a.slice(0, 6))); } catch (e) {} goRecentRender(); }
function goRecentRender() {
  const a = goRecentLoad(), el = $("goRecent"); if (!el) return;
  el.innerHTML = a.length ? '<span class="hint">Récents</span>' + a.map(([x, z]) => `<button type="button" class="gochip" data-x="${x}" data-z="${z}">${x}, ${z}</button>`).join("") : "";
}
$("goRecent").addEventListener("click", e => { const b = e.target.closest(".gochip"); if (!b) return; const x = +b.dataset.x, z = +b.dataset.z; $("goX").value = x; $("goZ").value = z; goRecentAdd(x, z); goTo(x, z); });
{ const a = goRecentLoad(); if (a.length) { $("goX").value = a[0][0]; $("goZ").value = a[0][1]; } goRecentRender(); }
/* 이동 칸: 1씩 올리고 내리는 화살표·휠·위아래 키 없앰 */
for (const id of ["goX", "goZ"]) { const el = $(id);
  el.addEventListener("wheel", e => { if (document.activeElement === el) e.preventDefault(); }, { passive: false });
  el.addEventListener("keydown", e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") e.preventDefault(); }); }
for (const id of ["goX", "goZ"]) $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") $("goBtn").click(); });
function bmRowHtml(name) { return `<div class="bmrow"><input class="bmn inp" type="text" maxlength="30" placeholder="Nom" value="${name.replace(/"/g, "")}"><button type="button" class="bma">★ Enregistrer</button></div>`; }
function wireBm(pop, x, z) {
  const btn = pop.querySelector(".bma"); if (!btn) return;
  btn.onclick = () => { const n = pop.querySelector(".bmn").value.trim() || `${x}, ${z}`; const a = bmLoad(); a.push({ n, d: mapState.dim, x, z }); bmSave(a); btn.textContent = "Enregistrée"; btn.disabled = true; };
}
/* 정보 창을 연 아이콘: 아이콘 모양을 따라 도는 흰 테두리를 차원 메인 색 테두리로 바꿔 그림 (조금 키워서) */
const SEL_COL = "#ffd23f";   // 정보 창을 연 아이콘 테두리 (노랑)
function drawBigIcon(h, col) {   // 아이콘을 조금 키우고 모양을 따라 col 색 테두리
  if (!h || !h.img) return;
  const S = Math.round(Math.max(h.r * 2, 14) * 1.35 * (h.img._wide || 1)), H = Math.round(S * h.img.height / h.img.width), x = Math.round(h.px - S / 2), y = Math.round(h.tall ? h.py - H : h.py - H / 2);
  const W = h.img._wh || (h.img._wh = {}), key = col + S; let sil = W[key];
  if (!sil) { sil = document.createElement("canvas"); sil.width = S; sil.height = H; const g = sil.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(h.img, 0, 0, S, H); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, S, H); W[key] = sil; }
  bctx.save(); bctx.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, -2], [-2, 2], [2, 2]]) bctx.drawImage(sil, x + dx, y + dy);
  bctx.drawImage(sil, x, y);   // 원래 반투명 흰 테두리 자리도 같은 색으로
  if (h.img._core) { const u = S / h.img.width; bctx.drawImage(h.img._core, x + u, y + u, S - 2 * u, H - 2 * u); } else bctx.drawImage(h.img, x, y, S, H);
  bctx.restore();
}
function drawSelRing() {   // 정보 창을 연 아이콘: 마우스를 올렸을 때처럼 키운 채로, 테두리만 노랑
  const h = popHit; if (!h || h.st < 0 || !mapState.hits) return;
  drawBigIcon(mapState.hits.find(o => o.st === h.st && o.x === h.x && o.z === h.z), SEL_COL);
}
/* ---------- 게임 연동: 자바 Fabric 모드가 이 컴퓨터(127.0.0.1:25599)에서 플레이어 위치를 알려 줌 ---------- */
// 게임 틱과 같은 0.05초(1초에 20번)마다 위치를 받아 오고, 사이는 화면 주사율(보통 60번/초)로 부드럽게 이어 그림
const LINK_URL = "http://127.0.0.1:25599/state";
const LINK_DIM = { "minecraft:overworld": 0, "minecraft:the_nether": -1, "minecraft:the_end": 1 };
const link = { on: false, p: null, t: null, timer: 0, fail: 0, busy: false, raf: 0, last: 0 };
function linkMsg(h) { $("linkMsg").innerHTML = h; }
function linkState(v) { $("linkFolLab").dataset.s = v; }   // 상태 점: wait 연결 중, ok 연결됨, err 안 됨
function linkSet(on) {
  link.on = on; link.p = null; link.t = null; link.a = null; try { localStorage.setItem("gameLink", on ? "1" : "0"); } catch (e) {} link.fail = 0; clearTimeout(link.timer); cancelAnimationFrame(link.raf);
  $("linkBtn").setAttribute("aria-pressed", on ? "true" : "false"); $("linkFolLab").hidden = !on;
  if (on) { linkState("wait"); linkMsg("Connexion…"); linkPoll(); link.last = performance.now(); link.raf = requestAnimationFrame(linkFrame); } else { linkMsg(""); scheduleDraw(); }
}
// 게임 연동은 자바 모드만 있어서 베드락을 고르면 버튼을 숨기고 잠시 끔 (켜 둔 설정은 기억했다가 자바로 돌아오면 다시 켬)
const IS_PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // 휴대폰·태블릿에서는 자바판 게임을 켤 수 없어 연동을 쓸 수 없음 (창을 줄인 PC는 그대로)
function linkEdUI() {
  const hide = !!ED || IS_PHONE; $("linkBtn").hidden = hide; $("linkTip").hidden = hide; if (hide) $("linkFolLab").hidden = true;
  let want = false; try { want = localStorage.getItem("gameLink") === "1"; } catch (e) {}
  if (hide && link.on) { linkSet(false); try { localStorage.setItem("gameLink", "1"); } catch (e) {} }
  else if (!hide && !link.on && want) linkSet(true);
}
function linkFrame(now) {   // 직전 위치(a) → 최신 위치(t)를 받는 간격(0.05초) 동안 일정한 속도로 이어 그림 (게임의 엔티티 보간과 같은 방식)
  if (!link.on) return;
  const dt = Math.min(100, now - (link.lf || now)); link.lf = now;
  const t = link.t;
  if (t) {
    const a = link.a || t, span = Math.max(20, t.at - (a.at || t.at) || 50), f = Math.min(1, (now - t.at) / span);
    const jump = a.d !== t.d || Math.hypot(t.x - a.x, t.z - a.z) > 64;   // 차원 바뀜, 순간이동: 바로 그 자리로
    const dy = ((t.yaw - a.yaw) % 360 + 540) % 360 - 180;   // 짧은 쪽으로 돌기
    const old = link.p, p = link.p = jump ? { ...t } : { x: a.x + (t.x - a.x) * f, z: a.z + (t.z - a.z) * f, y: t.y, yaw: a.yaw + dy * f, d: t.d };
    let changed = !old || old.x !== p.x || old.z !== p.z || old.yaw !== p.yaw || old.d !== p.d;
    // 따라가기: 지도를 만지는 동안과 그 뒤 4초는 멈추고, 다시 부드럽게 내 위치로 돌아옴 (내비게이션처럼)
    if (p.d !== link.lastPD) { link.manual = null; link.lastPD = p.d; }   // 내가 다른 차원으로 가면 직접 고른 차원은 풀고 다시 따라감
    if ($("linkFol").checked && p.d !== null && mapState.loaded && now >= (link.hold || 0) && link.manual == null) {
      if (p.d !== mapState.dim) setDim(p.d);
      const dx = p.x - mapState.cx, dz = p.z - mapState.cz, px = Math.hypot(dx, dz) / mapState.bpp;
      if (px > 0.01) {
        if (px < 40) { mapState.cx = p.x; mapState.cz = p.z; }
        else { const k = 1 - Math.exp(-dt / 110); mapState.cx += dx * k; mapState.cz += dz * k; }
        link.moved = true; changed = true;
      }
    }
    if (changed) scheduleDraw();
  }
  link.raf = requestAnimationFrame(linkFrame);
}
function linkHold() { if (link.on) link.hold = performance.now() + 4000; }
{ const stg = $("stage"), o = { capture: true, passive: true };
  for (const ty of ["pointerdown", "wheel", "touchstart", "keydown"]) stg.addEventListener(ty, linkHold, o);
  stg.addEventListener("pointermove", e => { if (e.buttons) linkHold(); }, o);
  $("goBtn").addEventListener("click", linkHold, o); }
async function linkPoll() {
  if (!link.on || link.busy) return;
  link.busy = true; let wait = 50;
  try {
    const r = await fetch(LINK_URL, { cache: "no-store", targetAddressSpace: "loopback" });
    if (!r.ok) throw new Error(r.status);
    const s = await r.json(); link.fail = 0; linkState("ok");
    if (!link.on) return;
    if (!s.inGame) { link.p = link.t = link.a = null; linkMsg("Connecté · Entrez dans un monde dans le jeu pour voir votre position"); scheduleDraw(); }
    else {
      const d = LINK_DIM[s.dim];
      const nt = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, d: d === undefined ? null : d, at: performance.now() };
      link.a = link.p ? { ...link.p, at: link.t ? link.t.at : nt.at } : nt; link.t = nt;
      link.other = !!(s.seed && s.seed !== mapState.seed);   // 게임과 지도의 시드가 다르면 길을 남기지 않음
      if (!link.other) trailAdd(nt);
      let h = `Connecté · X ${Math.floor(s.x)}\u00a0 Y ${Math.floor(s.y)}\u00a0 Z ${Math.floor(s.z)}` + (d === undefined ? ` · ${String(s.dim).replace(/[<>&"]/g, "")}` : "");
      if (s.seed && mapState.seed && s.seed !== mapState.seed) h += ` · <button type="button" class="mini" id="linkSeed">Ouvrir la graine du jeu</button>`;
      if (typeof ED !== "undefined" && ED) h += " · Une version Bedrock est sélectionnée";
      if ($("linkMsg").innerHTML !== h) { linkMsg(h); const b = $("linkSeed"); if (b) b.onclick = () => { $("mapSeed").value = s.seed; openMapSeed(s.seed); }; }
    }
  } catch (e) {
    link.fail++; wait = 2000;
    if (link.on) linkState("err");
    if (link.on) linkMsg("Impossible de joindre le jeu. Lancez Minecraft avec le mod Seed Map Link installé" + (link.fail > 1 ? ` (essai ${link.fail})` : ""));
    if (link.p || link.t) { link.p = link.t = null; scheduleDraw(); }
  } finally {
    link.busy = false;
    if (link.on) link.timer = setTimeout(linkPoll, wait);
  }
}
$("linkBtn").addEventListener("click", () => linkSet(!link.on));
// 연동 중에 차원 버튼으로 내가 없는 차원을 고르면, 그 차원을 계속 보여 줌 (내 차원을 다시 고르거나 내가 차원을 옮기면 다시 따라감)
document.querySelectorAll("#dimSeg button").forEach(b => b.addEventListener("click", () => { if (!link.on) return; const d = +b.dataset.dim; const pd = link.p ? link.p.d : null; link.manual = pd !== null && d !== pd ? d : null; }));
/* 지나온 길: 시드마다 차원별로 [x, z] 점을 모음 (null = 끊김: 순간이동·차원 이동) */
const trail = { seed: "", d: { 0: [], "-1": [], 1: [] }, saveT: 0 };
function trailLoad() {
  if (trail.seed === mapState.seed) return;
  if (trail.saveT) trailWrite();   // 저장을 기다리던 길을 먼저 저장
  trail.seed = mapState.seed; trail.d = { 0: [], "-1": [], 1: [] };
  try { const o = JSON.parse(localStorage.getItem("trail:" + mapState.seed) || "null"); if (o) for (const k of [0, -1, 1]) if (Array.isArray(o[k])) trail.d[k] = o[k]; } catch (e) {}
}
function trailWrite() { clearTimeout(trail.saveT); trail.saveT = 0; try { localStorage.setItem("trail:" + trail.seed, JSON.stringify(trail.d)); } catch (e) {} }
function trailSave() { clearTimeout(trail.saveT); trail.saveT = setTimeout(trailWrite, 3000); }
function trailAdd(q) {
  if (q.d === null || !mapState.seed) return; trailLoad();
  const a = trail.d[q.d]; let last = null; for (let i = a.length - 1; i >= 0 && i >= a.length - 1; i--) last = a[i];
  const x = Math.round(q.x * 10) / 10, z = Math.round(q.z * 10) / 10;
  if (last && Math.hypot(x - last[0], z - last[1]) < 1.5) return;   // 1.5칸 넘게 움직였을 때만
  if (last && Math.hypot(x - last[0], z - last[1]) > 64) a.push(null);   // 순간이동: 선을 끊음
  if (link.lastD !== undefined && link.lastD !== q.d && a.length && a[a.length - 1] !== null) a.push(null);
  link.lastD = q.d;
  a.push([x, z]); if (a.length > 20000) a.splice(0, a.length - 20000);
  trailSave();
}
function drawTrail(at, p) {
  if (!$("linkTrail").checked) return; trailLoad();
  const a = trail.d[mapState.dim]; if (!a || !a.length) return;
  bctx.save(); bctx.lineJoin = "round"; bctx.lineCap = "round";
  const path = () => { bctx.beginPath(); let pen = false;
    for (const q of a) { if (!q) { pen = false; continue; } const [px, py] = at(q[0], q[1]); if (px < -9e4) { pen = false; continue; } if (pen) bctx.lineTo(px, py); else { bctx.moveTo(px, py); pen = true; } }
    if (pen && p && p.d === mapState.dim) bctx.lineTo(...at(p.x, p.z)); };
  path(); bctx.lineWidth = 5; bctx.strokeStyle = "rgba(12,16,14,.55)"; bctx.stroke();
  path(); bctx.lineWidth = 2.5; bctx.strokeStyle = "rgba(255,138,128,.95)"; bctx.stroke();
  bctx.restore();
}
$("linkTrail").addEventListener("change", scheduleDraw);
$("linkTrailClr").addEventListener("click", () => { trailLoad(); trail.d[mapState.dim] = []; trailSave(); scheduleDraw(); });
$("linkSave").addEventListener("click", () => {
  const p = link.t; if (!p || p.d === null || !mapState.loaded) return;
  const x = Math.floor(p.x), z = Math.floor(p.z), a = bmLoad();
  a.push({ n: `Ma position Y ${Math.floor(p.y)}`, d: p.d, x, z }); bmSave(a);
  if (p.d !== mapState.dim) setDim(p.d);
  if (!v3.caveOn) openMemoPop(a.length - 1, ...toScr(x, z));   // 바로 이름을 고칠 수 있게
});
function drawLink(v, b, at) {
  if (link.on) drawTrail(at, link.other ? null : link.p);
  const p = link.p; if (!link.on || !p || p.d === null) return;
  let x = p.x, z = p.z, ghost = false;
  if (p.d !== mapState.dim) {
    if (p.d === 0 && mapState.dim === -1) { x /= 8; z /= 8; ghost = true; }
    else if (p.d === -1 && mapState.dim === 0) { x *= 8; z *= 8; ghost = true; }
    else return;
  }
  const [px, py] = at(x, z); if (px < -30 || py < -30 || px > v.W + 30 || py > v.H + 30) return;
  // 마인크래프트 방향: 0 = 남(+Z), 90 = 서(-X), 180 = 북, 270 = 동
  const yr = p.yaw * Math.PI / 180, ang = Math.atan2(Math.cos(yr), -Math.sin(yr)) + (tilted() ? v3.yaw : 0);
  bctx.save(); bctx.globalAlpha = ghost ? 0.55 : 1; bctx.translate(px, py); bctx.rotate(ang);
  bctx.beginPath(); bctx.moveTo(14, 0); bctx.lineTo(-9, -9); bctx.lineTo(-4, 0); bctx.lineTo(-9, 9); bctx.closePath();
  bctx.lineJoin = "round"; bctx.lineWidth = 4; bctx.strokeStyle = "rgba(12,16,14,.85)"; bctx.stroke();
  bctx.fillStyle = "#ff5a4e"; bctx.fill(); bctx.lineWidth = 1.5; bctx.strokeStyle = "#ffffff"; bctx.stroke();
  bctx.restore();
}
function drawBm(v, b, at) {
  const a = bmLoad(); mapState.memoHits = []; if (!a.length) return;
  bctx.save();
  for (const [mi, m] of a.entries()) {
    let x = m.x, z = m.z, ghost = false;
    if (m.d !== mapState.dim) {
      if (m.d === 0 && mapState.dim === -1) { x = Math.floor(m.x / 8); z = Math.floor(m.z / 8); ghost = true; }
      else if (m.d === -1 && mapState.dim === 0) { x = m.x * 8; z = m.z * 8; ghost = true; }
      else continue;
    }
    const [px, py] = at(x, z); if (px < -40 || py < -20 || px > v.W + 200 || py > v.H + 20) continue;
    bctx.globalAlpha = ghost ? 0.65 : 1;
    const ring = ghost ? null : popHit && popHit.st === -2 && popHit.mi === mi ? SEL_COL : mapState.memoHov === mi ? "#ffffff" : null;
    const mw = drawMemo(bctx, px, py, m.n + (ghost ? ` (${DIMN[m.d]})` : ""), ring);
    if (!ghost) mapState.memoHits.push({ x0: px - mw / 2 - 4, x1: px + mw / 2 + 4, y0: py - 16, y1: py + 24, i: mi, px, py });
  }
  bctx.restore();
}
/* 저장한 곳 메모지를 누르면: 이름 고치기 · 좌표 복사 · 지우기 */
function openPickPop(list, px, py) {   // 붙어 있는 아이콘 중 하나 고르기 (모바일)
  const pop = $("pop"); popHit = null; pop.classList.add("small");
  pop.innerHTML = `<button type="button" class="x" aria-label="Fermer">×</button>
    <div class="hd">Choisir une structure</div>
    <div class="picklist">${list.slice(0, 12).map((h, i) => `<button type="button" class="pickb" data-i="${i}">${iconTag(h.st, 16)}<span class="pn">${SNAME[h.st] || ""}</span><span class="d pc">${h.x}, ${h.z}</span></button>`).join("")}</div>`;
  pop.querySelector(".x").onclick = closePop;
  pop.querySelectorAll(".pickb").forEach(b => b.onclick = () => openPop(list[+b.dataset.i], px, py));
  pop.style.display = "block"; placePop(pop, px, py);
}
function openMemoPop(i, px, py) {
  const a = bmLoad(), m = a[i]; if (!m) return;
  const pop = $("pop"); popHit = { st: -2, mi: i }; scheduleDraw();
  pop.classList.add("small");
  pop.innerHTML = `<button type="button" class="x" aria-label="Fermer">×</button>
    <div class="hd">★ Lieu enregistré${m.d !== 0 ? ` · ${DIMN[m.d]}` : ""}</div>
    <div class="co">${coordBtn([`X ${m.x}`, `Z ${m.z}`], `${m.x} ${m.z}`)}</div>
    <div class="bmrow"><input class="bmn inp" type="text" maxlength="30" value="${String(m.n).replace(/"/g, "&quot;")}" aria-label="Nom"><button type="button" class="bmsave">Renommer</button><button type="button" class="bmdel" aria-label="Effacer" title="Effacer"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.2a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.2M7 7v4.5M9 7v4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>`;
  pop.querySelector(".x").onclick = closePop;
  const inp = pop.querySelector(".bmn"), save = () => { const b = bmLoad(); if (!b[i]) return; const v = inp.value.trim(); if (!v) return; b[i].n = v; bmSave(b); closePop(); };
  pop.querySelector(".bmsave").onclick = save; inp.addEventListener("keydown", e => { if (e.key === "Enter") save(); });
  wireCoord(pop);
  pop.querySelector(".bmdel").onclick = () => { const b = bmLoad(); b.splice(i, 1); bmSave(b); closePop(); };
  placePop(pop, px, py);
}
function openPointPop(wx, wz, px, py, name) {
  const pop = $("pop"); popHit = { st: -1 }; pop.classList.remove("small");
  mapState.pin = { x: wx, z: wz, d: mapState.dim, t: performance.now() }; scheduleDraw();
  const nm = name ? String(name).replace(/[<&]/g, c => c === "<" ? "&lt;" : "&amp;") : "";
  pop.innerHTML = `<button type="button" class="x" aria-label="Fermer">×</button>
    <div class="hd">${nm ? "★ " + nm : DIMN[mapState.dim] + " point"}</div>
    <div class="co">${coordBtn([`X ${wx}`, `Z ${wz}`], `${wx} ${wz}`)}${linkTxt(wx, wz)}</div>${name ? "" : bmRowHtml("")}`;
  pop.querySelector(".x").onclick = closePop; wireBm(pop, wx, wz); wireCoord(pop);
  placePop(pop, px, py);
}
/* 정확도 배지와 "실제 월드와 일치했어요" 같은 설명은 제목줄 ? 뒤로: 누르거나(PC는 마우스를 올리면) 창 크기는 그대로 두고 내용만 설명으로 바꿔 보여 줌 */
function foldNotes(pop) {
  infoTidy(pop);
  const co = pop.querySelector(".co"); if (!co) return;
  const els = [...co.querySelectorAll(".conf, span.d")].filter(el => !el.classList.contains("ynote") && !el.classList.contains("keep") && !el.closest(".coord"));
  if (!els.length) return;
  const box = document.createElement("div"); box.className = "pnotes"; box.hidden = true;
  for (const el of els) {
    let p = el.previousSibling; while (p && p.nodeType === 3 && !p.textContent.trim()) p = p.previousSibling;
    if (p && p.nodeName === "BR") p.remove();
    const blk = document.createElement("div"); blk.className = el.classList.contains("conf") ? "nconf" : "nline"; blk.appendChild(el); box.appendChild(blk);
  }
  const hd = pop.querySelector(".hd"), body = document.createElement("div"); body.className = "pbody";
  while (hd.nextSibling) body.appendChild(hd.nextSibling);
  pop.append(body, box);
  const q = document.createElement("button");
  q.type = "button"; q.className = "qbtn"; q.textContent = "?"; q.title = "Voir précision et notes"; q.setAttribute("aria-expanded", "false");
  let pinned = false;
  const show = on => { if (on) { box.style.top = body.offsetTop + "px"; box.style.height = body.offsetHeight + "px"; } box.hidden = !on; body.style.visibility = on ? "hidden" : ""; q.classList.toggle("on", on); q.setAttribute("aria-expanded", String(on)); };
  q.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !pinned) show(true); });
  q.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !pinned) show(false); });
  q.onclick = e => { e.stopPropagation(); pinned = !pinned; show(pinned); };
  hd.appendChild(q);
}
/* 좌표 한 줄: 누르면 복사 */
let coordTp = false; try { coordTp = localStorage.getItem("coordTp") === "1"; } catch (e) {}   // 좌표 칸을 /tp 명령어로 보여 줄지 (모든 창이 같이 쓰고 기억)
function tpCmd(t) { const a = t.split(" "); return "/tp " + (a.length === 2 ? [a[0], "~", a[1]] : a).join(" "); }   // X Z만 있으면 높이는 지금 높이 그대로
function coordBtn(parts, copyTxt) { return `<span class="cobox${coordTp ? " tp" : ""}"><button type="button" class="coord" data-copy="${copyTxt}" title="Cliquez pour copier"><span class="cxyz">${parts.map(p => `<span>${p}</span>`).join("")}</span><span class="ctp">${tpCmd(copyTxt)}</span><span class="cpi" aria-hidden="true">⧉</span></button><button type="button" class="tpb" aria-pressed="${coordTp}" title="Basculer entre coordonnées et commande /tp" aria-label="Basculer entre coordonnées et commande /tp"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13.3 7A5.4 5.4 0 0 0 3.7 4.7L2.5 6M2.5 2.9V6h3.1M2.7 9a5.4 5.4 0 0 0 9.6 2.3L13.5 10M13.5 13.1V10h-3.1"/></svg></button></span>`; }
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    try { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e2) { return false; } }
}
function wireCoord(pop) {
  for (const b of pop.querySelectorAll(".coord")) b.onclick = async () => { const txt = coordTp ? tpCmd(b.dataset.copy) : b.dataset.copy, ok = await copyText(txt); b.classList.add(ok ? "ok" : "fail"); const old = b.dataset.lbl || (b.dataset.lbl = b.innerHTML); b.innerHTML = ok ? "Copié ✓" : txt; setTimeout(() => { b.classList.remove("ok", "fail"); b.innerHTML = old; }, 1200); };
  for (const b of pop.querySelectorAll(".tpb")) b.onclick = () => { coordTp = !coordTp; try { localStorage.setItem("coordTp", coordTp ? "1" : "0"); } catch (e) {}
    for (const c of pop.querySelectorAll(".cobox")) { c.classList.toggle("tp", coordTp); c.querySelector(".tpb").setAttribute("aria-pressed", String(coordTp)); } };
}
/* 정보 창 위치: 위쪽(제목줄)을 끌어 옮기면 그 자리를 기억 (지도 크기 비율로). 제목줄을 두 번 누르면 기본 위치로 */
let POPPOS = null; try { POPPOS = JSON.parse(localStorage.getItem("popPos") || "null"); } catch (e) {}
function placePop(pop, px, py) {
  pop.style.display = "block";
  const W = big.clientWidth, H = big.clientHeight, pw = pop.offsetWidth, ph = pop.offsetHeight, G = 20;
  let lx, ly;
  if (POPPOS) { lx = POPPOS.x * W; ly = POPPOS.y * H; }
  else { lx = 12; ly = 12; }   // 기본: 지도 왼쪽 위에 조금 띄워서 (확대·이동해도 그 자리)
  lx = Math.max(6, Math.min(W - pw - 6, lx)); ly = Math.max(6, Math.min(H - ph - 6, ly));
  pop.style.left = lx + "px"; pop.style.top = ly + "px";
}
(() => {
  const pop = $("pop"); let d = null;
  pop.addEventListener("pointerdown", e => {
    const hd = e.target.closest(".hd"); if (!hd || e.target.closest("button,input,a,label")) return;
    d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: pop.offsetLeft, ly: pop.offsetTop, moved: false };
    hd.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
  });
  pop.addEventListener("pointermove", e => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy; if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    const W = big.clientWidth, H = big.clientHeight;
    pop.style.left = Math.max(6, Math.min(W - pop.offsetWidth - 6, d.lx + dx)) + "px"; pop.style.top = Math.max(6, Math.min(H - pop.offsetHeight - 6, d.ly + dy)) + "px";
    pop.classList.add("moving");
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return; pop.classList.remove("moving");
    if (d.moved) { POPPOS = { x: pop.offsetLeft / big.clientWidth, y: pop.offsetTop / big.clientHeight }; try { localStorage.setItem("popPos", JSON.stringify(POPPOS)); } catch (er) {} }
    d = null;
  };
  pop.addEventListener("pointerup", end); pop.addEventListener("pointercancel", end);
  pop.addEventListener("dblclick", e => { if (!e.target.closest(".hd")) return; POPPOS = null; try { localStorage.removeItem("popPos"); } catch (er) {} if (popHit && popHit.st >= 0) { const m = (mapState.hits || []).find(o => o.st === popHit.st && o.x === popHit.x && o.z === popHit.z); if (m) placePop(pop, m.px, m.py); } });
})();
const LOOT_KO = {
abandoned_camp_map:"Carte de camp abandonné",activator_rail:"Rails déclencheurs",ancient_debris:"Débris antiques",apple:"Pomme",arrow:"Flèche",bamboo:"Bambou",beetroot_seeds:"Graines de betterave",bell:"Cloche",bone:"Os",bone_block:"Bloc d'os",book:"Livre",bow:"Arc",bowl:"Bol",bread:"Pain",bucket:"Seau",bundle:"Sac",buried_ancient_city_map:"Carte d'ancienne cité souterraine",buried_mineshaft_map:"Carte de puits de mine souterrain",buried_trial_chambers_map:"Carte de chambres des épreuves souterraines",carrot:"Carotte",chain:"Chaîne",chest:"Coffre",clock:"Montre",coal:"Charbon",coast_armor_trim_smithing_template:"Ornement des littoraux",cobweb:"Toile d'araignée",compass:"Boussole",cooked_cod:"Morue cuite",cooked_porkchop:"Côtelette de porc cuite",cooked_salmon:"Saumon cuit",copper_axe:"Hache en cuivre",copper_boots:"Bottes en cuivre",copper_chestplate:"Plastron en cuivre",copper_horse_armor:"Armure en cuivre pour cheval",copper_ingot:"Lingot de cuivre",copper_leggings:"Jambières en cuivre",copper_nautilus_armor:"Armure en cuivre pour nautile",copper_spear:"Lance en cuivre",copper_sword:"Épée en cuivre",crossbow:"Arbalète",crying_obsidian:"Obsidienne pleureuse",dark_oak_log:"Bûche de chêne noir",desert_pyramid_map:"Carte de pyramide du désert",detector_rail:"Rails détecteurs",diamond:"Diamant",diamond_boots:"Bottes en diamant",diamond_chestplate:"Plastron en diamant",diamond_helmet:"Casque en diamant",diamond_horse_armor:"Armure en diamant pour cheval",diamond_leggings:"Jambières en diamant",diamond_nautilus_armor:"Armure en diamant pour nautile",diamond_pickaxe:"Pioche en diamant",diamond_shovel:"Pelle en diamant",diamond_spear:"Lance en diamant",diamond_sword:"Épée en diamant",dune_armor_trim_smithing_template:"Ornement des dunes",emerald:"Émeraude",enchanted_golden_apple:"Pomme dorée enchantée",ender_pearl:"Perle de l'Ender",experience_bottle:"Fiole d'expérience",eye_armor_trim_smithing_template:"Ornement de l'oeil",feather:"Plume",fire_charge:"Charge de feu",fishing_rod:"Canne à pêche",flint:"Silex",flint_and_steel:"Briquet",gilded_blackstone:"Roche noire dorée",glass_bottle:"Fiole",glistering_melon_slice:"Tranche de pastèque scintillante",glow_berries:"Baies lumineuses",goat_horn:"Corne de chèvre",gold_block:"Bloc d'or",gold_ingot:"Lingot d'or",gold_nugget:"Pépite d'or",golden_apple:"Pomme dorée",golden_axe:"Hache en or",golden_boots:"Bottes en or",golden_carrot:"Carotte dorée",golden_chestplate:"Plastron en or",golden_helmet:"Casque en or",golden_hoe:"Houe en or",golden_horse_armor:"Armure en or pour cheval",golden_leggings:"Jambières en or",golden_nautilus_armor:"Armure en or pour nautile",golden_pickaxe:"Pioche en or",golden_shovel:"Pelle en or",golden_sword:"Épée en or",gunpowder:"Poudre à canon",heart_of_the_sea:"Coeur de la mer",iron_axe:"Hache en fer",iron_block:"Bloc de fer",iron_boots:"Bottes en fer",iron_chain:"Chaîne en fer",iron_chestplate:"Plastron en fer",iron_helmet:"Casque en fer",iron_horse_armor:"Armure en fer pour cheval",iron_ingot:"Lingot de fer",iron_leggings:"Jambières en fer",iron_nautilus_armor:"Armure en fer pour nautile",iron_nugget:"Pépite de fer",iron_pickaxe:"Pioche en fer",iron_shovel:"Pelle en fer",iron_spear:"Lance en fer",iron_sword:"Épée en fer",jungle_pyramid_map:"Carte de pyramide de la jungle",lapis_lazuli:"Lapis-lazuli",lead:"Laisse",leather:"Cuir",leather_boots:"Bottes en cuir",leather_chestplate:"Tunique en cuir",leather_helmet:"Chapeau en cuir",leather_leggings:"Pantalon en cuir",light_weighted_pressure_plate:"Plaque de pression pondérée légère",lodestone:"Magnétite",magma_cream:"Crème de magma",map:"Carte vierge",melon_seeds:"Graines de pastèque",moss_block:"Bloc de mousse",music_disc_bounce:"Disque de musique (Bounce)",music_disc_otherside:"Disque de musique (otherside)",music_disc_pigstep:"Disque de musique (Pigstep)",name_tag:"Étiquette",nether_wart:"Verrues du Nether",netherite_scrap:"Fragments de netherite",netherite_upgrade_smithing_template:"Amélioration en netherite",obsidian:"Obsidienne",paper:"Papier",piglin_banner_pattern:"Motif de bannière (Groin)",poisonous_potato:"Pomme de terre empoisonnée",potato:"Pomme de terre",potion:"Potion",powered_rail:"Rails de propulsion",prismarine_crystals:"Cristaux de prismarine",pumpkin:"Citrouille",pumpkin_seeds:"Graines de citrouille",rabbit_hide:"Peau de lapin",rail:"Rails",redstone:"Poudre de redstone",rib_armor_trim_smithing_template:"Ornement des côtes",rotten_flesh:"Chair putréfiée",saddle:"Selle",sand:"Sable",sentry_armor_trim_smithing_template:"Ornement des sentinelles",shears:"Cisailles",snout_armor_trim_smithing_template:"Ornement des groins",spectral_arrow:"Flèche spectrale",spider_eye:"Oeil d'araignée",spire_armor_trim_smithing_template:"Ornement des tours",spyglass:"Longue-vue",stone_axe:"Hache en pierre",straw_bed:"Lit de paille",string:"Ficelle",suspicious_stew:"Soupe suspecte",tnt:"TNT",torch:"Torche",tripwire_hook:"Crochet",warm_ocean_ruins_map:"Carte de ruines océaniques chaudes",wheat:"Blé",white_candle:"Bougie blanche",white_cushion:"Coussin blanc",wild_armor_trim_smithing_template:"Ornement des jungles",wooden_axe:"Hache en bois",woodland_mansion_map:"Carte de manoir des bois",enchanted_book:"Livre enchanté",crimson_fungus:"Champignon carmin",crimson_nylium:"Nylium carmin",crimson_roots:"Racines carmin",glowstone:"Pierre lumineuse",netherite_ingot:"Lingot de netherite",quartz:"Quartz du Nether",soul_sand:"Sable des âmes",acacia_planks:"Planches d'acacia",acacia_sapling:"Pousse d'acacia",bamboo_hanging_sign:"Pancarte suspendue en bambou",bamboo_planks:"Planches de bambou",barrel:"Tonneau",beef:"Boeuf cru",beetroot_soup:"Soupe de betteraves",black_wool:"Laine noire",blue_ice:"Glace bleue",bolt_armor_trim_smithing_template:"Ornement des boulons",bone_meal:"Poudre d'os",brown_wool:"Laine marron",cactus:"Cactus",cake:"Gâteau",clay_ball:"Motte d'argile",cod:"Morue crue",dandelion:"Pissenlit",dead_bush:"Buisson mort",diamond_axe:"Hache en diamant",diamond_block:"Bloc de diamant",egg:"Oeuf",emerald_block:"Bloc d'émeraude",fern:"Fougère",flow_armor_trim_smithing_template:"Ornement des tourbillons",flow_banner_pattern:"Motif de bannière (Tourbillon)",flower_pot:"Pot de fleurs",furnace:"Fourneau",gray_wool:"Laine grise",green_dye:"Teinture verte",guster_banner_pattern:"Motif de bannière (Rafaleur)",heavy_core:"Noyau lourd",honey_bottle:"Fiole de miel",honeycomb:"Rayon de miel",large_fern:"Grande fougère",light_gray_wool:"Laine gris clair",lingering_potion:"Potion persistante",milk_bucket:"Seau de lait",music_disc_creator:"Disque de musique (Creator)",music_disc_creator_music_box:"Disque de musique (Creator (boîte à musique))",music_disc_precipice:"Disque de musique (Precipice)",mutton:"Mouton cru",oak_sapling:"Pousse de chêne",ominous_bottle:"Fiole funeste",poppy:"Coquelicot",porkchop:"Côtelette de porc crue",pumpkin_pie:"Tarte à la citrouille",salmon:"Saumon cru",scaffolding:"Échafaudage",shield:"Bouclier",short_grass:"Herbes courtes",smooth_stone:"Roche lisse",snow_block:"Bloc de neige",splash_potion:"Potion jetable",spruce_log:"Bûche de sapin",spruce_sapling:"Pousse de sapin",spruce_sign:"Pancarte en sapin",stick:"Bâton",stone:"Roche",stone_bricks:"Pierre taillée",stone_pickaxe:"Pioche en pierre",sweet_berries:"Baies sucrées",tall_grass:"Hautes herbes",tipped_arrow:"Flèche à effet",trial_key:"Clé des épreuves",trident:"Trident",tuff:"Tuf",water_bucket:"Seau d'eau",wheat_seeds:"Graines de blé",white_wool:"Laine blanche",wind_charge:"Charge de vent",yellow_dye:"Teinture jaune",amethyst_shard:"Éclat d'améthyste",baked_potato:"Pomme de terre cuite",candle:"Bougie",diamond_hoe:"Houe en diamant",disc_fragment_5:"Fragment de disque (5)",echo_shard:"Éclat d'écho",music_disc_13:"Disque de musique (13)",music_disc_cat:"Disque de musique (cat)",packed_ice:"Glace compactée",sculk:"Sculk",sculk_catalyst:"Catalyseur de sculk",sculk_sensor:"Capteur sculk",silence_armor_trim_smithing_template:"Ornement du silence",snowball:"Boule de neige",soul_torch:"Torche des âmes",ward_armor_trim_smithing_template:"Ornement des abîmes",golden_spear:"Lance en or",netherite_spear:"Lance en netherite"};
// 게임 한국어판 공식 이름 (KO는 빌드할 때 언어 파일에서 넣음). 없으면 예전 이름표
function koItem(id) {
  const K = typeof KO !== "undefined" ? KO : null;
  if (K) {
    const t = /^(.*)_armor_trim_smithing_template$/.exec(id);
    if (t && K.i[id]) return `${K.i[id]} (${K.t[t[1]] || t[1]})`;
    if (id === "netherite_upgrade_smithing_template" && K.i[id]) return `${K.i[id]} (Amélioration en netherite)`;
    if (/^(music_disc_|disc_fragment_)/.test(id) && K.i[id]) return K.d[id] ? `${K.i[id]} (${K.d[id]})` : K.i[id];
    if (K.i[id]) return K.i[id];
  }
  return LOOT_KO[id] || id;
}
const ENCH_ALIAS = { curse_of_vanishing: "vanishing_curse", curse_of_binding: "binding_curse" };
function koEnch(k) { const K = typeof KO !== "undefined" ? KO : null; return (K && (K.e[k] || K.e[ENCH_ALIAS[k]])) || ENCH_KO[k] || k; }
const ENCH_KO = {protection:"Protection",fire_protection:"Protection contre le feu",blast_protection:"Protection contre les explosions",projectile_protection:"Protection contre les projectiles",respiration:"Apnée",aqua_affinity:"Affinité aquatique",thorns:"Épines",swift_sneak:"Furtivité rapide",feather_falling:"Chute amortie",depth_strider:"Agilité aquatique",frost_walker:"Semelles givrantes",soul_speed:"Agilité des âmes",sharpness:"Tranchant",smite:"Châtiment",bane_of_arthropods:"Fléau des arthropodes",knockback:"Recul",fire_aspect:"Aura de feu",looting:"Butin",sweeping_edge:"Affilage",efficiency:"Efficacité",silk_touch:"Toucher de soie",fortune:"Fortune",luck_of_the_sea:"Chance de la mer",lure:"Appât",power:"Puissance",punch:"Frappe",flame:"Flamme",infinity:"Infinité",quick_charge:"Charge rapide",multishot:"Tir multiple",piercing:"Perforation",impaling:"Empalement",riptide:"Impulsion",loyalty:"Loyauté",channeling:"Canalisation",density:"Densité",breach:"Brèche",wind_burst:"Rafale de vent",mending:"Raccommodage",unbreaking:"Solidité",curse_of_vanishing:"Malédiction de disparition",curse_of_binding:"Malédiction du lien éternel",lunge:"Élan"};
const TABLE_KO = {"chests/woodland_mansion":"Coffre du manoir","chests/underwater_ruin_small":"Coffre des ruines sous-marines","chests/underwater_ruin_big":"Coffre des ruines sous-marines","chests/simple_dungeon":"Coffre de donjon","chests/desert_pyramid":"Coffre au trésor","chests/jungle_temple":"Coffre au trésor","chests/jungle_temple_dispenser":"Distributeur de flèches","chests/igloo_chest":"Coffre du sous-sol","chests/shipwreck_treasure":"Coffre au trésor","chests/shipwreck_supply":"Coffre de ravitaillement","chests/shipwreck_map":"Coffre de cartes","chests/pillager_outpost":"Coffre","chests/ruined_portal":"Coffre","chests/buried_treasure":"Coffre au trésor","chests/abandoned_mineshaft":"Wagonnet de stockage","chests/nether_bridge":"Coffre","chests/bastion_bridge":"Coffre du pont","chests/bastion_other":"Coffre","chests/bastion_treasure":"Coffre au trésor","chests/bastion_hoglin_stable":"Coffre de l’écurie","chests/end_city_treasure":"Coffre au trésor","chests/stronghold_corridor":"Coffre du couloir","chests/stronghold_crossing":"Coffre du carrefour","chests/stronghold_library":"Coffre de la bibliothèque","chests/abandoned_camp_common_chest":"Coffre","chests/ancient_city":"Coffre","chests/ancient_city_ice_box":"Coffre de la glacière","chests/trial_chambers/supply":"Coffre de ravitaillement","chests/trial_chambers/corridor":"Tonneau du couloir","chests/trial_chambers/entrance":"Coffre de l’entrée","chests/trial_chambers/intersection":"Coffre du carrefour","chests/trial_chambers/intersection_barrel":"Tonneau du carrefour","chests/trial_chambers/reward":"Coffre de récompense","pots/trial_chambers/corridor":"Vase décoré","dispensers/trial_chambers/chamber":"Distributeur","dispensers/trial_chambers/corridor":"Distributeur du couloir","chests/village/village_armorer":"Coffre de l’armurier","chests/village/village_butcher":"Coffre du boucher","chests/village/village_cartographer":"Coffre du cartographe","chests/village/village_desert_house":"Coffre de la maison","chests/village/village_fisher":"Coffre du pêcheur","chests/village/village_fletcher":"Coffre du fléchier","chests/village/village_mason":"Coffre du maçon","chests/village/village_plains_house":"Coffre de la maison","chests/village/village_savanna_house":"Coffre de la maison","chests/village/village_shepherd":"Coffre du berger","chests/village/village_snowy_house":"Coffre de la maison","chests/village/village_taiga_house":"Coffre de la maison","chests/village/village_tannery":"Coffre du tanneur","chests/village/village_temple":"Coffre du temple","chests/village/village_toolsmith":"Coffre de l’outilleur","chests/village/village_weaponsmith":"Coffre du forgeron d’armes","chests/abandoned_camp_secret_chest":"Coffre secret","barrels/abandoned_camp_barrel":"Tonneau"};
const EFFECT_KO = { speed: "Rapidité", slowness: "Lenteur", haste: "Célérité", strength: "Puissance", instant_health: "Soin instantané", instant_damage: "Dégâts instantanés", jump_boost: "Sauts améliorés", nausea: "Nausée", regeneration: "Régénération", resistance: "Résistance", fire_resistance: "Résistance au feu", water_breathing: "Respiration aquatique", invisibility: "Invisibilité", blindness: "Cécité", night_vision: "Vision nocturne", hunger: "Faim", weakness: "Faiblesse", poison: "Poison", wither: "Décomposition", saturation: "Saturation", slow_falling: "Chute lente", luck: "Fortune", darkness: "Obscurité" };
const MAP_TARGET = { desert_pyramid_map: 1, jungle_pyramid_map: 2, woodland_mansion_map: 9, warm_ocean_ruins_map: 6, buried_ancient_city_map: 13, buried_mineshaft_map: 15, buried_trial_chambers_map: 25, abandoned_camp_map: 26 };
function mapTargetTxt(st, cx, cz) {   // 탐험 지도가 가리키는 곳: 상자 위치에서 가장 가까운 그 구조물
  const R = st === 9 ? 6000 : st === 14 ? 800 : 2400;
  const n = srect(hoverEx, st, cx - R, cz - R, cx + R, cz + R, 2048); if (n <= 0) return "";
  const a = new Int32Array(hoverEx.memory.buffer, hoverEx.rect_ptr(), n * 4); let b = null;
  for (let i = 0; i < n; i++) { const d = Math.hypot(a[i * 4] - cx, a[i * 4 + 2] - cz); if (d < 48) continue; /* 자기 자신(같은 캠프 등)은 빼기 */ if (!b || d < b[2]) b = [a[i * 4], a[i * 4 + 2], d]; }
  return b ? ` <span class="d">→ ${SNAME[st]} ${b[0]}, ${b[1]}</span>` : "";
}
const ROMAN = ["", "I", "II", "III", "IV", "V"];
const ONE_LV = new Set(["mending", "silk_touch", "infinity", "aqua_affinity", "channeling", "flame", "multishot", "curse_of_vanishing", "curse_of_binding"]);
// 상자 내용물: 시드로 정해지는 구조물 상자의 루트를 계산 (xpple/cubiomes 루트 라이브러리)
// 고대 도시: 조각을 직접 조립해서 상자 위치를 찾고, 청크마다 장식 난수(소금 70000)를 조각 순서대로 나눠 줌
function ancientCityLoot(x, z, rdq) {
  if (typeof makeAssembler === "undefined") return "";
  const asm = ancientCityLoot.asm || (ancientCityLoot.asm = makeAssembler(AC_DATA));
  const seed = (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0);
  const pcs = asm(BigInt.asIntN(64, seed), x >> 4, z >> 4, { startPool: "ancient_city/city_center", startJigsaw: "minecraft:city_anchor", y: -27, maxDepth: 7, maxDist: 116 });
  if (!pcs) return "";
  lastPieces = pcs;
  const seqs = {}, used = {}, out = [];
  for (const c of piecesChests(AC_DATA, pcs)) {
    const cx = c.x >> 4, cz = c.z >> 4, k = cx + "," + cz;
    if (!seqs[k]) seqs[k] = rdq(hoverEx.salt_longs(cx * 16, cz * 16, 70000, 16)).trim().split(" ");
    used[k] = used[k] || 0;
    const ls = BigInt.asUintN(64, BigInt(seqs[k][used[k]++]));
    if (!c.table) { out.push(`C|chests/ancient_city|${c.x}|${c.z}|0|0|0|0|${c.y}`, "I|minecraft:golden_apple|1"); continue; }   // 도시 중심 2번의 상자: 표 없이 황금 사과 1개가 고정 (자바 26.4.1 월드 확인, 씨앗 난수는 똑같이 하나 씀)
    const tb = c.table.replace("minecraft:", ""), ti = tb === "chests/ancient_city_ice_box" ? 1 : 0;
    out.push(`C|${tb}|${c.x}|${c.z}|0|0|0|0|${c.y}`);
    const t264 = J264 && l264Ex ? l264Text(l264Ex, tb, Number(ls & 0xffffffffn), Number(ls >> 32n)) : null;   // 26.4 표 (얼음 상자는 그대로)
    out.push((t264 !== null ? t264 : rdq(hoverEx.loot_seed(ti, Number(ls & 0xffffffffn), Number(ls >> 32n)))).trim());
  }
  return out.join("\n");
}
// 마을·시련의 회당: 조각 데이터를 받아 와서 조립 → 상자마다 청크 장식 난수
const jigsawCache = {};
// 베드락 고대 도시 조립 (BDS 실험으로 찾은 규칙, 자연 월드 1692조각 일치)
// D = { T: {이름: [[크기], [[x,y,z,방향,이름,대상,풀]]]}, P: {풀: [[가중치, 0=빈칸 | 1=특징 | [템플릿들]]]} }
// 지역 MT(시드, 24청크 지역, 20083232) → 4·5번째 값으로 중심 회전·종류, 그 뒤 난수로 섞기 (MSVC std::shuffle 방식)
function bedACAssembler(D) {
  const T = D.T, OPP = [2, 3, 0, 1, 5, 4], DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const L = {}; for (const [k, a] of Object.entries(D.P)) { const o = []; for (const [w, e] of a) for (let i = 0; i < w; i++) o.push(e); L[k] = o; }
  const FEAT = [[1, 1, 1], [[0, 0, 0, 5, "bottom", "empty", "empty"]]];
  const tm = t => t === 1 ? FEAT : T[t];
  const rot = (x, z, r) => r === 0 ? [x, z] : r === 1 ? [-z, x] : r === 2 ? [-x, -z] : [z, -x];
  const rotd = (d, r) => d < 4 ? (d + r) & 3 : d;
  const box1 = (t, r, P) => { const S = tm(t)[0], a = rot(0, 0, r), b = rot(S[0] - 1, S[2] - 1, r);
    return [P[0] + Math.min(a[0], b[0]), P[1], P[2] + Math.min(a[1], b[1]), P[0] + Math.max(a[0], b[0]), P[1] + S[1] - 1, P[2] + Math.max(a[1], b[1])]; };
  const uni = (A, B) => [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]), Math.max(A[4], B[4]), Math.max(A[5], B[5])];
  const inter = (A, B) => A[0] <= B[3] && B[0] <= A[3] && A[1] <= B[4] && B[1] <= A[4] && A[2] <= B[5] && B[2] <= A[5];
  const inside = (A, B) => A[0] >= B[0] && A[3] <= B[3] && A[1] >= B[1] && A[4] <= B[4] && A[2] >= B[2] && A[5] <= B[5];
  const ptIn = (p, B) => p[0] >= B[0] && p[0] <= B[3] && p[1] >= B[1] && p[1] <= B[4] && p[2] >= B[2] && p[2] <= B[5];
  // 중심 조각만 (존재 판정용): 지역 MT 앞 6개 값
  function center(lo, hi, cx, cz) {
    const v = Number(BigInt.asUintN(64, BigInt(Math.floor(cx / 24)) * 341873128712n + BigInt(Math.floor(cz / 24)) * 132897987541n + ((BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)) + 20083232n) & 0xffffffffn);
    const m = bedMT(v), o = []; for (let i = 0; i < 6; i++) o.push(m());
    const t = "city_center/city_center_" + (o[5] % 3 + 1), r = o[4] % 4, J = T[t][1].find(j => j[4] === "city_anchor"), q = rot(J[0], J[2], r);
    const P = [cx * 16 - q[0], -28 - J[1], cz * 16 - q[1]];
    return { m, t, r, P, box: box1(t, r, P) };
  }
  function assemble(lo, hi, cx, cz) {
    const c = center(lo, hi, cx, cz), nx = c.m, LIM = 128, MAXD = 7;
    const sh = a => { for (let i = 1; i < a.length; i++) { const k = nx() % (i + 1); const t = a[i]; a[i] = a[k]; a[k] = t; } return a; };
    const c0 = { e: [c.t], t: c.t, r: c.r, P: c.P, box: c.box, depth: 0, gld: 1, jn: [] }; c0.inner = { box: c0.box, used: [] };
    const mx = (c0.box[0] + c0.box[3] + 1) >> 1, mz = (c0.box[2] + c0.box[5] + 1) >> 1;
    const G = { box: [mx - LIM, c0.box[1] - LIM, mz - LIM, mx + LIM, c0.box[1] + LIM, mz + LIM], used: [c0.box] };
    const fits = (S, B) => inside(B, S.box) && !S.used.some(X => inter(B, X));
    const placed = [], queue = [];
    function tryPool(par, J) {
      const pool = J[6]; if (!pool || pool === "empty" || !L[pool] || par.depth >= MAXD) return null;
      const front = rotd(J[3], par.r), q0 = rot(J[0], J[2], par.r), jw = [par.P[0] + q0[0], par.P[1] + J[1], par.P[2] + q0[1]];
      const tgt = [jw[0] + (DV[front] ? DV[front][0] : 0), jw[1] + (front === 4 ? 1 : front === 5 ? -1 : 0), jw[2] + (DV[front] ? DV[front][1] : 0)];
      const S = ptIn(tgt, par.box) ? par.inner : G, Lp = L[pool];
      for (const i of sh([...Lp.keys()])) {
        const e = Lp[i]; if (e === 0) return null;
        const t0 = e === 1 ? 1 : e[0], TJ = tm(t0)[1], n = TJ.length;
        for (const rr of sh([0, 1, 2, 3])) {
          const r = (rr + 1) & 3;
          for (const k of sh([...Array(n).keys()])) {
            const K = TJ[k]; if (J[5] === "empty" || K[4] !== J[5] || rotd(K[3], r) !== OPP[front]) continue;
            const q = rot(K[0], K[2], r), P = [tgt[0] - q[0], tgt[1] - K[1], tgt[2] - q[1]];
            let B = box1(t0, r, P); if (e !== 1) for (const t of e.slice(1)) B = uni(B, box1(t, r, P));
            if (!fits(S, B)) continue;
            S.used.push(B);
            const dy = tgt[1] - jw[1], gld = par.gld - (J[1] - K[1] + dy); par.jn.push([tgt[0], jw[1] - J[1] + par.gld, tgt[2]]);   // 이음매: 땅 다듬기에 쓰임
            const pc = { e: e === 1 ? [1] : e, t: t0, r, P, box: B, depth: par.depth + 1, gld, jn: [[jw[0], jw[1] - K[1] + gld, jw[2]]] }; pc.inner = { box: B, used: [] }; return pc;
          }
        }
      }
      return null;
    }
    function proc(pc, first) {
      if (first) sh([0, 1, 2, 3, 4]);
      const TJ = tm(pc.t)[1];
      for (const q of sh([...Array(TJ.length).keys()])) { const c1 = tryPool(pc, TJ[q]); if (c1) { placed.push(c1); queue.push(c1); } }
    }
    proc(c0, true);
    while (queue.length) proc(queue.shift(), false);
    // 사이트 평면도 형식 (자바 조립기와 같은 모양)
    const nm = t => "ancient_city/" + t;
    const out = [c0, ...placed].filter(p => p.t !== 1).map(p => ({ el: p.e.length > 1 ? { t: "l", e: p.e.map(t => ({ t: "s", l: nm(t) })) } : { t: "s", l: nm(p.t) }, pos: p.P, rot: p.r, bb: p.box, depth: p.depth, gld: p.gld, jn: p.jn }));
    out.ch = chests(lo, [c0, ...placed]); return out;
  }
  // 상자: 청크마다 놓이는 순서대로 센 번호 k → 씨앗 = 청크 MT의 k번째 값 >> 1 (월드 도시 20곳, 앞에 스컬크가 없는 상자 523개 모두 일치)
  // D.C = {템플릿: [[x, y, z, 0=상자 1=얼음 상자 2=황금 사과가 고정된 상자]]}. u = 같은 청크에 스컬크가 먼저 놓여서 다를 수 있음
  function chests(lo, pcs) {
    const used = {}, fe = new Set(), o = [];
    for (const p of pcs) {
      if (p.t === 1) { fe.add((p.P[0] >> 4) + "," + (p.P[2] >> 4)); continue; }
      for (const t of p.e) for (const [a, b, c, kind] of D.C[t] || []) {
        const q = rot(a, c, p.r), x = p.P[0] + q[0], z = p.P[2] + q[1], k = (x >> 4) + "," + (z >> 4); used[k] = used[k] || 0;
        o.push({ x, y: p.P[1] + b, z, kind, seed: bedChunkSeed(lo, x >> 4, z >> 4, used[k]++) >>> 1, u: fe.has(k) });
      }
    }
    return o;
  }
  return { assemble, center };
}
const bedACP = {};
async function bedACPieces(x, z) { return (await keepOK(bedACP, "p", () => getJSON("../jigsaw/ancient_city_bedrock.json").then(bedACAssembler))).assemble(mapState.lo, mapState.hi, x >> 4, z >> 4); }
// 베드락 마을 조립 (서버 실험으로 찾은 규칙: 새 시드 3개의 마을 75곳 중 74곳, 집 1,053채 모두 일치)
// D = { T: {이름: {s: 크기, j: [[x, y, z, 방향, 연결 종류, 풀]]}}, P: {풀: [[칸 수, 0=빈칸 | 1=식물 | 2=없는 조각 | 이름]]}, C: {종류: [중심 조각, ...]} }
// 지역 MT(시드, 34청크 지역, 10387312) → 5번째 값으로 회전, 7번째 값으로 중심. 그 뒤 깊이 우선으로 이어 붙임. 겹침은 위에서 본 평면으로만 판정
function bedVillageAssembler(D) {
  const T = D.T, OPP = [2, 3, 0, 1, 5, 4], DV = [[0, -1], [1, 0], [0, 1], [-1, 0], [0, 0], [0, 0]], LIM = 128, MAXD = 6;
  const lists = P => { const o = {}; for (const k in P) { o[k] = []; for (const [n, e] of P[k]) for (let i = 0; i < n; i++) o[k].push(e); } return o; };
  const L0 = lists(D.P), LZ = {}; for (const t in D.Z) LZ[t] = Object.assign({}, L0, lists(D.Z[t]));   // Z: 버려진 마을에서 달라지는 목록
  const FEAT = { s: [0, 1, 0], j: [[0, 0, 0, 5, 3, "empty"]] };   // 식물은 크기 0: 상자가 뒤집혀서 다른 조각의 끝줄과는 겹치지 않음
  const tm = t => t === 1 ? FEAT : T[t], terr = t => t !== 1 && /\/(streets|terminators)\//.test(t);
  const rot = (x, z, r) => r === 0 ? [x, z] : r === 1 ? [-z, x] : r === 2 ? [-x, -z] : [z, -x], rotd = (d, r) => d < 4 ? (d + r) & 3 : d;
  const box = (t, r, x, z) => { const s = tm(t).s, a = rot(s[0] - 1, s[2] - 1, r), X = x + a[0], Z = z + a[1];
    return t === 1 ? [Math.max(x, X), Math.max(z, Z), Math.min(x, X), Math.min(z, Z)] : [Math.min(x, X), Math.min(z, Z), Math.max(x, X), Math.max(z, Z)]; };
  const hit = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3], inside = (a, b) => a[0] >= b[0] && a[2] <= b[2] && a[1] >= b[1] && a[3] <= b[3];
  return function assemble(lo, hi, cx, cz, ty, heightFn, ab) {
    const L = ab && LZ[ty] || L0;
    const seed = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
    const nx = bedMT(Number((BigInt(Math.floor(cx / 34)) * 341873128712n + BigInt(Math.floor(cz / 34)) * 132897987541n + seed + 10387312n) & 0xffffffffn));
    const sh = n => { const a = Array.from({ length: n }, (_, i) => i); for (let i = 1; i < n; i++) { const k = nx() % (i + 1), t = a[i]; a[i] = a[k]; a[k] = t; } return a; };
    const v = []; for (let i = 0; i < 7; i++) v.push(nx());
    const out = [], rg = [], PK = BED_PLANT[ab && ty === "snowy" ? "snowyZ" : ty], add = (t, r, x, y, z, b, depth, pk, g) => { if (!terr(t)) rg.push(b[0] - 2, y, b[1] - 2, b[2] + 2, t === 1 ? y : y + T[t].s[1] - 1, b[3] + 2, t === 1 || /\/animals\//.test(t) ? 0 : g, 2); if (!/\/animals\//.test(t)) out.push({ el: t === 1 ? { t: "f", pr: "r", k: pk } : { t: "s", l: t, pr: terr(t) ? "t" : "r" }, pos: [x, y, z], rot: r, bb: t === 1 ? [x, y, z, x, y, z] : [b[0], y, b[1], b[2], y + T[t].s[1] - 1, b[3]], depth, jn: [] }); };
    const c = { t: D.C[ty][v[6] % D.C[ty].length], r: v[4] & 3, x: cx * 16, z: cz * 16, depth: 0, inn: [] };
    c.b = box(c.t, c.r, c.x, c.z); const mx = (c.b[0] + c.b[2]) >> 1, mz = (c.b[1] + c.b[3]) >> 1, all = [c.b], lim = [mx - LIM, mz - LIM, mx + LIM, mz + LIM];
    c.y = heightFn(Math.trunc((c.b[0] + c.b[2]) / 2), Math.trunc((c.b[1] + c.b[3]) / 2)) - 1; c.g = 1; add(c.t, c.r, c.x, c.y, c.z, c.b, 0, 0, 1);
    function tryList(p, J, name, front, jx, jz, tx, tz) {
      const l = L[name], own = tx >= p.b[0] && tx <= p.b[2] && tz >= p.b[1] && tz <= p.b[3] || front > 3;
      for (const i of sh(l.length)) {
        const e = l[i]; if (e === 0) return true; if (e === 2) continue;
        const E = tm(e);
        for (const q of sh(4)) { const r = (q + 1) & 3;
          for (const k of sh(E.j.length)) {
            const K = E.j[k]; if (J[4] === 0 || K[4] !== J[4] || rotd(K[3], r) !== OPP[front]) continue;
            const o = rot(K[0], K[2], r), x = tx - o[0], z = tz - o[1], b = box(e, r, x, z), S = own ? p.inn : all;
            if (!inside(b, own ? p.b : lim) || S.some(u => hit(b, u))) continue;
            S.push(b);
            const y = !terr(p.t) && !terr(e) ? p.y + J[1] - K[1] + (front === 4 ? 1 : front === 5 ? -1 : 0) : heightFn(jx, jz) - K[1];
            const n = { t: e, r, x, y, z, b, depth: p.depth + 1, inn: [], g: !terr(p.t) && !terr(e) ? p.g + p.y - y : K[1] }; add(e, r, x, y, z, b, n.depth, e === 1 ? PK[i - l.indexOf(1)] : 0, n.g); proc(n); return true;
          } }
      }
      return false;
    }
    function proc(p) {
      if (p.depth > MAXD) return;
      const js = tm(p.t).j;
      for (const i of sh(js.length)) {
        const J = js[i], pool = J[5]; if (!L[pool]) continue;
        const front = rotd(J[3], p.r), q = rot(J[0], J[2], p.r), jx = p.x + q[0], jz = p.z + q[1], tx = jx + DV[front][0], tz = jz + DV[front][1];
        const fb = /(streets|houses)$/.test(pool) ? pool.replace(/(streets|houses)$/, "terminators") : "";
        if (p.depth < MAXD && tryList(p, J, pool, front, jx, jz, tx, tz)) continue;
        if (L[fb]) tryList(p, J, fb, front, jx, jz, tx, tz);
      }
    }
    proc(c); out[0].rg = rg; return out;
  };
}
// 베드락 보루 잔해 조립 (표시용 조각을 넣은 월드로 찾은 규칙: 보루 88곳의 조각 5,731개 모두 일치)
// D = { T: {이름: {s: 크기, j: [[x, y, z, 방향, 위쪽 방향(10 이상 = 상관없음), 이름, 짝 이름, 목록]], c: 상자}}, P: {목록: [[칸 수, 이름 | 1=파일이 없는 조각]]} }
// 지역 MT(시드, 30청크 지역, 30084232) → 4번째 값으로 회전, 5번째 값으로 종류, 6번째 값은 버림. 그 뒤 너비 우선. 조각 안에 놓이는 조각은 그 안에서만 겹침을 봄
function bedBastionAssembler(D) {
  const T = D.T, OPP = [2, 3, 0, 1, 5, 4], DV = [[0, -1], [1, 0], [0, 1], [-1, 0], [0, 0], [0, 0]], LIM = 80, MAXD = 8;
  const L = {}; for (const k in D.P) { L[k] = []; for (const [n, e] of D.P[k]) for (let i = 0; i < n; i++) L[k].push(e); }
  const ST = ["bastion/units/air_base", "bastion/hoglin_stable/air_base", "bastion/treasure/big_air_full", "bastion/bridge/starting_pieces/entrance_base"];
  const rot = (x, z, r) => r === 0 ? [x, z] : r === 1 ? [-z, x] : r === 2 ? [-x, -z] : [z, -x], rotd = (d, r) => d < 4 ? (d + r) & 3 : d;
  const box = (t, r, P) => { const s = T[t].s, a = rot(s[0] - 1, s[2] - 1, r); return [P[0] + Math.min(0, a[0]), P[1], P[2] + Math.min(0, a[1]), P[0] + Math.max(0, a[0]), P[1] + s[1] - 1, P[2] + Math.max(0, a[1])]; };
  const hit = (a, b) => a[0] <= b[3] && b[0] <= a[3] && a[1] <= b[4] && b[1] <= a[4] && a[2] <= b[5] && b[2] <= a[5];
  const inside = (a, b) => a[0] >= b[0] && a[3] <= b[3] && a[1] >= b[1] && a[4] <= b[4] && a[2] >= b[2] && a[5] <= b[5];
  return function assemble(lo, hi, cx, cz) {
    const seed = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
    const nx = bedMT(Number((BigInt(Math.floor(cx / 30)) * 341873128712n + BigInt(Math.floor(cz / 30)) * 132897987541n + seed + 30084232n) & 0xffffffffn));
    const sh = n => { const a = Array.from({ length: n }, (_, i) => i); for (let i = 1; i < n; i++) { const k = nx() % (i + 1), t = a[i]; a[i] = a[k]; a[k] = t; } return a; };
    const v = []; for (let i = 0; i < 6; i++) v.push(nx());
    const c = { t: ST[3 - (v[4] & 3)], r: v[3] & 3, P: [cx * 16, 32, cz * 16], depth: 0 }; c.b = box(c.t, c.r, c.P); c.inn = { b: c.b, u: [] };
    const mx = (c.b[0] + c.b[3]) >> 1, mz = (c.b[2] + c.b[5]) >> 1; c.ctx = { b: [mx - LIM, -999, mz - LIM, mx + LIM, 999, mz + LIM], u: [c.b] };
    const out = [c];
    function place(p, J) {
      const l = L[J[7]]; if (!l || !l.length) return;
      const front = rotd(J[3], p.r), q = rot(J[0], J[2], p.r), tg = [p.P[0] + q[0] + DV[front][0], p.P[1] + J[1] + (front === 4 ? 1 : front === 5 ? -1 : 0), p.P[2] + q[1] + DV[front][1]];
      const S = inside([...tg, ...tg], p.b) ? p.inn : p.ctx;
      for (const i of sh(l.length)) {
        const e = l[i]; if (e === 1) { sh(4); continue; }   // 파일이 없는 조각: 회전만 섞고 포기
        const E = T[e];
        for (const rr of sh(4)) { const r = (rr + 1) & 3;
          for (const k of sh(E.j.length)) { const K = E.j[k];
            if (K[5] !== J[6] || J[6] === "empty" || rotd(K[3], r) !== OPP[front] || (J[4] < 10 && rotd(K[4] % 10, r) !== rotd(J[4], p.r))) continue;
            const a = rot(K[0], K[2], r), P = [tg[0] - a[0], tg[1] - K[1], tg[2] - a[1]], b = box(e, r, P);
            if (!inside(b, S.b) || S.u.some(u => hit(b, u))) continue;
            S.u.push(b); out.push({ t: e, r, P, b, depth: p.depth + 1, inn: { b, u: [] }, ctx: S }); return;
          } }
      }
    }
    for (let n = 0; n < out.length; n++) { const p = out[n]; if (p.depth > MAXD) continue; const js = T[p.t].j; for (const i of sh(js.length)) if (js[i][7] !== "empty" && p.depth < MAXD) place(p, js[i]); }
    return out.map(p => ({ el: { t: "s", l: p.t, pr: "r" }, pos: p.P, rot: p.r, bb: p.b, depth: p.depth, jn: [] }));
  };
}
// 베드락 보루 상자: 상자 씨앗 = 상자가 있는 청크 난수의 k번째 값, k = 그 청크에 먼저 놓인 상자 수
function bedBastionChests(D, pcs, lo) {
  const used = {}, o = [];
  for (const p of pcs) for (const c of D.T[p.el.l].c || []) { const q = rotPos(c[0], c[1], c[2], p.rot), x = p.pos[0] + q[0], z = p.pos[2] + q[2], k = (x >> 4) + "," + (z >> 4), n = used[k] = (used[k] === undefined ? -1 : used[k]) + 1; o.push([c[3], x, p.pos[1] + c[1], z, bedChunkSeed(lo, x >> 4, z >> 4, n) >>> 1]); }
  return o;
}
// ---------- 자바 마을 상자: 앞에 놓인 장식(건초·눈 더미, 나무, 풀, 꽃)이 쓰는 난수까지 게임과 같은 순서로 셈 ----------
function vRng(seed) {   // 게임의 구조물 난수 (xoroshiro128++). long 하나에 두 번, int·float 하나에 한 번 뽑음
  const M = (1n << 64n) - 1n, mix = z => { z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M; z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M; return z ^ (z >> 31n); }, rl = (x, k) => ((x << k) | (x >> (64n - k))) & M;
  let a = (seed & M) ^ 0x6a09e667f3bcc909n, b = (a + 0x9e3779b97f4a7c15n) & M; a = mix(a); b = mix(b);
  const raw = () => { const r = (rl((a + b) & M, 17n) + a) & M, c = b ^ a; a = rl(a, 49n) ^ c ^ ((c << 21n) & M); b = rl(c, 28n); return r; };
  return {
    long: () => { const h = BigInt.asIntN(32, raw() >> 32n), l = BigInt.asIntN(32, raw() >> 32n); return BigInt.asUintN(64, (h << 32n) + l); },
    int: m => { if ((m & -m) === m) return Number((BigInt(m) * (raw() >> 33n)) >> 31n); for (;;) { const u = Number(raw() >> 33n), v = u % m; if (u - v + (m - 1) <= 2147483647) return v; } },
    float: () => Number(raw() >> 40n) / 16777216, bool: () => !!(raw() >> 63n) };
}
// D: 조각 자료, V: 건물 칸 자료(village_26_4_blocks). 칸 종류: 0 빈칸 1 윗면이 단단함 2 그 밖 3 흙길 4 물 5 잎·풀 6 원목 7 흙·잔디 8 모래 9 경작지
// chest(c) → [씨앗, 두 번째 후보 씨앗 또는 null]. 두 번째는 옆 청크의 건물이 먼저 지어졌을 때. 다 쓰면 done()
function villageFix(E, lo, hi, D, V, pcs, salt, desert) {
  const M = (1n << 64n) - 1n, seed = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0), memo = {}, col = new Map(); let bp = 0, bpN = 0;
  const list = (el, o) => { if (el.t === "l") el.e.forEach(e => list(e, o)); else o.push(el); return o; };
  const lose = desert ? 0 : salt === 40040 ? 0.1 : 0.2, spot = (x, y, z) => {   // 자리마다 정해진 난수 (RuleProcessor)
    const q = BigInt.asIntN(64, BigInt(Math.imul(x, 3129871)) ^ BigInt.asIntN(64, BigInt(z) * 116129781n) ^ BigInt(y)), r = BigInt.asIntN(64, q * q * 42317861n + q * 11n) >> 16n, m = (1n << 48n) - 1n;
    return Number((((r ^ 0x5DEECE66Dn) & m) * 0x5DEECE66Dn + 11n & m) >> 24n) / 16777216; };
  const rot = (x, z, r) => r === 0 ? [x, z] : r === 1 ? [-z, x] : r === 2 ? [-x, -z] : [z, -x];
  const beard = () => {   // 건물이 다듬은 땅 (평면도의 planBeard와 같음)
    const rig = [], jn = []; for (const p of pcs) { if (p.el.pr !== "t") rig.push(...p.bb, p.gld ?? 1, 2); for (const j of p.jn || []) jn.push(...j); }
    bpN = (rig.length + jn.length) * 4; bp = E.malloc(bpN + 192 + 384); const h = new Int32Array(E.memory.buffer, bp + 192, rig.length + jn.length); h.set(rig); h.set(jn, rig.length);
    E.beard_set(bp + 192, rig.length / 8, bp + 192 + rig.length * 4, jn.length / 3, 0); };
  const ground = (x, z) => { const u = x >> 3, w = z >> 3, k = u * 67108864 + w; let v = col.get(k);   // 8×8칸씩 물어야 빠름
    if (!v) { if (!bp) beard(); E.vil_area(u * 8, w * 8, bp, bp + 128); const h = new Int16Array(E.memory.buffer, bp, 64), q = new Uint8Array(E.memory.buffer, bp + 128, 64); v = []; for (let i = 0; i < 64; i++) v.push([h[i], q[i]]); col.set(k, v); }
    return v[(z & 7) * 8 + (x & 7)]; };
  const cols = new Map(), column = (x, z) => { const k = x * 67108864 + z; let v = cols.get(k); if (!v) { if (!bp) beard(); E.vil_col(x, z, bp + 192 + bpN); cols.set(k, v = new Uint8Array(E.memory.buffer, bp + 192 + bpN, 384).slice()); } return v; };   // 절벽 밑, 동굴 안에 놓이는 장식용
  const run = (cx, cz, nb) => {
    const X0 = cx * 16, Z0 = cz * 16, vox = new Map(), key = (x, y, z) => ((y + 64) * 128 + z - Z0 + 48) * 128 + x - X0 + 48, inC = (x, z) => x >> 4 === cx && z >> 4 === cz, res = {};
    const get = (x, y, z) => { const v = vox.get(key(x, y, z)); if (v !== undefined) return v; const [t, w] = ground(x, z); if (y < t - 1 && y > -64 && E.vil_col) { const q = column(x, z)[y + 64]; return q === 21 || q === 27 ? 9 : q === 24 || q === 25 ? 1 : q === 26 ? 0 : q; } return y >= t ? 0 : w === 1 && y === t - 1 ? 4 : w === 3 ? 1 : desert || w === 2 ? (y >= t - 3 ? 8 : 1) : y >= t - 4 ? 7 : 1; };
    const put = (x, y, z, v) => vox.set(key(x, y, z), v), base = vRng(seed), a0 = base.long() | 1n, b0 = base.long() | 1n;
    const R = vRng((BigInt.asUintN(64, (BigInt(X0) * a0 + BigInt(Z0) * b0) ^ seed) + BigInt(salt)) & M);
    const open = b => b === 0 || b === 4 || b === 5, soil = (x, y, z) => { const b = get(x, y, z); return b === 7 || b === 9; }, tri = m => { const q = R.int(m + 1); return q - R.int(m + 1); };
    const pile = (x, y, z, v, st) => { const i = 2 + R.int(2), j = 2 + R.int(2);
      for (let c = z - j; c <= z + j; c++) for (let b = y; b <= y + 1; b++) for (let a = x - i; a <= x + i; a++) {
        const f = Math.fround(R.float() * 10), g = Math.fround(R.float() * 6); if (!((x - a) * (x - a) + (z - c) * (z - c) <= Math.fround(f - g)) && !(R.float() < 0.031)) continue;
        if (get(a, b, c) !== 0) continue; const u = get(a, b - 1, c); if (u === 3 ? !R.bool() : u !== 1 && u !== 6 && u !== 7 && u !== 8) continue;
        if (st) R.int(st); put(a, b, c, v); } };
    const patch = (n, xz, yy, x, y, z, f) => { for (let i = 0; i < n; i++) { const a = x + tri(xz), b = y + tri(yy); f(a, b, z + tri(xz)); } };
    const fits = (th, x, y, z, limit, up) => { for (let i = 0; i <= th + 1; i++) { const r = i < limit ? 0 : up; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const b = get(x + a, y + i, z + c); if (!open(b) && b !== 6) return i - 2 >= th; } } return true; };
    const row = (x, y, z, r, skip) => { for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (!skip(Math.abs(a), Math.abs(c), r) && open(get(x + a, y, z + c))) put(x + a, y, z + c, 5); };
    const trunk = (x, y, z, n) => { for (let i = 0; i < n; i++) if (open(get(x, y + i, z))) put(x, y + i, z, 6); }, corner = (a, c, r) => a === r && c === r && r > 0;
    const F = {
      pile_hay: (x, y, z) => pile(x, y, z, 1, 3), pile_snow: (x, y, z) => pile(x, y, z, 2, 0), pile_melon: (x, y, z) => pile(x, y, z, 1, 0), pile_ice: (x, y, z) => pile(x, y, z, 1, 6), pile_pumpkin: (x, y, z) => pile(x, y, z, 1, 20),
      patch_berry_bush: (x, y, z) => patch(96, 7, 3, x, y, z, (a, b, c) => { if (get(a, b, c) === 0 && get(a, b - 1, c) === 7) put(a, b, c, 5); }),
      patch_taiga_grass: (x, y, z) => patch(32, 7, 3, x, y, z, (a, b, c) => { if (get(a, b, c) !== 0) return; R.int(5); if (soil(a, b - 1, c)) put(a, b, c, 5); }),
      flower_plain: (x, y, z) => patch(64, 6, 2, x, y, z, (a, b, c) => { if (get(a, b, c) !== 0) return; if (R.float() < 0.33333334) R.int(4); if (soil(a, b - 1, c)) put(a, b, c, 5); }),   // 튤립이 나는 드문 곳은 아직 구분하지 않음
      patch_cactus: (x, y, z) => patch(10, 7, 3, x, y, z, (a, b, c) => { if (get(a, b, c) !== 0 || get(a, b - 1, c) !== 8 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => { const q = get(a + i, b, c + j); return q !== 0 && q !== 5; })) return;
        const n = 1 + R.int(R.int(3) + 1); R.int(4); for (let i = 0; i < n && get(a, b + i, c) === 0; i++) put(a, b + i, c, 2); }),
      spruce: (x, y, z) => { if (!soil(x, y - 1, z)) return; const th = 5 + R.int(3) + R.int(2), fh = Math.max(4, th - 1 - R.int(2)), fr = 2 + R.int(2); if (!fits(th, x, y, z, 2, 2)) return;
        trunk(x, y, z, th); const off = R.int(3); let i = R.int(2), j = 1, k = 0; for (let l = off; l >= -fh; l--) { row(x, y + th + l, z, i, corner); if (i >= j) { i = k; k = 1; j = Math.min(j + 1, fr); } else i++; } },
      pine: (x, y, z) => { if (!soil(x, y - 1, z)) return; const th = 6 + R.int(5) + R.int(1), fh = 3 + R.int(2), fr = 1 + R.int(Math.max(th - fh + 1, 1)); if (!fits(th, x, y, z, 2, 2)) return;
        trunk(x, y, z, th); let i = 0; for (let l = 1; l >= 1 - fh; l--) { row(x, y + th + l, z, i, corner); if (i >= 1 && l === 2 - fh) i--; else if (i < fr) i++; } },
      oak: (x, y, z) => { if (!soil(x, y - 1, z)) return; const th = 4 + R.int(3) + R.int(1); if (!fits(th, x, y, z, 1, 1)) return;
        trunk(x, y, z, th); for (let l = 0; l >= -3; l--) row(x, y + th + l, z, Math.max(1 - Math.trunc(l / 2), 0), (a, c, q) => a === q && c === q && (R.int(2) === 0 || l === 0)); },
      acacia: (x, y, z) => { if (!soil(x, y - 1, z)) return; const th = 5 + R.int(3) + R.int(3); if (!fits(th, x, y, z, 1, 2)) return;
        const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], d = R.int(4), i = th - R.int(4) - 1, at = []; let j = 3 - R.int(3), px = x, pz = z, top = null;
        const log = q => { if (open(get(px, y + q, pz))) { put(px, y + q, pz, 6); top = y + q + 1; } };
        for (let q = 0; q < th; q++) { if (q >= i && j > 0) { px += DX[d]; pz += DZ[d]; j--; } log(q); }
        if (top !== null) at.push([px, top, pz, 1]); px = x; pz = z; const e = R.int(4);
        if (e !== d) { let q = i - R.int(2) - 1, u = 1 + R.int(3); top = null; for (; q < th && u > 0; q++, u--) if (q >= 1) { px += DX[e]; pz += DZ[e]; log(q); } if (top !== null) at.push([px, top, pz, 0]); }
        for (const [a, b, c, o] of at) { row(a, b - 1, c, 2 + o, corner); row(a, b, c, 1 + o, (p, q) => (p > 1 || q > 1) && p !== 0 && q !== 0); } } };
    const build = (p, el, ok) => { const T = V[el.l]; if (!T) return; const [sx, sy, sz, s] = T;
      for (let y = 0, q = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, q++) { let v = +s[q]; if (!v) continue; const [a, b] = rot(x, z, p.rot), wx = p.pos[0] + a, wz = p.pos[2] + b; if (!ok(wx, wz)) continue;
        let wy = p.pos[1] + y; if (el.pr === "t") { const [t, w] = ground(wx, wz); if (w === 1 && wy < t) v = v === 3 ? 1 : v === 7 ? 4 : v; else if (v === 3 && lose && spot(wx, wy, wz) < lose) v = 7; wy = t - 1 + y; } put(wx, wy, wz, v); } };   // 길은 땅을 따라감. 물 위에서는 판자·물, 땅 위에서는 일부가 잔디로 바뀜 (street_* 규칙)
    const hit = (p, m) => p.bb[3] >= X0 - m && p.bb[0] <= X0 + 15 + m && p.bb[5] >= Z0 - m && p.bb[2] <= Z0 + 15 + m;
    if (nb) for (const p of pcs) if (hit(p, 10)) for (const el of list(p.el, [])) if (el.t === "s") build(p, el, (x, z) => !inC(x, z) && x >= X0 - 10 && x < X0 + 26 && z >= Z0 - 10 && z < Z0 + 26);
    for (const p of pcs) if (hit(p, 0)) for (const el of list(p.el, [])) {
      if (el.t === "f") { const f = F[(el.f || el.l || "").replace("minecraft:", "")]; if (f) f(...p.pos); continue; }
      if (el.t !== "s") continue; build(p, el, inC);
      for (const c of (D.T[el.l] || {}).c || []) { const [a, b] = rot(c[0], c[2], p.rot), x = p.pos[0] + a, z = p.pos[2] + b; if (inC(x, z)) res[x + "," + (p.pos[1] + c[1]) + "," + z] = R.long(); } }
    return res;
  };
  const over = c => pcs.some((p, i) => i > c.piece && c.x >= p.bb[0] && c.x <= p.bb[3] && c.z >= p.bb[2] && c.z <= p.bb[5] && list(p.el, []).some(el => {   // 뒤에 놓인 건물이나 길이 덮은 상자는 없어짐
    const T = el.t === "s" && V[el.l]; if (!T) return false; const [u, w] = rot(c.x - p.pos[0], c.z - p.pos[2], (4 - p.rot) % 4), h = c.y - (el.pr === "t" ? ground(c.x, c.z)[0] - 1 : p.pos[1]); return u >= 0 && w >= 0 && h >= 0 && u < T[0] && h < T[1] && w < T[2] && +T[3][(h * T[2] + w) * T[0] + u] > 0; }));
  return { over, chest: c => { const cx = c.x >> 4, cz = c.z >> 4, k = cx + "," + cz, m = memo[k] || (memo[k] = [run(cx, cz, 0), run(cx, cz, 1)]), q = c.x + "," + c.y + "," + c.z; return m[0][q] === undefined ? null : [m[0][q], m[1][q] === m[0][q] ? null : m[1][q]]; },
    done: () => { if (bp) { E.beard_set(0, 0, 0, 0, 0); E.free(bp); bp = 0; } } };
}
// 후보가 둘인 상자("b" 줄)는 양쪽에 다 있는 아이템만 남김 (시드 찾기용)
function sureLoot(lines) {
  const out = []; let cur = null; const id = l => { const f = l.split("|"); return f[1] + "|" + (f[3] || ""); };
  for (const l of lines) { if (l[0] === "C") { if (l.split("|")[5] === "b" && cur) { cur.b = []; } else out.push(cur = { h: l, a: [], b: null }); } else if (cur && l) (cur.b || cur.a).push(l); }
  return out.flatMap(c => { const s = c.b && new Set(c.b.map(id)); return [c.h, ...(s ? c.a.filter(l => s.has(id(l))) : c.a)]; });
}
let villageBlk = null; const villageBlocks = () => villageBlk || (villageBlk = getJSON("../jigsaw/" + jigFile("v5") + ".json").catch(e => { villageBlk = null; throw e; }));
function jigsawData(name) {
  return keepOK(jigsawCache, name, () => getJSON("../jigsaw/" + name + ".json").then(d => ({ d, asm: d.C ? bedVillageAssembler(d) : d.B ? bedBastionAssembler(d) : makeAssembler(d) })));
}
function jigsawLoot(st, D, x, z, rdq, vox) {
  const seed = BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0));
  const VT = ["plains", "desert", "savanna", "taiga", "snowy"], VSALT = { desert: 40039, plains: 40040, savanna: 40041, snowy: 40042, taiga: 40043 };
  let pcs, salt;
  if (st === 19) { const old = MCV < 22;   // 1.16: 섞기 방식·상자 난수 번호(40012)가 다름
    // 1.16.1은 시작 조각을 먼저 뽑고 회전, 그 뒤 난수 한 번 더, 깊이 20 (월드 보루 5개 조각 535개 전부 일치)
    pcs = D.asm(seed, x >> 4, z >> 4, old ? { startPool: "bastion/starts", y: 33, maxDepth: 20, maxDist: 80, minY: 0, maxY: 255, fastutil: true, elFirst: true, startSkip: 1 }
                                        : { startPool: "bastion/starts", y: 33, maxDepth: 6, maxDist: 80, minY: 0, maxY: 255 }); salt = old ? 40012 : 40018; }
  else if (st === 25) { pcs = D.asm(seed, x >> 4, z >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: D.d.A }); salt = 30004; }
  else if (st === 26) { const t = hoverEx.java_camp(x, z); if (t < 0) return "";   // 버려진 야영지: 종류는 시작 천막 가운데의 바이옴, 상자 난수 번호는 종류마다 다름 (서버 코드로 만든 시드 10개의 3,590개, 월드 상자 23개 모두 일치)
    pcs = D.asm(seed, x >> 4, z >> 4, { startPool: "abandoned_camp/tent/" + BED_CAMP[t], y: 0, heightFn: (a, b) => hoverEx.wg_height(a, b), projectStart: true, maxDepth: 2, maxDist: 80, hack: true }); salt = 40000 + t; }
  else {
    const ty = VT[hoverEx.subtype_flag(5, x, z) & 7] || "plains", old = MCV < 22;
    pcs = D.asm(seed, x >> 4, z >> 4, { startPool: `village/${ty}/town_centers`, y: 0, heightFn: old ? (a, b) => hoverEx.rp_height(a, b) : (a, b) => hoverEx.wg_height(a, b), projectStart: true, maxDepth: 6, maxDist: 80, hack: true, fastutil: old });
    salt = old ? 40011 : VSALT[ty];
  }
  if (!pcs) return "";
  lastPieces = pcs;
  if (!jigsawLoot.nb) jigsawLoot.nb = hoverEx.malloc(128);
  const nb = jigsawLoot.nb;
  const seqs = {}, used = {}, out = [], vf = vox ? villageFix(hoverEx, mapState.lo, mapState.hi, D.d, vox, pcs, salt, salt === VSALT.desert) : null;
  for (const c of piecesChests(D.d, pcs)) {
    const cx = c.x >> 4, cz = c.z >> 4, k = cx + "," + cz;
    if (!seqs[k]) seqs[k] = rdq(hoverEx.salt_longs(cx * 16, cz * 16, salt, 64)).trim().split(" ");
    used[k] = used[k] || 0;
    let ls = BigInt.asUintN(64, BigInt(seqs[k][used[k]++])), alt = null;
    if (!c.table || (vf && vf.over(c))) continue;
    let unsure = pcs.slice(0, c.piece).some(q => q.el.t === "f" && (q.pos[0] >> 4) === cx && (q.pos[2] >> 4) === cz);
    if (unsure && vf) { const v = vf.chest(c); if (v) { ls = v[0]; alt = v[1]; unsure = false; } }   // 앞에 놓인 장식이 쓴 난수까지 셈
    new Uint8Array(hoverEx.memory.buffer, nb, 128).set(new TextEncoder().encode(c.table + "\0"));
    for (const [q, u] of alt === null ? [[ls, unsure ? "u" : "0"]] : [[ls, "0"], [alt, "b"]]) {
      out.push(`C|${c.table}|${c.x}|${c.z}|0|${u}|0|0|${c.y}`);
      out.push(rdq(hoverEx.loot_named(nb, Number(q & 0xffffffffn), Number(q >> 32n))).trim()); }
  }
  if (vf) vf.done();
  return out.join("\n");
}
let lastPieces = null;
// 평면도·상자 버튼을 보여 줄지: 자바·베드락 공용 판단 (판마다 되는 구조물만 다름)
function planOK(st) { return can("plan", st); }
// 베드락 시련의 회당: 자바 1.21.1 조각 데이터에서 빈 항아리 템플릿만 빠진 것 (월드 5개·회당 161곳 조각 전부 일치)
const planTN = st => jigFile(st) || PLAN_TN[st];
function lootOK(st) { return can("loot", st); }
function bedLootChests(st, x, z) {
  let list = bedSpots(mapState.lo, st, x, z).map(([tb, cx, cz, k, sx, sz]) => [tb, cx, undefined, cz, bedChunkSeed(mapState.lo, sx ?? cx >> 4, sz ?? cz >> 4, k) >>> 1]);
  if (st === 201 && hoverEx) {   // 던전: 그 던전을 다시 계산하면서 상자 자리·씨앗을 받음 (월드 던전 상자 115개 모두 일치)
    hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), 0);
    const n = bedDch(hoverEx, x, z), a = new Int32Array(hoverEx.memory.buffer, hoverEx.out_ptr(), n * 4).slice();
    list = []; for (let i = 0; i < n; i++) list.push(["simple_dungeon", a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3] >>> 0]);
  }
  if (st === 11 && hoverEx) {   // 오버월드의 폐허가 된 차원문 (월드 상자 359개: 자리 모두, 높이 349개, 씨앗 350개 일치)
    bedOP(hoverEx, mapState.lo, mapState.hi, x, z);
    const a = new Int32Array(hoverEx.memory.buffer, hoverEx.out_ptr(), 17); list = [["ruined_portal", a[6], a[7], a[8], a[5] >>> 0, -1, a[16]]];
  }
  if (st === 12 && hoverEx) {   // 네더의 폐허가 된 차원문: 네더 지형까지 계산해서 상자 자리·씨앗을 받음 (월드 상자 59개: 자리·높이 모두, 씨앗 55개 일치)
    hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), -1); hoverEx.bed_nportal(x, z);
    const a = new Int32Array(hoverEx.memory.buffer, hoverEx.out_ptr(), 10); list = [["ruined_portal", a[6], a[7], a[8], a[5] >>> 0, -1, a[9]]];
  }
  if (st === 27 || st === 18 || st === 21 || st === 121) list = bedPieceChests(st, structPieces(st, x, z), mapState.lo);
  return list.map(q => { const c = bedChest(q); if (q[6]) c.u = true; return c; });
}
function bedChest([tb, cx, cy, cz, seed]) {
    const c = { t: tb.includes("/") ? tb : "chests/" + tb, x: cx, z: cz, items: new Map(), rar: new Map() }; if (cy !== undefined) c.y = cy;
    if (seed < 0) { c.un = true; return c; }   // 순번을 알 수 없는 상자: 자리만
    for (const it of bedLootFill(tb, seed)) {
      let id = BED_ALIAS[it.id + ":" + it.data] || BED_ALIAS[it.id] || it.id.replace(/^record_/, "music_disc_"), name = koItem(id);
      if (it.ench) { if (id === "book") id = "enchanted_book"; name = koItem(id) + (it.en ? ` (${koEnch(it.en[0])}${ONE_LV.has(it.en[0]) ? "" : " " + ROMAN[it.en[1]]})` : " (enchantement choisi par le jeu à l'ouverture — imprévisible)"); }
      if (it.potion && it.potion !== "water_breathing") { const [, st2, ef] = /^(strong_)?(.*)$/.exec(it.potion), fk = { healing: "instant_health", nightvision: "night_vision", leaping: "jump_boost", swiftness: "speed" }[ef] || ef;
        if (id === "arrow") { id = "tipped_arrow"; name = koItem(id); }
        name += ` (${(typeof KO !== "undefined" && KO.f[fk]) || EFFECT_KO[fk] || fk}${st2 ? " II" : ""})`; }
      if (it.potion === "water_breathing") name = "Potion de respiration aquatique";
      if (id === "goat_horn" && it.data !== undefined) name += ` (${["Réflexion", "Chant", "Quête", "Sentiment"][it.data] || it.data})`;
      if (it.map) { const camp = /^abandoned_camp_(.*)/.exec(it.map); id = camp ? "abandoned_camp_map" : { buriedtreasure: "buried_treasure_map", trial_chambers: "buried_trial_chambers_map", jungle_temple: "jungle_pyramid_map", mansion: "woodland_mansion_map" }[it.map] || it.map + "_map";
        name = koItem(id) + (camp ? ` (${NAME[{ dappled_forest: 188, bamboo_jungle: 168, cherry_grove: 185, birch_forest: 27, flower_forest: 132, pale_garden: 186, swampland: 6, extreme_hills_plus_trees: 34 }[camp[1]]]})` : ""); }
      c.items.set(name, (c.items.get(name) || 0) + it.count); c.rar.set(name, itemRarity(id, !!it.ench && id !== "enchanted_book"));
    }
    return c;
}
// 베드락 고대 도시: 조각을 맞추면서 구한 상자 자리·씨앗으로 내용물 계산 (도시 중심 2번의 상자는 황금 사과 1개로 고정)
function bedACLoot(ch) {
  return ch.map(q => { if (q.kind < 2) return bedChest([BED_AC_TB[q.kind], q.x, q.y, q.z, q.seed]);
    const n = koItem("golden_apple"); return { t: "chests/ancient_city", x: q.x, y: q.y, z: q.z, items: new Map([[n, 1]]), rar: new Map([[n, itemRarity("golden_apple", false)]]) }; });
}
// 자바 던전: 게임과 같은 순서로 다시 계산해서 상자 자리와 씨앗을 받음 (26.4.1 월드 상자 289개 모두 일치)
function javaDungeonLoot(x, z, rdq) {
  javaNear(hoverEx, 201, x, z); const n = hoverEx.java_dchests(x, z); if (n < 1) return "";
  const a = new Int32Array(hoverEx.memory.buffer, hoverEx.out_ptr(), n * 5).slice(), nb = hoverEx.malloc(128), out = [];
  for (let i = 0; i < n * 5; i += 5) {
    new Uint8Array(hoverEx.memory.buffer, nb, 128).set(new TextEncoder().encode("chests/simple_dungeon\0"));
    out.push(`C|chests/simple_dungeon|${a[i]}|${a[i + 2]}|${BigInt.asIntN(64, BigInt(a[i + 4]) << 32n | BigInt(a[i + 3] >>> 0))}|0|0|0|${a[i + 1]}`, rdq(hoverEx.loot_named(nb, a[i + 3] >>> 0, a[i + 4] >>> 0)).trim());
  }
  hoverEx.free(nb);
  return out.join("\n");
}
// 베드락 버려진 야영지: 종류와 땅 높이는 엔진(bed_camp), 천막과 야영터는 자바와 같은 조립. 상자 씨앗은 새 방식 청크 난수라, 같은 청크에 시련의 회당 상자가 있으면 그만큼 먼저 씀 (월드 상자 67개 자리·높이·씨앗 모두 일치)
async function bedCampChests(x, z) {
  const J = await jigsawData(jigFile(26)), TC = await jigsawData(jigFile(25));
  return bedCampRaw(hoverEx, mapState.lo, mapState.hi, x, z, J.d, J.asm, TC.d, TC.asm).map(bedChestRaw);
}
function bedChestRaw(q) { BED_AT = q[5]; const c = bedChest(q); if (q[6]) c.u = true; if (c.y === undefined) delete c.y; return c; }
// 상자 목록 [표, x, y, z, 씨앗, 바이옴, 다를 수 있음]: 지도와 시드 찾기 일꾼이 같이 씀 (E = 계산 엔진)
function bedRect(E, st, x, z, r) { const n = E.structs_rect(st, x - r, z - r, x + r, z + r, 8), a = Array.from(new Int32Array(E.memory.buffer, E.rect_ptr(), Math.max(0, n) * 4)), o = []; for (let i = 0; i < a.length; i += 4) o.push([a[i], a[i + 2]]); return o; }
function bedCampRaw(E, lo, hi, x, z, D, asm, TD, tasm) {
  const used = {}, seed = BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0));
  const next = (a, b) => (used[a + "," + b] || (used[a + "," + b] = bedChunkLongs(lo, hi, a, b)))();
  E.set_seed_dim(lo, hi, E.mc_wd(), 0); const t = E.bed_camp(x, z); if (t < 0) return [];
  const h = new Int32Array(E.memory.buffer, E.out_ptr(), 1)[0];
  const ch = piecesChests(D, asm(seed, x >> 4, z >> 4, { startPool: "abandoned_camp/tent/" + BED_CAMP[t], y: 0, heightFn: () => h, projectStart: true, maxDepth: 3, maxDist: 116, pad: [10, 10] }) || []); if (!ch.length) return [];
  const tr = bedRect(E, 25, x, z, 180), ruin = bedRect(E, 24, x, z, 80).length > 0, bio = ch.map(c => E.biome_q(c.x, c.z, c.y));
  for (const [a, b] of tr) for (const c of piecesChests(TD, tasm(seed, a >> 4, b >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: TD.A }) || [])) next(c.x >> 4, c.z >> 4);
  return ch.map((c, i) => [c.table, c.x, c.y, c.z, next(c.x >> 4, c.z >> 4), bio[i], ruin]);
}
// 베드락 정글 피라미드: 상자 2개는 시작 청크 난수의 1513번째와 1525번째. 높이 = 12×15칸 땅 높이의 평균 - 3 (월드 29곳의 상자 58개 모두 일치)
function bedJungleRaw(E, lo, hi, x, z) {
  const X = x >> 4 << 4, Z = z >> 4 << 4; let h = 0;
  if (E) { E.set_seed_dim(lo, hi, E.mc_wd(), 0); for (let a = 0; a < 12; a++) for (let b = 0; b < 15; b++) h += E.wg_height(X + a, Z + b); h = Math.floor(h / 180) - 3; }   // 엔진을 안 주면 높이는 계산하지 않음
  return [[8, 3, 1513], [9, 10, 1525]].map(([a, b, k]) => ["jungle_temple", X + a, h, Z + b, bedChunkSeed(lo, X >> 4, Z >> 4, k) >>> 1]);
}
// 베드락 난파선: 배 모양마다 [길이, 상자 표시 칸 (상자 바로 위)…]. 순서는 SHIP_NAMES
// 상자를 놓는 차례: 표시 칸 좌표의 해시(좌표마다 FNV-1a를 섞은 값)를 8로 나눈 나머지가 같은 것끼리 나중 것이 앞으로 옴 (월드 난파선 77척 모두 일치)
function bedShipOrder(ps) { const o = [], b = ps.map(bedPosHash); b.forEach((v, i) => { const k = o.findIndex(q => b[q] === v); k < 0 ? o.push(i) : o.splice(k, 0, i); }); return o; }
// 모든 상자가 시작 청크의 난수를 씀: 4개 + (상자 수 - 1)개 다음부터, 보급·보물 상자는 (값 % 10 >= 5)일 때만 놓이고, 지도 상자는 늘 놓임. 높이 = 배 가운데 띠의 바다 바닥 평균 (월드 약 85% 정확, 언 바다는 빙산 때문에 틀림)
// 해변에 걸친 배는 난수를 하나 더 쓰고, 높이는 땅 높이로 재되 63보다 낮아지지 않음
function bedShipRaw(E, lo, hi, x, z) {
  const X = x >> 4 << 4, Z = z >> 4 << 4; E.set_seed_dim(lo, hi, E.mc_wd(), 0);
  const f = E.subtype_flag(7, x, z), r = f >> 6 & 3, T = BED_SHIP[(f & 31) % 10], len = T[0], M = T.slice(1), beach = f & 32 ? 1 : 0;
  const at = (a, b) => r === 0 ? [X + a, Z + b] : r === 1 ? [X + 15 - b, Z + a] : r === 2 ? [X + 15 - a, Z + 15 - b] : [X + b, Z + 15 - a];
  let h = 0; for (let a = 2; a < 7; a++) for (let b = (len >> 1) - 7; b < (len >> 1) + 8; b++) h += beach ? E.wg_height(...at(a, b)) : E.floor_at(...at(a, b), 1);
  const y0 = Math.ceil(h / 75 - 0.96) - ((f & 31) % 10 >= 1 && (f & 31) % 10 <= 3 ? 4 : 2), y = beach ? Math.max(63, y0) : y0, ps = d => M.map(([, a, b, c]) => { const [p, q] = at(a, c); return [p, y + d + b, q]; });
  const ice = !beach && [10, 50].includes(E.biome_q(X + 8, Z + 8, 62)), O = bedShipOrder(ps(0)), t = Math.ceil(h / 75 - 0.96) - (h / 75 - 0.96), sure = [t > 0.8 && !(beach && y === 63) ? -1 : 0, t < 0.2 && !(beach && y0 < 62) ? 1 : 0].concat(ice ? Array.from({ length: 19 }, (_, i) => i + 2) : []).every(d => bedShipOrder(ps(d)).join() === O.join());
  let k = 3 + beach + M.length; const out = [];
  for (const i of O) { if (M[i][0] !== "shipwreck_map" && bedChunkSeed(lo, X >> 4, Z >> 4, k++) % 10 < 5) continue;
    const [p, h2, q] = ps(0)[i]; out.push([i, [M[i][0], p, ice ? undefined : h2 - 1, q, bedChunkSeed(lo, X >> 4, Z >> 4, k++) >>> 1, -1, !sure]]); }
  return out.sort((a, b) => a[0] - b[0]).map(q => q[1]);
}
// 베드락 회당: 던전이 파고든 자리의 용기는 없어짐 (방 안과 벽, 바닥 위 4칸. 월드 8개의 틀린 용기 24개 중 19개가 이것)
function bedDug(L) {
  if (!GEO_J || !L.length) return L; const E = hoverEx, T = new Set(), D = []; let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const q of L) { a = Math.min(a, q.x); c = Math.max(c, q.x); b = Math.min(b, q.z); d = Math.max(d, q.z); for (const u of [-4, 4]) for (const v of [-4, 4]) T.add(((q.x + u - 8) >> 8) + "," + ((q.z + v - 8) >> 8)); }
  E.set_seed_dim(mapState.lo, mapState.hi, E.mc_wd(), 0); E.feat_win((a - 12) >> 4, (b - 12) >> 4, (c - 4) >> 4, (d - 4) >> 4);
  for (const t of T) { const [x, z] = t.split(",").map(Number), n = featTile(E, x, z), f = new Int32Array(E.memory.buffer, E.feat_ptr(), Math.max(0, n) * 4); for (let i = 0; i < f.length; i += 4) if ((f[i + 3] & 15) === 1) D.push([f[i], f[i + 1], f[i + 2], 3 + (f[i + 3] >> 12 & 1), 3 + (f[i + 3] >> 13 & 1)]); }
  E.feat_win(1, 0, 0, 0);
  return L.filter(q => !D.some(f => Math.abs(q.x - f[0]) <= f[3] && Math.abs(q.z - f[2]) <= f[4] && q.y >= f[1] && q.y <= f[1] + 3));
}
/* 자리별 확률 (자바, 청크가 만들어지는 순서): 엔진이 계산한 확률 × 순서를 안 타는 자리의 대조 비율. 자바담당.md 19~23번 */
const PROB_T = {"t": "Probabilité que ce soit exact dans le vrai monde du jeu", "here": "ici", "or": "ou ici", "dn": "Ce donjon se génère quel que soit le chunk généré en premier. Dans des mondes créés avec le serveur officiel, 542 donjons de ce type sur 543 existaient vraiment. Le type de créature correspondait pour 953 donjons sur 958 dans des mondes 26.4.", "dx": "Ce donjon peut ne pas se générer, selon l’ordre de génération des chunks. Si un chunk voisin passe avant, son puits de mine ou ses décorations de grotte modifient l’emplacement. La graine seule ne dit pas quel chunk passe en premier, d’où cette probabilité.", "sn": "Ce couloir d’araignées n’a qu’un seul emplacement possible pour le générateur. La valeur vient de 766 emplacements de ce type comparés dans des mondes générés avec 22 ordres de chunks différents.", "sx": "Chaque couloir d’araignées ne reçoit qu’un seul générateur. Ce couloir traverse plusieurs chunks, donc l’emplacement dépend du chunk généré en premier. La graine seule ne permet pas de le savoir. Le % du titre est la probabilité que ce couloir ait un générateur ; celui des coordonnées indique à quelle fréquence il se trouve à cet endroit.", "dl": "Le % à côté du nom est la probabilité que le coffre soit là si le donjon existe. Si son emplacement ou son contenu dépend de l’ordre de génération des chunks, chaque possibilité est affichée avec sa part. Parmi les coffres qui ne dépendent pas de l’ordre, 1 782 ont été comparés dans des mondes 26.4.", "cl": "Le % à côté du nom est la probabilité que le coffre soit là. Dans les chunks traversés par un couloir d’araignées, le coffre peut manquer ou changer d’emplacement ou de contenu selon l’ordre de génération des chunks. Dans ce cas, chaque possibilité est affichée avec sa part. Parmi les coffres qui ne dépendent pas de l’ordre, 659 ont été comparés dans des mondes 26.4."};
const PROB_K = { 201: 543 / 545, 100: .9935, c201: .9908, c15: .9931 };   // 던전, 거미 생성기, 던전 상자, 수레 상자
const pctTxt = p => new Intl.NumberFormat(document.documentElement.lang || "ko", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p);
const pctTag = p => `<b class="pct ${p >= .9 ? "hi" : p >= .6 ? "mid" : "lo"}" title="${PROB_T.t}">${pctTxt(p)}</b>`;
const splTag = p => `<b class="pct spl">${new Intl.NumberFormat(document.documentElement.lang || "ko", { style: "percent", maximumFractionDigits: 2 }).format(p)}</b>`;   // 후보 자리끼리 나뉘는 비율
const measTag = hit => { const m = measOf(hit.st, hit.flag); return !m ? "" : m[0] === m[1] ? pctTag(1).replace(/>[^<]*</, ">" + new Intl.NumberFormat(document.documentElement.lang || "ko", { style: "percent" }).format(1) + "<") : pctTag(m[0] / m[1]); };   // 대조 기록의 비율. 모두 맞은 것은 100% (자리마다 계산한 확률이 있으면 probFill이 덮어씀)
const probOK = st => can("prob", st) && !!hoverEx;
function probRead(E, st, x, y, z) {   // 던전(201): [확률], 거미 생성기(100): 후보마다 [x, y, z, 확률]. 못 구하면 null
  E.set_seed_dim(mapState.lo, mapState.hi, E.mc_wd(), 0);
  if (st === 201) { javaBeard(E, x >> 8 << 8, z >> 8 << 8, 256); const n = E.java_dprob(x >> 4, z >> 4, 0), a = new Int32Array(E.memory.buffer, E.out_ptr(), Math.max(0, n) * 5);
    for (let i = 0; i < a.length; i += 5) if (a[i] === x && a[i + 1] === y && a[i + 2] === z) return [[x, y, z, a[i + 4] / 1e6 * PROB_K[201]]]; return null; }
  javaBeard(E, (x >> 8 << 8) - 128, (z >> 8 << 8) - 128, 512); const n = E.java_spat(x, y, z), a = new Int32Array(E.memory.buffer, E.feat_ptr(), Math.max(0, n) * 5), o = [];
  for (let i = 0; i < a.length; i += 5) o.push([a[i], a[i + 1], a[i + 2], a[i + 3] / 1e6 * PROB_K[100]]); return o.length ? o : null;
}
async function probFill(pop, hit) {   // 설명 창을 먼저 띄우고 확률을 채움
  const el = pop.querySelector(".probn"); if (!el) return;
  await geoLoad(); await new Promise(r => setTimeout(r)); if (popHit !== hit || !el.isConnected) return;
  const st = hit.st; let r = null; if (javaLand(hoverEx)) try { r = probRead(hoverEx, st, hit.x, hit.y, hit.z); } catch (e) {}
  const pn = pop.querySelector(".inf .pctn"); if (!r) { if (pn && pn.textContent === "…") { const d = pn.closest("dd"); d.previousElementSibling.remove(); d.remove(); } return; } const sure = st === 201 ? r[0][3] > .999 * PROB_K[201] : r.length < 2; el.textContent = PROB_T[st === 201 ? sure ? "dn" : "dx" : sure ? "sn" : "sx"];
  const sum = r.reduce((a, c) => a + c[3], 0); if (pn) pn.innerHTML = pctTag(sum);   // 표의 정확도 = 있을 확률, 좌표 옆 = 있다면 그 자리일 비율
  if (r.length > 1) { const lab = (c, t) => `<span class="clab">${splTag(c[3] / sum)} ${t}</span>`, box = pop.querySelector(".cobox"); box.insertAdjacentHTML("beforebegin", lab(r[0], PROB_T.here));
    const note = pop.querySelector(".co .ynote") || box; note.insertAdjacentHTML("afterend", r.slice(1).sort((a, b) => b[3] - a[3]).map(c => `<span class="cand">${lab(c, PROB_T.or)}${coordBtn([`X ${c[0]}`, `Y ${c[1]}`, `Z ${c[2]}`], `${c[0]} ${c[1]} ${c[2]}`)}</span>`).join("")); wireCoord(pop); }
  placePop(pop);
}
// 상자의 확률. 엔진 줄 = 자리와 씨앗마다 하나. c.p = 있을 확률(던전 상자는 던전이 있을 때), c.cd = 순서에 따라 갈리는 후보 [그 후보일 비율, 상자]
function probRows(st, x, z) {
  const E = hoverEx; if (!javaLand(E)) return null; E.set_seed_dim(mapState.lo, mapState.hi, E.mc_wd(), 0); let n, w, s; const D = new Map();
  if (st === 201) { javaBeard(E, x >> 8 << 8, z >> 8 << 8, 256); const k = E.java_dprob(x >> 4, z >> 4, 0), d = new Int32Array(E.memory.buffer, E.out_ptr(), Math.max(0, k) * 5); for (let i = 0; i < d.length; i += 5) D.set([d[i], d[i + 1], d[i + 2]].join(), d[i + 4]);
    n = E.java_dcprob(x >> 4, z >> 4, -1); w = 9; s = 4; }
  else { javaBeard(E, (x >> 8 << 8) - 128, (z >> 8 << 8) - 128, 512); n = E.java_cprob(x >> 4, z >> 4, 0); w = 7; s = 5; }
  n = Math.max(0, n); const a = new Int32Array(E.memory.buffer, E.feat_ptr(), n * w), g = new Int32Array(E.memory.buffer, E.java_pgrp_ptr(), n * 2), L = [];
  for (let i = 0; i < n; i++) { const o = i * w, sd = BigInt.asIntN(64, BigInt(a[o + s + 1]) << 32n | BigInt(a[o + s] >>> 0)), all = st === 201 ? D.get([a[o + 6], a[o + 7], a[o + 8]].join()) || 1e6 : 1e6;
    L.push({ k: [a[o], a[o + 1], a[o + 2], sd].join(), x: a[o], y: a[o + 1], z: a[o + 2], sd, lo: a[o + s], hi: a[o + s + 1], g: g[i * 2], q: a[o + 3] / g[i * 2 + 1], p: Math.min(1, g[i * 2 + 1] / all) * PROB_K["c" + st] }); }
  return L;
}
function probMore(st, L, txt, rdq) {   // 보여 줄 상자와 갈리는 다른 후보를 "q" 줄로 덧붙임 (내용물까지)
  const T = st === 201 ? "chests/simple_dungeon" : "chests/abandoned_mineshaft", have = new Set(), out = [txt.trim()];
  for (const l of txt.split("\n")) { const f = l.split("|"); if (f[0] === "C") have.add([f[2], f[8], f[3], f[4]].join()); }
  const G = new Set(L.filter(r => have.has(r.k)).map(r => r.g)), E = hoverEx, nb = E.malloc(128);
  for (const r of L) if (G.has(r.g) && !have.has(r.k)) { new Uint8Array(E.memory.buffer, nb, 128).set(new TextEncoder().encode(T + "\0")); out.push(`C|${T}|${r.x}|${r.z}|${r.sd}|q|0|0|${r.y}`, rdq(E.loot_named(nb, r.lo, r.hi)).trim()); }
  E.free(nb); return out.join("\n");
}
function probChests(L, chests) {
  const M = new Map(L.map(r => [r.k, r])), more = []; for (let i = chests.length - 1; i >= 0; i--) if (chests[i].q) more.unshift(...chests.splice(i, 1));
  const at = c => M.get([c.x, c.y, c.z, c.sd].join());
  for (const c of chests) { const r = at(c); if (!r) continue; c.p = r.p; const o = more.filter(q => at(q).g === r.g && at(q).q >= .005); if (o.length) c.cd = [[r.q, c], ...o.map(q => [at(q).q, q]).sort((a, b) => b[0] - a[0])]; }
}
async function lootChests(st, x, z) {
  if (J264) await l264Ready().catch(() => {});
  if (!ED && (st === 15 || st === 27 || st === 201)) await geoLoad();
  if (typeof ED !== "undefined" && ED) {
    if (st === 26) return lootOK(26) ? bedCampChests(x, z) : [];
    if (st === 2 || st === 7) return !lootOK(st) ? [] : (st === 2 ? bedJungleRaw : bedShipRaw)(hoverEx, mapState.lo, mapState.hi, x, z).map(bedChestRaw);
    if (st === 201 || st === 11) await geoLoad();   // 회당·고대 도시 자료가 있어야 던전 둘레 땅이 맞음
    if (st !== 25 && st !== 13 && st !== 5 && st !== 19) return bedLootChests(st, x, z);
    const pcs = await planPieces(st, x, z), out = a => Object.assign(a, { pcs }); if (!lootOK(st)) return out([]);   // 조각은 결과에 붙여서 넘김 (다른 계산과 섞이지 않게)
    if (st === 5) return out(bedVillageChests((await jigsawData(jigFile(5))).d, pcs, mapState.lo, hoverEx).map(bedChestRaw));
    if (st === 19) return out(bedBastionChests((await jigsawData(jigFile(19))).d, pcs, mapState.lo).map(bedChest));
    if (st === 25) await geoLoad();
    return out(st === 13 ? bedACLoot(pcs.ch) : bedDug(bedTCChests((await jigsawData(jigFile(25))).d, pcs, mapState.lo, mapState.hi).map(bedChest)));
  }
  hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), mapState.dim);
  const rdq = q => { const u = new Uint8Array(hoverEx.memory.buffer, q); let n = 0; while (u[n]) n++; return new TextDecoder().decode(u.slice(0, n)); };
  let txt;
  lastPieces = null;
  if (st === 13) txt = ancientCityLoot(x, z, rdq);
  else if ((st === 5 || st === 25 || st === 19 || st === 26) && jigFile(st)) { const d = await jigsawData(jigFile(st)), vox = st === 5 && jigFile("v5") ? await villageBlocks().catch(() => null) : null; hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), mapState.dim); lastPieces = null; txt = jigsawLoot(st, d, x, z, rdq, vox); }
  else if (st === 201) txt = javaDungeonLoot(x, z, rdq);
  else if (st === 6 || st === 9) { txt = await (st === 9 ? mansionLoot : ruinLoot)(x, z, rdq); hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), mapState.dim); }
  else if (J264 && st === 4 && l264Ex) txt = l264Read(l264Ex, l264Ex.igloo(mapState.lo, mapState.hi, x, z));   // 이글루 26.4 표 (음반 Flurry)
  else { javaNear(hoverEx, st, x, z); txt = rdq(hoverEx.loot_struct(st === 121 ? 21 : st, x, z, 60)); }
  let PR = null; if (probOK(st) && st !== 100 && txt.trim()) try { const L = probRows(st, x, z); if (L) { txt = probMore(st, L, txt, rdq); PR = L; } } catch (e) {}
  const chests = []; let cur = null;   // "b" 줄은 앞 상자의 두 번째 후보
  for (const l of txt.split("\n")) {
    const f = l.split("|");
    if (f[0] === "C" && f[5] === "b" && cur) cur = cur.alt = { t: f[1], x: +f[2], z: +f[3], p: +f[6] / 1e6, items: new Map() };
    else if (f[0] === "C") chests.push(cur = { t: f[1], x: +f[2], z: +f[3], y: f[8], sd: f[4], q: f[5] === "q", u: f[5] === "u", items: new Map() });
    else if (f[0] === "I" && chests.length) {
      const id = f[1].replace("minecraft:", ""), cnt = +f[2];
      const ench = f[3] ? f[3].split(",").map(e => { const [k, lv] = e.split(":"); return koEnch(k) + (ONE_LV.has(k) ? "" : " " + (ROMAN[+lv] || lv)); }) : [];
      let name = koItem(id); if (id === "book" && ench.length) name = koItem("enchanted_book");
      let extra = "";
      if (f[4]) { const [en, dur] = f[4].replace("minecraft:", "").split(":"); const sec = Math.round(+dur / 20);
        extra = ` (${(typeof KO !== "undefined" && KO.f[en]) || EFFECT_KO[en] || en}${+dur > 1 ? ` ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : ""})`; }
      let tgt = 0;
      if (MAP_TARGET[id]) tgt = MAP_TARGET[id];
      else if (id === "map" && cur.t === "chests/shipwreck_map" && !cur.items.size) { tgt = 14; name = "Carte au trésor"; }   // 난파선 지도 상자의 첫 지도 = 땅에 묻힌 보물 지도
      if (tgt) { try { extra += mapTargetTxt(tgt, cur.x, cur.z); } catch (e) {} }
      const key = name + (ench.length ? " (" + ench.join(", ") + ")" : "") + extra;
      const m = cur.items; m.set(key, (m.get(key) || 0) + cnt);
      (cur.rar || (cur.rar = new Map())).set(key, itemRarity(id, ench.length > 0));
    }
  }
  if (PR) probChests(PR, chests);
  // 나란히 붙은 상자 두 칸은 게임에서 큰 상자 하나로 열려서 하나로 합침 (내용물도 합침)
  const isCh = c => /^chests\//.test(c.t) && c.t !== "chests/simple_dungeon" && !/abandoned_mineshaft|nether_bridge|stronghold_/.test(c.t) && !/barrel/.test(c.t) && c.y !== undefined;
  for (let i = 0; i < chests.length; i++) { const a = chests[i]; if (!isCh(a) || a.big) continue;
    for (let j = i + 1; j < chests.length; j++) { const b = chests[j];
      if (!isCh(b) || b.big || +b.y !== +a.y || Math.abs(b.x - a.x) + Math.abs(b.z - a.z) !== 1) continue;
      if (a.alt || b.alt) { const n = a.alt || { items: new Map(a.items), rar: new Map(a.rar) }, w = b.alt || b; for (const [k, v] of w.items) n.items.set(k, (n.items.get(k) || 0) + v); for (const [k, v] of w.rar || []) (n.rar || (n.rar = new Map())).set(k, v); a.alt = n; }
      a.big = true; a.x2 = b.x; a.z2 = b.z; if (b.u) a.u = true; if (b.t !== a.t) a.t2 = b.t;
      for (const [k, v] of b.items) a.items.set(k, (a.items.get(k) || 0) + v);
      chests.splice(j, 1); break; } }
  chests.pcs = lastPieces;
  return chests;
}
const escH = t => t.replace(/[<&]/g, c => c === "<" ? "&lt;" : "&amp;");
/* 아이템 희귀도 (자바 1.21 이후 기준): 0 보통(흰색) 1 고급(노랑) 2 희귀(하늘) 3 영웅(분홍)
 * 인챈트된 도구·갑옷은 한 단계 올라감 (보통·고급 → 희귀, 희귀 → 영웅). 인챈트된 책은 고급 */
const RARITY = (() => { const m = {};
  for (const k of ["enchanted_book", "experience_bottle", "heart_of_the_sea", "nether_star", "totem_of_undying", "nautilus_shell", "skeleton_skull", "wither_skeleton_skull", "zombie_head", "creeper_head", "piglin_head", "player_head",
    "skull_banner_pattern", "creeper_banner_pattern", "piglin_banner_pattern", "globe_banner_pattern", "netherite_upgrade_smithing_template", "coast_armor_trim_smithing_template", "dune_armor_trim_smithing_template",
    "wild_armor_trim_smithing_template", "sentry_armor_trim_smithing_template", "snout_armor_trim_smithing_template", "rib_armor_trim_smithing_template", "tide_armor_trim_smithing_template", "wayfinder_armor_trim_smithing_template",
    "raiser_armor_trim_smithing_template", "shaper_armor_trim_smithing_template", "host_armor_trim_smithing_template", "bolt_armor_trim_smithing_template", "flow_armor_trim_smithing_template", "trial_key", "ominous_trial_key",
    "music_disc_13", "music_disc_cat", "music_disc_blocks", "music_disc_chirp", "music_disc_far", "music_disc_mall", "music_disc_mellohi", "music_disc_stal", "music_disc_strad", "music_disc_ward", "music_disc_11", "music_disc_wait",
    "music_disc_5", "music_disc_relic", "music_disc_precipice", "music_disc_creator_music_box", "music_disc_otherside", "music_disc_flurry", "flow_banner_pattern", "guster_banner_pattern", "disc_fragment_5"]) m[k] = 1;
  for (const k of ["golden_apple", "enchanted_golden_apple", "beacon", "conduit", "end_crystal", "trident", "dragon_head", "ward_armor_trim_smithing_template", "eye_armor_trim_smithing_template", "vex_armor_trim_smithing_template",
    "spire_armor_trim_smithing_template", "music_disc_pigstep", "music_disc_creator", "mojang_banner_pattern"]) m[k] = 2;
  for (const k of ["elytra", "silence_armor_trim_smithing_template", "heavy_core", "dragon_egg", "mace"]) m[k] = 3;
  return m; })();
function itemRarity(id, enchanted) { const r = RARITY[id] || 0; if (!enchanted || id === "book" || id === "enchanted_book") return id === "book" && enchanted ? 1 : r; return r >= 2 ? 3 : 2; }
const SECRET_T = /secret_chest$/;   // 야영지의 숨겨진 상자: 눈에 띄는 색으로, 목록 맨 뒤에
function chestHtml(c) {
  const ul = o => { let r = "<ul>"; for (const [k, v] of o.items) { const rr = o.rar && o.rar.get(k) || 0; const kn = k.includes('<span class="d">→') ? k : escH(k); r += `<li${rr ? ` class="rar${rr}"` : ""}>${rr ? `<span class="nm">${kn}</span>` : kn}${v > 1 ? ` <span class="d">×${v}</span>` : ""}</li>`; }
    return r + (o.items.size ? "" : `<li class="d">${c.un ? "Contenu inconnu, car une plante a été placée avant" : "Vide"}</li>`) + `</ul>`; };
  let r = `<div class="lc${SECRET_T.test(c.t) ? " secret" : ""}"><b>${c.big ? "Grand " : ""}${escH(TABLE_KO[c.t] || c.t)}${c.t2 ? " + " + escH(TABLE_KO[c.t2] || c.t2) : ""}</b>${c.p !== undefined ? " " + pctTag(c.p) : ""} <span class="d">${c.y !== undefined ? `${c.x}, ${c.y}, ${c.z}` : `${c.x}, ${c.z}`}${c.big ? ` · ${c.x2}, ${c.z2} (coffre double)` : ""}${c.u && c.p === undefined ? " · peut être faux" : ""}${c.alt && ul(c) !== ul(c.alt) ? " · l’un des deux" : ""}</span>`;
  if (c.cd) {   // 청크 순서에 따라 갈리는 상자: 있을 확률은 이름 옆, 갈리는 비율은 후보 옆
    const xyz = q => `${q.x}, ${q.y}, ${q.z}`, H = c.cd.map(([, q]) => ul(q)), one = H.every(h => h === H[0]), pos = new Set(c.cd.map(([, q]) => xyz(q))).size < 2;
    r = `<div class="lc"><b>${escH(TABLE_KO[c.t] || c.t)}</b> ${pctTag(c.p)}${pos ? ` <span class="d">${xyz(c)}</span>` : ""}`;
    return r + c.cd.map(([p, q], i) => `<div class="cdr">${splTag(p)}${pos ? "" : ` ${PROB_T[i ? "or" : "here"]} <span class="d">${xyz(q)}</span>`}</div>${one && i < c.cd.length - 1 ? "" : H[i]}`).join("") + `</div>`; }
  const A = ul(c), B = c.alt ? ul(c.alt) : A;
  return r + (A === B ? A : [A, B].map((h, i) => `<div class="d">Option ${i + 1}${c.alt.p ? " " + splTag(i ? c.alt.p : 1 - c.alt.p) : ""}</div>${h}`).join("")) + `</div>`;
}
async function lootHtml(st, x, z) {
  const chests = await lootChests(st, x, z);
  if (!chests.length) return `<div class="loot"><span class="d">${ED && st === 7 && lootOK(7) ? "Ce navire n’a pas de coffre. Les coffres de ravitaillement et au trésor n’apparaissent qu’environ une fois sur deux." : st === 4 ? "Cet igloo n’a pas de sous-sol, donc pas de coffre." : !ED && (st === 11 || st === 12) ? "L’emplacement du coffre est sous la lave, il n’y a donc pas de coffre." : "Aucun coffre calculable."}</span></div>`;
  let h = `<div class="loot">`;
  const one = chestHtml;
  const minor = c => /^pots\/|dispenser/.test(c.t);   // 시련의 회당 항아리·발사기는 접어 둠
  const main = chests.filter(c => !minor(c)), sec = c => SECRET_T.test(c.t);
  [...main.filter(c => !sec(c)), ...main.filter(sec)].forEach(c => h += one(c));
  const mn = chests.filter(minor);
  if (mn.length) h += `<details><summary class="d">Pots décorés et distributeurs ${mn.length}</summary>${mn.map(one).join("")}</details>`;
  if (st === 27 && !ED) h += `<p class="d">Les coffres des salles qui recoupent une mine, une géode d’améthyste ou un donjon peuvent être faux (309 coffres sur 315 concordent dans des mondes 26.4).</p>`;
  if (ED && st === 13) h += `<p class="d">Les coffres d'un chunk où du sculk a été placé en premier peuvent avoir un contenu différent.</p>`;
  if (probOK(st) && chests.some(c => c.p !== undefined)) h += `<p class="d">${PROB_T[st === 201 ? "dl" : "cl"]}</p>`;
  else if (!ED && st === 201) h += `<p class="d">Les coffres de donjon peuvent manquer ou être faux si le calcul du terrain diffère un peu ou si une autre structure les recouvre (1 688 coffres sur 1 699 dans les donjons trouvés dans des mondes 26.4 concordent en position et en contenu).</p>`;
  if (!ED && st === 7 && chests.some(c => c.alt)) h += `<p class="d">Le contenu d’une épave échouée dépend de l’ordre de génération de ses chunks : chaque coffre contient l’un de deux résultats. La graine seule ne permet pas de savoir lequel, les deux sont donc affichés (les 934 coffres issus du code du serveur correspondaient tous à l’un des deux). Le % indique la part de chaque option. Si les coffres sont dans des chunks différents, l’option 2 ne peut concerner que les coffres d’un seul chunk.</p>`;
  if (ED && st === 7) h += `<p class="d">La hauteur des coffres d’épave peut varier de 1 ou 2 blocs. Dans les océans gelés, les icebergs la rendent inconnue : seuls X et Z sont affichés.</p>`;
  if (ED && st === 201) h += `<p class="d">Les coffres de donjon peuvent manquer ou être faux si le calcul du terrain diffère un peu du monde réel (1 065 coffres sur 1 080 dans les donjons trouvés dans des mondes 26.71 concordent en position et en contenu).</p>`;
  if (ED) h += `<p class="d">Bedrock : le contenu correspond aux coffres ouverts dans de vrais mondes. Les enchantements des livres et de l'équipement sont choisis par le jeu à l'ouverture du coffre, ils sont donc imprévisibles. Les coffres déjà ouverts ou cassés peuvent différer.</p>`;
  if (st === 15 && !chests.some(c => c.p !== undefined)) h += `<p class="d">${!ED && verIn("1.18~") ? "Les coffres en wagonnet des mines sont calculés avec les grottes et l’eau alentour. Dans des mondes 26.4, 322 sur 331 concordaient en position et en contenu." : "Les wagonnets de stockage des mines dépendent du terrain voisin, comme les grottes et l’eau ; lors des tests sur de vrais mondes, seuls 3 sur 4 environ correspondaient."}</p>`;
  if (st === 13 || st === 25) h += `<p class="d">${st === 13 ? "Cité antique" : "Chambres des épreuves"} coffres ${chests.length} (coordonnées x, y, z). Les coffres déjà ouverts ou cassés peuvent différer.</p>`;
  if (st === 5) h += `<p class="d">Coffres du village  ${chests.length} (coordonnées x, y, z).${MCV < 22 ? " Les villages suivent la hauteur du sol, donc sur des pentes raides la position ou le contenu peuvent être faux." : ""}${ED ? " Le calcul tient compte de la façon dont le jeu façonne le sol autour des maisons et des plantes placées avant les coffres. Les coffres placés après un cactus ou des buissons à baies peuvent varier et sont signalés." : jigFile("v5") ? " Les décorations placées avant un coffre, comme les arbres et les tas de foin, sont aussi calculées. Si un coffre dépend du chunk voisin, les deux options sont affichées." : " Les coffres des tronçons où des arbres ou des fleurs ont été placés avant peuvent être faux."}</p>`;
  return h + `</div>`;
}
// 평면도: 조립한 조각을 위에서 내려다본 배치도로 그리고, 상자를 누르면 내용물
const PLAN = { on: false };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };   // 저장소를 막아 둔 브라우저에서도 멈추지 않게
// 평면도 방 이름 (자바·베드락 공용: 두 판 모두 같은 조각 이름을 씀)
const PLAN_LABEL = { NeMT: "Blaze", SHPR: "Portail de l'End" };
function planLabel(p) { const n = p.el && p.el.l || ""; if (PLAN_LABEL[n]) return PLAN_LABEL[n]; if (p._st === 21 && /ship/.test(n)) return "Navire de l’End"; return ""; }
function planColor(st, p) {
  if (st === 18) { const n = p.el.l; return n === "NeCSR" ? "#3f7a4a" : n === "NeMT" ? "#d0772c" : /NeSC[LR]T/.test(n) ? "#c9a227" : /^NeSC|NeCCS|NeCTB|NeCE/.test(n) ? "#5a4646" : "#7a2e2e"; }
  if (st === 19) { const n = p.el.l || ""; return /treasure/.test(n) ? "#d4a13a" : /hoglin_stable/.test(n) ? "#9a5a3a" : /bridge/.test(n) ? "#6b6f78" : /units/.test(n) ? "#7a4a8a" : "#5d636b"; }
  if (st === 21) { const n = p.el.l || ""; return /ship/.test(n) ? "#c9a227" : /bridge/.test(n) ? "#6b6f78" : /tower|fat_tower/.test(n) ? "#9b6bb0" : "#7a4a8a"; }
  if (st === 27) { const n = p.el.l; return n === "SHPR" ? "#2fa37a" : n === "SHLi" ? "#8a5a2b" : n === "SHCC" ? "#c9a227" : n === "SHPH" ? "#b0563f" : n === "SHRC" ? "#4a6fa5" : /SHSD|SHSSD/.test(n) ? "#7a7f86" : "#5d636b"; }
  if (st === 15) return MS_COL[p.el.ms];
  if (st === 8) return MON_COL[p.el.l];
  if (st === 9) { const n = p.el.l; return /1x1_as|1x2_s|2x2_s/.test(n) ? "#c0507a" : /stairs/.test(n) ? "#c9a227" : /^[12]x/.test(n) ? "#4f9a5b" : /corridor|carpet/.test(n) ? "#8a7a5a" : "#6b7680"; }
  if (st === 24) { const n = p.el.l || ""; return /roads\//.test(n) ? "#8a7a5a" : /decor\//.test(n) ? "#6b7680" : /tower\/tower_/.test(n) ? "#d4a13a" : "#a0613a"; }
  if (st === 10) { const n = p.el.l || ""; return p.el.t === "l" ? "#d4a13a" : /tent/.test(n) ? "#4f9a5b" : /cage/.test(n) ? "#5a6f8a" : "#8a7a5a"; }
  if (st === 26) return /\/tent\//.test(p.el.l || "") ? "#d4a13a" : "#4f9a5b";
  const n = p.el.t === "s" ? p.el.l : p.el.t === "l" ? (p.el.e[0].l || "") : "";
  if (st === 13) return /city_center\/walls|\/walls\//.test(n) ? "#4a5560" : /city_center/.test(n) ? "#7b5cc4" : /entrance/.test(n) ? "#9a7b4f" : "#2f8f8a";
  if (st === 25) return /spawner/.test(n) ? "#d04a4a" : /chambers\/chamber/.test(n) ? "#c97b3a" : /intersection/.test(n) ? "#4f9a5b" : /hallway|corridor/.test(n) ? "#5a6f8a" : /reward|vault/.test(n) ? "#d4b13a" : "#6b7680";
  return /streets|terminators/.test(n) ? "#8a7a5a" : /town_centers/.test(n) ? "#d4a13a" : /houses/.test(n) ? "#a0613a" : "#6b7680";
}
const PLAN_NAME = { 18: "Forteresse du Nether", 13: "Cité antique", 25: "Chambres des épreuves", 5: "Village", 15: "Mine abandonnée", 27: "Fort", 19: "Vestiges de bastion", 21: "Cité de l’End" };
for (const s of STRUCTS) if (s.id === 10 || s.id === 24 || s.id === 26 || [1, 2, 3, 4, 6, 7, 8, 9, 11].includes(s.id)) PLAN_NAME[s.id] = s.name;
function chestColor(t) { return /pots\//.test(t) ? "#e58fb0" : /dispenser/.test(t) ? "#9aa3ab" : /barrel/.test(t) ? "#b07a3a" : "#ffd54a"; }
const PLAN_TN = { 13: "ancient_city", 25: "trial_chambers", 5: "village", 19: "bastion", 21: "end_city", 10: "pillager_outpost", 24: "trail_ruins", 26: "abandoned_camp", 1: "fixed", 2: "fixed", 3: "fixed", 4: "fixed", 7: "fixed", 6: "fixed", 11: "fixed", 9: "mansion" };
const PLAN_TOP = new Set([8, 9, 5, 10, 26, 1, 2, 3, 4, 7, 6, 11]);   // 땅 위에 있는 구조물: 주변 지형을 위에서 본 땅으로 그림
// 조각만 조립 (상자 계산 없이) — 겹침 판단용
// 모양이 정해진 구조물 (사막·정글 피라미드, 늪 오두막, 이글루, 난파선): 방향은 청크 난수의 첫 값. 26.4.1 게임 코드의 470곳과 방향·자리가 모두 같음
const PLAN_FIX = new Set([1, 2, 3, 4, 7, 6, 11, 8, 9]), FIX_PIVOT = { "igloo/top": [3, 5], "igloo/middle": [1, 1], "igloo/bottom": [3, 7] };
const SHIP_TPL = i => (i % 10 === 0 ? "with_mast" : ["upsidedown", "sideways", "rightsideup"][Math.floor((i % 10 - 1) / 3)] + "_" + ["full", "fronthalf", "backhalf"][(i % 10 - 1) % 3]) + (i >= 10 ? "_degraded" : "");
const SHIP_ID = {}; for (let i = 0; i < 20; i++) SHIP_ID["shipwreck/" + SHIP_TPL(i)] = i;
async function fixedPieces(st, x, z) {
  const T = (await jigsawData("fixed")).d.T, E = hoverEx, lo = mapState.lo, hi = mapState.hi; E.set_seed_dim(lo, hi, E.mc_wd(), 0); x = x >> 4 << 4; z = z >> 4 << 4;
  const r = new JRandom(0n); r.setLargeFeatureSeed(BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)), x >> 4, z >> 4); const k = r.nextInt(4);
  const area = (X, Z, w, l, f) => { let s = 0, m = 1e9; for (let i = 0; i < w; i++) for (let j = 0; j < l; j++) { const h = f(X + i, Z + j); s += h; m = Math.min(m, h); } return [Math.floor(s / (w * l)), m]; }, top = (a, b) => E.wg_height(a, b);
  const first3 = salt => { const q = E.salt_longs(x, z, salt, 1), u = new Uint8Array(E.memory.buffer, q); let n = 0; while (u[n]) n++; return Number((BigInt.asUintN(64, BigInt(new TextDecoder().decode(u.slice(0, n)).trim().split(" ")[0])) >> 33n) % 3n); };
  if (st < 4) { const l = ["", "desert_pyramid", "jungle_temple", "swamp_hut"][st] + "/" + k, t = T[l], [w, h, d] = t.s, [mean, low] = area(x, z, w, d, top), y = (st === 1 ? low - first3(40019) : mean) + t.y;   // 사막은 가장 낮은 땅에서 0~2칸 아래, 나머지는 평균
    return [{ el: { t: "s", l, pr: "r" }, pos: [x, y, z], rot: 0, bb: [x, y, z, x + w - 1, y + h - 1, z + d - 1], depth: 0 }]; }
  const put = (l, px, py, pz) => { const t = T[l], [a, b] = FIX_PIVOT[l] || [4, 15], [w, h, d] = t.s, o = [[0, 0], [a + b, b - a], [2 * a, 2 * b], [a - b, a + b]][k], pos = [px + o[0], py + t.y, pz + o[1]], e = [[w - 1, d - 1], [1 - d, w - 1], [1 - w, 1 - d], [d - 1, 1 - w]][k];
    return { el: { t: "s", l, pr: "r" }, pos, rot: k, bb: [Math.min(pos[0], pos[0] + e[0]), pos[1], Math.min(pos[2], pos[2] + e[1]), Math.max(pos[0], pos[0] + e[0]), pos[1] + h - 1, Math.max(pos[2], pos[2] + e[1])], depth: 0 }; };
  if (st === 4) { const q = [[3, 0], [8, 5], [3, 10], [-2, 5]][k], y = top(x + q[0], z + q[1]) - 91; return structPieces(4, x, z).filter((p, i, q) => !(/middle/.test(p.el.l) && /bottom/.test((q[i + 1] || p).el.l))).map(p => put(p.el.l, p.pos[0], p.pos[1] + y, p.pos[2])); }   // 문 앞의 땅 높이에 맞춤
  const f = E.subtype_flag(7, x, z), l = "shipwreck/" + SHIP_TPL(f & 31); if (!T[l]) return []; const [w, h, d] = T[l].s, g = area(x, z, w, d, f & 32 ? top : (a, b) => E.floor_at(a, b, 0));
  return [put(l, x, f & 32 ? g[1] - Math.floor(h / 2) - first3(40036) : g[0], z)];
}
async function fixedChestY(ch, pcs) {   // 상자 높이: 조각 안의 상자 칸에서
  const T = (await jigsawData("fixed")).d.T;
  for (const c of ch) for (const p of pcs) for (const [a, b, d] of T[p.el.l].c) { const q = [[a, d], [-d, a], [-a, -d], [d, -a]][p.rot]; if (p.pos[0] + q[0] === c.x && p.pos[2] + q[1] === c.z) c.y = p.pos[1] + b; }
  return ch;
}
const posSeed = (x, y, z) => { let l = BigInt(Math.imul(x, 3129871)) ^ BigInt.asIntN(64, BigInt(z) * 116129781n) ^ BigInt(y); l = BigInt.asIntN(64, l * l * 42317861n + l * 11n); return l >> 16n; };   // 좌표로 정해지는 난수 씨앗: 조각의 블록이 무너졌는지
const kept = (x, y, z, it) => new JRandom(posSeed(x, y, z)).next(24) / 16777216 <= it;
async function ruinPieces(x, z) {   // 바다 폐허: 큰 것이면 둘레에 작은 것 4~8개 (OceanRuinPieces). 26.4.1 게임 코드의 120곳과 종류·방향·가로 자리가 모두 같음
  const T = (await jigsawData("fixed")).d.T, E = hoverEx, lo = mapState.lo, hi = mapState.hi; E.set_seed_dim(lo, hi, E.mc_wd(), 0); x = x >> 4 << 4; z = z >> 4 << 4;
  const r = new JRandom(0n); r.setLargeFeatureSeed(BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)), x >> 4, z >> 4); const flo = () => r.next(24) / 16777216, warm = E.subtype_flag(6, x, z) & 1, out = [], n = (a, b) => r.nextInt(b - a + 1) + a, fl = (a, b) => E.floor_at(a, b, 0), turn = (a, b, k) => [[a, b], [-b, a], [-a, -b], [b, -a]][k];
  const add = (px, pz, k, big) => {
    const i = r.nextInt(big ? 4 : 8), l = "underwater_ruin/", num = (big && !warm ? [1, 2, 3, 8] : big ? [4, 5, 6, 7] : [1, 2, 3, 4, 5, 6, 7, 8])[i], b = big ? "big_" : "", names = warm ? [l + b + "warm_" + num] : ["brick_", "cracked_", "mossy_"].map(q => l + b + q + num), put = new Set();
    for (const [v, nm] of names.entries()) {
      const [w, h, d] = T[nm].s, e = turn(w - 1, d - 1, k), y = fl(px, pz), it = Math.fround(v ? [0, .7, .5][v] : big ? .9 : .8); let low = 512, area = 0;   // 바닥이 많이 패였으면 가장 낮은 곳으로 내림. 앞 겹의 블록도 바닥으로 셈
      for (let a = Math.min(0, e[0]); a <= Math.max(0, e[0]); a++) for (let c = Math.min(0, e[1]); c <= Math.max(0, e[1]); c++) { let q = y - 1; const g = fl(px + a, pz + c) - 1; while (q > g && !put.has([px + a, q, pz + c].join())) q--; low = Math.min(low, q); if (q < y - 3) area++; }
      const Y = (y - 1 - low > 2 && area > Math.abs(e[0]) - 2 ? low + 1 : y) + T[nm].y, Q = T[nm].q;
      for (let i = 0; i < Q.length; i += 4) { const [a, c] = turn(Q[i], Q[i + 1], k); for (let t = 0; t < Q[i + 3]; t++) if (kept(px + a, Y + Q[i + 2] - t, pz + c, it)) put.add([px + a, Y + Q[i + 2] - t, pz + c].join()); }
      out.push({ el: { t: "s", l: nm, pr: "r", it }, pos: [px, Y, pz], rot: k, bb: [Math.min(px, px + e[0]), Y, Math.min(pz, pz + e[1]), Math.max(px, px + e[0]), Y + h - 1, Math.max(pz, pz + e[1])], depth: out.length }); } };
  const k = r.nextInt(4), big = flo() <= Math.fround(.3); add(x, z, k, big);
  if (big && flo() <= Math.fround(.9)) { const c = turn(15, 15, k), X = Math.min(x, x + c[0]), Z = Math.min(z, z + c[1]), P = [];
    for (const [a, b, c2, d, e, f] of [[-16, 1, 8, 16, 1, 7], [-16, 1, 8, 0, 1, 7], [-16, 1, 8, -16, 4, 8], [0, 1, 7, 16, 1, 7], [0, 1, 7, -16, 4, 6], [16, 1, 7, 16, 3, 8], [16, 1, 7, 0, 1, 7], [16, 1, 7, -16, 4, 8]]) { const u = X + a + n(b, c2); P.push([u, Z + d + n(e, f)]); }
    for (let i = n(4, 8); i > 0; i--) if (P.length) { const [px, pz] = P.splice(r.nextInt(P.length), 1)[0], q = r.nextInt(4), e = turn(5, 6, q); if (Math.max(px, px + e[0]) < X || Math.min(px, px + e[0]) > X + 15 || Math.max(pz, pz + e[1]) < Z || Math.min(pz, pz + e[1]) > Z + 15) add(px, pz, q, false); } }
  return out;
}
async function portalPieces(x, z) {   // 오버월드의 폐허가 된 차원문: 모양·방향·높이는 엔진(rp_frame)이 계산
  const T = (await jigsawData("fixed")).d.T, E = hoverEx; E.set_seed_dim(mapState.lo, mapState.hi, E.mc_wd(), 0); x = x >> 4 << 4; z = z >> 4 << 4; if (E.rp_frame(x, z) < 0) return [];
  const o = new Int32Array(E.memory.buffer, E.out_ptr(), 128), t = o[102], k = o[106], m = o[107], y = o[100], l = "ruined_portal/" + (t < 10 ? "portal_" + (t + 1) : "giant_portal_" + (t - 9)) + (m ? "/m" : ""), [w, h, d] = T[l].s, a = w >> 1, b = d >> 1, R = (u, v) => [[u, v], [a + b - v, b - a + u], [2 * a - u, 2 * b - v], [a - b + v, a + b - u]][k];
  const q = R(m ? 1 - w : 0, 0), pos = [x + q[0], y + T[l].y, z + q[1]], e = [[w - 1, d - 1], [1 - d, w - 1], [1 - w, 1 - d], [d - 1, 1 - w]][k];
  return [{ el: { t: "s", l, pr: "r" }, pos, rot: k, bb: [Math.min(pos[0], pos[0] + e[0]), pos[1], Math.min(pos[2], pos[2] + e[1]), Math.max(pos[0], pos[0] + e[0]), pos[1] + h - 1, Math.max(pos[2], pos[2] + e[1])], depth: 0 }];
}
async function ruinLoot(x, z, rdq) {   // 바다 폐허의 상자: 조각을 놓는 차례대로 청크마다 난수를 하나씩. 같은 자리에 겹쳐 놓이면 나중 것 (26.4.1 게임 코드의 상자와 비교)
  const T = (await jigsawData("fixed")).d.T, E = hoverEx, pcs = await ruinPieces(x, z), warm = E.subtype_flag(6, x, z) & 1, S = {}, at = new Map(), nb = E.malloc(128), out = [];
  for (const p of pcs) for (const [a, b, d] of T[p.el.l].c) { const q = [[a, d], [-d, a], [-a, -d], [d, -a]][p.rot], X = p.pos[0] + q[0], Z = p.pos[2] + q[1], k = (X >> 4) + "," + (Z >> 4); S[k] = S[k] || rdq(E.salt_longs(X >> 4 << 4, Z >> 4 << 4, warm ? 40026 : 40025, 40)).trim().split(" ");
    const key = [X, p.pos[1] + b, Z].join(); at.delete(key); at.set(key, ["chests/underwater_ruin_" + (/big_/.test(p.el.l) ? "big" : "small"), BigInt.asUintN(64, BigInt(S[k].shift()))]); }
  for (const [k, [t, s]] of at) { const [X, Y, Z] = k.split(","); new Uint8Array(E.memory.buffer, nb, 128).set(new TextEncoder().encode(t + "\0")); out.push(`C|${t}|${X}|${Z}|${BigInt.asIntN(64, s)}|0|0|0|${Y}`, rdq(E.loot_named(nb, Number(s & 0xffffffffn), Number(s >> 32n))).trim()); }
  E.free(nb); lastPieces = pcs; return out.join("\n");
}
/* 삼림 대저택: 11×11칸(한 칸 8블록)에 복도를 뻗고 방을 나눈 뒤 조각을 놓음. 방향 0 북 1 동 2 남 3 서, 회전 수는 시계 방향.
   칸: 0 빔 1 복도 2 방 3 시작 방 5 막힘. 방 값: 1<<16 작은 방, 1<<17 긴 방, 1<<18 큰 방 | 1<<20 기준 칸 | 1<<21 문 | 1<<22 계단 | 1<<23 복도로 봄 | 방 번호 */
function mansionLayout(r) {
  const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], N = 11, out = [], coin = () => r.next(1) !== 0;
  const grid = () => { const a = new Int32Array(N * N), ok = (x, y) => x >= 0 && y >= 0 && x < N && y < N; return { get: (x, y) => ok(x, y) ? a[y * N + x] : 5, set: (x, y, v) => { if (ok(x, y)) a[y * N + x] = v; }, fill(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v); }, on0(x, y, v) { if (this.get(x, y) === 0) this.set(x, y, v); }, edge(x, y, v) { return [0, 1, 2, 3].some(d => this.get(x + DX[d], y + DZ[d]) === v); } }; };
  const house = (g, x, y) => { const v = g.get(x, y); return v >= 1 && v <= 4; }, each = f => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x, y); };
  const corridor = (g, x, y, h, depth) => {
    if (depth <= 0) return; const hx = DX[h], hz = DZ[h]; g.set(x, y, 1); g.on0(x + hx, y + hz, 1);
    for (let t = 0; t < 8; t++) { const d = [2, 3, 0, 1][r.nextInt(4)]; if (d === (h + 2) % 4) continue; if (d === 1 && coin()) continue; const nx = x + hx, ny = y + hz;
      if (g.get(nx + DX[d], ny + DZ[d]) === 0 && g.get(nx + DX[d] * 2, ny + DZ[d] * 2) === 0) { corridor(g, nx + DX[d], ny + DZ[d], d, depth - 1); break; } }
    const a = (h + 1) % 4, b = (h + 3) % 4; for (const [u, v] of [[DX[a], DZ[a]], [DX[b], DZ[b]], [hx + DX[a], hz + DZ[a]], [hx + DX[b], hz + DZ[b]], [hx * 2, hz * 2], [DX[a] * 2, DZ[a] * 2], [DX[b] * 2, DZ[b] * 2]]) g.on0(x + u, y + v, 2); };
  const tidy = g => { for (let again = true; again;) { again = false; each((x, y) => { if (g.get(x, y)) return; const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([u, v]) => house(g, x + u, y + v)).length, c = [[1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([u, v]) => house(g, x + u, y + v)).length; if (n >= 3 || (n === 2 && c <= 1)) { g.set(x, y, 2); again = true; } }); } };
  const rooms = (from, g) => { const L = []; each((x, y) => { if (from.get(x, y) === 2) L.push([x, y]); }); for (let i = L.length; i > 1; i--) { const k = r.nextInt(i); [L[i - 1], L[k]] = [L[k], L[i - 1]]; }
    let id = 10; for (const [x, y] of L) { if (g.get(x, y)) continue; const free = (u, v) => g.get(x + u, y + v) === 0 && from.get(x + u, y + v) === 2; let x0 = x, x1 = x, y0 = y, y1 = y, ty = 1 << 16;
      const q = [[1, 1], [-1, 1], [-1, -1]].find(([u, v]) => free(u, 0) && free(0, v) && free(u, v)), s = q ? null : [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([u, v]) => free(u, v)), e = q || s; if (e) { if (e[0] > 0) x1++; if (e[0] < 0) x0--; if (e[1] > 0) y1++; if (e[1] < 0) y0--; ty = q ? 1 << 18 : 1 << 17; }
      let dx = coin() ? x0 : x1, dy = coin() ? y0 : y1, door = 1 << 21; const fx = () => { dx = dx === x0 ? x1 : x0; }, fy = () => { dy = dy === y0 ? y1 : y0; }, no = () => !from.edge(dx, dy, 1);
      if (no()) { fx(); fy(); if (no()) { fy(); if (no()) { fx(); fy(); if (no()) { door = 0; dx = x0; dy = y0; } } } }
      for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) g.set(a, b, (a === dx && b === dy ? 1 << 20 | door : 0) | ty | id); id++; } };
  const EX = 7, EY = 4, base = grid(), third = grid(), fl = [grid(), grid(), grid()], isId = (f, x, y, id) => (fl[f].get(x, y) & 65535) === id, dir12 = (f, x, y, id) => [0, 1, 2, 3].find(d => isId(f, x + DX[d], y + DZ[d], id));
  base.fill(EX, EY, EX + 1, EY + 1, 3); base.fill(EX - 1, EY, EX - 1, EY + 1, 2); base.fill(EX + 2, EY - 2, EX + 3, EY + 3, 5); base.fill(EX + 1, EY - 2, EX + 1, EY - 1, 1); base.fill(EX + 1, EY + 2, EX + 1, EY + 3, 1); base.set(EX - 1, EY - 1, 1); base.set(EX - 1, EY + 2, 1); base.fill(0, 0, 11, 1, 5); base.fill(0, 9, 11, 11, 5);
  corridor(base, EX, EY - 2, 3, 6); corridor(base, EX, EY + 3, 3, 6); corridor(base, EX - 2, EY - 1, 3, 3); corridor(base, EX - 2, EY + 2, 3, 3); tidy(base); rooms(base, fl[0]); rooms(base, fl[1]); for (const f of [0, 1]) fl[f].fill(EX + 1, EY, EX + 1, EY + 1, 1 << 23);
  { const C = []; each((x, y) => { const v = fl[1].get(x, y); if ((v & 0xF0000) === 1 << 17 && v & 1 << 21) C.push([x, y]); }); const none = () => third.fill(0, 0, N, N, 5);   // 3층: 2층의 긴 방 하나를 계단으로 골라 그 위에서 복도를 뻗음
    if (!C.length) none(); else { const [x, y] = C[r.nextInt(C.length)], v = fl[1].get(x, y); fl[1].set(x, y, v | 1 << 22); const d = dir12(1, x, y, v & 65535), ex = x + DX[d], ey = y + DZ[d];
      each((a, b) => { if (!house(base, a, b)) third.set(a, b, 5); else if (a === x && b === y) third.set(a, b, 3); else if (a === ex && b === ey) { third.set(a, b, 3); fl[2].set(a, b, 1 << 23); } });
      const P = [0, 1, 2, 3].filter(k => third.get(ex + DX[k], ey + DZ[k]) === 0); if (!P.length) { none(); fl[1].set(x, y, v); } else { const k = P[r.nextInt(P.length)]; corridor(third, ex + DX[k], ey + DZ[k], k, 4); tidy(third); } } }
  rooms(third, fl[2]);
  // 조각 놓기. 자리는 [동쪽, 높이, 남쪽] (입구가 기준), 마지막에 전체를 돌림
  const go = (p, d, n) => [p[0] + DX[d & 3] * n, p[1], p[2] + DZ[d & 3] * n], up = (p, n) => [p[0], p[1] + n, p[2]], at = (x, y, h) => [(x - EX - 1) * 8, h, 8 + (y - EY - 1) * 8], add = (n, p, k = 0, m = 0) => out.push([n, p, k & 3, m]);   // m: 1 앞뒤(x) 뒤집기, 2 왼쪽 오른쪽(z) 뒤집기
  const wall = w => { add(w.t, go(w.p, 1 + w.k, 7), w.k); w.p = go(w.p, 2 + w.k, 8); }, around = (w, g, sx, sy, ex, ey) => { let x = sx, y = sy, d = 2;
    do { const u = x + DX[d], v = y + DZ[d], c = (d + 3) % 4; if (!house(g, u, v)) { w.p = go(w.p, 2 + w.k, -1); add("wall_corner", w.p, w.k); w.p = go(go(w.p, 2 + w.k, -7), 3 + w.k, -6); w.k = (w.k + 1) & 3; d = (d + 1) % 4; if (!(x === ex && y === ey && d === 2)) wall(w); }
      else if (house(g, u + DX[c], v + DZ[c])) { w.p = go(go(w.p, 2 + w.k, 6), 1 + w.k, 8); w.k = (w.k + 3) & 3; x = u; y = v; d = c; }
      else { x = u; y = v; if (!(x === ex && y === ey && d === 2)) wall(w); } } while (x !== ex || y !== ey || d !== 2); };
  add("entrance", [-9, 0, 0]); const w1 = { p: [0, 0, 16], k: 0, t: "wall_flat" }, w2 = { p: [0, 8, 16], k: 0, t: "wall_window" }; around(w1, base, EX + 1, EY + 1, EX + 1, EY); around(w2, base, EX + 1, EY + 1, EX + 1, EY);
  top: for (let y = 0; y < N; y++) for (let x = N - 1; x >= 0; x--) if (house(third, x, y)) { const w = { p: go(go(up(w1.p, 19), 2, 8 + (y - EY - 1) * 8), 1, (x - EX - 1) * 8), k: 0, t: "wall_window" }; wall(w); around(w, third, x, y, x, y); break top; }
  const roof = (h, g, above) => { const A = (x, y) => above && house(above, x, y), H = (x, y) => house(g, x, y);
    each((x, y) => { if (!H(x, y)) return; const p = at(x, y, h), q = (e, s, n, k) => add(n, [p[0] + e, p[1], p[2] + s], k);
      if (!A(x, y)) { add("roof", up(p, 3)); if (!H(x + 1, y)) q(6, 0, "roof_front", 0); if (!H(x - 1, y)) q(0, 7, "roof_front", 2); if (!H(x, y - 1)) q(-1, 0, "roof_front", 3); if (!H(x, y + 1)) q(6, 6, "roof_front", 1);
        if (!H(x + 1, y)) { if (!H(x, y + 1)) q(6, 6, "roof_corner", 0); else if (H(x + 1, y + 1)) q(6, 5, "roof_inner_corner", 0); if (!H(x, y - 1)) q(6, 0, "roof_corner", 3); else if (H(x + 1, y - 1)) q(9, -2, "roof_inner_corner", 1); }
        if (!H(x - 1, y)) { if (!H(x, y + 1)) q(0, 6, "roof_corner", 1); else if (H(x - 1, y + 1)) q(-3, 8, "roof_inner_corner", 3); if (!H(x, y - 1)) q(0, 0, "roof_corner", 2); else if (H(x - 1, y - 1)) q(0, 1, "roof_inner_corner", 2); } }
      else { const E = !H(x + 1, y), W = !H(x - 1, y), U = !H(x, y - 1), D = !H(x, y + 1); if (E) q(7, 0, "small_wall", 0); if (W) q(-1, 6, "small_wall", 2); if (U) q(0, -1, "small_wall", 3); if (D) q(6, 7, "small_wall", 1);
        if (E && U) q(7, -2, "small_wall_corner", 0); if (E && D) q(8, 7, "small_wall_corner", 1); if (W && U) q(-2, -1, "small_wall_corner", 3); if (W && D) q(-1, 8, "small_wall_corner", 2); } }); };
  roof(16, base, third); roof(27, third, null);
  for (let f = 0; f < 3; f++) { const h = 8 * f + (f === 2 ? 3 : 0), R = fl[f], g = f === 2 ? third : base, n = f ? "2" : "1", pick = (a, b) => a + (r.nextInt(b) + 1), hall = (x, y) => g.get(x, y) === 1 || !!(R.get(x, y) & 1 << 23);
    each((x, y) => { if (g.get(x, y) !== 1) return; const p = at(x, y, h); add("corridor_floor", p); if (hall(x, y - 1)) add("carpet_north", [p[0] + 1, h + 1, p[2]]); if (hall(x + 1, y)) add("carpet_east", [p[0] + 5, h + 1, p[2] + 1]); if (hall(x, y + 1)) add("carpet_south_" + n, [p[0] - 1, h, p[2] + 5]); if (hall(x - 1, y)) add("carpet_west_" + n, [p[0] - 1, h, p[2] - 1]); });
    each((x, y) => { const v = g.get(x, y); let st = f === 2 && v === 3; if (v !== 2 && !st) return; const q = R.get(x, y), ty = q & 0xF0000, id = q & 65535; st = st && !!(q & 1 << 23);
      const D = q & 1 << 21 ? [0, 1, 2, 3].filter(d => g.get(x + DX[d], y + DZ[d]) === 1) : [], door = D.length ? D[r.nextInt(D.length)] : q & 1 << 20 ? 4 : -1, p = at(x, y, h), o = (e, s) => [p[0] - 1 + e, h, p[2] + s], side = d => "indoors_" + (door === d ? "door_" : "wall_") + n;   // 4 = 문이 없는 숨은 방
      if (house(g, x - 1, y) && !isId(f, x - 1, y, id)) add(side(3), o(0, 0)); if (g.get(x + 1, y) === 1 && !st) add(side(1), o(8, 0)); if (house(g, x, y + 1) && !isId(f, x, y + 1, id)) add(side(2), o(7, 7), 1); if (g.get(x, y - 1) === 1 && !st) add(side(0), o(7, -1), 1);
      if (ty === 1 << 16) { let nm = pick(f ? "1x1_b" : "1x1_a", 5); if (door < 0 || door === 4) nm = pick("1x1_as", 4); const k = [3, 0, 1, 2][door] ?? 0; add(nm, o(...[[1, 0], [7, 0], [7, 6], [1, 6]][k]), k); }
      else if (ty === 1 << 17 && door >= 0) { const d = dir12(f, x, y, id), s = !!(q & 1 << 22), S = () => f ? s ? "1x2_c_stairs" : pick("1x2_c", 4) : pick("1x2_a", 9), F = () => f ? s ? "1x2_d_stairs" : pick("1x2_d", 5) : pick("1x2_b", 5), Z = () => f ? pick("1x2_se", 1) : pick("1x2_s", 2);
        const t = { 12: [S, 1, 0, 0, 0], 10: [S, 1, 6, 0, 2], 30: [S, 7, 6, 2, 0], 32: [S, 7, 0, 0, 1], 21: [S, 1, 0, 1, 2], 23: [S, 7, 0, 1, 0], 3: [S, 7, 6, 1, 1], 1: [S, 1, 6, 3, 0], 20: [F, 1, -8, 0, 0], 2: [F, 7, 14, 2, 0], 31: [F, 15, 0, 1, 0], 13: [F, -7, 6, 3, 0], 41: [Z, 15, 0, 1, 0], 42: [Z, 1, 0, 0, 0] }[door * 10 + d]; if (t) add(t[0](), o(t[1], t[2]), t[3], t[4]); }   // 문 방향 × 10 + 방이 뻗은 방향
      else if (ty === 1 << 18 && door >= 0 && door < 4) { let d = (door + 1) % 4; if (!isId(f, x + DX[d], y + DZ[d], id)) d = (d + 2) % 4;
        const t = { 12: [-7, 0, 0, 0], 10: [-7, 6, 0, 2], 1: [1, 14, 3, 0], 3: [7, 14, 3, 2], 23: [7, -8, 1, 0], 21: [1, -8, 1, 2], 30: [15, 6, 2, 0], 32: [15, 0, 0, 1] }[door * 10 + d] || [0, 0, 0, 0]; add(f ? pick("2x2_b", 5) : pick("2x2_a", 4), o(t[0], t[1]), t[2], t[3]); }
      else if (ty === 1 << 18 && door === 4) add("2x2_s1", o(1, 0)); }); }
  return out;
}
async function mansionPieces(x, z) {   // 삼림 대저택: 배치는 mansionLayout (26.4.1 게임 코드의 70채, 조각 37,683개 모두 일치). 높이는 입구 둘레 네 귀퉁이 땅에서 가장 낮은 곳
  const T = (await jigsawData("mansion")).d.T, E = hoverEx, lo = mapState.lo, hi = mapState.hi; E.set_seed_dim(lo, hi, E.mc_wd(), 0); x = x >> 4 << 4; z = z >> 4 << 4;
  const r = new JRandom(0n); r.setLargeFeatureSeed(BigInt.asIntN(64, (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0)), x >> 4, z >> 4); const k = r.nextInt(4), X = x + 7, Z = z + 7, turn = (a, b, q) => [[a, b], [-b, a], [-a, -b], [b, -a]][q], [u, v] = [[5, 5], [-5, 5], [-5, -5], [5, -5]][k], y = Math.min(E.wg_height(X, Z), E.wg_height(X + u, Z), E.wg_height(X, Z + v), E.wg_height(X + u, Z + v)) - 1;
  return mansionLayout(r).map(([l, p, q, mi], i) => { const [a, b] = turn(p[0], p[2], k), rot = (q + k) & 3, [w, h, d] = T[l].s, px = X + a, py = y + p[1], pz = Z + b, e = turn(mi === 1 ? 1 - w : w - 1, mi === 2 ? 1 - d : d - 1, rot);
    return { el: { t: "s", l, pr: "r", mi }, pos: [px, py, pz], rot, bb: [Math.min(px, px + e[0]), py, Math.min(pz, pz + e[1]), Math.max(px, px + e[0]), py + h - 1, Math.max(pz, pz + e[1])], depth: i }; });
}
async function mansionLoot(x, z, rdq) {   // 상자: 조각을 놓는 차례대로 청크마다 난수를 하나씩
  const T = (await jigsawData("mansion")).d.T, E = hoverEx, pcs = await mansionPieces(x, z), S = {}, nb = E.malloc(128), out = [], t = "chests/woodland_mansion"; new Uint8Array(E.memory.buffer, nb, 128).set(new TextEncoder().encode(t + "\0"));
  const at = (p, [a0, b, d0]) => { const a = p.el.mi === 1 ? -a0 : a0, d = p.el.mi === 2 ? -d0 : d0, q = [[a, d], [-d, a], [-a, -d], [d, -a]][p.rot]; return [p.pos[0] + q[0], p.pos[1] + b, p.pos[2] + q[1]]; }, next = (X, Z) => { const k = (X >> 4) + "," + (Z >> 4); return (S[k] = S[k] || rdq(E.salt_longs(X >> 4 << 4, Z >> 4 << 4, 40023, 120)).trim().split(" ")).shift(); };
  for (const p of pcs) { for (const c of T[p.el.l].n || []) { const q = at(p, c); next(q[0], q[2]); }   // 조각에 들어 있는 통도 난수를 하나씩 씀
    for (const c of T[p.el.l].c) { const [X, Y, Z] = at(p, c);
    const s = BigInt.asUintN(64, BigInt(next(X, Z))); out.push(`C|${t}|${X}|${Z}|${BigInt.asIntN(64, s)}|0|0|0|${Y}`, rdq(E.loot_named(nb, Number(s & 0xffffffffn), Number(s >> 32n))).trim()); } }
  E.free(nb); lastPieces = pcs; return out.join("\n");
}
/* 바다 유적의 방 배치: 5×3×4칸(한 칸 8×4×8블록)을 잇고, 입구까지 갈 수 있는 만큼만 막은 뒤, 이어진 칸을 큰 방으로 묶음.
   돌려주는 것: [종류, 가로, 높이, 세로, 너비, 높이, 깊이] (구조물 안의 블록 좌표). 방향 번호 0 아래 1 위 2 북 3 남 4 서 5 동 */
function monumentRooms(r) {
  const D = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]], G = new Array(75).fill(null), id = (x, y, z) => y * 25 + z * 5 + x, mk = i => ({ i, c: [], o: [], used: false, src: false, sc: 0 }), link = (a, d, b) => { a.c[d] = b; b.c[d ^ 1] = a; };
  for (let x = 0; x < 5; x++) for (let z = 0; z < 4; z++) for (let y = 0; y < 2; y++) G[id(x, y, z)] = mk(id(x, y, z)); for (let x = 1; x < 4; x++) for (let z = 0; z < 2; z++) G[id(x, 2, z)] = mk(id(x, 2, z));
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) for (let y = 0; y < 3; y++) { const a = G[id(x, y, z)]; if (a) D.forEach(([u, v, w], d) => { const X = x + u, Y = y + v, Z = z + w; if (X < 0 || X > 4 || Y < 0 || Y > 2 || Z < 0 || Z > 4) return; const b = G[id(X, Y, Z)]; if (b) link(a, w ? d ^ 1 : d, b); }); }
  const roof = mk(1003), left = mk(1001), right = mk(1002), src = G[id(2, 0, 0)]; link(G[id(2, 2, 0)], 1, roof); link(G[id(0, 1, 0)], 3, left); link(G[id(4, 1, 0)], 3, right); src.src = roof.used = left.used = right.used = true;
  const core = G[id(r.nextInt(4), 0, 2)]; for (const a of [core, core.c[5], core.c[2], core.c[5].c[2]]) a.used = a.c[1].used = true;
  const L = G.filter(Boolean), open = a => { for (let d = 0; d < 6; d++) a.o[d] = !!a.c[d]; }; L.forEach(open); open(roof); for (let i = L.length; i > 1; i--) { const k = r.nextInt(i); [L[i - 1], L[k]] = [L[k], L[i - 1]]; }
  const reach = (a, n) => { if (a.src) return true; a.sc = n; for (let d = 0; d < 6; d++) if (a.c[d] && a.o[d] && a.c[d].sc !== n && reach(a.c[d], n)) return true; return false; }; let n = 1;
  for (const a of L) for (let shut = 0, t = 0; shut < 2 && t < 5; t++) { const d = r.nextInt(6); if (!a.o[d]) continue; const b = a.c[d]; a.o[d] = b.o[d ^ 1] = false; if (reach(a, n++) && reach(b, n++)) shut++; else a.o[d] = b.o[d ^ 1] = true; }
  const out = [], put = (k, a, w, h, d) => out.push([k, 9 + a.i % 5 * 8, Math.floor(a.i / 25) * 4, 22 + Math.floor(a.i / 5) % 5 * 8, w * 8, h * 4, d * 8]), free = (a, d) => a.o[d] && !a.c[d].used;
  src.used = true; put("entry", src, 1, 1, 1); put("core", core, 2, 2, 2);
  for (const a of L) { if (a.used) continue; const two = d => free(a, d) && free(a, 1) && free(a.c[d], 1), take = (...q) => q.forEach(b => { b.used = true; });
    if (two(5)) { take(a, a.c[5], a.c[1], a.c[5].c[1]); put("big", a, 2, 2, 1); } else if (two(2)) { take(a, a.c[2], a.c[1], a.c[2].c[1]); put("big", a, 1, 2, 2); }
    else if (free(a, 2)) { take(a, a.c[2]); put("wide", a, 1, 1, 2); } else if (free(a, 5)) { take(a, a.c[5]); put("wide", a, 2, 1, 1); } else if (free(a, 1)) { take(a, a.c[1]); put("tall", a, 1, 2, 1); }
    else if (!a.o[4] && !a.o[5] && !a.o[2] && !a.o[3] && !a.o[1]) { take(a); put("sponge", a, 1, 1, 1); } else { take(a); r.nextInt(3); put("room", a, 1, 1, 1); } }
  const wing = r.next(32) & 1, guard = (x, v) => v ? ["elder", x + 10, 6, 13, 3, 3, 3] : ["elder", x + 10, 3, 16, 3, 3, 3];   // 엘더 가디언: 양쪽 옆채와 꼭대기 방
  out.push(["wing", 1, 1, 1, 23, 8, 21], ["wing", 34, 1, 1, 23, 8, 21], ["top", 22, 13, 22, 14, 5, 14], guard(1, wing), guard(34, wing ^ 1), ["elder", 27, 14, 27, 3, 3, 3]); return out;
}
function monumentPieces(x, z) {   // 45곳에서 방 1,410개의 종류·자리·차례가 게임 코드와 모두 같음
  x = x >> 4 << 4; z = z >> 4 << 4; const r = new JRandom(0n); r.setLargeFeatureSeed(BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0)), x >> 4, z >> 4);
  const o = r.nextInt(4), W = x - 29, N = z - 29, at = (a, b) => [[W + a, N + 57 - b], [W + b, N + a], [W + a, N + b], [W + 57 - b, N + a]][o];
  return [["shell", 0, 0, 0, 58, 1, 58], ...monumentRooms(r)].map(([k, a, y, b, w, h, d], i) => { const p = at(a, b), q = at(a + w - 1, b + d - 1), bb = [Math.min(p[0], q[0]), 39 + y, Math.min(p[1], q[1]), Math.max(p[0], q[0]), 38 + y + h, Math.max(p[1], q[1])]; return { el: { t: "b", l: k }, bb, pos: bb.slice(0, 3), rot: 0, depth: i, pr: "r" }; });
}
const MON_COL = { entry: "#9a7b4f", core: "#d4a13a", sponge: "#c8c04a", room: "#4f8f88", big: "#2f6f78", wide: "#3d7f80", tall: "#357a86", wing: "#5b7f9a", top: "#5b7f9a", elder: "#c0507a", shell: "#33505a" }, MON_KO = {entry: "Entrée", core: "Salle des blocs d’or", sponge: "Salle aux éponges", room: "Salle", big: "Grande salle", wing: "Aile", top: "Salle du sommet", elder: "Grand gardien", shell: "Base", wide: "Grande salle", tall: "Grande salle"};
async function planPieces(st, x, z) {
  if (st === 8) return monumentPieces(x, z); if (st === 9) return mansionPieces(x, z);
  if (st === 6) return ruinPieces(x, z); if (st === 11) return portalPieces(x, z);
  if (PLAN_FIX.has(st)) return fixedPieces(st, x, z);
  const seed = BigInt.asIntN(64, (BigInt(mapState.hi >>> 0) << 32n) | BigInt(mapState.lo >>> 0));
  if (st === 13 && ED) return bedACPieces(x, z);
  if (st === 13) { const asm = ancientCityLoot.asm || (ancientCityLoot.asm = makeAssembler(AC_DATA)); return asm(seed, x >> 4, z >> 4, { startPool: "ancient_city/city_center", startJigsaw: "minecraft:city_anchor", y: -27, maxDepth: 7, maxDist: 116 }) || []; }
  const D = await jigsawData(planTN(st));
  if (st === 19) return D.asm(mapState.lo, mapState.hi, x >> 4, z >> 4);   // 베드락 보루
  hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), 0);
  if (st === 25) return D.asm(seed, x >> 4, z >> 4, { startPool: "trial_chambers/chamber/end", yMin: -40, yMax: -20, maxDepth: 20, maxDist: 116, pad: [10, 10], aliases: D.d.A }) || [];
  const land = { heightFn: (a, b) => hoverEx.wg_height(a, b), projectStart: true, maxDist: 80 };
  if (st === 10) return D.asm(seed, x >> 4, z >> 4, { ...land, startPool: "pillager_outpost/base_plates", y: 0, maxDepth: 7, hack: true }) || [];
  if (st === 24) return D.asm(seed, x >> 4, z >> 4, { ...land, startPool: "trail_ruins/tower", y: -15, maxDepth: 7 }) || [];
  const ty = ["plains", "desert", "savanna", "taiga", "snowy"][hoverEx.subtype_flag(5, x, z) & 7] || "plains";
  if (ED) return bedVillagePcs(hoverEx, mapState.lo, mapState.hi, x, z, D.asm);
  return D.asm(seed, x >> 4, z >> 4, { startPool: `village/${ty}/town_centers`, y: 0, heightFn: (a, b) => hoverEx.wg_height(a, b), projectStart: true, maxDepth: 6, maxDist: 80, hack: true }) || [];
}
// 땅 다듬기가 닿는 범위: 고정 조각은 상자 둘레 12칸, 연결 지점은 둘레 12칸
function beardZones(pcs) {
  const z = [];
  for (const p of pcs) {
    if (p.el.pr !== "t" || (ED && p.el.t !== "f")) z.push([p.bb[0] - 12, p.bb[1] - 12, p.bb[2] - 12, p.bb[3] + 12, p.bb[4] + 12, p.bb[5] + 12]);
    for (const j of p.jn || []) z.push([j[0] - 12, j[1] - 12, j[2] - 12, j[0] + 12, j[1] + 12, j[2] + 12]);
  }
  return z;
}
function zonesMeet(A, B) {
  for (const a of A) for (const b of B) if (a[0] <= b[3] && b[0] <= a[3] && a[1] <= b[4] && b[1] <= a[4] && a[2] <= b[5] && b[2] <= a[5]) return true;
  return false;
}
// 폐광: 땅을 다듬지 않아서, 통로·방 상자가 다른 구조물 공간에 닿으면(파낸 범위 포함) 이어진 것으로 봄
const MS_KO = ["Couloir", "Carrefour", "Salle", "Escalier"];
const MS_COL = ["#a87f48", "#d0a560", "#6f5d48", "#7d8a66"];   // 통로·교차로·방·계단
function mineMembers(x0, z0, x1, z1) {
  hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), 0);
  const q = hoverEx.mine_boxes(x0, z0, x1, z1) >> 2, I = new Int32Array(hoverEx.memory.buffer);
  const out = []; let o = q + 1;
  for (let k = 0; k < I[q]; k++) {
    const mx = I[o], mz = I[o + 1], n = I[o + 2]; o += 3; const pcs = [];
    for (let i = 0; i < n; i++, o += 7) pcs.push({ el: { t: "m", l: "mineshaft/" + ["corridor", "crossing", "room", "stairs"][I[o]] , ms: I[o] }, bb: [I[o + 1], I[o + 2], I[o + 3], I[o + 4], I[o + 5], I[o + 6]], pos: [I[o + 1], I[o + 2], I[o + 3]], rot: 0, depth: i, pr: "r" });
    out.push({ x: mx, z: mz, pcs });
  }
  return out;
}
const SPACE_M = { 13: 4, 25: 1, 5: 1, 15: 1 };   // 공간이 이어졌다고 볼 거리: 고대 도시는 둘레를 파내서 4칸
function spaceMeet(a, b) {
  const m = (SPACE_M[a.st] || 1) + (SPACE_M[b.st] || 1);
  for (const p of a.pcs) { if (p.el.t === "f") continue; const A = p.bb;
    for (const q of b.pcs) { if (q.el.t === "f") continue; const B = q.bb;
      if (A[0] - m <= B[3] && B[0] <= A[3] + m && A[1] - m <= B[4] && B[1] <= A[4] + m && A[2] - m <= B[5] && B[2] <= A[5] + m) return true; } }
  return false;
}
// 조각 조립식이 아닌 구조물(지하 요새 등): 게임 코드가 쌓는 조각 상자 목록을 wasm에서 받음
const SH_KO = { SHSD: "Escalier descendant", SH5C: "Carrefour à cinq voies", SHS: "Couloir droit", SHRT: "Virage à droite", SHLT: "Virage à gauche", SHCC: "Couloir à coffre", SHLi: "Bibliothèque", SHPR: "Salle du portail", SHSSD: "Escalier droit", SHFC: "Cul-de-sac", SHPH: "Cellule de prison", SHRC: "Carrefour de salles" };
function structPieces(st, x, z) {
  hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), mapState.dim);
  if (ED && (st === 21 || st === 121)) {   // 베드락 엔드 도시: 조각 상자를 세계 좌표로 바로 받음
    const q = hoverEx.pieces_struct(21, x, z), u = new Uint8Array(hoverEx.memory.buffer, q); let k = 0; while (u[k]) k++;
    return new TextDecoder().decode(u.slice(0, k)).split("\n").filter(l => l.startsWith("P|")).map((l, i) => { const f = l.split("|").map((v, j) => j > 1 ? +v : v);
      return { el: { t: "s", l: "end_city/" + f[1] }, bb: [f[2], f[3], f[4], f[5], f[6], f[7]], rot: f[8], kind: f[9], pos: [f[10], f[11], f[12]], depth: i, pr: "r" }; });
  }
  if (st === 21) {   // 엔드 도시: 조각 높이는 0부터라 도시 높이를 더하고, 가로는 한 칸씩 당김 (월드 대조로 맞춤)
    let y0 = 60; const n = srect(hoverEx, 21, x - 8, z - 8, x + 8, z + 8, 4); if (n > 0) y0 = new Int32Array(hoverEx.memory.buffer, hoverEx.rect_ptr(), 4)[1];
    const q = hoverEx.pieces_struct(21, x, z), u = new Uint8Array(hoverEx.memory.buffer, q); let k = 0; while (u[k]) k++;
    return new TextDecoder().decode(u.slice(0, k)).split("\n").filter(l => l.startsWith("P|")).map((l, i) => { const f = l.split("|").map((v, j) => j > 1 ? +v : v);
      return { el: { t: "s", l: "end_city/" + f[1] }, bb: [f[2] - 1, f[3] + y0, f[4] - 1, f[5] - 1, f[6] + y0, f[7] - 1], rot: f[8], kind: f[9], pos: [f[10] - 1, f[11] + y0, f[12] - 1], depth: i, pr: "r" }; });
  }
  const q = hoverEx.pieces_struct(st, x, z), u = new Uint8Array(hoverEx.memory.buffer, q); let n = 0; while (u[n]) n++;
  return new TextDecoder().decode(u.slice(0, n)).split("\n").filter(l => l.startsWith("P|")).map((l, i) => { const f = l.split("|");
    return { el: { t: "b", l: f[1] }, bb: f.slice(2, 8).map(Number), rot: +f[8], kind: +f[9], pos: f.slice(10, 13).map(Number), v: +f[13] || 0, depth: i, pr: "r" }; });
}
const NONJIG = new Set([27, 21, 18, 15]);
const NE_KO = { NeStart: "Carrefour de pont (départ)", NeBS: "Pont", NeBCr: "Carrefour de pont", NeRC: "Salle sur le pont", NeSR: "Salle d’escalier du pont", NeCE: "Entrée du château", NeSC: "Couloir du château", NeSCSC: "Carrefour du couloir du château", NeCSR: "Salle des verrues du Nether", NeCCS: "Escalier du couloir du château", NeCTB: "Couloir à balcon", NeSCLT: "Virage à gauche du château", NeSCRT: "Virage à droite du château", NeMT: "Salle du générateur de blazes", NeBEF: "Bout du pont" };
async function planGroup(st, x, z) {
  const ch0 = st === 24 || st === 8 ? [] : await lootChests(st, x, z), p0 = st === 10 || st === 24 || PLAN_FIX.has(st) ? await planPieces(st, x, z) : st === 15 ? (mineMembers(x, z, x, z)[0] || { pcs: [] }).pcs : NONJIG.has(st) ? structPieces(st, x, z) : (ch0.pcs || []);
  if (PLAN_FIX.has(st) && st !== 6 && st !== 11 && st < 8) await fixedChestY(ch0, p0);
  const ctr = pcs => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of pcs) { a = Math.min(a, p.bb[0]); b = Math.max(b, p.bb[3]); c = Math.min(c, p.bb[2]); d = Math.max(d, p.bb[5]); } return [a, b, c, d]; };
  const mk = (t, x, z, pcs, ch) => { const e = ctr(pcs); return { st: t, x, z, pcs, ch, zones: beardZones(pcs), env: e, cx: (e[0] + e[1]) / 2, cz: (e[2] + e[3]) / 2 }; };
  const members = [mk(st, x, z, p0, ch0)], seen = new Set([st === 15 ? `15:${x >> 4 << 4}:${z >> 4 << 4}` : st + ":" + x + ":" + z]), tried = new Map();
  for (let qi = 0; qi < members.length && members.length < 8 && mapState.dim === 0 && !PLAN_FIX.has(st); qi++) {   // 겹침 찾기는 오버월드만
    const m = members[qi];
    for (const t of [13, 25, 5]) {
      if (!can("plan", t)) continue;   // 이 버전에서 평면도가 되는 구조물만
      const R = ED ? 190 : t === 5 ? 110 : 150, e = m.env;   // 베드락은 조각이 중심에서 더 멀리 뻗음
      hoverEx.set_seed_dim(mapState.lo, mapState.hi, hoverEx.mc_wd(), 0);
      const n = srect(hoverEx, t, e[0] - R, e[2] - R, e[1] + R, e[3] + R, 64); if (n <= 0) continue;
      const a = new Int32Array(hoverEx.memory.buffer, hoverEx.rect_ptr(), n * 4).slice();
      for (let i = 0; i < n && members.length < 8; i++) {
        const cx = a[i * 4], cz = a[i * 4 + 2], key = t + ":" + cx + ":" + cz;
        if (seen.has(key)) continue;
        const pcs = tried.get(key) || await planPieces(t, cx, cz); tried.set(key, pcs); if (!pcs.length) continue;   // 안 닿은 후보도 다른 구조물을 거쳐 이어질 수 있어서 다시 봄
        if (m.st === 15 ? !spaceMeet({ st: t, pcs }, m) : !zonesMeet(m.zones, beardZones(pcs))) continue;
        seen.add(key); const ch = await lootChests(t, cx, cz);
        members.push(mk(t, cx, cz, ch.pcs || pcs, ch));
      }
    }
    // 폐광: 공간이 닿으면
    const e = m.env;
    for (const ms of mineMembers(e[0] - 160, e[2] - 160, e[1] + 160, e[3] + 160)) {
      if (members.length >= 8) break;
      const key = "15:" + ms.x + ":" + ms.z; if (seen.has(key)) continue;
      if (!spaceMeet({ st: m.st, pcs: m.pcs }, { st: 15, pcs: ms.pcs })) continue;
      seen.add(key);
      let ch = []; try { ch = await lootChests(15, ms.x, ms.z); } catch (er) {}
      members.push(mk(15, ms.x, ms.z, ms.pcs, ch));
    }
  }
  return members;
}
const PLAN_WAIT = "Calcul…";
// 평면도 계산 중 표시. "full" = 다른 평면도를 여는 중(옛 그림을 가림), "sm" = 그림은 나왔고 주변 지형이 남음, "" = 끝. 다른 글을 주면 그 글만(오류)
function planLoad(m, err) {
  const box = $("planBox"); if (!box) return; const e = box.querySelector(".pld"); if (e.dataset.m === m && !err && !e.dataset.err) return;
  e.dataset.m = m; e.hidden = !m; if (err) e.dataset.err = "1"; else delete e.dataset.err; e.querySelector("span").textContent = m ? err || PLAN_WAIT : ""; box.classList.toggle("loading", m === "full");
}
const nextPaint = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 80); });   // 표시가 화면에 나온 뒤에 계산 시작
function planBusy() { if (!PLAN.loading && !p3.on) planLoad(PLAN.terrWait && $("planBox").querySelector(".pter").checked ? "sm" : ""); }
async function openPlan(st, x, z) {
  if (st === 121) st = 21;   // 배가 있는 엔드 도시
  let box = $("planBox");
  if (!box) {
    box = document.createElement("div"); box.id = "planBox";
    box.innerHTML = `<div class="ph"><b class="pt"></b><span class="d pc"></span><span class="sp"></span><button type="button" class="px" aria-label="Fermer">✕</button></div>
      <div class="ptool">
        <div class="tg"><span class="tl">Couche</span><input type="range" class="py"><span class="pyv"></span></div>
        <div class="tg"><span class="tl">Vue</span><label class="pchip" title="Vue aérienne. Les bastions sont coupés à une hauteur où coffres et lave sont bien visibles pour chaque type"><input type="checkbox" class="pall" checked>Vue complète</label><label class="pchip"><input type="checkbox" class="pter">Terrain alentour</label><label class="pchip"><input type="checkbox" class="pol">Contours des pièces</label><label class="pchip"><input type="checkbox" class="pic">Icônes de coffre</label><label class="pchip"><input type="checkbox" class="plb">Noms des salles</label><label class="pchip pgrpc"><input type="checkbox" class="pgrp">Structures voisines</label><label class="pchip p3c"><input type="checkbox" class="p3">3D</label></div>
      </div>
      <div class="pb"><div class="cv"><canvas></canvas><div class="tip"></div><div class="cpop" hidden></div><div class="pld" role="status" hidden><i></i><span></span></div><div class="zbox"><button type="button" class="pz" data-z="1.4" aria-label="Zoom avant">＋</button><button type="button" class="pz" data-z="0.7" aria-label="Zoom arrière">－</button><button type="button" class="pfit" aria-label="Vue complète">⤢</button></div></div>
        <div class="pi">
          <section class="psec pdet" hidden><h4><span class="pdt"></span><button type="button" class="pdx" aria-label="Fermer">✕</button></h4><div class="pdb"></div></section>
          <section class="psec"><h4>Structures</h4><div class="pml"></div></section>
          <section class="psec pobs" hidden><h4>Coffres et objets</h4><div class="pob"></div></section>
          <section class="psec lgs" hidden><h4>Légende des couleurs</h4><div class="lg"></div></section>
          <details class="psec phelp"><summary>Aide</summary><p><span class="phc">Cliquez sur un point de coffre pour voir son contenu. </span>Activez « Contours des pièces » et cliquez sur une pièce pour ses infos. Le nord (-Z) est en haut.</p><p>« Vue complète » est une vue aérienne. Seuls les bastions sont coupés à part, à une hauteur où coffres, lave et blocs d’or sont bien visibles pour chaque type. Choisir une couche avec le curseur désactive la « Vue complète » et coupe toutes les pièces à la même hauteur.</p><p>Choisir une couche retire les blocs au-dessus de cette hauteur. Les blocs cassés au hasard et les décorations comme les arbres ne sont pas montrés.</p><p>Terrain alentour : pour les structures souterraines, une coupe à la hauteur choisie (pierre, grottes, eau, lave) ; pour les villages, le sol vu d’en haut. Le terrain creusé ou comblé par la structure (adaptation du terrain du jeu) est inclus.</p><p>Là où des structures se chevauchent, celle du dessus est dessinée en transparence pour voir celle du dessous.</p><p>Pour les villages, activez « 3D » pour voir les bâtiments en blocs. Glissez avec un doigt pour déplacer, et utilisez deux doigts pour zoomer ou tourner (molette et clic droit sur ordinateur). Baissez le curseur de couches pour enlever les toits et regarder à l’intérieur. Cliquez sur un bloc pour le nom du bâtiment, ou sur un coffre pour son contenu. Les arbres et les villageois ne sont pas montrés.</p></details>
        </div></div>`;
    document.body.appendChild(box);
    box.querySelector(".px").onclick = () => { box.classList.remove("on"); PLAN.on = false; planJobStop(); p3Free(); };
    box.querySelectorAll(".pz").forEach(b => b.onclick = () => { PLAN.s *= +b.dataset.z; drawPlan(); });
    box.querySelector(".pfit").onclick = () => { PLAN.s = 0; PLAN.cx = PLAN.box[0] + PLAN.ext[0] / 2; PLAN.cz = PLAN.box[1] + PLAN.ext[1] / 2; drawPlan(); };
    box.querySelector(".pdx").onclick = () => planDetail(null); box.querySelector(".p3").onchange = e => p3Set(e.target.checked);
    box.querySelector(".pgrp").onchange = e => { const all = PLAN.allMembers || []; PLAN.showSet = new Set(e.target.checked ? all.map((m, i) => i) : [0]); try { localStorage.setItem("planGrp", e.target.checked ? "1" : "0"); } catch (x) {} planDetail(null); planSetup(); };
    let pyRaf = 0; box.querySelector(".py").oninput = () => { box.querySelector(".pall").checked = false; if (!pyRaf) pyRaf = requestAnimationFrame(() => { pyRaf = 0; drawPlan(); }); };   // 막대를 빨리 끌어도 화면 한 번에 한 번만 그림
    box.querySelector(".pall").onchange = drawPlan; box.querySelector(".pol").onchange = e => { if (PLAN.st0 === 5) try { localStorage.setItem("planOutV", e.target.checked ? "1" : "0"); } catch (x) {} drawPlan(); planLegend(); }; box.querySelector(".pic").checked = lsGet("planIcon") === "1"; box.querySelector(".plb").checked = lsGet("planLbl") !== "0"; box.querySelector(".plb").onchange = e => { try { localStorage.setItem("planLbl", e.target.checked ? "1" : "0"); } catch (x) {} drawPlan(); }; box.querySelector(".pter").checked = lsGet("planTerr") === "1"; box.querySelector(".pter").onchange = e => { try { localStorage.setItem(PLAN_TOP.has(PLAN.st0) ? "planTerrV" : "planTerr", e.target.checked ? "1" : "0"); } catch (x) {} drawPlan(); }; box.querySelector(".pic").onchange = e => { try { localStorage.setItem("planIcon", e.target.checked ? "1" : "0"); } catch (x) {} drawPlan(); };
    const cv = box.querySelector("canvas"), pts = new Map();
    let drag = null, moved = false, pinch = 0;
    let planMulti = false, pmid = null;
    cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); drag = [e.offsetX, e.offsetY]; moved = false; if (pts.size >= 2) planMulti = true; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cv.addEventListener("pointermove", e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pinch && pmid) { const { w, h } = planView(), s0 = PLAN.s, s1 = s0 * d / pinch;   // 두 손가락 가운데를 기준으로 확대·축소하고, 가운데가 움직인 만큼 이동
          const wx = PLAN.cx + (pmid[0] - w / 2) / s0, wz = PLAN.cz + (pmid[1] - h / 2) / s0;
          PLAN.s = s1; PLAN.cx = wx - (m[0] - w / 2) / s1; PLAN.cz = wz - (m[1] - h / 2) / s1; drawPlan(); }
        pinch = d; pmid = m; moved = true; return; }
      if (planMulti) return;   // 두 손가락으로 조작한 뒤 남은 한 손가락은 이동하지 않음 (손을 다 뗄 때까지)
      if (drag && pts.size === 1) { const dx = e.offsetX - drag[0], dy = e.offsetY - drag[1]; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true; if (moved) { const cp = box.querySelector(".cpop"); if (!cp.hidden) { cp.hidden = true; PLAN.multi = null; } PLAN.cx -= dx / PLAN.s; PLAN.cz -= dy / PLAN.s; drag = [e.offsetX, e.offsetY]; drawPlan(); } return; }
      planHover(e.offsetX, e.offsetY);
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) { pinch = 0; pmid = null; } if (drag && !moved && !planMulti && pts.size === 0) planClick(e.offsetX, e.offsetY); if (!pts.size) { drag = null; planMulti = false; } };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", e => { e.preventDefault(); PLAN.s *= e.deltaY < 0 ? 1.2 : 1 / 1.2; drawPlan(); planHover(e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener("contextmenu", e => e.preventDefault());
    window.addEventListener("resize", () => PLAN.on && drawPlan());
  }
  const my = PLAN.req = (PLAN.req || 0) + 1, old = () => my !== PLAN.req || !PLAN.on, fail = () => { box.querySelector(".pc").textContent = ""; planLoad("full", "Une erreur s’est produite pendant le calcul."); };   // 그동안 닫거나 다른 평면도를 열었으면 버림
  box.classList.add("on"); PLAN.on = true;
  box.querySelector(".pt").textContent = (PLAN_NAME[st] || "") + " – plan";
  PLAN.titleBase = PLAN_NAME[st] || "";
  box.querySelector(".pc").textContent = ""; PLAN.loading = true; planLoad("full"); box.querySelector(".pobs").hidden = box.querySelector(".lgs").hidden = true;
  planDetail(null); box.querySelector(".pml").innerHTML = ""; box.querySelector(".lg").innerHTML = "";
  // 땅 다듬기 범위가 겹치는 구조물을 묶어서 함께 그림 (같은 종류·다른 종류 모두, 최대 6개)
  await nextPaint(); if (old()) return;
  let members;
  try { members = await planGroup(st, x, z); } catch (e) { if (!old()) fail(); return; }
  if (old()) return;
  if (!members[0].pcs.length) { fail(); return; }
  PLAN.allMembers = members; PLAN.st0 = st; box.querySelector(".p3c").style.display = p3OK() ? "" : "none"; if (p3.on) p3Set(false);
  { let sub = "";   // 구조물 세부 종류를 제목에 (예: 보루 잔해 - 다리)
    if (st === 19) sub = BASTION_KO[bastionType(members[0].pcs)] || "";
    else if (st === 5) { const f = hoverEx.subtype_flag(5, x, z); sub = (VILLAGE_KO[f & 7] || "") + " (village)" + (f & 8 ? " (abandonné)" : ""); }
    else if (st === 15) { const n = srect(hoverEx, 15, x - 8, z - 8, x + 8, z + 8, 4); if (n > 0) sub = new Int32Array(hoverEx.memory.buffer, hoverEx.rect_ptr(), 4)[3] & 1 ? IV.bad : IV.norm; }
    else if (st === 11) { const r = rpInfo(hoverEx, x, z); if (r) sub = RP_VP[r.vp]; }
    else if (st === 7) { const i = SHIP_ID[members[0].pcs[0].el.l]; if (i >= 0) sub = SHIP_KO(i); }
    else if (st === 26) { const t = campType(x, z), b = t >= 0 && BIOMES.find(v => v.en === BED_CAMP[t]); if (b) sub = b.name; }
    else if (st === 21) sub = members[0].pcs.some(p => /ship/.test(p.el.l || "")) ? "Avec navire de l’End" : "Sans navire de l’End";
    box.querySelector(".pt").textContent = (PLAN_NAME[st] || "") + (sub ? " - " + sub : "") + " – plan"; }
  box.querySelector(".pter").parentNode.style.display = st === 27 || mapState.dim !== 0 ? "none" : "";   // 주변 지형은 오버월드만
  box.querySelector(".pter").checked = lsGet(PLAN_TOP.has(st) ? "planTerrV" : "planTerr") === "1" || (PLAN_TOP.has(st) && lsGet("planTerrV") === null);   // 마을은 처음부터 켬 (따로 기억)
  box.querySelector(".pol").checked = st === 5 && lsGet("planOutV") !== "0";
  box.querySelector(".pgrpc").style.display = members.length > 1 ? "" : "none";
  PLAN.showSet = new Set([0]); if (lsGet("planGrp") === "1") members.forEach((m, i) => PLAN.showSet.add(i));
  const tsize = {}, topsBy = {};
  try {
  for (const t of new Set(members.map(m => m.st))) {
    const tn = PLAN_TN[t]; if (!tn) continue;
    Object.assign(tsize, Object.fromEntries(Object.entries((t === 13 ? AC_DATA : (await jigsawData(planTN(t))).d).T).map(([k, v]) => [k, v.s])));
    try { topsBy[t] = await topsData(t === 5 && ED ? "village_bedrock" : t === 26 ? jigFile(26) : tn); } catch (e) {}
  }
  } catch (e) { if (!old()) fail(); return; }
  if (old()) return;
  PLAN.tsize = tsize; PLAN.topsBy = topsBy; PLAN.loading = false;
  planSetup();
  box.querySelector(".tip").textContent = `X ${x}\u00a0 Z ${z}`;
}
// 겹친 구조물을 같이 그릴지(체크 칸)에 따라 그릴 조각·상자를 정함. 땅 다듬기는 항상 겹친 구조물 모두 반영
function planSetup() {
  const box = $("planBox"), st = PLAN.st0, all = PLAN.allMembers;
  const members = all.filter((m, i) => PLAN.showSet.has(i));
  box.querySelector(".pgrp").checked = all.length > 1 && PLAN.showSet.size === all.length;
  PLAN.rkey = null;
  for (const m of all) for (const p of m.pcs) p._st = m.st;
  const full = [], chests = [];
  members.forEach(m => { const i = all.indexOf(m); for (const p of m.pcs) { p._st = m.st; p._m = i; full.push(p); } for (const c of m.ch) { c._m = i; chests.push(c); } });
  // 주민·동물 같은 1칸짜리 조각은 빼고 (몬스터 생성기는 남김)
  const pcs = full.filter(p => p.el.t !== "f" && !/feature_plate$/.test(p.el.l || "") && ((p.bb[3] - p.bb[0] + 1) * (p.bb[5] - p.bb[2] + 1) > 2 || /spawner/.test(p.el.l || "")));
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pcs) { x0 = Math.min(x0, p.bb[0]); x1 = Math.max(x1, p.bb[3]); z0 = Math.min(z0, p.bb[2]); z1 = Math.max(z1, p.bb[5]); y0 = Math.min(y0, p.bb[1]); y1 = Math.max(y1, p.bb[4]); }
  PLAN.tops = PLAN.topsBy[st] || null;
  for (const p of full) if (p.el.t !== "f") { x0 = Math.min(x0, p.bb[0]); x1 = Math.max(x1, p.bb[3]); z0 = Math.min(z0, p.bb[2]); z1 = Math.max(z1, p.bb[5]); }
  const MG = 32; x0 -= MG; z0 -= MG; x1 += MG; z1 += MG;   // 주변 지형용 여유
  PLAN.all = full.filter(p => p.el.t !== "f"); PLAN.full = full; PLAN.members = members; PLAN.box = [x0, z0]; planJobStop();
  Object.assign(PLAN, { st, pcs, chests: chests.map(c => { let y = c.y !== undefined ? +c.y : 0;
    if (c.y === undefined && all[c._m]) { const q = all[c._m].pcs.filter(q => c.x >= q.bb[0] && c.x <= q.bb[3] && c.z >= q.bb[2] && c.z <= q.bb[5]).sort((a, b) => (a.bb[3] - a.bb[0]) * (a.bb[5] - a.bb[2]) - (b.bb[3] - b.bb[0]) * (b.bb[5] - b.bb[2]))[0]; if (q) y = q.bb[1] + (all[c._m].st === 15 ? 0 : 1); }   // 폐광 수레 상자 높이는 통로 바닥, 지하 요새는 바닥 위
    return { ...c, y }; }), cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, s: 0, sel: -1, hov: -1, selPiece: null, ext: [x1 - x0 + 1, z1 - z0 + 1] });
  const mainPcs = pcs.filter(p => p._m === 0);
  { const hst = {}; for (const p of mainPcs) { const a = (p.bb[3] - p.bb[0] + 1) * (p.bb[5] - p.bb[2] + 1); hst[p.bb[1]] = (hst[p.bb[1]] || 0) + a; }
    PLAN.repY = +Object.entries(hst).sort((a, b) => b[1] - a[1])[0][0] + 2; }   // 바닥이 가장 넓은 높이 + 2 (벽을 자르는 높이)
  if (st === 13 && PLAN.tops) {   // 고대 도시: 1층 바닥(위에서 보이는 면이 가장 많은 높이) 위, 발 높이에서 자름
    const hs = {};
    for (const p of PLAN.all) if (p._m === 0 && p.el.t === "s") { const a = PLAN.tops.get(p.el.l); for (let i = 1; i < a.length; i += 5) { const yy = a[i] + p.pos[1]; hs[yy] = (hs[yy] || 0) + 1; } }
    const top = Object.entries(hs).sort((a, b) => b[1] - a[1])[0]; if (top) PLAN.repY = +top[0] + 1;
  }
  PLAN.members = all;
  const noCh = ED && !all.some(m => m.ch.length);   // 베드락 평면도 구조물: 상자는 계산하지 않아서 상자 표시를 모두 뺌
  box.querySelector(".pic").parentNode.style.display = box.querySelector(".phc").style.display = noCh ? "none" : "";
  { const cnt = {}; for (const m of all.slice(1)) cnt[m.st] = (cnt[m.st] || 0) + 1;
    PLAN.groupTxt = Object.entries(cnt).map(([t, n]) => `${PLAN_NAME[t]} ${n}`).join(", ");
    const main = c => c.ch.filter(q => !/^pots\/|dispenser/.test(q.t)).length;
    box.querySelector(".pml").innerHTML = (st === 9 ? `<p class="d">Baissez le curseur de couches pour enlever le toit et voir les salles.</p>` : st === 8 ? `<p class="d">Le curseur de couches montre un étage à la fois. Les salles aux éponges contiennent des éponges mouillées.</p>` : "") + (st === 11 ? `<p class="d">Certains blocs d’or peuvent manquer.</p>` : "") + (st === 1 || st === 2 || (st === 4 && all[0].pcs.length > 1) ? `<p class="d">Baissez le curseur de couches pour voir la partie souterraine.</p>` : "") + (st === 1 || st === 6 || st === 7 ? `<p class="d">La hauteur peut varier de quelques blocs.</p>` : "") + (st === 26 ? `<p class="d">Les arbres ne sont pas dessinés.</p>` : st === 24 ? `<p class="d">La structure est enfouie. Parfois, seul le haut de la tour dépasse du sol.</p>` : "") + (st === 27 && !ED ? `<p class="d">Les salles du fort sont dessinées à leur position et à leur hauteur exactes. Le terrain alentour n’est pas dessiné.</p>` : "") + (all.length > 1 ? `<p class="d">Structures dont les espaces se rejoignent ou dont l’adaptation du terrain se chevauche. Cochez pour les dessiner ensemble.</p>` : "") +
      all.map((m, i) => `<label class="mrow"><input type="checkbox" data-m="${i}"${PLAN.showSet.has(i) ? " checked" : ""}${i === 0 ? " disabled" : ""}><span><a href="#" data-g="${i}">${PLAN_NAME[m.st]}</a>${i === 0 ? ' <span class="d">Sélectionnée</span>' : ""}<br><span class="d">${m.x}\u00a0 ${m.z}${noCh || (!m.ch.length && !can("loot", m.st)) ? "" : ` · coffres ${main(m)}`}</span></span></label>`).join("");
    box.querySelectorAll(".pml input[data-m]").forEach(el => el.onchange = () => { const i = +el.dataset.m; el.checked ? PLAN.showSet.add(i) : PLAN.showSet.delete(i); try { localStorage.setItem("planGrp", PLAN.showSet.size > 1 ? "1" : "0"); } catch (x) {} planDetail(null); planSetup(); });
    box.querySelectorAll(".pml a[data-g]").forEach(el => el.onclick = ev => { ev.preventDefault(); const m = all[+el.dataset.g]; PLAN.cx = m.cx; PLAN.cz = m.cz; drawPlan(); });
  }
  const yr = box.querySelector(".py"); yr.min = y0; yr.max = y1; yr.value = st === 13 ? PLAN.repY : Math.round((y0 + y1) / 2); box.querySelector(".pall").checked = true;
  const main = PLAN.chests.filter(c => !/^pots\/|dispenser/.test(c.t)).length;
  box.querySelector(".pc").textContent = noCh || ((st === 24 || st === 3 || st === 4 || st === 8 || st === 9) && !PLAN.chests.length) ? "" : `Coffres ${main}${PLAN.chests.length > main ? ` (+ pots et distributeurs ${PLAN.chests.length - main})` : ""}` + (PLAN.groupTxt ? ` · structures reliées ${all.length - 1}` : "");
  const LG = { 8: ["core", "sponge", "elder", "entry", "room", "big", "wing"].map(k => [MON_COL[k], MON_KO[k]]), 9: [["#4f9a5b", "Salle"], ["#c0507a", "Salle secrète"], ["#c9a227", "Escalier"], ["#8a7a5a", "Couloir"]], 18: [["#7a2e2e", "Pont"], ["#5a4646", "Couloir du château"], ["#c9a227", "Couloir coudé (peut avoir des coffres)"], ["#3f7a4a", "Salle des verrues du Nether"], ["#c0263a", "Verrues du Nether"], ["#d0772c", "Salle du générateur de blazes"]], 19: [["#d4a13a", "Salle au trésor"], ["#9a5a3a", "Écuries"], ["#7a4a8a", "Logements"], ["#6b6f78", "Pont"]], 21: [["#7a4a8a", "Couche"], ["#9b6bb0", "Tour"], ["#6b6f78", "Pont"], ["#c9a227", "Navire de l’End"]], 27: [["#2fa37a", "Salle du portail"], ["#8a5a2b", "Bibliothèque"], ["#c9a227", "Couloir à coffre"], ["#4a6fa5", "Carrefour de salles"], ["#b0563f", "Cellule de prison"], ["#5d636b", "Couloir"]], 13: [["#7b5cc4", "Centre de la cité"], ["#2f8f8a", "Bâtiment"], ["#4a5560", "Mur"], ["#9a7b4f", "Entrée"]], 25: [["#c97b3a", "Salle"], ["#5a6f8a", "Couloir"], ["#4f9a5b", "Carrefour"], ["#d4b13a", "Récompense"], ["#d04a4a", "Générateur"]], 5: [["#d4a13a", "Centre du village"], ["#a0613a", "Bâtiment"], ["#8a7a5a", "Chemin"]], 24: [["#d4a13a", "Tour"], ["#a0613a", "Bâtiment"], ["#8a7a5a", "Chemin"], ["#6b7680", "Décoration"]], 10: [["#d4a13a", "Tour de guet"], ["#4f9a5b", "Tente"], ["#5a6f8a", "Cage"]], 26: [["#d4a13a", "Tente"], ["#4f9a5b", "Campement"]] };
  const types = [...new Set(members.map(m => m.st))], lg = types.flatMap(t => t === 15 ? MS_COL.map((c, i) => [c, types.length > 1 ? `${PLAN_NAME[15]} ${MS_KO[i]}` : MS_KO[i], 15]) : (LG[t] || []).map(([c, n]) => [c, types.length > 1 ? `${PLAN_NAME[t]} ${n}` : n, t]));
  PLAN.lg = lg; planObjects(); planLegend();
  drawPlan();
}
// 평면도에서 켜고 끄는 것: 상자·통·항아리·발사기. 끈 종류는 그리지 않고 눌리지도 않음 (다음에 열 때도 기억)
const OBJ_KIND = { chest: "Coffre", barrel: "Tonneau", pot: "Pot", disp: "Distributeur" }, OBJ_COL = { chest: "#ffd54a", barrel: "#b07a3a", pot: "#e58fb0", disp: "#9aa3ab" };
const objKind = t => /pots\//.test(t) ? "pot" : /dispenser/.test(t) ? "disp" : /barrel/.test(t) ? "barrel" : "chest";
const objOff = new Set((() => { try { return (localStorage.getItem("planHide") || "").split(",").filter(k => OBJ_KIND[k]); } catch (e) { return []; } })());
const objVis = c => !objOff.has(objKind(c.t));
function planObjects() {
  const box = $("planBox"), cnt = {}; for (const c of PLAN.chests) { const k = objKind(c.t); cnt[k] = (cnt[k] || 0) + 1; }
  const ks = Object.keys(OBJ_KIND).filter(k => cnt[k]); box.querySelector(".pobs").hidden = !ks.length;
  box.querySelector(".pob").innerHTML = ks.map(k => `<button type="button" class="pobj" data-k="${k}" aria-pressed="${!objOff.has(k)}" style="--c:${OBJ_COL[k]}"><i></i>${OBJ_KIND[k]}<b>${cnt[k]}</b></button>`).join("");
  box.querySelectorAll(".pobj").forEach(b => b.onclick = () => { const k = b.dataset.k; objOff.has(k) ? objOff.delete(k) : objOff.add(k); b.setAttribute("aria-pressed", String(!objOff.has(k)));
    try { localStorage.setItem("planHide", [...objOff].join(",")); } catch (e) {} box.querySelector(".cpop").hidden = true; PLAN.multi = null; PLAN.hov = -1; planDetail(null); drawPlan(); });
}
// 색 안내: 조각 테두리 색은 테두리를 켰을 때만. 블록 그림 없이 색 칸으로 그리는 구조물(지하 요새·네더 요새·폐광)은 늘 보여 줌
function planLegend() {
  const box = $("planBox"), ol = box.querySelector(".pol").checked, ras = !!planRaster(), used = new Set(PLAN.pcs.map(p => planColor(p._st, p))), wart = PLAN.pcs.some(p => p.el.l === "NeCSR");
  const L = (PLAN.lg || []).map(([c, n, t]) => [c, n, !ras || t === 15 || t === 18 || t === 27 || t === 8]).filter(([c, , fill], i) => !(ras && (PLAN.lg[i] || [])[2] === 5) && (fill || ol) && (c === "#c0263a" ? wart : used.has(c)));
  box.querySelector(".lgs").hidden = !L.length;
  box.querySelector(".lg").innerHTML = L.map(([c, n, fill]) => `<span><i${fill ? "" : ' class="ol"'} style="--c:${c}"></i>${n}</span>`).join("");
}
// 항공샷: 템플릿마다 위에서 보이는 블록(위가 빈 블록)을 받아 와서, 조각 위치·회전대로 깔고 높이로 음영
const DYE = { white: "#e9ecec", orange: "#f07613", magenta: "#bd44b3", light_blue: "#3aafd9", yellow: "#f8c527", lime: "#70b919", pink: "#ed8dac", gray: "#3e4447", light_gray: "#8e8e86", cyan: "#158991", purple: "#792aac", blue: "#35399d", brown: "#724728", green: "#546d1b", red: "#a12722", black: "#141519" };
const WOOD = { oak: "#a2824e", spruce: "#6b4f2e", dark_oak: "#4a321b", acacia: "#ad5d32", jungle: "#9c6e4a", birch: "#c8b77a", mangrove: "#773934", cherry: "#e2b2a8", bamboo: "#c4b04f", pale_oak: "#d9d0cb", poplar: "#b79a62" };
function blockColor(n) {
  const dye = Object.keys(DYE).sort((a, b) => b.length - a.length).find(d => n.startsWith(d + "_"));
  if (dye && /wool|carpet|bed|terracotta|candle|banner|concrete|glass/.test(n)) return DYE[dye];
  const wd = Object.keys(WOOD).sort((a, b) => b.length - a.length).find(w => n.includes(w + "_"));
  if (/leaves/.test(n)) return /orange_poplar/.test(n) ? "#d07a2a" : /red_poplar/.test(n) ? "#b0392e" : /yellow_poplar/.test(n) ? "#d9b23a" : /cherry/.test(n) ? "#e7a9c4" : /pale_oak/.test(n) ? "#8b938a" : "#3f7f2f";
  if (wd) return /log|wood/.test(n) && !/stripped/.test(n) ? shadeHex(WOOD[wd], 0.75) : WOOD[wd];
  const R = [[/mud_brick/, "#8a6a50"], [/brewing_stand/, "#8a7a5a"], [/gravel/, "#857f7d"], [/red_sand/, "#b8622a"], [/pale_moss/, "#9aa08f"], [/coal_ore/, "#5c5c5c"], [/iron_ore/, "#a08a78"], [/resin/, "#e07a22"], [/straw/, "#c9a52d"], [/mushroom/, "#a05a45"], [/^brick_/, "#965a46"], [/allium|bluet|orchid|daisy|lily|lilac|peony|tulip|petals|rose|cornflower|eyeblossom|wildflowers|bush|litter|cocoa|carrots|potatoes|cane|seagrass|dry_grass/, "#5d9a3c"], [/gilded_blackstone/, "#5a4526"], [/gold_block/, "#e6c23c"], [/blackstone/, "#35303a"], [/nether_wart_block/, "#7a1a1a"], [/crimson|warped/, "#6b2a3a"], [/soul_sand|soul_soil/, "#4e3b2e"], [/purpur/, "#a77ba7"], [/end_stone/, "#dbde9e"], [/end_rod/, "#f2ece0"], [/obsidian/, "#1b1426"], [/shulker/, "#8e5b8e"], [/dragon_head|banner/, "#6b2a6b"],
    [/sculk/, "#15606a"], [/soul_(fire|lantern|torch)/, "#5fd3d7"], [/lantern|torch|lamp|campfire|glowstone|shroomlight/, "#f0c060"], [/reinforced_deepslate/, "#5a6160"],
    [/deepslate_tile/, "#55555e"], [/deepslate_brick/, "#64646d"], [/chiseled_deepslate/, "#6e6e77"], [/deepslate/, "#6a6a73"], [/basalt/, "#55565a"],
    [/oxidized/, "#4fa58c"], [/copper/, "#c06a45"], [/vault|trial_spawner/, "#3c4448"], [/tuff/, "#6c6d66"],
    [/mossy|moss/, "#5f7a4a"], [/stone_brick/, "#7a7a7a"], [/smooth_stone/, "#9a9a9a"], [/cobble/, "#6f6f6f"], [/andesite/, "#8a8b8b"], [/diorite/, "#c8c8c4"], [/granite/, "#9a6b55"], [/sandstone/, "#d8cc95"], [/stone|stonecutter|grindstone/, "#7d7d7d"],
    [/sandstone|sand/, "#d8cc95"], [/terracotta/, "#985f45"], [/bricks/, "#965a46"], [/grass_block/, "#6aa84f"], [/short_grass|tall_grass|fern|vine|sapling|wheat|stem|flower|poppy|dandelion|dead_bush|cactus/, "#5d9a3c"],
    [/dirt_path/, "#94793e"], [/farmland/, "#6e4b2a"], [/dirt|clay|podzol/, "#8b6a46"], [/water/, "#3f76e4"], [/lava|magma/, "#e0611c"], [/packed_ice|blue_ice/, "#7aa6f0"], [/ice/, "#a5c3f5"], [/snow/, "#f4f8f8"],
    [/hay/, "#c9a52d"], [/pumpkin/, "#d98a1a"], [/melon/, "#7fae2a"], [/glass/, "#bcd9e0"], [/iron|chain|anvil|cauldron/, "#a7a7a7"], [/bookshelf|lectern|barrel|chest|crafting|cartography|fletching|smithing|loom|composter|note_block/, "#8f6b3f"],
    [/furnace|smoker|dispenser|dropper|hopper|piston|observer/, "#6a6a6a"], [/redstone|repeater|comparator|lever/, "#b02a1a"], [/bone/, "#e3dcc0"], [/cobweb/, "#dddddd"], [/pot/, "#9a5b3e"], [/bell/, "#e0b533"]];
  for (const [re, c] of R) if (re.test(n)) return c;
  return "#8a8a8a";
}
function shadeHex(h, f) { const v = parseInt(h.slice(1), 16); return "#" + [16, 8, 0].map(k => Math.min(255, Math.round(((v >> k) & 255) * f)).toString(16).padStart(2, "0")).join(""); }
const topsCache = {};
function topsData(name) {
  return keepOK(topsCache, name, () => getJSON("../jigsaw/" + name + "_tops.json").then(d => {
    const col = d.B.map(b => { const v = parseInt(blockColor(b).slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }), T = {};
    return { col, names: d.B, get(t) {   // 템플릿 → Int16Array [x, y, z, 블록, ...]
      if (T[t]) return T[t]; const r = d.R[t], sz = (PLAN.tsize[t] || [1, 1, 1])[2], out = [];
      if (r) for (const c of r.split(";")) { const [k, v] = c.split(":"), xz = +k, a = v.split(","); for (let i = 0; i < a.length; i += 3) out.push(Math.floor(xz / sz), +a[i], xz % sz, +a[i + 1], +a[i + 2]); }
      return T[t] = Int16Array.from(out); } };   // [x, 맨 위 y, z, 블록, 아래로 이어진 칸 수] × n
  }));
}
// "자동" 층: 조각마다 상자·용암·금 블록 같은 볼거리가 가장 많이 보이는 높이에서 자름 (같으면 높은 쪽)
const CUT_W = [[/^(chest|trapped_chest|barrel)$/, 40], [/spawner|vault/, 20], [/^gold_block$/, 5], [/gilded/, 3], [/^lava$/, 2], [/magma/, 1], [/decorated_pot/, 3]];
function pieceCut(p, tp) {
  if (p._cut !== undefined) return p._cut;
  const els = p.el.t === "l" ? p.el.e : [p.el];
  const cols = new Map(); let lo = 1e9, hi = -1e9;
  for (const el of els) { if (el.t !== "s") continue; const a = tp.get(el.l);
    for (let i = 0; i < a.length; i += 5) { const k = a[i] * 4096 + a[i + 2], y = a[i + 1];
      const n = tp.names[a[i + 3]] || ""; let w = 0; for (const [re, v] of CUT_W) if (re.test(n)) { w = v; break; }
      if (!cols.has(k)) cols.set(k, []); cols.get(k).push([y, w]); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  let best = hi, bs = 0;
  if (cols.size) { for (const v of cols.values()) v.sort((a, b) => b[0] - a[0]);
    for (let c = hi; c >= lo; c--) { let sc = 0; for (const v of cols.values()) { const t = v.find(e => e[0] <= c); if (t) sc += t[1]; } if (sc > bs) { bs = sc; best = c; } } }
  p._score = bs / Math.max(1, (p.bb[3] - p.bb[0] + 1) * (p.bb[5] - p.bb[2] + 1));   // 넓이당 볼거리 (겹친 조각 중 누구를 보여 줄지)
  return p._cut = (bs > 0 ? best : hi) + p.pos[1];
}
// 보루 잔해 "자동" 높이: 종류마다 정한 규칙 (사용자가 정해 준 기준)
const BASTION_KO = { units: "Logements", hoglin_stable: "Écuries de hoglins", treasure: "Salle au trésor", bridge: "Pont" };
function bastionType(pcs) { const n = (pcs.find(p => p.el.t === "s") || {}).el; const m = n && /bastion\/(units|hoglin_stable|treasure|bridge)/.exec(n.l); return m ? m[1] : ""; }
function bastionCuts(m, tp) {
  if (m._bcut) return; m._bcut = true;
  const ty = bastionType(m.pcs), P = PLAN;
  const chestsIn = ps => P.chests.filter(c => ps.some(p => c.x >= p.bb[0] && c.x <= p.bb[3] && c.z >= p.bb[2] && c.z <= p.bb[5] && c.y >= p.bb[1] && c.y <= p.bb[4])).map(c => c.y);
  const mode = (ys, preferHigh) => { const cnt = {}; for (const y of ys) cnt[y] = (cnt[y] || 0) + 1; let best = null, bc = 0;
    for (const [y, c] of Object.entries(cnt)) if (c > bc || (c === bc && (preferHigh ? +y > best : +y < best))) { bc = c; best = +y; } return best; };
  const setAll = (ps, y) => { for (const p of ps) { p._cut = y === null ? p.bb[4] : y; p._score = 0; } };
  const pcs = m.pcs.filter(p => p.el.t === "s" || p.el.t === "l");
  if (ty === "treasure" || ty === "units") {
    const isC = p => ty === "treasure" ? /treasure\/(bases|brains|roofs\/center_roof)/.test(p.el.l || "") : /units\/center_pieces/.test(p.el.l || "");
    const center = pcs.filter(isC), side = pcs.filter(p => !isC(p));
    const cy = chestsIn(center); setAll(center, ty === "treasure" ? 37 : cy.length ? Math.max(...cy) : null);   // 가운데 건물: 보물 방은 Y 37 고정, 주거 구역은 내려가다 처음 만나는 상자 높이
    if (ty === "treasure") for (const p of side) { const ys = chestsIn([p]); p._cut = ys.length ? Math.min(...ys) : p.bb[4]; p._score = ys.length ? 1 : 0; }   // 옆 건물: 올라가다 처음 만나는 상자 높이
    else setAll(side, mode(chestsIn(side), false));   // 주거 구역 옆 건물: 올라가며 상자가 가장 많은 높이
  } else if (ty === "hoglin_stable") setAll(pcs, mode(chestsIn(pcs), true));   // 마구간: 내려가며 상자가 가장 많은 높이
  else if (ty === "bridge") {   // 다리: 내려가며 용암이 가장 많이 보이는 높이
    const cols = new Map(); let lo = 1e9, hi = -1e9;
    for (const p of pcs) for (const el of (p.el.t === "l" ? p.el.e : [p.el])) { if (el.t !== "s") continue; const a = tp.get(el.l);
      for (let i = 0; i < a.length; i += 5) { const r = p.rot, q = r === 0 ? [a[i], a[i + 2]] : r === 1 ? [-a[i + 2], a[i]] : r === 2 ? [-a[i], -a[i + 2]] : [a[i + 2], -a[i]];
        const k = (q[0] + p.pos[0]) * 65536 + (q[1] + p.pos[2]), y = a[i + 1] + p.pos[1], lava = (tp.names[a[i + 3]] || "") === "lava";
        if (!cols.has(k)) cols.set(k, []); cols.get(k).push([y, lava]); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    for (const v of cols.values()) v.sort((x, z) => z[0] - x[0]);
    let best = hi, bs = -1; for (let c = hi; c >= lo; c--) { let sc = 0; for (const v of cols.values()) { const t = v.find(e => e[0] <= c); if (t && t[1]) sc++; } if (sc > bs) { bs = sc; best = c; } }
    setAll(pcs, best);
  }
}
function planRaster() {
  const P = PLAN; if (!P.tops && !Object.keys(P.topsBy || {}).length) return null;
  const fy = planFloor(), key = fy === null ? "all" : fy;
  if (P.rkey === key) return P.raster;
  const [x0, z0] = [P.box[0], P.box[1]], W = P.ext[0], H = P.ext[1];
  const hy = new Int16Array(W * H).fill(-32768), cb = new Int16Array(W * H).fill(-1), cbT = new Array(W * H), cm = new Int8Array(W * H).fill(-1);
  // 겹친 구조물: 다른 구조물 중 가장 높은 블록도 기억해서, 위에 있는 구조물을 반투명하게 겹쳐 그림
  const hy2 = new Int16Array(W * H).fill(-32768), cb2 = new Int16Array(W * H).fill(-1), cbT2 = new Array(W * H), cm2 = new Int8Array(W * H).fill(-1);
  const MSC = { col: MS_COL.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))) };   // 폐광: 통로·교차로·방·계단
  const cpri = new Float32Array(W * H).fill(-1), cutK = new Uint8Array(W * H);
  // 같은 구조물 안에서 조각이 겹치면: "자동"일 땐 넓이당 볼거리가 많은 조각이 이김 (지붕·윗층이 상자를 가리지 않게), 같으면 높은 블록
  const setB = (k, Y, b, tp, m) => {
    const pri = P.curPri || 0;
    if (cm[k] === m || cm[k] < 0) { if (pri > cpri[k] || (pri === cpri[k] && Y >= hy[k])) { hy[k] = Y; cb[k] = b; cbT[k] = tp; cm[k] = m; cpri[k] = pri; } return; }
    if (Y >= hy[k]) { if (hy[k] > hy2[k] || cm2[k] === m) { hy2[k] = hy[k]; cb2[k] = cb[k]; cbT2[k] = cbT[k]; cm2[k] = cm[k]; } hy[k] = Y; cb[k] = b; cbT[k] = tp; cm[k] = m; }
    else if (Y >= hy2[k] || cm2[k] < 0) { hy2[k] = Y; cb2[k] = b; cbT2[k] = tp; cm2[k] = m; }
  };
  const put = (el, pos, r) => {
    if (el.t === "l") { el.e.forEach(e => put(e, pos, r)); return; }
    if (el.t !== "s") return;
    const tp = P.topsBy[P.curSt] || P.tops; if (!tp) return; const a = tp.get(el.l);
    const cut = fy !== null ? fy : P.curCut, mi = el.mi;   // mi: 뒤집힌 조각 (삼림 대저택)
    for (let i = 0; i < a.length; i += 5) {
      const u = mi === 1 ? -a[i] : a[i], v = mi === 2 ? -a[i + 2] : a[i + 2], q = r === 0 ? [u, v] : r === 1 ? [-v, u] : r === 2 ? [-u, -v] : [v, -u];
      const X = q[0] + pos[0] - x0, Z = q[1] + pos[2] - z0; let Y = a[i + 1] + pos[1];
      if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
      if (el.it) { let n = a[i + 4]; if (Y > cut) { n -= Y - cut; Y = cut; } while (n > 0 && !kept(X + x0, Y, Z + z0, el.it)) { n--; Y--; } if (n <= 0) continue; }   // 바다 폐허: 무너진 블록은 뺌
      if (Y > cut) { if (Y - a[i + 4] + 1 > cut) continue; Y = cut; cutK[Z * W + X] = 1; }   // 자르는 높이를 지나는 기둥·벽은 잘린 단면으로
      setB(Z * W + X, Y, a[i + 3], tp, P.curM);
    }
  };
  for (const p of P.all) {
    P.curSt = p._st; P.curM = p._m || 0;
    if (p._st === 15) {   // 폐광 조각은 바닥 높이에 나무색 칸으로
      const Y = p.bb[1]; if (fy !== null && Y > fy) continue;
      P.curPri = 0; for (let z = p.bb[2]; z <= p.bb[5]; z++) for (let x = p.bb[0]; x <= p.bb[3]; x++) { const X = x - x0, Z = z - z0; if (X >= 0 && Z >= 0 && X < W && Z < H) setB(Z * W + X, Y, p.el.ms, MSC, P.curM); }
      continue;
    }
    { // "전체 보기": 보루 잔해만 종류별 규칙 높이로 자르고, 나머지 구조물은 그대로 위에서 본 항공샷
      const tp = P.topsBy[p._st] || P.tops, bas = fy === null && tp && p._st === 19;
      if (bas) bastionCuts(P.members[p._m], tp);
      P.curCut = bas ? pieceCut(p, tp) : 1e9; P.curPri = bas ? p._score || 0 : 0; }
    put(p.el, p.pos, p.rot);
  }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), im = g.createImageData(W, H), d = im.data;
  let lo = 32767, hi = -32768; for (let k = 0; k < W * H; k++) if (cb[k] >= 0) { lo = Math.min(lo, hy[k]); hi = Math.max(hi, hy[k]); }
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const k = z * W + x; if (cb[k] < 0) continue;
    const c = cbT[k].col[cb[k]], h0 = hy[k];
    // 높이 음영: 북서쪽에서 빛이 온다고 보고 북·서 이웃과의 높이 차로 밝기 (경사가 클수록 진하게)
    const hn = z > 0 && cb[k - W] >= 0 ? hy[k - W] : h0, hw = x > 0 && cb[k - 1] >= 0 ? hy[k - 1] : h0;
    const sl = Math.max(-4, Math.min(4, (h0 - hn) + (h0 - hw)));
    let f = 0.92 + sl * 0.06;
    // 그림자: 북서쪽 6칸 안에 이 칸보다 충분히 높은 블록이 있으면 그늘
    for (let t = 1; t <= 6; t++) { const xx = x - t, zz = z - t; if (xx < 0 || zz < 0) break; const q = zz * W + xx; if (cb[q] >= 0 && hy[q] - h0 >= t + 1) { f *= 0.72 + 0.04 * t; break; } }
    // 낮은 데로 떨어지는 가장자리(남·동 이웃이 더 낮음)는 테두리처럼 조금 어둡게
    const hs = z < H - 1 && cb[k + W] >= 0 ? hy[k + W] : -32768, he = x < W - 1 && cb[k + 1] >= 0 ? hy[k + 1] : -32768;
    if (h0 - Math.max(hs, he) >= 2 && Math.max(hs, he) > -32768) f *= 0.88;
    f *= 0.72 + 0.28 * (hi > lo ? (h0 - lo) / (hi - lo) : 1);     // 낮은 곳은 어둡게
    if (cutK[k] && hy[k] >= (fy !== null ? fy : -1e9)) f *= 0.82;   // 잘린 단면은 살짝 어둡게
    let r = c[0] * f, gg = c[1] * f, bl = c[2] * f;
    if (cb2[k] >= 0) { const c2 = cbT2[k].col[cb2[k]], f2 = 0.7 + 0.3 * (hi > lo ? (hy2[k] - lo) / (hi - lo) : 1), A = 0.3;   // 위 구조물 30%, 아래 구조물 70%
      r = r * A + c2[0] * f2 * (1 - A); gg = gg * A + c2[1] * f2 * (1 - A); bl = bl * A + c2[2] * f2 * (1 - A); }
    d[k * 4] = Math.min(255, r); d[k * 4 + 1] = Math.min(255, gg); d[k * 4 + 2] = Math.min(255, bl); d[k * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  P.rh = hy; P.rb = cb; P.rbT = cbT;   // 확대했을 때 격자·블록 경계를 그리려고 남겨 둠
  P.rkey = key; P.raster = cv; return cv;
}
// 주변 지형: 땅속 구조물은 높이 Y의 단면(돌·동굴·물·용암), 마을은 지표면을 위에서 본 모습
function biomeGround(id) {
  const b = (BIOMES.find(v => v.id === id) || {}).en || "";
  if (/badlands/.test(b)) return [181, 101, 43];
  if (/desert|beach/.test(b) && !/snowy/.test(b)) return [216, 204, 149];
  if (/snowy|frozen|ice|grove|jagged|slopes/.test(b)) return [216, 224, 230];
  if (/stony|peaks|gravelly/.test(b)) return [125, 125, 125];
  if (/swamp/.test(b)) return [76, 101, 56];
  if (/jungle/.test(b)) return [70, 150, 40];
  if (/savanna/.test(b)) return [150, 160, 80];
  if (/mushroom/.test(b)) return [150, 120, 140];
  if (/dark_forest/.test(b)) return [80, 126, 58];
  if (/taiga/.test(b)) return [100, 142, 88];
  if (/forest|grove/.test(b)) return [96, 152, 70];
  return [112, 164, 84];
}
// 게임처럼 구조물이 주변 땅을 다듬은 결과를 반영 (마을 beard_thin, 고대 도시 beard_box, 시련의 회당 encapsulate)
// gld = 조각 바닥에서 땅 높이까지. 단단한 조각은 모두 시작 조각의 땅 높이를 따르므로 0이나 음수일 수 있음 (|| 1로 쓰면 안 됨)
function planBeard() {
  const TY = { 5: 2, 13: 3, 25: 4, 10: 2, 24: 1, 26: 2 }, rig = [], jn = [];
  for (const m of PLAN.allMembers) { if (!TY[m.st]) continue; const g0 = m.pcs[0].bb[1] + 1;
    if (ED && m.st === 5) { for (const v of m.pcs[0].rg || []) rig.push(v); continue; }   // 베드락 마을은 bedVilBeard와 같은 자료
    for (const p of m.pcs) {
      const soft = p.el.pr === "t";   // 땅을 따라가는 길은 땅을 다듬지 않음
      if (!soft) rig.push(...p.bb, p.gld ?? (m.st === 13 ? g0 - p.bb[1] : 1), TY[m.st]);
      for (const j of p.jn || []) jn.push(...j); } }
  return [rig, jn];
}
// 평면도 주변 지형 계산은 따로 도는 일꾼이 맡음 (화면이 멈추지 않게). 엔진은 256칸 타일을 옮길 때마다 동굴을 다시 계산하므로,
// 높이마다 부르지 않고 타일 하나에서 필요한 높이를 모두 계산한 뒤 다음 타일로 넘어감
function planWorker() {
  self.addEventListener("unhandledrejection", e => setTimeout(() => { throw e.reason; }, 0));
  onmessage = async ev => {
    const d = ev.data, w = wasiImports(), ex = w.bind((await WebAssembly.instantiate(d.module, w.imp)).exports), [x0, z0] = d.box, [W, H] = d.ext, N = W * H;
    ex.set_mcv(d.mcv); ex.set_ed(d.ed); ex.set_seed_dim(d.lo, d.hi, ex.mc_wd(), 0);
    const put = v => { const p = ex.malloc(v.length * 4 + 4); new Int32Array(ex.memory.buffer, p, v.length).set(v); return p; };
    ex.beard_set(put(d.rig), d.rig.length / 8, put(d.jn), d.jn.length / 3, 0);
    const tiles = []; for (let tz = Math.floor(z0 / 256) * 256; tz < z0 + H; tz += 256) for (let tx = Math.floor(x0 / 256) * 256; tx < x0 + W; tx += 256)
      tiles.push([Math.max(tx, x0), Math.max(tz, z0), Math.min(tx + 256, x0 + W), Math.min(tz + 256, z0 + H)]);
    if (d.vil) {   // 마을: 땅 높이. 협곡·동굴 입구로 뚫린 곳은 바닥까지 내려감. kind: 0 땅, 1 물, 2 용암, 3 파인 바닥
      const hp = ex.malloc(N * 2), wp = ex.malloc(N), q = ex.malloc(4); ex.surf_area(x0, z0, W, H, hp, wp);
      const hy = new Int16Array(ex.memory.buffer, hp, N).slice(), kind = new Uint8Array(ex.memory.buffer, wp, N).slice(), deep = new Uint8Array(N), id = new Int16Array(N).fill(-1);
      const at = (x, y, z) => { ex.slice_area(x, z, 1, 1, y, q); return new Uint8Array(ex.memory.buffer, q, 1)[0]; };   // 0 땅, 1 공기, 2 물, 3 용암
      for (const [ax, az, bx, bz] of tiles) for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) { const k = (z - z0) * W + x - x0;
        if (!kind[k]) { const top = hy[k]; let y = top - 1, v = at(x, y, z); while (v === 1 && y > -60) v = at(x, --y, z);
          if (y < top - 1) { hy[k] = y + 1; kind[k] = v === 2 ? 1 : v === 3 ? 2 : 3; } }
        if (kind[k] === 1 && !((x - x0) & 1) && !((z - z0) & 1)) { let n = 1; while (n < 14 && at(x, hy[k] - 1 - n, z) === 2) n++; deep[k] = n; } }   // 물 깊이는 두 칸마다
      for (let k = 0; k < N; k++) if (!kind[k]) id[k] = ex.biome_at(x0 + k % W, z0 + (k / W | 0), hy[k]);
      postMessage({ hy, kind, deep, id }, [hy.buffer, kind.buffer, deep.buffer, id.buffer]);
    } else {   // 땅속 구조물: 높이마다 한 장씩. 지금 보는 높이에 필요한 것부터 보내고, 막대로 고를 수 있는 나머지를 이어서 계산
      const p = ex.malloc(256 * 256), seen = new Set();
      for (const [hi, lo] of d.runs) { const L = {}; for (let y = hi; y >= lo; y--) if (!seen.has(y)) { seen.add(y); L[y] = new Uint8Array(N); }
        for (const [ax, az, bx, bz] of tiles) { const w1 = bx - ax, h1 = bz - az;
          for (const y in L) { ex.slice_area(ax, az, w1, h1, +y, p); const s = new Uint8Array(ex.memory.buffer, p, w1 * h1), o = L[y]; for (let j = 0; j < h1; j++) o.set(s.subarray(j * w1, j * w1 + w1), (az - z0 + j) * W + ax - x0); } }
        postMessage({ layers: L }, Object.values(L).map(v => v.buffer)); }
    }
  };
}
let planWorkURL = "";
function planJobStop() { if (PLAN.job) PLAN.job.terminate(); PLAN.job = PLAN.vol = PLAN.ground = PLAN.terrLast = null; PLAN.terrWait = false; PLAN.terr = {}; PLAN.surf = null; }
function planJob() {
  const P = PLAN, [rig, jn] = planBeard(), yr = $("planBox").querySelector(".py"), y = planFloor() === null ? P.repY : planFloor(), low = v => Math.max(-64, v - SLICE_DEEP);
  if (!planWorkURL) planWorkURL = URL.createObjectURL(new Blob([wasiImports + "\n(" + planWorker + ")();"], { type: "text/javascript" }));
  const w = P.job = new Worker(planWorkURL), end = () => { w.terminate(); P.terrWait = false; if (P.on) drawPlan(); }; P.vol = {};
  const runs = PLAN_TOP.has(P.st) ? [] : [[y, low(y)], [Math.max(+yr.max, P.repY), low(Math.min(+yr.min, P.repY))]]; let left = runs.length;
  w.onerror = () => { if (P.job === w) end(); };
  w.onmessage = e => { if (P.job !== w) return; if (e.data.layers) { Object.assign(P.vol, e.data.layers); left--; } else { P.ground = e.data; left = 0; } if (left <= 0) end(); else if (P.on) drawPlan(); };
  w.postMessage({ module: wasmModule, mcv: MCV, ed: ED, lo: mapState.lo, hi: mapState.hi, rig, jn, box: P.box, ext: P.ext, vil: PLAN_TOP.has(P.st), runs });
}
const SLICE_DEEP = 9;   // 동굴 바닥을 찾아 내려가는 칸 수
function planTerrain() {   // 아직 계산 중이면 직전에 그린 지형을 그대로 보여 주고, 끝나면 일꾼이 다시 그리게 함
  const P = PLAN; if (P.st0 === 27 || mapState.dim !== 0) return null;   // 지하 요새는 높이를 정확히 몰라서 지형 단면을 그리지 않음
  if (!P.job) { P.terrWait = true; planJob(); }
  if (PLAN_TOP.has(P.st)) { if (!P.surf && P.ground) P.surf = planSurface(P.ground); return P.surf; }
  const y = planFloor() === null ? P.repY : planFloor();
  if (!P.terr[y] && P.vol[y] && P.vol[Math.max(-64, y - SLICE_DEEP)]) P.terr[y] = planSlice(y);
  P.terrWait = !P.terr[y];
  return P.terr[y] ? (P.terrLast = P.terr[y]) : P.terrLast;
}
const cellNoise = (x, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 255) / 255 - 0.5; };   // 칸마다 정해진 -0.5~0.5
function planPaint(col) {   // col(x, z, k) → [r, g, b]
  const W = PLAN.ext[0], H = PLAN.ext[1], cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), im = g.createImageData(W, H), d = im.data;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const k = z * W + x, c = col(x, z, k), i = k * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  g.putImageData(im, 0, 0); return cv;
}
function boxBlur(a, W, H, r) {   // 가로·세로로 한 번씩 평균 (가장자리는 있는 칸만)
  let s = Float32Array.from(a);
  for (const [n, m, dn, dm] of [[W, H, 1, W], [H, W, W, 1]]) { const o = new Float32Array(W * H);
    for (let j = 0; j < m; j++) { let sum = 0, c = 0; const b = j * dm;
      for (let i = 0; i < Math.min(r, n); i++) { sum += s[b + i * dn]; c++; }
      for (let i = 0; i < n; i++) { if (i + r < n) { sum += s[b + (i + r) * dn]; c++; } if (i - r - 1 >= 0) { sum -= s[b + (i - r - 1) * dn]; c--; } o[b + i * dn] = sum / c; } }
    s = o; }
  return s;
}
// 마을: 땅을 위에서 본 모습. 협곡·동굴 입구로 뚫린 곳은 그 바닥까지 내려가서 그림
function planSurface({ hy, kind, deep, id }) {
  const W = PLAN.ext[0], H = PLAN.ext[1], [x0, z0] = PLAN.box, bio = {};
  for (const b of new Set(id)) if (b >= 0) bio[b] = biomeGround(b);
  PLAN.surfY = hy;
  const sm = boxBlur(hy, W, H, 2), wide = boxBlur(hy, W, H, 9);
  let lo = 1e9, hi = -1e9; for (const v of hy) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return planPaint((x, z, k) => {
    const nz = cellNoise(x0 + x, z0 + z);
    if (kind[k] === 1) { const e = (z & ~1) * W + (x & ~1), n = Math.min(1, ((deep[e] || deep[k] || 2) - 1) / 9), f = 1 + nz * 0.04; return [(88 - 52 * n) * f, (152 - 74 * n) * f, (222 - 58 * n) * f]; }
    if (kind[k] === 2) return [222, 104 + nz * 30, 34];
    const L = x > 0 ? k - 1 : k, R = x < W - 1 ? k + 1 : k, U = z > 0 ? k - W : k, D = z < H - 1 ? k + W : k;
    let f = 1 + Math.max(-0.3, Math.min(0.2, (sm[R] - sm[L] + sm[D] - sm[U]) * 0.11));   // 북서쪽에서 빛이 오는 비탈 음영
    const up = Math.max(hy[U], hy[L]) - hy[k]; if (up > 0) f *= up > 2 ? 0.8 : up > 1 ? 0.87 : 0.94; else if (up < 0) f *= 1.03;   // 한 칸 턱
    const hole = wide[k] - hy[k]; if (hole > 1.5) f *= Math.max(0.5, 1 - (hole - 1.5) * 0.045);   // 둘레보다 낮은 구덩이는 어둡게
    f *= (0.86 + 0.14 * (hi > lo ? (hy[k] - lo) / (hi - lo) : 1)) * (1 + nz * 0.07);
    const c = kind[k] === 3 ? [122, 120, 118] : bio[id[k]]; return [c[0] * f, c[1] * f, c[2] * f];
  });
}
// 땅속 구조물: 높이 y에서 가로로 자른 모습. 동굴은 아래로 보이는 바닥까지 깊이에 따라 어둡게
function planSlice(y) {
  const W = PLAN.ext[0], H = PLAN.ext[1], [x0, z0] = PLAN.box, V = PLAN.vol, u = V[y], dep = new Uint8Array(W * H), low = new Uint8Array(W * H).fill(1), MAX = SLICE_DEEP;
  for (let k = 0; k < W * H; k++) if (u[k] === 1) { let n = 1, v = 1; while (n <= MAX && y - n >= -64 && (v = V[y - n][k]) === 1) n++; dep[k] = n; low[k] = v; }
  const t = Math.max(0, Math.min(1, y / 8)), rock = [62 + 42 * t, 58 + 40 * t, 58 + 34 * t], WA = [52, 104, 196], LA = [216, 96, 32];   // 심층암 → 돌
  return planPaint((x, z, k) => {
    const wx = x0 + x, wz = z0 + z, nz = cellNoise(wx, wz), L = x > 0 ? u[k - 1] : u[k], R = x < W - 1 ? u[k + 1] : u[k], U = z > 0 ? u[k - W] : u[k], D = z < H - 1 ? u[k + W] : u[k];
    if (u[k] === 0) { let f = 1 + nz * 0.1 + cellNoise(wx >> 2, wz >> 2) * 0.1, c = rock;
      if (L === 3 || R === 3 || U === 3 || D === 3) c = [rock[0] + 70, rock[1] + 22, rock[2]]; else if (L || R || U || D) f *= 1.32;   // 동굴 벽 가장자리는 밝게, 용암 옆은 붉게
      return [c[0] * f, c[1] * f, c[2] * f]; }
    const f0 = 1 + nz * 0.08, wall = !U || !L;
    if (u[k] !== 1) { const c = u[k] === 2 ? WA : LA, f = f0 * (wall ? 0.86 : 1); return [c[0] * f, c[1] * f, c[2] * f]; }
    const c = low[k] === 2 ? WA : low[k] === 3 ? LA : low[k] === 0 ? rock : [0, 0, 0], f = f0 * (low[k] > 1 ? 0.62 : 0.56) * (1 - (dep[k] - 1) / (MAX + 1)) * (wall ? 0.6 : 1);
    return [12 + c[0] * f, 14 + c[1] * f, 17 + c[2] * f];
  });
}
function planView() {
  const cv = $("planBox").querySelector("canvas"), w = cv.clientWidth, h = cv.clientHeight;
  if (!PLAN.s) PLAN.s = Math.min(w / (PLAN.ext[0] + 8), h / (PLAN.ext[1] + 8));
  return { cv, w, h, sx: X => (X - PLAN.cx) * PLAN.s + w / 2, sz: Z => (Z - PLAN.cz) * PLAN.s + h / 2 };
}
function planFloor() { const b = $("planBox"); return b.querySelector(".pall").checked ? null : +b.querySelector(".py").value; }
// 많이 확대했을 때: 블록 칸 격자(흐리게)와, 블록 종류나 높이가 바뀌는 경계(진하게)
function planGrid(g, w, h, sx, sz) {
  const P = PLAN, s = P.s; if (s < 7 || !P.rh) return;
  const W = P.ext[0], H = P.ext[1], hy = P.rh, cb = P.rb, cbT = P.rbT, X0 = P.box[0], Z0 = P.box[1];
  const xa = Math.max(0, Math.floor((0 - sx(X0)) / s)), xb = Math.min(W - 1, Math.ceil((w - sx(X0)) / s)), za = Math.max(0, Math.floor((0 - sz(Z0)) / s)), zb = Math.min(H - 1, Math.ceil((h - sz(Z0)) / s));
  const soft = new Path2D(), hard = new Path2D();
  const same = (a, b) => cb[a] === cb[b] && cbT[a] === cbT[b] && hy[a] === hy[b];
  for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
    const k = z * W + x; if (cb[k] < 0) continue;
    const px = sx(X0 + x), pz = sz(Z0 + z);
    if (x < W - 1 && cb[k + 1] >= 0) { const p = same(k, k + 1) ? soft : hard; p.moveTo(px + s, pz); p.lineTo(px + s, pz + s); }
    if (z < H - 1 && cb[k + W] >= 0) { const p = same(k, k + W) ? soft : hard; p.moveTo(px, pz + s); p.lineTo(px + s, pz + s); }
  }
  g.save(); g.lineWidth = 1;
  g.strokeStyle = "rgba(0,0,0," + Math.min(0.18, (s - 6) * 0.02) + ")"; g.stroke(soft);
  g.strokeStyle = "rgba(0,0,0," + Math.min(0.45, (s - 6) * 0.05) + ")"; g.stroke(hard);
  g.restore();
}
const isHouse = p => p._st === 8 ? /core|sponge|elder|entry/.test(p.el.l) : p._st === 9 ? planFloor() !== null && /1x1_as|1x2_s|2x2_s|stairs/.test(p.el.l) : p._st === 5 && /\/houses\/|town_centers/.test(pieceName(p).raw);
// 마을 건물 이름: 집 가운데에, 칸보다 길면 띄어쓰기에서 줄을 바꿈. 서로 겹치면 나중 것은 뺌 (확대하면 나옴)
function planHouseNames(g, sx, sz, on) {
  const H = PLAN.pcs.filter(p => isHouse(p) && on(p)); if (!H.length || PLAN.s < 1.6) return;
  const px = Math.max(10, Math.min(15, PLAN.s * 2)), put = []; g.font = `bold ${px}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 3.5; g.strokeStyle = "rgba(0,0,0,.85)"; g.fillStyle = "#fff";
  const rank = p => /small_|medium_|big_house|accessory/.test(pieceName(p).raw) ? 1 : 0;   // 직업 건물 먼저
  for (const p of H.sort((a, b) => rank(a) - rank(b))) {
    const s = pieceName(p).nm, W = Math.max((p.bb[3] - p.bb[0] + 1) * PLAN.s, 44), L = [];
    for (const w of s.split(" ")) { const q = L.length ? L[L.length - 1] + " " + w : w; if (L.length && g.measureText(q).width > W) L.push(w); else L[Math.max(0, L.length - 1)] = q; }
    const x = (sx(p.bb[0]) + sx(p.bb[3] + 1)) / 2, y = (sz(p.bb[2]) + sz(p.bb[5] + 1)) / 2, w = Math.max(...L.map(t => g.measureText(t).width)) / 2 + 2, h = L.length * px * 0.6;
    if (put.some(q => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < q[3] + h)) continue; put.push([x, y, w, h]);
    L.forEach((t, i) => { const yy = y + (i - (L.length - 1) / 2) * px * 1.15; g.strokeText(t, x, yy); g.fillText(t, x, yy); });
  }
  g.textBaseline = "alphabetic";
}
// 마을 3D: 평면도 창에서 마을을 색 블록으로 세움. 조각의 모든 층은 village_26_4_blocks(칸 종류 10가지), 위에서 보이는 블록의 색은 *_tops
const p3 = { on: false, lock: true, ease: 2.5, yaw: .6, pitch: .75, dist: 1, tx: 0, tz: 0, key: "", n: 0 };
const p3OK = () => PLAN.st0 === 5 && !ED && !!jigFile("v5") && mapState.dim === 0;
const P3_HINT = "Glisser : déplacer · deux doigts ou clic droit : tourner";
const p3Home = () => { const c = p3.cv; return { yaw: .6, pitch: .75, dist: .7 * Math.max(1, Math.min(1.7, c.clientHeight / Math.max(1, c.clientWidth) * .8)), tx: 0, tz: 0 }; };   // 처음 보는 자리. 세로로 긴 화면은 조금 멀리서
let p3St = null; const p3Data = () => p3St || (p3St = getJSON("../jigsaw/village_26_4_states.json").catch(e => { p3St = null; throw e; }));   // 조각의 모든 칸: 블록 이름과 방향·모양
// 블록 상태(이름[방향, 모양…])가 이루는 상자들 [x0, y0, z0, x1, y1, z1] (1/16칸). 꽉 찬 칸은 null. 게임의 모양을 상자로 옮긴 것
const P3_DIR = { east: [1, 0], south: [0, 1], west: [-1, 0], north: [0, -1] }, P3_CW = { north: "east", east: "south", south: "west", west: "north" };
function p3Turn(st, r) {   // 상태를 시계 방향으로 90도씩 r번 돌림
  const m = st.match(/^([^[]*)\[(.*)\]$/); if (!m || !r) return st; const p = {};
  for (const e of m[2].split(",")) { let [k, v] = e.split("="); for (let i = 0; i < r; i++) { k = P3_CW[k] || k; v = P3_CW[v] || (k === "axis" ? { x: "z", z: "x" }[v] || v : v); } p[k] = v; }
  return m[1] + "[" + Object.keys(p).sort().map(k => k + "=" + p[k]).join(",") + "]";
}
function p3Boxes(st) {
  const [n, q] = st.split("["), p = Object.fromEntries((q || "").replace("]", "").split(",").filter(Boolean).map(e => e.split("="))), f = P3_DIR[p.facing] || [0, 1], B = (a, b, c, d, e, g) => [[a, b, c, d, e, g]], on = k => p[k] && p[k] !== "false" && p[k] !== "none";
  const side = (v, t, y0 = 0, y1 = 16, a = 0, b = 16) => v[0] ? [v[0] > 0 ? 16 - t : 0, y0, a, v[0] > 0 ? 16 : t, y1, b] : [a, y0, v[1] > 0 ? 16 - t : 0, b, y1, v[1] > 0 ? 16 : t], back = [-f[0], -f[1]];   // 한쪽 면에 붙은 두께 t의 판
  const arms = (w, rails, post) => { const o = post ? [post] : []; for (const k in P3_DIR) if (on(k)) for (const [lo, hi] of rails) { const [a, b] = P3_DIR[k]; o.push(a ? [a > 0 ? 8 : 0, lo, 8 - w, a > 0 ? 16 : 8, hi, 8 + w] : [8 - w, lo, b > 0 ? 8 : 0, 8 + w, hi, b > 0 ? 16 : 8]); } return o; };
  if (/_stairs$/.test(n)) {
    const sh = p.shape || "straight", L = [f[1], -f[0]], R = [-f[1], f[0]], qd = (a, b) => { const x = a[0] + b[0], z = a[1] + b[1]; return [x > 0 ? 8 : 0, 8, z > 0 ? 8 : 0, x > 0 ? 16 : 8, 16, z > 0 ? 16 : 8]; }, lr = sh.endsWith("left") ? L : R;   // 높은 쪽 = 바라보는 쪽
    const o = [[0, 0, 0, 16, 8, 16], ...(sh.startsWith("outer") ? [qd(f, lr)] : [qd(f, L), qd(f, R), ...(sh.startsWith("inner") ? [qd(back, lr)] : [])])];
    return p.half === "top" ? o.map(b => [b[0], 16 - b[4], b[2], b[3], 16 - b[1], b[5]]) : o;
  }
  if (/_slab$/.test(n)) return p.type === "double" ? null : p.type === "top" ? B(0, 8, 0, 16, 16, 16) : B(0, 0, 0, 16, 8, 16);
  if (/_fence$/.test(n)) return arms(1, [[6, 9], [12, 15]], [6, 0, 6, 10, 16, 10]);
  if (/_wall$/.test(n)) return arms(3, [[0, 14]], on("up") || !(on("east") && on("west") || on("north") && on("south")) ? [4, 0, 4, 12, 16, 12] : null);
  if (/_pane$|^iron_bars$/.test(n)) return arms(1, [[0, 16]], [7, 0, 7, 9, 16, 9]);
  if (/_fence_gate$/.test(n)) return f[0] ? [[7, 5, 0, 9, 16, 2], [7, 5, 14, 9, 16, 16], [7, 6, 2, 9, 9, 14], [7, 12, 2, 9, 15, 14]] : [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9]];
  if (/_door$/.test(n)) { const rt = p.hinge === "right"; return [side(p.open !== "true" ? back : rt ? [-f[1], f[0]] : [f[1], -f[0]], 3)]; }
  if (/_trapdoor$/.test(n)) return p.open === "true" ? [side(back, 3)] : p.half === "top" ? B(0, 13, 0, 16, 16, 16) : B(0, 0, 0, 16, 3, 16);
  if (n === "wall_torch") return [[7 + back[0] * 5, 4, 7 + back[1] * 5, 9 + back[0] * 5, 13, 9 + back[1] * 5]];
  if (n === "torch") return B(7, 0, 7, 9, 10, 9); if (n === "ladder") return [side(back, 1)]; if (/_wall_sign$/.test(n)) return [side(back, 2, 4, 12)]; if (/_wall_banner$/.test(n)) return [side(back, 1, 0, 13, 1, 15)];
  if (/_button$/.test(n)) return p.face === "wall" ? [side(back, 2, 6, 10, 5, 11)] : B(5, 0, 6, 11, 2, 10);
  if (/_carpet$/.test(n)) return B(0, 0, 0, 16, 1, 16); if (/pressure_plate$/.test(n)) return B(1, 0, 1, 15, 1, 15); if (n === "snow") return B(0, 0, 0, 16, 2 * (+p.layers || 1), 16);
  if (/_bed$/.test(n)) return B(0, 0, 0, 16, 9, 16); if (/^potted_/.test(n)) return [[5, 0, 5, 11, 6, 11], [6, 6, 6, 10, 14, 10]]; if (n === "chest") return B(1, 0, 1, 15, 14, 15); if (n === "cactus") return B(1, 0, 1, 15, 16, 15);
  if (n === "lantern") return [[5, p.hanging === "true" ? 1 : 0, 5, 11, p.hanging === "true" ? 8 : 7, 11]]; if (n === "bell") return [[4, 5, 4, 12, 13, 12], ...(p.attachment === "floor" ? (f[0] ? [[6, 0, 0, 10, 15, 2], [6, 0, 14, 10, 15, 16]] : [[0, 0, 6, 2, 15, 10], [14, 0, 6, 16, 15, 10]]) : [[7, 13, 7, 9, 16, 9]])];
  if (n === "campfire") return B(0, 0, 0, 16, 7, 16); if (n === "stonecutter") return B(0, 0, 0, 16, 9, 16); if (n === "grindstone") return B(3, 4, 3, 13, 16, 13); if (n === "brewing_stand") return [[1, 0, 1, 15, 2, 15], [7, 2, 7, 9, 14, 9]]; if (n === "lectern") return [[0, 0, 0, 16, 2, 16], [4, 2, 4, 12, 13, 12], [1, 12, 1, 15, 15, 15]]; if (n === "sea_pickle") return B(6, 0, 6, 10, 6, 10);
  if (/^(wheat|dead_bush|poppy|short_grass|tall_grass|dandelion|oxeye_daisy|acacia_sapling|fern|large_fern)$/.test(n)) return n === "wheat" ? [3, 7, 11].flatMap(a => [3, 7, 11].map(b => [a, 0, b, a + 2, 11, b + 2])) : [[3, 0, 7, 13, p.half === "lower" ? 16 : 11, 9], [7, 0, 3, 9, p.half === "lower" ? 16 : 11, 13]]; if (/_stem$/.test(n)) return B(7, 0, 7, 9, 9, 9);
  if (/^(dirt_path|farmland)$/.test(n)) return B(0, 0, 0, 16, 15, 16);
  return null;
}
const P3_COL = { glass_pane: "#b5d3dc", white_stained_glass_pane: "#dfe7ea", yellow_stained_glass_pane: "#e0c850", orange_stained_glass_pane: "#d8812f", oak_door: "#8f6c3c", jungle_door: "#a8754f", acacia_door: "#a5552f", spruce_door: "#6b4c2c", torch: "#f0b545", wall_torch: "#f0b545" };   // 위에서 안 보여 색 표에 없던 것
function p3Init() {
  const box = $("planBox"), cv = document.createElement("canvas"); cv.className = "p3cv"; cv.hidden = true; box.querySelector(".cv canvas").after(cv);
  const gl = cv.getContext("webgl", { antialias: true }); if (!gl || !gl.getExtension("OES_element_index_uint")) return false;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 p;attribute vec4 c;uniform mat4 M;varying vec3 v;void main(){gl_Position=M*vec4(p/16.0,1.0);v=c.rgb;}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.0);}"));
  gl.linkProgram(pr); gl.useProgram(pr); gl.enable(gl.DEPTH_TEST);
  Object.assign(p3, { gl, cv, lp: gl.getAttribLocation(pr, "p"), lc: gl.getAttribLocation(pr, "c"), lm: gl.getUniformLocation(pr, "M"), vb: gl.createBuffer(), ib: gl.createBuffer() });
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); p3.gl = null; cv.remove(); p3Set(false); });
  // 조작은 지도와 같게: 왼쪽 끌기·한 손가락 = 옮기기, 오른쪽(Shift·Ctrl) 끌기 = 돌리기와 기울이기, 두 손가락 = 확대·돌리기·기울이기
  const pts = new Map(); let last = null, base = null, mode = "", lastT = 0, moved = 0;
  const pan = (dx, dy) => { const k = p3.R * p3.dist * .97 / cv.clientHeight, s = Math.sin(p3.yaw), c = Math.cos(p3.yaw), v = dy / Math.max(.35, Math.sin(p3.pitch)); p3.tx -= (dx * c + v * s) * k; p3.tz -= (-dx * s + v * c) * k; };
  const turn = (dx, dy) => { p3.yaw -= dx * .008; p3.pitch = Math.max(.12, Math.min(1.55, p3.pitch + dy * .006)); };
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); last = null; lastT = performance.now(); if (pts.size === 1) moved = 0; });
  cv.addEventListener("pointermove", e => { const o = pts.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY], dx = n[0] - o[0], dy = n[1] - o[1]; pts.set(e.pointerId, n); moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size >= 2) { const [a, b] = [...pts.values()], q = [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.atan2(b[1] - a[1], b[0] - a[0]), (a[1] + b[1]) / 2], wrap = v => v > Math.PI ? v - 2 * Math.PI : v < -Math.PI ? v + 2 * Math.PI : v; moved = 99;
      // 한 번에 하나만: 처음 움직임으로 고르고, 손가락을 0.25초 멈추거나 떼면 다시 고름. 사람의 비틀기는 간격도 같이 변하므로 비튼 길이에 p3.ease를 곱해 돌리기 쪽을 너그럽게 봄
      if (!last || (p3.lock && performance.now() - lastT > 250)) { mode = ""; base = q; last = q; }
      if (p3.lock && mode !== "v") { const z = Math.abs(q[0] - base[0]), t = Math.abs(wrap(q[1] - base[1])) * base[0] / 2, v = Math.abs(q[2] - base[2]);   // 벌린 길이, 비튼 길이, 나란히 옮긴 길이 (px)
        if (!mode) { if (v > 16 && v > z && v > t * 1.5) mode = "v"; else if (t > 10 && t * p3.ease > z) mode = "t"; else if (z > 26) mode = "z"; if (!mode) return; last = q; }
        else if (mode === "z" && t > 45 && t * p3.ease > z * 1.5) { mode = "t"; last = q; } }   // 확대로 잘못 골랐어도 비틀기가 뚜렷해지면 바꿈
      if (!p3.lock || mode === "z") p3.dist = Math.max(.08, Math.min(3, p3.dist * last[0] / Math.max(1, q[0]))); if (!p3.lock || mode === "t") p3.yaw += wrap(q[1] - last[1]); if (!p3.lock || mode === "v") turn(0, q[2] - last[2]);
      if (Math.hypot(dx, dy) > .8) lastT = performance.now(); last = q; }
    else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) turn(dx, dy); else pan(dx, dy);
    p3Draw(); });
  const up = e => { const tap = pts.size === 1 && moved < 8 && e.type === "pointerup" && e.button === 0; pts.delete(e.pointerId); last = null; if (tap && p3.onPick) p3.onPick(p3Pick(e.offsetX, e.offsetY)); }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("contextmenu", e => e.preventDefault());
  cv.addEventListener("wheel", e => { e.preventDefault(); p3.dist = Math.max(.08, Math.min(3, p3.dist * (e.deltaY < 0 ? 1 / 1.15 : 1.15))); p3Draw(); }, { passive: false });
  box.querySelector(".zbox").addEventListener("click", e => { if (!p3.on) return; const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); if (b.dataset.z) p3.dist = Math.max(.08, Math.min(3, p3.dist / +b.dataset.z)); else Object.assign(p3, p3Home()); p3Draw(); }, true);
  return true;
}
const P3_CUT = 12;
function p3Free() {   // 창을 닫으면 큰 자료를 비움
  if (p3.on) p3Set(false); Object.assign(p3, { g: null, grid: null, vis: null, gk: "", key: "", n: 0 });
  if (p3.gl) for (const [t, b] of [[p3.gl.ARRAY_BUFFER, p3.vb], [p3.gl.ELEMENT_ARRAY_BUFFER, p3.ib]]) { p3.gl.bindBuffer(t, b); p3.gl.bufferData(t, 4, p3.gl.STATIC_DRAW); }
}
p3.onPick = h => {   // 블록을 누르면 좌표와 그 건물의 이름. 상자면 내용물
  const tip = $("planBox").querySelector(".tip"); if (!h) { tip.textContent = P3_HINT; planDetail(null); return; }
  const V = p => (p.bb[3] - p.bb[0] + 1) * (p.bb[5] - p.bb[2] + 1), p = PLAN.pcs.filter(p => p._st === 5 && h.x >= p.bb[0] && h.x <= p.bb[3] && h.z >= p.bb[2] && h.z <= p.bb[5] && (p.el.pr === "t" || (h.y >= p.bb[1] && h.y <= p.bb[4]))).sort((a, b) => V(a) - V(b))[0];
  tip.textContent = `X ${h.x}\u00a0 Y ${h.y}\u00a0 Z ${h.z}` + (p ? ` · ${pieceName(p).ko}` : "");
  const i = PLAN.chests.findIndex(c => objVis(c) && c.x === h.x && +c.y === h.y && c.z === h.z); if (i >= 0) planOpenChest(i); else planDetail(null);
};
const p3Cut = () => { const y = $("planBox").querySelector(".py"); return planFloor() === null ? null : Math.max(1, Math.round((y.value - y.min) / Math.max(1, y.max - y.min) * P3_CUT)); };   // 층 막대: 3D에서는 건물 바닥에서 몇 칸까지
function p3Set(on) {
  const box = $("planBox"); if (!box) return; if (on && !p3.gl && !p3Init()) on = false;
  p3.on = on; box.querySelector(".p3").checked = on; if (p3.cv) p3.cv.hidden = !on; box.classList.toggle("p3on", on); box.querySelector(".tip").textContent = on ? P3_HINT : ""; box.querySelector(".cpop").hidden = true;
  if (on) { p3.key = ""; } drawPlan();
}
async function p3Sync() {   // drawPlan이 부름: 층, 켠 구조물, 땅이 바뀌었으면 다시 세움
  const fy = p3Cut(), key = [PLAN.req, [...PLAN.showSet].join(), fy, !!PLAN.ground].join("|"), yv = $("planBox").querySelector(".pyv");
  if (!PLAN.ground && !PLAN.job) { PLAN.terrWait = true; planJob(); }   // 켠 구조물이 바뀌면 땅을 다시 계산
  yv.textContent = fy === null ? "" : fy + " / " + P3_CUT;
  if (key !== p3.key) { if (!PLAN.loading && p3.req !== PLAN.req) { planLoad("full"); await nextPaint(); if (!p3.on || key === p3.key) return; } const V = await p3Data().catch(() => null); if (!V && p3.on && PLAN.on) { p3Set(false); return; } if (!V || !p3.on || !PLAN.on || [PLAN.req, [...PLAN.showSet].join(), p3Cut(), !!PLAN.ground].join("|") !== key) return; if (p3.req !== PLAN.req) Object.assign(p3, { req: PLAN.req, ...p3Home() }); p3.key = key; const gk = key.replace(/\|[^|]*(?=\|[^|]*$)/, ""); if (p3.gk !== gk) { p3.gk = gk; p3.g = p3Grid(V); } p3Build(p3.g, fy); }
  p3Draw(); if (!PLAN.loading && p3.req === PLAN.req) planLoad(PLAN.ground ? "" : "sm");
}
function p3Grid(V) {   // 마을 전체를 칸 모음으로: 땅, 조각, 상자
  const P = PLAN, pcs = P.all.filter(p => p._st === 5), W0 = P.ext[0], [bx, bz] = P.box, G = P.ground, MG = 12;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pcs) { x0 = Math.min(x0, p.bb[0]); x1 = Math.max(x1, p.bb[3]); z0 = Math.min(z0, p.bb[2]); z1 = Math.max(z1, p.bb[5]); y0 = Math.min(y0, p.bb[1]); y1 = Math.max(y1, p.bb[4]); }
  x0 = Math.max(bx, x0 - MG); z0 = Math.max(bz, z0 - MG); x1 = Math.min(bx + P.ext[0] - 1, x1 + MG); z1 = Math.min(bz + P.ext[1] - 1, z1 + MG);
  const W = x1 - x0 + 1, H = z1 - z0 + 1, gh = (x, z) => G ? G.hy[(z - bz) * W0 + x - bx] : y0;
  if (G) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const h = gh(x, z); y0 = Math.min(y0, h - 1); y1 = Math.max(y1, h); }
  y0 -= 2; y1 += 8; const top = y1, D = top - y0 + 1;
  const col = [[0, 0, 0]], shp = [null], nam = [""], idx = new Map(), ci = (c, name = "") => { const sp = p3Boxes(name), kk = c + name; let i = idx.get(kk); if (i === undefined) { i = col.length; idx.set(kk, i); shp.push(sp); nam.push(name); const v = parseInt(c.slice(1), 16); col.push([(v >> 16) & 255, (v >> 8) & 255, v & 255]); } return i; }, hx = a => "#" + a.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const A = new Uint16Array(W * H * D), B = new Uint8Array(W * H * D), set = (x, y, z, c, up) => {   // B: 조각 바닥에서 몇 칸 위인지 (땅은 0)
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= y0 && y <= top) { const k = ((y - y0) * H + z - z0) * W + x - x0; A[k] = c; if (up !== undefined) B[k] = up; } };
  // 땅
  const grass = (x, z) => G && bio[G.id[(z - bz) * W0 + x - bx]] || ci("#6aa84f", "grass_block"), dirt = ci("#80603f", "dirt"), stone = ci("#7a7876", "stone"), water = ci("#3f76d8", "water"), lava = ci("#e0611c", "lava"), bio = {};
  if (G) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const k = (z - bz) * W0 + x - bx, h = G.hy[k], kd = G.kind[k], t = kd === 1 ? water : kd === 2 ? lava : kd === 3 ? stone : (bio[G.id[k]] = bio[G.id[k]] || ci(hx(biomeGround(G.id[k])), /^#d8/.test(hx(biomeGround(G.id[k]))) ? "sand" : "grass_block")), lo = Math.min(h - 1, top), sand = t !== stone && kd === 0 && /^#d8/.test(hx(col[t]));
    for (let y = y0; y <= lo; y++) set(x, y, z, y === h - 1 ? t : y < h - 4 ? stone : sand ? t : dirt); }
  // 조각
  const memo = new Map(), colOf = new Map(), color = n => { let c = colOf.get(n); if (!c) colOf.set(n, c = P3_COL[n] || blockColor(n)); return c; };
  const shape = (t, r) => {   // 조각 하나를 r번 돌린 것: [x, y, z, 색 번호] × n. 색 번호 0 = 그 자리의 잔디 색
    const key = t + "|" + r; if (memo.has(key)) return memo.get(key); const b = V.T[t.replace("minecraft:", "")], o = []; memo.set(key, o); if (!b) return o;
    const [w, h, l, s] = b, road = /\/(streets|terminators)\//.test(t), pi = [];
    for (let i = 0, y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++, i++) { const q = s.charCodeAt(i) - 162; if (q < 0) continue; const st = V.P[q], n = st.split("[")[0]; if (road && (n === "grass_block" || n === "dirt")) continue;
      if (pi[q] === undefined) pi[q] = n === "grass_block" ? 0 : ci(color(n), p3Turn(st, r)); o.push(x, y, z, pi[q]); }
    return o; };
  const bridge = ci("#8f7445", "oak_planks");
  for (const p of pcs) { const soft = p.el.pr === "t", put = el => { if (el.t === "l") return el.e.forEach(put); if (el.t !== "s") return; const r = p.rot, a = shape(el.l, r);
      for (let i = 0; i < a.length; i += 4) { const u = a[i], v = a[i + 2], X = (r === 0 ? u : r === 1 ? -v : r === 2 ? -u : v) + p.pos[0], Z = (r === 0 ? v : r === 1 ? u : r === 2 ? -v : -u) + p.pos[2]; if (X < x0 || X > x1 || Z < z0 || Z > z1) continue;
        if (soft) { const k = (Z - bz) * W0 + X - bx; set(X, gh(X, Z) - 1 + a[i + 1], Z, G && G.kind[k] === 1 ? bridge : a[i + 3] || grass(X, Z), a[i + 1]); } else set(X, p.pos[1] + a[i + 1], Z, a[i + 3] || grass(X, Z), a[i + 1]); } };   // 길은 땅 높이를 따라감
    put(p.el); }
  const chest = ci("#ffb52e", "chest[facing=north]"); for (const c of P.chests) if (c.y && objVis(c)) set(c.x, c.y, c.z, chest);
  const mid = G ? G.hy[((P.members[0].z | 0) - bz) * W0 + (P.members[0].x | 0) - bx] : 0;
  return { A, B, W, H, D, x0, y0, z0, col, shp, nam, mid: (mid || (y0 + top) / 2) - y0 };
}
function p3Build(g, cut) {   // 칸 모음에서 보이는 면만 그림 자료로. cut = 건물마다 바닥에서 이 칸까지만 (지붕을 걷고 안을 들여다보기)
  const { W, H, D, x0, z0, col, shp } = g; let A = g.A; if (cut !== null) { A = g.A.slice(); for (let i = 0; i < A.length; i++) if (g.B[i] > cut) A[i] = 0; }
  // 보이는 면만. 모서리마다 둘레가 막혀 있으면 어둡게
  const at = (x, y, z) => { if (x < 0 || z < 0 || y < 0 || x >= W || z >= H || y >= D) return 0; const c = A[(y * H + z) * W + x]; return shp[c] ? 0 : c; };
  const F = [[0, -1, 0, .5, [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]], [0, 1, 0, 1, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [0, 0, 1, .8, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [0, 0, -1, .72, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]], [1, 0, 0, .62, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [-1, 0, 0, .88, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]]];
  let cap = 1 << 16, n = 0, vb = new ArrayBuffer(cap * 48), sv = new Int16Array(vb), cv = new Uint8Array(vb); const grow = () => { cap *= 2; const b = new ArrayBuffer(cap * 48); new Uint8Array(b).set(cv); vb = b; sv = new Int16Array(b); cv = new Uint8Array(b); };
  const quad = (x, y, z, q, b, C, f) => { if (n === cap) grow(); for (let i = 0; i < 4; i++) { const v = q[i], o = (n * 4 + i) * 12, t = typeof f === "function" ? f(v) : f; sv[o / 2] = x * 16 + b[v[0] ? 3 : 0]; sv[o / 2 + 1] = y * 16 + b[v[1] ? 4 : 1]; sv[o / 2 + 2] = z * 16 + b[v[2] ? 5 : 2]; cv[o + 8] = Math.min(255, C[0] * t); cv[o + 9] = Math.min(255, C[1] * t); cv[o + 10] = Math.min(255, C[2] * t); cv[o + 11] = 255; } n++; }, FULL = [0, 0, 0, 16, 16, 16];
  for (let y = 0; y < D; y++) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const c = A[(y * H + z) * W + x]; if (!c) continue; const C = col[c], nz = 1 + cellNoise(x0 + x + y * 7, z0 + z - y * 3) * .09;
    if (shp[c]) { for (const b of shp[c]) for (const [, dy, , sh, q] of F) { if (dy < 0 && !b[1]) continue; quad(x, y, z, q, b, C, sh * nz); } continue; }
    for (const [dx, dy, dz, sh, q] of F) { if (at(x + dx, y + dy, z + dz)) continue;
      quad(x, y, z, q, FULL, C, v => { const sx = dx ? 0 : v[0] * 2 - 1, sy = dy ? 0 : v[1] * 2 - 1, sz = dz ? 0 : v[2] * 2 - 1, X = x + dx, Y = y + dy, Z = z + dz, a = dx ? at(X, Y + sy, Z) : at(X + sx, Y, Z), b = dz ? at(X, Y + sy, Z) : at(X, Y, Z + sz), e = at(X + sx, Y + sy, Z + sz); return sh * nz * (1 - ((a ? 1 : 0) + (b ? 1 : 0) + (a && b || e ? 1 : 0)) * .13); }); } }
  const I = new Uint32Array(n * 6); for (let i = 0, k = 0; i < n; i++) { const b = i * 4; I[k++] = b; I[k++] = b + 1; I[k++] = b + 2; I[k++] = b; I[k++] = b + 2; I[k++] = b + 3; }
  const gl = p3.gl; gl.bindBuffer(gl.ARRAY_BUFFER, p3.vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(vb, 0, n * 48), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p3.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
  Object.assign(p3, { n: n * 6, vis: A, grid: g, c: [W / 2, g.mid, H / 2], R: Math.max(W, H) * 1.05 });
}
function p3Draw() {
  const { gl, cv } = p3; if (!p3.on || !gl) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gl.viewport(0, 0, w, h); gl.clearColor(.62, .76, .9, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!p3.n) return;
  const r = p3.R * p3.dist, cp = Math.cos(p3.pitch), sp = Math.sin(p3.pitch), sy = Math.sin(p3.yaw), cy = Math.cos(p3.yaw), T = [p3.c[0] + p3.tx, p3.c[1], p3.c[2] + p3.tz], E = [T[0] + r * cp * sy, T[1] + r * sp, T[2] + r * cp * cy];
  const f = [-cp * sy, -sp, -cp * cy], s = [cy, 0, -sy], u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const V = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, E), -dot(u, E), dot(f, E), 1]), near = Math.max(.5, r * .04), far = r + p3.R * 2.5, t = 1 / Math.tan(.45);
  gl.uniformMatrix4fv(p3.lm, false, mat4mul(new Float32Array([t * h / w, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]), V));
  gl.bindBuffer(gl.ARRAY_BUFFER, p3.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p3.ib); gl.enableVertexAttribArray(p3.lp); gl.enableVertexAttribArray(p3.lc); gl.vertexAttribPointer(p3.lp, 3, gl.SHORT, false, 12, 0); gl.vertexAttribPointer(p3.lc, 4, gl.UNSIGNED_BYTE, true, 12, 8);
  gl.drawElements(gl.TRIANGLES, p3.n, gl.UNSIGNED_INT, 0);
}
function p3Pick(px, py) {   // 화면의 점에서 쏜 선이 처음 닿는 블록 {x, y, z, c}
  const g = p3.grid, A = p3.vis, { cv } = p3; if (!g) return null; const w = cv.clientWidth, h = cv.clientHeight, t = Math.tan(.45), a = (px / w * 2 - 1) * t * w / h, b = (1 - py / h * 2) * t;
  const r = p3.R * p3.dist, cp = Math.cos(p3.pitch), sp = Math.sin(p3.pitch), sy = Math.sin(p3.yaw), cy = Math.cos(p3.yaw), E = [p3.c[0] + p3.tx + r * cp * sy, p3.c[1] + r * sp, p3.c[2] + p3.tz + r * cp * cy], f = [-cp * sy, -sp, -cp * cy], s = [cy, 0, -sy], u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  const d = [0, 1, 2].map(i => f[i] + s[i] * a + u[i] * b), any = (x, y, z) => x < 0 || z < 0 || y < 0 || x >= g.W || z >= g.H || y >= g.D ? 0 : A[(y * g.H + z) * g.W + x];
  const m = E.map(Math.floor), st = d.map(v => v > 0 ? 1 : -1), dt = d.map(v => Math.abs(1 / (v || 1e-9))), mx = [0, 1, 2].map(i => (d[i] > 0 ? m[i] + 1 - E[i] : E[i] - m[i]) * dt[i]);
  const hitBox = (x, y, z, q) => { let lo = 0, hi = 1e9; for (let i = 0; i < 3; i++) { const o = [x, y, z][i], p = (o + (q[i] - 1) / 16 - E[i]) / (d[i] || 1e-9), v = (o + (q[i + 3] + 1) / 16 - E[i]) / (d[i] || 1e-9); lo = Math.max(lo, Math.min(p, v)); hi = Math.min(hi, Math.max(p, v)); } return lo <= hi; };   // 얇은 것은 1/16칸 넉넉하게
  for (let i = 0; i < 2500; i++) { const c = any(...m); if (c && (!g.shp[c] || g.shp[c].some(q => hitBox(...m, q)))) return { x: m[0] + g.x0, y: m[1] + g.y0, z: m[2] + g.z0, c }; const k = mx[0] < mx[1] ? (mx[0] < mx[2] ? 0 : 2) : mx[1] < mx[2] ? 1 : 2; m[k] += st[k]; mx[k] += dt[k]; }
  return null;
}
function drawPlan() {
  planLootCount();
  if (!PLAN.on || !PLAN.pcs) return;
  if (p3.on) { p3Sync(); return; } queueMicrotask(planBusy);
  const { cv, w, h, sx, sz } = planView(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const fy = planFloor(); $("planBox").querySelector(".pyv").textContent = fy === null ? "" : "Y " + fy;
  const on = p => fy === null || (p.bb[1] <= fy && p.bb[4] >= fy);
  const ras = planRaster(), outline = $("planBox").querySelector(".pol").checked;
  if ($("planBox").querySelector(".pter").checked) {
    let t = null; try { t = planTerrain(); } catch (e) {}
    if (t) { g.imageSmoothingEnabled = false; g.drawImage(t, sx(PLAN.box[0]), sz(PLAN.box[1]), PLAN.ext[0] * PLAN.s, PLAN.ext[1] * PLAN.s); }
    if (!PLAN_TOP.has(PLAN.st) && PLAN.st0 !== 27 && mapState.dim === 0) $("planBox").querySelector(".pyv").textContent = "Coupe du terrain Y " + (fy === null ? PLAN.repY : fy);
  }
  for (const p of [...PLAN.pcs].filter(p => p._st === 27 || p._st === 18 || p._st === 8).sort((a, b) => a.bb[1] - b.bb[1])) {   // 지하 요새·네더 요새: 블록 그림이 없어서 방 종류별 색 칸
    const a = sx(p.bb[0]), b2 = sz(p.bb[2]), ww = (p.bb[3] - p.bb[0] + 1) * PLAN.s, hh = (p.bb[5] - p.bb[2] + 1) * PLAN.s;
    g.globalAlpha = on(p) ? 0.85 : 0.15; g.fillStyle = planColor(p._st, p); g.fillRect(a, b2, ww, hh);
    g.globalAlpha = on(p) ? 0.9 : 0.15; g.strokeStyle = "#0b0f12"; g.lineWidth = 1; g.strokeRect(a + .5, b2 + .5, ww - 1, hh - 1);
    if (p.el.l === "NeCSR" && (fy === null || (fy >= p.bb[1] + 4 && fy <= p.bb[4]))) {   // 네더 사마귀 밭: 계단 밑 영혼 모래 위 (월드 대조로 확인한 자리)
      const odd = p.rot & 1, LX = odd ? [4, 5, 6, 7, 8] : [3, 4, 8, 9], LZ = odd ? [3, 4, 8, 9] : [4, 5, 6, 7, 8];
      g.globalAlpha = 1; g.fillStyle = "#c0263a";
      for (const lx of LX) for (const lz of LZ) g.fillRect(sx(p.bb[0] + lx), sz(p.bb[2] + lz), Math.max(2, PLAN.s - 0.5), Math.max(2, PLAN.s - 0.5));
    }
  }
  g.globalAlpha = 1;
  if (ras) { g.imageSmoothingEnabled = false; g.drawImage(ras, sx(PLAN.box[0]), sz(PLAN.box[1]), PLAN.ext[0] * PLAN.s, PLAN.ext[1] * PLAN.s); planGrid(g, w, h, sx, sz); }
  const order = ras && !outline ? [] : [...PLAN.pcs].sort((a, b) => (on(a) - on(b)) || (a.bb[1] - b.bb[1]));
  for (const p of order) {
    if (ras && p._st === 5) {   // 마을: 어두운 선 위에 밝은 선. 집은 굵게, 길과 장식은 가늘게
      if (!on(p)) continue; const hs = isHouse(p), x = sx(p.bb[0]) + .5, y = sz(p.bb[2]) + .5, ww = (p.bb[3] - p.bb[0] + 1) * PLAN.s - 1, hh = (p.bb[5] - p.bb[2] + 1) * PLAN.s - 1; if (!hs && ww < 8 && hh < 8) continue;
      g.globalAlpha = hs ? 0.9 : 0.35; g.strokeStyle = "#101418"; g.lineWidth = hs ? 4.5 : 2; g.strokeRect(x, y, ww, hh);
      g.globalAlpha = hs ? 1 : 0.5; g.strokeStyle = hs ? "#ffe08a" : "#fff"; g.lineWidth = hs ? 2 : 0.8; g.strokeRect(x, y, ww, hh); continue; }
    if (ras) { if (!on(p)) continue; g.globalAlpha = 0.8; g.strokeStyle = planColor(p._st, p); g.lineWidth = 1.5; g.strokeRect(sx(p.bb[0]) + .5, sz(p.bb[2]) + .5, (p.bb[3] - p.bb[0] + 1) * PLAN.s - 1, (p.bb[5] - p.bb[2] + 1) * PLAN.s - 1); continue; }
    const a = sx(p.bb[0]), b = sz(p.bb[2]), ww = (p.bb[3] - p.bb[0] + 1) * PLAN.s, hh = (p.bb[5] - p.bb[2] + 1) * PLAN.s;
    const street = p._st === 5 && /streets|terminators/.test(p.el.l || "");
    g.globalAlpha = on(p) ? (fy === null ? (street ? 0.3 : p._st === 15 ? 0.9 : 0.55) : 0.9) : 0.12;
    g.fillStyle = planColor(p._st, p); g.fillRect(a, b, ww, hh);
    g.globalAlpha = on(p) ? 0.9 : 0.15; g.strokeStyle = "#0b0f12"; g.lineWidth = 1; g.strokeRect(a + .5, b + .5, ww - 1, hh - 1);
  }
  g.globalAlpha = 1;
  if ($("planBox").querySelector(".plb").checked) planHouseNames(g, sx, sz, on);
  if ($("planBox").querySelector(".plb").checked) for (const p of PLAN.pcs) {   // 방 이름: 자바·베드락 같은 표(PLAN_LABEL)에서 꺼내 씀. 모든 칸을 다 그린 뒤 맨 위에
    const s = planLabel(p); if (!s || !on(p)) continue;
    const ww = (p.bb[3] - p.bb[0] + 1) * PLAN.s, hh = (p.bb[5] - p.bb[2] + 1) * PLAN.s, x = sx(p.bb[0]) + ww / 2, y = sz(p.bb[2]) + hh / 2;
    // 글자 크기는 방 칸에 맞춤: 가로의 85%, 세로의 40%를 넘지 않고, 너무 작아지면 안 씀
    g.font = "bold 100px sans-serif"; const k = Math.min(ww * 0.85 / g.measureText(s).width * 100, hh * 0.4, 28); if (k < 7) continue;
    g.font = `bold ${k}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = Math.max(2, k / 4); g.strokeText(s, x, y); g.fillStyle = "#fff"; g.fillText(s, x, y); g.textBaseline = "alphabetic"; }
  if (PLAN.selPiece && outline) { const p = PLAN.selPiece; g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = "#fff"; g.strokeRect(sx(p.bb[0]) + 1, sz(p.bb[2]) + 1, (p.bb[3] - p.bb[0] + 1) * PLAN.s - 2, (p.bb[5] - p.bb[2] + 1) * PLAN.s - 2); }
  const r = Math.max(3, Math.min(7, PLAN.s * 0.6)), icon = $("planBox").querySelector(".pic").checked, looted = lootedSet();
  const draw = (c, i) => {
    const vis = fy === null || Math.abs(c.y - fy) <= 4;
    const px = sx((c.big ? (c.x + c.x2) / 2 : c.x) + 0.5), pz = sz((c.big ? (c.z + c.z2) / 2 : c.z) + 0.5), hot = i === PLAN.hov, sel = i === PLAN.sel;
    const vert = c.big && c.x === c.x2, done = looted.has(chestKey(c));   // 큰 상자: 실제로 붙은 방향(남북이면 세로)
    g.globalAlpha = (vis ? 1 : 0.2) * (done && !hot && !sel ? 0.45 : 1);
    if (icon && /^chests\//.test(c.t) && !/barrel/.test(c.t)) {   // 상자 아이콘: 나무 상자 + 금색 걸쇠
      const k = Math.max(12, Math.min(20, PLAN.s * 1.2)) * (hot ? 1.6 : sel ? 1.3 : 1), kw = c.big && !vert ? k * 1.8 : k, kh = vert ? k * 1.8 : k, a = px - kw / 2, b = pz - kh / 2;   // 큰 상자는 붙은 방향으로 길게
      g.fillStyle = "#8b5a2b"; g.fillRect(a, b, kw, kh);
      g.fillStyle = "#6b4220"; g.fillRect(a, b + kh * 0.42, kw, kh * 0.08);
      g.fillStyle = "#f2c94c"; g.fillRect(px - k * 0.1, b + kh * 0.32, k * 0.2, k * 0.26);
      g.lineWidth = hot || sel ? 2 : 1; g.strokeStyle = hot || sel ? "#fff" : "#2a1a0c"; g.strokeRect(a + .5, b + .5, kw - 1, kh - 1);
    } else {
      // 큰 상자: 두 칸 자리를 잇는 알약 모양 (원이 찌그러진 타원으로 보이지 않게). 두 칸이 거의 겹쳐 보이면 그냥 원
      const rr = hot ? r * 1.9 + 2 : sel ? r + 3 : r; g.beginPath();
      const hx = c.big ? (sx(c.x2 + .5) - sx(c.x + .5)) / 2 : 0, hz = c.big ? (sz(c.z2 + .5) - sz(c.z + .5)) / 2 : 0;
      if (c.big && Math.hypot(hx, hz) > rr * 0.6) { g.lineCap = "round"; g.lineWidth = rr * 2 + 2.4; g.strokeStyle = hot || sel ? "#fff" : "#000"; g.moveTo(px - hx, pz - hz); g.lineTo(px + hx, pz + hz); g.stroke();
        g.beginPath(); g.lineWidth = rr * 2; g.strokeStyle = chestColor(c.t); g.moveTo(px - hx, pz - hz); g.lineTo(px + hx, pz + hz); g.stroke(); g.lineCap = "butt"; }
      else { g.arc(px, pz, rr, 0, 7); g.fillStyle = chestColor(c.t); g.fill(); g.lineWidth = hot || sel ? 2.5 : 1.2; g.strokeStyle = hot || sel ? "#fff" : "#000"; g.stroke(); }
    }
    if (done) {   // 열어 봄: 초록 체크
      g.globalAlpha = vis ? 1 : 0.3; const q = Math.max(5, r * 0.9); g.beginPath(); g.moveTo(px - q, pz); g.lineTo(px - q * 0.3, pz + q * 0.7); g.lineTo(px + q, pz - q * 0.8);
      g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 4.5; g.strokeStyle = "#fff"; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = "#2f9e44"; g.stroke(); g.lineCap = "butt"; g.lineJoin = "miter";
    }
  };
  PLAN.chests.forEach((c, i) => { if (i !== PLAN.hov && i !== PLAN.sel && objVis(c)) draw(c, i); });
  { const st = new Map(); PLAN.chests.forEach(c => { if (!objVis(c)) return; const k = c.x + "," + c.z; st.set(k, (st.get(k) || 0) + 1); });   // 같은 자리에 위아래로 쌓인 상자 수
    g.font = "bold 10px sans-serif"; g.textAlign = "center";
    for (const [k, n] of st) if (n > 1) { const [x, z] = k.split(",").map(Number), bx = sx(x + .5) + 8, by = sz(z + .5) - 8;
      g.globalAlpha = 1; g.beginPath(); g.arc(bx, by, 7, 0, 7); g.fillStyle = "#e5484d"; g.fill(); g.fillStyle = "#fff"; g.fillText(String(n), bx, by + 3.5); } }
  if (PLAN.multi) for (const k of PLAN.multi) { const c = PLAN.chests[k]; g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = "#fff"; g.beginPath(); g.arc(sx((c.big ? (c.x + c.x2) / 2 : c.x) + .5), sz((c.big ? (c.z + c.z2) / 2 : c.z) + .5), r + 4, 0, 7); g.stroke(); }
  if (PLAN.sel >= 0) draw(PLAN.chests[PLAN.sel], PLAN.sel);
  if (PLAN.hov >= 0 && PLAN.hov !== PLAN.sel) draw(PLAN.chests[PLAN.hov], PLAN.hov);
  g.globalAlpha = 1;
  g.fillStyle = "#e8eee9"; g.font = "bold 13px sans-serif"; g.textAlign = "center"; g.fillText("N", w - 22, 22);
  g.beginPath(); g.moveTo(w - 22, 28); g.lineTo(w - 27, 40); g.lineTo(w - 17, 40); g.closePath(); g.fill();
  // 축척: 16블록(청크 하나)
  const L = 16 * PLAN.s; g.fillRect(12, 14, L, 2); g.textAlign = "left"; g.font = "11px sans-serif"; g.fillText("16 blocs", 12 + L + 6, 19);
}
// 누른 자리 근처의 상자들 (높이와 상관없이 전부, 가까운 순)
function planHits(px, py) {
  const { sx, sz } = planView(), r = Math.max(14, PLAN.s * 1.2), out = [];
  PLAN.chests.forEach((c, i) => { if (!objVis(c)) return; const d = Math.hypot(sx((c.big ? (c.x + c.x2) / 2 : c.x) + .5) - px, sz((c.big ? (c.z + c.z2) / 2 : c.z) + .5) - py); if (d < r) out.push([d, i]); });
  return out.sort((a, b) => a[0] - b[0]).map(v => v[1]);
}
function planHit(px, py) { const h = planHits(px, py); return h.length ? h[0] : -1; }
function planHover(px, py) {
  const tip = $("planBox").querySelector(".tip"), i = planHit(px, py);
  if (i !== PLAN.hov) { PLAN.hov = i; $("planBox").querySelector("canvas").style.cursor = i >= 0 ? "pointer" : "grab"; drawPlan(); }
  if (i >= 0) { const c = PLAN.chests[i], n = planHits(px, py).length; tip.textContent = n > 1 ? `Coffres ${n} superposés · cliquez pour choisir` : `${c.big ? "Grand " : ""}${TABLE_KO[c.t] || c.t} · ${c.x}, ${c.y}, ${c.z}`; return; }
  const X = Math.floor((px - planView().w / 2) / PLAN.s + PLAN.cx), Z = Math.floor((py - planView().h / 2) / PLAN.s + PLAN.cz), p = pieceAt(px, py), Y = planTopY(X, Z);
  tip.textContent = `X ${X}\u00a0 ${Y === null ? "" : `Y ${Y}\u00a0 `}Z ${Z}` + (p ? ` · ${pieceName(p).ko} (Y ${p.bb[1]}~${p.bb[4]})` : "");
}
// 그 칸에서 지금 보이는 블록의 높이: 구조물 블록, 없으면 마을 주변 땅. 모르면 null
function planTopY(X, Z) {
  const x = X - PLAN.box[0], z = Z - PLAN.box[1], W = PLAN.ext[0]; if (x < 0 || z < 0 || x >= W || z >= PLAN.ext[1]) return null;
  const k = z * W + x; if (planRaster() && PLAN.rb[k] >= 0) return PLAN.rh[k];
  return PLAN_TOP.has(PLAN.st) && PLAN.surf && $("planBox").querySelector(".pter").checked ? PLAN.surfY[k] - 1 : null;
}
// 조각 이름을 대충 한국어로 (원래 이름도 같이 보여 줌)
const PIECE_KO = [["city_center", "Centre de la cité"], ["barracks", "Caserne"], ["sauna", "Sauna"], ["ice_box", "Glacière"], ["tall_ruin", "Haute ruine"], ["small_statue", "Petite statue"], ["large_ruin", "Grande ruine"], ["medium_ruin", "Ruine moyenne"], ["small_ruin", "Petite ruine"], ["camp", "Camp"], ["entrance", "Entrée"], ["walls", "Mur"], ["wall", "Mur"],
  ["corridor", "Couloir"], ["chamber", "Salle de combat"], ["intersection", "Carrefour"], ["reward", "Salle de récompense"], ["spawner", "Générateur"], ["decor", "Décoration"], ["atrium", "Atrium"], ["hallway", "Couloir"], ["dispenser", "Distributeur"], ["chests", "Coffre"], ["addon", "Annexe"], ["assembly", "Assemblage"], ["eruption", "Éruption"], ["slanted", "Rampe"], ["pedestal", "Piédestal"], ["ominous", "Sinistre"],
  ["meeting_point", "Centre du village"], ["fountain", "Fontaine"], ["animal_pen", "Enclos"], ["armorer", "Maison de l’armurier"], ["butcher", "Boucherie"], ["cartographer", "Maison du cartographe"], ["fisher", "Maison du pêcheur"], ["fletcher", "Maison du fléchier"], ["library", "Bibliothèque"], ["mason", "Maison du maçon"], ["shepherd", "Maison du berger"], ["tannery", "Tannerie"], ["temple", "Temple"], ["tool_smith", "Maison de l’outilleur"], ["weaponsmith", "Maison du forgeron d’armes"], ["weapon_smith", "Maison du forgeron d’armes"], ["stable", "Écuries"], ["farm", "Ferme"], ["house", "Maison"], ["hut", "Cabane"],
  ["straight", "Rue droite"], ["crossroad", "Carrefour"], ["corner", "Rue d’angle"], ["turn", "Rue en virage"], ["terminator", "Fin de rue"], ["lamp", "Lampadaire"], ["streets", "Chemin"]];
const LAND_KO = { 9: [["1x1_as", "Salle secrète"], ["1x2_s", "Salle secrète"], ["2x2_s", "Salle secrète"], ["stairs", "Escalier"], ["1x", "Salle"], ["2x2", "Grande salle"], ["entrance", "Entrée"], ["corridor", "Couloir"], ["carpet", "Couloir"], ["", "Murs et toit"]], 24: [["roads/", "Chemin"], ["decor/", "Décoration"], ["tower/tower_", "Tour"], ["", "Bâtiment"]], 10: [["watchtower", "Tour de guet"], ["tent", "Tente"], ["cage", "Cage"], ["logs", "Tas de bûches"], ["targets", "Cibles"], ["", "Sol"]], 26: [["/tent/", "Tente"], ["", "Campement"]] };
function pieceName(p) {
  if (p._st === 18) return { ko: NE_KO[p.el.l] || p.el.l, raw: p.el.l };
  if (p._st === 27) return { ko: SH_KO[p.el.l] || p.el.l, raw: p.el.l };
  if (p._st === 15) return { ko: "Mine " + MS_KO[p.el.ms], raw: p.el.l };
  const n = p.el.t === "s" ? p.el.l : p.el.t === "l" ? p.el.e.map(e => e.l || "").find(Boolean) || "" : "";
  if (p._st === 8) return { ko: MON_KO[p.el.l], nm: MON_KO[p.el.l], raw: p.el.l };
  if (PLAN_FIX.has(p._st) && p._st !== 9) { const k = p._st === 7 ? SHIP_KO(SHIP_ID[p.el.l]) : /middle/.test(p.el.l) ? koItem("ladder") : /bottom/.test(p.el.l) ? IL.base : PLAN_NAME[p._st]; return { ko: k, nm: k, raw: p.el.l }; }
  if (LAND_KO[p._st]) { const k = LAND_KO[p._st].find(([k]) => n.includes(k))[1]; return { ko: k, nm: k, raw: n }; }
  const last = n.split("/").pop(), size = /small/.test(last) ? "Petite " : /medium/.test(last) ? "Moyenne " : /big|large/.test(last) ? "Grand " : "";
  const hit = PIECE_KO.find(([k]) => last.includes(k)) || PIECE_KO.find(([k]) => n.includes(k));
  const num = (last.match(/_(\d+)$/) || [])[1];
  return { ko: hit ? size + hit[1] + (num ? " " + num : "") : last, nm: hit ? hit[1] : last, raw: n };
}
function pieceAt(px, py) {
  const v = planView(), X = Math.floor((px - v.w / 2) / PLAN.s + PLAN.cx), Z = Math.floor((py - v.h / 2) / PLAN.s + PLAN.cz), fy = planFloor();
  const c = PLAN.pcs.filter(p => X >= p.bb[0] && X <= p.bb[3] && Z >= p.bb[2] && Z <= p.bb[5] && (fy === null || (p.bb[1] <= fy && p.bb[4] >= fy)));
  c.sort((a, b) => (a.bb[3] - a.bb[0] + 1) * (a.bb[5] - a.bb[2] + 1) - (b.bb[3] - b.bb[0] + 1) * (b.bb[5] - b.bb[2] + 1));   // 겹치면 작은 조각 먼저
  return c[0] || null;
}
function pieceHtml(p) {
  const nm = pieceName(p), b = p.bb, W = b[3] - b[0] + 1, D = b[5] - b[2] + 1, H = b[4] - b[1] + 1;
  const inside = PLAN.chests.map((c, i) => [c, i]).filter(([c]) => c.x >= b[0] && c.x <= b[3] && c.z >= b[2] && c.z <= b[5] && c.y >= b[1] && c.y <= b[4]);
  const cnt = {}; for (const [c] of inside) { const k = /pots\//.test(c.t) ? "Vase décoré" : /dispensers\//.test(c.t) ? "Distributeur" : /barrel/.test(c.t) ? "Tonneau" : "Coffre"; cnt[k] = (cnt[k] || 0) + 1; }
  const ROT = ["Aucune", "Horaire 90°", "180°", "Antihoraire 90°"];
  const grp = PLAN.members && PLAN.members.length > 1;
  const sub = PLAN.full.filter(q => q !== p && q.el.t !== "f" && q.bb[0] >= b[0] && q.bb[3] <= b[3] && q.bb[2] >= b[2] && q.bb[5] <= b[5] && q.bb[1] >= b[1] && q.bb[4] <= b[4]).length;
  const row = (k, v) => `<tr><td class="d">${k}</td><td>${v}</td></tr>`;
  return `<div class="pcinfo"><b>${escH(nm.ko)}</b><br><span class="d">${escH(nm.raw)}</span>
    <table>${grp ? row("Structures", `${p._m + 1}. ${PLAN_NAME[p._st]}`) : ""}
    ${row("Taille", `l ${W} × L ${D} × H ${H} blocs`)}
    ${row("Hauteur", `Y ${b[1]} ~ ${b[4]}`)}
    ${row("Portée", `X ${b[0]} ~ ${b[3]}<br>Z ${b[2]} ~ ${b[5]}`)}
    ${row("Rotation", ROT[p.rot] || "-")}
    ${row("Adaptation au terrain", p.el.pr === "t" ? "Suit le sol" : "Rigide (garde sa forme)")}
    ${row("Étape d’assemblage", `${p.depth} (0 = pièce de départ)`)}
    ${sub ? row("Petites pièces à l’intérieur", sub + "") : ""}
    ${row("Conteneurs", Object.keys(cnt).length ? Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(", ") : "Aucun")}</table>
    ${inside.length ? `<ul class="pcl">${inside.map(([c, i]) => `<li><a href="#" data-c="${i}">${escH(TABLE_KO[c.t] || c.t)}</a> <span class="d">${c.x}, ${c.y}, ${c.z}</span></li>`).join("")}</ul>` : ""}</div>`;
}
// 오른쪽 칸의 "선택한 것" (상자·조각). null이면 닫기
function planDetail(title, html) {
  const b = $("planBox"); if (!b) return; const sec = b.querySelector(".pdet");
  if (!title) { const cp = b.querySelector(".cpop"); if (cp) cp.hidden = true; }
  if (!title) { sec.hidden = true; if (PLAN.multi) { PLAN.multi = null; if (PLAN.pcs) drawPlan(); } if (PLAN.sel >= 0 || PLAN.selPiece) { PLAN.sel = -1; PLAN.selPiece = null; if (PLAN.pcs) drawPlan(); } return; }
  sec.hidden = false; b.querySelector(".pdt").textContent = title; b.querySelector(".pdb").innerHTML = html; b.querySelector(".pi").scrollTop = 0;
}
function planOpenChest(i) {
  PLAN.sel = i; PLAN.selPiece = null; drawPlan();
  const c = PLAN.chests[i], grp = PLAN.members && PLAN.members.length > 1;
  planDetail(grp && PLAN.showSet.size > 1 ? `${PLAN_NAME[PLAN.members[c._m].st]} – coffre` : "Coffre", `<label class="lootchk"><input type="checkbox" class="lchk"${lootedSet().has(chestKey(c)) ? " checked" : ""}> Ouvert <small>(affiché par une coche sur le plan, mémorisé dans ce navigateur)</small></label><div class="loot">${chestHtml(c)}</div>`);
  const cb = $("planBox").querySelector(".pdb .lchk"); if (cb) cb.onchange = () => { setLooted(c, cb.checked); drawPlan(); planLootCount(); };
}
/* 평면도 제목 옆: 열어 본 상자 수 */
function planLootCount() {
  const b = $("planBox"); if (!b || !PLAN.chests) return; let el = b.querySelector(".lcnt");
  const L = lootedSet(), n = PLAN.chests.filter(c => /^chests\//.test(c.t) && L.has(chestKey(c))).length, tot = PLAN.chests.filter(c => /^chests\//.test(c.t)).length;
  if (!el) { el = document.createElement("span"); el.className = "lcnt"; const pt = b.querySelector(".pt"); if (!pt) return; pt.after(el); }
  el.textContent = n ? `Ouverts ${n}/${tot}` : ""; el.hidden = !n;
}
function planClick(px, py) {
  const hs = planHits(px, py);
  const pop = $("planBox").querySelector(".cpop");
  if (!pop.hidden) { pop.hidden = true; PLAN.multi = null; drawPlan(); return; }   // 떠 있던 선택 창은 지도를 누르면 닫기만
  if (hs.length > 1) {   // 여러 상자가 겹친 자리: 누른 곳 위에 작은 창으로 나란히 보여 주고 고르기
    const fy = planFloor(); hs.sort((a, b) => PLAN.chests[b].y - PLAN.chests[a].y);
    PLAN.sel = -1; PLAN.selPiece = null; PLAN.multi = hs; drawPlan();
    pop.innerHTML = `<div class="cpt">Coffre ${hs.length} coffres superposés ici</div><div class="cpl">${hs.map(k => { const c = PLAN.chests[k], far = fy !== null && Math.abs(c.y - fy) > 4;
      return `<button type="button" data-c="${k}"${far ? ' class="far"' : ""}><i style="background:${chestColor(c.t)}"></i><b>Y ${c.y}</b><span>${lootedSet().has(chestKey(c)) ? "✓ " : ""}${c.big ? "Grand " : ""}${escH(TABLE_KO[c.t] || c.t)}</span></button>`; }).join("")}</div>`;
    pop.hidden = false;
    const cw = pop.parentNode.clientWidth, pw = pop.offsetWidth, ph = pop.offsetHeight;
    pop.style.left = Math.max(6, Math.min(cw - pw - 6, px - pw / 2)) + "px";
    pop.style.top = (py - ph - 16 >= 6 ? py - ph - 16 : py + 16) + "px";
    pop.querySelectorAll("button[data-c]").forEach(bt => bt.onclick = ev => { ev.stopPropagation(); pop.hidden = true; PLAN.multi = null; planOpenChest(+bt.dataset.c); });
    return;
  }
  PLAN.multi = null;
  const i = hs.length ? hs[0] : -1;
  if (i < 0) {   // 상자가 아니면, 조각 테두리를 켜 둔 경우 그 조각 정보
    if (!$("planBox").querySelector(".pol").checked) { planDetail(null); return; }
    const p = pieceAt(px, py); if (!p) { planDetail(null); return; } PLAN.selPiece = p; PLAN.sel = -1; drawPlan();
    planDetail("Pièce", pieceHtml(p)); const pi = $("planBox").querySelector(".pdb");
    pi.querySelectorAll(".pcl a").forEach(a => a.onclick = ev => { ev.preventDefault(); const k = +a.dataset.c; PLAN.sel = k; drawPlan(); pi.insertAdjacentHTML("beforeend", `<div class="loot">${chestHtml(PLAN.chests[k])}</div>`); });
    return;
  }
  planOpenChest(i);
}
// 링크 공유: 시드·차원·위치·확대를 주소 # 뒤에 담음
function shareUrl() {
  const q = `s=${encodeURIComponent(lastSeedText || mapState.seed)}&d=${mapState.dim}&x=${Math.round(mapState.cx)}&z=${Math.round(mapState.cz)}&b=${+mapState.bpp.toFixed(3)}`;
  return location.href.split("#")[0] + "#" + q;
}
$("shareBtn").addEventListener("click", async () => {
  const u = shareUrl(); let ok = false;
  try { await navigator.clipboard.writeText(u); ok = true; } catch (e) {}
  if (!ok) { const t = document.createElement("textarea"); t.value = u; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (e) {} t.remove(); }
  $("shareMsg").textContent = ok ? "Copié" : u;
});
function readHash() {
  try {
    const h = new URLSearchParams((location.hash || "").slice(1)); if (!h.get("s")) return null;
    return { s: h.get("s"), d: +h.get("d") || 0, x: +h.get("x"), z: +h.get("z"), b: +h.get("b") };
  } catch (e) { return null; }
}
// 폐허가 된 차원문 (1.16.x): 틀을 켜려면 흑요석이 몇 개 더 필요한지
const RP_VP = ["Surface", "Souterrains", "Dans une montagne", "À moitié enterré", "Sous l’eau"];
function rpInfo(ex, x, z) {
  const r = ex.rp_frame(x, z); if (r < 0) return null; const o = new Int32Array(ex.memory.buffer, ex.out_ptr(), 128);
  return { need: r, y: o[100], vp: o[101], t: o[102], cry: o[104], ok: o[105], risk: o[113] };
}
function rpNeedTxt(r) { return r.need >= 99 ? "Le cadre s’est effondré et doit être reconstruit" : r.need === 0 ? "Peut être allumé tout de suite" : `Il faut encore ${r.need} d’obsidienne pour l’allumer${r.cry ? ` (dont ${r.cry} emplacements d’obsidienne pleureuse)` : ""}`; }
// 베드락: 우는 흑요석이 되는 자리까지 엔진이 계산 (bed_oportal의 11 필요한 개수, 12 우는 흑요석, 15 확실한지)
function bedRpTxt(hit) {
  if (hit.st !== 11 || !can("etc", "srPortal") || !hoverEx || mapState.dim !== 0) return "";
  bedOP(hoverEx, mapState.lo, mapState.hi, hit.x, hit.z);
  const o = new Int32Array(hoverEx.memory.buffer, hoverEx.out_ptr(), 20), need = o[11];
  return `${inf([["frame", rpNeedTxt({ need, cry: o[12] })]])}${need < 99 && !o[15] ? '<br><span class="d">Valeur approximative : elle peut changer selon que le sol touchant le portail est en pierre ou en terre</span>' : ""}`;
}
function rpTxt(hit) {
  if (ED) return bedRpTxt(hit);
  if (hit.st !== 11 || !flagOK(11) || !mainEx || !mainEx.rp_frame || mapState.dim !== 0) return "";
  mainEx.set_seed(mapState.lo, mapState.hi, MCV); const r = rpInfo(mainEx, hit.x, hit.z); if (!r) return "";
  const t = rpNeedTxt(r);
  const rk = r.risk && r.need < 99 ? `<br><span class="d">Quand la netherrack s’effondre, jusqu’à ${r.risk} d’obsidienne de plus peuvent se perdre</span>` : "";
  return inf([r.vp && ["place", `<b>${RP_VP[r.vp]}</b>`], ["frame", t]]) + rk;
}
function edNote(st, hit) {
  if (st === 12 || (st === 11 && lootOK(11))) return "";   // 설명은 subTxt에 있음
  if (st === 13 && lootOK(13)) return '<br><span class="conf sure">Presque certain</span><br><span class="d">Cité antique Bedrock : sa présence ou son absence correspondait aux 231 endroits vérifiés dans des mondes réels. Le plan correspondait à 99,7 % des pièces des mondes réels. Le contenu concordait pour 521 coffres sur 523 dans des mondes réels (hors chunks où du sculk a été placé en premier)</span>';
  if (st === 19 && planOK(19)) return '<br><span class="conf sure">Presque certain</span><br><span class="d">Bastion en Bedrock : le type et le plan concordent toujours avec de vrais mondes (type de 131 bastions, 5 731 pièces dans 88 plans). Le contenu des 663 coffres vidés concorde aussi</span>';
  if (st === 19) return '<br><span class="d">Confirmé avec un vrai monde Bedrock.</span>';
  if (st === 208) return '<br><span class="d">L’ordre des portails en Bedrock a été vérifié avec un monde. Pour les portails extérieurs reliés, 10 sur 11 portails du monde correspondent à moins de 10 blocs.</span>';
  if (st === 209) return '<br><span class="d">En Bedrock, la position des portails extérieurs correspond en général à moins de 10 blocs (10 sur 11 portails du monde). Parfois elle peut dévier d’environ 30 blocs.</span>';
  if (st === 5) return '<br><span class="d">Emplacement et type de village Bedrock : correspondent aux types de coffres des maisons des 28 villages de vrais mondes · Abandonné ou non correspond aussi aux 58 villages (19 abandonnés)' + (planOK(5) ? (hit && hit.flag & 8 ? " · Plans des villages abandonnés : les 14 villages et les 197 maisons concordent" : " · Plans : les 74 villages et les 1 053 maisons de 3 nouvelles graines concordent") : "") + (lootOK(5) ? " · Coffres de village : les 184 de mondes réels concordent en position, et 172 des 174 au contenu calculé concordent" : "") + '</span>';
  if (st === 4) return (measOf(4) ? '' : '<br><span class="conf likely">Probable</span>') + '<br><span class="d">Sous-sols d’igloo en Bedrock : les 11 igloos d’un vrai monde correspondaient</span>';
  if (st === 17) return (verIn({ b: "26.71~" }) ? '<br><span class="conf sure">Presque certain</span>' : '<br><span class="conf likely">Probable</span>') + '<br><span class="d">Géodes Bedrock : dans des mondes 26.71 sur 8 graines, 1 692 des 1 697 affichées (99,7 %) existent vraiment, et 1 691 des 1 692 géodes réelles sont trouvées. Les endroits que le jeu ignore à cause d’une grotte ou de l’eau, ou parce qu’ils chevauchent une mine abandonnée, des chambres des épreuves ou une cité antique, sont retirés. Dans les grottes de glace, le résultat peut être faux.</span>';
  if (st === 201) return '<br><span class="conf likely">Probable</span><br><span class="d">Comparé à 8 mondes Bedrock 26.71, 97 % des donjons affichés existaient et 98 % des donjons réels ont été trouvés.</span>';
  if (st === 20) return '<br><span class="conf likely">Probable</span><br><span class="d">Fossiles du Nether en Bedrock : 98 % des points marqués sont réels et 97 % des vrais fossiles sont trouvés (vérifié sur 1 996 fossiles de mondes 26.71). Près de vestiges de bastion ou d’une forteresse du Nether, ils peuvent manquer.</span>';
  if (st === 202 || st === 203) return hit && hit.flag & 16 ? '<br><span class="conf likely">Probable</span><br><span class="d">Peut manquer à cause d’un arbre : dans les mondes en 26.71, seuls 61 de ces 80 endroits (76 %) existaient. Si un arbre du chunk voisin pousse d’abord, le lac ne se forme pas.</span>' : '<br><span class="conf sure">Presque certain</span><br><span class="d">Lacs de lave Bedrock : dans 16 mondes en 26.71, 974 des 1 012 affichés (96 %) existent. Sans les endroits que des arbres peuvent bloquer, c’est 98 %.</span>';
  if (st === 204) return '<br><span class="conf likely">Probable</span><br><span class="d">Le creusement des grottes et ravins en Bedrock correspond à 96–98 % de l’espace vide souterrain d’un vrai monde</span>';
  if (st === 207) return '<br><span class="d">Ordre et position des piliers vérifiés avec un End Bedrock.</span>';
  if (st === 200) return '<br><span class="d">Entrées de grotte en Bedrock : calcule les grottes de bruit plus les creuseurs et ravins façon Bedrock (vérif. sur un monde : 98 % de l’espace vide souterrain correspond).</span>';
  if (st === 7 || st === 8) return '<br><span class="d">Vérifié avec 5 mondes Bedrock. Les emplacements qui échouent au test de biome de Bedrock sont écartés (une épave peut parfois ne pas apparaître).</span>';
  if (st === 121) return '<br><span class="d">Navires de l’End en Bedrock : les 18 d’un vrai monde correspondaient</span>';
  if (st === 21) return '<br><span class="d">Vérifié avec 2 Ends Bedrock (condition de hauteur du sol comprise, les 28 cités réelles correspondaient).</span>';
  if (st === 18) return '<br><span class="d">Confirmé avec un vrai monde Bedrock.</span>';
  if (st === 27) return '<br><span class="d">Forts en Bedrock : 3 sous des villages + quelques-uns par cellule de 3200 blocs. 105 sur 106 de la liste de Chunkbase correspondaient, et 1 dans un vrai monde.</span>';
  if (st === 101) return '<br><span class="d">Générateur de poissons d’argent de la salle du portail en Bedrock (1 dans un vrai monde correspondait en position et hauteur)</span>';
  if (st === 102) return '<br><span class="d">Générateurs de blazes en Bedrock (les 40 d’un vrai monde correspondaient en position et hauteur)</span>';
  if (st === 100) return (hit && hit.flag > 1 ? inf([["place", `<b>Un des ${hit.flag} candidats dans le même couloir</b>`]]) + `<br><span class="d">en général un générateur par couloir, selon l’ordre de génération des tronçons</span>` : '') + '<br><span class="d">Générateurs d’araignées venimeuses en Bedrock : 95 % des générateurs réels sont à moins de 2 blocs du point marqué (hauteur exacte).</span>';
  if (st === 22 && measOf(22)) return '<br><span class="d">Certaines passerelles de l’End dépendent du fait que les plantes de chorus du chunk voisin aient poussé avant.</span>';
  if (st === 22) return '<br><span class="conf sure">Presque certain</span><br><span class="d">Petits portails extérieurs en Bedrock : calculés jusqu’à la pousse des plantes de chorus ; les 16 portails d’un vrai End correspondaient en position et hauteur (16 sur 19 calculés sont réels).</span>';
  return '<br><span class="d">Confirmé avec un vrai monde Bedrock.</span>';
}
let popHit = null;
function closePop() { const had = popHit && (popHit.st >= 0 || popHit.st === -2); $("pop").style.display = "none"; $("pop").classList.remove("small"); popHit = null; if (had) scheduleDraw(); }   // 설명만 닫음: 빨간 점은 새 자리를 누르거나 시드·차원을 바꿀 때까지 남김
// 압정: 바늘 끝이 정확히 누른 칸을 찌르고, 머리는 오른쪽 위로 비스듬히. 꽂힐 때 위에서 톡 떨어지는 모션
function drawTack(g, px, py, t0, s = 1, edge = false) {   // edge: 배경색에 묻히지 않게 흰 테두리와 그 바깥의 얇은 검은 선
  let k = 1; if (t0) { k = Math.min(1, (performance.now() - t0) / 260); if (k < 1) requestAnimationFrame(() => scheduleDraw()); }
  const e = 1 - Math.pow(1 - k, 3), lift = (1 - e) * 14, bounce = k < 1 ? Math.sin(e * Math.PI) * 0.06 : 0;
  g.save(); g.translate(px, py); g.scale(s, s);
  // 그림자 (바늘 끝에서 오른쪽 아래로)
  g.save(); g.globalAlpha = 0.28 * (0.4 + 0.6 * e); g.fillStyle = "#000"; g.filter = "blur(1.5px)";
  g.beginPath(); g.ellipse(7 + lift * 0.3, 2, 6.5, 2.6, -0.35, 0, Math.PI * 2); g.fill(); g.restore();
  g.rotate(0.45); g.translate(0, -lift - (edge ? 1.8 : 0));   // 테두리 두께만큼 올려서, 보이는 끝이 누른 점에 닿게
  g.scale(1 + bounce, 1 - bounce);
  if (edge) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -8.5); g.rect(-3.3, -16.5, 6.6, 6.8);
    for (const [y, rx, ry] of [[-9.2, 6.2, 2.2], [-9.9, 6.2, 2.2], [-16.6, 5.4, 2.1], [-17.4, 5.4, 2.1]]) { g.moveTo(rx, y); g.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2); }
    g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#14181a"; g.lineWidth = 5.2; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 3.6; g.stroke(); }
  // 바늘
  g.lineCap = "round"; g.strokeStyle = "#c9ced3"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -8.5); g.stroke();
  g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0.6, -1); g.lineTo(0.6, -8.5); g.stroke();
  // 아래 받침
  g.fillStyle = "#c4473d"; g.beginPath(); g.ellipse(0, -9.2, 6.2, 2.2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#e35d50"; g.beginPath(); g.ellipse(0, -9.9, 6.2, 2.2, 0, 0, Math.PI * 2); g.fill();
  // 몸통
  const gr = g.createLinearGradient(-3.4, 0, 3.4, 0); gr.addColorStop(0, "#f28a7d"); gr.addColorStop(0.45, "#e9655a"); gr.addColorStop(1, "#b8433a");
  g.fillStyle = gr; g.fillRect(-3.3, -16.5, 6.6, 6.8);
  // 윗머리
  g.fillStyle = "#c9493f"; g.beginPath(); g.ellipse(0, -16.6, 5.4, 2.1, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#f47f72"; g.beginPath(); g.ellipse(0, -17.4, 5.4, 2.1, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-1.8, -17.8, 1.9, 0.75, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(-2.4, -15.8, 1.1, 5.2);
  g.restore();
}
// 저장한 곳: 압정으로 꽂은 메모지. 압정 바늘이 저장한 칸에 꽂히고 메모지는 그 아래로 살짝 기울어 매달림
const MEMO_COL = ["#fff1a8", "#ffd9e2", "#d7f0c8", "#d9e6ff", "#ffe2c4"];
function drawMemo(g, px, py, text, ring) {   // ring: 테두리 강조 색 (마우스 올림 흰색, 연 메모지 노랑)
  let h = 0; for (const c of text) h = (h * 31 + c.charCodeAt(0)) | 0;
  const rot = ((h & 255) / 255 - 0.5) * 0.14, col = MEMO_COL[(h >>> 8) % MEMO_COL.length];
  g.save(); g.font = "600 12px " + getComputedStyle(document.body).fontFamily;
  const tw = Math.min(g.measureText(text).width, 160), W = Math.round(tw + 18), H = 24;
  g.translate(px, py); g.rotate(rot);
  const x0 = -W / 2, y0 = -4;
  // 그림자
  g.save(); g.fillStyle = "rgba(0,0,0,.28)"; g.filter = "blur(2px)"; g.fillRect(x0 + 2, y0 + 3, W, H); g.restore();
  // 종이 (오른쪽 아래 모서리 접힘)
  const f = 6; g.fillStyle = col;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + W, y0); g.lineTo(x0 + W, y0 + H - f); g.lineTo(x0 + W - f, y0 + H); g.lineTo(x0, y0 + H); g.closePath(); g.fill();
  if (ring) { g.save(); g.lineWidth = 2.5; g.lineJoin = "round"; g.strokeStyle = ring; g.stroke(); g.restore(); }
  g.fillStyle = "rgba(0,0,0,.13)"; g.beginPath(); g.moveTo(x0 + W, y0 + H - f); g.lineTo(x0 + W - f, y0 + H - f); g.lineTo(x0 + W - f, y0 + H); g.closePath(); g.fill();
  g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x0, y0, W, 2.5);
  // 글자
  g.fillStyle = "#3b3526"; g.textBaseline = "middle"; g.textAlign = "center";
  g.save(); g.beginPath(); g.rect(x0 + 4, y0, W - 8, H); g.clip(); g.fillText(text, 0, y0 + H / 2 + 1.5); g.restore();
  g.restore();
  drawTack(g, px, py, 0, 0.72);   // 메모지 위 압정 (바늘 끝 = 저장한 칸)
  return W;
}
function clearPin() { if (mapState.pin) { mapState.pin = null; scheduleDraw(); } }
function openPop(hit, px, py) {
  $("pop").classList.remove("small");
  popHit = hit; scheduleDraw(); const { st, x, z } = hit; const key = `${st}:${x}:${z}`, [dx, dz] = dispXZ(st, x, z);
  const yy = structY(hit); const yTxt = yy.y == null ? "~" : String(yy.y), info = infoTxt(hit), acc = measTag(hit) || (info.includes('class="d probn"') ? "…" : "");
  const pop = $("pop");
  pop.innerHTML = `<button type="button" class="x" aria-label="Fermer">×</button>
    <div class="hd">${iconTag(st, 16)}${SNAME[st]}</div>
    <div class="co">${hit.st === 27 && hit.flag & (1 << 18) ? '<span class="clab">Fort</span>' : ""}${coordBtn([`X ${dx}`, `Y ${yTxt}`, `Z ${dz}`], `${dx} ${yTxt} ${dz}`)}${yy.note ? `<span class="d ynote">Y ${yy.note}</span>` : ""}${info}${acc ? inf([["acc", `<span class="pctn">${acc}</span>`]]) : ""}${linkTxt(x, z)}</div>
    <div class="row actrow"><label class="visb"><input type="checkbox" class="vis"${visitedSet().has(key) ? " checked" : ""}>Visité</label>${planOK(st) ? '<button type="button" class="planb" title="Voir le plan">Plan</button>' : ""}${lootOK(st) ? '<button type="button" class="lootb" title="Voir le contenu des coffres">Coffre</button>' : ""}</div><div class="lootout"></div>${bmRowHtml(SNAME[st] || "")}`;
  pop.querySelector(".x").onclick = closePop;
  foldNotes(pop);
  const cvb = pop.querySelector(".cv"); if (cvb) cvb.onclick = () => { closePop(); $("caveOn").checked = true; mapState.cave = true; setCaveY(+cvb.dataset.y); dropQueue(); scheduleDraw(); };
  wireCoord(pop);
  pop.querySelector(".vis").onchange = (e) => { setVisited(key, e.target.checked); scheduleDraw(); renderNear(); };
  wireBm(pop, dx, dz);
  const pb = pop.querySelector(".planb");
  if (pb) pb.onclick = () => openPlan(st, x, z);
  const lb = pop.querySelector(".lootb");
  if (lb) lb.onclick = async () => {   // 상자 내용물은 버튼 줄 아래에 펼침, 다시 누르면 접기
    const out = pop.querySelector(".lootout");
    if (out.innerHTML) { out.innerHTML = ""; lb.classList.remove("on"); placePop(pop, px, py); return; }
    let h; const h0 = popHit; lb.disabled = true; const t0 = lb.textContent; lb.textContent = "…";
    try { h = await lootHtml(st, x, z); } catch (e) { h = '<div class="loot"><span class="d">Une erreur s’est produite pendant le calcul.</span></div>'; }
    if (popHit !== h0 || !out.isConnected) return;   // 계산하는 동안 창을 닫거나 다른 곳을 누름
    lb.disabled = false; lb.textContent = t0; lb.classList.add("on"); out.innerHTML = h; placePop(pop, px, py); };
  placePop(pop, px, py); probFill(pop, hit);
}
function groundText(x, z, id, nm) {   // 지형 보기에서만: "강 물가 (평원 바이옴) · 물 깊이 3", "평원 · 높이 71"
  const p0 = nm ? " · " + nm : ""; if (!shadeOn() || mapState.dim !== 0) return p0;
  const s = scaleFor(mapState.bpp), i = Math.floor(x / s), j = Math.floor(z / s), t = mapState.tiles.get(tileKey(s, i >> 6, j >> 6)); if (!t || !t.fine) return p0;
  const k = (j & 63) * 64 + (i & 63), y = Math.floor(t.fine.h[k]); if (!t.fine.wet[k]) return `${p0} · hauteur ${y}`;
  const se = t.fine.sea[k], d = ` · profondeur d’eau ${62 - y}`; if (!nm || AQUA.has(id) || MARSH.has(id)) return p0 + d;
  return ` · ${se === 255 ? `Lac` : `@, rive`.replace("@", NAME[se])} (${`biome : @`.replace("@", nm)})${d}`;
}
function showInfoAt(px, py, withTip) {
  if (!mapState.loaded || !hoverEx) return;
  const [wx, wz] = toWorld(px, py).map(Math.floor);
  let id = hoverEx.biome_at(wx, wz, mapState.dim === -1 ? 64 : 256); if (mapState.dim === 1 && hoverEx.height_at(wx, wz) <= 0) id = -2; const bname = ED && mapState.dim === 1 && id >= 40 && id <= 43 ? (id === 40 ? "" : "L’End (îles)") : NAME[id] || "";
  $("cursorInfo").textContent = `X ${fmt(wx)}\u00a0 Z ${fmt(wz)} · tronçon ${Math.floor(wx / 16)}, ${Math.floor(wz / 16)}${groundText(wx, wz, id, bname)}`; $("cursorInfo").dataset.last = "";
  const tip = $("tip"); const hit = withTip && findHit(px, py);
  { // 아이콘 가까이 가면 테두리 강조 (조금 넉넉하게)
    let nh = null, bd = 1e9; if (withTip) for (const h of mapState.hits || []) { const d = hitD(h, px, py); if (d <= h.r + 6 && d < bd) { bd = d; nh = h; } }
    const k = nh ? nh.st + ":" + nh.x + ":" + nh.z : null;
    if (k !== mapState.hovKey) { mapState.hovKey = k; scheduleDraw(); }
    const mh = withTip && !nh ? (mapState.memoHits || []).find(h => px >= h.x0 && px <= h.x1 && py >= h.y0 && py <= h.y1) : null, mk = mh ? mh.i : null;
    if (mk !== (mapState.memoHov ?? null)) { mapState.memoHov = mk; scheduleDraw(); }   // 메모지에 마우스를 올리면 흰 테두리
    big.style.cursor = nh || mh ? "pointer" : ""; }   // 누를 수 있는 아이콘·메모지 위에서는 손가락 모양
  if (hit) { tip.style.display = "block"; tip.style.left = px + "px"; tip.style.top = py + "px"; tip.textContent = hit.label; } else tip.style.display = "none";
}
const endPointer = (e) => {
  const wasTap = gesture && gesture.type === "pan" && gesture.moved < 6 && pointers.size === 1 && !multiTouch;
  pointers.delete(e.pointerId); reanchor();
  if (!pointers.size) { big.classList.remove("drag"); multiTouch = false; scheduleDraw(); }
  if (wasTap) {
    const r = big.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
    const hit = findHit(px, py), memo = (mapState.memoHits || []).find(h => px >= h.x0 && px <= h.x1 && py >= h.y0 && py <= h.y1);
    const mouse = e.pointerType === "mouse", icon = hit && hit.st !== undefined;
    if (PH.cur) { PH.shut(); if (!icon && !memo) return; }   // 휴대폰: 창이 열려 있으면 빈 곳은 창 닫기만
    if (mouse && e.button !== 2 && !icon && !memo) { popWasOpen = false; closePop(); showInfoAt(px, py, false);   // 마우스 왼쪽, 빈 곳: 압정 꽂기 (아이콘·메모지는 아래에서 정보 열기)
      if (mapState.loaded) { const w = toWorld(px, py); openPointPop(Math.floor(w[0]), Math.floor(w[1]), px, py); mapState.pin.fx = w[0]; mapState.pin.fz = w[1]; } return; }
    if (memo && !(hit && hit.st !== undefined)) { popWasOpen = false; $("tip").style.display = "none"; openMemoPop(memo.i, px, py); return; }   // 메모지: 정보·이름 고치기
    if (popWasOpen && icon && popHit && popHit.st === hit.st && popHit.x === hit.x && popHit.z === hit.z) { popWasOpen = false; $("tip").style.display = "none"; closePop(); return; }   // 설명이 열린 그 구조물을 다시 누름: 닫기
    if (popWasOpen) { popWasOpen = false; if (!icon) { closePop(); if (mouse) clearPin(); return; } }   // 설명 창이 떠 있었으면 빈 곳은 닫기만, 다른 구조물은 그 설명으로 바꿈
    if (!mouse && hit && hit.st !== undefined) {   // 손가락: 아이콘이 붙어 있으면 근처 아이콘 목록에서 고르기
      const seen = new Set(), near = [];
      for (const h of mapState.hits || []) { if (h.st === undefined || hitD(h, px, py) > h.r + 8) continue; const k = h.st + ":" + h.x + ":" + h.z; if (seen.has(k)) continue; seen.add(k); near.push(h); }
      if (near.length > 1) { near.sort((a, b) => Math.hypot(a.px - px, a.py - py) - Math.hypot(b.px - px, b.py - py)); $("tip").style.display = "none"; openPickPop(near, px, py); return; } }
    if (hit && hit.st !== undefined) { $("tip").style.display = "none"; openPop(hit, px, py); }
    else if (mouse) { closePop(); clearPin(); }   // 마우스 오른쪽, 빈 곳: 창과 압정 치우기
    else {
      closePop(); showInfoAt(px, py, e.pointerType !== "mouse");
      if (mapState.loaded) { const w = toWorld(px, py); openPointPop(Math.floor(w[0]), Math.floor(w[1]), px, py); mapState.pin.fx = w[0]; mapState.pin.fz = w[1]; }
    }
  }
};
$("stage").addEventListener("contextmenu", (e) => e.preventDefault());   // 지도 위 우클릭 메뉴 막기
function verLabel() { return $("verText") ? $("verText").textContent : "Édition Java"; }
big.addEventListener("pointerleave", e => { if (e.pointerType !== "mouse") return; const c = $("cursorInfo"); c.dataset.last = c.dataset.last || c.textContent; c.textContent = `${verLabel()} · graine ${mapState.seed}`; });   // 지도 밖: 버전과 시드만
big.addEventListener("pointerleave", () => { if (mapState.hovKey || mapState.memoHov != null) { mapState.hovKey = null; mapState.memoHov = null; scheduleDraw(); } });
big.addEventListener("pointerup", endPointer); big.addEventListener("pointercancel", endPointer);
big.addEventListener("keydown", (e) => {
  const step = 60 * mapState.bpp; let used = true;
  if (/^Arrow/.test(e.key)) tiltAim(); const go = (x, z) => { const y = tilted() ? v3.yaw : 0; mapState.cx += (x * Math.cos(y) + z * Math.sin(y)) * step; mapState.cz += (-x * Math.sin(y) + z * Math.cos(y)) * step; };   // 화면의 방향대로
  if (e.key === "ArrowLeft") go(-1, 0); else if (e.key === "ArrowRight") go(1, 0);
  else if (e.key === "ArrowUp") go(0, -1); else if (e.key === "ArrowDown") go(0, 1);
  else if (e.key === "+" || e.key === "=") { const v = viewRect(); zoomAt(0.5, v.W / 2, v.H / 2); }
  else if (e.key === "-") { const v = viewRect(); zoomAt(2, v.W / 2, v.H / 2); } else used = false;
  if (used) { e.preventDefault(); scheduleDraw(); }
});

/* ---------------- first view ---------------- */
// 예시: 열 때마다 바이옴 2개를 무작위로 골라, 둘 다 스폰 500칸 안에 있는 시드를 3개까지 찾아서 보여줌
ready.then(() => {
  $("threads").value = Math.max(1, Math.min(16, (navigator.hardwareConcurrency || 4) - 1));
  const pool = BIOMES.filter(b => b.g !== "Groupes");
  const cfg = { R: 500, cx: 0, cz: 0, step: 32, spawn: 1 };
  const rnd = new Uint32Array(2);
  let cdefs = null, pairT = 0, tries = 0;
  const pickPair = () => {
    const a = pool[Math.floor(Math.random() * pool.length)]; let b;
    do b = pool[Math.floor(Math.random() * pool.length)]; while (b.id === a.id);
    cdefs = colDefs([a.id, b.id], []); pairT = performance.now(); tries++;
    results = results.filter(r => !r.example); selIndex = -1; renderTable();
  };
  pickPair();
  const step = () => {
    if (running || results.some(r => !r.example)) return;       // 사용자가 검색을 시작하면 예시 찾기는 그만
    if (mapState.inflight || mapState.queue.length) { setTimeout(step, 250); return; }   // 지도를 불러오는 동안은 양보 (화면이 같이 멈추지 않게)
    const m = new Int32Array(mainEx.memory.buffer), ip = mainEx.ids_ptr() >> 2, yp = mainEx.ys_ptr() >> 2;
    cdefs.forEach((c, k) => { m[ip + k] = c.id; m[yp + k] = c.y; });
    const t = performance.now();
    while (performance.now() - t < 40) {
      crypto.getRandomValues(rnd);
      if (!mainEx.test_seed(rnd[0], rnd[1], mainEx.mc_wd(), 2, 500, 32, 0, 0, 1, 0, 0)) continue;
      mainEx.nearest(2, 500, 16, 0, 0, 1, 0);
      const o = mainEx.out_ptr() >> 2, mm = new Int32Array(mainEx.memory.buffer);
      addResult(rnd[0], rnd[1], Array.from(mm.slice(o, o + 6)), cfg, true, [mm[o + 80], mm[o + 81]], cdefs);
      if (results.filter(r => r.example).length >= 3) return;
      break;
    }
    // 너무 드문 조합이면(2초 동안 3개를 못 채우면) 다른 조합으로
    if (performance.now() - pairT > 2000 && tries < 6) pickPair();
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
});
renderTable();
// ---------- 사이트 버전과 업데이트 기록 (새 버전은 맨 위에 추가) ----------
const SITE_VER = "1.58.0";
const CHANGELOG = [
  ["1.58.0", "2027-01-03", ["La 3D devient une carte inclinée : elle se prolonge sans fin, garde le zoom et la position de la carte et montre le relief lointain", "Les icônes de structures s’affichent en 3D ; touchez-en une pour les détails ou un endroit vide pour planter une punaise", "Sur téléphone en 3D : glissez deux doigts ensemble pour incliner, écartez-les pour zoomer, tournez-les pour pivoter", "Corrigé : la 3D restait active après le passage à une ancienne version sans 3D"]],
  ["1.57.0", "2027-01-03", ["La recherche d’objets couvre aussi les coffres des manoirs des bois et des ruines sous-marines en Java 26.3 et 26.4", "Recherche d’objets bien plus rapide pour de nombreux objets en Java : les structures où l’objet ne peut pas apparaître sont ignorées", "En Java, la recherche de cartes au trésor enfoui trouve aussi les cartes des épaves"]],
  ["1.56.1", "2027-01-03", ["Ajout de la précision en %, comparée à de vrais mondes, dans les informations de 20 structures de Bedrock 26.71 (villages, épaves, forts, vestiges de bastion, etc.)", "Mise à jour du relevé de précision des positions de structures en Bedrock : 1 335 épaves sur 1 336, les 1 000 forts, les 1 932 igloos et 943 cités de l’End sans navire sur 944 confirmés", "Correction d’anciens textes de précision dans les informations des passerelles de l’End et des igloos en Bedrock"]],
  ["1.56.0", "2027-01-02", ["Les épaves échouées de Java affichent pour chaque coffre la probabilité des deux contenus possibles, et « Chercher un objet » tient compte des deux", "Les épaves échouées de Java contenues dans un seul chunk (environ 3 %) affichent désormais un seul contenu de coffre"]],
  ["1.55.0", "2027-01-02", ["Ajout des plans des manoirs des bois, monuments sous-marins, ruines sous-marines et portails en ruine dans Java 26.3 et 26.4", "Ajout du contenu des coffres des manoirs des bois et des ruines sous-marines dans Java 26.3 et 26.4"]],
  ["1.54.1", "2027-01-02", ["Corrigé : environ 3 % des épaves de Java affichaient un mauvais type de navire et une mauvaise indication d’échouage"]],
  ["1.54.0", "2027-01-02", ["Les grottes en 3D se prolongent quand on se déplace (seules les zones nouvellement visibles sont calculées ; 512 blocs de large sur PC, 256 sur téléphone)", "Les grottes en 3D apparaissent morceau par morceau, en partant du centre"]],
  ["1.53.1", "2027-01-02", ["Chercher un objet : choix dans une liste, recherche malgré les fautes de frappe et objets des autres dimensions", "Le pourcentage de la fenêtre de détails passe dans la ligne « Précision » et les coordonnées sont séparées par des espaces", "Corrigé : l’ancien plan ou l’ancienne vue 3D restait visible un instant à l’ouverture d’un autre ; un indicateur s’affiche pendant le calcul"]],
  ["1.53.0", "2027-01-02", ["Ajout de la probabilité que la structure existe vraiment à côté de son nom dans Java 26.3, 26.4 et Bedrock 26.71, avec le nombre de lieux comparés dans la description", "Ajout des plans des mines abandonnées, avant-postes de pillards, ruines de piste, campements abandonnés, temples du désert, temples de la jungle, cabanes de sorcière, igloos et épaves dans Java 26.3 et 26.4", "Les villages de Java 26.3 et 26.4 peuvent être vus en 3D dans la fenêtre du plan (baissez la couche pour retirer les toits, appuyez sur un coffre pour voir son contenu)", "Ajout de « Chercher un objet » : recherche les coffres par nom d’objet ou d’enchantement, les plus proches du centre de la carte d’abord", "Amélioré : la côte changeait de forme en dézoomant dans la vue du relief"]],
  ["1.52.0", "2027-01-02", ["Les structures rapides à calculer, comme les villages, apparaissent d’abord sans attendre les plus lentes, comme les géodes d’améthyste ; les plus lentes apparaissent depuis le centre de l’écran", "Calcul des géodes d’améthyste de Java 4 à 7 fois plus rapide", "Les boutons de structures affichent un anneau tournant pendant le calcul et une loupe quand il faut zoomer davantage", "L’eau des entrées de grotte est désormais indiquée par « inondée », « un peu d’eau par endroits » ou « sans eau », et la lave est aussi signalée", "Corrigé : les cités antiques et les manoirs des bois n’apparaissaient pas quand la carte était très dézoomée", "Corrigé : des passerelles de l’End de Bedrock manquaient rarement sur la carte"]],
  ["1.51.0", "2027-01-02", ["Écran de carte repensé sur téléphone : la carte occupe tout l’écran, avec les boutons des structures les plus cherchées en bas", "Sur téléphone, la liste des structures, la vue, la graine et le menu s’ouvrent dans des panneaux au-dessus de la carte", "Sur téléphone, le bouton retour ferme d’abord le panneau ouvert", "Réduction des brefs blocages lors du déplacement ou du zoom de la carte"]],
  ["1.50.0", "2027-01-02", ["Ajout d’une liste de types aux boutons de structures (la flèche permet d’activer ou non les types de villages, d’épaves, de vestiges de bastion, de campements abandonnés, d’entrées de grotte, etc., avec le nombre à l’écran)", "Les donjons à zombies, squelettes et araignées sont regroupés en un seul bouton, comme les cités de l’End ; les types se choisissent dans la liste", "Ajout de « Icônes par type » : une fois désactivé, les structures identiques ont toutes la même icône", "Plans de village avec des contours de maisons plus visibles et les noms des bâtiments ; le terrain alentour s’affiche dès l’ouverture", "Commandes 3D alignées sur la carte (glisser déplace, bouton droit ou deux doigts tournent et inclinent), avec boussole et vue du dessus", "Ajout de la possibilité de vider l’eau en 3D pour voir le fond des mers et des rivières", "Correction de la vue 3D qui revenait en arrière lors de glissements répétés et se déplaçait trop dans les grottes 3D"]],
  ["1.49.2", "2027-01-02", ["Les coffres secrets des campements abandonnés ont leur propre couleur et apparaissent à la fin de la liste des coffres", "Appuyer de nouveau sur une structure dont la description est ouverte la ferme désormais", "En vue 3D, les icônes de structures impossibles à sélectionner sont masquées, et le passage en 3D ferme la description", "Bouton « Lier au jeu » masqué sur téléphones et tablettes (réservé à Java Edition sur PC)", "Correction du texte des boutons et des titres de l’écran de carte qui se sélectionnait lors d’un appui long", "Ajout des boutons « Retour à la liste des études » et « Haut de page » dans les articles d’études", "Corrigé : le guide des coffres décrivait les enchantements et les wagonnets de mine autrement que ce que le site affiche"]],
  ["1.49.1", "2026-12-28", ["Amélioration de la lenteur d’affichage complet de la carte au premier chargement (la carte d’abord, puis la liste des structures proches)", "Calcul plus rapide des géodes d’améthyste, des générateurs d’araignées venimeuses et des fossiles du Nether dans la liste des structures proches", "Correction de l’affichage tardif des nouvelles zones lorsque la carte était déplacée pendant le calcul de la liste", "Correction : en Java, des géodes d’améthyste et des fossiles du Nether manquaient parfois près des limites de zone", "Recherche de graines plus rapide pour les géodes d’améthyste et les générateurs d’araignées venimeuses", "Assemblage plus rapide des pièces des villages et des chambres des épreuves", "Calcul plus rapide des donjons de Bedrock dans les zones avec des mines abandonnées"]],
  ["1.49.0", "2026-12-28", ["Informations des structures présentées en tableau (type, taille, nombre de coffres, etc.)", "Les entrées de grotte affichent séparément le type, la taille de l’entrée et de la cavité, et si elles sont inondées", "La précision et les remarques sont maintenant regroupées dans le ?", "Correction de la hauteur et de la position du coffre des portails en ruine situés dans les marais de l’Overworld en Bedrock (hauteurs correctes sur 1 094 dans 8 mondes : 1 045 → 1 063)", "Chiffres de précision de la description des portails en ruine de Bedrock remplacés par de nouvelles mesures", "Donjons, grottes, campements abandonnés et coffres de village de Java 26.3 aussi précis qu’en 26.4, avec la probabilité d’existence réelle des donjons et des générateurs d’araignées venimeuses", "Correction du contenu parfois faux des tonneaux aux intersections des chambres des épreuves en Java 26.3 et 26.4"]],
  ["1.48.0", "2026-12-28", ["Ajout de la probabilité d’existence réelle pour chaque donjon et générateur d’araignées venimeuses de Java 26.4", "Pour les couloirs d’araignées où l’emplacement du générateur dépend de l’ordre des chunks, toutes les coordonnées possibles sont affichées avec leur part", "Ajout de la probabilité d’existence réelle pour chaque coffre de donjon et wagonnet de stockage de Java 26.4, avec la part de chaque possibilité si l’emplacement ou le contenu varie", "Correction des grottes proches de la surface qui manquaient en Bedrock (davantage de grottes affichées sous les océans, rivières et marais)", "Donjons de Bedrock plus précis (1 065 des 1 097 affichés dans 8 mondes, 97%, existent)", "Correction des mines affichées à tort dans les abîmes de Bedrock", "Correction des positions reliées des portails du dragon en Bedrock (1 003 sur 1 024 générées sur un serveur concordent)", "Correction de la forme des petites îles de l’End en Bedrock", "Fossiles du Nether de Bedrock plus précis (1 150 des 1 169 affichés, 98%, existent)", "Amélioration du critère signalant qu’un coffre de portail en ruine du Nether de Bedrock peut être faux", "Nouvelle mesure de la précision des générateurs d’araignées venimeuses, des coffres en wagonnet des mines et des coffres de donjon en Java avec différents ordres de génération des chunks, ajoutée au relevé de précision"]],
  ["1.47.9", "2026-12-28", ["Résumé, tableau d’efficacité, auteur, dates et descriptions d’images ajoutés à l’étude de ferme à fer", "Correction de l’efficacité de la ferme à 4 cœurs avec interférence, donnée avec deux valeurs dans l’étude (environ 35 %)", "Ajout à la page de présentation de l’auteur du site et de la méthode de vérification"]],
  ["1.47.8", "2026-12-28", ["Ajout d’une icône distincte pour les mines des badlands, avec le type indiqué à la sélection (Java 1.10+, Bedrock)", "Les portails en ruine de Bedrock indiquent maintenant directement s’ils sont enterrés ou au fond de l’océan", "Hauteur du sol dans la vue relief ajoutée au relevé de précision (Java 26.4.1)"]],
  ["1.47.7", "2026-12-28", ["Les icônes des ruines sous-marines reprennent désormais la forme des vraies structures : océan chaud (grès) ou froid (pierres taillées), grande ou petite (les 1 040 vérifiées dans Java 26.4 concordent)", "Un clic sur une ruine sous-marine affiche désormais le type d’océan et la taille (dans Bedrock, le type d’océan seulement)"]],
  ["1.47.6", "2026-12-28", ["Le point d’apparition Java tient désormais compte des arbres, de l’herbe, du bambou et du sol des villages (les 2 520 comparés au serveur officiel concordent)", "Java plus précis : donjons, générateurs d’araignées venimeuses, coffres en wagonnet des mines, coffres des forts et des villages, puits du désert, fossiles et géodes d’améthyste (le sol modifié par les chambres des épreuves, cités antiques, villages et grottes de soufre est pris en compte)", "Positions reliées des portails du dragon plus précises en Java (5 599 sur 5 600 comparées au serveur officiel concordent)", "Correction de la hauteur et du contenu du coffre des portails en ruine qui chevauchent une forteresse du Nether dans Bedrock 26.71 (coffres au contenu correct, sur 2 075 dans 16 mondes : 1 997 → 2 003)"]],
  ["1.47.5", "2026-12-28", ["Correction de la position erronée des coffres dans les avant-postes de pillards de Bedrock 26.71 (les 1 000 vérifiés dans 8 mondes concordent)", "Correction : à partir de Bedrock 1.18, des temples du désert, temples de la jungle, igloos et cabanes de sorcière inexistants étaient affichés (sur 4 007 vérifiés dans des mondes 26.71, les inexistants passent de 183 à 5)", "Ruines de piste plus précises à partir de Bedrock 1.20 (dans 8 mondes 26.71, 947 sur 1 000 affichées existaient → 943 sur 946)"]],
  ["1.47.4", "2026-12-27", ["Donjons plus précis dans Bedrock 26.71 : les espaces vides des chambres des épreuves, les étais, rails et toiles d’araignée des mines et le terrain des Cavernes de soufre sont désormais calculés comme dans le jeu (dans 760 zones au hasard de 8 mondes, parmi ceux affichés existaient 1 022 sur 1 089 → 1 061 sur 1 108 ; vrais donjons trouvés 94 % → 98 %)", "Correction : des fossiles inexistants étaient affichés dans Bedrock 26.71 (déserts et marais : 768 sur 814 → 770 sur 779 concordent ; Nether : 1 622 sur 1 717 → 1 622 sur 1 680)", "Les coffres et vases des chambres des épreuves de Bedrock 26.71 remplacés par un donjon ne figurent plus dans la liste (52 632 sur 52 637 concordent dans 8 mondes)"]],
  ["1.47.3", "2026-12-27", ["Correction : en 1.8.9, 1.12.2 et 1.16.1, presque aucune structure n’apparaissait après avoir tout sélectionné, et des boutons de donjons s’affichaient alors qu’ils n’y sont pas calculés"]],
  ["1.47.2", "2026-12-27", ["Nouvelles icônes de campements abandonnés, avec des poteaux de tente de la couleur de leur bois réel (9 types)", "Les icônes de campements abandonnés indiquent la présence d’un coffre en cuivre oxydé caché ou d’une lanterne en cuivre oxydé", "Les icônes d’épaves montrent désormais les 20 variantes (à l’envers, sur le côté, avec mât, moitié avant ou arrière, abîmée)", "Les icônes de fossiles montrent désormais les 16 variantes (4 colonnes et 4 crânes, avec minerai de charbon ou de diamant)"]],
  ["1.47.1", "2026-12-27", ["Contenu des coffres et hauteur des portails en ruine plus précis dans Bedrock 26.71 : le terrain et les bâtiments des villages proches sont désormais calculés (sur 1 077 dans 8 mondes, contenu concordant 997 → 1 036, hauteur 977 → 1 041)", "Les coffres de portails en ruine de Bedrock dont le contenu peut différer à cause du terrain portent désormais un avertissement et sont exclus de la recherche de seeds", "Cliquer sur un lac de lave dans Bedrock 26.71 indique désormais si les arbres d’un chunk voisin ont pu l’empêcher de se former (61 de ces 80 emplacements existent vraiment, contre 811 des 830 autres)", "Notes sur les géodes d’améthyste, les donjons et les fossiles du Nether de Bedrock mises à jour avec les derniers résultats"]],
  ["1.47.0", "2026-12-27", ["Les icônes d’entrée de grotte montrent désormais une coupe du sous-sol (taille de l’entrée, taille de la cavité, inondation et type de grotte séparément)", "Ajout des entrées de grotte inondées pour Java et Bedrock, et correction des entrées situées en bordure de zone de la carte qui étaient divisées ou coupées", "La taille de l’entrée dépend uniquement de la surface (moyenne dès 160 blocs², grande dès 640 ; aussi pour les grandes entrées dans la recherche de graines)", "Icônes des piliers d’obsidienne, du portail de sortie, des portails de l’End et de la plateforme d’obsidienne modifiées pour correspondre à leur forme dans le jeu", "Le portail de sortie est affiché ouvert lorsque les portails du dragon sont activés", "L’île centrale de l’End est affichée comme une seule icône en dézoomant", "Taille par défaut des icônes modifiée", "Correction des positions reliées des portails du dragon, fausses ou absentes sur Java 1.18 et plus (2 395 sur 2 400 concordent dans 120 graines, contre 2 147 avant)", "Contenu des coffres des villages et des forts de Java amélioré (villages 98,4 % → 98,9 %, forts 97,4 % → 97,6 %)", "Correction de fossiles inexistants ou affichés à une mauvaise hauteur sur Bedrock (768 sur 814 affichés concordent, 798 des 807 fossiles réels sont affichés)", "Correction de puits du désert inexistants affichés sur Bedrock, par exemple sous l’eau ou au-dessus de grottes (part des puits affichés qui existent : 73 % → 97 %)", "Correction : la carte ne se dessinait pas entièrement si une entrée de cavernes de glace était visible", "Relevé de précision : ajout de nouvelles vérifications des fossiles, puits du désert, lacs de lave et mines abandonnées de Bedrock"]],
  ["1.46.6", "2026-12-27", ["Correction : la recherche dans l'ordre numérique sautait certaines graines correspondantes", "Correction : la page se figeait à l'ouverture d'un lien partagé avec des coordonnées beaucoup trop grandes", "Correction : la recherche par objet de coffre sur Java 26.4 ne fonctionnait pas dans les versions non coréennes", "Correction : après un changement de version en cours de recherche, l'ancienne version restait utilisée", "Correction : l'ouverture de plusieurs plans à la suite affichait une autre structure", "Correction : après un échec de téléchargement, les données restaient indisponibles jusqu'au rechargement de la page"]],
  ["1.46.5", "2026-12-27", ["Correction de géodes d’améthyste inexistantes affichées dans les Cavernes de glace sur Bedrock 26.71 (dans des zones choisies au hasard, 1 692 sur 1 697 affichées concordent, contre 1 694 sur 1 732 avant)", "Relevé de précision : ajout de nouvelles vérifications des géodes d’améthyste, mines abandonnées et lacs de lave de Bedrock"]],
  ["1.46.4", "2026-12-27", ["Géodes d’améthyste plus précises en Java 1.18 et versions ultérieures (sur 160 graines en 26.4.1, la part des géodes affichées qui existent vraiment passe de 96,5% à 99,7%, et les géodes manquées de 148 à 9 sur 8 905)", "Correction : en Java 1.18 et versions ultérieures, des passerelles de l’End inexistantes étaient affichées (34 des 1 225 affichées sur 18 graines retirées) ; ajout de passerelles de l’End manquantes", "Puits du désert plus précis en Java 1.18 et versions ultérieures (part des puits affichés qui existent vraiment : 93,6% → 98,7%)", "Correction : en Java 1.18 et versions ultérieures, des igloos, temples du désert, temples de la jungle, trésors enfouis et manoirs des bois inexistants étaient affichés là où un biome de grotte atteint la surface", "Précision : ajout de vérifications de plus de 1 000 endroits chacune pour les donjons, géodes, puits, fossiles, points d’apparition, passerelles de l’End, coffres des forts et autres en Java"]],
  ["1.46.3", "2026-12-27", ["Correction de chambres des épreuves inexistantes affichées sur Bedrock 26.71 (les emplacements commençant dans les Cavernes de soufre, la Forêt ambrée ou les Cavernes de glace sont exclus ; les 1 480 emplacements de 12 graines concordent)", "Correction de vestiges de bastion inexistants affichés près des deltas de basalte sur Bedrock (les 1 080 emplacements de 8 nouvelles graines concordent)", "Relevé de précision : ajout de vérifications sur plus de 1 000 emplacements chacun pour 7 structures, les donjons et les fossiles du Nether de Bedrock"]],
  ["1.46.2", "2026-12-26", ["Correction de la carte et de la vue 3D, qui paraissaient légèrement floues dans leur ensemble (limites des biomes, quadrillage et icônes plus nets, sur Java et Bedrock)"]],
  ["1.46.1", "2026-12-24", ["Un clic sur un campement abandonné indique maintenant son type (18 types, selon le biome, sur Java et Bedrock)", "L’icône du campement abandonné ressemble maintenant à la tente du jeu"]],
  ["1.46.0", "2026-12-24", ["Contenu plus précis des coffres de village de Bedrock 26.71 : la façon dont le jeu façonne le sol autour des maisons est désormais prise en compte (630 des 632 coffres calculés concordent dans 4 mondes)", "Villages de Bedrock 26.71 : contenu désormais affiché pour presque tous les coffres des tronçons où une plante a été placée avant (seulement certains auparavant ; ceux placés après un cactus ou des buissons à baies portent la mention « peut être faux »)", "Sol plus précis autour des maisons sur le plan des villages Bedrock (concordance sur 90 000 blocs autour des maisons dans 2 mondes : environ 91 % → 98 %)", "Amélioration de la précision des entrées de grotte sur Java 1.18 et plus : sol calculé bloc par bloc, entrées inexistantes supprimées (dans 8 mondes 26.4, 203 des 246 affichées existaient → 123 sur 124 ; entrées trouvées 56 → 64 sur 64)", "Correction des extrémités des ravins et des grottes qui allaient plus loin que dans le jeu sur Java 1.18 et plus (points des ravins concordants : 786 sur 819 → 818 sur 820)", "Correction du test de hauteur du sol des lacs de lave souterrains sur Java 1.18 et plus, qui affichait des lacs inexistants et en oubliait de réels (193 des 197 affichés existaient → 202 sur 204)", "La vue relief et la 3D utilisent désormais la hauteur réelle du sol : côtes, lacs, petites îles et fond marin sont visibles (dans 3 mondes Java 26.4, le sol à la hauteur exacte passe d’environ 14 % à plus de 95 % ; à partir de la 1.18, approximatif en zoom très éloigné)", "Dans la vue relief, le survol affiche aussi la hauteur du sol ou la profondeur de l’eau ; l’eau reliée à une rivière ou à un océan apparaît comme « Rivière, rive (biome : Forêt) »"]],
  ["1.45.2", "2026-12-24", ["Limites des biomes sur la carte Java 1.18 et plus également affichées telles qu’on les voit en surface (concordance sur 2,18 millions de blocs de surface dans 3 mondes en 26.4.1 : environ 97,7 % → 99,95 %)"]],
  ["1.45.1", "2026-12-24", ["Limites des biomes sur la carte Bedrock 1.18 et plus désormais affichées telles qu’on les voit en surface (concordance sur 480 000 blocs de surface dans 3 mondes : environ 95,2 % → 99,8 %). Avant, elles étaient calculées bien au-dessus du sol, d’où un décalage de quelques blocs des rivières et des limites"]],
  ["1.45.0", "2026-12-24", ["Ajout de la position des fossiles du Nether sur Bedrock 26.71 (167 fossiles sur 171 trouvés dans 14 mondes, et 32 sur 33 corrects hauteur comprise sur 10 nouvelles graines ; environ 89 % de ceux affichés existent)", "Limites des biomes du Nether de Bedrock désormais exactes au bloc près (les 4,5 millions de blocs de 14 mondes en 26.71 concordent ; auparavant environ 99 % par pas de 4 blocs)", "Villages de Bedrock 26.71 : le contenu d’une partie des coffres des tronçons où une plante a été placée avant est désormais affiché (environ la moitié ; 45 sur 46 concordent dans 40 villages d’une nouvelle graine)", "Villages de Bedrock 26.71 : les coffres dont le contenu peut varier à cause d’une maison bâtie sur une pente portent désormais la mention « peut être faux » (353 des 356 coffres sans mention concordent dans 3 mondes)", "Amélioration de la précision du point d’apparition, des puits du désert et de la hauteur des passerelles de l’End sur Java 1.18 et plus (dans des mondes 26.4, le point d’apparition concorde dans 113 sur 115, les puits affichés qui n’existent pas passent de 22 à 2, et la hauteur concorde pour 125 passerelles sur 126)", "Amélioration de la précision du contenu des coffres des forts sur Java : mines, géodes d’améthyste et donjons superposés pris en compte (295 → 309 coffres sur 315 concordent dans des mondes 26.4)", "Prise en compte des géodes d’améthyste et des lacs de lave pour les générateurs d’araignées venimeuses et les coffres en wagonnet des mines sur Java (202 → 206 générateurs sur 221 concordent)", "Amélioration de la précision du contenu des coffres des villages sur Java 26.4 : arbres, herbe et tas de foin placés avant un coffre pris en compte (416 → 487 coffres sur 495 concordent dans des mondes 26.4). Deux options affichées pour les coffres qui dépendent du chunk voisin", "Affichage des deux contenus possibles pour les coffres des épaves échouées sur Java 1.18 et plus (les 161 coffres comparés concordent avec l’un des deux). Dans la recherche de graines, seuls les objets présents dans les deux comptent"]],
  ["1.44.0", "2026-12-23", ["Géodes d’améthyste plus précises dans Bedrock 26.71 (part des géodes affichées qui existent : environ 88 % → 98 % ; sur 2 graines jamais vues, les 203 concordent). Les géodes qui n’apparaissent pas parce qu’elles chevauchent une mine abandonnée, des chambres des épreuves ou une cité antique sont retirées", "Correction : les conditions d’objets de coffre de la recherche de graines Bedrock comptaient des cités antiques qui n’existent pas", "La pointe de la punaise se place maintenant exactement à l’endroit du clic (elle était décalée en zoomant)", "Amélioration de la détection des donjons sur Java : bords des grottes, mines, géodes d’améthyste et lacs de lave pris en compte (721 → 770 donjons sur 806 trouvés dans 4 mondes en 26.4, et 96 % de ceux affichés existent)", "Amélioration de la détection des donjons sur Bedrock : bords des grottes, mines inondées et terrain autour des chambres des épreuves et des cités antiques pris en compte (environ 83 % → 91 % de 732 donjons trouvés dans 28 mondes en 26.71, et environ 87 % → 96 % de ceux affichés existent)", "Correction de l’absence de la plupart des coffres de donjon sur Bedrock (1 065 coffres sur 1 080 dans les donjons trouvés concordent en position et en contenu)"]],
  ["1.43.0", "2026-12-23", ["Ajout des coffres des villages, portails en ruine, campements abandonnés, pyramides de la jungle et épaves aux conditions d’objets de coffre de la recherche de graines pour Bedrock 26.71 (les 331 structures sur 3 graines concordent avec le contenu des coffres de la carte)", "Ajout des conditions selle, étiquette et obsidienne à la recherche de graines pour Bedrock 26.71. Les étiquettes sont cherchées dans les coffres de donjon", "Ajout des objets de coffre aux conditions de speedrun pour Bedrock 26.71", "Calcul des grottes de Bedrock plus rapide (environ 3 fois pour les coupes souterraines, 3 à 5 fois pour les coffres des portails en ruine et des épaves)", "Correction : dans Bedrock, le contenu des coffres et le type de créature d’un donjon pouvaient changer en rouvrant le coffre ou en déplaçant la carte. Les coffres de donjon s’ouvrent aussi plus vite (d’environ 1,2 s à 0,05 s)", "Correction : la condition étiquette de la recherche de graines Java ne trouvait jamais rien. Elle cherche maintenant dans les coffres des mines abandonnées et, en 26.4, aussi dans ceux des donjons", "Correction des limites des biomes de l’Overworld sur Java 1.16.1 (99,9 % des surfaces de sable et d’herbe concordent dans 5 mondes en 1.16.1)", "Ajout des coordonnées et de la hauteur exactes de chaque coffre et tonneau des campements abandonnés sur Java 26.4, contenu corrigé (les 3 590 de 10 graines concordent)"]],
  ["1.42.1", "2026-12-23", ["Correction du blocage des plans lors du réglage de la hauteur (le terrain alentour est maintenant calculé à l’avance en arrière-plan)", "Changement des clics sur la carte : clic gauche sur un endroit vide pour planter une punaise, clic droit pour fermer la fenêtre (structures et notes s’ouvrent avec les deux boutons)", "Le bouton à côté des coordonnées les affiche maintenant en commande /tp (cliquez dessus pour la copier, le choix est conservé)", "La punaise de la carte a maintenant un contour blanc et une taille plus grande pour rester visible sur toutes les couleurs de biome"]],
  ["1.42.0", "2026-12-23", ["Ajout du contenu des coffres des camps abandonnés, pyramides de la jungle et épaves dans Bedrock 26.71 (parmi les coffres ouverts sur un serveur, les 155 des camps et les 58 des pyramides concordent, et 147 sur 152 pour les épaves)", "Correction : un mauvais type était affiché pour les épaves échouées sur la plage dans Bedrock (les 47 navires concordent)", "Correction : un camp abandonné manquait dans de rares cas sur la carte Bedrock", "Ajout des trois types de coffres Bedrock au guide des coffres et au relevé de précision", "Ajout du contenu des coffres de donjon pour Java 26.4 (1409 coffres sur 1422 concordent dans les donjons trouvés dans 8 mondes)", "Correction : certains donjons Java affichaient la mauvaise créature du générateur (899 sur 906 concordent)", "Ajout des coffres de donjon Java au guide des coffres et au relevé de précision", "Correction de la position et du contenu des coffres des forteresses du Nether, des forts, des pyramides du désert et des portails en ruine dans Java 26.4 (comparés au serveur officiel sur 10 nouvelles graines : les 980 coffres des forteresses du Nether, les 16 des pyramides du désert et les 761 des portails concordent)", "Les coffres des forts de Java affichent leur hauteur, et ceux qui peuvent être faux à cause d’une mine ou autre qui les recoupe sont signalés (les 315 coffres dans des mondes 26.4 concordent en position, 295 en contenu)", "Correction de certains enchantements des livres et de l’équipement dans les coffres de Java 26.4", "Correction : une partie d’une cité de l’End manquait dans de rares cas dans Java (les 803 coffres sur 10 nouvelles graines concordent)", "Correction : la carte Java affichait des portails en ruine qui n’existent pas", "Amélioration de la précision des coffres des avant-postes de pillards et des épaves dans Java", "Amélioration de la précision des coffres en wagonnet des mines sur Java : grottes, eau et mines superposées prises en compte (254 → 321 coffres sur 331 concordent dans 7 mondes en 26.4)", "Correction de la position des fossiles du Nether sur Java (les 4 352 de 6 nouvelles graines concordent)", "Correction de la position des fossiles de surface sur Java (les 53 de 8 mondes en 26.4 concordent)", "Amélioration de la précision des générateurs d’araignées venimeuses et de la hauteur des mines des badlands sur Java", "Ajout d’interrupteurs pour afficher ou masquer coffres, tonneaux, pots et distributeurs sur les plans", "Ajout des coordonnées et de la hauteur sous la souris sur les plans", "Le guide des couleurs des plans utilise désormais des contours et n’apparaît que si les contours des pièces sont activés", "Correction des couloirs, carrefours et salles de récompense des chambres des épreuves qui avaient tous la couleur des salles", "Amélioration de la précision du terrain alentour sur les plans : ravins et entrées de grottes près des villages, et sol façonné par les structures (164 561 blocs sur 164 639 concordent pour 7 villages d’un seed inédit de Java 26.4)", "Amélioration de la précision du terrain autour des villages et des cités antiques en Bedrock 26.71", "Ajout de l’ombrage des pentes, de la profondeur de l’eau et du sol des grottes au terrain alentour", "Ajout d’un bouton pour copier les coordonnées en commande /tp dans la fenêtre d’information de la carte", "Amélioration du panneau de liaison au jeu et correction de boutons qui restaient visibles en Bedrock", "L’icône du fossile est désormais la même que celle du fossile du Nether", "Élargissement de la description sous le titre et de l’introduction"]],
  ["1.41.0", "2026-12-23", ["Ajout du contenu des coffres des portails en ruine en Bedrock 26.71 (350 sur 359 concordent dans l’Overworld, 55 sur 59 dans le Nether)", "Ajout de la hauteur des portails en ruine en Bedrock 26.71 (349 sur 359 concordent dans l’Overworld, les 59 dans le Nether)", "Ajout de l’obsidienne qui manque pour allumer un portail en ruine en Bedrock 26.71, aussi comme condition de speedrun (59 sur 73 concordent sur 2 graines jamais vues ; 49 sur 54 sans les 19 marqués comme approximatifs)", "Découverte de la façon dont Bedrock façonne le sol et les grottes du Nether, ajoutée au relevé de précision", "Correction : les portails en ruine de l’Overworld en Bedrock affichaient une hauteur et un nombre d’obsidiennes calculés à la façon de Java"]],
  ["1.40.0", "2026-12-23", ["Ajout des plans des vestiges de bastion en Bedrock 26.71 (les 5 731 pièces de 88 bastions issus de 2 graines concordent)", "Ajout du contenu des coffres des vestiges de bastion en Bedrock 26.71 (les 663 coffres concordent en position, et les 663 coffres vidés concordent aussi en contenu)", "Ajout des vestiges de bastion de Bedrock au guide du butin et au relevé de précision"]],
  ["1.39.0", "2026-12-23", ["Ajout des structures voisines reliées dans les plans Bedrock (cité antique, chambres des épreuves, village et mine abandonnée en 26.71 ; plans de fort dans toutes les versions), avec tous leurs coffres sur un même plan", "Correction : dans les plans Java et Bedrock, certaines structures reliées par une mine abandonnée manquaient"]],
  ["1.38.0", "2026-12-22", ["Ajout du biome des cavernes de glace (Java 26.4 et Bedrock 26.71 : carte, vue souterraine, entrées de grottes et recherche de graines)", "Correction : en Java 26.4, certains forts étaient décalés d’un tronçon ou plus (les 136 concordent avec le code de génération du serveur officiel)", "Les biomes de Java 26.4 correspondent désormais exactement au jeu (les 60 000 points de la surface, du Nether et de l’End) ; moins de structures manquent ou sont affichées à tort en limite de biome", "Les biomes souterrains de Bedrock 26.71 correspondent désormais au jeu (399 995 blocs sur 400 000 dans un monde avec une nouvelle graine). Correction : près des cavernes de glace, des épaves, monuments sous-marins et villages inexistants étaient affichés, et certains trésors enfouis manquaient"]],
  ["1.37.0", "2026-12-22", ["Ajout du contenu des coffres de village en Bedrock 26.71 (les 184 coffres de mondes réels concordent en position, et 172 des 174 au contenu calculé concordent). Pour les coffres des tronçons où une plante a été placée avant, seule la position est affichée", "Ajout des coffres de village de Bedrock au guide du butin et aux relevés de précision"]],
  ["1.36.0", "2026-12-22", ["Ajout des plans des villages Bedrock 26.71 (74 villages sur 75 et les 1 053 maisons de 3 nouvelles graines concordent). Les 14 villages abandonnés et leurs 197 maisons concordent aussi", "La cloche de l’icône des villages abandonnés passe au vert zombie", "Ajout des plans des villages Bedrock au relevé de précision", "Correction : les bâtiments et chemins en grès apparaissaient en gris sur les plans des villages du désert"]],
  ["1.35.3", "2026-12-22", ["Correction : en Java 1.18 et plus, le type, le plan et les coffres de certains villages en limite de biome différaient des vrais (4 952 sur 4 954 concordent)"]],
  ["1.35.2", "2026-12-22", ["Correction : en Java 1.18 et plus, certains temples du désert et de la jungle, manoirs des bois, ruines de piste, campements abandonnés et mines abandonnées manquaient ou s’affichaient là où il n’y en a pas (4 349 sur 4 352 concordent avec le code de génération du serveur officiel)", "Correction des limites de biomes en escalier dans le terrain autour des plans de villages Java (par pas de 4 blocs, désormais bloc par bloc)", "Correction de la page qui bougeait derrière le journal des mises à jour pendant le défilement, avec sa barre de défilement visible en clair", "Correction du texte peu lisible du journal des mises à jour en mode sombre", "Ajout à la page de précision des éléments manquants : emplacement des structures, biomes, tronçons de slime et éléments pas encore comparés"]],
  ["1.35.1", "2026-12-22", ["Correction des plans de villages de Java 26.3 et 26.4 dont les bâtiments et les coffres différaient des vrais (les 1 850 pièces de 14 villages réels concordent)", "Ajout de la maison du berger du village enneigé, qui se génère depuis Java 26.4", "Correction de la hauteur du sol, fausse à certains endroits en Java 1.18 et plus et en Bedrock", "Mise à jour des villages Java sur la page de précision"]],
  ["1.35.0", "2026-12-22", ["Contenu des coffres des Forts, Forteresses du Nether et Cités de l’End en Bedrock dans la liste des coffres et le plan (vérifié sur 871 coffres de mondes réels)", "Correction des plans des grandes Cités de l’End en Bedrock qui montraient des bâtiments inexistants, et de vaisseaux affichés à tort", "Mise à jour des explications sur les coffres Bedrock dans le guide des coffres et la page de précision"]],
  ["1.34.0", "2026-12-22", ["Contenu des Chambres des épreuves en Bedrock (coffres, tonneaux, vases et distributeurs) dans la liste des coffres, le plan et les conditions de coffres de la recherche", "Les livres des coffres de récompense des Chambres des épreuves en Bedrock affichent leur enchantement et leur niveau", "Correction de certaines Chambres des épreuves de Bedrock absentes aux limites des Abîmes"]],
  ["1.33.0", "2026-12-22", ["Contenu des coffres de la Cité antique en Bedrock (liste des coffres, plan et conditions de coffres de la recherche)", "Correction du disque manquant dans les coffres du sous-sol des Igloos en Bedrock, présent depuis la 26.70", "Dernière version de Bedrock désormais affichée comme 26.71", "Informations sur les coffres Bedrock mises à jour dans le guide du butin et la page de précision"]],
  ["1.32.1", "2026-12-22", ["Politique de confidentialité ajoutée en 6 langues (japonais, allemand, espagnol, français, portugais, russe)", "Politique de confidentialité complétée : données envoyées à Google au chargement des polices et du script publicitaire, éléments enregistrés dans le navigateur, contact par e-mail"]],
  ["1.32.0", "2026-12-22", ["Page de précision mise à jour : résultats ajoutés pour les Cités antiques (Java et Bedrock), les Chambres des épreuves, les limites des biomes et les fossiles ; points faibles : plans des villages en Java et coffres près du sculk", "Page de précision ajoutée dans 7 langues de plus"]],
  ["1.31.3", "2026-12-22", ["Historique des mises à jour : formulation unifiée, historique complet dans 7 langues de plus"]],
  ["1.31.2", "2026-12-22", ["La carte apparaît bien plus vite au zoom le plus éloigné : une image grossière remplit d’abord l’écran, puis l’image détaillée la remplace. Les cartes de l’End sont aussi plus rapides","Java : le nom du biome au survol est désormais exact au bloc près, comme la carte (près des limites, il pouvait différer de la couleur)","Corrigé : la recherche de graines d’exemple du premier écran ralentissait le chargement de la carte"]],
  ["1.31.1", "2026-12-22", ["Cités antiques en Java : pour certaines graines, la présence de la cité et ses pièces étaient fausses ; corrigé (comparé à des mondes de serveur 26.4.1 de 10 graines : 311 emplacements et 8 618 pièces concordent)","Plan de la Cité antique en Java : les coffres contenant des pommes dorées sont affichés correctement"]],
  ["1.31.0", "2026-12-22", ["Plan de la Cité antique pour Bedrock","Les limites des biomes de Bedrock incluent les mêmes irrégularités que le jeu, et les Cités antiques suivent la même règle (les 231 sites de mondes réels concordent)","Repères de coffres retirés des plans Bedrock"]],
  ["1.30.1", "2026-12-21", ["Cités antiques en Bedrock : faux repères de cités inexistantes retirés (comparé à 28 sites de mondes réels)"]],
  ["1.30.0", "2026-12-19", ["Ajout de Java 26.4 : en tête de la liste des versions, avec le butin des Cités antiques et des Igloos modifié en 26.4"]],
  ["1.29.0", "2026-12-19", ["Plan des Chambres des épreuves pour Bedrock (les 6 de mondes réels concordent)","Tous les plans ont un ombrage de hauteur et des ombres, et au zoom une grille de blocs et des contours"]],
  ["1.28.3", "2026-12-19", ["Étude de ferme à fer : image de lingot de fer ajoutée dans « Avant de commencer »"]],
  ["1.28.2", "2026-12-15", ["Étude de ferme à fer : les images se chargent de haut en bas pour que le premier écran apparaisse d’abord"]],
  ["1.28.1", "2026-12-15", ["Étude de ferme à fer et onglet Recherche en 7 langues (anglais, japonais, allemand, espagnol, français, portugais, russe)"]],
  ["1.28.0", "2026-12-15", ["Ajout de l’onglet Recherche, avec l’étude de ferme à fer Java comme premier article"]],
  ["1.27.1", "2026-12-08", ["Ajout d’une page sur la précision des prédictions, d’une présentation au premier écran et d’une adresse de contact"]],
  ["1.27.0", "2026-12-08", ["Butin des coffres de donjon en Bedrock (les 115 coffres de mondes réels concordent)"]],
  ["1.26.4", "2026-12-08", ["Le bouton de liaison au jeu est masqué pour Bedrock (le mod n’existe que pour Java)"]],
  ["1.26.3", "2026-12-08", ["En Bedrock, les coordonnées de l’Avant-poste de pillards visent le centre de la tour (jusqu’à 15 blocs d’écart avant) et celles du Temple du désert son centre (2 blocs)"]],
  ["1.26.2", "2026-12-08", ["Les coordonnées des Igloos en Bedrock visent le vrai igloo (la trappe de l’échelle) ; l’écart atteignait 13 blocs"]],
  ["1.26.1", "2026-12-08", ["Butin du sous-sol des Igloos en Bedrock (position et graine du coffre concordent pour 11 igloos de mondes réels), utilisable aussi dans les conditions de coffres de la recherche","Les igloos avec sous-sol ont leur propre icône avec une échelle"]],
  ["1.26.0", "2026-12-08", ["Conditions d’objets de coffre dans la recherche Bedrock (diamants, pommes dorées, livres enchantés, modèles de garniture d’armure, etc.) via les Trésors enfouis, Temples du désert et Avant-postes de pillards"]],
  ["1.25.1", "2026-12-08", ["Coffres des Avant-postes de pillards en Bedrock : le type de corne de chèvre est aussi calculé, identique à l’emplacement près aux coffres ouverts dans des mondes réels"]],
  ["1.25.0", "2026-12-08", ["Butin des coffres en Bedrock : Trésors enfouis, Temples du désert et Avant-postes de pillards (dernière version ; conforme aux coffres ouverts dans des mondes réels)"]],
  ["1.24.0", "2026-12-08", ["Hauteur (Y) des Forts en Java : générateur de poissons d’argent, cadre du portail de l’End et salle du portail (exacte pour 3 forts de mondes réels)"]],
  ["1.23.4", "2026-12-07", ["Liaison au jeu : si vous choisissez une dimension où vous n’êtes pas, la carte y reste (elle vous suit à nouveau si vous choisissez la vôtre ou changez de dimension en jeu)"]],
  ["1.23.3", "2026-12-07", ["Liaison au jeu : la liste « Structures près du point d’apparition » était recalculée 20 fois par seconde pendant le suivi ; corrigé (cela retardait parfois votre position et la carte)"]],
  ["1.23.2", "2026-12-07", ["Suivi : déplacer ou zoomer la carte le met en pause, et après 4 secondes sans toucher, elle revient en douceur à votre position (comme un GPS)","Saccades corrigées quand on touchait la carte pendant le suivi"]],
  ["1.23.1", "2026-12-07", ["Après un rechargement, la dimension affichée (Nether ou End) est dessinée tout de suite, sans passer par la Surface","Si vous rechargez avec la liaison active, elle se reconnecte toute seule"]],
  ["1.23.0", "2026-12-07", ["Liaison au jeu : votre trajet reste tracé (mémorisé par graine et dimension, effaçable) et un bouton enregistre votre position (en note que vous pouvez renommer aussitôt)"]],
  ["1.22.2", "2026-12-07", ["Liaison au jeu : rotations saccadées corrigées (le mouvement entre deux positions est dessiné à vitesse constante)"]],
  ["1.22.1", "2026-12-07", ["Liaison au jeu : la position est reçue 20 fois par seconde, comme les ticks du jeu, et dessinée de façon fluide à la fréquence de l’écran"]],
  ["1.22.0", "2026-12-07", ["Liaison au jeu (Java 26.3, mod Fabric) : affiche en direct position, orientation et dimension, vous suit, change de carte dans le Nether ou l’End et ouvre directement la graine d’un monde solo"]],
  ["1.21.12", "2026-12-05", ["Mobile : toucher un endroit où les icônes sont serrées ouvre la liste des structures proches"]],
  ["1.21.11", "2026-12-05", ["Géodes d’améthyste en Bedrock : retrait des endroits situés dans de grandes grottes où rien n’apparaît (2 mondes réels : 3 vraies perdues sur 1270, 98 fausses écartées sur 266 ; part de vraies 83% → 88%)","Villages abandonnés reconnus en Bedrock (les 58 villages de mondes réels concordent, dont 19 abandonnés), aussi dans les icônes et la recherche","Forts en Bedrock : coordonnées de la salle du portail avec la hauteur, et centre du portail de l’End dans la fenêtre du générateur de poissons d’argent (exact au bloc près pour 2 forts de mondes réels)"]],
  ["1.21.10", "2026-12-05", ["Favoris (★ lieux enregistrés) : un clic gauche sur une ligne vous y emmène et ouvre une petite fenêtre pour le renommer (comme un clic sur la note de la carte)","Les notes de la carte affichent une main et un contour blanc au survol, jaune une fois ouvertes. Boutons modifier et supprimer revus"]],
  ["1.21.9", "2026-12-05", ["Nouveau groupe « Donjons et générateurs » : donjons à zombies, squelettes et araignées, générateurs d’araignées venimeuses, de poissons d’argent et de blazes, activables un par un","Version coréenne : noms des portails, Chambres des épreuves, Monument et Ruines sous-marins, trésors, Temple de la jungle, Cabane de sorcière, campements, Fort, générateurs et navires de l’End alignés sur les noms coréens officiels","Version coréenne : nouvelle comparaison avec les noms officiels de la dernière version Java (26.3) ; barreaux de fer, pots décorés, hautes et moyennes terres de l’End, biomes, objets, enchantements et effets mis à jour"]],
  ["1.21.8", "2026-12-05", ["La fenêtre du générateur de poissons d’argent en Java indique le centre du portail de l’End (coordonnées du générateur confirmées dans 3 forts de mondes réels)","Repère des coffres du plan : « Pillé » devient « Ouvert »","L’icône dont la fenêtre est ouverte reste agrandie, comme au survol, avec un contour jaune","Fenêtre d’info : déplaçable par sa barre de titre, la position est mémorisée (double-clic pour réinitialiser). Par défaut, un peu à l’écart de l’icône, du côté le plus large","Coordonnées de la fenêtre sur une ligne (X · Y · Z), un clic les copie","Fenêtre d’info : Visité, Plan et Coffres sur une même ligne en trois parts égales (Visité est aussi un bouton), contenu des coffres repliable","Fenêtre d’info : précision et notes de vérification derrière le ? de la barre de titre (survol sur ordinateur, toucher sur téléphone)","La fenêtre d’info est blanche en mode clair et noire en mode sombre","Fenêtre d’info : Visité, Plan et Coffres en trois cases d’un même cadre, coordonnées du Nether juste sous la note de Y","Champs et listes déroulantes d’un même style sur tout le site (y compris le nom d’enregistrement)","Contenu des coffres : noms des objets rares en jaune, bleu clair et rose comme dans le jeu (jaune et bleu un peu plus foncés en mode clair)","La fenêtre d’info s’ouvre en haut à gauche de la carte et reste ouverte pendant le zoom ou le déplacement (cliquer dans le vide la ferme)","Fenêtre du Fort en Java : coordonnées du fort et de la salle du portail (2 blocs derrière la marche la plus basse, sur la ligne portail, générateur et escalier, au sol sans lave) ; un clic les copie","Curseur de taille des icônes placé sous son libellé (il ne bouge plus selon le texte), trait vertical de la valeur par défaut retiré","Barres de défilement fines et arrondies sur tout le site, aux couleurs du mode clair ou sombre"]],
  ["1.21.7", "2026-12-05", ["Ajout des versions française et japonaise (/fr/ /ja/), pages d’aide comprises"]],
  ["1.21.6", "2026-12-05", ["Aller à : champs X et Z et bouton réunis, à la couleur de la dimension (flèches numériques retirées)","Corrigé : la hauteur des épaves s’affichait « Y undefined » (deux lignes de texte Bedrock étaient mal placées)","Ajout de la version anglaise : seedjido.com/en/ (environ 1 180 textes traduits ; biomes, objets et enchantements avec les noms anglais officiels), bouton de langue en haut à droite, pages d’aide et de confidentialité en anglais","Ajout du portugais du Brésil, de l’espagnol, du russe et de l’allemand (/pt/ /es/ /ru/ /de/), via le menu des langues en haut à droite. Biomes et objets portent les noms officiels de chaque langue"]],
  ["1.21.5", "2026-12-05", ["Contenu des coffres : couleur selon la rareté (peu commun jaune, rare bleu clair, épique rose ; un cran de plus si enchanté)","Réglages par défaut : seuls le point d’apparition de la Surface et l’île centrale de l’End sont affichés, structures proches repliées. Recherche : conditions de structures repliées, rayon 500, 10 graines, point d’apparition, aléatoire","Ordre de la recherche : petits nombres croissants, décroissants (négatifs), ou grands nombres décroissants","Carte : clic droit pour une punaise, clic gauche pour déplacer la carte ou ouvrir les infos des structures et notes (renommer ou supprimer depuis la note)","Icônes de village colorées par type (plaines, désert, savane, taïga, neige), cloche moussue et fêlée pour les villages abandonnés, bûches à la couleur du biome pour les campements abandonnés","Taille des icônes : repère et libellé à la valeur par défaut (24px), bouton « Réinitialiser » après modification","Grottes souterraines en 3D : détail de 4 à 2 blocs, plus précises grâce au calcul au bloc (mines et aquifères compris)","La 3D et la carte/relief partagent le même centre (bouger en 3D déplace la carte ; aller à des coordonnées ou à une structure proche déplace la 3D)","Plan : les grands coffres sont des gélules dans leur vrai sens (ovales étirés corrigés)","Plan : case « Pillé » pour chaque coffre (coche verte sur le plan, nombre à côté du titre)","Géodes d’améthyste en Java : retrait de celles que grottes, eau ou lave empêchent d’apparaître (environ 11% n’existaient pas ; 157 sur 158 concordent dans des mondes réels), hauteur affichée","Résultats : Copier, Carte et Enregistrer tout à gauche, tri par plus petite graine (ou par proximité), et à la fin la première graine est choisie et le tableau remonte","Le bouton Carte des résultats ouvre toujours la Surface, en carte ou en relief","Lien « Ouvrir dans Chunkbase » retiré","Pages d’aide (coffres, carte, recherche, présentation) mises à jour : coffres de Villages, Cités antiques et Chambres des épreuves, plans et cases Pillé, punaises et notes, Bedrock, etc.","Icône de village abandonné : toile d’araignée en bas à droite (au lieu des fissures)"]],
  ["1.21.4", "2026-12-01", ["Portée et méthode de recherche en trois groupes : portée, origine des distances, choix des graines (centre et nombre de départ affichés seulement si besoin)","Recherche rapide et carte graphique deviennent des interrupteurs","L’icône de tronçon de slime est carrée (16×16)","Forme et bois des Épaves en Bedrock (bois identique pour 2 épaves du monde de graine 48)","Taille, forme et enfouissement des Portails en ruine en Bedrock (taille et enfouissement identiques pour 4 du monde de graine 48)","Ajout des puits du désert et des fossiles de surface (désert, marais, marais à mangrove ; les profonds ont des diamants). Java : 63 fossiles sur 65 concordent dans le monde de graine 223. Bedrock : 95 fossiles sur 96 et les 5 puits dans le monde de graine 48"]],
  ["1.21.3", "2026-12-01", ["Quand le curseur quitte la carte, seules la version et la graine s’affichent","Flèches haut et bas retirées des champs de coordonnées","Aller à : les 6 dernières coordonnées sont mémorisées (un clic y va, la dernière est déjà saisie)","Infos de graine et d’apparition retirées sous les coordonnées"]],
  ["1.21.2", "2026-11-30", ["Boutons de dimension : ruban adhésif pastel au lieu de points de couleur, recollé avec une animation au changement","Le point rouge à l’endroit cliqué devient une punaise (avec une petite chute)","Les lieux enregistrés sont des notes punaisées (couleur et inclinaison selon le nom)","Couleurs par dimension : rubans de couleur et de vue dans des teintes qui laissent les icônes lisibles (bleu ciel, or, violet foncé), filtres et barres en teintes secondaires (bleu ciel, turquoise, vert), champs dans la teinte principale","Si la barre d’outils rétrécit, textes et icônes diminuent d’abord pour garder une ligne ; si elle est large, les boutons de dimension grandissent","Les icônes de couleur montrent les couleurs de carte et réelles des biomes de chaque dimension"]],
  ["1.21.1", "2026-11-30", ["Boutons de dimension, couleur et vue en gélules coulissantes (celle de dimension prend sa couleur, avec des icônes)","Sur écran étroit, deux lignes au maximum au lieu de trois"]],
  ["1.21.0", "2026-11-30", ["Version, origine des distances et choix des graines avec des listes propres au site (groupes Java et Bedrock, utilisables au clavier)","Le bouton aléatoire est un dé dans le champ de graine","Si la graine dépasse le champ, le texte rétrécit pour tout montrer"]],
  ["1.20.8", "2026-11-30", ["Le cristal de l’End de l’icône de pilier d’obsidienne a un cœur rose et un verre rose clair, comme dans le jeu"]],
  ["1.20.7", "2026-11-30", ["Icône de pilier d’obsidienne : pilier et barreaux rétrécis de 1 pixel pour les centrer sur le cristal de l’End, avec un pixel d’écart"]],
  ["1.20.5", "2026-11-30", ["Ombrage du relief : à fort zoom, le dégradé ne casse plus à chaque case mais suit une courbe douce (Surface, End)"]],
  ["1.20.4", "2026-11-30", ["Dans le Nether, relief et 3D sont masqués, faute de calcul de hauteur","Dans l’End, la 3D est masquée, le relief (ombrage des îles) est la vue par défaut, et la carte montre les îles d’une seule couleur"]],
  ["1.20.3", "2026-11-30", ["Dans l’End, les bords des îles sont dessinés case par case au zoom, et les niveaux doublent en douceur (encore plus rapide de près)"]],
  ["1.20.2", "2026-11-30", ["En dézoomant, la qualité ne chute plus d’un coup par 4 mais par étapes de 2 (Surface et Nether, 1.18 et plus)"]],
  ["1.20.1", "2026-11-30", ["Relief 3D 4 fois plus étendu (environ 1 800 blocs de côté) pour une attente semblable, le calcul étant partagé"]],
  ["1.20.0", "2026-11-30", ["À fort zoom (1 pixel vaut 1 bloc ou moins), les biomes sont dessinés au bloc et les limites sont aussi fines qu’en jeu (Surface, Nether)"]],
  ["1.19.6", "2026-11-30", ["Le champ de graine est masqué dans la recherche (la version reste, car elle sert à chercher)"]],
  ["1.19.5", "2026-11-30", ["Changement de titre : la couleur foncée glisse vers l’autre titre et l’écran arrive par le côté","Description d’une ligne ajoutée aussi à la recherche de graines"]],
  ["1.19.4", "2026-11-30", ["Nouvel en-tête : le titre est lui-même le bouton. Cliquez sur le nom pâle de la recherche, à côté du titre en gras, pour changer. Dessous, la graine à gauche et la version à droite"]],
  ["1.19.2", "2026-11-30", ["Aide ? : au survol sur ordinateur, au toucher sur téléphone. Corrigé : textes coupés au bord de l’écran ou qui poussaient les champs voisins"]],
  ["1.19.1", "2026-11-30", ["Le point rouge reste quand vous fermez la fenêtre en cliquant sur la carte (il bouge ou disparaît si vous cliquez ailleurs ou changez de graine ou de dimension)"]],
  ["1.19.0", "2026-11-30", ["Nouvelle disposition : carte au centre, structures et biomes à gauche (repliables), graine, dimension et vue au-dessus, coordonnées et favoris sur une ligne dessous","Les explications apparaissent en cliquant sur le ? rond, pour moins défiler","Recherche aussi : conditions à gauche, portée et méthode en haut, résultats et aperçu au centre"]],
  ["1.18.3", "2026-11-30", ["Recherche par carte graphique revue : un groupe de travail calcule ensemble une graine (tables de bruit partagées, mémoire économisée), nettement plus rapide avec un grand rayon","Lots de la carte graphique courts (environ 50 ms) avec de petites pauses, pour que l’ordinateur ne saccade pas"]],
  ["1.18.2", "2026-11-30", ["La carte graphique est préparée dès l’ouverture de la page : la recherche démarre aussitôt","Recherche par carte graphique : les valeurs climatiques sont lues une à une et les points sans espoir écartés aussitôt (en recherche rapide)","La ligne d’état indique la taille et la durée des lots pendant la recherche"]],
  ["1.18.1", "2026-11-30", ["Recherche par carte graphique plus rapide : travail en deux étapes pour qu’elle n’attende jamais, et endroits sans espoir ignorés pour trouver l’apparition","Calcul du point d’apparition 3 à 4 fois plus rapide, donc aussi les recherches CPU qui en partent (mêmes résultats)"]],
  ["1.18.0", "2026-11-30", ["Recherche de graines par carte graphique (bêta) : elle examine d’abord apparition, climat et biomes, et le CPU ne vérifie que les graines retenues. Recherche par biome bien plus rapide (1.18 et plus, Java et Bedrock)","Sans carte graphique utilisable, l’ancienne méthode prend le relais"]],
  ["1.17.3", "2026-11-30", ["Corrigé : en Bedrock, « depuis le point d’apparition » cherchait depuis 0, 0 et non depuis le vrai point"]],
  ["1.17.2", "2026-11-30", ["Corrigé : après une longue visite de la carte, les tuiles grossières pouvaient être effacées et recalculées sans fin (ce qui ralentissait recherche et carte)"]],
  ["1.17.1", "2026-11-30", ["Pendant une recherche, le calcul de la carte est suspendu (ou va tuile par tuile si vous la regardez) : la recherche redevient rapide","Recherche rapide : le test climatique, peu coûteux, passe avant celui des structures, d’où un gain avec des conditions de structures"]],
  ["1.17.0", "2026-11-30", ["Vitesse : les 128 Forts de Java sont calculés une seule fois au lieu de chaque tuile (structures de la Surface bien plus rapides)","Donjons et lacs de lave 1,5 fois plus rapides en Java et 3 fois en Bedrock grâce à l’ordre des tests (mêmes résultats)","Île centrale de l’End et liaisons de portails 7 fois plus rapides en Bedrock","Fichier du moteur 18% plus petit et préparé pendant le téléchargement : premier chargement plus rapide"]],
  ["1.16.0", "2026-11-29", ["Géodes d’améthyste en Bedrock (les 1431 de mondes réels trouvées ; environ 84% des affichées sont vraies), avec la hauteur","Petites passerelles extérieures de l’End en Bedrock (croissance des arbres de chorus comprise ; position et hauteur exactes pour 16 vraies)","Conditions de géodes et de passerelles de l’End aussi dans la recherche Bedrock"]],
  ["1.15.1", "2026-11-29", ["Menu « Vérifier avec les fichiers du monde » masqué (Java et Bedrock)","Recherche Bedrock : condition « Fort à moins de N blocs du point d’apparition » disponible"]],
  ["1.15.0", "2026-11-29", ["Types de village en Bedrock (la taïga enneigée donne des villages de taïga ; les 28 réels concordent), sous-sols d’Igloo (les 11 concordent) et types de bastion (26 sur 27) : fenêtres, icônes et recherche comme en Java","Corrigé : la recherche Bedrock filtrait les types de village avec le calcul Java ; condition « village abandonné » masquée en Bedrock"]],
  ["1.14.1", "2026-11-29", ["Fenêtres Bedrock avec les mêmes détails que Java (taille et navire de la Cité de l’End, portails du dragon, créatures et ouvertures des donjons, longueur des ravins, entrées de grotte, piliers de l’End), précision propre à Bedrock","Navires de l’End en Bedrock placés sur la cité comme en Java, position du navire dans la fenêtre (plans erronés corrigés)","En Bedrock, types de village, sous-sols d’igloo, types d’épave, formes de portail en ruine et types de bastion masqués : ils venaient du seul calcul Java et pouvaient être faux"]],
  ["1.14.0", "2026-11-29", ["Plan : noms des salles activables ou non","Les plans Java et Bedrock partagent la même table de noms de salles (« Navire de l’End » affiché aussi)"]],
  ["1.13.3", "2026-11-29", ["Plan : la taille du nom suit celle de la salle (jamais plus grand, masqué s’il est trop petit)"]],
  ["1.13.2", "2026-11-29", ["Plan : le zoom à deux doigts se centre entre eux, et la vue ne saute plus si on lève un doigt en premier","Plan : « Blaze » et « Portail de l’End » dessinés au-dessus avec un contour, pour ne pas être cachés"]],
  ["1.13.1", "2026-11-29", ["Corrigé : le site se figeait quelques secondes à la première ouverture d’une graine (île centrale de l’End calculée à part)","Chargement de la carte : une image grossière couvre d’abord tout l’écran, puis les tuiles détaillées arrivent depuis le centre","Ombrage du relief 4 fois moins coûteux et couleurs préparées d’avance : la carte charge plus vite"]],
  ["1.13.0", "2026-11-29", ["Plans Bedrock : Forts, Forteresses du Nether et Cités de l’End (pièces selon Bedrock ; salle du portail et salles à blazes conformes aux mondes réels)","Mobile : corrigé, un point restait sur la carte après un zoom à deux doigts"]],
  ["1.12.0", "2026-11-29", ["Lacs de lave en Bedrock (souterrains et en surface ; les 26 réels concordent)","Point d’apparition en Bedrock (exact dans les 5 mondes)","Donjons en Bedrock : lacs de lave et salles pris en compte pour tester le donjon suivant"]],
  ["1.11.0", "2026-11-29", ["Navires des Cités de l’End en Bedrock (les 18 réels trouvés), hauteur des cités calculée comme Bedrock","Ravins en Bedrock (88% des points du tracé sont réellement vides)","Villages Bedrock avec le test de biome de Bedrock (moins de faux villages)","Manoirs des bois confirmés sur 2 sites de mondes réels"]],
  ["1.10.0", "2026-11-29", ["Temples, manoirs, avant-postes, ruines sous-marines et portails en ruine de Bedrock utilisent aussi le test de biome de Bedrock (moins de faux emplacements)","Donjons en Bedrock : lacs de lave antérieurs et couloirs de mine pris en compte, vrais donjons trouvés 70% → 82% (94% des affichés sont vrais)","Générateurs d’araignées venimeuses en Bedrock : nombre de candidats du même couloir affiché, eau et lave testées par tronçon","Générateurs, donjons et structures vérifiés aussi dans les anciennes versions Bedrock (1.19 à 1.21.4x ; en 1.18, seule la hauteur du générateur d’araignées venimeuses est inconnue)"]],
  ["1.9.0", "2026-11-29", ["Grottes creusées et ravins en Bedrock : vides souterrains conformes à 98% aux mondes réels (83% avant)","Plus de donjons trouvés en Bedrock : 31% → 70% des vrais","Entrées de grotte en Bedrock : grottes creusées et ravins compris","Forts en Bedrock (3 sous des villages et d’autres sur une grille de 3200 blocs ; 105 sur 106 concordent avec Chunkbase)","Générateurs en Bedrock : blazes (les 40 réels concordent), poissons d’argent de la salle du portail, araignées venimeuses (95% des vrais à 2 blocs près)","Hauteur des Forteresses du Nether calculée comme Bedrock","Trésors enfouis, Monuments sous-marins et Épaves en Bedrock avec le test de biome de Bedrock : presque tous les faux emplacements écartés"]],
  ["1.8.0", "2026-11-29", ["Cités de l’End en Bedrock : condition de hauteur du sol ajoutée (2 mondes de l’End : les 28 réelles concordent, les 30 fausses écartées)","Épaves et Monuments sous-marins en Bedrock : la plupart des faux emplacements écartés (rien au-dessus des biomes de grotte, et l’épave exige l’océan tout autour)","Entrées de grotte en Bedrock"]],
  ["1.7.0", "2026-11-29", ["Donjons en Bedrock (environ 9 affichés sur 10 existent ; ceux qui touchent une grotte, seulement en partie pour l’instant)","Île centrale de l’End (piliers) en Bedrock"]],
  ["1.6.0", "2026-11-29", ["Ajout d’anciennes versions Bedrock : 1.21.0 à 1.21.4x, 1.20.x, 1.19.x, 1.18.x (vérifiées avec des mondes du serveur Bedrock officiel)","Structures selon la version Bedrock (1.18 sans Cités antiques, 1.19 sans Ruines de piste, 1.20 sans Chambres des épreuves, jusqu’à 1.21.4x sans Campements abandonnés)"]],
  ["1.5.1", "2026-11-29", ["Passerelles extérieures plus précises en Bedrock : 10 sur 11 à moins de 10 blocs dans des mondes réels, hauteur exacte"]],
  ["1.5.0", "2026-11-29", ["End de Bedrock : petites îles flottantes (position et hauteur conformes sur 615 sites)","Affiche les passerelles extérieures reliées aux portails du dragon en Bedrock (approximatif, jusqu’à environ 40 blocs)","La hauteur du relief de l’End en Bedrock sert aussi à trouver les passerelles"]],
  ["1.4.0", "2026-11-29", ["Bedrock Edition (dernière version, 1.26.65) : emplacements comparés à plusieurs vrais mondes Bedrock","Biomes du Nether en Bedrock (formule différente de Java ; 99,5% de concordance dans des mondes de 2 graines) et conditions des Vestiges de bastion","End de Bedrock : forme et hauteur des îles extérieures, ordre de hauteur des piliers d’obsidienne, ordre des portails du dragon, conditions des Cités de l’End","Conditions des Trésors enfouis, Villages, Avant-postes, temples et Manoirs en Bedrock, Campements abandonnés affichés","Tronçons de slime en Bedrock"]],
  ["1.3.0", "2026-11-28", ["Choix de la version Java : 26.3, 1.21.11, 1.21.1, 1.20.x, 1.18.2, 1.16.1, 1.12.2, 1.8.9 (ce qui n’existe pas dans une version est masqué)","Conditions de speedrun : distance du Fort, de la Forteresse du Nether et du Bastion, total d’objets de coffre","Portails en ruine : ajout du nombre d’obsidiennes manquantes pour l’allumage (obsidienne pleureuse comprise ; vérifié en 1.16.1 et 26.3)","La recherche d’objets inclut les coffres de Villages, Cités antiques et Chambres des épreuves (Villages en 1.16.1)","Butin des Villages et Bastions en 1.16.1 (vérifié dans des mondes réels)","Recherche : portée et nombre réglables, réglages mémorisés, graines enregistrées, aperçu avec zoom, déplacement et liste de biomes","Mémorise la dernière graine, utilise les noms coréens officiels du jeu, zoom à deux doigts en 3D sur mobile","Affiche l’édition et la version quand la souris quitte la carte, contour blanc à l’approche d’une icône","Corrections : coupe des grottes des anciennes versions, hauteur des mines, relief calculé avec la graine précédente, etc."]],
  ["1.2.0", "2026-11-26", ["Plus de plans : Forts, Vestiges de bastion, Cités de l’End, Forteresses du Nether (avec verrues du Nether) et Mines abandonnées","Cliquez sur une pièce du plan pour ses détails ; les coffres superposés se choisissent dans une petite fenêtre","Les bastions sont coupés à la hauteur où coffres et lave se voient le mieux selon leur type (vue entière)","Les structures rares passent au-dessus sur la carte, et rechargement de la carte sur grand écran corrigé"]],
  ["1.1.0", "2026-11-25", ["Plans de structures : Cités antiques, Chambres des épreuves et Villages vus du dessus, avec les coffres","Cliquez sur un coffre pour voir ses objets (Cités antiques, Chambres des épreuves, Villages ; vérifié dans des mondes réels)","Relief alentour : montre aussi le sol creusé et comblé autour de la structure","Structures superposées ou reliées visibles ensemble, meilleure précision (coffres d’Épave, de Temple de la jungle, etc.)"]],
  ["1.0.0", "2026-11-24", ["Première version de la Carte des graines : carte des biomes et structures, recherche de graines, relief 3D","Pages de présentation, d’aide et de confidentialité, logo"]],
];
function openClog() {
  $("siteVer").textContent = "v" + SITE_VER;
  $("clogBody").innerHTML = CHANGELOG.map(([v, d, items]) => `<h4>v${v}<span>${d}</span></h4><ul>${items.map(t => `<li>${t}</li>`).join("")}</ul>`).join("");
  const dl = $("clog"), de = document.documentElement, sb = innerWidth - de.clientWidth;   // 창이 열린 동안 뒤 페이지는 움직이지 않게 하고, 스크롤바 자리만큼 띄워 화면이 옆으로 밀리지 않게 함
  de.classList.add("modalopen"); if (sb > 0) de.style.paddingRight = sb + "px";
  if (dl.showModal) dl.showModal(); else dl.setAttribute("open", ""); dl.scrollTop = 0;
}
document.querySelector(".vercorner").textContent = "v" + SITE_VER;
/* 언어 메뉴: 바깥을 누르거나 Esc면 닫기 */
document.addEventListener("click", e => { const d = document.querySelector(".langdd"); if (d && d.open && !d.contains(e.target)) d.open = false; });
document.addEventListener("keydown", e => { const d = document.querySelector(".langdd"); if (e.key === "Escape" && d && d.open) d.open = false; });
document.addEventListener("click", e => { const t = e.target.closest("[data-clog]"); if (t) { e.preventDefault(); openClog(); } });
$("clog").querySelector(".clx").onclick = () => $("clog").close();
$("clog").addEventListener("click", e => { if (e.target === $("clog")) $("clog").close(); });
$("clog").addEventListener("close", () => { document.documentElement.classList.remove("modalopen"); document.documentElement.style.paddingRight = ""; });
// ---------- 버전 선택 ----------
// 구조물·기능이 처음 나온 버전 (cubiomes 버전 번호: 11=1.8, 12=1.9, 14=1.11, 16=1.13, 17=1.14, 19=1.16.1, 21=1.17, 22=1.18, 23=1.19, 25=1.20, 26=1.21, 35=26.3)
var MCV = 35, MCV_IDX = VER_DEFAULT, ED = 0;   // MCV: 계산 엔진의 버전 번호, MCV_IDX: 고른 버전의 id (VERS)
// 베드락: 바이옴·지형은 자바와 같고 구조물 자리만 베드락 방식. 아직 못 맞춘 것은 숨김
function verOK(st) { return can("show", st); }
function terrainOK() { return can("etc", "terrain"); }
const VER_WORD = {"j": "Java", "b": "Bedrock", "latest": " (dernière)", "run": " (speedrun)", "bl": "Édition Bedrock ", "jl": "Édition Java "};   // 버전 이름에 붙는 말
const verOptText = V => VER_WORD[V.ed] + " " + V.n + (V.tag ? VER_WORD[V.tag] : "");
$("mcVer").innerHTML = ["j", "b"].map(e => `<optgroup label="${VER_WORD[e]}">` + VERS.filter(V => V.ed === e).map(V => `<option value="${V.id}">${verOptText(V)}</option>`).join("") + "</optgroup>").join("");
async function setVersion(idx, reopen) {
  await ready; if (running && idx !== VER.id) stop();   // 찾던 버전과 화면의 버전이 달라지지 않게
  VER = VERS.find(V => V.id === idx) || VERS.find(V => V.id === VER_DEFAULT); MCV_IDX = VER.id; ED = VER.ed === "b" ? 1 : 0; J264 = !!VER.l264; MCV = mainEx.mc_const(VER.mc); BED_LOOT = bedTables();
  if (J264) l264Ready().catch(() => {});
  try { localStorage.setItem("mcVer", MCV_IDX); } catch (e) {}
  $("mcVer").value = MCV_IDX; $("verText").textContent = ED ? VER_WORD.bl + VER.n + (VER.tag ? VER_WORD[VER.tag] : "") : VER_WORD.jl + VER.n;
  mainEx.set_mcv(MCV); mainEx.set_ed(ED); if (hoverEx) { hoverEx.set_mcv(MCV); hoverEx.set_ed(ED); }
  if (typeof slimeCache !== "undefined") slimeCache.clear();
  GEO_J = null; for (const w of mapWorkers) { w.postMessage({ type: "mcv", v: MCV, ed: ED }); geoSend(w); }
  if (typeof linkEdUI === "function") linkEdUI();
  // 1.18 전에는 지형(높이·동굴·3D)을 계산하지 않음
  const tok = terrainOK();
  if (!tok && viewMode !== "flat" && mapState.dim === 0) setViewMode("flat");
  applyDimView();
  $("caveBox").hidden = !tok;   // 동굴 단면은 1.18 이후 지형 계산만 있음
  if (!tok && mapState.cave) { $("caveOn").checked = false; mapState.cave = false; if (typeof dropQueue === "function") dropQueue(); scheduleDraw(); }
  for (const st of [...mapState.show]) if (!verOK(st)) mapState.show.delete(st);
  selS = selS.filter(verOK);
  selected = selected.filter(id => !(id >= 0 && id < 256) || mainEx.biome_ok(id));
  if (typeof renderChips === "function") renderChips();
  if (typeof srSync === "function" && $("srBox")) srSync();
  if (typeof renderMapChips === "function") renderMapChips();
  if (reopen && mapState.loaded) openMapSeed($("mapSeed").value);
}
$("mcVer").addEventListener("change", e => setVersion(+e.target.value, true));
/* ---------------- 사이트 드롭다운: select를 숨기고 같은 값을 보여주는 버튼 + 목록 ---------------- */
// 원래 select는 그대로 남겨서 .value / change 이벤트를 쓰는 코드가 바뀌지 않음
function fancySelect(sel) {
  const vd = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  const wrap = document.createElement("div"); wrap.className = "dd";
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "dd-btn";
  btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
  const lab = sel.getAttribute("aria-label") || (sel.id && document.querySelector(`label[for="${sel.id}"]`)?.textContent) || "";
  if (lab) btn.setAttribute("aria-label", lab);
  btn.innerHTML = '<span class="dd-val"></span><svg class="dd-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const list = document.createElement("div"); list.className = "dd-list"; list.setAttribute("role", "listbox"); list.hidden = true;
  if (lab) list.setAttribute("aria-label", lab);
  const opts = [];
  const addOpt = (o, grp) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "dd-opt"; b.setAttribute("role", "option"); b.tabIndex = -1; b.dataset.v = o.value;
    let txt = o.textContent; if (grp && txt.startsWith(grp + " ")) txt = txt.slice(grp.length + 1);   // 묶음 이름(자바/베드락)은 목록에서 빼고 표시
    const m = /^(.*?)\s*\((.+)\)$/.exec(txt);   // "1.16.1 (스피드런)" → 오른쪽에 흐리게
    b.innerHTML = '<svg class="dd-ck" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M3 7.5 6 10.5 11.5 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const s1 = document.createElement("span"); s1.textContent = m ? m[1] : txt; b.appendChild(s1);
    if (m) { const s2 = document.createElement("span"); s2.className = "dd-sub"; s2.textContent = m[2]; b.appendChild(s2); }
    b.addEventListener("click", () => pick(o.value)); list.appendChild(b); opts.push(b);
  };
  for (const ch of sel.children) {
    if (ch.tagName === "OPTGROUP") { const h = document.createElement("div"); h.className = "dd-grp"; h.textContent = ch.label; list.appendChild(h); for (const o of ch.children) addOpt(o, ch.label); }
    else addOpt(ch, "");
  }
  sel.parentNode.insertBefore(wrap, sel); wrap.append(btn, list, sel); sel.classList.add("dd-native");
  function sync() {
    const v = vd.get.call(sel); const o = sel.selectedOptions[0];
    wrap.querySelector(".dd-val").textContent = o ? o.textContent : "";
    for (const b of opts) b.setAttribute("aria-selected", b.dataset.v === v ? "true" : "false");
  }
  // 코드에서 sel.value = … 로 바꿔도 버튼 글자가 따라오게
  Object.defineProperty(sel, "value", { configurable: true, get() { return vd.get.call(this); }, set(v) { vd.set.call(this, v); sync(); } });
  function pick(v) { close(true); if (vd.get.call(sel) === v) return; vd.set.call(sel, v); sync(); sel.dispatchEvent(new Event("change", { bubbles: true })); }
  function open() {
    if (!list.hidden) return; document.querySelectorAll(".dd.open").forEach(d => d !== wrap && d._close && d._close());
    list.hidden = false; wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom, need = Math.min(360, list.scrollHeight + 8);
    list.classList.toggle("up", below < need && r.top > below);
    const cur = opts.find(b => b.getAttribute("aria-selected") === "true") || opts[0];
    cur.focus({ preventScroll: true }); cur.scrollIntoView({ block: "nearest" });
  }
  function close(focus) { if (list.hidden) return; list.hidden = true; wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus({ preventScroll: true }); }
  wrap._close = () => close(false);
  btn.addEventListener("click", () => list.hidden ? open() : close(true));
  btn.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } });
  list.addEventListener("keydown", e => {
    const i = opts.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const j = Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))); opts[j].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); opts[e.key === "Home" ? 0 : opts.length - 1].focus(); }
    else if (e.key === "Escape") { e.preventDefault(); close(true); }
    else if (e.key === "Tab") close(false);
  });
  document.addEventListener("pointerdown", e => { if (!wrap.contains(e.target)) close(false); });
  sync(); return wrap;
}
["mcVer", "center", "mode", "resSort", "resView"].forEach(id => fancySelect($(id)));
/* 알약 버튼: 눌린 칸 뒤로 바탕이 미끄러져 감 (aria-pressed·숨김이 바뀌면 자동으로 따라감) */
function pillSeg(seg) {
  const th = document.createElement("span"); th.className = "thumb"; seg.prepend(th);
  const place = () => {
    const b = [...seg.querySelectorAll("button")].find(x => x.getAttribute("aria-pressed") === "true" && !x.hidden);
    if (!b || !b.offsetWidth) { th.style.opacity = "0"; return; }
    th.style.opacity = ""; th.style.width = b.offsetWidth + "px"; th.style.transform = `translateX(${b.offsetLeft}px)`;
    if (b.dataset.dim !== undefined && seg.dataset.sel !== b.dataset.dim) {   // 차원: 미끄러지지 않고 그 자리에 크레파스로 새로 칠함
      const first = seg.dataset.sel === undefined; seg.dataset.sel = b.dataset.dim;
      if (!first) { seg.classList.add("noanim"); th.classList.remove("draw"); void th.offsetWidth; th.classList.add("draw"); requestAnimationFrame(() => seg.classList.remove("noanim")); }
    }
  };
  seg.classList.add("noanim"); place(); requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.remove("noanim")));
  new MutationObserver(place).observe(seg, { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "hidden"] });
  let rw = -1; new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w === rw) return; rw = w; seg.classList.add("noanim"); place(); requestAnimationFrame(() => seg.classList.remove("noanim")); }).observe(seg);
  document.fonts && document.fonts.ready.then(place);
}
document.querySelectorAll(".seg.pill").forEach(pillSeg);
/* 도구줄 단계 고르기: 넓은 단계부터 넣어 보고 넘치지 않는 첫 단계. 도구줄 폭이 바뀔 때(또는 차원 바뀔 때)만 다시 봄 */
function fitToolbar() {
  const m = document.querySelector(".mtool"), row = m && m.querySelector(".mtrow"); if (!row || !row.clientWidth) return;
  m.classList.add("measuring");   /* 재는 동안은 차원 버튼을 늘리지 않음 (늘어나면 항상 꽉 차 보임) — 여유 4px */
  const dim = row.querySelector(".seg.pill.dim"), sub = row.querySelector(".mtsub");
  for (let lv = 0; lv <= 4; lv++) {   /* 필요한 폭 = 차원 버튼 + 사이 간격 + 색·보기 묶음 (테이프가 살짝 삐져나오는 건 빼고 잼) */
    m.dataset.fit = lv; if (lv === 4) break;
    const need = dim.offsetWidth + parseFloat(getComputedStyle(row).columnGap || 0) + sub.offsetWidth;
    if (need <= row.clientWidth - 4) break;
  }
  m.classList.remove("measuring");
}
{ let fw = -1; new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w === fw) return; fw = w; fitToolbar(); }).observe(document.querySelector(".mtool")); document.fonts && document.fonts.ready.then(fitToolbar); }
document.getElementById("mcVerLab").addEventListener("click", () => document.querySelector(".hver .dd-btn").focus());
/* 시드가 칸보다 길면 글자를 줄여서 다 보이게 (최소 9px) */
function fitSeed() {
  const el = $("mapSeed"); el.style.fontSize = ""; if (!el.clientWidth) return;
  let fs = parseFloat(getComputedStyle(el).fontSize);
  for (let k = 0; k < 5 && el.scrollWidth > el.clientWidth + 1 && fs > 9; k++) {   // 실제로 넘친 만큼 비율로 줄이기 (글꼴 대체까지 반영)
    const pad = parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight);
    fs = Math.max(9, Math.floor(fs * (el.clientWidth - pad) / (el.scrollWidth - pad) * 10) / 10 - (k ? 0.3 : 0)); el.style.fontSize = fs + "px";
  }
}
{ const el = $("mapSeed"), vd = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  Object.defineProperty(el, "value", { configurable: true, get() { return vd.get.call(this); }, set(v) { vd.set.call(this, v); fitSeed(); } });
  el.addEventListener("input", fitSeed); let lastW = -1; new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w === lastW) return; lastW = w; fitSeed(); }).observe(el);   /* 폭이 바뀔 때만 (글자 크기를 바꿔도 높이가 바뀌지 않게 칸 높이도 고정) */ document.fonts && document.fonts.ready.then(fitSeed); }
// 마지막으로 보던 시드·차원·위치를 기억해서 다시 열어도 그대로 (링크로 들어오면 링크가 우선)
function saveLastView() { try { if (!mapState.loaded) return; localStorage.setItem("lastView", JSON.stringify({ s: $("mapSeed").value, d: mapState.dim, x: Math.round(mapState.cx), z: Math.round(mapState.cz), b: mapState.bpp })); } catch (e) {} }
addEventListener("pagehide", saveLastView);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveLastView(); });
setInterval(saveLastView, 5000);
let lastView = null; try { lastView = JSON.parse(localStorage.getItem("lastView") || "null"); } catch (e) {}
{ const hs = readHash();
  if (hs) $("mapSeed").value = hs.s;
  else if (lastView && lastView.s) $("mapSeed").value = lastView.s;
  else {   // 처음 오는 사람은 무작위 시드
    const r = new Uint32Array(2); crypto.getRandomValues(r);
    $("mapSeed").value = BigInt.asIntN(64, (BigInt(r[1]) << 32n) | BigInt(r[0])).toString();
  } }
{ let vi = VER_DEFAULT; try { const v = localStorage.getItem("mcVer"); if (v !== null) vi = +v || 0; } catch (e) {} setVersion(vi, false); }   // 처음 온 사람은 최신(자바 26.4)
// 보던 차원·위치는 지도를 처음 열 때 바로 적용 (오버월드를 먼저 그렸다가 바꾸지 않게)
{ const hs = readHash() || lastView;
  if (hs) { if ([0, -1, 1].includes(hs.d) && hs.d !== mapState.dim) setDim(hs.d); mapState.initView = hs; } }
{ let r = location.hash === "#research"; try { if (sessionStorage.getItem("openTab") === "research") { r = true; sessionStorage.removeItem("openTab"); } } catch (e) {}
  if (r) { const sk = $("tabMap"), rk = $("tabResearch"); ["viewMap", "viewSearch"].forEach(v => $(v).hidden = true); $("viewResearch").hidden = false;
    document.querySelectorAll(".hdesc").forEach(p => p.hidden = p.dataset.for !== "research"); document.querySelector(".hseed").hidden = true; document.querySelector(".hver").hidden = true;
    sk.setAttribute("aria-selected", "false"); rk.setAttribute("aria-selected", "true"); [sk, rk].forEach(b => b.style.transition = "none"); void rk.offsetWidth; requestAnimationFrame(() => [sk, rk].forEach(b => b.style.transition = "")); }
  else showTab("map");
  placePill(false); }
{ let on = false; try { on = localStorage.getItem("gameLink") === "1"; } catch (e) {} if (on && !ED && !IS_PHONE) linkSet(true); linkEdUI(); }   // 게임 연동을 켜 둔 채 새로고침하면 다시 켬

// 조각 조립식(지그소) 구조물 조립기 — 자바 에디션 JigsawPlacement를 그대로 따라 함.
// 지금은 고대 도시(모든 조각 rigid, 높이 고정)에 필요한 부분만 구현.
// data = { T: {템플릿 이름: {s:[크기], j:[[x,y,z,front,top,name,target,pool,joint,selPri,placePri]], c:[[x,y,z,lootTable,block]]}},
//          P: {풀 이름: {fb: 대체 풀, el: [[가중치, 요소]]}} }

// ---------- 자바 Random (LegacyRandomSource) ----------
const M48 = (1n << 48n) - 1n, MUL = 0x5DEECE66Dn;
class JRandom {
  constructor(seed) { this.setSeed(seed); }
  setSeed(seed) { const v = (BigInt.asUintN(64, BigInt(seed)) ^ MUL) & M48; this.h = Number(v >> 24n); this.l = Number(v & 0xffffffn); }   // 48비트를 24비트 둘로 (큰 정수보다 빠름)
  next(bits) {
    const x = this.l * 0xECE66D + 11, l = x % 16777216, y = this.h * 0xECE66D + this.l * 0x5DE + (x - l) / 16777216, h = y % 16777216; this.l = l; this.h = h;
    return bits === 31 ? h * 128 + (l >>> 17) : bits === 32 ? (h * 256 + (l >>> 16)) | 0 : Math.floor((h * 16777216 + l) / 2 ** (48 - bits));
  }
  nextInt(bound) {
    if ((bound & (bound - 1)) === 0) return Math.floor(this.next(31) / (2147483648 / bound));
    let i, j;
    do { i = this.next(31); j = i % bound; } while (((i - j + (bound - 1)) | 0) < 0);
    return j;
  }
  nextLong() { return BigInt.asIntN(64, (BigInt(this.next(32)) << 32n) + BigInt(this.next(32))); }
  // WorldgenRandom.setLargeFeatureSeed
  setLargeFeatureSeed(worldSeed, cx, cz) {
    this.setSeed(worldSeed);
    const a = this.nextLong(), b = this.nextLong();
    this.setSeed(BigInt.asIntN(64, BigInt(cx) * a) ^ BigInt.asIntN(64, BigInt(cz) * b) ^ BigInt.asIntN(64, BigInt(worldSeed)));
  }
}
// Mth.getSeed(x, y, z)
function mthSeed(x, y, z) {
  let l = BigInt.asIntN(64, BigInt(Math.imul(x, 3129871)) ^ (BigInt(z) * 116129781n) ^ BigInt(y));
  l = BigInt.asIntN(64, l * l * 42317861n + l * 11n);
  return l >> 16n;
}
// 풀 별칭 (시련의 방 생성기 몹 종류): RandomSource.create(seed).forkPositional().at(pos)
function aliasLookup(aliases, worldSeed, pos) {
  const map = {};
  if (!aliases || !aliases.length) return map;
  const r0 = new JRandom(worldSeed), fs = r0.nextLong();
  const r = new JRandom(BigInt.asIntN(64, mthSeed(pos[0], pos[1], pos[2]) ^ fs));
  const pick = list => { const tot = list.reduce((a, b) => a + b.weight, 0); let i = r.nextInt(tot); for (const e of list) { i -= e.weight; if (i < 0) return e.data; } };
  const res = b => {
    const t = b.type.replace('minecraft:', '');
    if (t === 'direct') map[b.alias.replace('minecraft:', '')] = b.target.replace('minecraft:', '');
    else if (t === 'random') map[b.alias.replace('minecraft:', '')] = pick(b.targets).replace('minecraft:', '');
    else if (t === 'random_group') pick(b.groups).forEach(res);
  };
  aliases.forEach(res);
  return map;
}
function shuffleFU(a, rnd) { for (let i = a.length; i-- !== 0;) { const p = rnd.nextInt(i + 1); const t = a[i]; a[i] = a[p]; a[p] = t; } return a; }
function shuffle(list, rnd) { for (let i = list.length; i > 1; i--) { const k = rnd.nextInt(i); const t = list[i - 1]; list[i - 1] = list[k]; list[k] = t; } return list; }

// ---------- 방향·회전 ----------
const ROTS = [0, 1, 2, 3];   // NONE, CLOCKWISE_90, CLOCKWISE_180, COUNTERCLOCKWISE_90
const HORIZ = ['north', 'east', 'south', 'west'];
const OPP = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };
const STEP = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
function rotDir(d, r) { const i = HORIZ.indexOf(d); return i < 0 ? d : HORIZ[(i + r) % 4]; }
function rotPos(x, y, z, r) { return r === 0 ? [x, y, z] : r === 1 ? [-z, y, x] : r === 2 ? [-x, y, -z] : [z, y, -x]; }

// ---------- 풀 요소 ----------
function makeAssembler(data) {
  const T = data.T, P = data.P;
  const pools = {};
  for (const [k, p] of Object.entries(P)) { const list = []; for (const [w, e] of p.el) for (let i = 0; i < w; i++) list.push(e); pools[k] = { list, fb: p.fb }; }
  if (!pools.empty) pools.empty = { list: [], fb: 'empty' };
  const getPool = (name) => pools[name.replace('minecraft:', '')] || null;
  const ySpan = e => e.t === 's' ? T[e.l].s[1] : e.t === 'l' ? Math.max(...e.e.map(ySpan)) : 1;
  const maxSize = p => { if (p.max === undefined) p.max = Math.max(0, ...p.list.filter(e => e.t !== 'e').map(ySpan)); return p.max; };

  function tmplBox(name, pos, r) {
    const s = T[name].s, a = rotPos(0, 0, 0, r), b = rotPos(s[0] - 1, s[1] - 1, s[2] - 1, r);
    return [Math.min(a[0], b[0]) + pos[0], Math.min(a[1], b[1]) + pos[1], Math.min(a[2], b[2]) + pos[2], Math.max(a[0], b[0]) + pos[0], Math.max(a[1], b[1]) + pos[1], Math.max(a[2], b[2]) + pos[2]];
  }
  function elBox(el, pos, r) {
    if (el.t === 's') return tmplBox(el.l, pos, r);
    if (el.t === 'l') { let bb = null; for (const e of el.e) { const b = elBox(e, pos, r); bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.min(bb[2], b[2]), Math.max(bb[3], b[3]), Math.max(bb[4], b[4]), Math.max(bb[5], b[5])] : b; } return bb; }
    if (el.t === 'f') return [pos[0], pos[1], pos[2], pos[0], pos[1], pos[2]];
    return [pos[0], pos[1], pos[2], pos[0], pos[1], pos[2]];
  }
  // 조각 후보의 연결 자리(원점 기준)는 회전마다 한 번만 만들어 둠. 섞는 것은 부르는 쪽에서
  const baseMemo = new Map();
  function baseJigsaws(el, r) {
    let m = baseMemo.get(el); if (!m) baseMemo.set(el, m = []); if (m[r]) return m[r];
    let e = el; while (e.t === 'l') e = e.e[0];
    const list = e.t !== 's' ? shuffledJigsaws(e, [0, 0, 0], r, null) : T[e.l].j.map(j => {
      const front = rotDir(j[3], r), top = rotDir(j[4], r);
      return { p: rotPos(j[0], j[1], j[2], r), front, top, name: j[5], target: j[6], pool: j[7], joint: j[8] || (front === 'up' || front === 'down' ? 'rollable' : 'aligned'), sel: j[9], place: j[10] };
    });
    list.mixed = list.some(q => q.sel !== list[0].sel); return m[r] = list;
  }
  // 회전·이동한 지그소 목록을 섞어서 돌려줌 (자바와 같은 난수 소비)
  function shuffledJigsaws(el, pos, r, rnd) {
    if (el.t === 'l') return shuffledJigsaws(el.e[0], pos, r, rnd);
    if (el.t === 'f') return [{ p: [...pos], front: 'down', top: 'south', name: 'minecraft:bottom', target: 'minecraft:empty', pool: 'empty', joint: 'rollable', sel: 0, place: 0 }];
    if (el.t !== 's') return [];
    const list = T[el.l].j.map(j => {
      const q = rotPos(j[0], j[1], j[2], r);
      const front = rotDir(j[3], r), top = rotDir(j[4], r);
      const joint = j[8] || (front === 'up' || front === 'down' ? 'rollable' : 'aligned');
      return { p: [q[0] + pos[0], q[1] + pos[1], q[2] + pos[2]], front, top, name: j[5], target: j[6], pool: j[7], joint, sel: j[9], place: j[10] };
    });
    shuffle(list, rnd);
    return list.map((v, i) => [v, i]).sort((a, b) => (b[0].sel - a[0].sel) || (a[1] - b[1])).map(v => v[0]);   // 선택 우선순위 내림차순(안정 정렬)
  }
  const canAttach = (a, b) => a.front === OPP[b.front] && (a.joint === 'rollable' || a.top === b.top) && a.target === b.name;
  const inside = (bb, p) => p[0] >= bb[0] && p[0] <= bb[3] && p[1] >= bb[1] && p[1] <= bb[4] && p[2] >= bb[2] && p[2] <= bb[5];
  // 빈 공간 모양: 바깥 상자에서 놓인 조각 상자들을 뺀 것
  const fits = (shape, bb) => {
    const c = shape.c;
    if (bb[0] < c[0] || bb[1] < c[1] || bb[2] < c[2] || bb[3] > c[3] || bb[4] > c[4] || bb[5] > c[5]) return false;
    for (const r of shape.r) if (bb[3] >= r[0] && bb[0] <= r[3] && bb[4] >= r[1] && bb[1] <= r[4] && bb[5] >= r[2] && bb[2] <= r[5]) return false;
    return true;
  };

  // worldSeed: BigInt, (cx, cz) 시작 청크, opts: {startPool, startJigsaw, y, maxDepth, maxDist}
  // opts: {startPool, startJigsaw?, y | yMin..yMax, heightFn?(x,z) 지면 높이(첫 빈칸), maxDepth, maxDist, pad:[아래,위], hack, aliases}
  return function assemble(worldSeed, cx, cz, opts) {
    const rnd = new JRandom(0n); rnd.setLargeFeatureSeed(worldSeed, cx, cz);
    const y0 = opts.yMin !== undefined ? rnd.nextInt(opts.yMax - opts.yMin + 1) + opts.yMin : (opts.y || 0);
    const pos0 = [cx * 16, y0, cz * 16];
    const alias = aliasLookup(opts.aliases, worldSeed, pos0);
    const poolOf = n => { n = n.replace('minecraft:', ''); return getPool(alias[n] || n); };
    // 시작 조각: 보통은 회전 먼저, 1.16 보루 잔해는 조각을 먼저 뽑음 (월드 대조로 확인)
    const sp = poolOf(opts.startPool);
    let rot, el0;
    if (opts.elFirst) { el0 = sp.list[rnd.nextInt(sp.list.length)]; rot = rnd.nextInt(4); }
    else { rot = rnd.nextInt(4); el0 = sp.list[rnd.nextInt(sp.list.length)]; }
    for (let q = 0; q < (opts.startSkip || 0); q++) rnd.nextInt(2);   // 1.16 보루 잔해: 시작 조각을 뽑은 뒤 난수를 한 번 더 씀
    let bp1 = [...pos0], v = [0, 0, 0];
    if (opts.startJigsaw) {
      let jp = null;
      for (const j of shuffledJigsaws(el0, pos0, rot, rnd)) if (j.name === opts.startJigsaw) { jp = j.p; break; }
      if (!jp) return null;
      v = [jp[0] - pos0[0], jp[1] - pos0[1], jp[2] - pos0[2]];
      bp1 = [pos0[0] - v[0], pos0[1] - v[1], pos0[2] - v[2]];
    }
    let bb = elBox(el0, bp1, rot);
    const ci = Math.trunc((bb[3] + bb[0]) / 2), cj = Math.trunc((bb[5] + bb[2]) / 2);
    const k = opts.heightFn && opts.projectStart ? pos0[1] + opts.heightFn(ci, cj) : bp1[1];
    const dy = k - (bb[1] + 1);
    bp1[1] += dy; bb = [bb[0], bb[1] + dy, bb[2], bb[3], bb[4] + dy, bb[5]];
    const cy = k + v[1];
    const D = opts.maxDist, pad = opts.pad || [0, 0];
    const pieces = [{ el: el0, pos: bp1, rot, bb, depth: 0, gld: 1, jn: [] }];
    const outer = { c: [ci - D, Math.max(cy - D, (opts.minY ?? -64) + pad[0]), cj - D, ci + D, Math.min(cy + D, (opts.maxY ?? 319) - pad[1]), cj + D], r: [bb] };
    const queue = [{ pc: pieces[0], free: outer, depth: 0, pri: 0, seq: 0 }];
    let seq = 1;
    while (queue.length) {
      // 우선순위가 높은 것부터, 같으면 먼저 들어온 것부터
      let bi = 0; for (let i = 1; i < queue.length; i++) if (queue[i].pri > queue[bi].pri) bi = i;
      const st = queue.splice(bi, 1)[0];
      const pc = st.pc, pbb = pc.bb, i0 = pbb[1], pRigid = pc.el.pr !== 't';
      let own = null;
      for (const jg of shuffledJigsaws(pc.el, pc.pos, pc.rot, rnd)) {
        const fs = STEP[jg.front], bp2 = [jg.p[0] + fs[0], jg.p[1] + fs[1], jg.p[2] + fs[2]];
        const j = jg.p[1] - i0;
        const pn = jg.pool.replace('minecraft:', '');
        const pool = poolOf(pn);
        if (!pool) continue;
        if (pool.list.length === 0 && (alias[pn] || pn) !== 'empty') continue;
        const fb = getPool(pool.fb);
        if (!fb || (fb.list.length === 0 && pool.fb !== 'empty')) continue;
        const inParent = inside(pbb, bp2);
        let shape;
        if (inParent) { if (!own) own = { c: [...pbb], r: [] }; shape = own; } else shape = st.free;
        let kh = null;
        const cands = [];
        // 조각 후보 섞기: 1.16은 fastutil ObjectArrays.shuffle (원소 n개면 난수 n번), 이후 버전은 자바 Collections.shuffle (n-1번)
        const shufT = opts.fastutil ? shuffleFU : shuffle;
        if (st.depth !== opts.maxDepth) cands.push(...shufT([...pool.list], rnd));
        cands.push(...shufT([...fb.list], rnd));
        let placed = false;
        for (const el1 of cands) {
          if (el1.t === 'e') break;
          const cRigid = el1.pr !== 't';
          for (const r1 of shuffle([...ROTS], rnd)) {
            const base = baseJigsaws(el1, r1);
            if (!base.some(q => canAttach(jg, q))) { for (let i = base.length; i > 1; i--) rnd.nextInt(i); continue; }   // 붙을 자리가 없으면 섞는 난수만 쓰고 넘김
            let js1 = shuffle(base.slice(), rnd);
            if (base.mixed) js1 = js1.map((v, i) => [v, i]).sort((a, b) => (b[0].sel - a[0].sel) || (a[1] - b[1])).map(v => v[0]);
            let hack = 0;
            if (opts.hack) {
              const b0 = elBox(el1, [0, 0, 0], r1);
              if (b0[4] - b0[1] + 1 <= 16) for (const q of js1) {
                const st2 = STEP[q.front], nq = [q.p[0] + st2[0], q.p[1] + st2[1], q.p[2] + st2[2]];
                if (!inside(b0, nq)) continue;
                const qp = poolOf(q.pool); if (!qp) continue;
                const qf = getPool(qp.fb);
                hack = Math.max(hack, maxSize(qp), qf ? maxSize(qf) : 0);
              }
            }
            for (const j1 of js1) {
              if (!canAttach(jg, j1)) continue;
              const bp4 = [bp2[0] - j1.p[0], bp2[1] - j1.p[1], bp2[2] - j1.p[2]];
              let bb3 = elBox(el1, bp4, r1);
              const i1 = j1.p[1];
              let k1;
              if (pRigid && cRigid) k1 = i0 + (j - i1 + fs[1]);
              else { if (kh === null) kh = opts.heightFn(jg.p[0], jg.p[2]); k1 = kh - i1; }
              const l1 = k1 - bb3[1];
              bb3 = [bb3[0], bb3[1] + l1, bb3[2], bb3[3], bb3[4] + l1, bb3[5]];
              const pos5 = [bp4[0], bp4[1] + l1, bp4[2]];
              if (hack > 0) { const i2 = Math.max(hack + 1, bb3[4] - bb3[1]); bb3[4] = Math.max(bb3[4], bb3[1] + i2); }
              if (!fits(shape, bb3)) continue;
              shape.r.push(bb3);
              // 땅 다듬기(비어디파이어)용: 바닥 높이 보정값과 연결 지점
              const j1v = j - i1 + fs[1];
              const gld = cRigid ? pc.gld - j1v : 1;
              let l2;
              if (pRigid) l2 = i0 + j;
              else if (cRigid) l2 = k1 + i1;
              else { if (kh === null) kh = opts.heightFn(jg.p[0], jg.p[2]); l2 = kh + Math.trunc(j1v / 2); }
              pc.jn.push([bp2[0], l2 - j + pc.gld, bp2[2]]);
              const np = { el: el1, pos: pos5, rot: r1, bb: bb3, depth: st.depth + 1, gld, jn: [[jg.p[0], l2 - i1 + gld, jg.p[2]]] };
              pieces.push(np);
              if (st.depth + 1 <= opts.maxDepth) queue.push({ pc: np, free: shape, depth: st.depth + 1, pri: jg.place, seq: seq++ });
              placed = true; break;
            }
            if (placed) break;
          }
          if (placed) break;
        }
      }
    }
    return pieces;
  };
}

// 조각 목록 → 상자 목록 (조각 순서, 조각 안에서는 템플릿 블록 순서). 상자 위치는 월드 좌표
function piecesChests(data, pieces) {
  const out = [];
  const add = (el, pos, r, pi) => {
    if (el.t === 'l') { for (const e of el.e) add(e, pos, r, pi); return; }
    if (el.t !== 's') return;
    for (const c of data.T[el.l].c) { const q = rotPos(c[0], c[1], c[2], r); out.push({ x: q[0] + pos[0], y: q[1] + pos[1], z: q[2] + pos[2], table: c[3], block: c[4], piece: pi }); }
  };
  pieces.forEach((p, i) => add(p.el, p.pos, p.rot, i));
  return out;
}

const AC_DATA = {"T":{"ancient_city/city/entrance/entrance_connector":{"s":[30,15,39],"j":[[0,0,19,"west","up","minecraft:empty","minecraft:entrance_middle","ancient_city/city/entrance","rollable",0,0],[19,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[19,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[29,0,19,"east","up","minecraft:entrance_start","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city/entrance/entrance_path_1":{"s":[35,15,39],"j":[[14,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[14,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[34,0,19,"east","up","minecraft:entrance_middle","minecraft:empty","ancient_city/city/entrance","rollable",0,0]],"c":[]},"ancient_city/city/entrance/entrance_path_2":{"s":[35,15,39],"j":[[14,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[14,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[34,0,19,"east","up","minecraft:entrance_middle","minecraft:empty","ancient_city/city/entrance","rollable",0,0]],"c":[]},"ancient_city/city/entrance/entrance_path_3":{"s":[35,15,39],"j":[[14,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[14,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[34,0,19,"east","up","minecraft:entrance_middle","minecraft:empty","ancient_city/city/entrance","rollable",0,0]],"c":[]},"ancient_city/city/entrance/entrance_path_4":{"s":[35,15,39],"j":[[14,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[14,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[34,0,19,"east","up","minecraft:entrance_middle","minecraft:empty","ancient_city/city/entrance","rollable",0,0]],"c":[]},"ancient_city/city/entrance/entrance_path_5":{"s":[35,15,39],"j":[[14,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[14,0,38,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[34,0,19,"east","up","minecraft:entrance_middle","minecraft:empty","ancient_city/city/entrance","rollable",0,0]],"c":[]},"ancient_city/city_center/city_center_1":{"s":[18,31,41],"j":[[0,1,0,"west","up","minecraft:empty","minecraft:connect_bottom","ancient_city/city_center/walls","rollable",0,0],[0,1,40,"south","up","minecraft:empty","minecraft:connect_right","ancient_city/city_center/walls","rollable",0,0],[17,1,0,"north","up","minecraft:empty","minecraft:connect_left","ancient_city/city_center/walls","rollable",0,0],[17,1,40,"east","up","minecraft:empty","minecraft:connect_top","ancient_city/city_center/walls","rollable",0,0],[13,24,20,"down","west","minecraft:city_anchor","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/city_center_2":{"s":[18,31,41],"j":[[0,1,0,"west","up","minecraft:empty","minecraft:connect_bottom","ancient_city/city_center/walls","rollable",0,0],[0,1,40,"south","up","minecraft:empty","minecraft:connect_right","ancient_city/city_center/walls","rollable",0,0],[17,1,0,"north","up","minecraft:empty","minecraft:connect_left","ancient_city/city_center/walls","rollable",0,0],[17,1,40,"east","up","minecraft:empty","minecraft:connect_top","ancient_city/city_center/walls","rollable",0,0],[13,24,20,"down","west","minecraft:city_anchor","minecraft:empty","empty","rollable",0,0]],"c":[[9,8,20,"","chest"]]},"ancient_city/city_center/city_center_3":{"s":[18,31,41],"j":[[0,1,0,"west","up","minecraft:empty","minecraft:connect_bottom","ancient_city/city_center/walls","rollable",0,0],[0,1,40,"south","up","minecraft:empty","minecraft:connect_right","ancient_city/city_center/walls","rollable",0,0],[17,1,0,"north","up","minecraft:empty","minecraft:connect_left","ancient_city/city_center/walls","rollable",0,0],[17,1,40,"east","up","minecraft:empty","minecraft:connect_top","ancient_city/city_center/walls","rollable",0,0],[13,24,20,"down","west","minecraft:city_anchor","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_1":{"s":[14,24,41],"j":[[0,0,20,"west","up","minecraft:empty","minecraft:entrance_start","ancient_city/city/entrance","rollable",0,0],[7,0,0,"north","up","minecraft:empty","minecraft:connect_bottom_left_corner","ancient_city/city_center/walls","rollable",0,0],[7,0,40,"south","up","minecraft:empty","minecraft:connect_bottom_right_corner","ancient_city/city_center/walls","rollable",0,0],[13,0,0,"east","up","minecraft:connect_bottom","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_2":{"s":[14,24,41],"j":[[0,0,20,"west","up","minecraft:empty","minecraft:entrance_start","ancient_city/city/entrance","rollable",0,0],[7,0,0,"north","up","minecraft:empty","minecraft:connect_bottom_left_corner","ancient_city/city_center/walls","rollable",0,0],[7,0,40,"south","up","minecraft:empty","minecraft:connect_bottom_right_corner","ancient_city/city_center/walls","rollable",0,0],[13,0,0,"east","up","minecraft:connect_bottom","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_left_corner":{"s":[14,24,14],"j":[[7,0,13,"south","up","minecraft:connect_bottom_left_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_right_corner":{"s":[14,24,14],"j":[[7,0,0,"north","up","minecraft:connect_bottom_right_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_right_corner_1":{"s":[14,24,14],"j":[[7,0,0,"north","up","minecraft:connect_bottom_right_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/bottom_right_corner_2":{"s":[14,24,14],"j":[[7,0,0,"north","up","minecraft:connect_bottom_right_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/left":{"s":[18,24,14],"j":[[9,0,0,"north","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[17,0,13,"south","up","minecraft:connect_left","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/right":{"s":[18,24,14],"j":[[0,0,0,"north","up","minecraft:connect_right","minecraft:empty","empty","rollable",0,0],[8,0,13,"south","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/top":{"s":[14,24,41],"j":[[0,0,40,"west","up","minecraft:connect_top","minecraft:empty","empty","rollable",0,0],[6,0,0,"north","up","minecraft:empty","minecraft:connect_top_left_corner","ancient_city/city_center/walls","rollable",0,0],[6,0,40,"south","up","minecraft:empty","minecraft:connect_top_right_corner","ancient_city/city_center/walls","rollable",0,0],[13,0,19,"east","up","minecraft:empty","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/top_left_corner":{"s":[14,24,14],"j":[[6,0,13,"south","up","minecraft:connect_top_left_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/city_center/walls/top_right_corner":{"s":[14,24,14],"j":[[6,0,0,"north","up","minecraft:connect_top_right_corner","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/barracks":{"s":[21,12,17],"j":[[0,0,8,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[10,3,10,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[11,3,2,"up","north","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0]],"c":[[4,4,15,"chests/ancient_city","chest"],[12,4,15,"chests/ancient_city","chest"]]},"ancient_city/structures/camp_1":{"s":[17,5,17],"j":[[0,0,7,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/camp_2":{"s":[17,5,17],"j":[[0,0,7,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/camp_3":{"s":[17,5,17],"j":[[0,0,7,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/chamber_1":{"s":[19,10,15],"j":[[12,0,6,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[18,0,7,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[5,3,1,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0]],"c":[[14,3,11,"chests/ancient_city","chest"]]},"ancient_city/structures/chamber_2":{"s":[12,6,11],"j":[[11,0,6,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[8,1,5,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0]],"c":[[10,2,5,"chests/ancient_city","chest"]]},"ancient_city/structures/chamber_3":{"s":[10,6,11],"j":[[4,0,7,"up","north","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[9,0,5,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[7,1,5,"chests/ancient_city","chest"]]},"ancient_city/structures/ice_box_1":{"s":[19,10,15],"j":[[12,0,6,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[18,0,7,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[5,3,1,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0]],"c":[[12,1,7,"chests/ancient_city_ice_box","chest"]]},"ancient_city/structures/large_pillar_1":{"s":[6,15,6],"j":[[5,0,2,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/large_ruin_1":{"s":[17,5,17],"j":[[0,0,7,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/medium_pillar_1":{"s":[7,11,8],"j":[[6,0,3,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[6,0,4,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/medium_ruin_1":{"s":[8,5,13],"j":[[0,0,6,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/medium_ruin_2":{"s":[16,5,11],"j":[[0,0,5,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/sauna_1":{"s":[29,10,37],"j":[[5,0,26,"up","east","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[8,0,12,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[18,0,33,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[21,0,9,"up","west","minecraft:bottom","minecraft:bottom","ancient_city/sculk","rollable",0,0],[28,0,21,"east","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[12,1,19,"chests/ancient_city","chest"],[21,1,18,"chests/ancient_city","chest"],[25,1,10,"chests/ancient_city","chest"]]},"ancient_city/structures/small_ruin_1":{"s":[7,5,8],"j":[[0,0,3,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/small_ruin_2":{"s":[8,5,4],"j":[[0,0,2,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/small_statue":{"s":[10,8,8],"j":[[0,0,3,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0],[0,0,5,"west","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[]},"ancient_city/structures/tall_ruin_1":{"s":[17,23,17],"j":[[8,0,16,"south","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[8,16,8,"chests/ancient_city","chest"]]},"ancient_city/structures/tall_ruin_2":{"s":[17,23,17],"j":[[9,0,0,"north","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[7,1,5,"chests/ancient_city","chest"],[13,7,9,"chests/ancient_city","chest"]]},"ancient_city/structures/tall_ruin_3":{"s":[17,23,17],"j":[[8,0,16,"south","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[10,14,7,"chests/ancient_city","chest"]]},"ancient_city/structures/tall_ruin_4":{"s":[17,23,17],"j":[[9,0,0,"north","up","minecraft:connect_structure","minecraft:empty","empty","rollable",0,0]],"c":[[8,7,13,"chests/ancient_city","chest"]]},"ancient_city/walls/intact_corner_wall_1":{"s":[21,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,0,"north","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,20,"south","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[20,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_1":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[8,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_2":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[8,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_bridge":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_passage_1":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_stairs_1":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_stairs_2":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_stairs_3":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[6,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_stairs_4":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_intersection_wall_1":{"s":[21,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,20,"south","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[20,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0]],"c":[]},"ancient_city/walls/intact_lshape_wall_1":{"s":[21,15,21],"j":[[10,0,20,"south","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[20,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_corner_wall_1":{"s":[21,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,0,"north","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,20,"south","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[20,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_corner_wall_2":{"s":[21,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,0,"north","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[10,0,20,"south","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0],[20,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls/no_corners","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_horizontal_wall_stairs_1":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_horizontal_wall_stairs_2":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_horizontal_wall_stairs_3":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[6,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/ruined_horizontal_wall_stairs_4":{"s":[18,15,21],"j":[[0,0,10,"west","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0],[9,0,0,"north","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[9,0,20,"south","up","minecraft:empty","minecraft:connect_structure","ancient_city/structures","rollable",0,0],[17,0,10,"east","up","minecraft:connect_wall","minecraft:connect_wall","ancient_city/walls","rollable",0,0]],"c":[]},"ancient_city/walls/intact_horizontal_wall_stairs_5":{"s":[0,0,0],"j":[],"c":[]}},"P":{"ancient_city/city_center":{"fb":"empty","el":[[1,{"t":"s","l":"ancient_city/city_center/city_center_1"}],[1,{"t":"s","l":"ancient_city/city_center/city_center_2"}],[1,{"t":"s","l":"ancient_city/city_center/city_center_3"}]]},"ancient_city/city/entrance":{"fb":"empty","el":[[1,{"t":"s","l":"ancient_city/city/entrance/entrance_connector"}],[1,{"t":"s","l":"ancient_city/city/entrance/entrance_path_1"}],[1,{"t":"s","l":"ancient_city/city/entrance/entrance_path_2"}],[1,{"t":"s","l":"ancient_city/city/entrance/entrance_path_3"}],[1,{"t":"s","l":"ancient_city/city/entrance/entrance_path_4"}],[1,{"t":"s","l":"ancient_city/city/entrance/entrance_path_5"}]]},"ancient_city/city_center/walls":{"fb":"empty","el":[[1,{"t":"s","l":"ancient_city/city_center/walls/bottom_1"}],[1,{"t":"s","l":"ancient_city/city_center/walls/bottom_2"}],[1,{"t":"s","l":"ancient_city/city_center/walls/bottom_left_corner"}],[1,{"t":"s","l":"ancient_city/city_center/walls/bottom_right_corner_1"}],[1,{"t":"s","l":"ancient_city/city_center/walls/bottom_right_corner_2"}],[1,{"t":"s","l":"ancient_city/city_center/walls/left"}],[1,{"t":"s","l":"ancient_city/city_center/walls/right"}],[1,{"t":"s","l":"ancient_city/city_center/walls/top"}],[1,{"t":"s","l":"ancient_city/city_center/walls/top_right_corner"}],[1,{"t":"s","l":"ancient_city/city_center/walls/top_left_corner"}]]},"ancient_city/sculk":{"fb":"empty","el":[[6,{"t":"f","f":"minecraft:sculk_patch_ancient_city"}],[1,{"t":"e"}]]},"ancient_city/structures":{"fb":"empty","el":[[7,{"t":"e"}],[4,{"t":"s","l":"ancient_city/structures/barracks"}],[4,{"t":"s","l":"ancient_city/structures/chamber_1"}],[4,{"t":"s","l":"ancient_city/structures/chamber_2"}],[4,{"t":"s","l":"ancient_city/structures/chamber_3"}],[4,{"t":"s","l":"ancient_city/structures/sauna_1"}],[4,{"t":"s","l":"ancient_city/structures/small_statue"}],[1,{"t":"s","l":"ancient_city/structures/large_ruin_1"}],[1,{"t":"s","l":"ancient_city/structures/tall_ruin_1"}],[1,{"t":"s","l":"ancient_city/structures/tall_ruin_2"}],[2,{"t":"s","l":"ancient_city/structures/tall_ruin_3"}],[2,{"t":"s","l":"ancient_city/structures/tall_ruin_4"}],[1,{"t":"l","e":[{"t":"s","l":"ancient_city/structures/camp_1"},{"t":"s","l":"ancient_city/structures/camp_2"},{"t":"s","l":"ancient_city/structures/camp_3"}]}],[1,{"t":"s","l":"ancient_city/structures/medium_ruin_1"}],[1,{"t":"s","l":"ancient_city/structures/medium_ruin_2"}],[1,{"t":"s","l":"ancient_city/structures/small_ruin_1"}],[1,{"t":"s","l":"ancient_city/structures/small_ruin_2"}],[1,{"t":"s","l":"ancient_city/structures/large_pillar_1"}],[1,{"t":"s","l":"ancient_city/structures/medium_pillar_1"}],[1,{"t":"l","e":[{"t":"s","l":"ancient_city/structures/ice_box_1"}]}]]},"ancient_city/walls":{"fb":"empty","el":[[1,{"t":"s","l":"ancient_city/walls/intact_corner_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_intersection_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_lshape_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_2"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_2"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_3"}],[4,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_4"}],[3,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_passage_1"}],[1,{"t":"s","l":"ancient_city/walls/ruined_corner_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/ruined_corner_wall_2"}],[2,{"t":"s","l":"ancient_city/walls/ruined_horizontal_wall_stairs_1"}],[2,{"t":"s","l":"ancient_city/walls/ruined_horizontal_wall_stairs_2"}],[3,{"t":"s","l":"ancient_city/walls/ruined_horizontal_wall_stairs_3"}],[3,{"t":"s","l":"ancient_city/walls/ruined_horizontal_wall_stairs_4"}]]},"ancient_city/walls/no_corners":{"fb":"empty","el":[[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_2"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_1"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_2"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_3"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_4"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_stairs_5"}],[1,{"t":"s","l":"ancient_city/walls/intact_horizontal_wall_bridge"}]]}}};

/* ---------- 휴대폰의 지도 화면: 지도를 가득 채우고, 위에 시드 한 줄, 아래에 구조물 버튼. 나머지는 아래(글자를 넣는 것은 위)에서 나오는 창에.
   새로 만들지 않고 PC 화면의 칸을 그대로 옮겨 와 씀(PH.home에 원래 자리를 기억했다가 창이 넓어지거나 다른 탭으로 가면 돌려놓음) ---------- */
const PT = {"st": "Structures", "all": "Tout afficher", "menu": "Menu", "close": "Fermer", "seed": "Graine et version", "go": "Coordonnées et lieux enregistrés", "lang": "Langue"};
{
  const mq = matchMedia("(max-width: 640px), (max-height: 480px) and (pointer: coarse)"), mk = (c, h) => { const e = document.createElement("div"); e.className = c; e.innerHTML = h; return e; };
  const I = p => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`, X = I('<path d="M4 4l12 12M16 4L4 16"/>');
  const viewName = $("viewRow").querySelector(".optlab").textContent, h2 = id => $(id).querySelector("summary h2").textContent;
  const root = mk("ph", `<div class="phtop"><button type="button" class="phseed" id="phSeed">${I('<circle cx="8.500" cy="8.500" r="5.500"/><path d="M12.700 12.700L17 17"/>')}<b></b><span></span></button><button type="button" class="phb" id="phMenu" aria-label="${PT.menu}">${I('<path d="M3 5h14M3 10h14M3 15h14"/>')}</button></div>
    <div class="phside"><button type="button" class="phb phv" id="phView">${I('<path d="M10 2.500l7.500 4-7.500 4-7.500-4zM2.500 10.200l7.500 4 7.500-4M2.500 13.800l7.500 4 7.500-4"/>')}<span>${PT.view || viewName}</span></button></div>
    <div class="phquick"><button type="button" class="phgrip" id="phAll"><b>${PT.st}</b><span>${PT.all}</span></button><div class="phfav"></div></div>
    <section class="phsheet" role="dialog" aria-labelledby="phTitle" hidden><div class="phhead"><h2 id="phTitle" tabindex="-1"></h2><button type="button" class="phx" aria-label="${PT.close}">${X}</button></div><div class="phbody"></div></section>`);
  document.body.appendChild(root);
  const q = s => root.querySelector(s), sheet = q(".phsheet"), body = q(".phbody"), stage = $("stage"), pop = $("pop"), sec = {};
  const home = new Map(), nodes = { struct: [$("fStruct")], view: [document.querySelector(".mtool"), $("caveBox")], near: [$("fNear")], item: [$("fItem")], go: [document.querySelector(".mbottom")], seed: [document.querySelector(".hbar")],
    menu: [document.querySelector(".langdd"), document.querySelector(".sitefoot"), document.querySelector(".siteintro")] };
  const title = { struct: () => h2("fStruct"), view: () => viewName, near: () => h2("fNear"), item: () => h2("fItem"), go: () => PT.go, seed: () => PT.seed, menu: () => PT.menu };
  for (const k in nodes) { sec[k] = mk("phsec phs-" + k, ""); sec[k].hidden = true; body.appendChild(sec[k]); }
  const links = mk("phmenu", ""); sec.menu.appendChild(links);
  const item = (t, f) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = f; links.appendChild(b); };
  item(h2("fNear"), () => open("near")); if ($("fItem")) item(h2("fItem"), () => open("item")); item(PT.go, () => open("go")); for (const id of ["tabSearch", "tabResearch"]) item($(id).textContent, () => $(id).click());
  const popOn = () => pop.style.display === "block", planOn = () => { const b = $("planBox"); return !!(b && b.classList.contains("on")); };
  let pushed = !!(history.state && history.state.ph);
  // 뒤로 가기로 창 닫기: 창을 열 때 기록을 한 칸 넣어 두고, 뒤로 가면 맨 위의 창부터 닫음. 손으로 닫았으면 그 한 칸은 다음 뒤로 가기 때 건너뜀
  const mark = () => { if (PH.on && !pushed && (PH.cur || popOn() || planOn())) { pushed = true; history.pushState({ ph: 1 }, ""); } };
  addEventListener("popstate", () => { if (!pushed) return; pushed = false; if (!PH.on) return;
    if (planOn()) document.querySelector("#planBox .px").click(); else if (popOn()) closePop(); else if (PH.cur) shut(); else { history.back(); return; } setTimeout(mark, 0); });
  function open(k) { if (popOn()) closePop(); PH.cur = k; for (const n in sec) sec[n].hidden = n !== k; $("phTitle").textContent = title[k](); sheet.hidden = false; sheet.classList.toggle("up", k === "seed" || k === "go"); body.scrollTop = 0;   // 글자를 넣는 창은 자판에 가리지 않게 위에
    for (const id of ["fStruct", "fNear", "fItem", "caveBox"]) if ($(id) && (id !== "caveBox" || k !== "view")) $(id).open = true; root.classList.add("has"); $("phTitle").focus({ preventScroll: true }); inset(); mark(); }
  function shut() { PH.cur = null; sheet.hidden = true; root.classList.remove("has"); inset(); }
  PH.shut = shut;
  function inset() { const b = PH.on ? (PH.cur || popOn() ? 0 : q(".phquick").offsetHeight) : 0; document.body.style.setProperty("--phb", b + "px"); if (PH.bot !== b) { PH.bot = b; scheduleDraw(); } }
  $("phSeed").onclick = () => PH.cur === "seed" ? shut() : open("seed"); $("phMenu").onclick = () => PH.cur === "menu" ? shut() : open("menu"); $("phView").onclick = () => PH.cur === "view" ? shut() : open("view"); $("phAll").onclick = () => open("struct"); q(".phx").onclick = shut;
  addEventListener("keydown", e => { if (e.key === "Escape" && PH.cur) shut(); });
  body.addEventListener("click", () => { const x = mapState.cx, z = mapState.cz; setTimeout(() => { if ((PH.cur === "near" || PH.cur === "item" || PH.cur === "go") && (x !== mapState.cx || z !== mapState.cz)) shut(); }, 0); }, true);   // 목록이나 좌표로 이동하면 창을 닫고 그 자리를 보여 줌
  // 손잡이(제목 줄)를 아래로 쓸어 내리면 닫기, 구조물 줄을 위로 쓸어 올리면 열기
  const swipe = (el, f) => { let y = null; el.addEventListener("pointerdown", e => { y = e.clientY; }); el.addEventListener("pointerup", e => { if (y !== null) f(e.clientY - y); y = null; }); el.addEventListener("pointercancel", () => { y = null; }); };
  swipe(q(".phhead"), d => { if (sheet.classList.contains("up") ? d < -30 : d > 30) shut(); }); swipe(q(".phgrip"), d => { if (d < -20 && !PH.cur) open("struct"); });
  // 구조물 줄: 많이 찾는 것과, 지금 켜 둔 것. 누르면 원래 버튼을 대신 누름
  const FAV = ["c5", "c26", "c7", "c13", "c25", "c9", "c8", "c10", "c11", "c27", "c18", "c19", "c12", "c20", "c21,121", "c22"];
  PH.chips = () => { const all = [...document.querySelectorAll("#mchips .chip")], by = k => all.find(c => c.dataset.f === k), L = FAV.map(by).filter(Boolean); for (const c of all) if (c.getAttribute("aria-pressed") === "true" && !L.includes(c)) L.push(c);
    const f = q(".phfav"), x = f.scrollLeft; f.replaceChildren(...L.map(c => { const b = c.cloneNode(true); b.removeAttribute("data-f"); b.onclick = () => { const t = document.querySelector(`#mchips .chip[data-f="${c.dataset.f}"]`); if (t) t.click(); }; return b; })); f.scrollLeft = x; };
  const note = mk("phnote", ""); note.setAttribute("role", "status"); root.appendChild(note); let noteT = 0;
  PH.note = t => { clearTimeout(noteT); note.textContent = PH.on ? t : ""; if (t) noteT = setTimeout(() => { note.textContent = ""; }, 3500); };
  PH.label = () => { const o = $("mcVer").selectedOptions[0], s = String($("mapSeed").value || mapState.seed || ""), v = o ? o.text.replace(/\s*[(（].*$/, "") : "", b = q(".phseed b"), e = q(".phseed span"); if (b.textContent !== s) b.textContent = s; if (e.textContent !== v) e.textContent = v; };
  function sync() {
    const on = mq.matches && !$("viewMap").hidden; if (on === PH.on) return; PH.on = on;
    if (on) for (const k in nodes) for (const n of nodes[k]) { if (!n) continue; const c = document.createComment("ph"); n.before(c); home.set(n, c); sec[k].appendChild(n); }
    else { shut(); for (const [n, c] of home) c.replaceWith(n); home.clear(); }
    document.body.classList.toggle("phone", on); if (on && document.body.classList.contains("mapfull")) setMapFull(false);
    PH.top = on ? 62 : 0; PH.chips(); PH.label(); inset(); resizeMap(); if (on) scrollTo(0, 0); else placePill(false);
  }
  new MutationObserver(sync).observe($("viewMap"), { attributes: true, attributeFilter: ["hidden"] }); mq.addEventListener("change", sync);
  // 설명 창이 뜨면 다른 창은 닫고, 누른 구조물이 창에 가리면 지도를 조금 올림
  let was = false;
  new MutationObserver(() => { const on = popOn(); if (!PH.on) { was = on; return; } root.classList.toggle("haspop", on); if (on && PH.cur) shut(); if (on !== was) { was = on; inset(); mark(); }
    if (on && popHit && !v3.caveOn) { const k = popHit.st + ":" + popHit.x + ":" + popHit.z; if (k !== PH.seen) { PH.seen = k; const [X, y] = toScr(popHit.x, popHit.z), lim = stage.clientHeight - pop.offsetHeight - 40; if (y > lim) { const w = grab(X, y); holdAt(w, X, Math.max(110, lim - 30)); scheduleDraw(); } } } else if (!on) PH.seen = null;
  }).observe(pop, { attributes: true, attributeFilter: ["style"] });
  sync();
}
