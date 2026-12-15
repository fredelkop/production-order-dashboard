import { z } from 'zod';
import { sortValues } from './sort.js';

const STATUS_BY_LOWER = {
  pending: 'Pending',
  'in progress': 'In Progress',
  'in-progress': 'In Progress',
  completed: 'Completed',
};

const orderStatus = z.enum(['Pending', 'In Progress', 'Completed']);

// Postel's Law: accept "in progress" or "IN PROGRESS" and store the canonical label.
function normalizeStatus(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return STATUS_BY_LOWER[trimmed.toLowerCase()] ?? trimmed;
}

function isRealCalendarDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(100).default(20);

function sortParam(resource) {
  const allowed = new Set(sortValues(resource));
  return z
    .string()
    .max(40)
    .refine((value) => allowed.has(value), 'Unsupported sort value')
    .optional();
}

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

// Users use opaque string ids (`usr_...`), unlike the numeric order, management and DLQ ids.
export const userIdParamSchema = z.object({
  id: z.string().trim().min(3).max(80),
});

export const createOrderSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(1, 'Product name is required')
    .max(120, 'Product name is too long'),
  quantity: z.coerce
    .number()
    .int('Quantity must be a whole number')
    .positive('Quantity must be greater than zero')
    .max(1_000_000, 'Quantity must be 1,000,000 or less'),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must use YYYY-MM-DD')
    .refine(isRealCalendarDate, 'Due date is not a real calendar date'),
});

export const updateOrderSchema = z.object({
  status: z.preprocess(normalizeStatus, orderStatus),
  version: z.coerce.number().int().min(1).optional(),
});

export const deleteOrderSchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});

export const listOrdersQuerySchema = z.object({
  page,
  limit,
  status: z.preprocess(normalizeStatus, orderStatus.optional()),
  tier: z.enum(['Critical', 'High', 'Normal']).optional(),
  q: z.string().trim().max(120).optional(),
  sort: sortParam('orders'),
});

export const tokenLoginSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(200),
  password: z.string().min(1).max(200),
});

export const tokenRefreshSchema = z.object({
  refreshToken: z.string().min(20).max(4000),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(200),
  password: z.string().min(1).max(200),
  recaptchaToken: z.string().max(4000).optional(),
});

const REQUESTABLE_ROLES = ['Production Manager', 'Shop Floor Operator'];

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  password: z.string().min(10, 'Use at least 10 characters').max(128),
  requestedRole: z.enum(REQUESTABLE_ROLES, 'Choose a role'),
  recaptchaToken: z.string().max(4000).optional(),
  website: z.string().max(200).optional(),
});

export const googleLoginSchema = z.object({
  credential: z.string().min(10).max(8000),
  nonce: z.string().min(8).max(200),
  recaptchaToken: z.string().max(4000).optional(),
});

export const googleCompleteSchema = z.object({
  signupTicket: z.string().min(10).max(4000),
  requestedRole: z.enum(REQUESTABLE_ROLES, 'Choose a role'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(200),
  recaptchaToken: z.string().max(4000).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(500),
  password: z.string().min(10, 'Use at least 10 characters').max(128),
});

export const notificationQuerySchema = z.object({
  page,
  limit,
  unread: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  sort: sortParam('notifications'),
});

const USER_ROLES = ['Admin', 'Production Manager', 'Shop Floor Operator'];
const USER_STATUSES = ['pending', 'approved', 'rejected', 'suspended'];

export const listUsersQuerySchema = z.object({
  page,
  limit,
  q: z.string().trim().max(120).optional(),
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(USER_ROLES).optional(),
  sort: sortParam('users'),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Enter a full name').max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  role: z.enum(USER_ROLES, 'Choose a role'),
  status: z.enum(['approved', 'pending']).default('approved'),
  sendInvite: z.boolean().default(true),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a full name').max(120).optional(),
    role: z.enum(USER_ROLES, 'Choose a role').optional(),
    status: z.enum(USER_STATUSES).optional(),
    statusReason: z.string().trim().max(300).optional(),
    version: z.coerce.number().int().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.name && !value.role && !value.status) {
      ctx.addIssue({ code: 'custom', message: 'Nothing to update' });
    }
    if (value.status === 'rejected' && (value.statusReason ?? '').length < 3) {
      ctx.addIssue({
        code: 'custom',
        message: 'Give a reason for the rejection',
        path: ['statusReason'],
      });
    }
  });

export const managementSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  site: z.string().trim().min(2).max(120),
  dailyCapacity: z.coerce.number().int().min(1).max(1_000_000),
  active: z.boolean().default(true),
});

export const managementUpdateSchema = managementSchema.partial();

export const listManagementsQuerySchema = z.object({
  page,
  limit,
  q: z.string().trim().max(120).optional(),
  active: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  sort: sortParam('managements'),
});

export const listDlqQuerySchema = z.object({
  page,
  limit,
  status: z.enum(['pending', 'retried']).optional(),
  sort: sortParam('dlq'),
});

export const pollQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  timeoutMs: z.coerce.number().int().min(0).max(30_000).default(25_000),
});
