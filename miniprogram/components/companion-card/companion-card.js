const ASSETS = {
  afraid: '/assets/companion/companion-afraid.png',
  breathe: '/assets/companion/companion-breathe.png',
  neutral: '/assets/companion/companion-neutral.png',
  quiet: '/assets/companion/companion-quiet.png',
  sad: '/assets/companion/companion-sad.png',
  tired: '/assets/companion/companion-tired.png'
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
