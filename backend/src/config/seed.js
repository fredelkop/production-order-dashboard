import { randomUUID } from 'node:crypto';
import env from './env.js';
import { existsByName, insert as insertOrder } from '../repositories/orderRepository.js';
import {
  findByCode as findManagementByCode,
  insert as insertManagement,
} from '../repositories/managementRepository.js';
import * as notificationRepository from '../repositories/notificationRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import { addDays, calculatePriority, todayInKualaLumpur } from '../services/orderService.js';
import { hashPassword } from '../services/passwordService.js';

const SAMPLE_ORDERS = [
  {
    productName: 'CNC Aerospace Aluminum Housing',
    quantity: 1200,
    status: 'In Progress',
    dueInDays: 2,
  },
  { productName: '5-Axis Servo Actuator', quantity: 450, status: 'Pending', dueInDays: 5 },
  { productName: 'Hydraulic Manifold Block', quantity: 800, status: 'In Progress', dueInDays: -1 },
  { productName: 'SMT PCB Controller Rev-D', quantity: 5000, status: 'Pending', dueInDays: 9 },
  { productName: '316L Stainless Pump Shaft', quantity: 600, status: 'Pending', dueInDays: 14 },
  {
    productName: 'ABS Control Panel Bezel (injection moulded)',
    quantity: 12000,
    status: 'Pending',
    dueInDays: 21,
  },
  {
    productName: '48V Lithium-Ion Battery Pack Module',
    quantity: 350,
    status: 'In Progress',
    dueInDays: 3,
  },
  {
    productName: 'Brushless DC Motor Stator Assembly',
    quantity: 2500,
    status: 'Pending',
    dueInDays: 7,
  },
  {
    productName: 'Industrial HMI Wire Harness',
    quantity: 1800,
    status: 'In Progress',
    dueInDays: 11,
  },
  {
    productName: 'Aluminium Heat Sink Extrusion 120 mm',
    quantity: 3000,
    status: 'Completed',
    dueInDays: -3,
  },
  { productName: 'Pneumatic Cylinder Seal Kit', quantity: 9000, status: 'Pending', dueInDays: 30 },
  {
    productName: 'Precision Ball Screw Assembly 25 mm',
    quantity: 150,
    status: 'Pending',
    dueInDays: 1,
  },
  {
    productName: 'Powder-Coated Steel Chassis Frame',
    quantity: 700,
    status: 'Completed',
    dueInDays: -6,
  },
  { productName: '100 W LED Driver Module', quantity: 4000, status: 'Pending', dueInDays: 18 },
];

const SAMPLE_MANAGEMENTS = [
  {
    code: 'CNC-L2',
    name: 'Line 2 CNC machining cell',
    site: 'Shah Alam Plant',
    dailyCapacity: 480,
  },
  { code: 'SMT-L1', name: 'SMT assembly line 1', site: 'Bayan Lepas Plant', dailyCapacity: 1200 },
  { code: 'ASSY-L3', name: 'Final assembly line 3', site: 'Shah Alam Plant', dailyCapacity: 640 },
  { code: 'PAINT-L1', name: 'Powder coating line', site: 'Johor Plant', dailyCapacity: 320 },
  {
    code: 'QA-CAL',
    name: 'Calibration and metrology bay',
    site: 'Shah Alam Plant',
    dailyCapacity: 96,
  },
  {
    code: 'MAINT-CREW',
    name: 'Preventive maintenance crew',
    site: 'All sites',
    dailyCapacity: 24,
    active: false,
  },
];

const DEMO_USERS = [
  {
    email: 'admin@sudo.ai',
    name: 'Aina Rahman',
    role: 'Admin',
    status: 'approved',
  },
  {
    email: 'manager@sudo.ai',
    name: 'Lim Wei Sheng',
    role: 'Production Manager',
    status: 'approved',
  },
  {
    email: 'operator@sudo.ai',
    name: 'Siti Nurhaliza',
    role: 'Shop Floor Operator',
    status: 'approved',
  },
  {
    email: 'farah.nadia@example.com',
    name: 'Farah Nadia',
    role: 'Production Manager',
    status: 'pending',
  },
  {
    email: 'arun.raj@example.com',
    name: 'Arun Raj',
    role: 'Shop Floor Operator',
    status: 'pending',
  },
  {
    email: 'kevin.tan@example.com',
    name: 'Kevin Tan',
    role: 'Production Manager',
    status: 'rejected',
    statusReason: 'No production manager vacancy at this site yet',
  },
  {
    email: 'nurul.huda@example.com',
    name: 'Nurul Huda',
    role: 'Shop Floor Operator',
    status: 'suspended',
    statusReason: 'Suspended pending a safety induction',
  },
];

// Six per administrator, four per manager, two per operator, with a read/unread mix.
const SAMPLE_NOTIFICATIONS = {
  'admin@sudo.ai': [
    [
      'order',
      'success',
      'New order PO-000001',
      'CNC Aerospace Aluminum Housing · 1,200 pcs',
      false,
    ],
    ['order', 'info', 'New order PO-000004', 'SMT PCB Controller Rev-D · 5,000 pcs', false],
    [
      'account',
      'info',
      'New registration waiting for approval',
      'Farah Nadia asked to join as Production Manager',
      false,
    ],
    [
      'system',
      'warning',
      'Line 2 CNC machining cell is over capacity',
      'Planned 1,200 pcs against a 480 pcs daily capacity',
      false,
    ],
    [
      'order',
      'info',
      'Order PO-000003 is now In Progress',
      'Hydraulic Manifold Block is overdue by one day',
      true,
    ],
    [
      'system',
      'success',
      'Daily cleanup finished',
      'Expired sessions and old notifications were removed',
      true,
    ],
  ],
  'manager@sudo.ai': [
    [
      'order',
      'warning',
      'Order PO-000003 is overdue',
      'Hydraulic Manifold Block was due yesterday',
      false,
    ],
    ['order', 'info', 'New order PO-000002', '5-Axis Servo Actuator · 450 pcs', false],
    [
      'account',
      'info',
      'Your account is approved',
      'You can sign in and use the dashboard now',
      true,
    ],
    [
      'system',
      'info',
      'Shift handover checklist due',
      'Complete the checklist before the 22:00 handover',
      false,
    ],
  ],
  'operator@sudo.ai': [
    [
      'order',
      'info',
      'Start your first order of the shift',
      'PO-000001 CNC Aerospace Aluminum Housing',
      false,
    ],
    ['system', 'info', 'Calibration due on QA-CAL', 'The metrology bay is booked for 14:00', true],
  ],
};

function bootstrapPasswordHash() {
  if (env.bootstrap.password) return hashPassword(env.bootstrap.password);
  // Without a Google client a password is the only way in. Demo mode reuses DEMO_PASSWORD rather
  // than printing a generated secret to a log.
  return env.demo.users ? hashPassword(env.demo.password) : null;
}

export function ensureBootstrapAdmin() {
  const email = env.bootstrap.email.trim().toLowerCase();
  if (!email) return;

  const existing = userRepository.findByEmail(email);
  if (existing) {
    // Databases seeded before demo users existed have an admin with no usable password.
    if (!existing.password_hash && env.demo.users && !env.bootstrap.password) {
      userRepository.setPassword(existing.id, hashPassword(env.demo.password));
    }
    return;
  }

  userRepository.insert({
    id: `usr_${randomUUID()}`,
    email,
    name: 'SuDu AI Administrator',
    passwordHash: bootstrapPasswordHash(),
    emailVerifiedAt: new Date().toISOString(),
    role: 'Admin',
    status: 'approved',
    approvedAt: new Date().toISOString(),
  });
}

function seedDemoUsers() {
  const passwordHash = hashPassword(env.demo.password);
  for (const sample of DEMO_USERS) {
    if (userRepository.findByEmail(sample.email)) continue;
    userRepository.insert({
      id: `usr_${randomUUID()}`,
      email: sample.email,
      name: sample.name,
      passwordHash,
      emailVerifiedAt: new Date().toISOString(),
      role: sample.role,
      requestedRole: sample.role,
      status: sample.status,
      statusReason: sample.statusReason,
      approvedAt: sample.status === 'approved' ? new Date().toISOString() : null,
    });
  }
}

function seedOrders() {
  const today = todayInKualaLumpur();
  const createdAt = new Date().toISOString();

  for (const sample of SAMPLE_ORDERS) {
    if (existsByName(sample.productName)) continue;
    const dueDate = addDays(today, sample.dueInDays);
    const { score, tier } = calculatePriority(sample.quantity, dueDate);
    insertOrder({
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

function seedManagements() {
  for (const sample of SAMPLE_MANAGEMENTS) {
    if (findManagementByCode(sample.code)) continue;
    insertManagement({ ...sample, active: sample.active ?? true });
  }
}

function seedNotifications() {
  for (const [email, samples] of Object.entries(SAMPLE_NOTIFICATIONS)) {
    const user = userRepository.findByEmail(email);
    if (!user) continue;
    // A feed that already has rows was seeded before; re-running must not duplicate it.
    if (notificationRepository.list({ userId: user.id, limit: 1 }).total > 0) continue;

    for (const [type, severity, title, body, read] of samples) {
      const notification = notificationRepository.insert({
        userId: user.id,
        type,
        severity,
        title,
        body,
      });
      if (read) notificationRepository.markRead(notification.id, user.id);
    }
  }
}

export function seedDatabase() {
  ensureBootstrapAdmin();
  if (env.demo.users) seedDemoUsers();
  seedOrders();
  seedManagements();
  if (env.demo.users) seedNotifications();
}
