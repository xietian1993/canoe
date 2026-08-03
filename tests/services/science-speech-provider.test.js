const test = require('node:test')
const assert = require('node:assert/strict')
const { createScienceSpeechProvider } = require('../../miniprogram/services/science-speech-provider')

test('synthesizes one validated public text segment', async () => {
  let request
  const provider = createScienceSpeechProvider({
    plugin: { textToSpeech: (options) => { request = options; options.success({ filename: `wxfile://${options.content}.mp3` }) } }
  })
  assert.deepEqual(await provider.synthesize('可以慢慢听'), { ok: true, data: { src: 'wxfile://可以慢慢听.mp3' } })
  assert.equal(request.content, '可以慢慢听')
  assert.equal(request.tts, true)
  assert.equal(request.lang, 'zh_CN')
})

test('rejects invalid text and normalizes unavailable or failed plugin calls', async () => {
  const unavailable = createScienceSpeechProvider({ plugin: null })
  assert.equal((await unavailable.synthesize('可以慢慢听')).error.code, 'SPEECH_UNAVAILABLE')
  assert.equal((await unavailable.synthesize('')).error.code, 'INVALID_SPEECH_TEXT')
  assert.equal((await unavailable.synthesize('超'.repeat(51))).error.code, 'SPEECH_TEXT_TOO_LONG')

  const failed = createScienceSpeechProvider({ plugin: { textToSpeech: ({ fail }) => fail(new Error('network')) } })
  assert.equal((await failed.synthesize('可以慢慢听')).error.code, 'SPEECH_REQUEST_FAILED')
})

test('rejects unsafe audio locations returned by the plugin', async () => {
  const provider = createScienceSpeechProvider({
    plugin: { textToSpeech: ({ success }) => success({ filename: 'http://example.com/audio.mp3' }) }
  })
  assert.equal((await provider.synthesize('可以慢慢听')).error.code, 'SPEECH_REQUEST_FAILED')
})
