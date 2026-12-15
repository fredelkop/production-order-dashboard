// Phase 5 browser checks: console, flows, keyboard, axe, responsive, CLS.
// Requires the production build on http://localhost:4173 (vite preview) and the API on
// http://localhost:3001. BRAVE/EDGE is discovered; override with BROWSER_PATH.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const browserPath = [
  process.env.BROWSER_PATH,
  `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
  `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
].find((candidate) => candidate && existsSync(candidate));

if (!browserPath) throw new Error('No Chromium-family browser found. Set BROWSER_PATH.');

const BASE = process.env.APP_URL ?? 'http://localhost:4173';
const failures = [];
const results = {};

function check(name, ok, detail) {
  results[name] = { ok, detail };
  if (!ok) failures.push(`${name}: ${JSON.stringify(detail)}`);
}

function watchConsole(page, bucket) {
  page.on('console', (message) => {
    if (message.type() === 'error') bucket.errors.push(message.text());
  });
  page.on('pageerror', (error) => bucket.errors.push(String(error)));
}

const EMAIL = process.env.VERIFY_EMAIL ?? 'admin@sudo.ai';
const PASSWORD = process.env.VERIFY_PASSWORD ?? 'Demo123!';

// Phase 8C: the app starts signed out, so every context signs in before it sees the dashboard.
async function signIn(page, base = BASE) {
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-email').fill(EMAIL);
  await page.locator('#login-password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForSelector('table tbody tr', { timeout: 15_000 });
  // A fresh document for the dashboard: the sign-in click stops LCP observation in this one.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('table tbody tr', { timeout: 15_000 });
}

async function axeScan(page) {
  // Let entrance, badge and dialog transitions finish: axe blends a mid-transition element's
  // opacity into its contrast calculation and reports false contrast failures.
  await page
    .waitForFunction(
      () => document.getAnimations().every((animation) => animation.playState !== 'running'),
      null,
      { timeout: 5000 },
    )
    .catch(() => {});
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target.join(' ')),
      }));
  });
}

async function measureLayout(page) {
  return page.evaluate(() => {
    const shift = window.__cls ?? 0;
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      cls: Number(shift.toFixed(4)),
      lcp: window.__lcp ? Number(window.__lcp.toFixed(0)) : null,
      loadMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
    };
  });
}

const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.addInitScript(() => {
  window.__cls = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) window.__cls += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((list) => {
    window.__lcp = list.getEntries().at(-1).startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });
});

const page = await context.newPage();
const consoleLog = { errors: [] };
watchConsole(page, consoleLog);

await signIn(page);
await page.waitForTimeout(800);

check('dashboard rows', (await page.locator('table tbody tr').count()) > 0, {
  rows: await page.locator('table tbody tr').count(),
});

// Create an order through the dialog.
const productName = `Phase 5 verify ${Date.now()}`;
await page.getByRole('button', { name: 'New order' }).click();
await page.waitForSelector('dialog[open]');
await page.locator('#order-productName').fill(productName);
await page.locator('#order-quantity').fill('42');
await page.locator('#order-dueDate').fill('2031-06-01');
check('positive indicator', await page.locator('.form__ok').isVisible(), true);
await page.getByRole('button', { name: 'Create order' }).click();
await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 10_000 });
await page.waitForFunction((name) => document.body.innerText.includes(name), productName, {
  timeout: 10_000,
});
check('create order', (await page.locator(`text=${productName}`).count()) > 0, true);

// Advance a pending order.
const start = page.locator('button[aria-label^="Start order"]').first();
const target = await start.getAttribute('aria-label');
await start.click();
await page.waitForSelector('button[aria-label^="Complete order"]', { timeout: 10_000 });
check('status toggle', Boolean(target), { target });

const lightScan = await axeScan(page);
check('axe dashboard light', lightScan.length === 0, lightScan);
const metricsDesktop = await measureLayout(page);
check('cls desktop', metricsDesktop.cls < 0.1, metricsDesktop);
check('lcp desktop', metricsDesktop.lcp !== null && metricsDesktop.lcp < 2500, metricsDesktop);

// Theme toggle.
const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
await page.locator('button[aria-label$="theme"]').first().click();
await page.waitForFunction(
  (before) => document.documentElement.dataset.theme !== before,
  themeBefore,
);
const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
check('theme toggle', themeAfter !== themeBefore, { themeBefore, themeAfter });
const darkScan = await axeScan(page);
check('axe dashboard dark', darkScan.length === 0, darkScan);

// Keyboard: open the form with the shortcut, tab through it, Escape out.
await page.mouse.click(20, 500);
await page.keyboard.press('n');
await page.waitForSelector('dialog[open]');
const focusStart = await page.evaluate(() => document.activeElement?.id);
await page.keyboard.press('Tab');
const focusSecond = await page.evaluate(() => document.activeElement?.id);
await page.keyboard.press('Tab');
const focusThird = await page.evaluate(() => document.activeElement?.id);
check(
  'keyboard order',
  focusStart === 'order-productName' &&
    focusSecond === 'order-quantity' &&
    focusThird === 'order-dueDate',
  { focusStart, focusSecond, focusThird },
);
await page.keyboard.press('Escape');
await page.waitForSelector('dialog[open]', { state: 'detached' });
check('escape closes dialog', true, true);

// Responsive: no horizontal scroll at the two reference widths.
for (const width of [375, 1280]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(300);
  const scroll = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  check(`no horizontal scroll at ${width}`, scroll.scrollWidth <= scroll.clientWidth, scroll);
}
await page.setViewportSize({ width: 375, height: 780 });
const mobileScan = await axeScan(page);
check('axe dashboard mobile', mobileScan.length === 0, mobileScan);
await page.setViewportSize({ width: 1280, height: 900 });

// The other two views, both themes (dark is current).
const viewScans = {};
for (const path of ['/managements', '/dlq']) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  viewScans[`${path} dark`] = await axeScan(page);
  await page.locator('button[aria-label$="theme"]').first().click();
  await page.waitForTimeout(300);
  viewScans[`${path} light`] = await axeScan(page);
  await page.locator('button[aria-label$="theme"]').first().click();
  await page.waitForTimeout(300);
}
for (const [name, violations] of Object.entries(viewScans)) {
  check(`axe ${name}`, violations.length === 0, violations);
}

// Phase 8C: the auth screens only exist for a signed-out browser, so they get their own context.
const guest = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const authPage = await guest.newPage();
const authLog = { errors: [] };
watchConsole(authPage, authLog);
for (const path of [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/awaiting-confirmation',
]) {
  await authPage.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await authPage.waitForTimeout(600);
  const violations = await axeScan(authPage);
  check(`axe auth ${path}`, violations.length === 0, violations);
}
await authPage.setViewportSize({ width: 375, height: 780 });
await authPage.goto(`${BASE}/register`, { waitUntil: 'domcontentloaded' });
await authPage.waitForTimeout(400);
const authMobile = await authPage.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
check(
  'no horizontal scroll on the auth page at 375',
  authMobile.scrollWidth <= authMobile.clientWidth,
  authMobile,
);
const authMobileScan = await axeScan(authPage);
check('axe auth register mobile', authMobileScan.length === 0, authMobileScan);
check('auth console clean', authLog.errors.length === 0, authLog.errors);
await guest.close();

check('console clean', consoleLog.errors.length === 0, consoleLog.errors);

// Throttled 3G + 4x CPU on a fresh page, measuring CLS and load time.
const slowContext = await browser.newContext({ viewport: { width: 375, height: 812 } });
await slowContext.addInitScript(() => {
  window.__cls = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) window.__cls += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
});
const slowPage = await slowContext.newPage();
const slowLog = { errors: [] };
watchConsole(slowPage, slowLog);
const cdp = await slowContext.newCDPSession(slowPage);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 400,
  downloadThroughput: (400 * 1024) / 8,
  uploadThroughput: (400 * 1024) / 8,
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await signIn(slowPage);
await slowPage.waitForTimeout(2500);
const slowMetrics = await slowPage.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    cls: Number((window.__cls ?? 0).toFixed(4)),
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
    firstPaint: Math.round(
      performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
    ),
  };
});
check('throttled CLS', slowMetrics.cls < 0.1, slowMetrics);
check('throttled console clean', slowLog.errors.length === 0, slowLog.errors);
results.throttled = slowMetrics;

console.table(
  Object.fromEntries(
    Object.entries(results).map(([name, value]) => [
      name,
      { ok: value.ok ?? '-', detail: JSON.stringify(value.detail ?? value) },
    ]),
  ),
);

await browser.close();
if (failures.length) {
  console.error('\nFAIL\n' + failures.join('\n'));
  process.exit(1);
}
console.log('\nPASS: console clean, flows, keyboard, axe, responsive, CLS');
