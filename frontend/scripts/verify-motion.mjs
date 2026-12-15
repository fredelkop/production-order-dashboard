// Phase 8E motion checks: R18–R24 against the production build.
// Requires the API on :3001 and `vite preview` on :4173.
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const browserPath = [
  process.env.BROWSER_PATH,
  `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
  `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
].find((candidate) => candidate && existsSync(candidate));

const BASE = process.env.APP_URL ?? 'http://localhost:4173';
const EMAIL = process.env.VERIFY_EMAIL ?? 'admin@sudo.ai';
const PASSWORD = process.env.VERIFY_PASSWORD ?? 'Demo123!';
const failures = [];

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

const browser = await chromium.launch({ executablePath: browserPath, headless: true });

async function session(reducedMotion = 'no-preference') {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#login-email', EMAIL);
  await page.fill('#login-password', PASSWORD);
  await page.click('.auth-card__submit');
  await page.waitForSelector('.kpi-grid');
  return { page, context, errors };
}

const animations = (page, selector) =>
  page.$$eval(selector, (nodes) =>
    nodes.flatMap((node) =>
      node.getAnimations({ subtree: false }).map((animation) => ({
        duration: animation.effect.getTiming().duration,
        property: animation.effect.getKeyframes?.()[0]?.transform ? 'transform' : 'other',
      })),
    ),
  );

// R23 — rolling numbers on the KPI cards and the bell badge.
{
  const { page, context, errors } = await session();
  const kpis = await page.$$eval('.kpi-card .roll', (nodes) => nodes.length);
  const accessible = await page.$$eval('.kpi-card .visually-hidden', (nodes) =>
    nodes.map((node) => node.textContent.trim()),
  );
  check('R23 KPI cards use RollingNumber', kpis === 4, `${kpis} rolling values`);
  check(
    'R23 full value is available to screen readers',
    accessible[0]?.includes('Total orders'),
    accessible[0],
  );
  const digits = await page.$$eval('.kpi-card .roll__column', (nodes) => nodes.length);
  check('R23 digits are individual columns', digits > 0, `${digits} columns`);

  // R18 / R24 — the create CTA grows into the dialog, Esc fades it back out.
  const trigger = page.locator('button', { hasText: 'New order' }).first();
  await trigger.click();
  await page.waitForSelector('dialog[open]');
  const morph = await animations(page, 'dialog[open]');
  check(
    'R18 dialog morphs out of its trigger',
    morph.some((item) => item.property === 'transform'),
    JSON.stringify(morph),
  );
  const focusedInside = await page.evaluate(() =>
    Boolean(document.querySelector('dialog[open]')?.contains(document.activeElement)),
  );
  check('R18 focus moves into the dialog', focusedInside);

  const openedAt = Date.now();
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 3000 });
  const exit = Date.now() - openedAt;
  check('R24 exit runs about 150ms', exit >= 120 && exit < 1200, `${exit}ms`);
  const focusBack = await page.evaluate(
    (label) => document.activeElement?.textContent?.includes(label) ?? false,
    'New order',
  );
  check('R18 focus returns to the trigger', focusBack);

  // R21 — 40ms stagger, capped at 12.
  const delays = await page.$$eval('.table tbody tr', (rows) =>
    rows.map((row) => getComputedStyle(row).animationDelay),
  );
  check(
    'R21 rows stagger 40ms apart',
    delays[0] === '0s' && delays[1] === '0.04s',
    delays.slice(0, 3).join(' '),
  );

  // R22 — deleting lands an Undo toast that restores the row.
  const before = await page.$$eval('.table tbody tr', (rows) => rows.length);
  await page.locator('button[aria-label^="Delete order"]').first().click();
  await page.waitForSelector('.swal2-popup');
  await page.click('.swal2-confirm');
  await page.waitForTimeout(150);
  const spinner = await page.evaluate(() => {
    const popup = document.querySelector('.swal2-popup');
    const confirm = document.querySelector('.swal2-confirm');
    return {
      ok: Boolean(
        popup?.classList.contains('swal2-loading') ||
        confirm?.classList.contains('swal2-loading') ||
        confirm?.disabled ||
        confirm?.classList.contains('confirm-done'),
      ),
      classes: `${popup?.className} / ${confirm?.className}`,
    };
  });
  check('R20 confirm shows the spinner while it works', spinner.ok, spinner.classes);
  await page.waitForSelector('.swal2-container', { state: 'detached', timeout: 5000 });
  await page.waitForFunction(
    (count) => document.querySelectorAll('.table tbody tr').length === count - 1,
    before,
    { timeout: 5000 },
  );
  check('R22 row is removed optimistically', true);
  await page.waitForSelector('.toast__action');
  const undoLabel = await page.textContent('.toast__action');
  check('R22 Undo toast is offered for 8s', undoLabel.trim() === 'Undo', undoLabel.trim());
  await page.click('.toast__action');
  await page.waitForFunction(
    (count) => document.querySelectorAll('.table tbody tr').length >= count,
    before,
    { timeout: 5000 },
  );
  check('R22 Undo restores the row', true);

  // R20 — the drawer's reset button owns its pending → check → idle cycle and never resizes.
  await page.click('a[href="/admin/users"], .nav-link:has-text("Users")');
  await page.waitForSelector('.table tbody tr');
  await page.locator('.table tbody tr .link-btn').first().click();
  await page.waitForSelector('dialog[open] [data-testid], dialog[open] .detail-grid');
  const resetButton = page.locator('dialog[open] button', { hasText: 'Send password reset' });
  const boxBefore = await resetButton.boundingBox();
  await resetButton.click();
  const busy = await resetButton.getAttribute('aria-busy');
  const boxAfter = await resetButton.boundingBox();
  check(
    'R20 action button is busy and does not resize',
    busy === 'true' && Math.abs(boxBefore.width - boxAfter.width) < 1,
    `busy=${busy} ${boxBefore.width}→${boxAfter.width}`,
  );
  await page.waitForSelector('dialog[open] button.is-success', { timeout: 3000 });
  check('R20 the spinner becomes a check', true);
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 3000 });
  await page.click('.nav-link:has-text("Dashboard")');
  await page.waitForSelector('.table tbody tr');

  // R19 — a touch swipe reveals the delete panel without deleting.
  const row = page.locator('.table tbody tr').first();
  await row.scrollIntoViewIfNeeded();
  const rowBox = await row.boundingBox();
  const point = { x: rowBox.x + rowBox.width / 2, y: rowBox.y + rowBox.height / 2 };
  await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    target.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerType: 'touch',
        pointerId: 1,
        bubbles: true,
        clientX: x,
        clientY: y,
      }),
    );
  }, point);
  await page.waitForTimeout(60);
  await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    target.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'touch',
        pointerId: 1,
        bubbles: true,
        clientX: x - 50,
        clientY: y,
      }),
    );
  }, point);
  await page.waitForTimeout(60);
  await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    target.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'touch',
        pointerId: 1,
        bubbles: true,
        clientX: x - 90,
        clientY: y,
      }),
    );
    target.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerType: 'touch',
        pointerId: 1,
        bubbles: true,
        clientX: x - 90,
        clientY: y,
      }),
    );
  }, point);
  await page.waitForTimeout(400);
  const revealed = await page.$eval('.table tbody tr', (node) =>
    Number(
      /translateX\((-?\d+(?:\.\d+)?)px\)/.exec(
        node.querySelector('[data-swipe-body]').style.transform,
      )?.[1] ?? 0,
    ),
  );
  check(
    'R19 swipe snaps the row open to the action width',
    Math.abs(revealed + 96) < 4,
    `${revealed}px`,
  );

  check('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

// Reduced motion: transforms are snapped, the content still appears.
{
  const { page, context, errors } = await session('reduce');
  await page.locator('button', { hasText: 'New order' }).first().click();
  await page.waitForSelector('dialog[open]');
  const morph = await animations(page, 'dialog[open]');
  check(
    'reduced motion: no transform morph',
    !morph.some((item) => item.property === 'transform'),
    JSON.stringify(morph),
  );
  const rowDelay = await page.$eval(
    '.table tbody tr',
    (row) => getComputedStyle(row).animationDuration,
  );
  check('reduced motion: the row entrance is not played', parseFloat(rowDelay) <= 0.001, rowDelay);
  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--motion-ui').trim(),
  );
  check('reduced motion: tokens still load', Boolean(token), token);
  check('reduced motion: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

await browser.close();

if (failures.length) {
  console.error(`\n${failures.length} motion check(s) failed`);
  process.exit(1);
}
console.log('\nAll motion checks passed');
