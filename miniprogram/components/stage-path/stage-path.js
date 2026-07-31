function buildStageTopology(stages) {
  const mainStages = []
  let activeMainStage = null
  for (const stage of Array.isArray(stages) ? stages : []) {
    if (stage.optional) {
      if (activeMainStage) activeMainStage.branches.push(stage)
      continue
    }
    activeMainStage = { ...stage, branches: [] }
    mainStages.push(activeMainStage)
  }
  return mainStages
}

if (typeof Component === 'function') {
  Component({
    properties: {
      stages: { type: Array, value: [], observer: 'syncStages' },
      currentStageId: { type: String, value: '' }
    },
    data: { mainStages: [] },
    lifetimes: {
      attached() {
        this.syncStages(this.properties.stages)
      }
    },
    methods: {
      syncStages(stages) {
        this.setData({ mainStages: buildStageTopology(stages) })
      },
      onSelect(event) {
        const stage = event.currentTarget.dataset.stage
        this.triggerEvent('select', { stageId: stage.id, stage })
      }
    }
  })
}

module.exports = { buildStageTopology }
