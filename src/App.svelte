<!-- M7 boot (M7-LLD §3). Phase 1: sign in and show who is signed in.
     shortcut: no IndexedDB, routing or guard yet, so a reload returns to the login page;
     boot pointer, routes and onboarding arrive in phases 2–4. -->
<script lang="ts">
  import Login from './views/Login.svelte';
  import { signOut, type User } from './auth/google.ts';

  let user = $state<User | null>(null);
</script>

{#if user}
  <section class="card login">
    <div class="who">
      {#if user.picture}<img alt="" width="40" height="40" src={user.picture}>{/if}
      <span><span class="mu small">Signed in with Google</span><b>{user.email || user.name}</b></span>
    </div>
    <p class="mu">PaisaFlow is being built. Your budget, tracker and reports will appear here.</p>
    <button class="btn" type="button" onclick={() => { signOut(); user = null; }}>Sign out</button>
  </section>
{:else}
  <Login onSignedIn={(u) => (user = u)} />
{/if}
