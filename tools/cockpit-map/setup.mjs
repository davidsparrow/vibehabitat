// Steps that put the demo (or the CLI companion) into a state worth a picture.

/**
 * Books a destination on the board and departs: the first one, or the pack with this title. A journey already
 * under way (the companion keeps one) is kept.
 */
export async function depart(page, objective = 'Onboarding flow', pack) {
  const board = page.locator('.picker.show .card').first();
  if (!(await board.waitFor({ timeout: 4_000 }).then(() => true, () => false))) return;
  if (pack) {
    const card = page.locator(`.picker.show .card[aria-label^="${pack},"]`);
    await card.scrollIntoViewIfNeeded();
    await card.click();
  } else await board.getByRole('button', { name: /Get ticket/i }).click();
  await page.getByLabel('Journey objective').fill(objective);
  await page.getByRole('button', { name: 'Depart now' }).click();
  await page.locator('.picker.show').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(600);
}

/** Opens the demo's panel from its pill on the glovebox, presses its buttons ("Agent edits", "Agent asks"…), then closes it. */
export async function demo(page, ...buttons) {
  await page.locator('.demo-pill').click();
  for (const name of buttons) {
    await page.locator('.demo-panel').getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(250);
  }
  await page.locator('.demo-close').click();
}

/**
 * Presses the demo's buttons without opening its panel. The panel's pill sits on the glovebox, out of reach while
 * the HUD is folded over a pack world.
 */
export async function press(page, ...buttons) {
  for (const name of buttons) {
    const found = await page.evaluate((n) => {
      const b = [...document.querySelectorAll('.demo-panel button')].find((x) => x.textContent.trim() === n);
      b?.click();
      return !!b;
    }, name);
    if (!found) throw new Error(`No demo button "${name}"`);
    await page.waitForTimeout(250);
  }
}

/**
 * Keeps the demo's agent editing for a while, so the journey moves on. Sped up, the demo's clock is too: an agent
 * heard from once goes stale in seconds and the habitat would stop for a breather.
 */
export async function keepWorking(page, ms) {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    await press(page, 'Agent edits');
    await page.waitForTimeout(1_000);
  }
}

/** Switches the display mode by its key: `t` Tour, `d` Dash, `w` Work. */
export async function mode(page, key) {
  await page.keyboard.press(key);
  await page.waitForTimeout(700);
}

/** Opens a console tab on the dash. */
export async function tab(page, id) {
  await page.locator(`.tab-${id}`).click();
  await page.waitForTimeout(500);
}

/** Lets the scene settle: gauges ease, the renderer draws a few frames. */
export const settle = (page, ms = 1_500) => page.waitForTimeout(ms);
