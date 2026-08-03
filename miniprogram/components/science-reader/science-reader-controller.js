const SUPPORTED_RATES = Object.freeze([0.8, 1, 1.2])
const MAX_CONSECUTIVE_FAILURES = 3

function createScienceReaderController(dependencies = {}) {
  const speechProvider = dependencies.speechProvider
  const createAudioContext = dependencies.createAudioContext
  if (!speechProvider || typeof speechProvider.synthesize !== 'function') throw new Error('science-reader-provider-required')
  if (typeof createAudioContext !== 'function') throw new Error('science-reader-audio-required')

  const audio = createAudioContext()
  const listeners = new Set()
  const sources = new Map()
  const pendingSources = new Map()
  let plan = { articleId: '', segments: [] }
  let state = { status: 'idle', currentIndex: 0, total: 0, playbackRate: 1, message: '' }
  let requestToken = 0
  let consecutiveFailures = 0
  let destroyed = false

  function snapshot() { return { ...state } }
  function emit(patch = {}) {
    state = { ...state, ...patch }
    const value = snapshot()
    for (const listener of listeners) listener(value)
  }
  function currentSegment() { return plan.segments[state.currentIndex] || null }
  function stopAudio() {
    try { if (audio && typeof audio.stop === 'function') audio.stop() } catch (error) {}
  }
  function pauseAudio() {
    try { if (audio && typeof audio.pause === 'function') audio.pause() } catch (error) {}
  }

  function synthesizeIndex(index) {
    const segment = plan.segments[index]
    if (!segment) return Promise.resolve({ ok: false, error: { code: 'NO_SEGMENT', message: '' } })
    if (sources.has(segment.segmentId)) return Promise.resolve({ ok: true, data: { src: sources.get(segment.segmentId) } })
    if (pendingSources.has(segment.segmentId)) return pendingSources.get(segment.segmentId)
    const pending = Promise.resolve(speechProvider.synthesize(segment.text)).then((result) => {
      pendingSources.delete(segment.segmentId)
      if (result && result.ok && result.data && result.data.src) sources.set(segment.segmentId, result.data.src)
      return result
    }, () => {
      pendingSources.delete(segment.segmentId)
      return { ok: false, error: { code: 'SPEECH_REQUEST_FAILED', message: '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试。' } }
    })
    pendingSources.set(segment.segmentId, pending)
    return pending
  }

  function prefetchNext() {
    const nextIndex = state.currentIndex + 1
    if (nextIndex < plan.segments.length) synthesizeIndex(nextIndex)
  }

  async function play() {
    if (destroyed || !currentSegment()) return false
    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) return false
    const token = ++requestToken
    emit({ status: 'loading', message: '' })
    const result = await synthesizeIndex(state.currentIndex)
    if (destroyed || token !== requestToken) return false
    if (!result || !result.ok) {
      consecutiveFailures += 1
      emit({ status: 'error', message: result && result.error && result.error.message ? result.error.message : '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试。' })
      return false
    }
    try {
      audio.src = result.data.src
      audio.playbackRate = state.playbackRate
      audio.play()
      consecutiveFailures = 0
      emit({ status: 'playing', message: '' })
      prefetchNext()
      return true
    } catch (error) {
      consecutiveFailures += 1
      emit({ status: 'error', message: '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试。' })
      return false
    }
  }

  function pause() {
    requestToken += 1
    pauseAudio()
    if (state.total > 0 && state.status !== 'ended') emit({ status: 'paused' })
    return true
  }

  function moveTo(index) {
    if (index < 0 || index >= plan.segments.length || index === state.currentIndex) return false
    requestToken += 1
    stopAudio()
    emit({ currentIndex: index, status: 'paused', message: '' })
    return true
  }

  function load(nextPlan) {
    requestToken += 1
    stopAudio()
    sources.clear()
    pendingSources.clear()
    consecutiveFailures = 0
    plan = nextPlan && Array.isArray(nextPlan.segments) ? nextPlan : { articleId: '', segments: [] }
    emit({ status: 'idle', currentIndex: 0, total: plan.segments.length, message: '' })
  }

  function stop() {
    requestToken += 1
    stopAudio()
    emit({ status: 'idle', currentIndex: 0, message: '' })
  }

  function setRate(rate) {
    if (!SUPPORTED_RATES.includes(rate)) return false
    audio.playbackRate = rate
    emit({ playbackRate: rate })
    return true
  }

  function handleEnded() {
    if (destroyed || state.status !== 'playing') return
    if (state.currentIndex >= plan.segments.length - 1) {
      emit({ status: 'ended' })
      return
    }
    emit({ currentIndex: state.currentIndex + 1, status: 'loading' })
    play()
  }

  function handleAudioError() {
    if (destroyed) return
    consecutiveFailures += 1
    emit({ status: 'error', message: '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试。' })
  }

  if (audio && typeof audio.onEnded === 'function') audio.onEnded(handleEnded)
  if (audio && typeof audio.onError === 'function') audio.onError(handleAudioError)

  return {
    load,
    play,
    pause,
    previous() { return moveTo(state.currentIndex - 1) },
    next() { return moveTo(state.currentIndex + 1) },
    stop,
    setRate,
    onHide() { if (state.status === 'playing' || state.status === 'loading') pause() },
    destroy() {
      if (destroyed) return
      destroyed = true
      requestToken += 1
      sources.clear()
      pendingSources.clear()
      stopAudio()
      try { if (audio && typeof audio.destroy === 'function') audio.destroy() } catch (error) {}
      listeners.clear()
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {}
      listeners.add(listener)
      listener(snapshot())
      return () => listeners.delete(listener)
    },
    getState: snapshot
  }
}

module.exports = { MAX_CONSECUTIVE_FAILURES, SUPPORTED_RATES, createScienceReaderController }
