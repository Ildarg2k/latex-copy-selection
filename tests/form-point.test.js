import { describe, expect, it } from 'vitest';
import {
  fieldFromEventTarget,
  findTextFieldAtPoint,
  isTextField,
} from '../src/lib/form-copy.js';

describe('findTextFieldAtPoint', () => {
  it('returns input under an overlay via elementsFromPoint', () => {
    const wrap = document.createElement('div');
    wrap.style.position = 'relative';
    wrap.style.width = '200px';
    wrap.style.height = '40px';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'number-quiz__input number-input';
    input.disabled = true;
    input.value = '420';
    input.style.width = '100%';
    input.style.height = '100%';
    wrap.appendChild(input);

    const overlay = document.createElement('div');
    overlay.className = 'ember-tooltip-base';
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    wrap.appendChild(overlay);

    document.body.appendChild(wrap);

    const rect = wrap.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    if (typeof document.elementsFromPoint !== 'function') {
      document.elementsFromPoint = () => [overlay, input];
    } else {
      const real = document.elementsFromPoint.bind(document);
      const stack = real(x, y);
      if (!stack.includes(input)) {
        document.elementsFromPoint = () => [overlay, input, ...stack];
      }
    }

    expect(fieldFromEventTarget(overlay)).toBeNull();
    const hit = findTextFieldAtPoint(document, x, y);
    expect(hit).toBe(input);
    expect(hit?.value).toBe('420');
    expect(isTextField(hit)).toBe(true);

    wrap.remove();
  });

  it('finds pointer-events:none input by geometry when stack omits it', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'number-quiz__input';
    input.disabled = true;
    input.value = '420';
    input.style.pointerEvents = 'none';
    document.body.appendChild(input);

    const overlay = document.createElement('div');
    overlay.className = 'step-wrapper';
    document.body.appendChild(overlay);

    input.getBoundingClientRect = () =>
      /** @type {DOMRect} */ ({
        x: 100,
        y: 100,
        width: 200,
        height: 40,
        top: 100,
        left: 100,
        right: 300,
        bottom: 140,
        toJSON() {
          return this;
        },
      });

    document.elementsFromPoint = () => [overlay, document.body];

    expect(findTextFieldAtPoint(document, 150, 120)).toBe(input);

    input.remove();
    overlay.remove();
  });

  it('fieldFromEventTarget finds closest input', () => {
    const wrap = document.createElement('div');
    const input = document.createElement('input');
    input.type = 'text';
    wrap.appendChild(input);
    expect(fieldFromEventTarget(input)).toBe(input);
    expect(fieldFromEventTarget(wrap)).toBeNull();
  });
});
