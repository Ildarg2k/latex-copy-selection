import { describe, expect, it } from 'vitest';
import {
  isCopyableTextControl,
  restoreDisabledTextControls,
  unlockDisabledTextControl,
  unlockDisabledTextControlsIn,
} from '../src/lib/allow-copy.js';
import { getFormControlCopyText, textFromField } from '../src/lib/form-copy.js';
import {
  startFormFieldUnlock,
  stopFormFieldUnlock,
} from '../src/lib/form-unlock.js';

describe('disabled text control unlock', () => {
  it('treats number/text inputs and textarea as copyable', () => {
    const number = document.createElement('input');
    number.type = 'number';
    number.className = 'number-quiz__input';
    expect(isCopyableTextControl(number)).toBe(true);

    const text = document.createElement('input');
    text.type = 'text';
    expect(isCopyableTextControl(text)).toBe(true);

    const area = document.createElement('textarea');
    expect(isCopyableTextControl(area)).toBe(true);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    expect(isCopyableTextControl(checkbox)).toBe(false);

    const button = document.createElement('input');
    button.type = 'button';
    expect(isCopyableTextControl(button)).toBe(false);
  });

  it('converts disabled number input to readonly and restores', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'number-quiz__input number-input';
    input.disabled = true;
    input.setAttribute('disabled', '');
    input.value = '7';
    document.body.appendChild(input);

    unlockDisabledTextControl(input);
    expect(input.disabled).toBe(false);
    expect(input.hasAttribute('disabled')).toBe(false);
    expect(input.readOnly).toBe(true);
    expect(input.getAttribute('data-lcs-was-disabled')).toBe('1');
    expect(input.value).toBe('7');

    restoreDisabledTextControls();
    expect(input.disabled).toBe(true);
    expect(input.hasAttribute('disabled')).toBe(true);
    expect(input.readOnly).toBe(false);
    expect(input.hasAttribute('data-lcs-was-disabled')).toBe(false);

    input.remove();
  });

  it('unlocks disabled inputs inside a tree', () => {
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<input class="number-quiz__input" disabled value="7" type="text" />' +
      '<input type="checkbox" disabled />';
    document.body.appendChild(wrap);

    unlockDisabledTextControlsIn(wrap);
    const number = /** @type {HTMLInputElement} */ (
      wrap.querySelector('.number-quiz__input')
    );
    const box = /** @type {HTMLInputElement} */ (
      wrap.querySelector('[type=checkbox]')
    );
    expect(number.disabled).toBe(false);
    expect(number.readOnly).toBe(true);
    expect(box.disabled).toBe(true);

    restoreDisabledTextControls();
    wrap.remove();
  });

  it('startFormFieldUnlock unlocks without Allow copy', () => {
    stopFormFieldUnlock();
    const input = document.createElement('input');
    input.type = 'text';
    input.disabled = true;
    input.setAttribute('disabled', '');
    input.value = '420';
    document.body.appendChild(input);

    startFormFieldUnlock();
    expect(input.disabled).toBe(false);
    expect(input.readOnly).toBe(true);

    stopFormFieldUnlock();
    input.remove();
  });
});

describe('getFormControlCopyText (selection-first)', () => {
  it('returns the selected slice inside an input', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '12345';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(1, 4);

    expect(getFormControlCopyText(document)).toBe('234');
    expect(textFromField(input)).toBe('234');
    input.remove();
  });

  it('returns empty for collapsed caret (no invented full value)', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '7';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 0);

    expect(getFormControlCopyText(document)).toBe('');
    expect(textFromField(input)).toBe('');
    input.remove();
  });

  it('returns empty for readonly field with collapsed caret', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '40';
    input.readOnly = true;
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 0);

    expect(getFormControlCopyText(document, input)).toBe('');
    input.remove();
  });

  it('prefers event target selection over activeElement', () => {
    const other = document.createElement('input');
    other.type = 'text';
    other.value = 'other';
    document.body.appendChild(other);
    other.focus();
    other.setSelectionRange(0, 5);

    const quiz = document.createElement('input');
    quiz.type = 'text';
    quiz.value = '40';
    quiz.readOnly = true;
    document.body.appendChild(quiz);
    quiz.setSelectionRange(0, 2);

    expect(getFormControlCopyText(document, quiz)).toBe('40');
    other.remove();
    quiz.remove();
  });
});
