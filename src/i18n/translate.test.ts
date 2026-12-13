// @vitest-environment jsdom
// M7 i18n tests (ADR-019): dictionary lookup with English fallback, DOM pass, Intl names, money, relative time.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { t, setLangLocal, setLang, getLang, translateDOM, names, ymLabel, dLabel, money, relTime, LANGS, langHooks } from './translate.ts';

const NOW = new Date(2026, 11, 13, 12, 0, 0).getTime();
beforeEach(() => setLangLocal('en'));

describe('t()', () => {
  it('TC-M7-030 / TC-M7-N10 de: key → "Übersicht"; missing key → English', () => {
    setLangLocal('de');
    expect(t('Dashboard')).toBe('Übersicht');
    expect(t('No such key')).toBe('No such key');
  });

  it('D-14 explicit lang overrides current language', () => {
    expect(t('Dashboard', {}, 'de')).toBe('Übersicht');
    expect(t('Dashboard')).toBe('Dashboard');
  });

  it('TC-M7-031 ml {name} "Akhil" unchanged; vars are never translated', () => {
    setLangLocal('ml');
    expect(t('Welcome to PaisaFlow, {name}!', { name: 'Akhil' })).toBe('Welcome to PaisaFlow, Akhil!');
    expect(t('{x} · {y}', { x: 'Food', y: 3 }, 'de')).toBe('Food · 3');
    expect(t('Dashboard')).toBe('ഡാഷ്ബോർഡ്');
  });

  it('LANGS in FRD §9.6 order', () => expect(LANGS.map((l) => l[0])).toEqual(['ml', 'en', 'hi', 'kn', 'ta', 'de']));
});

describe('translateDOM', () => {
  it('TC-M7-032 / TC-M7-P07 translateDOM leaves data-nt email, +91, PaisaFlow, note "Food"', () => {
    setLangLocal('de');
    const root = document.createElement('div');
    root.innerHTML = '<span data-nt>akhil@gmail.com</span><span data-nt>+91</span><b>PaisaFlow</b>'
      + '<p data-nt><i>Food</i></p><em> Food </em><input placeholder="Food"><button aria-label="Dashboard" title="Food partly"></button>';
    translateDOM(root);
    expect(root.innerHTML).toBe('<span data-nt="">akhil@gmail.com</span><span data-nt="">+91</span><b>PaisaFlow</b>'
      + '<p data-nt=""><i>Food</i></p><em> Essen </em><input placeholder="Essen"><button aria-label="Übersicht" title="Food partly"></button>');
  });

  it('en is a no-op', () => {
    const root = document.createElement('div');
    root.innerHTML = '<b>Food</b>';
    translateDOM(root);
    expect(root.innerHTML).toBe('<b>Food</b>');
  });
});

describe('formatting', () => {
  it('TC-M7-033 ymLabel("2026-12") de = "Dezember 2026"; ta month/weekday from Intl ta-IN', () => {
    setLangLocal('de');
    expect(ymLabel('2026-12')).toBe('Dezember 2026');
    setLangLocal('ta');
    const n = names();
    expect(n.mon[11]).toBe(new Intl.DateTimeFormat('ta-IN', { month: 'short' }).format(new Date(2026, 11, 1)));
    expect(n.dow[0]).toBe(new Intl.DateTimeFormat('ta-IN', { weekday: 'short' }).format(new Date(2024, 0, 1)));
    setLangLocal('en');
    expect(names().mon[11]).toBe('Dec');
    expect(names().dow[0]).toBe('Mon');
  });

  it('TC-M7-018 relTime 30 s/59 min/3 h/2 d → "just now", "59 min ago", "3 h ago", dLabel', () => {
    expect(relTime(NOW - 30_000, NOW)).toBe('just now');
    expect(relTime(NOW - 59 * 60_000, NOW)).toBe('59 min ago');
    expect(relTime(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(relTime(NOW - 2 * 86_400_000, NOW)).toBe('11 Dec');
    expect(dLabel('2026-12-13')).toBe('13 Dec');
  });

  it('OP-M7-10 money(-1234567) = "−₹12,34,567"', () => {
    expect(money(-1234567)).toBe('−₹12,34,567');
    expect(money(2500.4)).toBe('₹2,500');
  });
});

describe('setLang', () => {
  it('setLang ignores unknown code', () => {
    setLang('xx');
    expect(getLang()).toBe('en');
  });

  it('TC-M7-P08 setLang("hi") → html lang, boot lang, render + toast "Language changed"', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    const render = vi.fn(), toast = vi.fn();
    Object.assign(langHooks, { render, toast });
    setLang('hi');
    expect(getLang()).toBe('hi');
    expect(document.documentElement.lang).toBe('hi');
    expect(JSON.parse(store.get('paisaflow-boot')!).lang).toBe('hi');
    expect(render).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenCalledWith('Language changed');
    vi.unstubAllGlobals();
  });
});
