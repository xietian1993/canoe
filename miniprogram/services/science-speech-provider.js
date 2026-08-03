const ERROR_MESSAGE = '现在暂时没能准备好朗读，文字内容仍可正常查看，请稍后再试'

function failure(code) {
  return { ok: false, error: { code, message: ERROR_MESSAGE } }
}

function createScienceSpeechProvider(options = {}) {
  const plugin = options.plugin
  const timeoutMs = options.timeoutMs || 10000
  const setTimer = options.setTimer || setTimeout
  const clearTimer = options.clearTimer || clearTimeout
  return {
    synthesize(text) {
      if (typeof text !== 'string' || !text.trim()) return Promise.resolve(failure('INVALID_SPEECH_TEXT'))
      if (Array.from(text).length > 50) return Promise.resolve(failure('SPEECH_TEXT_TOO_LONG'))
      if (!plugin || typeof plugin.textToSpeech !== 'function') return Promise.resolve(failure('SPEECH_UNAVAILABLE'))
      return new Promise((resolve) => {
        let settled = false
        const finish = (value) => {
          if (settled) return
          settled = true
          clearTimer(timer)
          resolve(value)
        }
        const timer = setTimer(() => finish(failure('SPEECH_TIMEOUT')), timeoutMs)
        try {
          plugin.textToSpeech({
            lang: 'zh_CN',
            tts: true,
            content: text,
            success: (result) => {
              const src = result && (result.filename || result.src)
              finish(typeof src === 'string' && /^(https:\/\/|wxfile:\/\/)/.test(src)
                ? { ok: true, data: { src } }
                : failure('SPEECH_REQUEST_FAILED'))
            },
            fail: () => finish(failure('SPEECH_REQUEST_FAILED'))
          })
        } catch (error) {
          finish(failure('SPEECH_REQUEST_FAILED'))
        }
      })
    }
  }
}

module.exports = { ERROR_MESSAGE, createScienceSpeechProvider }
