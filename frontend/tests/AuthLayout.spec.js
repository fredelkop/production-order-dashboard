import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import AuthLayout from '../src/components/AuthLayout.vue';

function mountLayout() {
  return mount(AuthLayout, {
    global: { plugins: [createPinia()] },
    slots: { default: '<p>form</p>' },
  });
}

describe('AuthLayout', () => {
  it('drifts only while the tab is visible', async () => {
    const wrapper = mountLayout();
    const shell = wrapper.find('.auth-shell');
    expect(shell.classes()).not.toContain('auth-shell--paused');

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await wrapper.vm.$nextTick();
    expect(shell.classes()).toContain('auth-shell--paused');

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await wrapper.vm.$nextTick();
    expect(shell.classes()).not.toContain('auth-shell--paused');
    hidden.mockRestore();
  });
});
