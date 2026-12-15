import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import RollingNumber from '../src/components/RollingNumber.vue';

describe('RollingNumber', () => {
  it('groups digits with Intl.NumberFormat en-MY', () => {
    const wrapper = mount(RollingNumber, {
      props: { value: 12800, description: 'orders in total' },
    });
    expect(new Intl.NumberFormat('en-MY').format(12800)).toBe('12,800');
    expect(wrapper.find('.visually-hidden').text()).toBe('orders in total');
    expect(wrapper.find('.roll__visual').attributes('aria-hidden')).toBe('true');
    // Two grouped digits, one comma and three digits.
    expect(wrapper.findAll('.roll__glyph')).toHaveLength(6);
  });

  it('moves each digit column to the current digit', () => {
    const wrapper = mount(RollingNumber, { props: { value: 47 } });
    const columns = wrapper.findAll('.roll__column');
    expect(columns).toHaveLength(2);
    expect(columns[0].element.style.transform).toBe('translateY(-4em)');
    expect(columns[1].element.style.transform).toBe('translateY(-7em)');
  });

  it('keeps the spoken value when no description is given', () => {
    const wrapper = mount(RollingNumber, { props: { value: 7 } });
    expect(wrapper.find('.visually-hidden').text()).toBe('7');
  });
});
