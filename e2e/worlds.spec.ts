import { expect, test, type Page } from '@playwright/test';

/**
 * The worlds that need no footage: the Map Drive on real road geometry and the
 * street photo drive. Both run against the in-page demo host. The map test
 * fetches free tiles from the internet; it is skipped when they are unreachable.
 */

async function bookFirstJourney(page: Page) {
  await page.locator('.picker.show .card').first().getByRole('button', { name: /Get Ticket/i }).click();
  await page.getByLabel('Journey objective').fill('Worlds smoke test');
  await page.getByRole('button', { name: 'Depart now' }).click();
  await expect(page.locator('.picker')).not.toHaveClass(/show/);
}

test('the Map Drive puts the car on the real road and fetches tiles', async ({ page }) => {
  // A CI runner draws the map without a GPU: this test took 46 to 52 s of the usual 60 there, and the page can
  // be too busy drawing to answer for seconds at a time. Three times the room.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const tiles = page.waitForResponse((r) => /tiles\.openfreemap\.org\/.*\.pbf|elevation-tiles-prod/.test(r.url()) && r.status() === 200, { timeout: 30_000 }).catch(() => null);
  await page.goto('/?fresh&autopilot=0&world=map&speed=20');
  await bookFirstJourney(page);
  await expect(page.locator('.world-map .maplibregl-canvas')).toBeVisible();
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'map');
  const tile = await tiles;
  test.skip(!tile, 'map tiles unreachable from this machine');
  // The car marker sits on the route and the camera has left the world view.
  await expect(page.locator('.map-car')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).vibehabitat.world?.stats.fps ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'test-results/world-map.png' });
  // Switching back to the scenic drive restores the three.js renderer.
  await page.evaluate(() => (window as any).vibehabitat.updatePrefs((p: any) => (p.world = 'procedural')));
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'procedural');
  await expect(page.locator('.world-procedural canvas')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the street photo drive asks for a Mapillary token and shows nothing else', async ({ page }) => {
  await page.goto('/?fresh&autopilot=0&world=street');
  await bookFirstJourney(page);
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'street');
  await expect(page.locator('.world-street.has-note .world-note')).toContainText('Mapillary client token');
  await expect(page.locator('.world-credit')).toBeVisible();
  // Settings › World offers the three stages and the token field.
  await page.keyboard.press('s');
  await expect(page.getByRole('group', { name: 'Stage' })).toBeVisible();
  await expect(page.getByLabel(/Mapillary client token/)).toBeVisible();
});

test('the Widget Factory is a world, not a tour: its pack brings the factory stage', async ({ page }) => {
  await page.goto('/?fresh&autopilot=0');
  const card = page.locator('.picker.show .card', { has: page.locator('h3', { hasText: 'Widget Factory' }) });
  await card.getByRole('button', { name: /Get Ticket/i }).click();
  await page.getByLabel('Journey objective').fill('A shift');
  await page.getByRole('button', { name: 'Depart now' }).click();
  // The pack's world page runs in a sandboxed frame; its stats arrive over postMessage.
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'html');
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world-pack', 'widget-factory');
  const frame = page.locator('.world-html iframe[name="vt-world"]');
  await expect(frame).toBeVisible();
  expect(await frame.getAttribute('sandbox')).toBe('allow-scripts');
  await expect(page.frameLocator('iframe[name="vt-world"]').locator('canvas#line')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => (window as any).vibehabitat.world?.stats.fps ?? 0), { timeout: 15_000 }).toBeGreaterThan(0);
  // Back on the board, the current tour's card is marked and offers to end the tour instead of a ticket.
  await page.keyboard.press('g');
  await expect(card).toHaveClass(/current/);
  await expect(card.getByRole('button', { name: 'End tour here' })).toBeVisible();
  await expect(page.locator('.picker.show .card').first().getByRole('button', { name: 'Get Ticket' })).toBeVisible();
  await page.screenshot({ path: 'test-results/world-factory-board.png' });
});

test('the Harvest Garden is the second pack world: it runs in its own frame and grows with the journey', async ({ page }) => {
  await page.goto('/?fresh&autopilot=0&speed=50');
  const card = page.locator('.picker.show .card', { has: page.locator('h3', { hasText: 'Harvest Garden' }) });
  await card.getByRole('button', { name: /Get Ticket/i }).click();
  await page.getByLabel('Journey objective').fill('A season');
  await page.getByRole('button', { name: 'Depart now' }).click();
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world-pack', 'harvest-garden');
  // Software WebGL, as here, is no graphics chip: the flat garden.
  await expect(page.frameLocator('iframe[name="vt-world"]').locator('canvas#garden')).toBeVisible({ timeout: 15_000 });
  await expect(page.frameLocator('iframe[name="vt-world"]').locator('canvas#garden3d')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any).vibehabitat.world?.stats.fps ?? 0), { timeout: 15_000 }).toBeGreaterThan(0);
  // Over a pack world the dash folds away to the bell and the badges; the toggle brings it back.
  await expect(page.locator('.cockpit')).toHaveClass(/hud-collapsed/);
  await page.locator('.hud-toggle').click();
  await expect(page.locator('.cockpit')).not.toHaveClass(/hud-collapsed/);
  await page.screenshot({ path: 'test-results/world-garden.png' });
});

test('the Harvest Garden in 3D runs in the same frame, and Low GPU mode swaps it for the flat one on the spot', async ({ page }) => {
  // Drawn by the processor here: a small window and the least detail.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Harvest Garden|THREE|Content Security|GL_INVALID/.test(m.text()) && !/KHR_parallel/.test(m.text()) && m.type() !== 'log') errors.push(m.text()); });
  await page.setViewportSize({ width: 640, height: 420 });
  await page.addInitScript(() => ((window as any).GARDEN_LAB = { tier: 3 }));
  await page.goto('/?fresh&autopilot=0&speed=50');
  const card = page.locator('.picker.show .card', { has: page.locator('h3', { hasText: 'Harvest Garden' }) });
  await card.getByRole('button', { name: /Get Ticket/i }).click();
  await page.getByLabel('Journey objective').fill('A season');
  await page.getByRole('button', { name: 'Depart now' }).click();
  const frame = page.frameLocator('iframe[name="vt-world"]');
  await expect(frame.locator('canvas#garden3d.up')).toBeVisible({ timeout: 60_000 });
  await expect(frame.locator('canvas#garden')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).vibehabitat.world?.stats.fps ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/world-garden-3d.png' });
  // Each level of detail, reached from another as on a machine that can't keep up, draws without a graphics error.
  for (const [tier, width] of [[1, 420], [3, 520], [1, 640], [3, 420], [2, 520]]) {
    await page.frame('vt-world')!.evaluate((t) => ((window as any).GARDEN_LAB.tier = t), tier);
    await page.setViewportSize({ width, height: 420 });
    await page.waitForTimeout(2000);
  }
  await page.evaluate(() => (window as any).vibehabitat.updatePrefs((p: any) => (p.lowGpu = true)));
  await expect(frame.locator('canvas#garden')).toBeVisible();
  await expect(frame.locator('canvas#garden3d')).toHaveCount(0);
  await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'html');
  expect(errors).toEqual([]);
});

for (const kind of ['flat', '3D']) {
  test(`the ${kind} Harvest Garden is still there after a while in Work Mode`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 640, height: 420 });
    if (kind === '3D') await page.addInitScript(() => ((window as any).GARDEN_LAB = { tier: 3 }));
    await page.goto('/?fresh&autopilot=0&speed=50');
    const card = page.locator('.picker.show .card', { has: page.locator('h3', { hasText: 'Harvest Garden' }) });
    await card.getByRole('button', { name: /Get Ticket/i }).click();
    await page.getByLabel('Journey objective').fill('A season');
    await page.getByRole('button', { name: 'Depart now' }).click();
    await expect(page.frameLocator('iframe[name="vt-world"]').locator(kind === '3D' ? 'canvas#garden3d.up' : 'canvas#garden')).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => (window as any).vibehabitat.updatePrefs((p: any) => (p.mode = 'work')));
    // Six seconds without a word and the display takes a world for hung.
    await page.waitForTimeout(8_500);
    await expect(page.locator('#vibehabitat')).toHaveAttribute('data-world', 'html');
    const { fps } = await page.evaluate(() => (window as any).vibehabitat.world.stats);
    expect(fps).toBeGreaterThan(0);
    expect(fps).toBeLessThanOrEqual(8);
  });
}
