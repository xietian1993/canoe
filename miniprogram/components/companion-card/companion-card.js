const ASSETS = {
  afraid: '/assets/companion/companion-afraid.png',
  breathe: '/assets/companion/companion-breathe.png',
  calm: '/assets/companion/companion-calm.png',
  neutral: '/assets/companion/companion-neutral.png',
  okay: '/assets/companion/companion-okay.png',
  quiet: '/assets/companion/companion-quiet.png',
  reassured: '/assets/companion/companion-reassured.png',
  sad: '/assets/companion/companion-sad.png',
  stronger: '/assets/companion/companion-stronger.png',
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
