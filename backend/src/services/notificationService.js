import { AppError } from '../errors.js';
import { publish, subscribe } from '../infrastructure/eventBus.js';
import * as notificationRepository from '../repositories/notificationRepository.js';
import * as userRepository from '../repositories/userRepository.js';

const ADMIN = ['Admin'];
const WRITERS = ['Admin', 'Production Manager'];

export function createForUser(userId, payload) {
  const notification = notificationRepository.insert({ userId, ...payload });
  publish('notification.created', { userId, id: notification.id });
  return notification;
}

function createForRoles(roles, payload) {
  for (const user of userRepository.listActiveByRoles(roles)) {
    createForUser(user.id, payload);
  }
}

export function list(userId, { unread, page, limit, sort }) {
  const { rows, total } = notificationRepository.list({ userId, unread, page, limit, sort });
  return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export function unreadCount(userId) {
  return notificationRepository.unreadCount(userId);
}

export function markRead(id, userId) {
  notificationRepository.markRead(id, userId);
  const notification = notificationRepository.findById(id, userId);
  if (!notification || notification.deleted_at) throw new AppError(404, 'Notification not found');
  return notification;
}

export function markAllRead(userId) {
  return { updated: notificationRepository.markAllRead(userId) };
}

export function remove(id, userId) {
  if (!notificationRepository.softDelete(id, userId))
    throw new AppError(404, 'Notification not found');
  return { id: Number(id), deleted: true };
}

export function restore(id, userId) {
  if (!notificationRepository.restore(id, userId))
    throw new AppError(404, 'Notification not found');
  return notificationRepository.findById(id, userId);
}

let wired = false;

export function registerSubscribers() {
  if (wired) return;
  wired = true;

  subscribe((event) => {
    const data = event.data;

    if (event.type === 'order.created') {
      createForRoles(WRITERS, {
        type: 'order',
        severity: 'info',
        title: `New order ${data.order_code}`,
        body: `${data.product_name} · ${data.quantity} pcs due ${data.due_date}`,
        link: '/',
      });
    } else if (event.type === 'order.updated') {
      createForRoles(WRITERS, {
        type: 'order',
        severity: 'info',
        title: `Order ${data.order_code} is now ${data.status}`,
        body: `${data.product_name} · priority ${data.priority_tier}`,
        link: '/',
      });
    } else if (event.type === 'order.deleted') {
      createForRoles(WRITERS, {
        type: 'order',
        severity: 'warning',
        title: `Order ${data.order_code} was deleted`,
        body: `${data.product_name} · restore it from the Undo toast or the audit trail`,
        link: '/',
      });
    } else if (event.type === 'job.failed') {
      createForRoles(ADMIN, {
        type: 'system',
        severity: 'warning',
        title: `Job ${data.jobType} moved to the dead-letter queue`,
        body: data.error,
        link: '/dlq',
      });
    } else if (event.type === 'health.degraded') {
      createForRoles(ADMIN, {
        type: 'system',
        severity: 'critical',
        title: 'System health is degraded',
        body: `DB latency ${data.db?.latencyMs ?? '?'} ms, queue depth ${data.queue?.depth ?? '?'}`,
        link: '/',
      });
    } else if (event.type === 'user.registered') {
      createForRoles(ADMIN, {
        type: 'account',
        severity: 'info',
        title: 'New registration waiting for approval',
        body: `${data.name} (${data.email}) asked to join as ${data.requested_role ?? data.role}`,
        link: '/admin/users',
      });
    } else if (event.type === 'user.approved') {
      createForUser(data.id, {
        type: 'account',
        severity: 'success',
        title: 'Your account is approved',
        body: 'You can sign in and use the dashboard now.',
        link: '/',
      });
    }
  });
}
