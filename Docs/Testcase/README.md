# PaisaFlow — Module-wise Test Cases

Version 1.0 · 14 December 2026 · QA test cases (positive and negative) per module, in three formats with the same content.

- **MD/** — one Markdown file per module
- **Excel/PaisaFlow-Testcases.xlsx** — Summary sheet plus one sheet per module (Actual Result / Status columns to fill in)
- **PDF/** — one PDF per module

Baseline is the Google Drive design (ADR-001), as in [Test-Spec](../Test-Spec/index.md); the FRD's Supabase roles / RLS cases are not included. IDs use `TC-Mx-Pnn` (positive) and `TC-Mx-Nnn` (negative) so they never clash with Test-Spec `TC-Mx-nnn`.

| Module | Positive | Negative | Total | MD | PDF |
|---|---|---|---|---|---|
| M1 Authentication & Onboarding | 12 | 14 | 26 | [md](MD/M1-Authentication-Onboarding-Testcases.md) | [pdf](PDF/M1-Authentication-Onboarding-Testcases.pdf) |
| M2 Dashboard | 13 | 8 | 21 | [md](MD/M2-Dashboard-Testcases.md) | [pdf](PDF/M2-Dashboard-Testcases.pdf) |
| M3 Budget Planner | 14 | 7 | 21 | [md](MD/M3-Budget-Planner-Testcases.md) | [pdf](PDF/M3-Budget-Planner-Testcases.pdf) |
| M4 Financial Tracker | 14 | 13 | 27 | [md](MD/M4-Financial-Tracker-Testcases.md) | [pdf](PDF/M4-Financial-Tracker-Testcases.pdf) |
| M5 Reports | 11 | 11 | 22 | [md](MD/M5-Reports-Testcases.md) | [pdf](PDF/M5-Reports-Testcases.pdf) |
| M6 Settings | 14 | 12 | 26 | [md](MD/M6-Settings-Testcases.md) | [pdf](PDF/M6-Settings-Testcases.pdf) |
| M7 Platform, Storage & Sync | 11 | 12 | 23 | [md](MD/M7-Platform-Storage-Sync-Testcases.md) | [pdf](PDF/M7-Platform-Storage-Sync-Testcases.pdf) |
| **Total** | **89** | **77** | **166** | | |
