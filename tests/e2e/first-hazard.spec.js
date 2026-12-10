// @ts-check
const { test, expect } = require("@playwright/test");

// N-005: the first chunk of every (non-tutorial) run is exactly one spike.
test.beforeEach(async ({ page }) => {
  await page.goto("/index.html?test=1");
  await page.waitForFunction(() => !!window.NeonDashTest);
});

for (const seed of [1, 2, 3, 7, 42]) {
  test(`N-005: first hazard is one spike (seed ${seed})`, async ({ page }) => {
    const r = await page.evaluate((s) => {
      const t = window.NeonDashTest;
      t.setAutoTutorial(false);
      t.seed(s);
      t.start();
      t.clearObstacles();
      for (let i = 0; i < 120 && t.obstacleTypes().length === 0; i++) t.step(1);
      return { id: t.lastChunkId(), types: t.obstacleTypes() };
    }, seed);
    expect(r.id).toBe("spike1");
    expect(r.types).toEqual(["spikes"]);
  });
}

test("N-005: second run also starts with one spike", async ({ page }) => {
  const r = await page.evaluate(() => {
    const t = window.NeonDashTest;
    t.setAutoTutorial(false);
    t.seed(5);
    const out = [];
    for (let run = 0; run < 2; run++) {
      t.start(); t.clearObstacles();
      for (let i = 0; i < 120 && t.obstacleTypes().length === 0; i++) t.step(1);
      out.push(t.lastChunkId());
    }
    return out;
  });
  expect(r).toEqual(["spike1", "spike1"]);
});
