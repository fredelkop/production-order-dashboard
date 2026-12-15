import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import OrderTable from '../src/components/OrderTable.vue';

const orders = [
  {
    id: 1,
    order_code: 'PO-000001',
    product_name: 'CNC Aerospace Aluminum Housing',
    quantity: 120,
    status: 'Pending',
    due_date: '2030-01-05',
    priority_score: 80,
    priority_tier: 'Critical',
    version: 1,
  },
  {
    id: 2,
    order_code: 'PO-000002',
    product_name: 'Hydraulic Manifold Block',
    quantity: 40,
    status: 'In Progress',
    due_date: '2030-01-20',
    priority_score: 50,
    priority_tier: 'High',
    version: 2,
  },
  {
    id: 3,
    order_code: 'PO-000003',
    product_name: 'SMT PCB Controller Rev-D',
    quantity: 500,
    status: 'Completed',
    due_date: '2030-02-01',
    priority_score: 30,
    priority_tier: 'Normal',
    version: 3,
  },
];

function mountTable(props = {}) {
  return mount(OrderTable, {
    props: { rows: orders, canWrite: true, isAdmin: true, ...props },
  });
}

describe('OrderTable', () => {
  it('renders the required columns with a caption and one row per order', () => {
    const wrapper = mountTable();
    const headers = wrapper.findAll('thead th').map((th) => th.text());
    expect(headers.slice(0, 6)).toEqual([
      'Order ID',
      'Product name',
      'Quantity',
      'Status',
      'Priority',
      'Due date',
    ]);
    expect(wrapper.find('caption').text()).toContain('Production orders');
    expect(wrapper.findAll('tbody tr')).toHaveLength(3);
    expect(wrapper.text()).toContain('PO-000001');
    expect(wrapper.text()).toContain('CNC Aerospace Aluminum Housing');
    expect(wrapper.text()).toContain('120');
  });

  it('shows each status as text inside a badge, never colour alone', () => {
    const wrapper = mountTable();
    const rows = wrapper.findAll('tbody tr');
    expect(rows[0].find('.badge').text()).toBe('Pending');
    expect(rows[1].find('.badge').text()).toBe('In Progress');
    expect(rows[2].find('.badge').text()).toBe('Completed');
    expect(rows[0].findAll('.badge')[1].text()).toBe('Critical');
  });

  it('labels status buttons with the order code and emits the next status', async () => {
    const wrapper = mountTable();
    const start = wrapper.find('button[aria-label="Start order PO-000001"]');
    expect(start.exists()).toBe(true);
    await start.trigger('click');
    expect(wrapper.emitted('update-status')[0]).toEqual([orders[0], 'In Progress']);

    await wrapper.find('button[aria-label="Complete order PO-000002"]').trigger('click');
    expect(wrapper.emitted('update-status')[1]).toEqual([orders[1], 'Completed']);

    await wrapper.find('button[aria-label="Reopen order PO-000003"]').trigger('click');
    expect(wrapper.emitted('update-status')[2]).toEqual([orders[2], 'Pending']);
  });

  it('keeps status actions for an operator but hides clone', () => {
    const wrapper = mountTable({ canWrite: false, isAdmin: false });
    expect(wrapper.find('button[aria-label="Start order PO-000001"]').exists()).toBe(true);
    expect(wrapper.find('button[aria-label^="Clone order"]').exists()).toBe(false);
  });

  it('fires the next status on a touch long press and ignores a mouse press', async () => {
    vi.useFakeTimers();
    const wrapper = mountTable();

    await wrapper.find('tbody tr').trigger('pointerdown', { pointerType: 'mouse' });
    vi.advanceTimersByTime(600);
    expect(wrapper.emitted('update-status')).toBeUndefined();

    await wrapper.find('tbody tr').trigger('pointerdown', { pointerType: 'touch' });
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    expect(wrapper.emitted('update-status')[0]).toEqual([orders[0], 'In Progress']);
  });

  it('uses column scope on every header and tabular numerals on quantity and dates', () => {
    const wrapper = mountTable();
    const headers = wrapper.findAll('thead th');
    expect(headers.every((th) => th.attributes('scope') === 'col')).toBe(true);

    const cells = wrapper.findAll('tbody tr')[0].findAll('td');
    expect(cells[2].classes()).toContain('cell-number');
    expect(cells[5].classes()).toContain('cell-date');
    expect(cells[2].text()).toBe('120');
  });

  it('emits clone with the order for a writer', async () => {
    const wrapper = mountTable();
    await wrapper.find('button[aria-label="Clone order PO-000002"]').trigger('click');
    const [cloned] = wrapper.emitted('clone')[0];
    expect(cloned).toEqual(orders[1]);
  });

  it('emits delete with the order for an admin', async () => {
    const wrapper = mountTable({ canDelete: true });
    await wrapper.find('button[aria-label="Delete order PO-000001"]').trigger('click');
    const [deleted] = wrapper.emitted('delete')[0];
    expect(deleted).toEqual(orders[0]);
  });

  it('shows skeleton rows while loading and an empty state when there are no rows', () => {
    const loading = mountTable({ rows: [], loading: true });
    expect(loading.find('table').attributes('aria-busy')).toBe('true');
    expect(loading.findAll('.skeleton').length).toBeGreaterThan(0);

    const empty = mountTable({ rows: [] });
    expect(empty.find('table').exists()).toBe(false);
    expect(empty.text()).toContain('No orders yet');
  });
});
