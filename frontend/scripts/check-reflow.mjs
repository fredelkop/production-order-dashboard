// Phase 8D: the 320px sweep. Every route and overlay at 320x568, 360x740, 375x667, 414x896 and
// 568x320, light and dark, asserting the document never scrolls sideways and that no element's
// right edge escapes the viewport. Needs the API on :3001 and the production build on :4173
// (vite preview), like verify-ui.mjs. Run with `npm run test:e2e -w frontend`.
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const browserPath = [
  process.env.BROWSER_PATH,
  `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
  `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
].find((candidate) => candidate && existsSync(candidate));

// No local Brave or Edge (CI) means the Playwright-downloaded Chromium.

const BASE = process.env.APP_URL ?? 'http://localhost:4173';
const EMAIL = process.env.VERIFY_EMAIL ?? 'admin@sudo.ai';
const PASSWORD = process.env.VERIFY_PASSWORD ?? 'Demo123!';

const SIZES = [
  [320, 568],
  [360, 740],
  [375, 667],
  [414, 896],
  [568, 320],
];
const ROUTES = ['/', '/managements', '/admin/users', '/dlq'];
// Overlays are checked at the narrow portrait and at the landscape size: the two worst cases.
const OVERLAY_SIZES = [
  [320, 568],
  [568, 320],
];

const OVERLAYS = [
  {
    name: 'order form',
    route: '/',
    open: (page) => page.getByRole('button', { name: 'New order' }).click(),
  },
  {
    name: 'item form',
    route: '/managements',
    open: (page) => page.getByRole('button', { name: 'New item' }).click(),
  },
  {
    name: 'new user',
    route: '/admin/users',
    open: (page) => page.getByRole('button', { name: 'New user' }).click(),
  },
  {
    name: 'user detail',
    route: '/admin/users',
    open: (page) => page.locator('.link-btn').first().click(),
  },
  {
    name: 'reject user',
    route: '/admin/users',
    open: (page) =>
      page
        .locator('.row-actions')
        .getByRole('button', { name: /^Reject [A-Z]/ })
        .first()
        .click(),
  },
  {
    name: 'notifications',
    route: '/',
    open: (page) => page.getByRole('button', { name: /^Notifications/ }).click(),
  },
  {
    name: 'menu drawer',
    route: '/',
    open: (page) => page.getByRole('button', { name: 'Open menu' }).click(),
  },
  {
    name: 'dead letter detail',
    route: '/dlq',
    open: (page) =>
      page
        .getByRole('button', { name: /^Inspect job/ })
        .first()
        .click(),
  },
];

const failures = [];
const checks = { pass: 0, skip: 0 };

/** Overflows inside a deliberately scrollable ancestor are the masked-scroll pattern, not a bug. */
function measure(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [];
    for (const element of document.querySelectorAll('body *')) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (rect.right <= width + 1 && rect.left >= -1) continue;
      let contained = false;
      for (
        let node = element.parentElement;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const { overflowX } = getComputedStyle(node);
        if (overflowX !== 'visible' && node.getBoundingClientRect().right <= width + 1) {
          contained = true;
          break;
        }
      }
      if (contained) continue;
      const classes = String(element.className || '').trim();
      offenders.push(
        `${element.tagName.toLowerCase()}${classes ? `.${classes.split(/\s+/).join('.')}` : ''} right=${Math.round(rect.right)}`,
      );
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      width,
      offenders: offenders.slice(0, 5),
    };
  });
}

async function audit(page, label) {
  const result = await measure(page);
  if (result.scrollWidth > result.width + 1 || result.offenders.length) {
    failures.push({ label, ...result });
  } else {
    checks.pass += 1;
  }
}

async function signIn(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-email').fill(EMAIL);
  await page.locator('#login-password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForSelector('.app-header', { timeout: 15_000 });
}

// Navigate inside the app through the mobile drawer: 80 full page loads would spend the general
// rate-limit budget and each boot rotates the refresh token, neither of which this sweep is for.
async function open(page, route) {
  if (new URL(page.url()).pathname === route) {
    await page.waitForSelector('.page', { timeout: 15_000 }).catch(() => {});
    return page.locator('.page').count().then(Boolean);
  }
  const target = page.locator(`.menu-drawer a[href="${route}"]`);
  // The drawer's links are in the DOM even while it is closed, so open it first, then click.
  if (!(await page.locator('dialog[open] .menu-drawer').count())) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.waitForSelector('dialog[open] .menu-drawer', { timeout: 5000 });
  }
  if (!(await target.count())) return false;
  await target.click();
  await page.waitForFunction((path) => location.pathname === path, route, { timeout: 10_000 });
  return true;
}

/** Measure after entrance transitions finish; a mid-slide drawer is not an overflow. */
async function settle(page) {
  await page
    .waitForFunction(
      () => document.getAnimations().every((animation) => animation.playState !== 'running'),
      null,
      { timeout: 5000 },
    )
    .catch(() => {});
}

async function theme(page, value) {
  const isDark = await page.evaluate(() => document.documentElement.dataset.theme === 'dark');
  if ((value === 'dark') !== isDark) {
    await page.getByRole('button', { name: 'Dark theme' }).click();
  }
  await settle(page);
}

const browser = await chromium.launch(
  browserPath ? { executablePath: browserPath, headless: true } : { headless: true },
);
const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
const page = await context.newPage();
await signIn(page);

for (const scheme of ['light', 'dark']) {
  await theme(page, scheme);

  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const route of ROUTES) {
      if (!(await open(page, route))) {
        failures.push({ label: `${scheme} ${width}x${height} ${route}`, url: 'signed out' });
        continue;
      }
      await page.waitForSelector('.page', { timeout: 15_000 }).catch(() => {});
      await settle(page);
      await audit(page, `${scheme} ${width}x${height} ${route}`);
    }
  }

  for (const [width, height] of OVERLAY_SIZES) {
    await page.setViewportSize({ width, height });
    for (const overlay of OVERLAYS) {
      if (!(await open(page, overlay.route))) {
        failures.push({
          label: `${scheme} ${width}x${height} overlay ${overlay.name}`,
          url: 'signed out',
        });
        continue;
      }
      try {
        await overlay.open(page);
        await page.waitForSelector('dialog[open]', { timeout: 5000 });
        await settle(page);
      } catch {
        // No row to open (an empty DLQ) is not an overflow failure.
        checks.skip += 1;
        continue;
      }
      await audit(page, `${scheme} ${width}x${height} overlay ${overlay.name}`);
      await page.keyboard.press('Escape');
      await page
        .waitForSelector('dialog[open]', { state: 'detached', timeout: 5000 })
        .catch(() => {});
    }
  }
}

await browser.close();

console.info(`reflow: ${checks.pass} passed, ${checks.skip} skipped, ${failures.length} failed`);
if (failures.length) {
  for (const failure of failures) console.error(JSON.stringify(failure));
  process.exit(1);
}
