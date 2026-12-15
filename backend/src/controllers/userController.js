import { created, ok } from '../envelope.js';
import * as userService from '../services/userService.js';

export async function list(req, res) {
  const { rows, total, page, limit, totalPages } = userService.list(req.valid.query);
  ok(res, rows, { total, page, limit, totalPages });
}

export function get(req, res) {
  ok(res, userService.detail(req.valid.params.id));
}

export async function create(req, res) {
  created(res, await userService.create(req.valid.body, req.user));
}

export async function update(req, res) {
  ok(res, await userService.update(req.valid.params.id, req.valid.body, req.user));
}

export async function sendReset(req, res) {
  ok(res, await userService.sendReset(req.valid.params.id, req.user));
}

export function remove(req, res) {
  ok(res, userService.remove(req.valid.params.id, req.user));
}
