const WARM_ERROR = '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试'

function createScienceReaderController({ speechProvider, createAudioContext }) {
  let segments = []
  let audio = null
  let listener = () => {}
  let requestToken = 0
  let state = { status: 'idle', currentIndex: 0, total: 0, playbackRate: 1, message: '' }

  const publish = (patch) => {
    state = { ...state, ...patch }
    listener({ ...state })
  }
  const ensureAudio = () => {
    if (audio) return audio
    audio = createAudioContext()
    audio.onEnded(() => {
      if (state.status !== 'playing') return
      if (state.currentIndex >= segments.length - 1) publish({ status: 'ended' })
      else { state.currentIndex += 1; playCurrent() }
    })
    audio.onError(() => publish({ status: 'error', message: WARM_ERROR }))
    return audio
  }
  const playCurrent = async () => {
    if (!segments.length) return false
    const token = ++requestToken
    publish({ status: 'loading', message: '' })
    const result = await speechProvider.synthesize(segments[state.currentIndex].text)
    if (token !== requestToken) return false
    if (!result || !result.ok) { publish({ status: 'error', message: WARM_ERROR }); return false }
    try {
      const context = ensureAudio()
      context.src = result.data.src
      context.playbackRate = state.playbackRate
      context.play()
      publish({ status: 'playing' })
      return true
    } catch (error) {
      publish({ status: 'error', message: WARM_ERROR })
      return false
    }
  }
  const interruptAudio = () => {
    requestToken += 1
    if (audio) audio.stop()
  }

  return {
    subscribe(nextListener) { listener = typeof nextListener === 'function' ? nextListener : () => {}; listener({ ...state }) },
    getState() { return { ...state } },
    load(plan) { requestToken += 1; segments = plan && Array.isArray(plan.segments) ? plan.segments.slice() : []; publish({ status: 'idle', currentIndex: 0, total: segments.length, message: '' }) },
    play() { return playCurrent() },
    pause() { requestToken += 1; if (audio && state.status === 'playing') audio.pause(); if (state.status === 'playing' || state.status === 'loading') publish({ status: 'paused' }) },
    async previous() { interruptAudio(); state.currentIndex = Math.max(0, state.currentIndex - 1); return playCurrent() },
    async next() { interruptAudio(); state.currentIndex = Math.min(Math.max(segments.length - 1, 0), state.currentIndex + 1); return playCurrent() },
    stop() { requestToken += 1; if (audio) audio.stop(); publish({ status: 'idle', currentIndex: 0, message: '' }) },
    setRate(rate) { if (![0.8, 1, 1.2].includes(rate)) return false; publish({ playbackRate: rate }); if (audio) audio.playbackRate = rate; return true },
    onHide() { this.pause() },
    destroy() { requestToken += 1; if (audio) { audio.stop(); audio.destroy(); audio = null } }
  }
}

module.exports = { WARM_ERROR, createScienceReaderController }
