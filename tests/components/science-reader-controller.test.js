const test = require('node:test')
const assert = require('node:assert/strict')
const { createScienceReaderController } = require('../../miniprogram/components/science-reader/science-reader-controller')

function createAudio() {
  const handlers = {}
  return {
    src: '', playbackRate: 1, playCalls: 0, pauseCalls: 0, stopCalls: 0, destroyCalls: 0,
    onEnded(fn) { handlers.ended = fn },
    onError(fn) { handlers.error = fn },
    play() { this.playCalls += 1 },
    pause() { this.pauseCalls += 1 },
    stop() { this.stopCalls += 1 },
    destroy() { this.destroyCalls += 1 },
    emitEnded() { handlers.ended() }
  }
}

test('plays sequentially, pauses on hide and releases audio on destroy', async () => {
  const audio = createAudio()
  const speechCalls = []
  const states = []
  const controller = createScienceReaderController({
    speechProvider: { synthesize: async (text) => { speechCalls.push(text); return { ok: true, data: { src: `wxfile://${text}` } } } },
    createAudioContext: () => audio
  })
  controller.subscribe((state) => states.push(state))
  controller.load({ segments: [{ segmentId: 'one', text: '第一段' }, { segmentId: 'two', text: '第二段' }] })
  await controller.play()
  assert.equal(states.at(-1).status, 'playing')
  audio.emitEnded()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(speechCalls.includes('第二段'), true)
  controller.onHide()
  assert.equal(states.at(-1).status, 'paused')
  controller.destroy()
  assert.equal(audio.destroyCalls, 1)
})

test('supports explicit navigation, stop and supported playback rates', async () => {
  const audio = createAudio()
  const controller = createScienceReaderController({
    speechProvider: { synthesize: async (text) => ({ ok: true, data: { src: `wxfile://${text}` } }) },
    createAudioContext: () => audio
  })
  controller.load({ segments: [{ segmentId: 'one', text: '第一段' }, { segmentId: 'two', text: '第二段' }] })
  await controller.next()
  assert.equal(controller.getState().currentIndex, 1)
  await controller.previous()
  assert.equal(controller.getState().currentIndex, 0)
  assert.equal(controller.setRate(1.2), true)
  assert.equal(controller.setRate(2), false)
  controller.stop()
  assert.equal(controller.getState().currentIndex, 0)
  assert.equal(controller.getState().status, 'idle')
})

test('manual navigation stops current audio and ignores its stale ended event', async () => {
  const audio = createAudio()
  let resolveSecond
  const speechCalls = []
  const controller = createScienceReaderController({
    speechProvider: {
      synthesize: async (text) => {
        speechCalls.push(text)
        if (text === '第二段') return new Promise((resolve) => { resolveSecond = resolve })
        return { ok: true, data: { src: `wxfile://${text}` } }
      }
    },
    createAudioContext: () => audio
  })
  controller.load({ segments: [
    { segmentId: 'one', text: '第一段' },
    { segmentId: 'two', text: '第二段' },
    { segmentId: 'three', text: '第三段' }
  ] })
  await controller.play()

  const navigating = controller.next()
  assert.equal(audio.stopCalls, 1)
  audio.emitEnded()
  resolveSecond({ ok: true, data: { src: 'wxfile://second' } })
  await navigating

  assert.equal(controller.getState().currentIndex, 1)
  assert.deepEqual(speechCalls, ['第一段', '第二段'])
})
