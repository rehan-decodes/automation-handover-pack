import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fixture, line, markdownOf, step } from '../tests/helpers.ts';

const ORDERS = 'tests/fixtures/bakery-orders.json';
const load = async (page: Page, file: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0] = ORDERS) => {
  await page.goto('./');
  await page.locator('#file').setInputFiles(file);
};
const file = (text: string) => ({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(text) });
const pages = async (page: Page, format: string) => ((await page.pdf({ format, preferCSSPageSize: false })).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

test('from a file to a filled-in page, the same words as the Markdown', async ({ page, context, browserName }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  await load(page);
  await expect(page.locator('#found')).toHaveText('bakery-orders.json 13 steps, 7 accounts');
  await expect(page.getByLabel('Name of this workflow')).toHaveValue('Morning cake orders');
  await page.getByLabel('Contact').fill('Omar, +1 555 0100');
  await page.getByLabel('Owner of this workflow').fill('Sara');
  await page.getByLabel('Owner of Bakery Google').fill('Sara | shop');
  await page.getByLabel('It must never').fill('email a customer twice');
  await page.getByLabel(/I have read every line/).check();
  await expect(page.locator('#draft')).toBeHidden();
  await page.getByLabel('Include the set-up list').uncheck();
  await expect(page.locator('#setup-page')).toBeHidden();

  const want = markdownOf(fixture('bakery-orders'), { contact: 'Omar, +1 555 0100', owner: 'Sara', never: 'email a customer twice', checked: true, short: true, owners: { 1: 'Sara | shop' } });
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy as Markdown' }).click();
    await expect(page.getByText('Copied.')).toBeVisible();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '')).toBe(want);
  }
  // Every sentence on the screen is in the Markdown too.
  const bare = want.replace(/\\/g, '').replace(/\s+/g, ' ');
  for (const line of await page.locator('#steps li, #help li, #notes li, #starts p, #loose').allTextContents()) expect(bare).toContain(line.replace(/\s+/g, ' ').trim());
  for (const url of asked) expect(url).toMatch(/^(?:http:\/\/localhost:4341\/|blob:|data:)/);
});

test('paste, a problem, the example and back', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Or paste it').fill('{"a": 1}');
  await expect(page.locator('#problem')).toHaveText('This is JSON, but not a workflow. It has no steps.');
  await page.getByLabel('Or paste it').fill(fixture('bakery-lead'));
  await expect(page.locator('#steps li')).toHaveText(['"Save lead" adds a row in Google Sheets.', '"Tell Sara" sends a message with Slack.']);
  await expect(page.locator('#accounts')).toContainText('"Tell Sara" needs one for Slack');
  await page.getByRole('button', { name: 'Open another file' }).click();
  await page.getByRole('button', { name: 'Use the example' }).click();
  await expect(page.locator('#found')).toContainText('3 steps, 1 account');
  await page.getByLabel('Contact').fill('Omar');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Open another file' }).click();
  await expect(page.getByLabel('Contact')).toHaveValue('Omar');
});

test('drop a file', async ({ page }) => {
  await page.goto('./');
  const data = await page.evaluateHandle((text) => {
    const t = new DataTransfer();
    t.items.add(new File([text], 'dropped.json', { type: 'application/json' }));
    return t;
  }, fixture('bakery-lead'));
  await page.dispatchEvent('#drop', 'drop', { dataTransfer: data });
  await expect(page.locator('#found')).toContainText('dropped.json');
});

test('a file larger than 5 MB gets a clear message', async ({ page }) => {
  await load(page, file(`"${'x'.repeat(5 * 1024 * 1024)}"`));
  await expect(page.locator('#problem')).toContainText('larger than 5 MB');
});

test('the cleaned file: sample data gone, the same steps, a list to read', async ({ page }) => {
  const w = { ...JSON.parse(fixture('bakery-orders')), pinData: { 'Cake orders': [{ json: { customer: 'Lena' } }] } };
  await load(page, file(JSON.stringify(w)));
  await expect(page.locator('#removed')).toContainText('Saved sample data of 1 step.');
  await expect(page.locator('#review')).toContainText('Web address: "Check allergens"');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save the cleaned file' }).click()]);
  expect(download.suggestedFilename()).toBe('morning-cake-orders-cleaned.json');
  const saved = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(saved.pinData).toBeUndefined();
  expect(saved.nodes).toEqual(w.nodes);
});

test('nothing in a file can become part of the page, and the page cannot call out', async ({ page }) => {
  const evil = '<img src=x onerror="window.hit=1"><script>window.hit=1</script>';
  await load(page, file(JSON.stringify({ ...line([step(evil, 'webhook'), step(`${evil} 2`, 'gmail', { typeVersion: 2.2, credentials: { gmailOAuth2: { id: '1', name: evil } } })]), name: evil })));
  await expect(page.locator('#steps')).toContainText('<img src=x');
  expect(await page.locator('#result img, #result script').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { hit?: number }).hit)).toBeUndefined();
  expect(await page.evaluate(() => fetch('https://example.com/').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});

test('usable by keyboard and screen reader, on both screens', async ({ page }) => {
  await page.goto('./');
  const check = async () => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 120))])).toEqual([]);
  await check();
  await load(page);
  await expect(page.locator('#page')).toBeFocused();
  await check();
});

for (const width of [320, 360]) {
  test(`no sideways scroll at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await load(page, file(JSON.stringify(line([step('Go', 'webhook'), step('A_very_long_step_name_without_any_space_'.repeat(3), 'googleSheets', { typeVersion: 4.7, credentials: { googleSheetsOAuth2Api: { id: '1', name: 'Another_long_name_without_a_space_'.repeat(3) } } })]))));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('prints a 12-step workflow on one page, plus one for the set-up list', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can print to a file here');
  await load(page);
  for (const format of ['A4', 'Letter']) {
    await page.getByLabel('Include the set-up list').check();
    expect(await pages(page, format), format).toBe(2);
    await page.getByLabel('Include the set-up list').uncheck();
    expect(await pages(page, format), format).toBe(1);
  }
  for (const label of ['Contact', 'Owner of this workflow', 'Last tested']) await page.getByLabel(label).fill('Omar Example, omar@sunny-bakery.example, +1 555 0100');
  expect(await pages(page, 'Letter')).toBe(1);
});
