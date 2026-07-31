Component({
  properties: {
    mode: { type: String, value: 'empty' },
    title: { type: String, value: '' },
    description: { type: String, value: '' }
  },
  methods: {
    onRetry() {
      this.triggerEvent('retry')
    }
  }
})
