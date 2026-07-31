const ASSETS = {
  breathe: '/assets/companion/companion-breathe.png',
  neutral: '/assets/companion/companion-neutral.png'
}

Component({
  properties: {
    pose: { type: String, value: 'neutral', observer: 'syncPose' },
    title: { type: String, value: '' },
    description: { type: String, value: '' }
  },
  data: { assetPath: ASSETS.neutral },
  methods: {
    syncPose(pose) {
      this.setData({ assetPath: ASSETS[pose] || ASSETS.neutral })
    }
  }
})
