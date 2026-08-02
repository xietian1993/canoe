const test = require('node:test')
const assert = require('node:assert/strict')
const { createScienceSpeechProvider } = require('../../miniprogram/services/science-speech-provider')

test('synthesizes a valid short segment with the official plugin adapter', async () => {
  const calls = []
  const provider = createScienceSpeechProvider({
    plugin: { textToSpeech(options) { calls.push(options); options.success({ filename: 'https://tmp.example/audio.mp3' }) } }
  })
  assert.deepEqual(await provider.synthesize('可以慢慢听'), { ok: true, data: { src: 'https://tmp.example/audio.mp3' } })
  assert.equal(calls[0].lang, 'zh_CN')
  assert.equal(calls[0].tts, true)
})

test('rejects invalid text and unavailable plugins without making requests', async () => {
  const unavailable = createScienceSpeechProvider({ plugin: null })
  assert.equal((await unavailable.synthesize('可以听')).error.code, 'SPEECH_UNAVAILABLE')
  const provider = createScienceSpeechProvider({ plugin: { textToSpeech() { throw new Error('should not run') } } })
  assert.equal((await provider.synthesize('')).error.code, 'INVALID_SPEECH_TEXT')
  assert.equal((await provider.synthesize('超'.repeat(51))).error.code, 'SPEECH_TEXT_TOO_LONG')
})

test('normalizes thrown, callback and invalid source failures', async () => {
  const thrown = createScienceSpeechProvider({ plugin: { textToSpeech() { throw new Error('secret raw error') } } })
  const callback = createScienceSpeechProvider({ plugin: { textToSpeech(options) { options.fail({ errMsg: 'raw failure' }) } } })
  const invalidSource = createScienceSpeechProvider({ plugin: { textToSpeech(options) { options.success({ filename: 'http://unsafe.example/a.mp3' }) } } })
  for (const result of [await thrown.synthesize('文字'), await callback.synthesize('文字'), await invalidSource.synthesize('文字')]) {
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'SPEECH_REQUEST_FAILED')
    assert.doesNotMatch(result.error.message, /secret|raw|unsafe/)
  }
})

test('returns a warm timeout error using an injected timer', async () => {
  let timerCallback
  let cleared = false
  const provider = createScienceSpeechProvider({
    plugin: { textToSpeech() {} },
    timeoutMs: 10,
    setTimer(callback) { timerCallback = callback; return 7 },
    clearTimer(id) { if (id === 7) cleared = true }
  })
  const pending = provider.synthesize('慢慢听')
  timerCallback()
  const result = await pending
  assert.equal(result.error.code, 'SPEECH_TIMEOUT')
  assert.equal(cleared, true)
})

test('accepts wxfile output returned by the plugin', async () => {
  const provider = createScienceSpeechProvider({ plugin: { textToSpeech(options) { options.success({ filename: 'wxfile://tmp/audio.mp3' }) } } })
  assert.equal((await provider.synthesize('慢慢听')).ok, true)
})
