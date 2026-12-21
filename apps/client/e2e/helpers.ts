import { expect, type Page } from '@playwright/test';

type BoardTarget = { kind: string; id: number; x: number; y: number };

export async function targets(page: Page): Promise<BoardTarget[]> {
  return page.evaluate(() => {
    const fn = (globalThis as unknown as { __rosaBoardTargets?: () => BoardTarget[] })
      .__rosaBoardTargets;
    return fn ? fn() : [];
  });
}

export async function tapFirstTarget(page: Page, kind: string) {
  await expect
    .poll(async () => (await targets(page)).filter((t) => t.kind === kind).length, {
      timeout: 30_000,
    })
    .toBeGreaterThan(0);
  const list = (await targets(page)).filter((t) => t.kind === kind);
  // Pick a target near the middle of the list to avoid the edges of the board.
  const t = list[Math.floor(list.length / 2)];
  await page.mouse.click(t.x, t.y);
}
