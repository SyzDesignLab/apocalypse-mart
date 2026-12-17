import {startDeployment,enterNight,finishNight} from './phaseHelpers';
import {settings} from './counterHelpers';
import {finishRadio,phaseName} from './radioHelpers';
import { test, expect, type Page } from '@playwright/test';
const key = 'apocalypse-mart:save';
const actions = ['開始營業', '提前打烊', '部署完成', '實際戰鬥結算'];
const names = ['清晨', '白天', '黃昏', '夜晚', '深夜'];
async function start(page: Page) { await page.goto('/'); await page.getByRole('button', { name: '開始新遊戲' }).click(); }
async function resume(page: Page) { await page.reload(); await page.getByRole('button', { name: '繼續遊戲' }).click(); }
for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`layout ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize(viewport); await page.goto('/');
    await expect(page.getByRole('heading', { name: '末日便利商店', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '繼續遊戲' })).toBeDisabled();
    for (const screen of ['menu', 'game']) {
      if (screen === 'game') await page.getByRole('button', { name: '開始新遊戲' }).click();
      const layout = await page.locator('.game-shell').evaluate(el => {
        const r = el.getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, centerError: Math.abs(r.left + r.width / 2 - window.innerWidth / 2) };
      });
      expect(layout.overflow).toBe(false); expect(layout.centerError).toBeLessThanOrEqual(2);
    }
    await expect(page.getByText('第 1 日', { exact: true })).toBeVisible();
    await expect(page.getByTestId('money')).toHaveText('物資券 300');
    await expect(page.getByTestId('money').locator('svg')).toBeVisible();
    await expect(page.getByRole('list', { name: '每日階段' })).toHaveCount(0);
    await expect.poll(()=>phaseName(page)).toBe('清晨'); expect(errors).toEqual([]);
  });
}
test('resume each phase and next day', async ({ page }) => {
  await start(page);
  for (let i = 0; i < names.length; i++) {
    await resume(page); await expect.poll(()=>phaseName(page)).toBe(names[i]!);
    if(i===3)await expect(page.getByTestId('night-hud')).toContainText('DAY 1');else if(i===4)await expect(page.getByTestId('daily-summary')).toContainText('DAY 1');else await expect(page.getByText('第 1 日', { exact: true })).toBeVisible();
    if(i===2){await startDeployment(page);await enterNight(page);}else if(i===3){await finishNight(page);}else if(i===1){await settings(page);await page.getByRole('button',{name:'提前打烊',exact:true}).click();await page.getByRole('button',{name:'確認打烊',exact:true}).click();}else if(i===0)await page.getByRole('button',{name:actions[0]!}).click();
  }
  await page.getByRole('button', { name: '開啟新的一天' }).click();await finishRadio(page);
  await expect(page.getByText('第 2 日', { exact: true })).toBeVisible();
  await expect.poll(()=>phaseName(page)).toBe('清晨');
  await page.getByRole('button', { name: '返回主選單' }).click();
  await page.getByRole('button', { name: '繼續遊戲' }).click();
  await expect(page.getByText('第 2 日', { exact: true })).toBeVisible();
});
test('continues beyond day seven and reloads', async ({ page }) => {
  // Exercise all eight days without visual delays; full timing is covered by survivor-log.spec.ts.
  await page.emulateMedia({reducedMotion:'reduce'});
  await start(page);
  for (let day = 1; day <= 8; day++) {
    for (const action of actions) { if(action==='部署完成'){await startDeployment(page);await enterNight(page);continue;} if(action==='實際戰鬥結算'){await finishNight(page);continue;} if(action==='提前打烊'){await settings(page);await page.getByRole('button',{name:action,exact:true}).click();await page.getByRole('button',{name:'確認打烊',exact:true}).click();continue;}await page.getByRole('button',{name:action,exact:true}).click(); }
    await page.getByRole('button', { name: '開啟新的一天' }).click();await finishRadio(page);
  }
  await resume(page); await expect.poll(()=>phaseName(page)).toBe('清晨');
  await expect(page.getByText('第 9 日', { exact: true })).toBeVisible();
  await expect(page.getByRole('button',{name:'開始營業',exact:true})).toBeEnabled();
  const s=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);
  expect(s.run.finished).toBe(false);expect(s.run.economy.history).toHaveLength(8);
});
test('restart confirmation and permanent data', async ({ page }) => {
  await start(page); await page.getByRole('button', { name: actions[0]! }).click();
  await page.evaluate(key => { const s = JSON.parse(localStorage.getItem(key)!); s.permanent.blueprints = ['test-blueprint']; localStorage.setItem(key, JSON.stringify(s)); }, key);
  await page.reload(); page.once('dialog', d => d.dismiss()); await page.getByRole('button', { name: '開始新遊戲' }).click();
  await page.getByRole('button', { name: '繼續遊戲' }).click(); await expect.poll(()=>phaseName(page)).toBe('白天');
  await settings(page);await page.getByRole('button', { name: '返回主選單' }).click(); page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: '開始新遊戲' }).click(); await expect.poll(()=>phaseName(page)).toBe('清晨');
  const s = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
  expect(s.permanent.blueprints).toEqual(['test-blueprint']); expect(s.run).toMatchObject({ day: 1, phase: 'morning', money: 300, finished: false, inventory: { level: 1, items: [] } });
});
for (const raw of ['broken JSON', '{"version":99}', '{"version":1,"permanent":{},"run":{"day":8}}']) {
  test(`invalid save preserved: ${raw}`, async ({ page }) => {
    await page.goto('/'); await page.evaluate(({key, raw}) => localStorage.setItem(key, raw), {key, raw});
    await page.reload(); await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: '繼續遊戲' })).toBeDisabled();
    page.once('dialog', d => d.dismiss()); await page.getByRole('button', { name: '開始新遊戲' }).click();
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(raw);
    page.once('dialog', d => d.accept()); await page.getByRole('button', { name: '開始新遊戲' }).click();
    await expect.poll(()=>phaseName(page)).toBe('清晨');
  });
}
test('write failure does not advance', async ({ page }) => {
  await start(page); const before = await page.evaluate(key => localStorage.getItem(key), key);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('test quota'); }; });
  await page.getByRole('button', { name: actions[0]! }).click(); await expect(page.getByRole('alert')).toContainText('存檔失敗');
  await expect.poll(()=>phaseName(page)).toBe('清晨'); expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
  await resume(page); await expect.poll(()=>phaseName(page)).toBe('清晨');
});
test('stale tab cannot overwrite newer save', async ({ page }) => {
  await start(page);
  const newer = await page.evaluate(key => { const s = JSON.parse(localStorage.getItem(key)!); s.run.money = 999; const raw = JSON.stringify(s); localStorage.setItem(key, raw); return raw; }, key);
  await page.getByRole('button', { name: actions[0]! }).click(); await expect(page.getByRole('alert')).toContainText('其他分頁');
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(newer);
});
test('storage unavailable disables actions', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; });
  await page.goto('/'); await expect(page.getByRole('alert')).toContainText('無法讀取');
  await expect(page.getByRole('button', { name: '開始新遊戲' })).toBeDisabled(); await expect(page.getByRole('button', { name: '繼續遊戲' })).toBeDisabled();
});
