import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import MorphButton from '../src/components/MorphButton.vue';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('MorphButton', () => {
  it('runs the action once, holds the spinner, then shows the check', async () => {
    const run = vi.fn(async () => {});
    const wrapper = mount(MorphButton, { props: { label: 'Create order', run } });

    await wrapper.find('button').trigger('click');
    await wrapper.find('button').trigger('click');
    expect(run).toHaveBeenCalledTimes(1);
    expect(wrapper.find('button').attributes('aria-busy')).toBe('true');
    expect(wrapper.find('button').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.visually-hidden').text()).toBe('Saving…');

    await wait(320);
    expect(wrapper.find('button').classes()).toContain('is-success');
    expect(wrapper.find('.visually-hidden').text()).toBe('Saved');

    await wait(760);
    expect(wrapper.find('button').classes()).toContain('is-idle');
    expect(wrapper.find('button').attributes('aria-busy')).toBe('false');
  });

  it('shakes into the error state and announces it when the action rejects', async () => {
    const run = vi.fn(async () => {
      throw new Error('Nope');
    });
    const wrapper = mount(MorphButton, {
      props: { label: 'Save', run, errorLabel: 'Could not save' },
    });

    await wrapper.find('button').trigger('click');
    await wait(320);
    expect(wrapper.find('button').classes()).toContain('is-error');
    expect(wrapper.find('.visually-hidden').text()).toBe('Could not save');
    expect(wrapper.emitted('error')).toHaveLength(1);

    await wait(920);
    expect(wrapper.find('button').classes()).toContain('is-idle');
  });

  it('treats a resolved false and a cancelled confirm without a success mark', async () => {
    const failed = mount(MorphButton, {
      props: { label: 'Delete', run: async () => false, errorLabel: 'Delete failed' },
    });
    await failed.find('button').trigger('click');
    await wait(320);
    expect(failed.find('button').classes()).toContain('is-error');

    const skipped = mount(MorphButton, {
      props: { label: 'Delete', run: async () => 'skip' },
    });
    await skipped.find('button').trigger('click');
    await wait(320);
    expect(skipped.find('button').classes()).toContain('is-idle');
    await wait(1000);
  });

  it('falls back to a plain click when no action is given', async () => {
    const wrapper = mount(MorphButton, { props: { label: 'New user' } });
    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
    expect(wrapper.find('button').classes()).toContain('is-idle');
  });
});
