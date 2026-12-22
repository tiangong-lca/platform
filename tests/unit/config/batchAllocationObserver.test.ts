import enProcessMessages from '@/locales/en-US/pages_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  finishBatchAllocationObserver,
  installBatchAllocationObserver,
} from '../../e2e/i18n/batch-allocation-observer';
import {
  assertCapture,
  captureComplete,
  type BrowserCapture,
} from '../../../scripts/e2e/batch-allocation-diagnostic.cjs';

const applyLabel = enProcessMessages['pages.process.exchange.applyToProcess'];
const secret = 'private-user-data-must-never-enter-the-diagnostic';
const invalid =
  'Check allocation targets and shares: each explicit allocation must total 100%, and legacy shares cannot be mixed with targeted allocations.';
const loadFailed = 'Product targets could not be verified. Reopen to retry.';
let token: string | undefined;

function dialog() {
  const root = document.createElement('div');
  root.setAttribute('role', 'dialog');
  root.setAttribute('data-slot', 'dialog-content');
  root.innerHTML = `<h2>Batch allocation</h2>
    <button type="button" role="combobox" data-slot="select-trigger"><span class="truncate"><span>Fill unconfigured exchanges only</span></span><svg aria-hidden="true"></svg></button>
    <button type="button" role="combobox" data-slot="select-trigger" aria-label="Target product"><span class="truncate"><span style="pointer-events:none">Product A (#1)</span></span><svg aria-hidden="true"></svg></button>
    <input data-slot="input" type="text" aria-label="Allocated fraction" value="100">
    <button type="button" data-slot="button">Cancel</button>
    <button type="button" data-slot="button">${applyLabel}</button>
    <button type="button" aria-label="Close"><svg aria-hidden="true"></svg></button>`;
  document.body.append(root);
  return root;
}
function controls(root: HTMLElement) {
  return {
    target: root.querySelector<HTMLButtonElement>('[aria-label="Target product"]')!,
    share: root.querySelector<HTMLInputElement>('[aria-label="Allocated fraction"]')!,
    apply: Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent === applyLabel,
    )!,
  };
}
function finish(): BrowserCapture {
  const capture = finishBatchAllocationObserver(token);
  token = undefined;
  expect(capture).toBeDefined();
  assertCapture(capture);
  return capture!;
}
function serialized<T extends (...args: any[]) => any>(fn: T): T {
  // Exercise the same independent function serialization used by Playwright evaluate.
  return new Function(`return (${fn.toString()});`)() as T;
}

beforeEach(() => {
  document.body.replaceChildren();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 300,
    bottom: 100,
    width: 300,
    height: 100,
    toJSON: () => ({}),
  });
});
afterEach(() => {
  finishBatchAllocationObserver(token);
  token = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('archived SPA batch allocation observer', () => {
  it('captures the actual Radix initial controls without fabricating absent rows or add actions', () => {
    const root = dialog();
    token = installBatchAllocationObserver(root);
    const capture = finish();
    expect(capture.slots.initial.snapshot).toMatchObject({
      rootConnected: true,
      rootElementVisibility: 'visible',
      scanStatus: 'complete',
      counts: { rawRow: 0, rawCheckbox: 0, add: 0, target: 1, share: 1, ok: 1, alerts: 0 },
      controlCoverage: 'spa-expected',
      rawSelected: 'unknown',
      targetMatchesB: 'false',
      shareMatches100: 'true',
      nativeOkDisabled: 'false',
      ariaOkDisabled: 'unknown',
    });
    expect(captureComplete(capture, 'archived-candidate')).toBe(true);
    expect(captureComplete(capture, 'controlled-native')).toBe(false);
    expect(capture.observerErrors).toBe(0);
    expect(capture.disposal).toEqual({ closed: true, removed: 11, failed: 0, handleDeleted: true });
  });

  it('records all five stages, event phases and raw-root detachment without reacquiring a replacement', () => {
    const root = dialog();
    const { target, share, apply } = controls(root);
    token = installBatchAllocationObserver(root);
    target.querySelector('span > span')!.textContent = 'Product B (#2)';
    target.dispatchEvent(new Event('click', { bubbles: true }));
    share.value = '100';
    share.focus();
    share.addEventListener('input', (event) => event.preventDefault());
    share.dispatchEvent(
      new InputEvent('input', { bubbles: true, cancelable: true, isComposing: false }),
    );
    apply.focus();
    apply.addEventListener('click', (event) => {
      event.preventDefault();
      root.remove();
      dialog();
    });
    apply.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    const capture = finish();
    expect(Object.values(capture.slots).every((slot) => slot.status === 'observed')).toBe(true);
    expect(capture.slots['first-share-input-capture'].snapshot).toMatchObject({
      controlCoverage: 'spa-expected',
      targetMatchesB: 'true',
      shareMatches100: 'true',
      focus: 'share',
    });
    expect(capture.slots['first-ok-capture'].snapshot).toMatchObject({
      rootConnected: true,
      controlCoverage: 'spa-expected',
      focus: 'ok',
    });
    expect(capture.slots['first-ok-bubble'].snapshot).toMatchObject({
      rootConnected: false,
      scanStatus: 'detached',
      controlCoverage: 'not-applicable',
    });
    expect(capture.slots.final.snapshot?.rootConnected).toBe(false);
    expect(capture.records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'input',
          target: 'share-input',
          phase: 'document-capture',
          defaultPrevented: false,
          composing: 'false',
        }),
        expect.objectContaining({
          event: 'input',
          target: 'share-input',
          phase: 'window-bubble',
          defaultPrevented: true,
        }),
        expect.objectContaining({
          event: 'click',
          target: 'ok',
          phase: 'document-capture',
          defaultPrevented: false,
        }),
        expect.objectContaining({
          event: 'click',
          target: 'ok',
          phase: 'window-bubble',
          defaultPrevented: true,
        }),
      ]),
    );
    expect(
      capture.records
        .filter((record) => record.event === 'input' || record.event === 'click')
        .every((record) => record.trusted === false),
    ).toBe(true);
    expect(captureComplete(capture, 'archived-candidate')).toBe(true);
    expect(capture.observerErrors).toBe(0);
  });

  it('serializes install and finish independently and retains the closed frozen schema', () => {
    const root = dialog();
    token = serialized(installBatchAllocationObserver)(root);
    const localToken = token;
    const capture = serialized(finishBatchAllocationObserver)(token)!;
    token = undefined;
    assertCapture(capture);
    expect(captureComplete(capture, 'archived-candidate')).toBe(true);
    expect(Object.isFrozen(capture)).toBe(true);
    expect(Object.isFrozen(capture.slots.initial.snapshot)).toBe(true);
    expect(JSON.stringify(capture)).not.toContain(localToken);
    expect(finishBatchAllocationObserver(localToken)).toBeUndefined();
  });

  it('omits portalled option contents and unrelated user data from both snapshots and event records', () => {
    const root = dialog();
    const privateInput = document.createElement('input');
    privateInput.setAttribute('aria-label', secret);
    Object.defineProperty(privateInput, 'value', {
      get: () => {
        throw new Error(secret);
      },
    });
    root.append(privateInput, document.createTextNode(secret.repeat(100)));
    const popup = document.createElement('div');
    popup.setAttribute('role', 'listbox');
    popup.textContent = secret;
    document.body.append(popup);
    token = installBatchAllocationObserver(root);
    popup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const capture = finish();
    expect(capture.records).toEqual([]);
    expect(capture.popupObservation).toBe('omitted');
    expect(capture.observerErrors).toBe(0);
    expect(JSON.stringify(capture)).not.toContain(secret);
    expect(captureComplete(capture, 'archived-candidate')).toBe(true);
  });

  it('classifies known alerts and unknown alerts without retaining their raw strings', () => {
    const root = dialog();
    for (const label of [invalid, loadFailed, secret]) {
      const alert = document.createElement('div');
      alert.setAttribute('data-slot', 'alert');
      alert.setAttribute('role', 'alert');
      const description = document.createElement('div');
      description.setAttribute('data-slot', 'alert-description');
      description.textContent = label;
      alert.append(description);
      root.append(alert);
    }
    token = installBatchAllocationObserver(root);
    const capture = finish();
    expect(capture.slots.initial.snapshot?.alertVisibility).toEqual({
      invalid: 1,
      loadFailed: 1,
      other: 1,
    });
    expect(JSON.stringify(capture)).not.toContain(secret);
    expect(JSON.stringify(capture)).not.toContain(invalid);
    expect(capture.observerErrors).toBe(0);
  });

  it('reports disabled states, unverified shares and composition honestly', () => {
    const root = dialog();
    const { share, apply } = controls(root);
    share.value = '99';
    apply.disabled = true;
    apply.setAttribute('aria-disabled', 'true');
    token = installBatchAllocationObserver(root);
    share.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    const capture = finish();
    expect(capture.slots.initial.snapshot).toMatchObject({
      shareMatches100: 'false',
      nativeOkDisabled: 'true',
      ariaOkDisabled: 'true',
    });
    expect(capture.records[0]).toMatchObject({ target: 'share-input', composing: 'true' });
  });

  it('rejects disconnected and foreign roots and preserves a previous instance after failed installation', () => {
    expect(() => installBatchAllocationObserver(document.createElement('div'))).toThrow(
      'installation failed',
    );
    const foreign = document.implementation.createHTMLDocument().body;
    expect(() => installBatchAllocationObserver(foreign)).toThrow('installation failed');
    const root = dialog();
    token = installBatchAllocationObserver(root);
    expect(() => installBatchAllocationObserver(dialog())).toThrow('installation failed');
    expect(finishBatchAllocationObserver('0'.repeat(32))).toBeUndefined();
    expect(finishBatchAllocationObserver()).toBeUndefined();
    expect(finishBatchAllocationObserver('bad-token')).toBeUndefined();
    expect(finish().observerErrors).toBe(0);
  });

  it.each(['missing', 'duplicate', 'unexpected-add'] as const)(
    'fails closed for %s controls',
    (scenario) => {
      const root = dialog();
      const { share, apply } = controls(root);
      if (scenario === 'missing') share.remove();
      else if (scenario === 'duplicate') root.append(apply.cloneNode(true));
      else {
        const add = document.createElement('button');
        add.setAttribute('data-slot', 'button');
        add.textContent = 'Add product allocation';
        root.append(add);
      }
      token = installBatchAllocationObserver(root);
      const capture = finish();
      expect(capture.slots.initial.snapshot?.controlCoverage).toBe(
        scenario === 'duplicate' ? 'ambiguous' : 'missing',
      );
      expect(captureComplete(capture, 'archived-candidate')).toBe(false);
    },
  );

  it.each(['shape', 'private-value', 'throwing-reader'] as const)(
    'records %s faults without leaking details',
    (scenario) => {
      const root = dialog();
      const { target, share } = controls(root);
      if (scenario === 'shape') target.querySelector('span')!.innerHTML = '<b>' + secret + '</b>';
      else if (scenario === 'private-value') share.value = secret;
      else
        Object.defineProperty(share, 'value', {
          get: () => {
            throw new Error(secret);
          },
        });
      token = installBatchAllocationObserver(root);
      const capture = finish();
      expect(capture.slots.initial.snapshot?.scanStatus).toBe(
        scenario === 'throwing-reader' ? 'read-fault' : 'shape-error',
      );
      expect(captureComplete(capture, 'archived-candidate')).toBe(false);
      expect(capture.observerErrors).toBeGreaterThan(0);
      expect(JSON.stringify(capture)).not.toContain(secret);
    },
  );

  it('enforces record and callback budgets and still removes every listener', () => {
    const root = dialog();
    token = installBatchAllocationObserver(root);
    const { share } = controls(root);
    for (let i = 0; i < 200; i++) share.dispatchEvent(new Event('change', { bubbles: true }));
    const capture = finish();
    expect(capture.records).toHaveLength(48);
    expect(capture.counters.callbacks).toBe(256);
    expect(capture.overflow).toMatchObject({ records: true, eventWork: true });
    expect(capture.disposal.removed).toBe(11);
    expect(captureComplete(capture, 'archived-candidate')).toBe(false);
  });

  it.each(['node', 'depth', 'text'] as const)('retains the %s scan budget', (budget) => {
    const root = dialog();
    if (budget === 'node') for (let i = 0; i < 2050; i++) root.append(document.createElement('i'));
    else if (budget === 'depth') {
      let parent: HTMLElement = root;
      for (let i = 0; i < 34; i++) {
        const child = document.createElement('div');
        parent.append(child);
        parent = child;
      }
    } else controls(root).apply.textContent = secret.repeat(2);
    token = installBatchAllocationObserver(root);
    const capture = finish();
    expect(capture.slots.initial.snapshot?.scanStatus).toBe(budget + '-cap');
    expect(captureComplete(capture, 'archived-candidate')).toBe(false);
    expect(JSON.stringify(capture)).not.toContain(secret);
  });

  it('keeps the historical native DOM parser distinct in memory without producing control evidence', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<table><tbody><tr class="ant-table-row" data-row-key="4"><td><input type="checkbox" checked></td></tr></tbody></table><button class="ant-btn"><span>Add product allocation</span></button><button class="ant-btn"><span>OK</span></button>';
    document.body.append(root);
    token = installBatchAllocationObserver(root);
    root.insertAdjacentHTML(
      'beforeend',
      '<div class="ant-select-content ant-select-content-has-value">Product B (#2)<input role="combobox" aria-label="Target product"></div><input role="spinbutton" aria-label="Allocated fraction" value="100">',
    );
    const capture = finish();
    expect(capture.slots.initial.snapshot?.controlCoverage).toBe('expected');
    expect(capture.slots.initial.snapshot?.rawSelected).toBe('true');
    expect(capture.slots.final.snapshot).toMatchObject({
      controlCoverage: 'expected',
      targetMatchesB: 'true',
    });
    expect(captureComplete(capture, 'archived-candidate')).toBe(false);
  });
});
