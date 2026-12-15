// Phase 8F end-to-end: register → pending → admin approves → sign in → curl token, the idle
// timeout with a mocked clock, swipe-to-delete with Undo, and axe on every phase-8 page in both
// themes. Needs the API on :3001 and the production build on :4173 (vite preview).
// `npm run test:e2e -w frontend` runs this script and then the 320px sweep.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// A local Brave or Edge keeps the dev loop honest; CI has neither and uses the Playwright build.
const browserPath = [
  process.env.BROWSER_PATH,
  `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
  `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
].find((candidate) => candidate && existsSync(candidate));

const BASE = process.env.APP_URL ?? 'http://localhost:4173';
const API = process.env.API_URL ?? 'http://localhost:3001';
const ADMIN = {
  email: process.env.VERIFY_EMAIL ?? 'admin@sudo.ai',
  password: process.env.VERIFY_PASSWORD ?? 'Demo123!',
};
const STAMP = Date.now();
const APPLICANT = {
  name: `E2E ${STAMP}`,
  email: `e2e.${STAMP}@sudo.ai`,
  password: 'E2e-runner-2026!',
};

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures.push(`${name}${detail === undefined ? '' : `: ${JSON.stringify(detail)}`}`);
}

function watchConsole(page, errors) {
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(String(error)));
}

/** A mid-transition element is not a layout or contrast failure. */
async function settle(page) {
  await page
    .waitForFunction(
      () => document.getAnimations().every((animation) => animation.playState !== 'running'),
      null,
      { timeout: 5000 },
    )
    .catch(() => {});
}

async function axeScan(page) {
  await settle(page);
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
      );
  });
}

async function signIn(page, { email, password }, ready = 'table tbody tr') {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForSelector(ready, { timeout: 20_000 });
}

async function setTheme(page, scheme) {
  const isDark = await page.evaluate(() => document.documentElement.dataset.theme === 'dark');
  if ((scheme === 'dark') !== isDark) {
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await page.waitForFunction(
      (dark) => (document.documentElement.dataset.theme === 'dark') === dark,
      scheme === 'dark',
    );
  }
  await settle(page);
}

const browser = await chromium.launch(
  browserPath ? { executablePath: browserPath, headless: true } : { headless: true },
);

// ---------------------------------------------------------------- register → pending → approved
const applicant = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await applicant.newPage();
const applicantConsole = [];
watchConsole(page, applicantConsole);

await page.goto(`${BASE}/register`, { waitUntil: 'domcontentloaded' });
await page.locator('#register-name').fill(APPLICANT.name);
await page.locator('#register-email').fill(APPLICANT.email);
await page.locator('#register-password').fill(APPLICANT.password);
await page.getByRole('radio', { name: /Production Manager/ }).check();
await page.getByRole('button', { name: 'Request an account' }).click();
await page.waitForURL('**/awaiting-confirmation', { timeout: 20_000 });
check(
  'register lands on Awaiting Confirmation',
  await page.getByRole('heading', { name: 'Waiting for approval' }).isVisible(),
);

// The register response is uniform by design, so the status token arrives with the first
// sign-in attempt that the server turns away.
await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.locator('#login-email').fill(APPLICANT.email);
await page.locator('#login-password').fill(APPLICANT.password);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL('**/awaiting-confirmation', { timeout: 20_000 });
const checkNow = page.getByRole('button', { name: 'Check now' });
await checkNow.waitFor({ timeout: 20_000 });
check('a pending account is refused with a status token', await checkNow.isVisible());

const admin = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const adminPage = await admin.newPage();
const adminConsole = [];
watchConsole(adminPage, adminConsole);
await signIn(adminPage, ADMIN);
await adminPage.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' });
await adminPage.locator('.search__input').fill(APPLICANT.email);
const approve = adminPage.getByRole('button', { name: `Approve ${APPLICANT.name}` });
await approve.waitFor({ timeout: 20_000 });
await approve.click();
await approve.waitFor({ state: 'detached', timeout: 20_000 });
check('an admin approves the applicant from the Users page', true);

await checkNow.click();
await page.getByRole('heading', { name: "You're approved" }).waitFor({ timeout: 20_000 });
check('the awaiting page reports the approval', true);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL('**/login', { timeout: 10_000 });
await page.locator('#login-email').fill(APPLICANT.email);
await page.locator('#login-password').fill(APPLICANT.password);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForSelector('table tbody tr', { timeout: 20_000 });
check('the approved account signs in', true);
// The 403 that a pending sign-in earns is the API's documented answer and reaches the network log
// as a resource failure; it is not a script error.
check(
  'the applicant flow logs no script errors',
  applicantConsole.filter((text) => !text.includes('Failed to load resource')).length === 0,
  applicantConsole,
);

// ------------------------------------------------------------------------------ curl access (R14)
const tokenResponse = await fetch(`${API}/api/auth/token`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: APPLICANT.email, password: APPLICANT.password }),
});
const tokenBody = await tokenResponse.json();
check(
  'POST /auth/token returns a pair in the body',
  tokenResponse.status === 200 &&
    Boolean(tokenBody.data?.accessToken) &&
    Boolean(tokenBody.data?.refreshToken),
  tokenResponse.status,
);
const ordersResponse = await fetch(`${API}/api/orders?limit=1`, {
  headers: { authorization: `Bearer ${tokenBody.data.accessToken}` },
});
check('that token reads the order list', ordersResponse.status === 200, ordersResponse.status);

// --------------------------------------------------------------------- swipe delete + Undo (R19/R22)
await adminPage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
await adminPage.waitForSelector('tr[data-order-code]', { timeout: 20_000 });
const row = adminPage.locator('tr[data-order-code]').first();
const code = await row.getAttribute('data-order-code');
await row.scrollIntoViewIfNeeded();
const box = await row.boundingBox();
const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
const pointer = (type, x) =>
  adminPage.evaluate(
    ({ type, x, y }) => {
      const target = document.elementFromPoint(x, y);
      target.dispatchEvent(
        new PointerEvent(type, {
          pointerType: 'touch',
          pointerId: 1,
          bubbles: true,
          clientX: x,
          clientY: y,
        }),
      );
    },
    { type, x, y: point.y },
  );
await pointer('pointerdown', point.x);
await pointer('pointermove', point.x - 50);
await pointer('pointermove', point.x - 90);
await pointer('pointerup', point.x - 90);
await adminPage.waitForTimeout(400);
check(
  'a touch swipe reveals the Delete panel',
  await adminPage.locator(`tr[data-order-code="${code}"] .swipe-panel__action`).isVisible(),
);

await adminPage
  .locator(`tr[data-order-code="${code}"] .swipe-panel__action`)
  .dispatchEvent('click');
await adminPage.waitForSelector('.swal2-popup', { timeout: 10_000 });
await adminPage.click('.swal2-confirm');
await adminPage.waitForSelector(`tr[data-order-code="${code}"]`, {
  state: 'detached',
  timeout: 15_000,
});
check('the confirmed delete removes the row', true);
await adminPage.waitForSelector('.toast__action', { timeout: 10_000 });
await adminPage.click('.toast__action');
await adminPage.waitForSelector(`tr[data-order-code="${code}"]`, { timeout: 15_000 });
check('Undo restores the row', true);

// ----------------------------------------------------------------- tap targets at 375px (R-03)
async function smallTargets(page) {
  return page.evaluate(() => {
    const small = [];
    for (const el of document.querySelectorAll(
      'button, select, [role="button"], input[type="checkbox"]',
    )) {
      // A hidden duplicate (the swipe panel) is not the control a thumb has to hit.
      if (el.closest('[aria-hidden="true"]')) continue;
      const rect = el.getBoundingClientRect();
      const min = el.type === 'checkbox' ? 24 : 44;
      if (!rect.width || !rect.height || (rect.width >= min && rect.height >= min)) continue;
      small.push(
        `${el.tagName.toLowerCase()} "${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20)}" ${Math.round(rect.width)}x${Math.round(rect.height)}`,
      );
    }
    return small.slice(0, 5);
  });
}

await adminPage.setViewportSize({ width: 375, height: 780 });
for (const path of ['/', '/admin/users']) {
  await adminPage.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await adminPage.waitForSelector('.page', { timeout: 20_000 });
  await settle(adminPage);
  const small = await smallTargets(adminPage);
  check(`44px targets at 375 on ${path}`, small.length === 0, small);
}
await adminPage.setViewportSize({ width: 1280, height: 900 });

// ------------------------------------------------------------------------ axe, both themes (R1/R12)
const guest = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const guestPage = await guest.newPage();
const guestConsole = [];
watchConsole(guestPage, guestConsole);
const AUTH_PAGES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/awaiting-confirmation',
];
for (const scheme of ['light', 'dark']) {
  await guestPage.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await setTheme(guestPage, scheme);
  for (const path of AUTH_PAGES) {
    await guestPage.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
    await setTheme(guestPage, scheme);
    const violations = await axeScan(guestPage);
    check(`axe ${scheme} ${path}`, violations.length === 0, violations);
  }
  await adminPage.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' });
  await adminPage.waitForSelector('table tbody tr', { timeout: 20_000 });
  await setTheme(adminPage, scheme);
  const violations = await axeScan(adminPage);
  check(`axe ${scheme} /admin/users`, violations.length === 0, violations);
}
check(
  'auth and admin pages log no console errors',
  guestConsole.length === 0 && adminConsole.length === 0,
  [...guestConsole, ...adminConsole],
);

// --------------------------------------------------------------------- idle timeout, clock mocked (R15)
const clockContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const clockPage = await clockContext.newPage();
await clockPage.clock.install({ time: new Date('2026-12-15T09:00:00+08:00') });
await signIn(clockPage, ADMIN);
await clockPage.clock.fastForward(29 * 60_000);
await clockPage.getByText("You'll be signed out soon").waitFor({ timeout: 15_000 });
check('the idle warning appears at 29 minutes', true);
await clockPage.clock.fastForward(61_000);
await clockPage.waitForURL(/reason=timeout/, { timeout: 20_000 });
check(
  '30 idle minutes return to the sign-in page with the calm notice',
  await clockPage.getByText(/30 minutes of inactivity/).isVisible(),
);

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} e2e check(s) failed\n${failures.join('\n')}`);
  process.exit(1);
}
console.log('\nAll e2e checks passed');
