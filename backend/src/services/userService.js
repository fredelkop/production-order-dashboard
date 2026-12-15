import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { publish } from '../infrastructure/eventBus.js';
import * as auditRepository from '../repositories/auditRepository.js';
import * as authRepository from '../repositories/authRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import * as authService from './authService.js';
import * as mailService from './mailService.js';

function audit(actor, target, action, detail) {
  auditRepository.insertUserAudit({
    actorId: actor?.id,
    targetId: target.id,
    action,
    detail,
  });
}

function parseDetail(row) {
  if (!row.detail) return { ...row, detail: null };
  try {
    return { ...row, detail: JSON.parse(row.detail) };
  } catch {
    return { ...row, detail: row.detail };
  }
}

export function list({ q, status, role, page, limit, sort }) {
  const { rows, total } = userRepository.list({
    search: q,
    status,
    role,
    page,
    limit,
    sort,
  });
  return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export function detail(id) {
  const user = userRepository.findPublicById(id);
  if (!user) throw new AppError(404, 'User not found');
  return { ...user, audit: auditRepository.listUserAudit(id).map(parseDetail) };
}

function isLastAdmin() {
  return userRepository.countActiveAdmins() <= 1;
}

// Creating a user never sets a password: the invite mail carries a single-use reset link, so the
// administrator never handles a credential.
export async function create(input, actor) {
  if (userRepository.findByEmail(input.email)) {
    throw new AppError(409, 'An account with this email already exists');
  }
  const now = new Date().toISOString();
  const user = userRepository.insert({
    id: `usr_${randomUUID()}`,
    email: input.email,
    name: input.name,
    role: input.role,
    requestedRole: input.role,
    status: input.status,
    approvedBy: input.status === 'approved' ? actor.id : null,
    approvedAt: input.status === 'approved' ? now : null,
  });
  audit(actor, user, 'created', {
    role: user.role,
    status: user.status,
    invited: input.sendInvite,
  });
  if (input.sendInvite) await authService.issuePasswordReset(user);
  return user;
}

function nextState(current, changes, actor) {
  const approving = changes.status === 'approved' && current.status !== 'approved';
  return {
    name: changes.name ?? current.name,
    role: changes.role ?? current.role,
    status: changes.status ?? current.status,
    statusReason:
      changes.statusReason ??
      ((changes.status ?? current.status) === 'approved' ? null : current.status_reason),
    approvedBy: approving ? actor.id : current.approved_by,
    approvedAt: approving ? new Date().toISOString() : current.approved_at,
  };
}

function staleError(label, user) {
  return new AppError(409, label, { data: user });
}

export async function update(id, changes, actor) {
  const current = userRepository.findPublicById(id);
  if (!current) throw new AppError(404, 'User not found');

  if (id === actor.id && changes.role && changes.role !== current.role) {
    throw new AppError(400, 'You cannot change your own role');
  }
  if (id === actor.id && changes.status && changes.status !== current.status) {
    throw new AppError(400, 'You cannot change the status of your own account');
  }

  const next = nextState(current, changes, actor);
  const staysActiveAdmin = next.role === 'Admin' && next.status === 'approved';
  if (
    current.role === 'Admin' &&
    current.status === 'approved' &&
    !staysActiveAdmin &&
    isLastAdmin()
  ) {
    throw staleError('The last active administrator cannot be demoted or suspended', current);
  }

  const { record, conflict } = userRepository.update(id, { ...next, version: changes.version });
  if (conflict) {
    throw staleError('Someone else changed this user. Reload and try again.', record);
  }

  const roleChanged = next.role !== current.role;
  const statusChanged = next.status !== current.status;
  // A live permission or access change must take effect now, not when the old token expires.
  if (roleChanged || statusChanged) authRepository.revokeUser(id);

  const action = !statusChanged
    ? roleChanged
      ? 'role_changed'
      : 'updated'
    : next.status === 'approved'
      ? current.status === 'pending'
        ? 'approved'
        : 'reactivated'
      : next.status === 'rejected'
        ? 'rejected'
        : 'suspended';
  audit(actor, record, action, {
    from: { role: current.role, status: current.status },
    to: { role: record.role, status: record.status, reason: record.status_reason },
  });

  if (statusChanged && next.status === 'approved') {
    publish('user.approved', record);
    await mailService.send(mailService.accountApproved(record));
  }
  if (statusChanged && next.status === 'rejected') {
    await mailService.send(mailService.accountRejected(record, next.statusReason));
  }
  return record;
}

export async function sendReset(id, actor) {
  const user = userRepository.findPublicById(id);
  if (!user) throw new AppError(404, 'User not found');
  await authService.issuePasswordReset(user);
  audit(actor, user, 'password_reset_sent', { email: user.email });
  return { id: user.id, sent: true };
}

export function remove(id, actor) {
  if (id === actor.id) throw new AppError(400, 'You cannot delete your own account');
  const user = userRepository.findPublicById(id);
  if (!user) throw new AppError(404, 'User not found');
  if (user.role === 'Admin' && user.status === 'approved' && isLastAdmin()) {
    throw staleError('The last active administrator cannot be deleted', user);
  }
  // The audit row keeps the target id; the users row is gone, sessions cascade.
  audit(actor, user, 'deleted', { email: user.email, role: user.role, status: user.status });
  userRepository.remove(id);
  return { id, deleted: true };
}
