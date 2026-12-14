import { created, ok } from '../envelope.js';
import * as managementService from '../services/managementService.js';

export function list(req, res) {
  const { rows, total, page, limit, totalPages } = managementService.list(req.valid.query);
  ok(res, rows, { total, page, limit, totalPages });
}

export function get(req, res) {
  ok(res, managementService.get(req.valid.params.id));
}

export function create(req, res) {
  created(res, managementService.create(req.valid.body));
}

export function update(req, res) {
  ok(res, managementService.update(req.valid.params.id, req.valid.body));
}

export function remove(req, res) {
  managementService.remove(req.valid.params.id);
  ok(res, { id: req.valid.params.id, deleted: true });
}
