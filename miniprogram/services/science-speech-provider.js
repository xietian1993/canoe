const WARM_SPEECH_MESSAGE = '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试。'

function speechError(code) {
  return { ok: false, error: { code, message: WARM_SPEECH_MESSAGE } }
}

function createScienceSpeechProvider(options = {}) {
  const plugin = options.plugin
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : 10000
  const setTimer = options.setTimer || setTimeout
  const clearTimer = options.clearTimer || clearTimeout

  return {
    synthesize(text) {
      if (typeof text !== 'string' || !text.trim()) return Promise.resolve(speechError('INVALID_SPEECH_TEXT'))
      if (Array.from(text).length > 50) return Promise.resolve(speechError('SPEECH_TEXT_TOO_LONG'))
      if (!plugin || typeof plugin.textToSpeech !== 'function') return Promise.resolve(speechError('SPEECH_UNAVAILABLE'))

      return new Promise((resolve) => {
        let settled = false
        let timerId
        const finish = (result) => {
          if (settled) return
          settled = true
          clearTimer(timerId)
          resolve(result)
        }
        timerId = setTimer(() => finish(speechError('SPEECH_TIMEOUT')), timeoutMs)
        try {
          plugin.textToSpeech({
            lang: 'zh_CN',
            tts: true,
            content: text,
            success(response) {
              const src = response && (response.filename || response.src)
              if (typeof src !== 'string' || !/^(?:https:\/\/|wxfile:\/\/)/.test(src)) {
                finish(speechError('SPEECH_REQUEST_FAILED'))
                return
              }
              finish({ ok: true, data: { src } })
            },
            fail() { finish(speechError('SPEECH_REQUEST_FAILED')) }
          })
        } catch (error) {
          finish(speechError('SPEECH_REQUEST_FAILED'))
        }
      })
    }
  }
}

module.exports = { WARM_SPEECH_MESSAGE, createScienceSpeechProvider }
