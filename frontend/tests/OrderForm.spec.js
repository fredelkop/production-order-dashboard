import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import OrderForm from '../src/components/OrderForm.vue';

async function fillValid(wrapper) {
  await wrapper.find('#order-productName').setValue('CNC Housing');
  await wrapper.find('#order-quantity').setValue('250');
  await wrapper.find('#order-dueDate').setValue('2030-03-15');
}

describe('OrderForm', () => {
  it('binds labels to inputs and uses a native date picker', () => {
    const wrapper = mount(OrderForm);

    expect(wrapper.find('label[for="order-productName"]').text()).toBe('Product name');
    expect(wrapper.find('label[for="order-quantity"]').text()).toBe('Quantity');
    expect(wrapper.find('label[for="order-dueDate"]').text()).toBe('Due date');

    const quantity = wrapper.find('#order-quantity');
    expect(quantity.attributes('type')).toBe('number');
    expect(quantity.attributes('min')).toBe('1');
    expect(wrapper.find('#order-dueDate').attributes('type')).toBe('date');
    expect(wrapper.find('#order-productName').attributes('aria-describedby')).toContain(
      'order-productName-hint',
    );
  });

  it('emits a typed payload on valid submit', async () => {
    const wrapper = mount(OrderForm);
    await fillValid(wrapper);
    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('submit')[0][0]).toEqual({
      productName: 'CNC Housing',
      quantity: 250,
      dueDate: '2030-03-15',
    });
  });

  it('marks invalid fields, wires their errors, focuses the first error and blocks submit', async () => {
    const wrapper = mount(OrderForm, { attachTo: document.body });
    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('submit')).toBeUndefined();
    const product = wrapper.find('#order-productName');
    expect(product.attributes('aria-invalid')).toBe('true');
    expect(product.attributes('aria-describedby')).toContain('order-productName-error');
    expect(wrapper.find('#order-productName-error').text()).toBe('Enter the product name.');
    expect(document.activeElement).toBe(product.element);
    wrapper.unmount();
  });

  it('checks a field on blur, not while the user is still typing', async () => {
    const wrapper = mount(OrderForm);
    await wrapper.find('#order-quantity').setValue('2.5');
    expect(wrapper.find('#order-quantity-error').exists()).toBe(false);

    await wrapper.find('#order-quantity').trigger('blur');
    expect(wrapper.find('#order-quantity-error').text()).toContain('whole number');
    expect(wrapper.find('#order-quantity').attributes('aria-invalid')).toBe('true');

    await wrapper.find('#order-quantity').setValue('25');
    await wrapper.find('#order-quantity').trigger('blur');
    expect(wrapper.find('#order-quantity-error').exists()).toBe(false);
  });

  it('shows a positive indicator once every field is valid', async () => {
    const wrapper = mount(OrderForm);
    expect(wrapper.text()).not.toContain('Ready to create');

    await fillValid(wrapper);
    expect(wrapper.find('.form__ok').text()).toBe('Ready to create');
  });

  it('submits optimistically and keeps the values for a retry after a failed save', async () => {
    const wrapper = mount(OrderForm);
    await fillValid(wrapper);
    await wrapper.find('form').trigger('submit');
    expect(wrapper.emitted('submit')).toHaveLength(1);

    await wrapper.setProps({ pending: true });
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined();

    await wrapper.setProps({ pending: false });
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined();
    expect(wrapper.find('#order-productName').element.value).toBe('CNC Housing');
    expect(wrapper.find('#order-quantity').element.value).toBe('250');
    expect(wrapper.find('#order-dueDate').element.value).toBe('2030-03-15');
  });

  it('rejects a fractional quantity and disables submit while pending', async () => {
    const wrapper = mount(OrderForm);
    await wrapper.find('#order-productName').setValue('Housing');
    await wrapper.find('#order-quantity').setValue('2.5');
    await wrapper.find('#order-dueDate').setValue('2030-03-15');
    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.find('#order-quantity-error').text()).toContain('whole number');

    await wrapper.setProps({ pending: true });
    const submit = wrapper.find('button[type="submit"]');
    expect(submit.attributes('disabled')).toBeDefined();
    expect(submit.text()).toBe('Saving…');
  });

  it('pre-fills from a clone seed', () => {
    const wrapper = mount(OrderForm, {
      props: {
        initial: {
          productName: 'SMT PCB Controller Rev-D',
          quantity: '500',
          dueDate: '2030-02-01',
        },
        submitLabel: 'Create copy',
      },
    });

    expect(wrapper.find('#order-productName').element.value).toBe('SMT PCB Controller Rev-D');
    expect(wrapper.find('#order-quantity').element.value).toBe('500');
    expect(wrapper.find('#order-dueDate').element.value).toBe('2030-02-01');
    expect(wrapper.find('button[type="submit"]').text()).toBe('Create copy');
  });
});
