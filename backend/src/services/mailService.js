import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transport = null;
let outboxNoticeShown = false;

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

function render(title, lines) {
  const body = lines.map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join('');
  return `<!doctype html><html lang="en"><body style="font-family:system-ui,sans-serif;color:#0f172a;background:#f8fafc;padding:24px"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px"><h1 style="font-size:18px;margin:0 0 16px">${escapeHtml(title)}</h1>${body}</div></body></html>`;
}

function build({ to, subject, title, lines }) {
  return {
    to,
    subject,
    text: [title, '', ...lines, '', '— SuDu AI'].join('\n'),
    html: render(title, lines),
  };
}

export async function send(message) {
  if (env.mail.host && env.mail.user) {
    transport ??= nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.port === 465,
      auth: { user: env.mail.user, pass: env.mail.pass },
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
    try {
      await transport.sendMail({ from: env.mail.from, ...message });
      return { delivered: 'smtp' };
    } catch (error) {
      console.error('[mail] SMTP delivery failed', error.message);
      return { delivered: 'failed' };
    }
  }

  fs.mkdirSync(env.mail.outboxDir, { recursive: true });
  const file = path.join(env.mail.outboxDir, `${Date.now()}-${randomUUID()}.eml`);
  const content = [
    `To: ${message.to}`,
    `From: ${env.mail.from}`,
    `Subject: ${message.subject}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    message.text,
  ].join('\n');
  fs.writeFileSync(file, content, 'utf8');
  if (!outboxNoticeShown) {
    console.info(`[mail] SMTP is not configured; writing mail to ${env.mail.outboxDir}`);
    outboxNoticeShown = true;
  }
  return { delivered: 'file', file };
}

export function newRegistration(user) {
  return build({
    to: env.bootstrap.email,
    subject: 'New registration waiting for approval',
    title: 'A new account is waiting for your review',
    lines: [
      `${user.name} (${user.email}) asked to join as ${user.requested_role ?? user.role}.`,
      `Review the request at ${env.appBaseUrl}/admin/users.`,
    ],
  });
}

export function accountExists(user) {
  return build({
    to: user.email,
    subject: 'Someone tried to register with your email',
    title: 'That email already has an account',
    lines: [
      'If this was you, sign in or reset your password instead of registering again.',
      `Sign in at ${env.appBaseUrl}/login.`,
      'If it was not you, you can ignore this message.',
    ],
  });
}

export function accountApproved(user) {
  return build({
    to: user.email,
    subject: 'Your SuDu AI account is approved',
    title: 'You can sign in now',
    lines: [
      `Your account was approved with the role ${user.role}.`,
      `Sign in at ${env.appBaseUrl}/login.`,
    ],
  });
}

export function accountRejected(user, reason) {
  return build({
    to: user.email,
    subject: 'Your SuDu AI registration was not approved',
    title: 'Registration not approved',
    lines: [
      reason
        ? `The administrator gave this reason: ${reason}`
        : 'An administrator did not approve this request.',
      `Contact ${env.bootstrap.email} if you think this is a mistake.`,
    ],
  });
}

export function passwordReset(user, link) {
  return build({
    to: user.email,
    subject: 'Reset your SuDu AI password',
    title: 'Reset your password',
    lines: [
      `Use this link within 30 minutes: ${link}`,
      'If you did not ask for this, you can ignore the message.',
    ],
  });
}

export function passwordChanged(user) {
  return build({
    to: user.email,
    subject: 'Your SuDu AI password changed',
    title: 'Password changed',
    lines: [
      'Your password was changed and every other session was signed out.',
      `If this was not you, contact ${env.bootstrap.email} immediately.`,
    ],
  });
}
