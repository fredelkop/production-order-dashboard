import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import DataTable from '../src/components/DataTable.vue';
import { useTableSort } from '../src/composables/useTableSort.js';

const COLUMNS = [
  { key: 'code', label: 'Code', field: 'code' },
  { key: 'qty', label: 'Quantity', field: 'qty', class: 'cell-number' },
  { key: 'actions', label: 'Actions', class: 'cell-actions' },
];

function mountTable(sort) {
  return mount(DataTable, {
    props: { columns: COLUMNS, rows: [{ code: 'A' }], sort, caption: 'Test table' },
    slots: { empty: '<p>Nothing here</p>' },
  });
}

describe('DataTable', () => {
  it('marks the sorted column for assistive tech and leaves the rest unsorted', () => {
    const wrapper = mountTable('qty:desc');
    const headers = wrapper.findAll('th');
    expect(headers[0].attributes('aria-sort')).toBe('none');
    expect(headers[1].attributes('aria-sort')).toBe('descending');
    // A column with no field cannot be sorted, so it carries no aria-sort at all.
    expect(headers[2].attributes('aria-sort')).toBeUndefined();
  });

  it('emits the field when a header button is clicked and exposes a phone sort control', async () => {
    const wrapper = mountTable('qty:asc');
    await wrapper.findAll('th')[0].get('button').trigger('click');
    expect(wrapper.emitted('sort')[0]).toEqual(['code']);
    expect(wrapper.find('.table-sort-mobile select').exists()).toBe(true);
  });

  it('keeps the order the server sent instead of sorting the rows locally', () => {
    const host = {
      props: { rows: { type: Array, required: true } },
      render() {
        return h(
          DataTable,
          { columns: COLUMNS, rows: this.rows, sort: 'code:asc', caption: 'Test table' },
          {
            default: () =>
              this.rows.map((row) => h('tr', { key: row.code, class: 'row' }, row.code)),
          },
        );
      },
    };
    const wrapper = mount(host, {
      props: { rows: [{ code: 'C' }, { code: 'A' }, { code: 'B' }] },
    });

    expect(wrapper.findAll('.row').map((row) => row.text())).toEqual(['C', 'A', 'B']);
  });

  it('shows skeletons while loading and the empty slot otherwise', () => {
    const loading = mount(DataTable, {
      props: { columns: COLUMNS, rows: [], loading: true, caption: 'Test table' },
    });
    expect(loading.findAll('.skeleton--row').length).toBeGreaterThan(0);
    const empty = mount(DataTable, {
      props: { columns: COLUMNS, rows: [], caption: 'Test table' },
      slots: { empty: '<p>Nothing here</p>' },
    });
    expect(empty.text()).toContain('Nothing here');
  });
});

describe('useTableSort', () => {
  async function setup(url, fields = ['code', 'qty']) {
    let api;
    const Host = defineComponent({
      setup() {
        api = useTableSort({ fields });
        return () => null;
      },
    });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: Host }],
    });
    await router.push(url);
    mount(Host, { global: { plugins: [router] } });
    return { api, router };
  }

  it('cycles ascending, descending, then back to the default order', async () => {
    const { api, router } = await setup('/');
    await api.toggle('code');
    expect(api.sort.value).toBe('code:asc');
    expect(router.currentRoute.value.query.sort).toBe('code:asc');
    await api.toggle('code');
    expect(api.sort.value).toBe('code:desc');
    await api.toggle('code');
    expect(api.sort.value).toBe('');
    expect(router.currentRoute.value.query.sort).toBeUndefined();
  });

  it('restores a shared sort link and ignores one for a column it cannot sort', async () => {
    const shared = await setup('/?sort=qty:desc');
    expect(shared.api.sort.value).toBe('qty:desc');

    const rejected = await setup('/?sort=password:asc');
    expect(rejected.api.sort.value).toBe('');
  });

  it('switching columns starts ascending instead of inheriting the direction', async () => {
    const { api } = await setup('/?sort=qty:desc');
    await api.toggle('code');
    expect(api.sort.value).toBe('code:asc');
  });
});
