// M1 S1 Login (M1-LLD §4.1). Google button only: no email/password flows (OP-M1-1).
// shortcut: English text only; strings move to t() when i18n lands (M7, ADR-019).
import { initAuth, signIn } from '../auth/google.js';

const MESSAGES = {
  CANCELLED: 'Sign-in was cancelled.',
  POPUP_BLOCKED: 'Allow pop-ups for PaisaFlow, then try again.',
  OFFLINE: "You're offline. Connect to the internet to sign in.",
  NO_DRIVE_SCOPE: 'PaisaFlow needs its own folder in your Google Drive to save your data. Sign in again and allow access.',
  NETWORK: "Couldn't reach Google. Check your connection and try again.",
  GIS_LOAD: "Google sign-in didn't load. Check your connection and reload.",
};

export function renderLogin(root, onSignedIn) {
  root.innerHTML = `
    <section class="card login">
      <div class="brand"><span class="logo" aria-hidden="true">₹</span> PaisaFlow</div>
      <h1>Welcome to PaisaFlow</h1>
      <p class="mu">Sign in with your Google account. New here? The same button creates your account.</p>
      <button class="gbtn" type="button" disabled><span class="gmark" aria-hidden="true">G</span><span>Sign in with Google</span></button>
      <p class="err" role="alert"></p>
      <p class="mu small">Your data is saved to your account, so it comes back on any phone or computer where you sign in.</p>
    </section>`;

  const btn = root.querySelector('.gbtn');
  const err = root.querySelector('.err');
  const show = (code) => { err.textContent = MESSAGES[code] || MESSAGES.NETWORK; };

  initAuth().then(() => { btn.disabled = false; }, (e) => show(e.code));

  btn.addEventListener('click', async () => {
    err.textContent = '';
    btn.disabled = true;
    try {
      onSignedIn(await signIn());
    } catch (e) {
      show(e.code);
      btn.disabled = false;
    }
  });
}
