import { test, expect } from '@playwright/test';

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`greybox ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '末日便利商店', exact: true })).toBeVisible();
    await expect(page.getByText('第 1 / 7 日', { exact: true })).toBeVisible();
    await expect(page.getByText('$300（暫定）', { exact: true })).toBeVisible();
    const timeline = page.getByRole('list', { name: '每日階段' });
    await expect(timeline.getByRole('listitem')).toHaveText(['清晨', '白天', '黃昏', '夜晚', '深夜']);
    await expect(timeline.locator('[aria-current="step"]')).toHaveText('清晨');
    await expect(page.getByRole('button')).toHaveCount(0);
    const layout = await page.locator('.game-shell').evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, centerError: Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2) };
    });
    expect(layout.overflow).toBe(false);
    expect(layout.centerError).toBeLessThanOrEqual(2);
    await page.reload();
    await expect(page.getByRole('heading', { name: '末日便利商店', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
