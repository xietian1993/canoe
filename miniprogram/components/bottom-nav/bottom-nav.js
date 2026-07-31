const NAV_ITEMS = [
  { id: 'journey', label: '旅程', icon: '⌁' },
  { id: 'square', label: '广场', icon: '◌' },
  { id: 'groups', label: '小组', icon: '◎' },
  { id: 'profile', label: '我的', icon: '◠' }
]

Component({
  properties: { active: { type: String, value: 'journey' } },
  data: { items: NAV_ITEMS },
  methods: {
    onTap(event) {
      const item = event.currentTarget.dataset.item
      if (item.id === 'journey') this.triggerEvent('select', { id: item.id })
      else this.triggerEvent('future', { id: item.id, label: item.label })
    }
  }
})
