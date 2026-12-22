import { beforeEach, describe, expect, it } from 'vitest';
import {
  _resetCopySessionForTests,
  commitDom,
  commitField,
  commitSelection,
  getCopyPayload,
  getLiveCopyPayload,
  getMemorySnapshot,
  readLiveDomPayload,
} from '../src/lib/copy-session.js';
import { DEFAULT_SETTINGS } from '../src/lib/settings.js';

const settings = { ...DEFAULT_SETTINGS, allowCopyHosts: [] };

/**
 * @param {HTMLInputElement | HTMLTextAreaElement} input
 */
function selectAll(input) {
  input.focus();
  input.setSelectionRange(0, input.value.length);
}

describe('copy session writers / readers (selection-first)', () => {
  beforeEach(() => {
    _resetCopySessionForTests();
    window.getSelection()?.removeAllRanges();
    document.body.innerHTML = '';
  });

  it('popup keeps field selection snapshot after blur when live is empty', () => {
    const prose = document.createElement('p');
    prose.textContent = 'Высота конуса равна 21';
    document.body.appendChild(prose);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = '420';
    document.body.appendChild(input);
    selectAll(input);
    commitField(settings, input);
    expect(getMemorySnapshot()?.plain).toBe('420');
    expect(getMemorySnapshot()?.source).toBe('field');

    input.blur();
    const range = document.createRange();
    range.selectNodeContents(prose);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    expect(readLiveDomPayload(settings)?.plain).toBeTruthy();

    window.getSelection()?.removeAllRanges();
    const popupPayload = getCopyPayload(settings);
    expect(popupPayload?.plain).toBe('420');
    expect(popupPayload?.source).toBe('field');
  });

  it('live DOM wins over older field memory', () => {
    const prose = document.createElement('p');
    prose.textContent = 'Высота конуса равна 21';
    document.body.appendChild(prose);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = '420';
    document.body.appendChild(input);
    selectAll(input);
    commitField(settings, input);

    input.blur();
    const range = document.createRange();
    range.selectNodeContents(prose);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);

    const live = getCopyPayload(settings);
    expect(live?.source).toBe('dom');
    expect(live?.plain).toContain('Высота конуса');
  });

  it('getLiveCopyPayload ignores memory when selection is empty', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '420';
    document.body.appendChild(input);
    selectAll(input);
    commitField(settings, input);
    expect(getMemorySnapshot()?.plain).toBe('420');

    input.setSelectionRange(0, 0);
    window.getSelection()?.removeAllRanges();
    expect(getLiveCopyPayload(settings, input)).toBeNull();
    expect(getCopyPayload(settings)).toMatchObject({ plain: '420' });
  });

  it('does not prefer quiz field over long LaTeX DOM memory', () => {
    const prose = document.createElement('p');
    prose.textContent =
      'Высота конуса равна $21$, а длина образующей равна $29$. Найдите площадь осевого сечения';
    document.body.appendChild(prose);

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'number-quiz__input number-input';
    input.value = '420';
    document.body.appendChild(input);

    const range = document.createRange();
    range.selectNodeContents(prose);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    commitDom(settings);
    expect(getMemorySnapshot()?.source).toBe('dom');

    window.getSelection()?.removeAllRanges();
    const popupPayload = getCopyPayload(settings);
    expect(popupPayload?.source).toBe('dom');
    expect(popupPayload?.plain).toContain('конуса');
    expect(popupPayload?.plain).not.toBe('420');
  });

  it('empty commitSelection does not clear field memory', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '40';
    document.body.appendChild(input);
    selectAll(input);
    commitField(settings, input);

    input.setSelectionRange(0, 0);
    window.getSelection()?.removeAllRanges();
    expect(commitSelection(settings, input)).toBeNull();
    expect(getMemorySnapshot()?.plain).toBe('40');
    expect(getMemorySnapshot()?.source).toBe('field');
  });

  it('focused caret blocks lingering DOM selection', () => {
    const prose = document.createElement('p');
    prose.textContent = 'Высота конуса равна 21';
    document.body.appendChild(prose);
    const range = document.createRange();
    range.selectNodeContents(prose);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    commitDom(settings);

    const input = document.createElement('input');
    input.type = 'text';
    input.value = '420';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 0);

    expect(getLiveCopyPayload(settings, input)).toBeNull();
    expect(getCopyPayload(settings, input)?.plain).toContain('конуса');
  });

  it('commitField requires a non-empty selection range', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '7';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 0);
    expect(commitField(settings, input)).toBeNull();

    selectAll(input);
    const snap = commitField(settings, input);
    expect(snap?.plain).toBe('7');
    expect(getCopyPayload(settings)?.plain).toBe('7');
  });

  it('commitSelection reads field slice then DOM', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = '420';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 2);
    expect(commitSelection(settings, input)?.plain).toBe('42');

    input.blur();
    input.setSelectionRange(0, 0);
    const prose = document.createElement('p');
    prose.textContent = 'hello world text here';
    document.body.appendChild(prose);
    const range = document.createRange();
    range.selectNodeContents(prose);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    expect(commitSelection(settings)?.plain).toContain('hello');
  });

  it('legacy notion preference no longer discards HTML', () => {
    const prose = document.createElement('p');
    prose.textContent = 'hello world';
    document.body.appendChild(prose);
    const range = document.createRange();
    range.selectNodeContents(prose);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    const snap = commitDom({ ...settings, target: 'notion' });
    expect(snap).toMatchObject({ plain: 'hello world', html: 'hello world' });
  });
});
