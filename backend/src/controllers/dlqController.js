import { ok } from '../envelope.js';
import * as dlqService from '../services/dlqService.js';

export function list(req, res) {
  const { rows, total, page, limit, totalPages } = dlqService.list(req.valid.query);
  ok(res, rows, { total, page, limit, totalPages });
}

export function retry(req, res) {
  ok(res, dlqService.retry(req.valid.params.id));
}

export function purge(req, res) {
  dlqService.purge(req.valid.params.id);
  ok(res, { id: req.valid.params.id, deleted: true });
}
