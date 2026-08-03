const { buildScienceReadingPlan } = require('../../services/science-reading-service')
const { createScienceSpeechProvider, ERROR_MESSAGE } = require('../../services/science-speech-provider')
const { createScienceReaderController } = require('./science-reader-controller')

function resolveRuntimeDependencies() {
  let plugin = null
  try { if (typeof requirePlugin === 'function') plugin = requirePlugin('WechatSI') } catch (error) {}
  return {
    available: Boolean(plugin && typeof plugin.textToSpeech === 'function'),
    speechProvider: createScienceSpeechProvider({ plugin }),
    createAudioContext: () => wx.createInnerAudioContext()
  }
}

function normalizeRuntimeDependencies(dependencies) {
  const hasRuntime = dependencies
    && dependencies.speechProvider
    && typeof dependencies.speechProvider.synthesize === 'function'
    && typeof dependencies.createAudioContext === 'function'
  if (!hasRuntime) return resolveRuntimeDependencies()
  return { ...dependencies, available: dependencies.available !== false }
}

function createScienceReaderDefinition(dependencies = {}) {
  return {
    properties: {
      article: { type: Object, value: null },
      disclaimer: { type: String, value: '' }
    },
    data: {
      available: false,
      expanded: false,
      status: 'idle',
      currentIndex: 0,
      currentNumber: 0,
      total: 0,
      playbackRate: 1,
      message: ''
    },
    lifetimes: {
      attached() { this.prepareRuntime() },
      detached() { this.releaseReader() }
    },
    pageLifetimes: {
      hide() { if (this.readerController) this.readerController.onHide() }
    },
    methods: {
      prepareRuntime() {
        if (!this.readerRuntime) this.readerRuntime = normalizeRuntimeDependencies(dependencies)
        this.setData({ available: this.readerRuntime.available === true })
        return this.readerRuntime
      },
      ensureReader() {
        if (this.readerController) return this.readerController
        try {
          const runtime = this.readerRuntime || this.prepareRuntime()
          if (!runtime.available) return null
          this.readerController = createScienceReaderController(runtime)
          this.readerController.subscribe((state) => this.setData({ ...state, currentNumber: state.total ? state.currentIndex + 1 : 0 }))
          this.readerController.load(buildScienceReadingPlan(this.data.article))
          return this.readerController
        } catch (error) {
          this.setData({ expanded: true, status: 'error', message: ERROR_MESSAGE })
          return null
        }
      },
      async onPrimaryTap() {
        if (!this.data.available) return false
        const controller = this.ensureReader()
        this.setData({ expanded: true })
        if (!controller) return false
        if (this.data.status === 'playing' || this.data.status === 'loading') controller.pause()
        else await controller.play()
        return true
      },
      onStop() { if (this.readerController) this.readerController.stop() },
      onPrevious() { if (this.readerController) this.readerController.previous() },
      onNext() { if (this.readerController) this.readerController.next() },
      onRate(event) { if (this.readerController) this.readerController.setRate(Number(event.currentTarget.dataset.rate)) },
      releaseReader() { if (this.readerController) { this.readerController.destroy(); this.readerController = null } }
    }
  }
}

if (typeof Component === 'function') Component(createScienceReaderDefinition())

module.exports = { createScienceReaderDefinition, normalizeRuntimeDependencies, resolveRuntimeDependencies }
