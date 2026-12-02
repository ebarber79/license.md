// Step C: beat sync, Daily Dash seed/course determinism, solver coverage of
// beat-placed patterns. Pure (Node); the game wiring is covered in
// tests/e2e/stepc.spec.js.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { P, M, simulate, solvable, PLAYER_SIZE, START_SPEED, MAX_SPEED, tempo } from "./stepc-sim.mjs";

const require = createRequire(import.meta.url);
const E = require("../../engine.js");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FULL = !!process.env.ND_FULL;

// ---------------------------------------------------------------- Daily seed
test("utcDate: UTC calendar date, boundaries and leap day", () => {
  assert.equal(E.utcDate(new Date("2026-12-01T23:59:59.999Z")), "2026-12-01");
  assert.equal(E.utcDate(new Date("2026-12-02T00:00:00.000Z")), "2026-12-02");
  // 8 pm in New York on Dec 1 is already Dec 2 in UTC; 7 am in Kiritimati (UTC+14) on Dec 2 is still Dec 1.
  assert.equal(E.utcDate(new Date("2026-12-01T20:00:00-05:00")), "2026-12-02");
  assert.equal(E.utcDate(new Date("2026-12-02T07:00:00+14:00")), "2026-12-01");
  assert.equal(E.utcDate(new Date("2028-02-29T12:00:00Z")), "2028-02-29");
  assert.equal(E.utcDate(new Date("2026-01-05T00:00:00Z")), "2026-01-05"); // zero padding
});

test("utcDate and the Daily course do not depend on the machine time zone", () => {
  const script = `
    const E = require(${JSON.stringify(join(ROOT, "engine.js"))});
    const P = require(${JSON.stringify(join(ROOT, "patterns.js"))});
    const out = [];
    for (const iso of ["2026-12-01T23:30:00Z", "2026-12-02T00:30:00Z", "2026-12-02T13:00:00Z", "2027-03-28T01:30:00Z", "2026-11-01T06:30:00Z"]) {
      const d = E.utcDate(new Date(iso));
      out.push(d + ":" + E.dailySeed(d) + ":" + P.dailyCourse(E.dailySeed(d)).ids(40).join(","));
    }
    process.stdout.write(JSON.stringify(out));`;
  const results = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata"]
    .map((TZ) => execFileSync(process.execPath, ["-e", script], { env: { ...process.env, TZ }, encoding: "utf8" }));
  for (const r of results) assert.equal(r, results[0]);
  assert.match(JSON.parse(results[0])[0], /^2026-12-01:/);
  assert.match(JSON.parse(results[0])[1], /^2026-12-02:/);
});

test("dailySeed: deterministic, uint32, distinct for every date in three years, rejects bad input", () => {
  assert.equal(E.dailySeed("2026-12-02"), E.dailySeed("2026-12-02"));
  const seen = new Map();
  const d = new Date("2026-01-01T12:00:00Z");
  for (let i = 0; i < 3 * 366; i++) {
    const s = E.utcDate(new Date(d.getTime() + i * 86400000));
    const v = E.dailySeed(s);
    assert.ok(Number.isInteger(v) && v > 0 && v <= 0xffffffff, s);
    assert.ok(!seen.has(v), `seed collision ${s} vs ${seen.get(v)}`);
    seen.set(v, s);
  }
  assert.throws(() => E.dailySeed("2026-12-2"));
  assert.throws(() => E.dailySeed(""));
  assert.throws(() => E.dailySeed(undefined));
});

test("dailyCourse: same date = identical course; neighbouring dates differ; independent of read order", () => {
  const seed = E.dailySeed("2026-12-02");
  const a = P.dailyCourse(seed), b = P.dailyCourse(seed);
  const full = a.ids(300);
  // b is read in a different order (random access first): same answers.
  const late = b.at(250);
  assert.deepEqual({ ...late }, { ...a.at(250) });
  assert.deepEqual(b.ids(300), full);
  for (let i = 0; i < 300; i++) assert.deepEqual(a.at(i), b.at(i));
  let differ = 0;
  for (const other of ["2026-12-01", "2026-12-03", "2027-12-02"]) {
    const o = P.dailyCourse(E.dailySeed(other)).ids(30);
    if (o.join() !== full.slice(0, 30).join()) differ++;
  }
  assert.equal(differ, 3);
});

test("dailyCourse: tiers only rise, the cap holds, no chunk twice in a row, breathers appear, every tier reached", () => {
  for (const date of ["2026-12-02", "2026-12-03", "2027-06-15"]) {
    const c = P.dailyCourse(E.dailySeed(date));
    let last = null, lastTier = 0, breathers = 0;
    const tiers = new Set();
    for (let i = 0; i < 200; i++) {
      const e = c.at(i);
      const ch = c.chunk(i);
      assert.ok(ch, `unknown chunk ${e.id}`);
      assert.ok(e.tier >= lastTier, "tier went down");
      lastTier = e.tier;
      tiers.add(e.tier);
      if (e.breather) { breathers++; continue; }
      assert.ok(ch.tier <= e.tier, `${ch.id} above tier ${e.tier}`);
      assert.notEqual(e.id, last);
      last = e.id;
      assert.ok(e.gap >= P.MIN_GAP && e.gap <= P.GAP_BASE[0] + P.GAP_JITTER);
    }
    assert.deepEqual([...tiers].sort(), [0, 1, 2, 3]);
    assert.ok(breathers >= 3, `only ${breathers} breathers`);
  }
});

test("Daily course is the same whatever the frame rate (sequence is index-based, not score-based)", () => {
  const c = P.dailyCourse(E.dailySeed("2026-12-02"));
  const pick = (i) => ({ chunk: c.chunk(i), gap: c.at(i).gap });
  const a = simulate({ seconds: 40, pick }).chunks.map((x) => x.id);
  const ids = c.ids(a.length);
  assert.deepEqual(a, ids);
});

// ---------------------------------------------------------------- Beat sync
test("beat grid matches the music: one beat per kick at tempoFor(speed)", () => {
  for (const v of [420, 600, 760, 1100]) {
    const bpm = tempo(v);
    assert.equal(M.beatSeconds(bpm), 60 / bpm);
    const kicks = [...Array(16).keys()].filter((s) => M.stepEvents("kick", s, 0).length);
    assert.deepEqual(kicks, [0, 4, 8, 12]); // beat = 4 sixteenth steps = 60/bpm s
  }
});

test("beat clock: ahead() projection equals ticking the clock forward, tempo changing at bar starts", () => {
  const f = (t) => 110 + t * 1.7; // a ramping tempo
  const c1 = P.createBeatClock(110), c2 = P.createBeatClock(110);
  c1.since = c2.since = 0.21; c1.beat = c2.beat = 2;
  const proj = c1.ahead(12, (t) => f(t));
  const seen = [];
  const dt = 1 / 2000;
  let t = 0, n = c2.count;
  while (t < 12) {
    c2.tick(dt, () => f(t + dt));
    t += dt;
    if (c2.count !== n) { n = c2.count; seen.push(t - c2.since); }
  }
  assert.equal(seen.length, proj.length);
  for (let i = 0; i < proj.length; i++) assert.ok(Math.abs(seen[i] - proj[i]) < 2e-3, `beat ${i}: ${seen[i]} vs ${proj[i]}`);
  // Bar structure: tempo only changes on every 4th beat.
  const gaps = proj.slice(1).map((x, i) => x - proj[i]);
  for (let i = 1; i < gaps.length; i++) {
    const barStart = (2 + i + 1) % 4 === 0; // beat index of proj[i]
    if (!barStart) assert.ok(Math.abs(gaps[i] - gaps[i - 1]) < 1e-9, `tempo changed mid-bar at ${i}`);
  }
});

test("beat clock lock() follows the music clock", () => {
  const c = P.createBeatClock(110);
  assert.equal(c.lock(null), false);
  assert.equal(c.lock({ bpm: 124.3, since: 0.1, beat: 3 }), true);
  assert.equal(c.bpm, 124.3); assert.equal(c.since, 0.1); assert.equal(c.beat, 3);
  assert.ok(Math.abs(c.nextIn() - (60 / 124.3 - 0.1)) < 1e-12);
  const m = M.create({ on: true });
  assert.equal(m.clock(), null); // no audio context: the game keeps its own clock
});

test("beatPlace: never closer than minX, lands exactly on a beat, at most one beat late", () => {
  const rng = E.mulberry32(5);
  for (let k = 0; k < 5000; k++) {
    const v = 210 + rng() * 900, acc = rng() < 0.3 ? 0 : 8 + rng() * 8, vmax = rng() < 0.5 ? 1100 : 550;
    const len = 60 / (110 + rng() * 18);
    const c = P.createBeatClock(60 / len); c.since = rng() * len * 0.999;
    const beats = c.ahead(12, () => 60 / len);
    const o = { minX: 1320 + rng() * 900, playerX: 120 + rng() * 200, v: Math.min(v, vmax), acc, vmax, beats, nextBeatIn: c.nextIn(), beatLen: len };
    const p = P.beatPlace(o);
    assert.ok(p.x >= o.minX - 1e-9);
    assert.ok(beats.some((b) => Math.abs(b - p.arrival) < 1e-9), "arrival not on a beat");
    assert.ok(p.arrival >= p.earliest - 1e-9 && p.arrival - p.earliest < len + 1e-9);
    assert.ok(Math.abs(P.arrivalTime(p.x - o.playerX, o.v, acc, vmax) - p.arrival) < 1e-6);
    // and the grid form agrees with the list form
    assert.ok(Math.abs(P.snapToBeat(p.earliest, o.nextBeatIn, len) - p.arrival) < 1e-9);
  }
});

test("arrivalTime and travelDistance invert each other, including hitting the speed cap", () => {
  for (const [v, acc, vmax] of [[420, 16, 1100], [1090, 16, 1100], [1100, 16, 1100], [210, 8, 550], [500, 0, 1100]]) {
    for (const d of [0, 10, 500, 2000, 9000]) {
      const t = P.arrivalTime(d, v, acc, vmax);
      assert.ok(Math.abs(P.travelDistance(t, v, acc, vmax) - d) < 1e-6, `${v},${acc},${d}`);
    }
  }
});

const SIMS = [
  { name: "ramp 420->1100", ramp: true, seconds: 90 },
  { name: "fixed 420", ramp: false, speed0: 420, seconds: 30 },
  { name: "fixed 760", ramp: false, speed0: 760, seconds: 30 },
  { name: "fixed 1100", ramp: false, speed0: 1100, seconds: 30 },
  { name: "ramp + slow-mo", ramp: true, slow: 0.5, seconds: 60 },
  { name: "phone 390x844", ramp: true, seconds: 60, W: 390, H: 844 },
];
for (const cfg of SIMS) {
  test(`in play (${cfg.name}): every pattern start reaches the player on a beat (< 3 ms), gaps never below MIN_GAP`, () => {
    for (const date of ["2026-12-02", "2026-12-25"]) {
      const c = P.dailyCourse(E.dailySeed(date));
      for (const phase0 of [0, 0.37, 0.93]) {
        const r = simulate({ ...cfg, phase0, pick: (i) => ({ chunk: c.chunk(i), gap: c.at(i).gap }) });
        assert.ok(r.crossings.length >= 15, `${r.crossings.length} crossings`);
        for (const x of r.crossings) assert.ok(x.offBeat < 0.003, `${x.id} ${(x.offBeat * 1000).toFixed(2)} ms off the beat`);
        for (let k = 1; k < r.chunks.length; k++) {
          const a = r.chunks[k - 1], b = r.chunks[k];
          const gapPx = b.wx - (a.wx + a.length * a.speed);
          assert.ok(gapPx >= P.MIN_GAP * a.speed - 1e-6, `${a.id}->${b.id} gap ${(gapPx / a.speed).toFixed(3)} s`);
        }
      }
    }
  });
}

test("beat placement keeps the old pacing on average (within a quarter beat)", () => {
  const c = P.dailyCourse(E.dailySeed("2026-12-02"));
  for (const v of [420, 760, 1100]) {
    const r = simulate({ ramp: false, speed0: v, seconds: 60, pick: (i) => ({ chunk: c.chunk(i), gap: c.at(i).gap }) });
    let extra = 0;
    for (let k = 1; k < r.chunks.length; k++) {
      const a = r.chunks[k - 1], b = r.chunks[k];
      extra += (b.wx - (a.wx + (a.length + a.gap) * v)) / v;
    }
    const mean = extra / (r.chunks.length - 1), beat = 60 / tempo(v);
    assert.ok(Math.abs(mean) < beat / 4, `@${v}: mean shift ${mean.toFixed(3)} s vs beat ${beat.toFixed(3)}`);
  }
});

// -------------------------------------------- Solver: beat-placed patterns
// Windows of two consecutive chunks exactly as the beat-synced spawner laid
// them out, solved at slow / mid / max speed, normal and slow-mo, desktop and
// phone. Default: every chunk follows three seeded-random predecessors
// (each chunk is checked as both first and second of a pair), slow-mo on
// desktop. ND_FULL=1 (npm run test:stepc): every ordered pair, slow-mo on both
// layouts, more Daily dates and chunks.
function windowObstacles(a, b, W, speed, slow = 1) {
  // Lay both chunks out in world coordinates as of a's spawn frame; b spawned
  // later, so its animated hazards start with a negative age (phase-exact).
  const all = [...a.obstacles.map((o) => ({ ...o, age: 0 })),
    ...b.obstacles.map((o) => ({ ...o, age: -(b.t0 - a.t0) * slow }))];
  if (!all.length) return all;
  const first = Math.min(...all.map((o) => o.ox));
  const shift = W * 0.22 + PLAYER_SIZE + speed * 0.7 - first; // first hazard 0.7 s away, as in patterns.test
  return all.map((o) => ({ ...o, x: o.ox + shift }));
}
function sequenceFor(seed) {
  const rng = E.mulberry32(seed);
  if (FULL) {
    const seq = [];
    for (const a of P.CHUNKS) for (const b of P.CHUNKS) seq.push(a, b);
    return { seq, pairs: (r) => r.chunks.filter((_, i) => i % 2 === 1).map((b, j) => [r.chunks[2 * j], b]) };
  }
  const seq = [];
  for (let rep = 0; rep < (FULL ? 3 : 1); rep++) {
    const order = [...P.CHUNKS].map((c) => [rng(), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    seq.push(...order);
  }
  return { seq, pairs: (r) => r.chunks.slice(1).map((b, i) => [r.chunks[i], b]) };
}
const LAYOUTS = [{ name: "desktop", W: 1280, H: 720 }, { name: "phone", W: 390, H: 844 }];
for (const L of LAYOUTS) {
  test(`solver: beat-placed chunk pairs are clearable at 420/760/1100, normal and slow-mo (${L.name})`, () => {
    const fails = [];
    let solved = 0;
    for (const speed of [START_SPEED, 760, MAX_SPEED]) {
      for (const slow of FULL || L.name === "desktop" ? [1, 0.5] : [1]) {
        const { seq, pairs } = sequenceFor(speed + slow * 10 + L.W);
        // Tightest legal gap at this tier floor, so the beat snap is tested at its worst.
        const r = simulate({ W: L.W, H: L.H, ramp: false, speed0: speed, slow, seconds: 400 * (FULL ? 12 : 1), collect: false,
          phase0: 0.5, pick: (i) => ({ chunk: seq[i % seq.length], gap: P.MIN_GAP }) });
        const want = FULL ? P.CHUNKS.length ** 2 : seq.length - 1;
        const ps = pairs(r).slice(0, want);
        assert.ok(ps.length >= want, `only ${ps.length} pairs simulated`);
        for (const [a, b] of ps) {
          const obs = windowObstacles(a, b, L.W, speed, slow);
          if (!obs.length) continue;
          solved++;
          if (!solvable(obs, { W: L.W, groundY: r.groundY, speed, slow, inputEvery: FULL ? 3 : 2, maxFrames: 1400 })) {
            fails.push(`${a.id} -> ${b.id} @${speed}${slow < 1 ? " slow-mo" : ""}`);
          }
        }
      }
    }
    assert.ok(solved > 0);
    assert.deepEqual(fails, []);
  });
}

test("solver: the opening chunks of Daily courses are clearable as beat-placed (3 speeds)", () => {
  const fails = [];
  for (const date of FULL ? ["2026-12-02", "2026-12-03", "2026-12-04", "2027-02-28", "2027-07-14"] : ["2026-12-02", "2026-12-03"]) {
    const c = P.dailyCourse(E.dailySeed(date));
    for (const speed of [START_SPEED, 760, MAX_SPEED]) {
      const r = simulate({ ramp: false, speed0: speed, seconds: 120, collect: false, phase0: 0.2,
        pick: (i) => ({ chunk: c.chunk(i), gap: c.at(i).gap }) });
      const ch = r.chunks.slice(0, FULL ? 60 : 20);
      for (let k = 1; k < ch.length; k++) {
        const obs = windowObstacles(ch[k - 1], ch[k], 1280, speed);
        if (obs.length && !solvable(obs, { W: 1280, groundY: r.groundY, speed, maxFrames: 1400 })) fails.push(`${date} #${k} ${ch[k - 1].id}->${ch[k].id} @${speed}`);
      }
    }
  }
  assert.deepEqual(fails, []);
});
