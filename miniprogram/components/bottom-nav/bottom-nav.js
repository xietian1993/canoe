const { resolveBottomInsetPx } = require('../../utils/safe-area')
const { resolvePrimaryNavigation } = require('../../domain/primary-navigation')

function frozenItems(mode) {
  const result = resolvePrimaryNavigation(mode)
  return result.ok
    ? Object.freeze(result.data.items.map((item) => Object.freeze(item)))
    : Object.freeze([])
}

const NAV_ITEMS = frozenItems('care-journey')

function applyMode(component, mode) {
  const result = resolvePrimaryNavigation(mode)
  component.setData({ items: result.ok ? result.data.items : [] })
  return result
}

function createBottomNavDefinition(options) {
  const getWxApi = options && typeof options.getWxApi === 'function'
    ? options.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)

  return {
    properties: {
      active: { type: String, value: 'journey' },
      mode: {
        type: String,
        value: 'care-journey',
        observer(value) { applyMode(this, value) }
      }
    },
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
        const items = Array.isArray(this.data.items) ? this.data.items : []
        if (item && typeof item.id === 'string' && items.some((candidate) => candidate.id === item.id)) {
          this.triggerEvent('select', { id: item.id })
        }
      }
    }
  }
}

if (typeof Component === 'function') Component(createBottomNavDefinition())

module.exports = { NAV_ITEMS, createBottomNavDefinition }
