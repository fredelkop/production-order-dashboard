import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import BaseDialog from '../src/components/BaseDialog.vue';

// jsdom has no Web Animations: the exit is a fill:forwards animation, which is exactly what used to
// keep a reopened dialog at opacity 0, so the fake has to be able to finish and be cancelled.
let animations = [];
const originalAnimate = Element.prototype.animate;
const originalShowModal = HTMLDialogElement.prototype.showModal;
const originalClose = HTMLDialogElement.prototype.close;

beforeEach(() => {
  animations = [];
  Element.prototype.animate = vi.fn(() => {
    let settle;
    const animation = {
      cancel: vi.fn(),
      finished: new Promise((resolve) => {
        settle = resolve;
      }),
      finish: () => settle(),
    };
    animations.push(animation);
    return animation;
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(() => {
  Element.prototype.animate = originalAnimate;
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
});

const mountDialog = () =>
  mount(BaseDialog, {
    props: { open: false, title: 'Edit item' },
    slots: { default: '<input />' },
  });

describe('BaseDialog', () => {
  it('cancels the exit animation after closing so the next opening is not hidden', async () => {
    const wrapper = mountDialog();
    const dialog = wrapper.element;

    await wrapper.setProps({ open: true });
    expect(dialog.open).toBe(true);

    await wrapper.setProps({ open: false });
    await flushPromises();
    const exit = animations.at(-1);
    exit.finish();
    await flushPromises();

    expect(dialog.open).toBe(false);
    expect(exit.cancel).toHaveBeenCalled();

    await wrapper.setProps({ open: true });
    expect(dialog.open).toBe(true);
    wrapper.unmount();
  });

  it('cancels a still-running exit when it is reopened mid-exit', async () => {
    const wrapper = mountDialog();
    const dialog = wrapper.element;

    await wrapper.setProps({ open: true });
    await wrapper.setProps({ open: false });
    await flushPromises();
    const exit = animations.at(-1);

    await wrapper.setProps({ open: true });
    expect(exit.cancel).toHaveBeenCalled();

    exit.finish();
    await flushPromises();
    expect(dialog.open).toBe(true);
    wrapper.unmount();
  });
});
