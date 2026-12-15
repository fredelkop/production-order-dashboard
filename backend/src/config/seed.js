import { randomUUID } from 'node:crypto';
import env from './env.js';
import { count, insert } from '../repositories/orderRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import { addDays, calculatePriority, todayInKualaLumpur } from '../services/orderService.js';
import { hashPassword } from '../services/passwordService.js';

const SAMPLE_ORDERS = [
  { productName: 'CNC Aerospace Aluminum Housing', quantity: 480, status: 'Pending', dueInDays: 3 },
  {
    productName: '5-Axis Servo Actuator Assembly',
    quantity: 120,
    status: 'In Progress',
    dueInDays: 1,
  },
  { productName: 'Hydraulic Manifold Block', quantity: 60, status: 'Pending', dueInDays: 12 },
  { productName: 'SMT PCB Controller Rev-D', quantity: 2400, status: 'Pending', dueInDays: 20 },
  {
    productName: 'Stainless Steel Valve Body',
    quantity: 900,
    status: 'In Progress',
    dueInDays: -2,
  },
  { productName: 'EV Battery Cooling Plate', quantity: 5000, status: 'Completed', dueInDays: 30 },
];

export function ensureBootstrapAdmin() {
  const email = env.bootstrap.email.trim().toLowerCase();
  if (!email || userRepository.findByEmail(email)) return;

  // Google sign-in needs no password. Set ADMIN_BOOTSTRAP_PASSWORD to allow a password login
  // before GOOGLE_CLIENT_ID exists; never print a generated secret to a log.
  userRepository.insert({
    id: `usr_${randomUUID()}`,
    email,
    name: 'SuDu AI Administrator',
    passwordHash: env.bootstrap.password ? hashPassword(env.bootstrap.password) : null,
    emailVerifiedAt: new Date().toISOString(),
    role: 'Admin',
    status: 'approved',
    approvedAt: new Date().toISOString(),
  });
}

export function seedDatabase() {
  ensureBootstrapAdmin();
  if (count() > 0) return;
  const today = todayInKualaLumpur();
  const createdAt = new Date().toISOString();

  for (const sample of SAMPLE_ORDERS) {
    const dueDate = addDays(today, sample.dueInDays);
    const { score, tier } = calculatePriority(sample.quantity, dueDate);
    insert({
      productName: sample.productName,
      quantity: sample.quantity,
      status: sample.status,
      dueDate,
      priorityScore: score,
      priorityTier: tier,
      createdAt,
    });
  }
}
