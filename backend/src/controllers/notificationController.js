import { ok } from '../envelope.js';
import * as notificationService from '../services/notificationService.js';

export function list(req, res) {
  const { unread, page, limit, sort } = req.valid.query;
  const { rows, total, totalPages } = notificationService.list(req.user.id, {
    unread: unread ?? false,
    page,
    limit,
    sort,
  });
  ok(res, rows, {
    total,
    page,
    limit,
    totalPages,
    unread: notificationService.unreadCount(req.user.id),
  });
}

export function read(req, res) {
  ok(res, notificationService.markRead(req.valid.params.id, req.user.id));
}

export function readAll(req, res) {
  ok(res, notificationService.markAllRead(req.user.id));
}

export function remove(req, res) {
  ok(res, notificationService.remove(req.valid.params.id, req.user.id));
}

export function restore(req, res) {
  ok(res, notificationService.restore(req.valid.params.id, req.user.id));
}
