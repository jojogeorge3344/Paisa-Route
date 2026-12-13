# ADR-015: Per-user categories and types in meta with fixed seed ids, replacing shared admin config

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 13 December 2026 |
| Scope | M6 Settings (S9 Categories, S10 Types); also read by M1, M2, M3, M4, M5 |
| Sources | BRD CAT-01…05, TYP-01…04; FRD §2.6 WF-06, §9.2, §9.3, §10.1; DP §5.2, §5.3, §6.3, G5; ADR-001; Design/PaisaFlow-mockup.html (`seed`, `DEFAULT_TYPES`, `catForm`, `typeForm`) |

## Context

- The FRD stores categories and types as **shared config** that only an Admin can edit (CAT-04, TYP-04, FRD §10.2). ADR-001 removes the server, the shared database and all roles, so there is nobody to own shared config.
- Every user now has their own `paisaflow-meta.json` in their own Drive (DP §5.1), which already holds `types[]` and `categories[]` (DP §5.3).
- Two devices of the same user can create the first meta offline (for example a phone and a laptop signed in on the same day). If the default lists got random ids, the merge (DP §6.3) would keep both copies and the user would see "Food" twice.
- Entries, fixed expenses and budget weights refer to categories by id (`catId`, `w[catId]`), and M3 already relies on `c-salary` and `c-sip`, and DP §5.3 on `t-exp`, `c-food`, `c-rent`.
- Entries store a copy of the behaviour (`kind`, DP §5.4) that other modules read directly.

## Decision

1. **Categories and types are per-user records** in `meta.categories[]` and `meta.types[]`, edited by the user on S9 and S10. There is no Admin and no read-only mode. CAT-04 and TYP-04 are superseded.
2. **Seed lists use fixed ids** and `updatedAt: 0`, `deviceId: "seed"`, `deleted: false`. They are written only when a new meta is created at onboarding (M1). Seed types: `t-exp`, `t-inc`, `t-rcv`, `t-pay`, `t-sav`. Seed categories: `c-` plus a short slug, with `c-rent`, `c-food`, `c-sip` and `c-salary` matching DP §5.3 and M3 exactly. The full table is in M6-LLD §2.2. Names, groups, default % and colours come from the mockup `seed()` and `DEFAULT_TYPES`.
3. **User-created records** get `c-` or `t-` plus `crypto.randomUUID()`.
4. **Delete is a tombstone** (`deleted: true`, new `updatedAt`). Because a seed has `updatedAt: 0`, any edit or tombstone made by the user always beats a re-seeded copy from another device.
5. **Names are unique** among live records, compared trimmed and case-insensitive. A tombstoned name can be reused.
6. **Edits cascade** like the mockup: changing a type's "Works as" rewrites `kind` on its categories and on local entries of those categories. Changing a category's type rewrites `typeId` and `kind` on its local entries. Loan kinds get `status: "open"` when the status is missing. Every rewritten record gets a new `updatedAt` so the change syncs.
7. A deleted category id stays on entries and fixed expenses. Lookups return the label **"Uncategorised"** (FRD §9.2).
8. A type cannot be deleted while live categories use it, and the last live type cannot be deleted ("Keep at least one type").

## Consequences

- Two devices that onboard offline produce identical seed records, so the merge collapses them and nothing is duplicated.
- Changes to categories and types reach the user's other devices on the next sync (DP §6.4: within about 5 minutes), not instantly. WF-06 step 1 ("all users see the change") becomes "all of this user's devices".
- The cascade in point 6 can only rewrite entries that are in IndexedDB. Entries in older year files that were never downloaded keep the old `kind` until those years are loaded (OP-M6-6).
- Seed ids are a contract shared with M1 (creates them), M3 (`c-salary`, weights), M4 and M5. Changing one later needs a migration.
- No Admin screens, role checks or "view only" states are built.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Keep shared config with an Admin (FRD §9.2, §9.3, §10.2) | No server or shared store exists after ADR-001. |
| Random ids for seeds | Two devices onboarding offline would create duplicate "Food", "Rent", … that the merge cannot recognise as the same. |
| Mockup ids (`expense`, `rent`, `investments-sip`) | Do not match DP §5.3 and M3 (`t-exp`, `c-food`, `c-sip`, `c-salary`). |
| Derive `kind` from the type at read time and stop storing it on entries | Contradicts the entry shape in DP §5.4 that M2, M4 and M5 read. It would avoid the cascade problem, so it is kept as a future option (OP-M6-6). |
| Hard-delete categories and types | Deletions would not sync. The other device would upload them again (DP §5.2). |
