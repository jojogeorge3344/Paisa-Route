<!-- M1 first run: S2 Your details and S3 Monthly income (M1-LLD §3.5, §4.2, §4.3). App remounts it per route. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { t, money } from '../i18n/translate.ts';
  import { authState, signOut } from '../auth/google.ts';
  import * as local from '../store/local.ts';
  import { META_FILE } from '../config.ts';
  import { JOBS, COUNTRY_CODES, INCOME_CHIPS, validateDetails, parseIncome } from '../domain/validation.ts';
  import { newMeta, currentYm } from '../domain/onboarding.ts';
  import { createInitialBudget } from '../domain/budget.ts';
  import { seedMeta } from '../domain/settings.ts';
  import { go, startSync, currentRoute } from '../main.ts';
  import { toast } from '../ui/ui.ts';
  import StepIndicator from '../ui/StepIndicator.svelte';

  let { edit = false }: { edit?: boolean } = $props(); // S2 from Settings (#settings/details)
  const incomeStep = currentRoute() === '#welcome/income';
  const currency = local.getMeta()?.prefs?.currency ?? '₹';
  // The session user is null after a reload; the card and prefill then come from the stored profile.
  const user = authState().user;
  const profile = local.getMeta()?.profile;
  const email = user?.email ?? profile?.email ?? '';
  const picture = user?.picture ?? profile?.picture;
  const custom = profile?.job && !JOBS.includes(profile.job) ? profile.job : '';

  let name = $state(profile?.name ?? user?.name ?? '');
  let job = $state(custom ? 'Other' : profile?.job ?? '');
  let jobText = $state(custom);
  let cc = $state(profile?.phoneCc ?? '+91');
  let phone = $state(profile?.phone ?? '');
  let error = $state('');
  let bad = $state('');
  let busy = $state(false);
  let form = $state<HTMLFormElement>();
  let income = $state('');
  let incomeEl = $state<HTMLInputElement>();

  async function save(value: Parameters<typeof newMeta>[1]) {
    const meta = local.getMeta();
    if (meta?.profile) return local.putProfile({ ...meta.profile, ...value });
    const m = newMeta(authState().user, value, { lang: local.getBoot().lang, theme: document.documentElement.dataset.theme as local.Theme },
      seedMeta(), Date.now(), local.getDevice().deviceId);
    // Seeds are written as given (no restamp), so two devices hold identical records.
    await local.applyMerged(META_FILE, { schema: m.schema, types: m.types, categories: m.categories, fixed: [], budgets: [] });
    await local.putPrefs(m.prefs!);
    await local.putProfile(m.profile!); // last: it moves the onboarding step on
  }

  async function onSubmit(e: SubmitEvent) {
    e.preventDefault();
    const r = validateDetails({ name, job, jobText, cc, phone });
    if (!r.ok) {
      error = r.message;
      bad = r.field;
      await tick();
      (form!.elements.namedItem(r.field) as HTMLElement).focus();
      return;
    }
    error = bad = '';
    busy = true;
    try {
      if (edit) { // income and onboarded time stay
        await local.putProfile(r.value);
        toast('Details saved');
        return go('#settings/prefs');
      }
      const sub = authState().user?.sub ?? local.getBoot().sub;
      local.setBoot({ sub }); // before the writes: each one re-runs the route guard
      await save(r.value);
      startSync(); // uploads the new meta without a reload
      go('#welcome/income');
    } catch {
      toast("Couldn't save. Try again."); // the draft stays on screen
    } finally {
      busy = false;
    }
  }

  // The budget is written before onboardedAt: if the second write fails, S3 opens again (ADR-008).
  async function onIncome(e: SubmitEvent) {
    e.preventDefault();
    const r = parseIncome(income);
    if (!r.ok) {
      error = r.message;
      incomeEl?.focus();
      return;
    }
    error = '';
    busy = true;
    try {
      const meta = local.getMeta()!;
      const first = (meta.profile?.name ?? '').split(' ')[0];
      await local.putRecord('budgets', createInitialBudget(currentYm(new Date()), r.value, meta.categories) as local.Budget);
      await local.putProfile({ monthlyIncome: r.value, onboardedAt: new Date().toISOString() });
      go('#budget?ready=1');
      toast(t('Welcome to PaisaFlow,') + ' ' + first + '!');
    } catch {
      toast("Couldn't save. Try again.");
    } finally {
      busy = false;
    }
  }
  const focusOnMount = (node: HTMLElement) => node.focus();
</script>

<section class="card login ob" class:edit>
{#if incomeStep}
  <StepIndicator step={3} label="Monthly income" />
  <!-- No tabindex: the route change must not move focus off the income field. -->
  <div><h1>{t('How much do you get each month?')}</h1><p class="mu">{t("Your salary or total monthly income. We'll split it into a budget plan for you.")}</p></div>
  <form novalidate onsubmit={onIncome}>
    <div class="f"><span class="lbl" id="incLbl">{t('Monthly salary / income')}</span>
      <div class="in money"><b class="num" data-nt>{currency}</b>
        <input class="num" type="text" inputmode="numeric" autocomplete="off" aria-labelledby="incLbl" aria-invalid={!!error}
          bind:value={income} bind:this={incomeEl} use:focusOnMount></div></div>
    <div class="quick">
      {#each INCOME_CHIPS as amount (amount)}<button class="chip" type="button" data-nt onclick={() => (income = String(amount))}>{money(amount)}</button>{/each}
    </div>
    <p class="mu small">{t('Rent, EMIs and other fixed costs can be added any time in Settings › Fixed monthly — they come off first.')}</p>
    <p class="err" role="alert">{error && t(error)}</p>
    <button class="btn pri" type="submit" disabled={busy}>{t('Show my budget plan')}</button>
  </form>
{:else}
  {#if !edit}<StepIndicator step={2} label="Your details" />{/if}
  <div class="who">
    {#if picture}<img alt="" width="34" height="34" referrerpolicy="no-referrer" src={picture}>{/if}
    <span><span class="mu small">{t('Signed in with Google')}</span><b data-nt>{email}</b></span>
  </div>
  <div><h1 tabindex="-1">{t(edit ? 'Edit your details' : 'Tell us about you')}</h1><p class="mu">{t('You can change these later in Settings › Preferences.')}</p></div>
  <form novalidate bind:this={form} onsubmit={onSubmit}>
    <label class="f"><span class="lbl">{t('Full name')}</span>
      <input class="in" name="name" autocomplete="name" aria-invalid={bad === 'name'} bind:value={name}></label>
    <label class="f"><span class="lbl">{t('What do you do?')}</span>
      <select class="in" name="job" aria-invalid={bad === 'job'} bind:value={job}>
        <option value="" disabled>{t('Choose your work')}</option>
        {#each JOBS as j (j)}<option value={j}>{t(j)}</option>{/each}
      </select></label>
    {#if job === 'Other'}
      <label class="f"><span class="lbl">{t('Your job')}</span>
        <input class="in" name="jobText" placeholder={t('e.g. Software engineer, Nurse, Driver')} aria-invalid={bad === 'jobText'} bind:value={jobText}></label>
    {/if}
    <div class="f"><span class="lbl" id="phLbl">{t('Mobile number')}</span>
      <div class="phone">
        <select class="in" name="cc" aria-label={t('Country code')} data-nt bind:value={cc}>
          {#each COUNTRY_CODES as [code, country] (code)}<option value={code}>{code} {country}</option>{/each}
        </select>
        <input class="in num" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="98765 43210"
          aria-labelledby="phLbl" aria-invalid={bad === 'phone'} bind:value={phone}>
      </div></div>
    <p class="err" role="alert">{error && t(error)}</p>
    <button class="btn pri" type="submit" disabled={busy}>{t(edit ? 'Save details' : 'Continue')}</button>
  </form>
{/if}
  {#if edit}<button class="lnk" type="button" onclick={() => go('#settings/prefs')}>{t('Cancel')}</button>
  {:else}<button class="lnk" type="button" onclick={() => void signOut()}>{t('Not you?')} {t('Sign out')}</button>{/if}
</section>

<style>
  .edit { max-width: 640px; }
  .ob form { display: flex; flex-direction: column; gap: 14px; }
  .ob p { margin: 4px 0 0; }
  .ob h1 { margin: 0; }
  .money { display: flex; align-items: center; gap: 8px; }
  .money b { font-size: 20px; }
  .money input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font-size: 22px; font-weight: 600; }
  .money:focus-within { border-color: var(--pri2); box-shadow: 0 0 0 4px var(--pris); }
  .quick { display: flex; gap: 8px; flex-wrap: wrap; }
  .phone { display: grid; grid-template-columns: minmax(0, 130px) minmax(0, 1fr); gap: 8px; }
  .lnk { border: 0; background: none; color: var(--pri2); font-weight: 600; text-decoration: underline; justify-self: start; min-height: 44px; padding: 0; }
</style>
