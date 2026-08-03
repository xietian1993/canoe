# Task 2 report — Journey Domain and Local Repository

## Scope delivered

- Added the canonical, immutable eight-stage taxonomy in `miniprogram/domain/stages.js`, including the optional `preoperative-treatment` branch.
- Added the five approved mood IDs in `miniprogram/domain/moods.js`: `calm`, `worried`, `sad`, `tired`, and `unsure`.
- Added `validateJourneyRecord(input)`: valid stage/mood checking, `Array.from(note).length` Unicode limit of 200, and forced `visibility: 'private'`.
- Added an injected local repository with versioned `canoe:v1:profile`, `canoe:v1:consent`, and `canoe:v1:journey-records` storage keys.
- Every repository entry point resolves to the standard Result shape. Separate consent gates both stage and record writes; consent includes the supplied version and local timestamp.
- Read/malformed-data failures map to `STORAGE_READ_FAILED`; write/remove failures map to `STORAGE_WRITE_FAILED`.
- Added a lazy wx adapter and runtime repository: importing under Node never touches `wx`; calling it without wx returns `RUNTIME_UNAVAILABLE`.
- Added Node tests for canonical data, Unicode boundaries, validation, consent boundaries, persistence, malformed storage, read/write failures, clearing data, and non-wx runtime safety. The in-memory storage fixture remains test-only.

## TDD evidence

### RED — domain tests

Command:

```text
node --test tests/domain/stages.test.js tests/domain/journey-record.test.js
```

Observed before domain implementation:

```text
Error: Cannot find module '../../miniprogram/domain/journey-record'
Error: Cannot find module '../../miniprogram/domain/stages'
ℹ tests 2
ℹ pass 0
ℹ fail 2
```

The failures were the expected missing-domain-module failures.

### GREEN — domain tests

Command:

```text
node --test tests/domain/stages.test.js tests/domain/journey-record.test.js
```

Observed after the minimal domain implementation:

```text
ℹ tests 5
ℹ pass 5
ℹ fail 0
```

### RED — repository tests

Command:

```text
node --test tests/repositories/local-journey-repository.test.js
```

Observed before repository implementation:

```text
Error: Cannot find module '../../miniprogram/repositories/local-journey-repository'
ℹ tests 1
ℹ pass 0
ℹ fail 1
```

The failure was the expected missing-repository-module failure.

### GREEN — focused domain and repository suite

Command:

```text
node --test tests/domain/*.test.js tests/repositories/*.test.js
```

Observed:

```text
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

## Full verification

Command:

```text
npm test && npm run verify && git diff --check
```

Observed:

```text
ℹ tests 12
ℹ pass 12
ℹ fail 0
pages=1
RESULT=PASS
```

`git diff --check` completed without output.

## Concerns

- None for this task. The wx-backed repository is deliberately lazy; it becomes active only when first requested inside the mini-program runtime. Cloud persistence and community data remain out of scope for this cycle.

## Fix round 1 — repository hardening

### Changes delivered

- Persisted records now require a valid private journey record, a safe non-negative integer timestamp, and an ID matching that timestamp plus a positive sequence number. A malformed record in an otherwise-array payload now returns `STORAGE_READ_FAILED`.
- Repository reads and writes clone JSON data at the storage boundary. Mutating the result of `addJourneyRecord` or `listJourneyRecords` cannot mutate injected storage or later reads.
- The injected clock is validated and protected in `saveConsent` and `addJourneyRecord`. A throwing or invalid clock resolves to `STORAGE_WRITE_FAILED`, never a synchronous throw.

### RED

Command:

```text
node --test tests/repositories/local-journey-repository.test.js
```

Observed before the fix:

```text
ℹ tests 9
ℹ pass 6
ℹ fail 3
```

Expected failures were observed:

```text
repository rejects a persisted record list containing a malformed entry
  true !== false
mutating list and add results cannot change persisted records
  note: '列表改写'
  + { id: '9999-2' }
clock failures in consent and record writes resolve as controlled write errors
  Error: clock failed
```

### GREEN

Commands:

```text
node --test tests/repositories/local-journey-repository.test.js
node --test tests/domain/*.test.js tests/repositories/*.test.js
```

Observed:

```text
ℹ tests 9
ℹ pass 9
ℹ fail 0

ℹ tests 14
ℹ pass 14
ℹ fail 0
```

### Full verification

Command:

```text
npm test && npm run verify && git diff --check
```

Observed:

```text
ℹ tests 15
ℹ pass 15
ℹ fail 0
pages=1
RESULT=PASS
```

`git diff --check` completed without output.

## Fix round 2 — invalid clock regression coverage

### Coverage added

- Added focused coverage for `Number.NaN` during `saveConsent` and a negative timestamp during `addJourneyRecord`.
- The test proves each call resolves `STORAGE_WRITE_FAILED` and neither invalid timestamp is persisted: profile consent remains `null`, and the record list remains empty.

### Characterization evidence

This test was intentionally added after the clock validation from Fix round 1 already existed. It passed immediately, so it is documented as regression/characterization coverage rather than a fabricated RED failure.

Command:

```text
node --test tests/repositories/local-journey-repository.test.js
```

Observed:

```text
✔ invalid clock values do not persist consent or journey records
ℹ tests 10
ℹ pass 10
ℹ fail 0
```

### Full verification

Command:

```text
npm test && npm run verify && git diff --check
```

Observed:

```text
ℹ tests 16
ℹ pass 16
ℹ fail 0
pages=1
RESULT=PASS
```

`git diff --check` completed without output.
