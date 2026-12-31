import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { markdownOf } from '../tests/helpers.ts';

const html = readFileSync('dist-artifact/index.html', 'utf8');
const lead = readFileSync('src/data/example.json', 'utf8');
const links = (page: string) => [...page.matchAll(/<a [^>]*href="([^"]+)/g)].map((m) => m[1]);

/** A locked frame like the one a Claude artifact runs in: own origin, no other server, no clipboard. */
async function open(page: Page, theme?: 'light' | 'dark') {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'https://viewer.test/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Viewer</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe title="Artifact" sandbox="allow-scripts allow-popups" src="https://page.test/"></iframe>',
      });
    if (url === 'https://page.test/')
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:" },
        body: theme ? html.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`) : html,
      });
    asked.push(url);
    return route.abort();
  });
  await page.goto('https://viewer.test/');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { level: 1 })).toBeVisible();
  return { frame, asked, errors };
}

test('one file: no other file, no storage, no download, no print, no AI, no link that is not live', () => {
  expect(html).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|window\.claude)\b|\bprint\(/);
  expect(html).not.toMatch(/<a [^>]*\bdownload\b|createObjectURL|<form\b|<link\b|http-equiv/);
  expect(links(html)).toEqual(['https://rehanurrashid.com']);
  expect(html).not.toMatch(/rehan-decodes|open-source/);
  expect(html.match(/link added at launch/g)).toHaveLength(2);
  expect(html).not.toMatch(/[\u2013\u2014]/);
});

test('the build for launch day has the links', () => {
  execFileSync(process.execPath, ['scripts/artifact.ts', '--live', '--out', 'test-results/live.html']);
  const page = readFileSync('test-results/live.html', 'utf8');
  expect(links(page)).toEqual(['https://rehanurrashid.com/open-source/n8n-workflow-documentation/', 'https://rehanurrashid.com', 'https://github.com/rehan-decodes/automation-handover-pack']);
  expect(page).not.toContain('added at launch');
});

for (const [name, size] of [['phone', { width: 360, height: 740 }], ['desktop', { width: 1280, height: 860 }]] as const)
  for (const mode of ['light', 'dark', 'device dark'] as const)
    test(`in a locked frame, ${name}, ${mode}: file, page, Sunday and copy`, async ({ page }) => {
      await page.setViewportSize(size);
      // Forced themes are tested against the opposite device setting.
      await page.emulateMedia({ colorScheme: mode === 'dark' ? 'light' : 'dark', reducedMotion: 'reduce' });
      const { frame, asked, errors } = await open(page, mode === 'device dark' ? undefined : mode);
      const look = async (screen: string) => {
        const body = frame.locator('body');
        expect(await body.evaluate((b) => getComputedStyle(b).backgroundColor), screen).toBe(mode === 'light' ? 'rgb(250, 250, 247)' : 'rgb(15, 21, 18)');
        expect(await body.evaluate(() => document.documentElement.scrollWidth - innerWidth), screen).toBeLessThanOrEqual(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${screen}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
        if (process.env.SHOTS) {
          const tall = await body.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ ...size, height: Math.max(size.height, tall) });
          await page.screenshot({ path: `test-results/artifact-${name}-${mode.replace(' ', '-')}-${screen}.png` });
          await page.setViewportSize(size);
        }
      };
      const raw = frame.getByLabel('Text of the workflow file');
      expect(JSON.parse(await raw.inputValue())).toEqual(JSON.parse(lead));
      await look('file');
      await frame.getByRole('button', { name: 'Make it readable' }).click();
      await expect(frame.locator('#found')).toHaveText('Invented example: 3 steps, 1 account');
      await expect(frame.locator('#page')).toBeFocused();

      await expect(frame.locator('#story')).toContainText('stopped at "Save lead"');
      const tally = frame.locator('#tally');
      await expect(tally).toBeEmpty();
      await frame.getByRole('radio', { name: 'Sends a message with Slack.' }).check();
      await expect(frame.locator('#reply-0')).toHaveText('Look at step 1 on the page. It adds a row in Google Sheets.');
      await frame.getByRole('radio', { name: 'Bakery Google' }).check();
      await frame.getByRole('radio', { name: "The page doesn't say" }).last().check();
      await expect(tally).toContainText('The page answers one of three questions.');
      await look('sunday');
      await frame.locator('#reply-1').getByRole('button', { name: 'Fill it in' }).click();
      await expect(frame.getByRole('textbox', { name: 'Owner of Bakery Google' })).toBeFocused();
      await page.keyboard.type('Sara');
      await expect(frame.locator('#reply-1')).toHaveText('Yes. Owner: Sara.');
      await frame.locator('#reply-2').getByRole('button', { name: 'Fill it in' }).click();
      await page.keyboard.type('Omar');
      await expect(tally).toHaveText('The page answers all three questions now.');
      await expect(frame.locator('#reply-2')).toHaveText('It does: Omar');

      // Back and here again without a change keeps what was typed.
      await frame.getByRole('button', { name: 'Back to the file' }).click();
      await frame.getByRole('button', { name: 'Make it readable' }).click();
      await expect(frame.getByRole('textbox', { name: 'Contact' })).toHaveValue('Omar');
      await expect(tally).toHaveText('The page answers all three questions now.');

      await frame.getByRole('button', { name: 'Copy as Markdown' }).click();
      await expect(frame.getByText('Your browser blocked copying')).toBeVisible();
      await expect(frame.getByRole('textbox', { name: 'The page as Markdown' })).toHaveValue(markdownOf(lead, { contact: 'Omar', owners: { 1: 'Sara' }, short: true }));
      await frame.getByRole('checkbox', { name: /I have read every line/ }).check();
      await frame.getByRole('button', { name: 'Copy as text' }).click();
      const text = frame.getByRole('textbox', { name: 'The page as text' });
      await expect(text).toHaveValue(/^New lead to sheet\n\nWHEN SOMETHING GOES WRONG\nContact: Omar\n/);
      await look('copy');

      await frame.getByRole('button', { name: 'Back to the file' }).click();
      await frame.getByRole('button', { name: 'Evening flour check' }).click();
      await frame.getByRole('button', { name: 'Make it readable' }).click();
      await expect(frame.locator('#found')).toHaveText('Invented example: 5 steps, 3 accounts');
      await expect(frame.locator('#notes li')).toHaveCount(3);
      await expect(tally).toBeEmpty();
      await frame.getByRole('textbox', { name: 'Contact' }).fill('Priya');
      await frame.getByRole('button', { name: 'Fill the empty lines with invented names' }).click();
      await expect(frame.getByRole('textbox', { name: 'Contact' })).toHaveValue('Priya');
      await expect(frame.getByRole('textbox', { name: 'It must never' })).toHaveValue('order the same flour twice');
      await look('flour');
      expect(asked).toEqual([]);
      expect(errors.filter((e) => !/clipboard|permissions policy/i.test(e))).toEqual([]);
    });

test('your own text: a clear problem, no invented label, and nothing in it becomes part of the page', async ({ page }) => {
  const { frame, asked } = await open(page, 'light');
  await frame.getByRole('button', { name: 'Paste your own' }).click();
  const raw = frame.getByLabel('Text of the workflow file');
  await expect(raw).toBeFocused();
  await expect(raw).toHaveValue('');
  await frame.getByRole('button', { name: 'Make it readable' }).click();
  await expect(frame.getByRole('alert')).toHaveText('There is nothing here yet. Paste the text of a workflow, or pick an example.');
  await raw.fill('hello');
  await expect(frame.locator('#problem')).toBeEmpty();
  await frame.getByRole('button', { name: 'Make it readable' }).click();
  await expect(frame.getByRole('alert')).toContainText('This is not a workflow file.');
  await raw.fill(lead.replaceAll('Save lead', '<img src=x onerror=alert(1)>'));
  await frame.getByRole('button', { name: 'Paste your own' }).click();
  await expect(raw).not.toHaveValue('');
  await frame.getByRole('button', { name: 'Make it readable' }).click();
  await expect(frame.locator('#found')).toHaveText('Your workflow: 3 steps, 1 account');
  await expect(frame.getByRole('button', { name: 'Fill the empty lines with invented names' })).toBeHidden();
  await expect(frame.locator('#story')).toContainText('<img src=x onerror=alert(1)>');
  await expect(frame.locator('main img')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('works with the keyboard alone', async ({ page }) => {
  const { frame } = await open(page, 'light');
  const to = async (name: string | RegExp, role: 'button' | 'radio' | 'textbox') => {
    const target = frame.getByRole(role, { name }).first();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((n) => n === document.activeElement)) {
        expect(await target.evaluate((n) => getComputedStyle(n).outlineStyle), String(name)).toBe('solid');
        return;
      }
    }
    throw new Error(`Never reached ${name}`);
  };
  await to('Make it readable', 'button');
  await page.keyboard.press('Enter');
  await to(/^Contact/, 'textbox');
  await page.keyboard.type('Omar');
  await to('Adds a row in Google Sheets.', 'radio');
  await page.keyboard.press('Space');
  await to('Bakery Google', 'radio');
  await page.keyboard.press('Space');
  await to('The page names somebody', 'radio');
  await page.keyboard.press('Space');
  await expect(frame.locator('#tally')).toContainText('The page answers two of three questions.');
  await to('Copy as text', 'button');
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('textbox', { name: 'The page as text' })).toBeFocused();
});
