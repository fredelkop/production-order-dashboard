import env from '../config/env.js';
import { AppError } from '../errors.js';
import { publish } from '../infrastructure/eventBus.js';
import { enqueue } from '../infrastructure/jobQueue.js';
import * as orderRepository from '../repositories/orderRepository.js';
import * as dlqService from './dlqService.js';

const KL_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.timezone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const STATUS_FLOW = {
  Pending: ['In Progress'],
  'In Progress': ['Pending', 'Completed'],
  Completed: [],
};

export function todayInKualaLumpur(now = new Date()) {
  return KL_DATE.format(now);
}

function dayNumber(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function addDays(dateString, days) {
  const shifted = new Date((dayNumber(dateString) + days) * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

export function daysUntil(dueDate, now = new Date()) {
  return dayNumber(dueDate) - dayNumber(todayInKualaLumpur(now));
}

export function calculatePriority(quantity, dueDate, now = new Date()) {
  const days = daysUntil(dueDate, now);
  const urgency = Math.min(60, Math.max(0, 60 - 4 * (days - 2)));
  const volume = Math.min(40, Math.round(quantity / 25));
  const score = Math.max(1, Math.min(100, urgency + volume));
  const tier = score >= 75 ? 'Critical' : score >= 45 ? 'High' : 'Normal';
  return { score, tier, days, urgent: days <= 2, overdue: days < 0 };
}

function handOff(order) {
  try {
    enqueue('mes.schedule', { orderId: order.id, orderCode: order.order_code });
    enqueue('audit.record', { entity: 'order', entityId: order.id, action: 'order.created' });
  } catch (error) {
    // The order is already durable; park the failed hand-off in the DLQ instead of losing it.
    dlqService.record({
      jobId: order.order_code,
      jobType: 'mes.schedule',
      payload: { orderId: order.id },
      error,
      attempts: 0,
    });
  }
}

export function createOrderSaga({ productName, quantity, dueDate }, now = new Date()) {
  const { score, tier } = calculatePriority(quantity, dueDate, now);
  const order = orderRepository.insert({
    productName,
    quantity,
    status: 'Pending',
    dueDate,
    priorityScore: score,
    priorityTier: tier,
    createdAt: now.toISOString(),
  });

  handOff(order);
  publish('order.created', order);
  return order;
}

export function listOrders({ status, tier, q, page, limit, sort }) {
  const { rows, total } = orderRepository.list({ status, tier, search: q, page, limit, sort });
  return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export function getOrder(id) {
  const order = orderRepository.findById(id);
  if (!order) throw new AppError(404, `Order ${id} was not found`);
  return order;
}

export function updateStatus(id, { status, version }, actor) {
  const order = getOrder(id);
  if (order.status === status) throw new AppError(400, `Order ${id} is already ${status}`);

  const allowed = STATUS_FLOW[order.status] ?? [];
  const isAdmin = actor?.role === 'Admin';
  if (!allowed.includes(status) && !isAdmin) {
    throw new AppError(400, `Cannot move an order from ${order.status} to ${status}`);
  }

  const updated = orderRepository.updateStatus(id, status, version, new Date().toISOString());
  if (!updated) {
    throw new AppError(409, 'Order was modified by someone else, reload and try again', {
      data: orderRepository.findById(id),
    });
  }

  publish('order.updated', updated);
  return updated;
}

export function cloneOrder(id) {
  const original = getOrder(id);
  return createOrderSaga({
    productName: original.product_name,
    quantity: original.quantity,
    dueDate: original.due_date,
  });
}

function audit(action, order, extra = {}) {
  try {
    enqueue('audit.record', {
      entity: 'order',
      entityId: order.id,
      action,
      payload: { orderCode: order.order_code, ...extra },
    });
  } catch (error) {
    dlqService.record({
      jobId: order.order_code,
      jobType: 'audit.record',
      payload: { orderId: order.id },
      error,
      attempts: 0,
    });
  }
}

export function deleteOrder(id, { version } = {}) {
  const order = getOrder(id);
  const stale = () =>
    new AppError(409, 'Order was modified by someone else, reload and try again', {
      data: orderRepository.findById(id) ?? order,
    });
  if (version && version !== order.version) throw stale();
  if (!orderRepository.softDelete(id, version, new Date().toISOString())) throw stale();

  audit('order.deleted', order);
  publish('order.deleted', order);
  return { id: order.id, order_code: order.order_code, deleted: true };
}

export function restoreOrder(id) {
  const order = orderRepository.findAnyById(id);
  if (!order) throw new AppError(404, `Order ${id} was not found`);
  if (!order.deleted_at) throw new AppError(400, `Order ${id} is not deleted`);
  if (!orderRepository.restore(id, new Date().toISOString())) {
    throw new AppError(409, 'Order was modified by someone else, reload and try again');
  }

  const restored = orderRepository.findById(id);
  audit('order.restored', restored);
  publish('order.restored', restored);
  return restored;
}
