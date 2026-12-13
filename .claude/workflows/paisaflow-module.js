export const meta = {
  name: 'paisaflow-module',
  description: 'Build PaisaFlow module(s) end to end: analyse, spec, TDD build, QA, verify, PR, review, fix, final verify, merge',
  whenToUse: 'Run with args "M7" for one module, or no args to build every unmerged module in order (M7, M3, M4, M6, M1, M2, M5). Stops and reports when a human decision is needed.',
  phases: [
    { title: 'Setup', detail: 'branch from main, skip merged modules' },
    { title: 'Analyse', detail: 'requirement-checker + architect in parallel' },
    { title: 'Spec', detail: 'spec-writer <-> architect until APPROVED' },
    { title: 'Build', detail: 'developer (TDD) <-> qa until GREEN' },
    { title: 'Verify', detail: 'fresh verifier before PR' },
    { title: 'PR', detail: 'sync specs, log, commit, push, open PR' },
    { title: 'Review', detail: 'post review, review-fixer fixes and replies' },
    { title: 'Final', detail: 'fresh verifier on PR, then merge' },
  ],
}

// Build order from Overall LLD §7 cross-module contracts.
const MODULES = [
  { id: 'M7', slug: 'platform-storage-sync', name: 'Platform, Storage & Sync' },
  { id: 'M3', slug: 'budget-planner', name: 'Budget Planner' },
  { id: 'M4', slug: 'financial-tracker', name: 'Financial Tracker' },
  { id: 'M6', slug: 'settings', name: 'Settings' },
  { id: 'M1', slug: 'auth-onboarding', name: 'Auth & Onboarding' },
  { id: 'M2', slug: 'dashboard', name: 'Dashboard' },
  { id: 'M5', slug: 'reports', name: 'Reports' },
]
const MAX_ROUNDS = 3

const STR_LIST = { type: 'array', items: { type: 'string' } }
const SETUP = {
  type: 'object',
  properties: { merged: { type: 'boolean' }, branch: { type: 'string' }, error: { type: 'string' } },
  required: ['merged', 'branch'],
}
const ANALYSIS = {
  type: 'object',
  properties: { reportPath: { type: 'string' }, blocking: STR_LIST },
  required: ['reportPath', 'blocking'],
}
const SPEC = {
  type: 'object',
  properties: { changePath: { type: 'string' }, valid: { type: 'boolean' }, openQuestions: STR_LIST },
  required: ['changePath', 'valid', 'openQuestions'],
}
const ARCH_REVIEW = {
  type: 'object',
  properties: { approved: { type: 'boolean' }, fixes: STR_LIST },
  required: ['approved', 'fixes'],
}
const DEV = {
  type: 'object',
  properties: { summary: { type: 'string' }, tasksLeft: STR_LIST },
  required: ['summary', 'tasksLeft'],
}
const QA = {
  type: 'object',
  properties: { green: { type: 'boolean' }, results: { type: 'string' }, failures: STR_LIST },
  required: ['green', 'results', 'failures'],
}
const VERDICT = {
  type: 'object',
  properties: { pass: { type: 'boolean' }, blockers: STR_LIST },
  required: ['pass', 'blockers'],
}
const PR = {
  type: 'object',
  properties: { number: { type: 'integer' }, url: { type: 'string' }, error: { type: 'string' } },
  required: ['number', 'url'],
}
const REVIEW = {
  type: 'object',
  properties: { findings: STR_LIST, posted: { type: 'boolean' } },
  required: ['findings', 'posted'],
}
const FIX = {
  type: 'object',
  properties: { fixed: STR_LIST, declined: STR_LIST, repliesPosted: { type: 'boolean' }, testsGreen: { type: 'boolean' } },
  required: ['fixed', 'declined', 'repliesPosted', 'testsGreen'],
}
const MERGE = {
  type: 'object',
  properties: { merged: { type: 'boolean' }, detail: { type: 'string' } },
  required: ['merged', 'detail'],
}

const docs = (m) => `Docs for ${m.id}: implementation plan Docs/Development-Plan/${m.id}-*-Plan.md (follow its tasks), Docs/LLD/${m.id}-LLD.md, Docs/LLD/PaisaFlow-Overall-LLD.md (§3, §7), Docs/Test-Spec/${m.id}-Test-Spec.md, Docs/Testcase/MD/${m.id}-*-Testcases.md, Docs/TDD/PaisaFlow-Overall-TDD.md §9 (OP-${m.id}-*), ADRs via Docs/ADR/index.md, Docs/Traceability/PaisaFlow-Traceability-Matrix.md, Design/PaisaFlow-mockup.html.`
const testRules = 'Tests per ADR-022: Vitest beside the code (src/**/<file>.test.ts), Playwright in tests/e2e/<MODULE>-<screen>.spec.ts with Google/Drive faked via page.route, pytest in backend/tests/ only for backend extras. Never create BE/, FE/, UnitTests/ or Playwright/ folders. Never run openspec archive.'

async function runModule(m) {
  const change = `${m.id.toLowerCase()}-${m.slug}`
  const branch = `feat/${change}`
  const dir = `.paisaflow/${m.id.toLowerCase()}`
  const ctx = `Module ${m.id} ${m.name}. Reports folder: ${dir}/ (round number in each file name, e.g. 06-qa-r2.md). OpenSpec change: ${change}. Branch: ${branch}. ${docs(m)} ${testRules.replace('<MODULE>', m.id)}`
  const stop = (stage, reasons) => {
    log(`${m.id} stopped at ${stage}`)
    return { module: m.id, status: 'needs-human', stage, reasons }
  }

  phase('Setup')
  const setup = await agent(
    `${ctx}\nCheck whether ${m.id} is already merged: \`gh pr list --state merged --search "${m.id}: in:title" --json number,title\`. If merged, return merged=true and do nothing else.\nOtherwise: \`git fetch origin\`, make sure the working tree is clean (if not, return error), then check out ${branch} (create it from origin/main if missing, else reuse it). Return the branch name.`,
    { label: `${m.id} setup`, phase: 'Setup', schema: SETUP, effort: 'low' })
  if (!setup) return stop('Setup', ['setup agent failed'])
  if (setup.error) return stop('Setup', [setup.error])
  if (setup.merged) { log(`${m.id} already merged, skipping`); return { module: m.id, status: 'already-merged' } }

  phase('Analyse')
  const [reqs, arch] = await parallel([
    () => agent(`${ctx}\nAnalyse requirements for ${m.id}. Write the report to ${dir}/01-requirements.md and return its path; list items marked BLOCKING in "blocking".`,
      { label: `${m.id} requirements`, phase: 'Analyse', agentType: 'requirement-checker', schema: ANALYSIS }),
    () => agent(`${ctx}\nAnalysis mode for ${m.id}. Write the report to ${dir}/02-architecture.md and return its path; list anything that blocks implementation and no doc settles in "blocking".`,
      { label: `${m.id} architecture`, phase: 'Analyse', agentType: 'architect', schema: ANALYSIS }),
  ])
  if (!reqs || !arch) return stop('Analyse', ['an analysis agent failed'])
  const blocking = [...reqs.blocking, ...arch.blocking]
  if (blocking.length) return stop('Analyse', blocking)

  phase('Spec')
  let fixes = []
  let approved = false
  for (let round = 1; round <= MAX_ROUNDS && !approved; round++) {
    const spec = await agent(
      `${ctx}\nCreate or update the OpenSpec change "${change}". Read ${reqs.reportPath} and ${arch.reportPath}.` +
      (fixes.length ? `\n\nArchitect requested these fixes:\n- ${fixes.join('\n- ')}` : ''),
      { label: `${m.id} spec r${round}`, phase: 'Spec', agentType: 'spec-writer', schema: SPEC })
    if (!spec) return stop('Spec', ['spec-writer failed'])
    if (spec.openQuestions.length) return stop('Spec', spec.openQuestions)
    const review = await agent(`${ctx}\nReview mode: review the OpenSpec change at ${spec.changePath}.`,
      { label: `${m.id} spec review r${round}`, phase: 'Spec', agentType: 'architect', schema: ARCH_REVIEW })
    if (!review) return stop('Spec', ['architect review failed'])
    approved = review.approved && spec.valid
    fixes = review.fixes.length ? review.fixes : (spec.valid ? [] : ['openspec validate fails; fix the errors'])
  }
  if (!approved) return stop('Spec', fixes)

  // Developer <-> QA loop. Reused after verifier FAIL.
  async function buildUntilGreen(label, extra) {
    let todo = extra
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      const dev = await agent(
        `${ctx}\nImplement the unticked tasks of openspec/changes/${change}/tasks.md test-first.` +
        (todo.length ? `\nFix these first:\n- ${todo.join('\n- ')}` : ''),
        { label: `${m.id} ${label} dev r${round}`, phase: 'Build', agentType: 'developer', schema: DEV })
      if (!dev) return { green: false, failures: ['developer failed'] }
      const qa = await agent(`${ctx}\nTest ${m.id} against openspec/changes/${change}/.`,
        { label: `${m.id} ${label} qa r${round}`, phase: 'Build', agentType: 'qa', schema: QA })
      if (!qa) return { green: false, failures: ['qa failed'] }
      if (qa.green && !dev.tasksLeft.length) return qa
      todo = [...qa.failures, ...dev.tasksLeft.map((t) => `unfinished task: ${t}`)]
    }
    return { green: false, failures: todo }
  }

  phase('Build')
  let qa = await buildUntilGreen('build', [])
  if (!qa.green) return stop('Build', qa.failures)

  phase('Verify')
  for (let round = 1; ; round++) {
    const v = await agent(`${ctx}\nVerify branch ${branch} before PR.`,
      { label: `${m.id} verify r${round}`, phase: 'Verify', agentType: 'verifier', schema: VERDICT })
    if (!v) return stop('Verify', ['verifier failed'])
    if (v.pass) break
    if (round >= MAX_ROUNDS) return stop('Verify', v.blockers)
    qa = await buildUntilGreen(`verify-fix${round}`, v.blockers)
    if (!qa.green) return stop('Verify', qa.failures)
  }

  phase('PR')
  const pr = await agent(
    `${ctx}\nOpen the PR for ${m.id}:\n1. Run the openspec-sync-specs skill for change "${change}" (never archive).\n2. Update the ${m.id} row in Docs/Execution-Log.md (spec, arch review, tasks, code, tests, QA = done; PR = open). Also mark Merge = done for any earlier module whose PR is merged.\n3. Stage only this module's files (code, tests, openspec/, Docs/Execution-Log.md); check \`git status\` for anything unrelated and leave it out.\n4. Commit "${m.id}: ${m.name}", push ${branch}.\n5. \`gh pr create --base main --title "${m.id}: ${m.name}"\` with a body: summary, links to openspec/changes/${change}/ and the ${m.id} LLD/Test-Spec/Testcases, tests run with results (${qa.results}), verification passed, ticked tasks.\nIf a PR for ${branch} already exists, update its body instead. Return its number and url; on failure return error with the exact message.`,
    { label: `${m.id} open PR`, phase: 'PR', schema: PR })
  if (!pr || pr.error) return stop('PR', [pr ? pr.error : 'PR agent failed'])
  log(`${m.id} PR: ${pr.url}`)

  phase('Review')
  for (let round = 1; round <= 2; round++) {
    const review = await agent(
      `${ctx}\nReview PR #${pr.number} (${pr.url}) with the superpowers:requesting-code-review skill as a fresh reviewer. Check naming, reuse of existing code, AGENT.md layer rules L1-L6, security (esc, t, CSP, token in memory), performance, maintainability and requirement coverage against openspec/changes/${change}/. ` +
      `Ignore anything already fixed or already raised in existing threads. Post actionable findings as one PR review with inline comments (\`gh api repos/{owner}/{repo}/pulls/${pr.number}/reviews\`, event COMMENT). Comments are very short, plain, human; never mention AI. If nothing actionable, post nothing. Return the findings you posted.`,
      { label: `${m.id} review r${round}`, phase: 'Review', schema: REVIEW })
    if (!review) return stop('Review', ['reviewer failed'])
    if (!review.findings.length) break
    const fix = await agent(`${ctx}\nAddress the review findings on PR #${pr.number}:\n- ${review.findings.join('\n- ')}`,
      { label: `${m.id} review-fix r${round}`, phase: 'Review', agentType: 'review-fixer', schema: FIX })
    if (!fix || !fix.testsGreen || !fix.repliesPosted) return stop('Review', ['review fixes incomplete', ...(fix ? fix.declined : [])])
    if (fix.fixed.length < 3) break // small fixes: no second review round
  }

  phase('Final')
  for (let round = 1; ; round++) {
    const v = await agent(`${ctx}\nFinal verification of PR #${pr.number} at its latest commit (\`gh pr checkout ${pr.number}\` then pull). Include review threads and \`gh pr checks\`.`,
      { label: `${m.id} final verify r${round}`, phase: 'Final', agentType: 'verifier', schema: VERDICT })
    if (!v) return stop('Final', ['verifier failed'])
    if (v.pass) break
    if (round >= MAX_ROUNDS) return stop('Final', v.blockers)
    const fix = await agent(`${ctx}\nVerifier blockers on PR #${pr.number} - fix them, push, and reply where they match a review thread:\n- ${v.blockers.join('\n- ')}`,
      { label: `${m.id} final-fix r${round}`, phase: 'Final', agentType: 'review-fixer', schema: FIX })
    if (!fix || !fix.testsGreen) return stop('Final', v.blockers)
  }

  const merge = await agent(
    `PR #${pr.number} (${pr.url}) passed independent verification.\n1. Post a PR comment: "Verified: checks and tests pass." (Do not try to approve; GitHub blocks approving your own PR.)\n2. \`gh pr checks ${pr.number} --watch\`; if any required check fails, do not merge, return merged=false with the failing check.\n3. \`gh pr merge ${pr.number} --squash --delete-branch\`.\n4. Confirm with \`gh pr view ${pr.number} --json state\` that state is MERGED.\n5. \`git checkout main && git pull\`.\nNever bypass checks or protections. Return merged and detail.`,
    { label: `${m.id} merge`, phase: 'Final', schema: MERGE, effort: 'low' })
  if (!merge || !merge.merged) return stop('Merge', [merge ? merge.detail : 'merge agent failed'])
  log(`${m.id} merged: ${pr.url}`)
  return { module: m.id, status: 'merged', pr: pr.url }
}

const wanted = typeof args === 'string' && args.trim() ? args.trim().toUpperCase() : null
const queue = wanted ? MODULES.filter((m) => m.id === wanted) : MODULES
if (!queue.length) throw new Error(`Unknown module "${args}". Use one of ${MODULES.map((m) => m.id).join(', ')}`)

const results = []
for (const m of queue) {
  const r = await runModule(m)
  results.push(r)
  if (r.status === 'needs-human') break // next module depends on this one
}
return results
