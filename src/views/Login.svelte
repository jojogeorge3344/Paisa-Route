<!-- M1 S1 Login (M1-LLD §4.1, mockup markup). Google button only (OP-M1-1). -->
<script lang="ts">
  import { initAuth, signIn, type User, type AuthErrorCode } from '../auth/google.ts';
  import { t, LANGS, getLang, setLang } from '../i18n/translate.ts';
  import { ic, setTheme } from '../ui/ui.ts';
  import ConfirmDialog from '../ui/ConfirmDialog.svelte';

  const MESSAGES: Record<Exclude<AuthErrorCode, 'WRONG_ACCOUNT'>, string> = {
    CANCELLED: 'Sign-in was cancelled.',
    POPUP_BLOCKED: 'Allow pop-ups for PaisaFlow, then try again.',
    OFFLINE: "You're offline. Connect to the internet to sign in.",
    NO_DRIVE_SCOPE: 'PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.',
    NETWORK: "Couldn't reach Google. Check your connection and try again.",
    GIS_LOAD: "Google sign-in didn't load. Check your connection and reload.",
    CONFIG_MISSING: 'Sign-in is not configured in this build. Please tell the app owner.',
    CONFIG_INVALID: 'Google rejected this app\'s sign-in settings. Please tell the app owner.',
    OAUTH_ERROR: 'Google sign-in failed. Try again.',
  };
  const TILES = [['Balance', '₹31,211'], ['Saved', '48%'], ['To receive', '₹18,500']]; // static illustration only
  const GLOBE = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>';

  let ready = $state(false);
  let busy = $state(false);
  let menu = $state(false);
  let wrap: HTMLElement;

  const dark = document.documentElement.dataset.theme === 'dark'; // the app remounts views on a theme or language change
  const show = (e: unknown) => {
    const { code, detail } = e as { code?: keyof typeof MESSAGES; detail?: string };
    error = t(MESSAGES[code!] ?? MESSAGES.NETWORK) + (detail ? ` (${detail})` : ''); // detail = Google's error code, only set for config/OAuth errors
  };

  initAuth().then(() => { ready = true; }, show);

  // Every tap shows the notice first; Continue (a tap too) opens Google's pop-up. Offline skips it: signIn() reports OFFLINE.
  function onTap() {
    error = '';
    if (!navigator.onLine) return void onClick();
    notice = true;
  }
  function onNotice(ok: boolean) {
    notice = false;
    if (ok) void onClick();
  }

  async function onClick() {
    busy = true;
    try {
      await startSession(await signIn());
    } catch (e) {
      show(e);
    } finally {
      busy = false;
    }
  }

  function closeMenu(focus = false) {
    menu = false;
    if (focus) wrap.querySelector('button')?.focus();
  }
  // Choosing a theme or language remounts this view: give the focus back to the button that was used.
  function pick(kind: 'theme' | 'lang', change: () => void) {
    refocus = kind;
    menu = false;
    change();
  }
  function restoreFocus(node: HTMLElement, kind: 'theme' | 'lang') {
    if (refocus === kind) { refocus = null; queueMicrotask(() => node.focus()); }
  }
</script>

<script module lang="ts">
  import * as local from '../store/local.ts';
  import * as sync from '../store/sync.ts';
  import type { Prefs } from '../store/local.ts';
  import { setLangLocal } from '../i18n/translate.ts';
  import { applyTheme } from '../ui/ui.ts';
  import { go, startSync } from '../main.ts';

  const RESTORE_MS = 15_000;
  // Module state: the app remounts S1 on a theme or language change (a tap, or a merged meta).
  let refocus: 'theme' | 'lang' | null = null;
  let restoring = $state(false);
  let error = $state('');
  let notice = $state(false); // survives the theme/language remount
  let retry = $state<User | null>(null);
  let pending: User | null = null; // signed in, and Drive confirmed there is no meta yet (S2)

  export const pendingSub = (): string | null => pending?.sub ?? null;

  function applyPrefs({ lang, theme }: Prefs = {}) { // never re-saves prefs
    if (lang) setLangLocal(lang);
    if (theme) applyTheme(theme);
    local.setBoot({ ...(lang ? { lang } : {}), ...(theme ? { theme } : {}) });
  }

  const within = <T,>(ms: number, p: Promise<T>) => new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(resolve, reject).finally(() => clearTimeout(id));
  });

  // After sign-in (M1-LLD §3.4): open this account's data, restore it from Drive, or start onboarding.
  export async function startSession(user: User): Promise<void> {
    pending = null;
    retry = null;
    error = '';
    await local.open(user.sub);
    if (!local.getMeta()) {
      restoring = true;
      try {
        if (!(await within(RESTORE_MS, sync.restore())).found) {
          pending = user;
          return go('#welcome'); // boot sub is written at S2 Continue (ADR-007)
        }
      } catch {
        if (!local.getMeta()) { // with meta in, route anyway; missing years load later (§5)
          retry = user;
          error = t("Couldn't reach Google Drive to check for your data. Check your connection and try again.");
          return;
        }
      } finally {
        restoring = false;
      }
    }
    const p = local.getMeta()?.profile;
    if (p && (p.email !== user.email || p.picture !== user.picture)) await local.putProfile({ email: user.email, picture: user.picture });
    local.setBoot({ sub: user.sub });
    applyPrefs(local.getMeta()?.prefs);
    go('#dashboard'); // the route guard redirects to S2 / S3 if needed
    startSync();
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && menu) closeMenu(true); }}
  onclick={(e) => { if (menu && !wrap.contains(e.target as Node)) closeMenu(); }} />

<div class="s1">
  <div class="lart">
    <div class="mark"><div class="logo" aria-hidden="true">₹</div><b data-nt>PaisaFlow</b></div>
    <div class="pitch"><h2>{t('Every rupee, in one clear view.')}</h2>
      <p>{t('Track daily spending, plan your salary, keep loans in check and download reports in PDF or Excel.')}</p></div>
    <div class="tiles" aria-hidden="true">{#each TILES as [label, value]}<div><span>{t(label)}</span><b class="num" data-nt>{value}</b></div>{/each}</div>
  </div>
  <div class="lform">
    <div class="ltools">
      <button class="tbtn" type="button" use:restoreFocus={'theme'} aria-label={t(dark ? 'Light mode' : 'Dark mode')} title={t(dark ? 'Light mode' : 'Dark mode')}
        onclick={() => pick('theme', () => setTheme(dark ? 'light' : 'dark'))}>{@html ic(dark ? 'sun' : 'moon')}</button>
      <div class="lwrap" bind:this={wrap}>
        <button class="tbtn" type="button" use:restoreFocus={'lang'} aria-haspopup="menu" aria-expanded={menu} aria-label={t('Language')} title={t('Language')}
          onclick={() => (menu = !menu)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">{@html GLOBE}</svg><span data-nt>{getLang().toUpperCase()}</span></button>
        {#if menu}
          <div class="lmenu" role="menu" aria-label={t('Language')}>
            {#each LANGS as [code, native, english]}
              <button class="lmi" class:on={getLang() === code} type="button" role="menuitemradio" aria-checked={getLang() === code}
                onclick={() => pick('lang', () => setLang(code))}><span data-nt><b>{native}</b><small>{english}</small></span></button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    <section class="auth">
      <div class="mark"><div class="logo" aria-hidden="true">₹</div><b data-nt>PaisaFlow</b></div>
      <h1 tabindex="-1">{t('Welcome to PaisaFlow')}</h1>
      <p class="mu">{t('Sign in with your Google account. New here? The same button creates your account.')}</p>
      {#if restoring}
        <div class="wait" role="status"><span class="spin" aria-hidden="true"></span><span>{t('Restoring your data…')}</span></div>
      {:else if !retry}
        <button class="gbtn" type="button" disabled={!ready || busy} onclick={onTap}>
          <span class="gmark" aria-hidden="true">G</span><span>{t('Sign in with Google')}</span>
        </button>
      {/if}
      <p class="err" role="alert">{error}</p>
      {#if retry}<button class="btn pri" type="button" onclick={() => startSession(retry!).catch(show)}>{t('Try again')}</button>{/if}
      <p class="mu small">{t('Your data is saved to your account, so it comes back on any phone or computer where you sign in.')}</p>
      <p class="small"><a href="./privacy.html">{t('Privacy policy')}</a> · <a href="./terms.html">{t('Terms of service')}</a></p>
    </section>
  </div>
</div>
{#if notice}
  <ConfirmDialog title="Save your data in Google Drive" confirmText="Continue" onclose={onNotice}
    body="PaisaFlow will create a folder named “Paisa Route” in your Google Drive and keep your data in it. Please don't rename, move or delete the folder or its files." />
{/if}


<style>
  /* Mockup login-page block. */
  .s1 { min-height: 100vh; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .lart { background: linear-gradient(150deg, #0A2BA8, #1240E0 55%, #3D7BFF); color: #fff; padding: 48px; display: flex; flex-direction: column; justify-content: space-between; position: relative; overflow: hidden; }
  .lart::after { content: ''; position: absolute; width: 520px; height: 520px; border-radius: 50%; background: #ffffff12; right: -180px; bottom: -200px; }
  .lart > * { position: relative; z-index: 1; }
  .mark { display: flex; align-items: center; gap: 12px; font: 700 20px 'Space Grotesk', system-ui, sans-serif; }
  .lart .logo { background: #fff; color: #1240E0; }
  .pitch { max-width: 460px; }
  .pitch h2 { font-size: clamp(30px, 4vw, 44px); margin: 28px 0 12px; }
  .pitch p { color: #DCE5FF; margin: 0; font-size: 16px; }
  .tiles { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 28px; }
  .tiles div { background: #ffffff1f; border: 1px solid #ffffff33; border-radius: 16px; padding: 14px 18px; font-size: 12px; color: #DCE5FF; }
  .tiles b { display: block; font-size: 20px; color: #fff; }
  .lform { display: grid; place-items: center; padding: 76px 16px 28px; position: relative; }
  .ltools { position: absolute; top: 18px; right: 18px; display: flex; gap: 8px; z-index: 6; }
  .tbtn { height: 44px; min-width: 44px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; font-size: 13px; font-weight: 700; box-shadow: var(--shadow); }
  .tbtn:hover, .tbtn[aria-expanded='true'] { border-color: var(--pri2); color: var(--pri2); }
  .lwrap { position: relative; }
  .lmenu { position: absolute; right: 0; top: 52px; width: 250px; background: var(--card); border: 1px solid var(--line); border-radius: 18px; box-shadow: 0 24px 48px -18px #0B122666; padding: 6px; display: flex; flex-direction: column; gap: 2px; }
  .lmi { display: flex; align-items: center; padding: 6px 10px; border-radius: 12px; border: 0; background: none; text-align: left; min-height: 48px; }
  .lmi:hover, .lmi:focus-visible { background: var(--card2); }
  .lmi.on { background: var(--pris); color: var(--pri2); }
  .lmi b { display: block; font-size: 14.5px; font-weight: 600; }
  .lmi small { display: block; font-size: 12px; color: var(--mute); }
  .auth { width: min(430px, 100%); display: flex; flex-direction: column; gap: 16px; background: var(--card); border: 1px solid var(--line); border-radius: 24px; padding: 30px; box-shadow: var(--shadow); }
  .auth h1 { font-size: 28px; }
  .auth p { margin: 0; }
  .wait { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 50px; }
  @media (max-width: 899px) { .s1 { grid-template-columns: 1fr; } .lart { display: none; } }
  @media (max-width: 560px) { .auth { padding: 22px; border-radius: 20px; } }
</style>
