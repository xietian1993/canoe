Component({
  properties: {
    stages: { type: Array, value: [] },
    currentStageId: { type: String, value: '' }
  },
  methods: {
    onSelect(event) {
      const stage = event.currentTarget.dataset.stage
      this.triggerEvent('select', { stageId: stage.id, stage })
    }
  }
})
