import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Sort state for one table, kept in `?sort=field:dir` so a reload or a shared link keeps the
 * order. A click on an unsorted column sorts ascending, then descending, then back to the server's
 * default order.
 */
export function useTableSort({ fields, onChange }) {
  const route = useRoute();
  const router = useRouter();
  const allowed = new Set(fields);

  function parse(value) {
    if (typeof value !== 'string') return '';
    const [field, dir] = value.split(':');
    return allowed.has(field) && (dir === 'asc' || dir === 'desc') ? `${field}:${dir}` : '';
  }

  const sort = ref(parse(route.query.sort));

  function apply(value) {
    sort.value = value;
    const query = { ...route.query };
    if (value) query.sort = value;
    else delete query.sort;
    onChange?.(value);
    return router.replace({ query }).catch(() => {});
  }

  function toggle(field) {
    const [current, dir] = sort.value.split(':');
    if (current !== field) return apply(`${field}:asc`);
    if (dir === 'asc') return apply(`${field}:desc`);
    return apply('');
  }

  // Back/forward and deep links change the query without a remount.
  watch(
    () => route.query.sort,
    (value) => {
      const next = parse(value);
      if (next === sort.value) return;
      sort.value = next;
      onChange?.(next);
    },
  );

  return { sort, toggle, apply };
}
