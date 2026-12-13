// M7 i18n (ADR-019, M7-LLD §7.2). English text is the key; a missing key falls back to English.
// User text (names, notes, emails, +91, the brand) is never passed through t(); templates mark it data-nt.
import { DICT } from './dict.ts';
import { getMeta, putPrefs, setBoot } from '../store/local.ts';

// FRD §9.6 order; single source for the S1 menu and S12.
export const LANGS = [
  ['ml', 'മലയാളം', 'Malayalam', 'ml-IN'], ['en', 'English', 'English', 'en-IN'], ['hi', 'हिन्दी', 'Hindi', 'hi-IN'],
  ['kn', 'ಕನ್ನಡ', 'Kannada', 'kn-IN'], ['ta', 'தமிழ்', 'Tamil', 'ta-IN'], ['de', 'Deutsch', 'German', 'de-DE'],
] as const;

let lang = 'en';
let cache: { mon: string[]; dow: string[] } | null = null;
const locale = () => LANGS.find((l) => l[0] === lang)![3];

// main.ts injects these (no translate → main import cycle).
export const langHooks = { render: () => {}, toast: (_text: string) => {} };

export const getLang = () => lang;

// Applies a language on this device only (boot, M1 applyPrefs); no save, no toast.
export function setLangLocal(code: string): void {
  if (!LANGS.some((l) => l[0] === code)) return;
  lang = code;
  cache = null;
  if (typeof document !== 'undefined') document.documentElement.lang = code;
}

export function setLang(code: string): void {
  if (!LANGS.some((l) => l[0] === code)) return;
  setLangLocal(code);
  setBoot({ lang: code });
  if (getMeta()) void putPrefs({ lang: code }).catch(() => {}); // stamped → wins the merge, synced (LNG-03)
  langHooks.render();
  langHooks.toast('Language changed');
}

export function t(text: string, vars: Record<string, string | number> = {}, l: string = lang): string {
  const s = l === 'en' ? text : DICT[l]?.[text] ?? text;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Fallback pass over rendered DOM: exact matches only, never inside [data-nt], script or style.
export function translateDOM(root: Element): void {
  if (lang === 'en') return;
  const d = DICT[lang] ?? {};
  const skip = (el: Element | null) => !!el?.closest('[data-nt],script,style');
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const key = n.nodeValue!.trim();
    if (key && d[key] && !skip(n.parentElement)) n.nodeValue = n.nodeValue!.replace(key, d[key]);
  }
  for (const el of [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')]) {
    if (skip(el)) continue;
    for (const a of ['placeholder', 'aria-label', 'title']) {
      const v = el.getAttribute(a);
      if (v && d[v]) el.setAttribute(a, d[v]);
    }
  }
}

const EN_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function names(): { mon: string[]; dow: string[] } {
  if (cache) return cache;
  if (lang === 'en') return (cache = { mon: EN_MON, dow: EN_DOW });
  const m = new Intl.DateTimeFormat(locale(), { month: 'short' }), w = new Intl.DateTimeFormat(locale(), { weekday: 'short' });
  return (cache = {
    mon: EN_MON.map((_, i) => m.format(new Date(2024, i, 1))),
    dow: EN_DOW.map((_, i) => w.format(new Date(2024, 0, 1 + i))), // 2024-01-01 is a Monday
  });
}

export const ymLabel = (ym: string): string =>
  new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1));

export const dLabel = (d: string): string => `${+d.slice(8, 10)} ${names().mon[+d.slice(5, 7) - 1]}`;

// OP-M7-10: Indian grouping in every language.
export const money = (n: number): string =>
  (n < 0 ? '−' : '') + (getMeta()?.prefs?.currency ?? '₹') + Math.round(Math.abs(n)).toLocaleString('en-IN');

export function relTime(ms: number, now = Date.now()): string {
  const s = (now - ms) / 1000;
  if (s < 60) return t('just now');
  if (s < 3600) return t('{n} min ago', { n: Math.floor(s / 60) });
  if (s < 86400) return t('{n} h ago', { n: Math.floor(s / 3600) });
  const d = new Date(ms);
  return dLabel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
}
