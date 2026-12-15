// Phase 8F: the Firefox pass for the row FLIP that 8E measured in Chromium only. Transforms on a
// `<tr>` are the unreliable part, so this asserts what a broken FLIP would show: overlapping or
// gapped rows, and a leftover transform on a row that stopped moving.
// Needs the API on :3001, the production build on :4173, and Firefox (FIREFOX_PATH overrides the
// Playwright download). `npm run verify:firefox -w frontend`.
import { firefox } from 'playwright-core';

const BASE = process.env.APP_URL ?? 'http://localhost:4173';
const EMAIL = process.env.VERIFY_EMAIL ?? 'admin@sudo.ai';
const PASSWORD = process.env.VERIFY_PASSWORD ?? 'Demo123!';
const failures = [];

function check(name, ok, detail) {
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`,
  );
  if (!ok) failures.push(name);
}

/** Rows must stay contiguous: equal gaps, no overlap, no transform left behind. */
const geometry = () =>
  Array.from(document.querySelectorAll('tr[data-order-code]')).map((row) => ({
    code: row.dataset.orderCode,
    top: Math.round(row.getBoundingClientRect().top),
    transform: getComputedStyle(row).transform,
  }));

const browser = await firefox.launch(
  process.env.FIREFOX_PATH
    ? { executablePath: process.env.FIREFOX_PATH, headless: true }
    : { headless: true },
);
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
page.on('pageerror', (error) => errors.push(String(error)));

await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.locator('#login-email').fill(EMAIL);
await page.locator('#login-password').fill(PASSWORD);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForSelector('tr[data-order-code]', { timeout: 20_000 });

const before = await page.evaluate(geometry);
check('the table renders rows in Firefox', before.length > 1, before.length);

// Sample the rows while the removal plays: a FLIP move has to show up as a transform.
const sampling = page.evaluate(
  () =>
    new Promise((resolve) => {
      const seen = new Set();
      const deadline = performance.now() + 900;
      const sample = () => {
        for (const row of document.querySelectorAll('tr[data-order-code]')) {
          const { transform } = getComputedStyle(row);
          if (transform !== 'none') seen.add(transform);
        }
        if (performance.now() < deadline) requestAnimationFrame(sample);
        else resolve(seen.size);
      };
      requestAnimationFrame(sample);
    }),
);

const code = before[0].code;
await page.locator(`tr[data-order-code="${code}"] button[aria-label^="Delete order"]`).click();
await page.waitForSelector('.swal2-popup');
await page.click('.swal2-confirm');
const transformedRows = await sampling;

await page.waitForFunction(
  (count) => document.querySelectorAll('tr[data-order-code]').length === count - 1,
  before.length,
  {
    timeout: 10_000,
  },
);
await page.waitForTimeout(400);
const after = await page.evaluate(geometry);
const gaps = after.slice(1).map((row, index) => row.top - after[index].top);
check(
  'removal leaves the remaining rows contiguous',
  new Set(gaps).size === 1 && gaps[0] > 0,
  gaps,
);
check(
  'no row keeps a displacing transform once it has stopped moving',
  // Firefox keeps an identity matrix on a `tr` that finished a FLIP: harmless, and the only
  // difference against Chromium, which drops back to `none`.
  after.every((row) => row.transform === 'none' || row.transform === 'matrix(1, 0, 0, 1, 0, 0)'),
  after
    .map((row) => row.transform)
    .filter((value) => !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(value)),
);
check('the FLIP moved rows with a transform', transformedRows > 0, `${transformedRows} transforms`);

await page.waitForSelector('.toast__action');
await page.click('.toast__action');
await page.waitForFunction(
  (count) => document.querySelectorAll('tr[data-order-code]').length === count,
  before.length,
  {
    timeout: 10_000,
  },
);
await page.waitForTimeout(400);
const restored = await page.evaluate(geometry);
const restoredGaps = restored.slice(1).map((row, index) => row.top - restored[index].top);
check(
  'Undo returns the row with the layout intact',
  restored.length === before.length && new Set(restoredGaps).size === 1,
  restoredGaps,
);
check('no console errors in Firefox', errors.length === 0, errors.slice(0, 2));

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} Firefox check(s) failed`);
  process.exit(1);
}
console.log('\nFirefox row FLIP checks passed');
