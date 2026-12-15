// Third-party identity scripts. Loaded only when an auth page mounts, never on the dashboard,
// and only when the owner has put a key in the build environment.

export const SUPPORT_EMAIL = 'syazwanmarzuki7103@gmail.com';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '';

export const googleConfigured = Boolean(GOOGLE_CLIENT_ID);

// The footer notice may only claim reCAPTCHA protection when the widget will actually load.
export const recaptchaConfigured = Boolean(RECAPTCHA_SITE_KEY);

const loads = new Map();

function loadScript(src) {
  if (!loads.has(src)) {
    loads.set(
      src,
      new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => {
          loads.delete(src);
          reject(new Error(`Could not load ${src}`));
        };
        document.head.append(script);
      }),
    );
  }
  return loads.get(src);
}

/**
 * A reCAPTCHA v3 token for one action. Returns undefined when the owner has not set a site key,
 * which matches the server's default of `RECAPTCHA_ENABLED=false`.
 */
export async function recaptchaToken(action) {
  if (!RECAPTCHA_SITE_KEY) return undefined;
  try {
    await loadScript(
      `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(RECAPTCHA_SITE_KEY)}`,
    );
    await new Promise((resolve) => window.grecaptcha.ready(resolve));
    return await window.grecaptcha.execute(RECAPTCHA_SITE_KEY, { action });
  } catch {
    // A blocked script must not strand the form; the server decides whether it can proceed.
    return undefined;
  }
}

let googleNonce = '';

/** Renders Google's own button into `element` and hands back the ID token plus its nonce. */
export async function renderGoogleButton(element, onCredential, theme = 'outline') {
  if (!GOOGLE_CLIENT_ID) return false;
  await loadScript('https://accounts.google.com/gsi/client');
  googleNonce = crypto.randomUUID();
  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce: googleNonce,
    callback: (response) => onCredential(response.credential, googleNonce),
  });
  window.google.accounts.id.renderButton(element, {
    type: 'standard',
    theme: theme === 'dark' ? 'filled_black' : 'outline',
    size: 'large',
    shape: 'rectangular',
    text: 'continue_with',
    width: Math.min(320, element.clientWidth || 320),
  });
  return true;
}
