const { resolveBottomInsetPx } = require('../../utils/safe-area')

const NAV_ITEMS = Object.freeze([
  Object.freeze({ id: 'journey', label: '旅程', iconType: 'journey' }),
  Object.freeze({ id: 'square', label: '广场', iconType: 'square' }),
  Object.freeze({ id: 'groups', label: '小组', iconType: 'groups' }),
  Object.freeze({ id: 'profile', label: '我的', iconType: 'profile' })
])

function createBottomNavDefinition(options) {
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)

  return {
    properties: { active: { type: String, value: 'journey' } },
    data: { items: NAV_ITEMS, safeBottomStyle: '' },
    lifetimes: {
      attached() {
        const bottomInsetPx = resolveBottomInsetPx(getWxApi())
        if (bottomInsetPx === null) return
        this.setData({ safeBottomStyle: `padding-bottom: calc(14rpx + ${bottomInsetPx}px);` })
      }
    },
    methods: {
      onTap(event) {
        const item = event.currentTarget.dataset.item
        if (item.id === 'journey' || item.id === 'groups') this.triggerEvent('select', { id: item.id })
        else this.triggerEvent('future', { id: item.id, label: item.label })
      }
    }
  }
}

if (typeof Component === 'function') Component(createBottomNavDefinition())

module.exports = { NAV_ITEMS, createBottomNavDefinition }
