// M7 shared UI helpers (M7-LLD §8, D-13). Components live in the .svelte files next to this one.
import { mount, unmount } from 'svelte';
import { t, langHooks } from '../i18n/translate.ts';
import { getMeta, putPrefs, setBoot } from '../store/local.ts';
import ConfirmDialog from './ConfirmDialog.svelte';

// ADR-020: every interpolation of user or Drive data into HTML goes through esc().
export const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const toastFns = new Set<(text: string) => void>();
export function onToast(fn: (text: string) => void): () => void {
  toastFns.add(fn);
  return () => toastFns.delete(fn);
}
export const toast = (text: string): void => toastFns.forEach((fn) => fn(t(text)));

export function confirmDialog(o: { title: string; body: string; confirmText: string; typeToConfirm?: string }): Promise<boolean> {
  return new Promise((resolve) => {
    const back = document.activeElement as HTMLElement | null;
    const c = mount(ConfirmDialog, { target: document.body, props: { ...o, onclose: (ok: boolean) => {
      void unmount(c);
      back?.focus?.();
      resolve(ok);
    } } });
  });
}

export function applyTheme(theme: 'light' | 'dark' | 'auto'): void {
  const dark = theme === 'dark' || (theme === 'auto' && !!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

// S11 offers Light / Dark only (DP §9.1); 'auto' is the device default before the user picks.
export function setTheme(v: 'light' | 'dark'): void {
  if (getMeta()) void putPrefs({ theme: v }).catch(() => {});
  setBoot({ theme: v });
  applyTheme(v);
  langHooks.render();
}

// Static icon paths copied from the mockup (`I`); never user data, so safe for {@html}.
const I: Record<string, string> = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  track: '<path d="M4 7h16M4 12h16M4 17h10"/>', budget: '<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  rep: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 17v-3M13 17v-5M16 17v-2"/>', set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 1.2 14H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 1.2V1a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 22.8 10H23a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-3.5 1z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>', del: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', in: '<path d="M12 19V5M5 12l7 7 7-7"/>', out: '<path d="M12 5v14M5 12l7-7 7 7"/>', wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><path d="M3 7l12-4v4M16 14h2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', save: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>', bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17v.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 8v.5M12 11v5"/>', xls: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8l8 8M16 8l-8 8"/>', repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'
};

export const ic = (name: string, size = 18): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] ?? ''}</svg>`;
