import Swal from 'sweetalert2';
import { morphFrom } from './useMorphModal.js';

/** Native `<dialog>` fallback when SweetAlert2 cannot render (no DOM chrome, restricted webview). */
function dialogFallback({ title, text, confirmLabel }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    dialog.setAttribute('aria-labelledby', 'fallback-confirm-title');

    const header = document.createElement('div');
    header.className = 'dialog__header';
    const heading = document.createElement('h2');
    heading.id = 'fallback-confirm-title';
    heading.textContent = title;
    header.append(heading);

    const body = document.createElement('div');
    body.className = 'dialog__body';
    const copy = document.createElement('p');
    copy.className = 'prose';
    copy.textContent = text;
    body.append(copy);

    const footer = document.createElement('div');
    footer.className = 'dialog__footer';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn--secondary';
    cancel.dataset.answer = 'cancel';
    cancel.textContent = 'Cancel';
    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = 'btn btn--danger';
    confirm.dataset.answer = 'confirm';
    confirm.textContent = confirmLabel;
    footer.append(cancel, confirm);

    dialog.append(header, body, footer);
    dialog.addEventListener('click', (event) => {
      const answer = event.target.closest('[data-answer]')?.dataset.answer;
      if (!answer) return;
      dialog.close();
      resolve(answer === 'confirm');
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(false);
    });

    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

/**
 * Same motion as MorphButton: the label becomes a spinner, the spinner becomes a check, and the
 * popup fades and scales out. The popup grows out of the trigger when one is given.
 */
const CONFIRM_MORPH = {
  showLoaderOnConfirm: true,
  preConfirm: async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const button = Swal.getConfirmButton();
    button?.classList.add('confirm-done');
    await new Promise((resolve) => setTimeout(resolve, 360));
    return true;
  },
};

/** Destructive confirm. SweetAlert2 first, accessible `<dialog>` when it is unavailable. */
export async function confirmDestructive({ title, text, confirmLabel = 'Delete', trigger = null }) {
  try {
    const result = await Swal.fire({
      title,
      text,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: confirmLabel,
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
      showClass: { popup: 'morph-open', backdrop: 'morph-backdrop' },
      hideClass: { popup: 'morph-exit', backdrop: 'morph-backdrop-exit' },
      didOpen: (popup) => morphFrom(trigger, popup),
      ...CONFIRM_MORPH,
    });
    return result.isConfirmed;
  } catch {
    return dialogFallback({ title, text, confirmLabel });
  }
}
