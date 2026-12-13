---
name: paisaflow-module-pipeline
description: Build PaisaFlow modules (M1-M7) end to end with a team of agents - requirement check, OpenSpec module spec, architecture review, TDD development, QA, PR, code review, review fixes, fresh verification, merge - one module PR at a time in dependency order. Use when the user says "paisaflow-module-pipeline", "build the next module", "run the module pipeline", or asks to develop a PaisaFlow module with multiple agents.
---

# PaisaFlow Module Pipeline (orchestrator)

You are the orchestrator. You coordinate the role agents in `.claude/agents/`, run git/gh yourself, and keep `Docs/Execution-Log.md` current. You do not write module code yourself.

Argument: `M<n>` to run one module, or nothing to run every unfinished module in build order.

Entry points: `claude --agent paisaflow-lead` (lead as main session, follows this skill), `/paisaflow-module-pipeline` (this skill in the current session), or the workflow below.

**Handoffs:** agents write reports to `.paisaflow/<m>/` (git-ignored; `<m>` = lowercase module id) and reply with a five-line status block (`STATUS / MODULE / REPORT / RESULT / NEXT`). Brief agents with report paths, not pasted content. Track stages in `.paisaflow/status.md` and resume from the first unfinished stage.

The same lifecycle is scripted as a deterministic workflow: `.claude/workflows/paisaflow-module.js` (run workflow `paisaflow-module` with args `"M7"`, or no args for all). Prefer it for unattended runs; use this skill when you want to steer interactively.

The user has authorized autonomous branches, commits, pushes, PRs, PR comments, thread replies and merges after verification. Do not ask for routine confirmation. Stop and report the exact blocker on credential, permission or integration failures. Never bypass checks or hooks. Never claim an operation succeeded without confirming it.

## Ground rules (from AGENT.md, project.md, ADRs)

- Follow `AGENT.md` and `project.md` at all times. Document precedence: module LLD > ADRs > Design Plan > FRD/BRD > mockup.
- **Source layout is by layer, not by module** (AGENT.md "Source layout and ownership", ADR-024). A module owns the files AGENT.md lists for it. Never create `BE/`, `FE/`, `UnitTests/` or `Playwright/` folders.
- **Tests (ADR-022):**
  - Unit/integration: Vitest, next to the code: `src/**/<file>.test.ts`. Run `npm test`.
  - E2E: Playwright in `tests/e2e/M<n>-<screen>.spec.ts`, Google and Drive faked with `page.route`, never real Google. Run `npm run e2e` (one module: `npx playwright test M<n>`).
  - Backend: pytest in `backend/tests/`, only when the module LLD names backend work (ADR-023: extras only, never finance data).
  - Put the QA case id from `Docs/Testcase/MD/M<n>-*-Testcases.md` in each test title.
- Layer rules L1-L6 and data rules in AGENT.md are hard rules.
- Reuse existing docs. Never create new HLD/LLD/TDD/ADR documents unless a conflict needs a new ADR; then stop and ask.
- **Never archive or delete specs.** Use `openspec-sync-specs` to merge a change's specs into `openspec/specs/`; never run `openspec archive`.
- When docs conflict and no TDD open point (`OP-M*-*`) settles it, stop and ask the user. Do not invent user-facing text.

## Build order

From Overall LLD §7 cross-module contracts:

```
M7 Platform/Storage/Sync -> M3 Budget -> M4 Tracker -> M6 Settings
  -> M1 Auth & Onboarding -> M2 Dashboard -> M5 Reports
```

Skip a module whose Execution-Log row says `Merged`. Do not start the next module until the current PR is merged and `main` is pulled.

## Per-module lifecycle

Use `M<n>` and the change name `m<n>-<slug>` (e.g. `m3-budget-planner`). Branch: `feat/m<n>-<slug>` from latest `main`.

### 1. Analysis (parallel)
Launch in one message:
- `requirement-checker` -> requirement list with FRD/BRD ids, QA case ids, gaps/conflicts, dependencies.
- `architect` -> owned files, reusable existing code, cross-module contracts used/provided, ADRs that apply, risks.

If either reports a blocking conflict with no open point that settles it, stop and ask the user.

### 2. Spec
`spec-writer` creates the OpenSpec change (`openspec new change`, proposal, design, specs, tasks.md) from both reports. Every task links to a requirement id and QA case id. Then `architect` reviews the change; loop spec-writer <-> architect until the architect returns `APPROVED` (max 3 rounds, then ask the user).

### 3. Development
`developer` implements `tasks.md` test-first. Tick a task only when its code and tests are done and green. Independent task groups may go to parallel `developer` agents only when their files do not overlap.

### 4. QA
`qa` runs `npm run check`, `npm test`, `npm run e2e`, and pytest if backend changed; checks each acceptance scenario and QA case. Failures go back to `developer`. Loop until green (max 3 rounds, then report).

### 5. Pre-PR verification
Fresh `verifier` agent. `FAIL` -> back to developer -> QA -> verifier.

### 6. PR
You (orchestrator):
- `openspec-sync-specs` for the change (no archive).
- Update `Docs/Execution-Log.md` row.
- Commit only module files, push, `gh pr create` titled `M<n>: <module name>`. Body: summary, spec link (`openspec/changes/<change>/`), LLD/Test-Spec/Testcase links, tests run with results, verification summary, ticked tasks.

### 7. Code review
- Run `superpowers:requesting-code-review` on the PR diff (fresh reviewer) and post findings on the PR as a review with inline comments (`gh api repos/{owner}/{repo}/pulls/<n>/reviews`). Check naming, reuse of existing code, layer rules, security (L5 `esc`, CSP, token in memory), performance, maintainability.
- `review-fixer` processes the findings with `superpowers:receiving-code-review`, fixes valid ones, pushes, replies in each thread.
- Re-read PR comments; repeat review once more if fixes were substantial.

### 8. Final verification and merge
- Fresh `verifier` on the PR head. `FAIL` -> review-fixer/developer, then verify again.
- On `PASS`: post a short PR comment "Verified: checks and tests pass." GitHub does not allow approving your own PR; do not try to work around it.
- Confirm required checks are green (`gh pr checks`), then `gh pr merge --squash --delete-branch`. Confirm with `gh pr view --json state`.
- Note: merge to `main` deploys GitHub Pages.
- Update `Docs/Execution-Log.md` (on `main`, small follow-up commit or as part of the next module PR), pull `main`, go to the next module.

## PR comment rules

Short, plain, human. No AI labels, no mention of AI-assisted review. Skip duplicate, obsolete, already-fixed or non-applicable comments. No unrelated changes.

## Agent briefs

Each agent starts fresh. Give it: module id, change name, branch, the doc paths below, and the previous agent's report path. Doc paths per module:
- `Docs/Development-Plan/M<n>-*-Plan.md` (task-by-task plan) and `Docs/Development-Plan/Decisions.md` (settled decisions D-xx; each module's final task appends to its Translation backlog)
- `Docs/LLD/M<n>-LLD.md`, `Docs/LLD/PaisaFlow-Overall-LLD.md` (§3, §7)
- `Docs/Test-Spec/M<n>-Test-Spec.md`
- `Docs/Testcase/MD/M<n>-*-Testcases.md`
- `Docs/TDD/PaisaFlow-Overall-TDD.md` §9 open points for M<n>
- ADRs cited in the LLD, via `Docs/ADR/index.md`
- `Docs/Traceability/PaisaFlow-Traceability-Matrix.md`
- `Design/PaisaFlow-mockup.html` for UI
