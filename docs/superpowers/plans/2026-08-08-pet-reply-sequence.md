# Persistent Pet Reply Sequence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task with review checkpoints.

**Goal:** Persist the pet-house reply cursor so direct interactions without a selected feeling become warmer after repeated triggers and continue in stable content order across sessions.

**Architecture:** Keep sequence selection pure in a small domain module. Persist one scene cursor in the local pet repository under a new storage key, expose it through the pet repository, and let the companion page read/advance it only after a reply is successfully displayed and recorded. Existing feeling-priority and seven-day history safety rules remain intact.

**Tech Stack:** WeChat Mini Program JavaScript/WXML, Node built-in test runner, existing local storage adapters, Terser companion page generator.

## Global Constraints

- Sequence data remains local-only and must not include notes, plan names, results, dosage, or account metadata.
- Scene key for this release is `home-direct`; journey and calendar keep their existing selectors.
- The first two no-feeling interactions use ordinary warm copy; the third and later interactions use the ordered encouragement pool.
- A cursor advances only after a visible reply is recorded successfully; storage failure must not hide the reply or skip the next phrase.
- All-local clear removes and verifies `canoe:v1:pet-reply-sequence` together with existing pet data.
- Run focused tests after every task, then the full test suite, verifier, and companion build.

---

### Task 1: Add pure ordered-reply selection

**Files:**
- Create: `miniprogram/domain/pet-reply-sequence.js`
- Test: `tests/domain/pet-reply-sequence.test.js`
- Modify: `miniprogram/domain/pet-interaction.js`
- Test: `tests/domain/pet-interaction.test.js`

**Interfaces:**
- `selectOrderedPetFragment({ ordinaryFragments, encouragementFragments, interactionCount, cursor, lastFragmentId })` returns `{ ok: true, data: { fragment, tier, nextCursor } }` or a typed failure.
- `normalizePetReplySequence(value)` returns a safe `{ cursor, lastFragmentId }` pair and never throws.
- `selectPetInteractionReply(context, history)` accepts optional `history.sequence` and uses ordered selection only when `context.feelingId` is absent and the scene is `home-direct`.

- [ ] **Step 1: Write failing sequence tests**

Add tests that assert no-feeling interaction counts 1 and 2 select ordinary fragments in declaration order, count 3 selects the first encouragement, count 4 selects the next encouragement, and a cursor with `lastFragmentId` resumes at the following stable fragment.

```js
const selected = selectOrderedPetFragment({
  ordinaryFragments: [{ id: 'ordinary-1', text: '暖意一' }, { id: 'ordinary-2', text: '暖意二' }],
  encouragementFragments: [{ id: 'encourage-1', text: '鼓励一' }, { id: 'encourage-2', text: '鼓励二' }],
  interactionCount: 3,
  cursor: 0,
  lastFragmentId: null
})
assert.equal(selected.data.fragment.id, 'encourage-1')
```

- [ ] **Step 2: Run the focused test and verify it fails for the missing selector**

Run: `node --test tests/domain/pet-reply-sequence.test.js`

Expected: FAIL because `selectOrderedPetFragment` is not implemented.

- [ ] **Step 3: Implement the minimal pure selector**

Define the threshold as `3`, preserve input declaration order, resolve a missing or removed `lastFragmentId` to the normalized cursor, wrap at the end of each tier, and return the selected fragment’s index as `nextCursor`. Reject malformed arrays or counts with a typed failure instead of throwing.

- [ ] **Step 4: Wire the selector into direct interactions**

In `selectPetInteractionReply`, keep feeling-specific priority unchanged. For no-feeling contexts, collect the matching ordinary interaction/item fragments plus the ordered generic warm pool, then pass the two pools and `history.sequence` to the pure selector. Keep existing `recentReplyIds` filtering as a safety check; if a selected phrase is within the seven-day window, advance through the same stable pool until an eligible phrase is found.

- [ ] **Step 5: Run focused tests**

Run: `node --test tests/domain/pet-reply-sequence.test.js tests/domain/pet-interaction.test.js`

Expected: PASS, including existing seven-day de-duplication, privacy, and feeling-priority tests.

- [ ] **Step 6: Commit the domain change**

```bash
git add miniprogram/domain/pet-reply-sequence.js miniprogram/domain/pet-interaction.js tests/domain/pet-reply-sequence.test.js tests/domain/pet-interaction.test.js
git commit -m "feat: order pet replies by persistent sequence"
```

### Task 2: Persist and clear the home-direct cursor

**Files:**
- Modify: `miniprogram/repositories/local-pet-repository.js`
- Modify: `miniprogram/repositories/pet-repository.js`
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Test: `tests/repositories/local-pet-repository.test.js`
- Test: `tests/repositories/local-journey-repository.test.js`
- Test: `tests/repositories/pet-repository.test.js`

**Interfaces:**
- Add `PET_STORAGE_KEYS.replySequence = 'canoe:v1:pet-reply-sequence'`.
- Add local repository methods `getPetReplySequence(sceneId)` and `advancePetReplySequence(sceneId, fragmentId)`.
- Add both methods to the runtime repository’s `PUBLIC_METHODS` surface.

- [ ] **Step 1: Write failing repository tests**

Cover default empty sequence, valid round-trip, malformed cache fallback, monotonic cursor update, write failure without mutation, and clear verification of the new key.

```js
const result = await repo.advancePetReplySequence('home-direct', 'encourage-1')
assert.equal(result.ok, true)
assert.equal((await repo.getPetReplySequence('home-direct')).data.lastFragmentId, 'encourage-1')
```

- [ ] **Step 2: Run focused repository tests and verify the new methods fail**

Run: `node --test tests/repositories/local-pet-repository.test.js tests/repositories/pet-repository.test.js`

Expected: FAIL because the key and methods do not exist yet.

- [ ] **Step 3: Implement storage validation and methods**

Validate schema version, scene IDs, non-negative safe cursors, nullable stable fragment IDs, and timestamps. Clone values on read/write. Advance only the requested scene and preserve other scenes. Return controlled storage errors matching existing pet repository conventions.

- [ ] **Step 4: Include the key in every all-local clear path**

Add `petReplySequence` to `local-journey-repository`’s clear key list and expected remove/read verification arrays. Keep `local-pet-repository.clearLocalPetData()` clearing the same key.

- [ ] **Step 5: Run focused tests**

Run: `node --test tests/repositories/local-pet-repository.test.js tests/repositories/local-journey-repository.test.js tests/repositories/pet-repository.test.js`

Expected: PASS with existing legacy-cache and clear-failure behavior preserved.

- [ ] **Step 6: Commit repository support**

```bash
git add miniprogram/repositories/local-pet-repository.js miniprogram/repositories/pet-repository.js miniprogram/repositories/local-journey-repository.js tests/repositories/local-pet-repository.test.js tests/repositories/local-journey-repository.test.js tests/repositories/pet-repository.test.js
git commit -m "feat: persist pet reply sequence locally"
```

### Task 3: Use the persistent cursor in the companion controller

**Files:**
- Modify: `sources/miniprogram/pages/companion/companion.js`
- Generated: `miniprogram/pages/companion/companion.js`
- Test: `tests/pages/companion-page.test.js`

**Interfaces:**
- Companion controller reads `getPetReplySequence('home-direct')` before selecting a direct interaction.
- After a visible reply is recorded, it calls `advancePetReplySequence('home-direct', reply.fragmentIds[0])`.

- [ ] **Step 1: Write failing controller tests**

Add a page fixture with no `selectedFeelingId` and a fake sequence repository. Assert four direct interactions select `ordinary-1`, `ordinary-2`, `encourage-1`, `encourage-2`; then create a second page using the persisted cursor and assert it starts with the next phrase. Assert sequence write failure leaves the reply visible and does not advance the fake cursor.

- [ ] **Step 2: Run the page tests and verify failure**

Run: `node --test tests/pages/companion-page.test.js`

Expected: FAIL because the page does not read or advance sequence state.

- [ ] **Step 3: Implement controller integration**

Extend the page’s pet repository dependency with the two sequence methods. Read the sequence alongside dialogue history, pass it as `history.sequence` to `selectPetInteractionReply`, and queue the sequence write behind the existing reply-history write. Treat sequence read failure as an empty cursor and sequence write failure as non-blocking. Do not reset the cursor in `onShow`; reset only the per-session interaction count.

- [ ] **Step 4: Regenerate the checked-in runtime**

Run: `npm run build:companion`

Expected: `miniprogram/pages/companion/companion.js` is regenerated from the readable source and matches the generator test.

- [ ] **Step 5: Run focused page and static tests**

Run: `node --test tests/pages/companion-page.test.js tests/static/components.test.js`

Expected: PASS, including cancellation, duplicate interaction, reduced-motion, and generated-runtime checks.

- [ ] **Step 6: Commit controller integration**

```bash
git add sources/miniprogram/pages/companion/companion.js miniprogram/pages/companion/companion.js tests/pages/companion-page.test.js
git commit -m "feat: continue pet replies across sessions"
```

### Task 4: Full verification and WeChat build

**Files:**
- Modify only files already changed by Tasks 1–3 if verification exposes a concrete regression.

- [ ] **Step 1: Run all Node tests**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Run package verification**

Run: `npm run verify`

Expected: `RESULT=PASS`, with main package remaining below the existing 1.8 MiB budget.

- [ ] **Step 3: Check formatting and generated output**

Run: `git diff --check` and `npm run build:companion`

Expected: no whitespace errors and no uncommitted generated-runtime drift.

- [ ] **Step 4: Compile in WeChat Developer Tools**

Open the active worktree project with the WeChat CLI and compile the mini program. Confirm the companion page opens, direct interactions show a reply with no selected feeling, and a reload continues from the next phrase.

- [ ] **Step 5: Commit only verified implementation changes**

```bash
git status --short
git log -3 --oneline
```

Expected: the three implementation commits are present; do not stage unrelated pre-existing worktree changes.
