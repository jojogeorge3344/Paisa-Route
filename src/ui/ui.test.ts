// @vitest-environment jsdom
// M7 shared UI: escaping, dialog, sync chip, theme (ADR-020, M7-LLD §8).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import { esc, confirmDialog, applyTheme, ic, toast, onToast } from './ui.ts';
import SyncChip from './SyncChip.svelte';
import StepIndicator from './StepIndicator.svelte';

afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('ui helpers', () => {
  it('TC-M7-034 / TC-M7-N12 esc', () =>
    expect(esc(`<img src=x onerror=alert(1)>"'&`)).toBe('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'));

  it('confirmDialog typeToConfirm "DELETE" enables confirm only on exact input; Esc → false', async () => {
    const p = confirmDialog({ title: 'Delete my data', body: 'Gone for good.', confirmText: 'Delete', typeToConfirm: 'DELETE' });
    flushSync();
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const ok = [...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Delete')!;
    const input = dlg.querySelector('input')!;
    expect(dlg.querySelector('label')!.textContent).toContain('Type DELETE to confirm');
    expect(ok.disabled).toBe(true);
    input.value = 'delete';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(ok.disabled).toBe(true);
    input.value = 'DELETE';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(ok.disabled).toBe(false);
    dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await expect(p).resolves.toBe(false);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('confirmDialog confirm → true', async () => {
    const p = confirmDialog({ title: 'T', body: 'B', confirmText: 'OK' });
    flushSync();
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'OK')!.click();
    await expect(p).resolves.toBe(true);
  });

  it('applyTheme("auto") + dark matchMedia → data-theme="dark"', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-color-scheme: dark)' }));
    applyTheme('auto');
    expect(document.documentElement.dataset.theme).toBe('dark');
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('toast passes translated text to listeners; ic gives an aria-hidden svg', () => {
    const fn = vi.fn();
    const off = onToast(fn);
    toast('Language changed');
    off();
    expect(fn).toHaveBeenCalledWith('Language changed');
    expect(ic('menu')).toMatch(/^<svg [^>]*aria-hidden="true">.*<path d="M4 6h16/);
  });
});

describe('components', () => {
  it('SyncChip token → <button> "Tap to back up to Google Drive"; else role="status"', () => {
    const target = document.createElement('div');
    const c = mount(SyncChip, { target, props: { status: { state: 'token', lastOk: null, pending: 1, attempt: 0 } } });
    flushSync();
    expect(target.querySelector('button')!.textContent).toBe('Tap to back up to Google Drive');
    unmount(c);
    const c2 = mount(SyncChip, { target, props: { status: { state: 'offline', lastOk: null, pending: 1, attempt: 0 } } });
    flushSync();
    expect(target.querySelector('[role="status"]')!.textContent).toBe('Offline: changes saved on this phone');
    expect(target.querySelector('button')).toBeNull();
    unmount(c2);
  });

  it('StepIndicator shows step 2 of 3 with the label', () => {
    const target = document.createElement('div');
    mount(StepIndicator, { target, props: { step: 2, label: 'Your details' } });
    flushSync();
    expect(target.querySelectorAll('span.on')).toHaveLength(2);
    expect(target.textContent).toContain('Step 2 of 3 · Your details');
  });
});
