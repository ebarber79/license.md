// Step C test helpers (not a test file): the clearability solver from
// patterns.test.mjs (same search, same physics) plus a pure simulation of the
// game's beat-synced spawner built only from NeonPatterns functions.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const P = require("../../patterns.js");
export const M = require("../../music.js");

export const PLAYER_SIZE = 46, START_SPEED = 420, MAX_SPEED = 1100, SPEED_RAMP = 16, DT = 1 / 60;
export const SPAWN_PAD = 40;

export function makePlayer(W, groundY) {
  return { x: W * 0.22, y: groundY - PLAYER_SIZE, vy: 0, size: PLAYER_SIZE, onGround: true, jumps: 0, coyote: 0 };
}

// Identical to solvable() in patterns.test.mjs.
export function solvable(obstacles, { W, groundY, speed, slow = 1, maxFrames = 900, inputEvery = 2 }) {
  let states = [makePlayer(W, groundY)];
  const obs = obstacles.map((o) => ({ ...o }));
  const ws = speed * slow;
  for (let f = 0; f < maxFrames; f++) {
    for (const o of obs) { o.x -= ws * DT; o.age += DT * slow; }
    const next = new Map();
    for (const s of states) {
      for (const press of f % inputEvery === 0 ? [false, true] : [false]) {
        const p = { ...s };
        if (press && P.tryJump(p) === 0) continue;
        if (P.stepPlayer(p, DT, groundY, obs) === "fell") continue;
        let dead = false;
        for (const o of obs) {
          const r = P.interact(o, p, groundY);
          if (r === "hit") { dead = true; break; }
          if (r === "launch") P.launch(p);
        }
        if (dead) continue;
        const key = `${Math.round(p.y / 3)},${Math.round(p.vy / 60)},${p.jumps},${p.onGround ? 1 : 0},${p.coyote > 0 ? 1 : 0}`;
        if (!next.has(key)) next.set(key, p);
      }
    }
    states = [...next.values()];
    if (!states.length) return false;
    const px = states[0].x;
    if (obs.every((o) => o.x + o.w < px - 4)) return true;
  }
  return true;
}

export const tempo = (v) => M.tempoFor({ mode: "run", speed: v });

// Simulate the game's spawner (same rules as spawnChunk/update in game.js):
// world scrolls at speed*slow, the beat clock mirrors the music, a chunk
// spawns once nextWant - half a beat reaches the edge and is beat-placed from
// max(edge, nextMin). Returns every placed chunk and every frame on which a
// chunk's first item crossed the player's centre, with the beat phase then.
export function simulate({ W = 1280, H = 720, seconds = 30, speed0 = START_SPEED, ramp = true, slow = 1,
  pick, phase0 = 0, collect = true }) {
  const groundY = H * 0.82;
  const player = makePlayer(W, groundY);
  const pcx = player.x + player.size / 2;
  let speed = speed0;
  const clock = P.createBeatClock(tempo(speed));
  clock.since = phase0 * clock.len();
  let nextWant = W + SPAWN_PAD + 0.8 * speed, nextMin = nextWant;
  const starts = [], chunks = [], obstacles = [], crossings = [];
  let i = 0, t = 0, scrolled = 0; // scrolled: world distance so far, so chunk positions compare across frames
  // Same order as update() in game.js: ramp, scroll the spawn markers, tick
  // the beat clock, maybe spawn (one frame further out, because obstacles move
  // later in the same update), then move obstacles.
  for (let f = 0; f < seconds / DT; f++) {
    const dt = DT;
    if (ramp) speed = Math.min(MAX_SPEED, speed + SPEED_RAMP * dt);
    const ws = speed * slow;
    nextWant -= ws * dt; nextMin -= ws * dt; scrolled += ws * dt;
    clock.tick(dt, () => tempo(speed));
    t += dt;
    if (nextWant - 0.5 * clock.len() * ws <= W + SPAWN_PAD) {
      const chunk = pick(i++);
      const acc = !ramp || speed >= MAX_SPEED ? 0 : SPEED_RAMP * slow;
      const minX = Math.max(W + SPAWN_PAD, nextMin);
      const horizon = P.arrivalTime(minX - pcx, ws, acc, MAX_SPEED * slow) + 2;
      const beats = clock.ahead(horizon, (tt) => tempo(ramp ? Math.min(MAX_SPEED, speed + SPEED_RAMP * tt) : speed));
      const place = P.beatPlace({ minX, playerX: pcx, v: ws, acc, vmax: MAX_SPEED * slow, beats, nextBeatIn: clock.nextIn(), beatLen: clock.len() });
      const built = P.buildChunk(chunk.chunk, speed, place.x + ws * dt, groundY);
      // wx / ox: world coordinates (screen x + distance scrolled so far), t0: spawn time,
      // so obstacles of chunks spawned on different frames can be laid out together.
      chunks.push({ id: chunk.chunk.id, x: place.x, wx: place.x + scrolled, t0: t, minX, speed, gap: chunk.gap, length: built.length,
        obstacles: built.obstacles.map((o) => ({ ...o, x: o.x - ws * dt, ox: o.x - ws * dt + scrolled })) });
      if (collect) obstacles.push(...built.obstacles);
      if (built.obstacles.length) starts.push({ id: chunk.chunk.id, x: place.x + ws * dt });
      const sp = P.nextSpacing(built.length, chunk.gap, speed);
      nextMin = place.x + sp.min; nextWant = place.x + sp.want;
    }
    for (const o of obstacles) o.x -= ws * dt;
    for (const s of starts) {
      const before = s.x;
      s.x -= ws * dt;
      if (!s.crossed && s.x <= pcx && before > pcx) {
        s.crossed = true;
        const frac = (before - pcx) / (ws * dt);       // share of this frame before the crossing
        const len = clock.len();
        const since = clock.since - dt + frac * dt;    // clock is at the end of the frame
        const m = ((since % len) + len) % len;
        crossings.push({ id: s.id, t: t - dt + frac * dt, offBeat: Math.min(m, len - m), len });
      }
    }
  }
  return { chunks, crossings, groundY, W, pcx };
}
