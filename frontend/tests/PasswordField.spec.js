import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import PasswordField from '../src/components/PasswordField.vue';

function mountField(props = {}) {
  return mount(PasswordField, {
    props: { id: 'pw', label: 'Password', ...props },
    // v-model needs a listener; the tests that care assert the emitted value instead.
    attrs: { 'onUpdate:modelValue': () => {} },
  });
}

describe('PasswordField', () => {
  it('is masked until the reveal toggle is pressed', async () => {
    const wrapper = mountField();
    const input = wrapper.find('#pw');
    const toggle = wrapper.find('button');

    expect(input.attributes('type')).toBe('password');
    expect(toggle.attributes('aria-label')).toBe('Show password');
    expect(toggle.attributes('aria-pressed')).toBe('false');

    await toggle.trigger('click');

    expect(input.attributes('type')).toBe('text');
    expect(toggle.attributes('aria-label')).toBe('Hide password');
    expect(toggle.attributes('aria-pressed')).toBe('true');
  });

  it('emits the typed value', async () => {
    const wrapper = mountField();
    await wrapper.find('#pw').setValue('correct horse');

    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['correct horse']);
  });

  it('marks errors and notices for assistive technology', () => {
    const wrapper = mount(PasswordField, {
      props: {
        id: 'pw',
        label: 'Password',
        modelValue: 'password',
        error: 'Use at least 10 characters.',
        notice: 'This password is commonly used.',
      },
    });
    const input = wrapper.find('#pw');

    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe('pw-notice pw-error');
    expect(wrapper.find('#pw-error').text()).toBe('Use at least 10 characters.');
    expect(wrapper.find('#pw-notice').text()).toBe('This password is commonly used.');
  });

  it('draws one decorative cell per character in the overlay', () => {
    const wrapper = mountField({ modelValue: 'abc' });
    const cells = wrapper.findAll('.pw-cell');

    expect(cells).toHaveLength(3);
    expect(cells[0].attributes('style')).toContain('--i: 0');
    expect(wrapper.find('.pw-cells').attributes('aria-hidden')).toBe('true');
  });

  it('exposes the label, the hint and the reveal control to assistive technology', () => {
    const wrapper = mountField({ hint: 'At least 10 characters.' });

    expect(wrapper.find('label').attributes('for')).toBe('pw');
    expect(wrapper.find('label').text()).toBe('Password');
    expect(wrapper.find('#pw').attributes('aria-describedby')).toBe('pw-hint');
    expect(wrapper.find('.pw-toggle').attributes('aria-label')).toBe('Show password');
  });

  it('falls back to the plain input once the overlay cannot follow the text', () => {
    const wrapper = mountField({ modelValue: 'x'.repeat(41) });

    expect(wrapper.find('.pw-cells').exists()).toBe(false);
  });
});
