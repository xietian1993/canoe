const { buildScienceReadingPlan } = require('../../services/science-reading-service')
const { createScienceSpeechProvider, WARM_SPEECH_MESSAGE } = require('../../services/science-speech-provider')
const { createScienceReaderController } = require('./science-reader-controller')

function createScienceReaderDefinition(dependencies = {}) {
  const getPlugin = dependencies.requirePlugin || (() => requirePlugin('WechatSI'))
  const createAudioContext = dependencies.createAudioContext || (() => wx.createInnerAudioContext())
  return {
    properties: {
      article: { type: Object, value: null },
      disclaimer: { type: String, value: '' }
    },
    data: {
      status: 'idle',
      currentNumber: 0,
      total: 0,
      playbackRate: 1,
      primaryLabel: '听这篇科普',
      message: '',
      hasStarted: false
    },
    observers: {
      'article, disclaimer': function onArticleChanged(article, disclaimer) {
        if (this._readerController) {
          this._readerController.destroy()
          this._readerController = null
        }
        if (this._unsubscribeReader) {
          this._unsubscribeReader()
          this._unsubscribeReader = null
        }
        this._readingPlan = buildScienceReadingPlan(article, { disclaimer })
        this.setData({
          status: 'idle',
          currentNumber: this._readingPlan.segments.length ? 1 : 0,
          total: this._readingPlan.segments.length,
          playbackRate: 1,
          primaryLabel: '听这篇科普',
          message: '',
          hasStarted: false
        })
      }
    },
    lifetimes: {
      created() {
        this._readerController = null
        this._unsubscribeReader = null
        this._readingPlan = { articleId: '', segments: [] }
      },
      detached() {
        if (this._unsubscribeReader) this._unsubscribeReader()
        if (this._readerController) this._readerController.destroy()
        this._unsubscribeReader = null
        this._readerController = null
      }
    },
    pageLifetimes: {
      hide() {
        if (this._readerController) this._readerController.onHide()
      }
    },
    methods: {
      _applyReaderState(state) {
        const labels = {
          idle: '听这篇科普',
          loading: '正在准备朗读…',
          playing: '暂停朗读',
          paused: '继续朗读',
          ended: '重新听一遍',
          error: '再试一次'
        }
        this.setData({
          status: state.status,
          currentNumber: state.total ? state.currentIndex + 1 : 0,
          total: state.total,
          playbackRate: state.playbackRate,
          primaryLabel: labels[state.status] || '听这篇科普',
          message: state.message || '',
          hasStarted: true
        })
      },
      _ensureController() {
        if (this._readerController) return this._readerController
        if (!this._readingPlan || !this._readingPlan.segments.length) {
          this.setData({ message: WARM_SPEECH_MESSAGE, hasStarted: true })
          return null
        }
        try {
          const plugin = getPlugin()
          const provider = createScienceSpeechProvider({ plugin })
          const controller = createScienceReaderController({ speechProvider: provider, createAudioContext })
          this._unsubscribeReader = controller.subscribe((state) => this._applyReaderState(state))
          controller.load(this._readingPlan)
          this._readerController = controller
          return controller
        } catch (error) {
          this.setData({ status: 'error', primaryLabel: '再试一次', message: WARM_SPEECH_MESSAGE, hasStarted: true })
          return null
        }
      },
      async onTogglePlayback() {
        const controller = this._ensureController()
        if (!controller || this.data.status === 'loading') return false
        if (this.data.status === 'playing') return controller.pause()
        if (this.data.status === 'ended') controller.stop()
        return controller.play()
      },
      onPrevious() {
        const controller = this._ensureController()
        return controller ? controller.previous() : false
      },
      onNext() {
        const controller = this._ensureController()
        return controller ? controller.next() : false
      },
      onStop() {
        if (this._readerController) this._readerController.stop()
      },
      onRate(event) {
        const controller = this._ensureController()
        const rate = Number(event && event.currentTarget && event.currentTarget.dataset.rate)
        return controller ? controller.setRate(rate) : false
      },
      onRetry() {
        const controller = this._ensureController()
        return controller ? controller.play() : false
      }
    }
  }
}

if (typeof Component === 'function') Component(createScienceReaderDefinition())

module.exports = { createScienceReaderDefinition }
