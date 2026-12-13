# Spec Delta: local-store

## ADDED Requirements

### Requirement: Atomic meta and entries write
The store SHALL write a set of meta records and a set of entries together in one transaction: every record stamped, meta and each touched year file queued for upload, and one change event. If the write fails, neither the meta records nor the entries SHALL change. (M6-LLD §5.2, §6, ADR-015 point 6, D-04; TC-M6-012, TC-M6-013)

#### Scenario: Category save with its entries
- **WHEN** a category and two of its entries are written together
- **THEN** all three are stored and stamped, and meta and the entries' year file are queued

#### Scenario: Failed write changes nothing
- **WHEN** the transaction fails
- **THEN** meta and entries are unchanged and the caller gets the error
