# Science Article Listening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add user-initiated foreground text-to-speech playback to every published science article without changing visible medical content or sending user health data.

**Architecture:** A pure reading-plan builder converts public article fields into <=50-character speech segments with reviewed pronunciation overrides. A provider isolates the official WechatSI plugin, while a component controller owns sequential audio playback, one-segment prefetch, lifecycle pause/cleanup, and recoverable errors; the shared article view renders controls.

**Tech Stack:** WeChat Mini Program official WechatSI plugin, `wx.createInnerAudioContext`, JavaScript/WXML/WXSS, Node.js `node:test`.

## Global Constraints

- Playback starts only after the user taps “听这篇科普”.
- Every submitted text segment is non-empty and no longer than 50 characters.
- Do not read source URLs, internal IDs, or repeated full source lists.
- Pause on page/app hide; do not auto-resume; destroy audio on unload.
- Do not store audio URLs, package MP3 files, request a microphone, or submit user health data.
- A speech failure must never hide or block article text.
- Preserve visible wording; pronunciation overrides affect speech requests only.
- Administrator plugin configuration is a release dependency, not a reason to hard-code secrets.

---

### Task 1: Pure article-to-speech reading plans

**Files:**
- Create: `miniprogram/services/science-reading-service.js`
- Create: `miniprogram/content/science/science-speech-overrides.js`
- Create: `tests/services/science-reading-service.test.js`

**Interfaces:**
- Consumes: a published article and full disclaimer.
- Produces: `buildScienceReadingPlan(article, options) -> {articleId, segments}` where each segment is `{segmentId, text, kind}`; `applySpeechOverrides(text, articleId)`.

- [ ] **Step 1: Write failing segmentation and exclusion tests**

```js
const plan = buildScienceReadingPlan(article, { disclaimer: FULL_DISCLAIMER })
assert.ok(plan.segments.length > 0)
assert.ok(plan.segments.every((segment) => Array.from(segment.text).length <= 50))
assert.equal(plan.segments.some((segment) => /https?:\/\//.test(segment.text)), false)
assert.match(plan.segments.map((segment) => segment.text).join(''), /不能替代医生/)
assert.match(applySpeechOverrides('HER2、Ki-67、CDK4\/6、BRCA1\/2', article.articleId), /H E R 二/)
```

Add cases for a >100-character sentence, punctuation-only values, numeric ranges, stable segment IDs, and original article immutability.

- [ ] **Step 2: Run the service test and verify RED**

Run: `node --test tests/services/science-reading-service.test.js`

Expected: FAIL because the service does not exist.

- [ ] **Step 3: Implement semantic splitting and reviewed override maps**

Build speech source in this order: title, description, summary, section headings/paragraphs, care-team questions, concise disclaimer. Split at `。！？；` first, then `，、：`, then Unicode character boundaries. Keep an abbreviation token intact when it exists in the override map. Use a stable segment ID such as `speech_<articleId>_<index>_<fnvHash>`.

Define the hash in this service rather than importing storage/domain code:

```js
function stableTextHash(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}
```

- [ ] **Step 4: Run the service test and verify GREEN**

Run: `node --test tests/services/science-reading-service.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the pure reading plan**

```bash
git add miniprogram/services/science-reading-service.js miniprogram/content/science/science-speech-overrides.js tests/services/science-reading-service.test.js
git commit -m "feat: build science article speech plans"
```

### Task 2: Official plugin speech provider

**Files:**
- Create: `miniprogram/services/science-speech-provider.js`
- Create: `tests/services/science-speech-provider.test.js`

**Interfaces:**
- Consumes: injected plugin exposing `textToSpeech({lang,tts,success,fail})`.
- Produces: `createScienceSpeechProvider({plugin})` with `synthesize(text) -> Promise<{ok:true,data:{src}}|{ok:false,error}>`.

- [ ] **Step 1: Add failing provider tests**

```js
const provider = createScienceSpeechProvider({ plugin: fakePlugin })
assert.deepEqual(await provider.synthesize('可以慢慢听'), { ok: true, data: { src: 'https://tmp.example/audio.mp3' } })
assert.equal((await provider.synthesize('')).error.code, 'INVALID_SPEECH_TEXT')
assert.equal((await provider.synthesize('超'.repeat(51))).error.code, 'SPEECH_TEXT_TOO_LONG')
```

Cover unavailable plugin, thrown calls, failed callbacks, non-HTTPS/non-`wxfile` output, and a 10-second timeout using an injected timer.

- [ ] **Step 2: Run provider tests and verify RED**

Run: `node --test tests/services/science-speech-provider.test.js`

Expected: FAIL because the provider does not exist.

- [ ] **Step 3: Implement a defensive plugin adapter**

Never expose raw plugin errors to UI. Return codes `SPEECH_UNAVAILABLE`, `SPEECH_REQUEST_FAILED`, and `SPEECH_TIMEOUT` with the shared warm message. Do not cache the returned URL outside the active controller.

- [ ] **Step 4: Run provider tests and verify GREEN**

Run: `node --test tests/services/science-speech-provider.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the provider**

```bash
git add miniprogram/services/science-speech-provider.js tests/services/science-speech-provider.test.js
git commit -m "feat: wrap official science speech plugin"
```

### Task 3: Sequential foreground playback controller

**Files:**
- Create: `miniprogram/components/science-reader/science-reader-controller.js`
- Create: `tests/components/science-reader-controller.test.js`

**Interfaces:**
- Consumes: a reading plan, speech provider, and `createAudioContext()` returning an InnerAudioContext-compatible object.
- Produces: `createScienceReaderController(deps)` with `load(plan)`, `play()`, `pause()`, `previous()`, `next()`, `stop()`, `setRate(rate)`, `onHide()`, `destroy()`, and `subscribe(listener)`.

- [ ] **Step 1: Add failing state-machine tests**

```js
controller.load(plan)
await controller.play()
assert.equal(states.at(-1).status, 'playing')
fakeAudio.emitEnded()
assert.equal(speechCalls[1], plan.segments[1].text)
controller.onHide()
assert.equal(states.at(-1).status, 'paused')
controller.destroy()
assert.equal(fakeAudio.destroyCalls, 1)
```

Cover one-segment prefetch, no auto-resume, previous/next bounds, retrying the current failed segment, supported rates `0.8`, `1`, `1.2`, and a consecutive-failure cutoff of 3.

- [ ] **Step 2: Run controller tests and verify RED**

Run: `node --test tests/components/science-reader-controller.test.js`

Expected: FAIL because the controller does not exist.

- [ ] **Step 3: Implement the state machine**

Public snapshots use:

```js
{
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error',
  currentIndex: 0,
  total: 18,
  playbackRate: 1,
  message: ''
}
```

Use one active audio context. Prefetch only the next segment URL in memory. Ignore stale async results with a monotonically increasing request token. `onHide` calls pause and leaves the index unchanged; `destroy` invalidates tokens and releases audio.

- [ ] **Step 4: Run controller tests and verify GREEN**

Run: `node --test tests/components/science-reader-controller.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the controller**

```bash
git add miniprogram/components/science-reader/science-reader-controller.js tests/components/science-reader-controller.test.js
git commit -m "feat: control foreground science playback"
```

### Task 4: Reader component and article-view integration

**Files:**
- Create: `miniprogram/components/science-reader/science-reader.js`
- Create: `miniprogram/components/science-reader/science-reader.json`
- Create: `miniprogram/components/science-reader/science-reader.wxml`
- Create: `miniprogram/components/science-reader/science-reader.wxss`
- Modify: `miniprogram/components/science-article-view/science-article-view.json`
- Modify: `miniprogram/components/science-article-view/science-article-view.wxml`
- Modify: `tests/pages/science-article-page.test.js`
- Create: `tests/static/science-reader-component.test.js`

**Interfaces:**
- Consumes: article property and reading/controller services.
- Produces: `<science-reader article="{{article}}" disclaimer="{{disclaimer}}" />` with handlers for play/pause, stop, previous/next, rate, retry, hide, and unload.

- [ ] **Step 1: Add failing component-structure and lifecycle tests**

Assert a text-labelled “听这篇科普” button, `第 {{currentNumber}} / {{total}} 段`, three rate buttons, warm error copy, `pageLifetimes.hide`, and `detached` cleanup. Assert no `background-audio-manager`, microphone, or recorder API appears.

- [ ] **Step 2: Run component tests and verify RED**

Run: `node --test tests/static/science-reader-component.test.js tests/pages/science-article-page.test.js`

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement accessible controls and lifecycle delegation**

Create the controller only after the first user play tap. Resolve the plugin lazily with `requirePlugin('WechatSI')` inside a guarded dependency factory. If plugin/audio is unavailable, retain article text and show “现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试”。

- [ ] **Step 4: Run component tests and verify GREEN**

Run: `node --test tests/static/science-reader-component.test.js tests/pages/science-article-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the UI integration**

```bash
git add miniprogram/components/science-reader miniprogram/components/science-article-view tests/static/science-reader-component.test.js tests/pages/science-article-page.test.js
git commit -m "feat: add article listening controls"
```

### Task 5: Plugin configuration and privacy boundaries

**Files:**
- Modify: `miniprogram/app.json`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `tests/static/project-structure.test.js`
- Modify: `tests/pages/privacy-page.test.js`
- Create: `docs/release/wechat-si-plugin-checklist.md`

**Interfaces:**
- Consumes: official plugin app ID `wx069ba97219f66d99` and production mini-program AppID configuration.
- Produces: `app.json.plugins.WechatSI`, privacy copy limited to published public article text, and an administrator checklist.

- [ ] **Step 1: Add failing static and privacy tests**

```js
assert.deepEqual(app.plugins.WechatSI, { version: '0.3.5', provider: 'wx069ba97219f66d99' })
assert.match(privacyWxml, /朗读.*公开科普文章/)
assert.doesNotMatch(privacyWxml, /上传.*治疗记录.*朗读/)
```

Before implementation, verify the current approved official plugin version in WeChat Developer Tools; if the console exposes a newer approved version, use that exact version in both app.json and this test instead of guessing.

- [ ] **Step 2: Run static/privacy tests and verify RED**

Run: `node --test tests/static/project-structure.test.js tests/pages/privacy-page.test.js`

Expected: FAIL because no plugin or disclosure exists.

- [ ] **Step 3: Add plugin config, disclosure, and release checklist**

Checklist must include: public-platform plugin application accepted, production AppID selected, no AppSecret in client code, real-device iOS/Android synthesis, quota/error check, privacy-guide consistency, and fallback verified with network disabled.

- [ ] **Step 4: Run complete automated verification**

Run: `npm test && npm run verify`

Expected: all tests pass and verification exits 0.

- [ ] **Step 5: Commit configuration and release documentation**

```bash
git diff --check
git add miniprogram/app.json miniprogram/pages/privacy/privacy.wxml tests/static/project-structure.test.js tests/pages/privacy-page.test.js docs/release/wechat-si-plugin-checklist.md
git commit -m "chore: configure science article speech"
```

### Task 6: Real-device acceptance

**Files:**
- Modify: `docs/release/wechat-si-plugin-checklist.md`

**Interfaces:**
- Consumes: a developer build with the official plugin approved for the production AppID.
- Produces: dated acceptance evidence for iOS and Android.

- [ ] **Step 1: Test normal foreground playback on iOS and Android**

For one short and one long article per stage, verify start, pause, continue, stop, previous, next, progress, and supported speed controls. Record device model, OS, WeChat version, article IDs, and outcome.

- [ ] **Step 2: Test lifecycle and failure behavior**

Verify app switch and lock-screen pause without auto-resume; navigate away and confirm audio stops; disable network and confirm readable text plus warm retry message; simulate plugin unavailable in Developer Tools and confirm no blank page.

- [ ] **Step 3: Listen-review medical abbreviations**

Check HER2, Ki-67, CDK4/6, BRCA1/2, MRI, CT, ER, and PR in representative articles. Add only reviewed override corrections, rerun `tests/services/science-reading-service.test.js`, and repeat listening.

- [ ] **Step 4: Run final verification and record completion**

Run: `npm test && npm run verify`

Expected: PASS. Mark every checklist row with date and result; do not mark devices that were not tested.

- [ ] **Step 5: Commit acceptance evidence**

```bash
git add docs/release/wechat-si-plugin-checklist.md miniprogram/content/science/science-speech-overrides.js tests/services/science-reading-service.test.js
git commit -m "test: record science listening acceptance"
```
