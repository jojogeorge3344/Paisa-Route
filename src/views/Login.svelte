<!-- M1 S1 Login (M1-LLD §4.1). Google button only: no email/password flows (OP-M1-1).
     shortcut: English text only; strings move to t() when i18n lands (M7, ADR-019). -->
<script lang="ts">
  import { initAuth, signIn, type User, type AuthErrorCode } from '../auth/google.ts';

  let { onSignedIn }: { onSignedIn: (user: User) => void } = $props();

  const MESSAGES: Record<Exclude<AuthErrorCode, 'WRONG_ACCOUNT'>, string> = {
    CANCELLED: 'Sign-in was cancelled.',
    POPUP_BLOCKED: 'Allow pop-ups for PaisaFlow, then try again.',
    OFFLINE: "You're offline. Connect to the internet to sign in.",
    NO_DRIVE_SCOPE: 'PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.',
    NETWORK: "Couldn't reach Google. Check your connection and try again.",
    GIS_LOAD: "Google sign-in didn't load. Check your connection and reload.",
  };

  let ready = $state(false);
  let busy = $state(false);
  let error = $state('');

  const show = (e: unknown) => { error = MESSAGES[(e as { code?: keyof typeof MESSAGES }).code!] ?? MESSAGES.NETWORK; };

  initAuth().then(() => { ready = true; }, show);

  async function onClick() {
    error = '';
    busy = true;
    try {
      onSignedIn(await signIn());
    } catch (e) {
      show(e);
    } finally {
      busy = false;
    }
  }
</script>

<section class="card login">
  <div class="brand"><span class="logo" aria-hidden="true">₹</span> PaisaFlow</div>
  <h1>Welcome to PaisaFlow</h1>
  <p class="mu">Sign in with your Google account. New here? The same button creates your account.</p>
  <button class="gbtn" type="button" disabled={!ready || busy} onclick={onClick}>
    <span class="gmark" aria-hidden="true">G</span><span>Sign in with Google</span>
  </button>
  <p class="err" role="alert">{error}</p>
  <p class="mu small">Your data is saved to your account, so it comes back on any phone or computer where you sign in.</p>
</section>
