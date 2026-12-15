import { created, ok } from '../envelope.js';
import * as orderService from '../services/orderService.js';

export function list(req, res) {
  const { rows, total, page, limit, totalPages } = orderService.listOrders(req.valid.query);
  ok(res, rows, { total, page, limit, totalPages });
}

export function create(req, res) {
  created(res, orderService.createOrderSaga(req.valid.body));
}

export function clone(req, res) {
  created(res, orderService.cloneOrder(req.valid.params.id));
}

export function update(req, res) {
  ok(res, orderService.updateStatus(req.valid.params.id, req.valid.body, req.user));
}

export function remove(req, res) {
  ok(res, orderService.deleteOrder(req.valid.params.id, req.valid.body));
}

export function restore(req, res) {
  ok(res, orderService.restoreOrder(req.valid.params.id));
}
