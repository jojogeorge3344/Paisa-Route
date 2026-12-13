// M7 boot (M7-LLD §3). Phase 1: sign in and show who is signed in.
// shortcut: no IndexedDB, routing or guard yet, so a reload returns to the login page;
// boot pointer, routes and onboarding arrive in phases 2–4.
import { renderLogin } from './views/login.js';
import { signOut } from './auth/google.js';

const root = document.getElementById('app');

function renderSignedIn(user) {
  root.innerHTML = `
    <section class="card login">
      <div class="who"><img alt="" width="40" height="40"><span><span class="mu small">Signed in with Google</span><b></b></span></div>
      <p class="mu">PaisaFlow is being built. Your budget, tracker and reports will appear here.</p>
      <button class="btn" type="button">Sign out</button>
    </section>`;
  const img = root.querySelector('img');
  if (user.picture) img.src = user.picture; else img.remove();
  root.querySelector('b').textContent = user.email || user.name;
  root.querySelector('.btn').addEventListener('click', () => { signOut(); showLogin(); });
}

function showLogin() {
  renderLogin(root, renderSignedIn);
}

showLogin();
