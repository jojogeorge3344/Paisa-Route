// M7 boot, route guard and render loop (M7-LLD §3). Renders from local data first (NFR-01), then syncs.
import { flushSync, mount, tick } from 'svelte';
import App from './App.svelte';
import './ui/theme.css';
import * as local from './store/local.ts';
import * as sync from './store/sync.ts';
import type { Meta } from './store/local.ts';
import { authState, initAuth } from './auth/google.ts';
import { pendingSub } from './views/Login.svelte';
import { onboardingStep } from './domain/onboarding.ts';
import { localToday, postDue } from './domain/fixed.ts';
import { setLangLocal, langHooks, translateDOM } from './i18n/translate.ts';
import { applyTheme, toast } from './ui/ui.ts';

export const ROUTES = ['#login', '#welcome', '#welcome/income', '#dashboard', '#budget', '#tracker', '#reports',
  '#settings/fixed', '#settings/categories', '#settings/types', '#settings/prefs', '#settings/lang', '#settings/details'];
const ONBOARDING = ['#login', '#welcome', '#welcome/income'];
const base = (r: string) => r.split('?')[0];

export const currentRoute = (): string => location.hash;

export function guard(route: string, meta: Meta | null): string {
  // M1 writes boot sub only once meta exists (ADR-007). Until then only a user that Drive confirmed as new is
  // signed in, so a render during restore, or after it failed, never jumps to S2 (OP-M1-2).
  const user = authState().user;
  if (local.getBoot().sub == null && (!user || user.sub !== pendingSub())) return '#login';
  const step = onboardingStep(meta);
  if (step === 'details') return '#welcome';
  if (step === 'income') return '#welcome/income';
  if (ONBOARDING.includes(base(route)) || !ROUTES.includes(base(route))) return '#dashboard';
  return route;
}

export function go(route: string): void {
  location.hash = route; // hashchange renders
}

const renderFns = new Set<() => void>();
export function onRender(fn: () => void): () => void {
  renderFns.add(fn);
  return () => renderFns.delete(fn);
}

let lastPrefs = '';
let lastRoute = '';

export function render(): void {
  const meta = local.getMeta();
  const p = meta?.prefs;
  const key = `${p?.lang}|${p?.theme}`;
  if (p && key !== lastPrefs) { // another device changed lang/theme: apply without a toast
    lastPrefs = key;
    if (p.theme) applyTheme(p.theme);
    if (p.lang) setLangLocal(p.lang);
    local.setBoot({ ...(p.lang ? { lang: p.lang } : {}), ...(p.theme ? { theme: p.theme } : {}) });
  }
  const route = guard(currentRoute(), meta);
  if (route !== currentRoute()) { location.replace(route); return; }
  for (const fn of [...renderFns]) fn();
  const changed = route !== lastRoute;
  lastRoute = route;
  void tick().then(() => {
    const root = document.getElementById('app');
    if (root) translateDOM(root); // ADR-019 fallback pass
    if (changed) { scrollTo?.(0, 0); (document.querySelector('main h1, h1') as HTMLElement | null)?.focus(); }
  });
}

// A sync merge must not re-render under the user's fingers; render on the next blur instead.
const isTyping = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '');

// A merge that changes the onboarding step renders at once: Enter on a stale S3 would save a second income.
export function onChange(src?: 'sync') {
  if (src === 'sync' && isTyping() && guard(currentRoute(), local.getMeta()) === currentRoute()) document.addEventListener('focusout', render, { once: true }); // same fn: re-adding is a no-op
  else render();
}

// M4-LLD §4.5, D-23: post due fixed costs. postDue's own insertIfAbsent emits 'change', so it is never
// hooked to every change (that would loop); it runs at boot, once after the first sync merge, and on a new local day.
let postedDay = '';
function runPostDue() {
  postedDay = localToday();
  void postDue(postedDay);
}

// Start syncing the open account: post due fixed costs now and again after the first merge (M4-LLD §4.5).
export function startSync(): void {
  runPostDue();
  sync.start(); // pull meta + current year (+ previous year in January)
  const off = local.on('change', (src) => { if (src === 'sync') { off(); runPostDue(); } });
}

export async function boot(): Promise<void> {
  const b = local.getBoot();
  applyTheme(b.theme);
  setLangLocal(b.lang); // AUTH-03, before any screen
  // Production only: in dev it would cache Vite modules and sit in front of page.route fakes.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  langHooks.render = render;
  langHooks.toast = toast;
  addEventListener('hashchange', render);
  local.on('change', onChange);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && localToday() !== postedDay) { runPostDue(); render(); } // new day: refresh `today` even if nothing posts
  });
  if (!b.sub) return render();
  void initAuth().catch(() => {}); // a later tap on the chip must find Google already loaded (user gesture)
  await local.open(b.sub);
  render();
  startSync();
}

if (import.meta.env.MODE !== 'test') {
  const target = document.getElementById('app')!;
  target.replaceChildren(); // drop the static home page in index.html
  mount(App, { target });
  flushSync(); // App subscribes to render() in an effect: run it first, or a signed-out open on #login stays blank
  void boot();
}
