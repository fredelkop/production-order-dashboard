// One whitelist per resource: only these column names reach an ORDER BY, so user input never
// becomes SQL. The default clauses keep the ordering each list shipped with.
const RESOURCES = {
  orders: {
    columns: {
      order_code: 'order_code',
      product_name: 'product_name',
      quantity: 'quantity',
      status: 'status',
      due_date: 'due_date',
      priority_score: 'priority_score',
      priority_tier: 'priority_tier',
      created_at: 'created_at',
      updated_at: 'updated_at',
    },
    defaultOrder: 'priority_score DESC, due_date ASC, id ASC',
  },
  managements: {
    columns: {
      code: 'code',
      name: 'name',
      site: 'site',
      daily_capacity: 'daily_capacity',
      active: 'active',
      created_at: 'created_at',
      updated_at: 'updated_at',
    },
    defaultOrder: 'name ASC, id ASC',
  },
  dlq: {
    columns: {
      job_id: 'job_id',
      job_type: 'job_type',
      attempts: 'attempts',
      status: 'status',
      failed_at: 'failed_at',
      created_at: 'created_at',
    },
    defaultOrder: 'failed_at DESC, id DESC',
  },
  notifications: {
    columns: {
      type: 'type',
      severity: 'severity',
      title: 'title',
      read_at: 'read_at',
      created_at: 'created_at',
    },
    defaultOrder: 'created_at DESC, id DESC',
  },
  users: {
    columns: {
      name: 'name',
      email: 'email',
      role: 'role',
      requested_role: 'requested_role',
      status: 'status',
      last_login_at: 'last_login_at',
      created_at: 'created_at',
      updated_at: 'updated_at',
    },
    defaultOrder: 'created_at DESC, id ASC',
  },
};

export function sortValues(resource) {
  return Object.keys(RESOURCES[resource].columns).flatMap((field) => [
    `${field}:asc`,
    `${field}:desc`,
  ]);
}

export function orderBy(resource, sort) {
  const { columns, defaultOrder } = RESOURCES[resource];
  if (!sort) return defaultOrder;
  const [field, direction] = sort.split(':');
  // The request schema already rejected anything outside sortValues(), so the fallback is never hit.
  const column = columns[field] ?? 'id';
  return `${column} ${direction === 'desc' ? 'DESC' : 'ASC'}, id ASC`;
}
