import { expect, test, type Page } from '@playwright/test';
import { tapFirstTarget, targets } from './helpers';

/** Answers anything that blocks the game for the human: discards, picks, wolf, offers. */
async function resolveInterrupts(page: Page, rounds: number) {
  for (let i = 0; i < rounds; i++) {
    if (await page.getByTestId('reject-offer').isVisible())
      await page.getByTestId('reject-offer').click();
    if (await page.getByTestId('discard-sheet').isVisible()) {
      const label = (await page.getByTestId('confirm-discard').textContent()) ?? '';
      const need = Number(/\/(\d+)/.exec(label)?.[1] ?? 0);
      const plus = page.locator('[data-testid^="discard-"][data-testid$="-plus"]');
      for (
        let k = 0;
        k < need * 5 && !(await page.getByTestId('confirm-discard').isEnabled());
        k++
      ) {
        await plus.nth(k % 5).click();
      }
      await page.getByTestId('confirm-discard').click();
    }
    if (await page.getByTestId('pick-sheet').isVisible())
      await page.getByTestId('pick-wheat').click();
    if ((await targets(page)).some((t) => t.kind === 'hex')) {
      await tapFirstTarget(page, 'hex');
      if (await page.getByTestId('victim-sheet').isVisible()) {
        await page.getByTestId('victim-sheet').getByRole('button').nth(1).click();
      }
    }
    if (rounds > 1) await page.waitForTimeout(300);
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'rosayayla.settings.v1',
      JSON.stringify({ botSpeed: 'fast', animations: false, tutorialDone: true }),
    );
  });
});

test('opens, sets up and plays a turn against bots', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByText('RosaYayla').first()).toBeVisible();
  await page.getByTestId('single-player').click();
  await page.getByTestId('players-3').click();
  await page.getByTestId('mode-basic').click();
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('hand')).toBeVisible();

  // Setup: 2 houses + 2 paths for the human player (snake order: 1st and last).
  for (let round = 0; round < 2; round++) {
    await expect(page.getByTestId('status')).toHaveText(/Evini koy/, { timeout: 30_000 });
    await tapFirstTarget(page, 'vertex');
    await expect(page.getByTestId('status')).toHaveText(/Patikanı koy/);
    await tapFirstTarget(page, 'edge');
  }

  // First main turn is ours (seat 1 starts).
  await expect(page.getByTestId('roll')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('dice')).toBeVisible();

  await resolveInterrupts(page, 5);
  await expect(page.getByTestId('end-turn')).toBeEnabled({ timeout: 20_000 });
  // One-tap build tools sit under the hand; the main button is hidden on other players' turns.
  for (const key of ['path', 'house', 'mansion', 'dairy']) {
    await expect(page.getByTestId(`build-${key}`)).toBeVisible();
  }
  await page.getByTestId('end-turn').click();
  await expect(page.getByTestId('end-turn')).toBeHidden({ timeout: 10_000 });
  // Bots play their turns and it comes back to us (answering offers / wolf decisions meanwhile).
  await expect
    .poll(
      async () => {
        await resolveInterrupts(page, 1);
        return page.getByTestId('roll').isVisible();
      },
      { timeout: 90_000, intervals: [500] },
    )
    .toBe(true);
  await page.getByTestId('open-log').click();
  await expect(page.getByTestId('game-log')).toContainText('zar attı');
  expect(errors).toEqual([]);
});

test('works offline after the first visit (service worker)', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('single-player')).toBeVisible();
  await page.evaluate(async () => {
    const nav = navigator as Navigator;
    await nav.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('single-player')).toBeVisible();
  await page.getByTestId('single-player').click();
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('hand')).toBeVisible();
});

test('switches the theme in settings and keeps it after a reload', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByTestId('theme-tabletop')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('theme-night').click();
  await expect(page.getByTestId('theme-night')).toHaveAttribute('aria-checked', 'true');
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('rosayayla.settings.v1') ?? '{}').theme),
    )
    .toBe('night');
  // The init script only seeds settings, so overwrite it with the saved choice before reloading.
  await page.addInitScript(() => {
    const raw = JSON.parse(localStorage.getItem('rosayayla.settings.v1') ?? '{}');
    localStorage.setItem('rosayayla.settings.v1', JSON.stringify({ ...raw, theme: 'night' }));
  });
  await page.reload();
  await expect(page.getByTestId('theme-night')).toHaveAttribute('aria-checked', 'true');
  await page.goto('/');
  await page.getByTestId('single-player').click();
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('hand')).toBeVisible();
  await expect(page.getByTestId('scoreboard')).toBeVisible();
});
