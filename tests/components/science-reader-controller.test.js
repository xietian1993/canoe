const test = require('node:test')
const assert = require('node:assert/strict')
const { createScienceReaderController } = require('../../miniprogram/components/science-reader/science-reader-controller')

function makeAudio() {
  const handlers = {}
  return {
    src: '', playbackRate: 1, playCalls: 0, pauseCalls: 0, stopCalls: 0, destroyCalls: 0,
    onEnded(handler) { handlers.ended = handler },
    onError(handler) { handlers.error = handler },
    onPlay(handler) { handlers.play = handler },
    play() { this.playCalls += 1; if (handlers.play) handlers.play() },
    pause() { this.pauseCalls += 1 },
    stop() { this.stopCalls += 1 },
    destroy() { this.destroyCalls += 1 },
    emitEnded() { if (handlers.ended) handlers.ended() },
    emitError() { if (handlers.error) handlers.error() }
  }
}

const plan = {
  articleId: 'article',
  segments: [
    { segmentId: 'a', text: '第一段', kind: 'title' },
    { segmentId: 'b', text: '第二段', kind: 'paragraph' },
    { segmentId: 'c', text: '第三段', kind: 'paragraph' }
  ]
}

test('plays sequentially, prefetches one segment and ends cleanly', async () => {
  const audio = makeAudio()
  const calls = []
  const controller = createScienceReaderController({
    speechProvider: { async synthesize(text) { calls.push(text); return { ok: true, data: { src: `https://audio/${text}` } } } },
    createAudioContext: () => audio
  })
  const states = []
  controller.subscribe((state) => states.push(state))
  controller.load(plan)
  await controller.play()
  await Promise.resolve()
  assert.equal(states.at(-1).status, 'playing')
  assert.equal(audio.src, 'https://audio/第一段')
  assert.deepEqual(calls, ['第一段', '第二段'])

  audio.emitEnded()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(controller.getState().currentIndex, 1)
  assert.equal(audio.src, 'https://audio/第二段')
  audio.emitEnded()
  await new Promise((resolve) => setImmediate(resolve))
  audio.emitEnded()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(controller.getState().status, 'ended')
})

test('hide pauses without auto-resume and destroy releases audio', async () => {
  const audio = makeAudio()
  const controller = createScienceReaderController({
    speechProvider: { async synthesize() { return { ok: true, data: { src: 'wxfile://audio' } } } },
    createAudioContext: () => audio
  })
  controller.load(plan)
  await controller.play()
  controller.onHide()
  assert.equal(controller.getState().status, 'paused')
  assert.equal(audio.pauseCalls, 1)
  assert.equal(audio.playCalls, 1)
  controller.destroy()
  assert.equal(audio.destroyCalls, 1)
})

test('previous, next and supported playback rates stay within bounds', async () => {
  const audio = makeAudio()
  const controller = createScienceReaderController({
    speechProvider: { async synthesize(text) { return { ok: true, data: { src: `https://audio/${text}` } } } },
    createAudioContext: () => audio
  })
  controller.load(plan)
  assert.equal(controller.previous(), false)
  assert.equal(controller.next(), true)
  assert.equal(controller.getState().currentIndex, 1)
  assert.equal(controller.next(), true)
  assert.equal(controller.next(), false)
  assert.equal(controller.previous(), true)
  assert.equal(controller.setRate(1.2), true)
  assert.equal(audio.playbackRate, 1.2)
  assert.equal(controller.setRate(2), false)
  assert.equal(controller.getState().playbackRate, 1.2)
})

test('failed current segment can retry but stops after three consecutive failures', async () => {
  const audio = makeAudio()
  let calls = 0
  const controller = createScienceReaderController({
    speechProvider: { async synthesize() { calls += 1; return { ok: false, error: { code: 'SPEECH_REQUEST_FAILED', message: '温和提示' } } } },
    createAudioContext: () => audio
  })
  controller.load(plan)
  assert.equal(await controller.play(), false)
  assert.equal(await controller.play(), false)
  assert.equal(await controller.play(), false)
  assert.equal(await controller.play(), false)
  assert.equal(calls, 3)
  assert.equal(controller.getState().status, 'error')
  assert.equal(controller.getState().message, '温和提示')
})

test('a stale synthesis result cannot start after pausing', async () => {
  const audio = makeAudio()
  let resolveSpeech
  const controller = createScienceReaderController({
    speechProvider: { synthesize() { return new Promise((resolve) => { resolveSpeech = resolve }) } },
    createAudioContext: () => audio
  })
  controller.load(plan)
  const pending = controller.play()
  controller.pause()
  resolveSpeech({ ok: true, data: { src: 'https://audio/stale' } })
  assert.equal(await pending, false)
  assert.equal(audio.playCalls, 0)
  assert.equal(controller.getState().status, 'paused')
})
