const KL_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kuala_Lumpur',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DATE = new Intl.DateTimeFormat('en-MY', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const DATE_TIME = new Intl.DateTimeFormat('en-MY', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const NUMBER = new Intl.NumberFormat('en-MY');

export function formatDate(value) {
  if (!value) return '—';
  return DATE.format(new Date(value));
}

export function formatDateTime(value) {
  if (!value) return '—';
  return DATE_TIME.format(new Date(value));
}

export function formatNumber(value) {
  return NUMBER.format(value ?? 0);
}

export function todayInKL(now = new Date()) {
  return KL_DATE.format(now);
}

export function isOverdue(dueDate, now = new Date()) {
  return Boolean(dueDate) && dueDate < todayInKL(now);
}
