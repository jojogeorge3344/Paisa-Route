# Spec Delta: drive-sync

## ADDED Requirements

### Requirement: Stop waits for the run in flight
Stopping sync SHALL return only after any sync run already in progress has settled (its errors ignored), and a stopped sync SHALL NOT start another pass for files still waiting, so no upload reaches Drive after stop returns. Callers that do not wait SHALL behave as before. (ADR-017 step 3, M6-LLD §4.5, D-04; TC-M6-019, TC-M6-114)

#### Scenario: Stop during an upload
- **WHEN** an upload is in progress and sync is stopped
- **THEN** stop resolves only after that upload settles, and no further upload starts

#### Scenario: Stop when idle
- **WHEN** no run is in progress and sync is stopped
- **THEN** stop resolves at once
