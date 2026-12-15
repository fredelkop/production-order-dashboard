<script setup>
import BaseDialog from './BaseDialog.vue';
import MorphButton from './MorphButton.vue';
import { formatDateTime } from '../format.js';

const props = defineProps({
  open: { type: Boolean, default: false },
  detail: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  /** Sends the reset mail; a rejection shows the button's error state. */
  onReset: { type: Function, required: true },
});
const emit = defineEmits(['close']);

const STATUS_LABEL = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};
const STATUS_BADGE = {
  pending: 'badge--pending',
  approved: 'badge--completed',
  rejected: 'badge--critical',
  suspended: 'badge--high',
};

const ACTION_LABEL = {
  created: 'Created',
  updated: 'Details updated',
  role_changed: 'Role changed',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
  reactivated: 'Reactivated',
  password_reset_sent: 'Password reset sent',
  deleted: 'Deleted',
};

function describe(entry) {
  const detail = entry.detail ?? {};
  if (detail.from && detail.to) {
    return `Role ${detail.from.role} → ${detail.to.role}, status ${detail.from.status} → ${detail.to.status}`;
  }
  if (detail.role) return `As ${detail.role}, ${detail.status}`;
  if (detail.email) return detail.email;
  return '';
}
</script>

<template>
  <BaseDialog :open="open" title="User detail" drawer @close="emit('close')">
    <p v-if="loading" class="muted">Loading the record…</p>
    <template v-else-if="detail">
      <dl class="detail-grid">
        <dt>Name</dt>
        <dd>{{ detail.name }}</dd>
        <dt>Email</dt>
        <dd class="mono">{{ detail.email }}</dd>
        <dt>Status</dt>
        <dd>
          <span class="badge" :class="STATUS_BADGE[detail.status]">
            {{ STATUS_LABEL[detail.status] }}
          </span>
        </dd>
        <dt>Granted role</dt>
        <dd>{{ detail.role }}</dd>
        <dt>Requested role</dt>
        <dd>{{ detail.requested_role ?? 'None recorded' }}</dd>
        <dt>Last login</dt>
        <dd>{{ detail.last_login_at ? formatDateTime(detail.last_login_at) : 'Never' }}</dd>
        <dt>Email verified</dt>
        <dd>{{ detail.email_verified_at ? 'Yes' : 'No' }}</dd>
        <dt v-if="detail.status === 'rejected'">Reason</dt>
        <dd v-if="detail.status === 'rejected'">{{ detail.status_reason ?? 'Not recorded' }}</dd>
      </dl>

      <h3>Audit history</h3>
      <p v-if="!detail.audit?.length" class="muted">No changes recorded yet.</p>
      <ul v-else class="audit-list">
        <li v-for="entry in detail.audit" :key="entry.id" class="audit-list__item">
          <span>{{ ACTION_LABEL[entry.action] ?? entry.action }}</span>
          <time class="notice__time" :datetime="entry.created_at">
            {{ formatDateTime(entry.created_at) }}
          </time>
          <span class="muted">{{ describe(entry) }}</span>
        </li>
      </ul>
    </template>

    <template #footer>
      <MorphButton
        variant="secondary"
        label="Send password reset"
        busy-label="Sending…"
        done-label="Reset link sent"
        :disabled="!props.detail || loading"
        :run="() => props.onReset(props.detail)"
      />
      <button type="button" class="btn btn--ghost" @click="emit('close')">Close</button>
    </template>
  </BaseDialog>
</template>
