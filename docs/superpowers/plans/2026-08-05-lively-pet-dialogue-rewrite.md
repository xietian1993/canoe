# Lively Pet Dialogue Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace stitched pet messages with complete, lively, safe dialogue that feels like a small electronic pet responding to the user's actual action.

**Architecture:** Keep the existing page contracts, reply-history storage, context allowlists, and animation state machines. Replace the text payloads with authored complete-reply entries, then change both selectors to choose exactly one compatible entry so no independently authored phrases are concatenated at render time.

**Tech Stack:** Node.js CommonJS modules, Node test runner, WeChat Mini Program WXML/WXSS, OpenSpec, WeChat Developer Tools CLI.

## Global Constraints

- Preserve the public selector return shape `{ replyId, text }` and keep reply IDs eligible again exactly seven days after display.
- Select only from the existing privacy-safe context fields; notes, labels, test results, drugs, doses, contact data, and plan titles MUST never affect or appear in responses.
- Do not create free AI chat, cloud generation, diagnosis, treatment advice, efficacy claims, treatment pressure, shame, or competitive framing.
- The `quiet` intent and long-press interaction MUST not request a reply or show a celebration.
- Record-completion copy may celebrate saving a record only; it MUST not celebrate disease outcomes or treatment compliance.
- Use `apply_patch` for every file change; run tests before implementation and after each code task.

---

### Task 1: Establish complete-reply regression tests

**Files:**
- Modify: `tests/domain/pet-companion.test.js:211-302`
- Modify: `tests/domain/pet-interaction.test.js:215-285`
- Modify: `tests/content/pet-interaction-content.test.js`
- Modify: `tests/content/pet-negative-encouragement-content.test.js`
- Test: `tests/domain/pet-companion.test.js`
- Test: `tests/domain/pet-interaction.test.js`
- Test: `tests/content/pet-interaction-content.test.js`
- Test: `tests/content/pet-negative-encouragement-content.test.js`

**Interfaces:**
- Consumes: `PET_REPLY_FRAGMENTS`, `PET_INTERACTION_FRAGMENTS`, `PET_NEGATIVE_ENCOURAGEMENTS`, `selectPetReply`, `selectPetInteractionReply`.
- Produces: Tests requiring one full authored reply per selector result and six candidates per direct interaction/negative-feeling context.

- [ ] **Step 1: Write the failing main-reply assertions**

```js
assert.equal(result.data.fragmentIds.length, 1)
assert.match(result.data.text, /^阿福，[^。！？]{6,88}[。！？]$/)
assert.doesNotMatch(result.data.text, /慢慢来|自己的节奏|这一小步/)
```

- [ ] **Step 2: Write the failing interaction and encouragement assertions**

```js
assert.equal(PET_INTERACTION_FRAGMENTS.length, 80)
assert.equal(PET_INTERACTION_FRAGMENTS.filter((item) => item.contextId === 'tap-head').length, 8)
assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.filter((item) => item.feelingIds.includes('sad')).length, 6)
assert.match(selectPetInteractionReply(headTapContext(), { entries: [], now: NOW }).data.text, /^阿福，/)
```

- [ ] **Step 3: Run the focused tests to verify failure**

Run: `node --test tests/domain/pet-companion.test.js tests/domain/pet-interaction.test.js tests/content/pet-interaction-content.test.js tests/content/pet-negative-encouragement-content.test.js`

Expected: FAIL because current selectors concatenate two fragments and current candidate counts are below the new coverage floor.

- [ ] **Step 4: Keep test assertions about observable output only**

Check that no new test searches source text or asserts a private implementation helper. Each test must call a public selector or inspect exported immutable content.

- [ ] **Step 5: Commit the test-only red state only if the working policy requires an intermediate checkpoint**

Do not commit a failing test by itself in this shared feature branch; continue directly to the smallest passing implementation.

### Task 2: Choose one complete reply in the main companion selector

**Files:**
- Modify: `miniprogram/domain/pet-companion.js:218-258`
- Modify: `miniprogram/content/pet-reply-content.js`
- Test: `tests/domain/pet-companion.test.js`

**Interfaces:**
- Consumes: `normalizeReplyContext(context)`, `recentReplyIds(entries, now)`, complete entries `{ id, scope, contextId, text }`.
- Produces: `selectPetReply(context, history)` returns `data = { replyId, fragmentIds: [id], text: '<nickname>，<complete text>' }` or the existing safe failure result.

- [ ] **Step 1: Write the failing one-entry selector assertion**

```js
const result = selectPetReply(todayContext, { entries: [], now: NOW })
assert.deepEqual(result.data.fragmentIds.length, 1)
assert.doesNotMatch(result.data.text, /。.*。.*。/)
```

- [ ] **Step 2: Run the one-entry test to verify failure**

Run: `node --test tests/domain/pet-companion.test.js`

Expected: FAIL because non-quiet replies currently contain two fragment IDs.

- [ ] **Step 3: Select the first unseen complete candidate**

```js
const replies = ordered.slice(0, Math.min(40, ordered.length)).map((item) => ({
  replyId: `r${fragmentCodes.get(item.id)}`,
  fragmentIds: [item.id],
  text: `${normalized.nickname}，${item.text}`
}))
const selected = replies.find((reply) => !seen.has(reply.replyId))
```

Keep existing context matching, deterministic ordering, seven-day history lookup, and failure path unchanged.

- [ ] **Step 4: Replace the 200 main entries with complete authored replies**

Keep the current scope/context structure and exact count of 200. Each text is one complete sentence that can stand after the nickname; provide seven distinct candidates for each intent, stage, event, and task context, four for each feeling/time context, and twenty general fallbacks.

- [ ] **Step 5: Run main-reply tests to verify green**

Run: `node --test tests/domain/pet-companion.test.js`

Expected: PASS, including seven-day non-repetition, task safety, and private-field exclusion tests.

### Task 3: Choose one complete reply in direct pet interactions

**Files:**
- Modify: `miniprogram/domain/pet-interaction.js:232-266`
- Modify: `miniprogram/content/pet-interaction-content.js`
- Test: `tests/domain/pet-interaction.test.js`
- Test: `tests/content/pet-interaction-content.test.js`

**Interfaces:**
- Consumes: `normalizePetInteractionContext`, `isCompatibleInteractionFragment`, `collectRecentReplyIds`.
- Produces: `selectPetInteractionReply(context, history)` with one `fragmentId`, a direct response, unchanged ID format, and no private values.

- [ ] **Step 1: Write the failing direct-interaction assertion**

```js
const reply = selectPetInteractionReply(headTapContext(), { entries: [], now: NOW })
assert.deepEqual(reply.data.fragmentIds.length, 1)
assert.match(reply.data.text, /^阿福，.*[。！？]$/)
```

- [ ] **Step 2: Run the direct-interaction test to verify failure**

Run: `node --test tests/domain/pet-interaction.test.js tests/content/pet-interaction-content.test.js`

Expected: FAIL because the selector currently joins two snippets for non-long-press actions.

- [ ] **Step 3: Map one selected entry into the existing response contract**

```js
const replies = ordered.map((item) => ({
  replyId: `pi-${stableHash(seed).toString(36)}-${fragmentCodes.get(item.id)}`,
  fragmentIds: [item.id],
  text: `${nickname}，${item.text}`
}))
```

- [ ] **Step 4: Rewrite direct interaction entries as complete desk-pet responses**

Provide exactly 80 entries: eight entries for each of `tap-head`, `tap-body`, `tap-scarf`, `long-press`, and `stroke`; six entries for each unlocked item; one complete entry per journey stage; and eight calm fallbacks. Long-press entries must not request action.

- [ ] **Step 5: Run direct-interaction tests to verify green**

Run: `node --test tests/domain/pet-interaction.test.js tests/content/pet-interaction-content.test.js`

Expected: PASS for context normalization, seven-day de-duplication, exhaustion safety, and privacy exclusion.

### Task 4: Enrich feeling encouragement without turning it into pressure

**Files:**
- Modify: `miniprogram/content/pet-negative-encouragement-content.js`
- Modify: `tests/content/pet-negative-encouragement-content.test.js`
- Modify: `tests/domain/pet-feeling-presentation.test.js:188-236`
- Test: `tests/content/pet-negative-encouragement-content.test.js`
- Test: `tests/domain/pet-feeling-presentation.test.js`

**Interfaces:**
- Consumes: existing `selectNegativeEncouragementReply` and `PET_NEGATIVE_ENCOURAGEMENTS` shape `{ id, feelingIds, text }`.
- Produces: Twelve full replies: six candidates each for `afraid`/`sad` and `tired`/`quiet`, still selected via the same four-field allowlist.

- [ ] **Step 1: Write the failing six-candidate assertions**

```js
for (const feelingId of ['afraid', 'sad', 'tired', 'quiet']) {
  assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.filter((item) => item.feelingIds.includes(feelingId)).length, 6)
}
```

- [ ] **Step 2: Run feeling-content tests to verify failure**

Run: `node --test tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js`

Expected: FAIL because each feeling currently has four shared candidates.

- [ ] **Step 3: Add twelve reviewed lines**

Write six tender lines for afraid/sad and six quiet lines for tired/quiet. Each line names a nearby, observable desk-pet action or gives permission to pause; none requests optimism, treatment completion, or disclosure.

- [ ] **Step 4: Extend exhaustion coverage from four to six responses**

```js
for (let index = 0; index < 6; index += 1) {
  const reply = selectNegativeEncouragementReply(context, { entries, now: NOW })
  assert.equal(reply.ok, true)
  entries.push({ replyId: reply.data.replyId, shownAt: NOW })
}
```

- [ ] **Step 5: Run feeling tests to verify green**

Run: `node --test tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js`

Expected: PASS for six-hour cooldown, seven-day de-duplication, privacy allowlist, and safe exhaustion.

### Task 5: Complete release validation and handoff

**Files:**
- Modify: `openspec/changes/rewrite-pet-dialogue-content/tasks.md`
- Test: full repository suite

**Interfaces:**
- Consumes: completed content libraries and selector regressions.
- Produces: complete OpenSpec task list and one scoped feature commit.

- [ ] **Step 1: Run focused content and selector tests**

Run: `node --test tests/domain/pet-companion.test.js tests/domain/pet-interaction.test.js tests/content/pet-interaction-content.test.js tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js`

Expected: PASS with no prohibited medical or pressure language.

- [ ] **Step 2: Run repository verification**

Run: `npm test && npm run verify && openspec validate rewrite-pet-dialogue-content --strict && git diff --check`

Expected: all Node tests pass, package verification reports `RESULT=PASS`, OpenSpec validates, and no whitespace error is reported.

- [ ] **Step 3: Compile in WeChat Developer Tools**

Run: `/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project '/Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix' --lang zh`

Then verify the latest WeappLog contains an AppService compile restart and no JavaScript `SyntaxError`, `ReferenceError`, or `TypeError` after the new content files are loaded. Check standard and large text through the existing global font-size regression suite.

- [ ] **Step 4: Mark OpenSpec work complete and commit**

```bash
git add miniprogram/content/pet-reply-content.js miniprogram/content/pet-interaction-content.js \
  miniprogram/content/pet-negative-encouragement-content.js miniprogram/domain/pet-companion.js \
  miniprogram/domain/pet-interaction.js tests/domain/pet-companion.test.js \
  tests/domain/pet-interaction.test.js tests/content/pet-interaction-content.test.js \
  tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js \
  openspec/changes/rewrite-pet-dialogue-content/tasks.md docs/superpowers/plans/2026-08-05-lively-pet-dialogue-rewrite.md
git commit -m "content: make pet dialogue lively and natural"
```

- [ ] **Step 5: Present integration options after a fresh full test run**

Use `superpowers:finishing-a-development-branch`; do not merge or push without the user's chosen integration action.
