# ADR-023: Python FastAPI backend for extras only

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 14 December 2026 |
| Scope | System |
| Amends | ADR-001 (no server), G1 (zero running cost) — only for extra features |
| Sources | Owner decision, 14 December 2026 |

## Context

The owner wants a Python backend. The local-first design (ADR-001, ADR-002, ADR-018) stays: user finance data lives in IndexedDB and the user's own Drive "Paisa Route" folder.

## Decision

- Add `backend/`: **FastAPI**, tested with **pytest** (`TestClient`). Today it has only `GET /health`.
- The backend is for **extras** only (for example notifications or imports). It **never stores** entries, budgets or meta; it does not replace Drive sync.
- The SPA works fully without the backend. A backend outage must not block any core flow.

## Consequences

- Hosting is still to be chosen. GitHub Pages cannot run Python, so the backend needs its own host and may break G1 (₹0 running).
- Before the first real endpoint: choose the host, add its origin to the CSP `connect-src` (ADR-020), add CORS for the app origin, and verify the caller's Google access token server-side. Never send the token to anything but Google and this API.
- Run locally: `cd backend; python -m venv .venv; .venv\Scripts\pip install -r requirements-dev.txt; .venv\Scripts\python -m pytest`; serve with `.venv\Scripts\uvicorn app.main:app --reload`.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Backend as main data store (replace Drive) | Owner chose to keep Drive; would need a database, hosting cost and new privacy duties |
| Django + DRF | Heavier than an extras API needs |
| Flask | Fewer built-ins for typed JSON APIs |
