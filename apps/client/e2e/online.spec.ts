import { expect, test } from '@playwright/test';
import { tapFirstTarget, targets } from './helpers';

// Two browsers (separate storage = separate device tokens) share one room.
test('two players meet in an online room and take turns', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto('/online');
  await host.getByTestId('nickname-input').fill('Ayla');
  await host.getByTestId('create-room').click();
  const codeText = host.getByTestId('room-code');
  await expect(codeText).toHaveText(/^[A-Z0-9]{6}$/, { timeout: 15_000 });
  const code = (await codeText.textContent())!.trim();

  // The guest arrives through the shareable link.
  await guest.goto(`/online?code=${code}`);
  await guest.getByTestId('nickname-input').fill('Deniz');
  await guest.getByTestId('join-room').click();
  await expect(guest.getByTestId('seat-1')).toContainText('Deniz', { timeout: 15_000 });
  await expect(host.getByTestId('seat-1')).toContainText('Deniz');

  await host.getByText('3', { exact: true }).click();
  await host.getByTestId('start-online').click();
  await expect(host.getByTestId('status')).toBeVisible({ timeout: 15_000 });
  await expect(guest.getByTestId('status')).toBeVisible({ timeout: 15_000 });

  // Host (seat 0) places a house and a path; then it is the guest's turn.
  await tapFirstTarget(host, 'vertex');
  await tapFirstTarget(host, 'edge');
  await expect
    .poll(async () => (await targets(guest)).filter((t) => t.kind === 'vertex').length, {
      timeout: 20_000,
    })
    .toBeGreaterThan(0);
  await tapFirstTarget(guest, 'vertex');
  await tapFirstTarget(guest, 'edge');
  // The bot in seat 2 and then the snake order bring the turn back around.
  await expect(guest.getByTestId('status')).not.toContainText('Deniz', { timeout: 20_000 });
});
