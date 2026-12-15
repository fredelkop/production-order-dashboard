import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import OrderForm from '../src/components/OrderForm.vue';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function fillValid(wrapper) {
  await wrapper.find('#order-productName').setValue('CNC Housing');
  await wrapper.find('#order-quantity').setValue('250');
  await wrapper.find('#order-dueDate').setValue('2030-03-15');
}

function mountForm(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn(async () => {});
  const wrapper = mount(OrderForm, { props: { onSubmit, ...props } });
  return { wrapper, onSubmit };
}

describe('OrderForm', () => {
  it('binds labels to inputs and uses a native date picker', () => {
    const { wrapper } = mountForm();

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

  it('hands a typed payload to the async submit handler', async () => {
    const { wrapper, onSubmit } = mountForm();
    await fillValid(wrapper);
    await wrapper.find('form').trigger('submit');

    expect(onSubmit).toHaveBeenCalledWith({
      productName: 'CNC Housing',
      quantity: 250,
      dueDate: '2030-03-15',
    });
  });

  it('marks invalid fields, wires their errors, focuses the first error and blocks submit', async () => {
    const onSubmit = vi.fn(async () => {});
    const wrapper = mount(OrderForm, { props: { onSubmit }, attachTo: document.body });
    await wrapper.find('form').trigger('submit');

    expect(onSubmit).not.toHaveBeenCalled();
    const product = wrapper.find('#order-productName');
    expect(product.attributes('aria-invalid')).toBe('true');
    expect(product.attributes('aria-describedby')).toContain('order-productName-error');
    expect(wrapper.find('#order-productName-error').text()).toBe('Enter the product name.');
    expect(document.activeElement).toBe(product.element);
    wrapper.unmount();
  });

  it('checks a field on blur, not while the user is still typing', async () => {
    const { wrapper } = mountForm();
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
    const { wrapper } = mountForm();
    expect(wrapper.text()).not.toContain('Ready to create');

    await fillValid(wrapper);
    expect(wrapper.find('.form__ok').text()).toBe('Ready to create');
  });

  it('keeps the values for a retry after a failed save', async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error('Network down');
    });
    const { wrapper } = mountForm({ onSubmit });
    await fillValid(wrapper);
    await wrapper.find('form').trigger('submit');
    await tick(400);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(wrapper.find('.morph-btn').classes()).toContain('is-error');
    expect(wrapper.find('#order-productName').element.value).toBe('CNC Housing');
    expect(wrapper.find('#order-quantity').element.value).toBe('250');
    expect(wrapper.find('#order-dueDate').element.value).toBe('2030-03-15');
    await tick(1100);
  });

  it('rejects a fractional quantity', async () => {
    const { wrapper, onSubmit } = mountForm();
    await wrapper.find('#order-productName').setValue('Housing');
    await wrapper.find('#order-quantity').setValue('2.5');
    await wrapper.find('#order-dueDate').setValue('2030-03-15');
    await wrapper.find('form').trigger('submit');

    expect(onSubmit).not.toHaveBeenCalled();
    expect(wrapper.find('#order-quantity-error').text()).toContain('whole number');
  });

  it('pre-fills from a clone seed', () => {
    const { wrapper } = mountForm({
      initial: {
        productName: 'SMT PCB Controller Rev-D',
        quantity: '500',
        dueDate: '2030-02-01',
      },
      submitLabel: 'Create copy',
    });

    expect(wrapper.find('#order-productName').element.value).toBe('SMT PCB Controller Rev-D');
    expect(wrapper.find('#order-quantity').element.value).toBe('500');
    expect(wrapper.find('#order-dueDate').element.value).toBe('2030-02-01');
    expect(wrapper.find('.morph-btn__label').text()).toBe('Create copy');
  });
});
