// @ts-check
// Step C: beat sync, Daily Dash, instant retry.
const { test, expect } = require("@playwright/test");

async function load(page, query = "?test=1") {
  await page.addInitScript(() => localStorage.setItem("neondash.tutorialDone", "1"));
  await page.goto("/index.html" + query);
  await page.waitForFunction(() => !!window.NeonDashTest);
  await page.evaluate(() => { window.NeonDashTest.setAutoTutorial(false); window.NeonDashTest.seed(7); });
}
const state = (page) => page.evaluate(() => window.NeonDashTest.getState());
const die = (page) => page.evaluate(() => {
  const t = window.NeonDashTest;
  t.giveShield(0); t.clearObstacles(); t.spawnSpikeAhead(); t.step(10);
});

test.describe("ND-STEPC beat sync", () => {
  test("in the running game every pattern start reaches the player on a beat", async ({ page }) => {
    await load(page);
    const r = await page.evaluate(() => {
      const t = window.NeonDashTest;
      t.start(); t.ghost(true);
      const s0 = t.getState();
      const pcx = s0.player.x + s0.player.size / 2;
      const dt = 1 / 60, out = [];
      let prev = [];
      for (let f = 0; f < 60 * 45; f++) {
        t.step(1, dt);
        const b = t.beat();
        const now = t.chunkStarts().map((o) => o.x);
        for (const x of now) {
          if (x > pcx) continue;
          // The same obstacle one frame ago: the closest previous start just right of it.
          const p = prev.filter((q) => q > pcx && q - x < 40).sort((a, c) => a - c)[0];
          if (p === undefined) continue;
          const frac = (p - pcx) / (p - x);
          const since = b.since - dt + frac * dt;
          const m = ((since % b.len) + b.len) % b.len;
          out.push(Math.min(m, b.len - m));
        }
        prev = now;
      }
      return { off: out, speed: t.getState().speed, state: t.getState().state };
    });
    expect(r.state).toBe("playing");
    expect(r.off.length).toBeGreaterThanOrEqual(15);
    expect(Math.max(...r.off)).toBeLessThan(0.004); // 4 ms: within a frame-quarter of the beat
    expect(r.speed).toBeGreaterThan(900); // the ramp was covered, not just the start speed
  });

  test("beat clock locks to the music clock when music plays (real loop)", async ({ page }) => {
    await load(page);
    await page.locator("#start-btn").click();
    await page.waitForTimeout(1500);
    const b = await page.evaluate(() => window.NeonDashTest.beat());
    expect(b.bpm).toBeGreaterThan(60);
    expect(b.len).toBeCloseTo(60 / b.bpm, 6);
    expect(b.count).toBeGreaterThan(0);
  });
});

test.describe("ND-STEPC Daily Dash", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/index.html?test=1");
    await page.evaluate(() => localStorage.clear());
    await load(page);
  });

  test("same UTC date = same course; a different date = a different course", async ({ page }) => {
    const run = (iso) => page.evaluate((iso) => {
      const t = window.NeonDashTest;
      t.setDate(iso); t.startDaily(); t.ghost(true); t.step(60 * 40);
      const d = t.daily(); t.ghost(false);
      return d;
    }, iso);
    const a = await run("2026-12-02T00:00:01Z");
    const b = await run("2026-12-02T23:59:59Z");
    const c = await run("2026-12-03T00:00:00Z");
    expect(a.date).toBe("2026-12-02");
    expect(c.date).toBe("2026-12-03");
    expect(a.seed).toBe(b.seed);
    expect(a.ids.length).toBeGreaterThan(10);
    const n = Math.min(a.ids.length, b.ids.length);
    expect(b.ids.slice(0, n)).toEqual(a.ids.slice(0, n));
    expect(c.ids.slice(0, n)).not.toEqual(a.ids.slice(0, n));
  });

  test("separate Daily best and tries; the endless best is untouched", async ({ page }) => {
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-02T12:00:00Z"));
    await page.evaluate(() => { const t = window.NeonDashTest; t.start(); t.setScore(50); });
    await die(page);
    const endlessBest = (await state(page)).best;
    expect(endlessBest).toBeGreaterThanOrEqual(50);
    await page.evaluate(() => { const t = window.NeonDashTest; t.startDaily(); t.setScore(20); });
    await die(page);
    let rec = await page.evaluate(() => window.NeonDashTest.dailyRecord("2026-12-02"));
    expect(rec.best).toBeGreaterThanOrEqual(20);
    expect(rec.tries).toBe(1);
    expect((await state(page)).best).toBe(endlessBest);
    const first = rec.best;
    await page.evaluate(() => { const t = window.NeonDashTest; t.startDaily(); t.setScore(5); });
    await die(page);
    rec = await page.evaluate(() => window.NeonDashTest.dailyRecord("2026-12-02"));
    expect(rec.tries).toBe(2);
    expect(rec.best).toBe(first); // a worse try doesn't lower the best
    // A new UTC day starts fresh; the menu shows it.
    expect(await page.evaluate(() => window.NeonDashTest.dailyRecord("2026-12-03"))).toEqual({ date: "2026-12-03", best: 0, tries: 0 });
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-02T12:00:00Z"));
    await expect(page.locator("#daily-meta")).toHaveText("best " + first);
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-03T00:00:00Z"));
    await expect(page.locator("#daily-meta")).toHaveText("new course");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("neondash.daily")).date)).toBe("2026-12-02");
  });

  test("result card: canvas-drawn, share text, web build has the copy button", async ({ page }) => {
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-02T12:00:00Z"));
    await page.evaluate(() => { const t = window.NeonDashTest; t.startDaily(); t.ghost(true); t.step(60 * 12); t.ghost(false); });
    await die(page);
    await expect(page.locator("#gameover-screen")).toBeVisible();
    await expect(page.locator("#daily-result")).toBeVisible();
    await expect(page.locator("#gameover-screen .gameover-title")).toHaveText("DAILY DASH");
    await expect(page.locator("#restart-btn")).toHaveText("RETRY DAILY");
    const painted = await page.evaluate(() => {
      const c = /** @type {HTMLCanvasElement} */ (document.getElementById("daily-card"));
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let lit = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++;
      return lit / (c.width * c.height);
    });
    expect(painted).toBeGreaterThan(0.5);
    const text = await page.evaluate(() => window.NeonDashTest.dailyShareText());
    expect(text).toMatch(/^Neon Dash Daily 2026-12-02: \d+/);
    expect(text).toMatch(/best \d+ in 1 try\n/);
    expect(text).toMatch(/💥$/);
    expect(text).not.toMatch(/players|rank|rating/i); // no invented counts
    await expect(page.locator("#daily-share-btn")).toBeVisible();
    // Endless game over goes back to the normal screen.
    await page.evaluate(() => window.NeonDashTest.start());
    await die(page);
    await expect(page.locator("#daily-result")).toBeHidden();
    await expect(page.locator("#gameover-screen .gameover-title")).toHaveText("GAME OVER");
    await expect(page.locator("#restart-btn")).toHaveText("PLAY AGAIN");
  });

  test("copy result uses the clipboard when there is no share sheet", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); });
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-02T12:00:00Z"));
    await page.evaluate(() => window.NeonDashTest.startDaily());
    await die(page);
    expect(await page.evaluate(() => window.NeonDashTest.shareDaily())).toBe(true);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain("Neon Dash Daily 2026-12-02");
    expect(clip).toMatch(/https:\/\//);
  });

  test("the Daily button starts the Daily run; RETRY DAILY replays the same course", async ({ page }) => {
    await page.evaluate(() => window.NeonDashTest.setDate("2026-12-02T12:00:00Z"));
    await page.locator("#daily-btn").click();
    await expect(page.locator("#hud")).toBeVisible();
    const d1 = await page.evaluate(() => { const t = window.NeonDashTest; t.ghost(true); t.step(60 * 20); t.ghost(false); return t.daily(); });
    await die(page);
    await page.waitForTimeout(400);
    await page.locator("#restart-btn").click();
    const d2 = await page.evaluate(() => { const t = window.NeonDashTest; t.ghost(true); t.step(60 * 20); t.ghost(false); return t.daily(); });
    expect(d2.date).toBe("2026-12-02");
    const n = Math.min(d1.ids.length, d2.ids.length);
    expect(d2.ids.slice(0, n)).toEqual(d1.ids.slice(0, n));
  });
});

test.describe("ND-STEPC instant retry", () => {
  test.beforeEach(async ({ page }) => { await load(page); });

  test("one key press: crash to running again in under 1 s, no menu", async ({ page }) => {
    await page.evaluate(() => window.NeonDashTest.start());
    await die(page);
    expect((await state(page)).state).toBe("over");
    // Too early (right after the crash) is ignored: a panicked jump doesn't skip the screen.
    await page.keyboard.press("Space");
    expect((await state(page)).state).toBe("over");
    await page.waitForFunction(() => window.NeonDashTest.retryReady());
    await page.keyboard.press("Space");
    const s = await state(page);
    expect(s.state).toBe("playing");
    await expect(page.locator("#start-screen")).toBeHidden();
    const ms = await page.evaluate(() => window.NeonDashTest.lastRetryMs());
    const inputMs = await page.evaluate(() => window.NeonDashTest.lastRetryInputMs());
    expect(ms).toBeLessThan(1000);
    expect(inputMs).toBeLessThan(100);
  });

  test("one tap on the game-over screen retries; taps on buttons don't", async ({ page }) => {
    await page.evaluate(() => window.NeonDashTest.start());
    await die(page);
    await page.waitForFunction(() => window.NeonDashTest.retryReady());
    // A tap on MENU goes to the menu, not a retry.
    await page.locator("#menu-btn").click();
    await expect(page.locator("#start-screen")).toBeVisible();
    await page.evaluate(() => window.NeonDashTest.start());
    await die(page);
    await page.waitForFunction(() => window.NeonDashTest.retryReady());
    const box = await page.locator("#gameover-screen .gameover-title").boundingBox();
    await page.mouse.click(box.x + 4, box.y + box.height / 2);
    expect((await state(page)).state).toBe("playing");
    expect(await page.evaluate(() => window.NeonDashTest.lastRetryMs())).toBeLessThan(1000);
  });

  test("Enter / R also retry; other keys and held keys don't", async ({ page }) => {
    for (const key of ["Enter", "r"]) {
      await page.evaluate(() => window.NeonDashTest.start());
      await die(page);
      await page.waitForFunction(() => window.NeonDashTest.retryReady());
      await page.keyboard.press("x");
      expect((await state(page)).state).toBe("over");
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", repeat: true, bubbles: true })));
      expect((await state(page)).state).toBe("over");
      await page.keyboard.press(key);
      expect((await state(page)).state).toBe("playing");
    }
  });

  test("Daily retry stays in Daily mode", async ({ page }) => {
    await page.evaluate(() => { const t = window.NeonDashTest; t.setDate("2026-12-02T12:00:00Z"); t.startDaily(); });
    await die(page);
    await page.waitForFunction(() => window.NeonDashTest.retryReady());
    await page.keyboard.press("Space");
    expect((await state(page)).state).toBe("playing");
    expect((await page.evaluate(() => window.NeonDashTest.daily())).date).toBe("2026-12-02");
    expect(await page.evaluate(() => window.NeonDashTest.dailyRecord("2026-12-02").tries)).toBe(1);
  });

  test("ad flow: every 3rd replay still shows the break, input is ignored while it plays", async ({ page }) => {
    await page.evaluate(() => {
      window.__breaks = 0;
      window.NeonAds.commercialBreak = () => { window.__breaks++; return new Promise((r) => { window.__endBreak = r; }); };
    });
    await page.evaluate(() => window.NeonDashTest.start());
    for (let i = 0; i < 2; i++) {
      await die(page);
      await page.waitForFunction(() => window.NeonDashTest.retryReady());
      await page.keyboard.press("Space");
      expect((await state(page)).state).toBe("playing");
    }
    expect(await page.evaluate(() => window.__breaks)).toBe(0);
    await die(page); // run 3 over -> this replay gets the break
    await page.waitForFunction(() => window.NeonDashTest.retryReady());
    await page.keyboard.press("Space");
    await page.waitForFunction(() => window.__breaks === 1);
    expect((await state(page)).state).toBe("over");
    expect(await page.evaluate(() => window.NeonDashTest.retryReady())).toBe(false); // ad in flight
    await page.keyboard.press("Space"); // ignored: no second break, no double start
    expect(await page.evaluate(() => window.__breaks)).toBe(1);
    await page.evaluate(() => document.getElementById("restart-btn").click()); // PLAY AGAIN mid-ad: ignored too
    expect(await page.evaluate(() => window.__breaks)).toBe(1);
    await page.evaluate(() => window.__endBreak());
    await page.waitForFunction(() => window.NeonDashTest.getState().state === "playing");
    expect(await page.evaluate(() => window.__breaks)).toBe(1);
  });

  test("revive offer cap is unchanged: Continue is offered at most once per 3 minutes", async ({ page }) => {
    const src = await page.evaluate(() => fetch("/game.js").then((r) => r.text()));
    expect(src).toContain("const REVIVE_OFFER_GAP_MS = 3 * 60 * 1000;");
  });
});

// Daily game over fits one screen at the Step B viewports.
for (const vp of [{ width: 360, height: 640 }, { width: 667, height: 375 }, { width: 915, height: 412 }, { width: 1280, height: 720 }]) {
  test.describe(`ND-STEPC Daily layout ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    test("menu with Daily button + Daily game over: no overlaps, no scroll", async ({ page }) => {
      await load(page);
      const overlaps = (sels) => page.evaluate((sels) => {
        const box = {};
        for (const q of sels) { const e = document.querySelector(q); if (!e) continue; const st = getComputedStyle(e); const r = e.getBoundingClientRect();
          if (st.display === "none" || st.visibility === "hidden" || r.width === 0 || e.closest(".hidden")) continue; box[q] = r; }
        const out = []; const ks = Object.keys(box);
        for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = box[ks[i]], c = box[ks[j]];
          if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(ks[i] + " x " + ks[j]); }
        return out;
      }, sels);
      await expect(page.locator("#daily-btn")).toBeVisible();
      expect(await overlaps(["#start-screen .title", "#start-screen .tagline", "#start-btn", "#daily-btn", "#start-screen .hint", ".menu-tabs", ".menu-links", "#mute-btn", "#music-btn"])).toEqual([]);
      expect(await page.evaluate(() => { const s = document.getElementById("start-screen"); return s.scrollHeight > s.clientHeight + 1; })).toBe(false);
      await page.evaluate(() => { const t = window.NeonDashTest; t.setDate("2026-12-02T12:00:00Z"); t.startDaily(); t.ghost(true); t.step(60 * 10); t.ghost(false); });
      await die(page);
      await expect(page.locator("#daily-result")).toBeVisible();
      await page.waitForTimeout(600);
      expect(await overlaps(["#gameover-screen .gameover-title", "#gameover-screen .results", "#daily-card", "#daily-share-btn", "#revive-btn", "#restart-btn", "#menu-btn", "#mute-btn", "#music-btn", "#boost-over"])).toEqual([]);
      // The title stays on one line (no "DAILY / DASH" split).
      const title = await page.evaluate(() => { const e = document.querySelector("#gameover-screen .gameover-title");
        return { h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).fontSize), sw: e.scrollWidth, cw: e.clientWidth }; });
      expect(title.h).toBeLessThan(title.lh * 1.9);
      expect(title.sw).toBeLessThanOrEqual(title.cw + 1);
      const fit = await page.evaluate(() => { const s = document.getElementById("gameover-screen");
        return { scrolls: s.scrollHeight > s.clientHeight + 1, menuBottom: document.getElementById("menu-btn").getBoundingClientRect().bottom, h: innerHeight }; });
      expect(fit.scrolls).toBe(false);
      expect(fit.menuBottom).toBeLessThanOrEqual(fit.h);
      await page.screenshot({ path: `test-results/stepc-daily-${vp.width}x${vp.height}.png` });
    });
  });
}
