const { classifyPetGesture, normalizePetInteraction } = require('../../domain/pet-interaction')
const { PET_LAYER_ASSETS } = require('./pet-avatar-assets')

const PET_MOTIONS = Object.freeze([
  'breathe',
  'blink',
  'smile',
  'lower-head',
  'look-up',
  'listen',
  'gentle-nod',
  'look-task',
  'scarf-sway',
  'leaf-stretch',
  'curl',
  'welcome',
  'treatment-celebrate',
  'treatment-milestone'
])

const PET_EXPRESSIONS = Object.freeze(['neutral', 'soft', 'quiet', 'happy', 'concerned'])
const PET_SIZES = Object.freeze(['small', 'medium', 'large'])
const PET_INTERACTION_MODES = Object.freeze(['home', 'journey', 'status'])
const PET_ITEM_IDS = Object.freeze(['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'])

function normalizeAllowed(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

function normalizeMotion(value) {
  return normalizeAllowed(value, PET_MOTIONS, 'breathe')
}

function normalizeExpression(value) {
  return normalizeAllowed(value, PET_EXPRESSIONS, 'neutral')
}

function normalizeSize(value) {
  return normalizeAllowed(value, PET_SIZES, 'medium')
}

function normalizeInteractionMode(value) {
  return normalizeAllowed(value, PET_INTERACTION_MODES, 'status')
}

function normalizeMotionRun(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function normalizeUnlockedItems(value) {
  if (!Array.isArray(value)) return []
  return PET_ITEM_IDS.filter((itemId) => value.includes(itemId))
}

function runtimeWxApi() {
  return typeof wx === 'object' && wx ? wx : {}
}

function finiteNumber(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function eventPoint(event, key) {
  const collection = event && Array.isArray(event[key]) ? event[key] : []
  const point = collection[0]
  if (!point) return null
  const x = finiteNumber(point.clientX, finiteNumber(point.pageX, NaN))
  const y = finiteNumber(point.clientY, finiteNumber(point.pageY, NaN))
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

function eventTime(event) {
  return finiteNumber(event && event.timeStamp, Date.now())
}

function emitNormalizedInteraction(component, value) {
  const normalized = normalizePetInteraction(value)
  if (normalized) {
    component.triggerEvent('interact', normalized)
    if (normalizeInteractionMode(component.properties.interactionMode) === 'journey'
      && !component.data.openHomeVisible) {
      component.setData({ openHomeVisible: true })
    }
  }
  return Boolean(normalized)
}

function completeReducedMotion(component, motion, motionRun) {
  if (!component.properties.reducedMotion || motion === 'breathe') {
    component._completedReducedMotion = null
    return
  }
  const run = normalizeMotionRun(motionRun)
  const completionKey = `${motion}:${run}`
  if (component._completedReducedMotion === completionKey) return
  component._completedReducedMotion = completionKey
  component.triggerEvent('motionend', { motion, motionRun: run })
}

function createPetAvatarDefinition(options = {}) {
  const getWxApi = typeof options.getWxApi === 'function' ? options.getWxApi : runtimeWxApi

  return {
    properties: {
      nickname: { type: String, value: '小舟' },
      size: { type: String, value: 'medium' },
      expression: { type: String, value: 'neutral' },
      motion: { type: String, value: 'breathe' },
      motionRun: { type: Number, value: 0 },
      reducedMotion: { type: Boolean, value: false },
      interactive: { type: Boolean, value: false },
      interactionMode: { type: String, value: 'status' },
      unlockedItems: { type: Array, value: [] }
    },
    data: {
      assets: PET_LAYER_ASSETS,
      normalizedSize: 'medium',
      normalizedExpression: 'neutral',
      normalizedMotion: 'breathe',
      normalizedMotionRun: 0,
      motionRunClass: 'a',
      normalizedInteractionMode: 'status',
      normalizedUnlockedItems: [],
      showPlant: false,
      showLamp: false,
      showCushion: false,
      showPin: false,
      assetFailed: false,
      fallbackFailed: false,
      openHomeVisible: false,
      rpxPerPx: 2
    },
    observers: {
      size(value) {
        this.setData({ normalizedSize: normalizeSize(value) })
      },
      expression(value) {
        this.setData({ normalizedExpression: normalizeExpression(value) })
      },
      motion(value) {
        const normalizedMotion = normalizeMotion(value)
        this.setData({ normalizedMotion })
      },
      motionRun(value) {
        const normalizedMotionRun = normalizeMotionRun(value)
        this.setData({
          normalizedMotionRun,
          motionRunClass: normalizedMotionRun % 2 === 0 ? 'a' : 'b'
        })
        completeReducedMotion(this, normalizeMotion(this.data.normalizedMotion), normalizedMotionRun)
      },
      reducedMotion(value) {
        if (!value) {
          this._completedReducedMotion = null
          return
        }
        completeReducedMotion(
          this,
          normalizeMotion(this.data.normalizedMotion),
          normalizeMotionRun(this.data.normalizedMotionRun)
        )
      },
      interactionMode(value) {
        const normalizedInteractionMode = normalizeInteractionMode(value)
        this.setData({
          normalizedInteractionMode,
          openHomeVisible: normalizedInteractionMode === 'journey' ? this.data.openHomeVisible : false
        })
      },
      unlockedItems(value) {
        const normalizedUnlockedItems = normalizeUnlockedItems(value)
        this.setData({
          normalizedUnlockedItems,
          showPlant: normalizedUnlockedItems.includes('leaf-plant'),
          showLamp: normalizedUnlockedItems.includes('warm-lamp'),
          showCushion: normalizedUnlockedItems.includes('moon-cushion'),
          showPin: normalizedUnlockedItems.includes('scarf-pin')
        })
      }
    },
    lifetimes: {
      attached() {
        let windowWidth = 0
        const wxApi = getWxApi() || {}
        if (typeof wxApi.getWindowInfo === 'function') {
          try {
            windowWidth = finiteNumber(wxApi.getWindowInfo().windowWidth)
          } catch (error) {
            windowWidth = 0
          }
        }
        this.setData({ rpxPerPx: windowWidth > 0 ? 750 / windowWidth : 2 })
      }
    },
    methods: {
      onAssetError() {
        this.setData({ assetFailed: true })
      },
      onFallbackError() {
        this.setData({ fallbackFailed: true })
      },
      onTouchStart(event) {
        if (!this.properties.interactive) return
        const point = eventPoint(event, 'touches')
        if (!point) return
        this._suppressNextTap = false
        this._petTouch = {
          startTime: eventTime(event),
          startX: point.x,
          startY: point.y,
          lastX: point.x,
          lastY: point.y,
          maxDeltaXRpx: 0,
          maxDeltaYRpx: 0,
          cancelled: false
        }
      },
      onTouchMove(event) {
        const candidate = this._petTouch
        const point = eventPoint(event, 'touches')
        if (!candidate || !point) return
        candidate.lastX = point.x
        candidate.lastY = point.y
        const deltaXRpx = (point.x - candidate.startX) * this.data.rpxPerPx
        const deltaYRpx = (point.y - candidate.startY) * this.data.rpxPerPx
        candidate.maxDeltaXRpx = Math.max(candidate.maxDeltaXRpx, Math.abs(deltaXRpx))
        candidate.maxDeltaYRpx = Math.max(candidate.maxDeltaYRpx, Math.abs(deltaYRpx))
        if (Math.abs(deltaYRpx) > 24) candidate.cancelled = true
      },
      onTouchEnd(event) {
        const candidate = this._petTouch
        this._petTouch = null
        if (!candidate || candidate.cancelled) return
        const point = eventPoint(event, 'changedTouches') || {
          x: candidate.lastX,
          y: candidate.lastY
        }
        const deltaXRpx = (point.x - candidate.startX) * this.data.rpxPerPx
        const deltaYRpx = (point.y - candidate.startY) * this.data.rpxPerPx
        candidate.maxDeltaXRpx = Math.max(candidate.maxDeltaXRpx, Math.abs(deltaXRpx))
        candidate.maxDeltaYRpx = Math.max(candidate.maxDeltaYRpx, Math.abs(deltaYRpx))
        const classified = classifyPetGesture({
          durationMs: Math.max(0, eventTime(event) - candidate.startTime),
          deltaXRpx,
          deltaYRpx,
          maxDeltaXRpx: candidate.maxDeltaXRpx,
          maxDeltaYRpx: candidate.maxDeltaYRpx
        })
        if (!classified) {
          if (candidate.maxDeltaXRpx > 12 || candidate.maxDeltaYRpx > 12) {
            this._suppressNextTap = true
          }
          return
        }
        if (classified.interactionType === 'tap') return
        if (normalizeInteractionMode(this.properties.interactionMode) === 'journey') {
          this._suppressNextTap = true
          return
        }
        if (emitNormalizedInteraction(this, classified)) this._suppressNextTap = true
      },
      onTouchCancel() {
        this._petTouch = null
        this._suppressNextTap = false
      },
      onZoneTap(event) {
        if (!this.properties.interactive) return
        if (this._suppressNextTap) {
          this._suppressNextTap = false
          return
        }
        if (normalizeInteractionMode(this.properties.interactionMode) === 'journey') {
          emitNormalizedInteraction(this, {
            interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null
          })
          return
        }
        const zone = event && event.currentTarget && event.currentTarget.dataset
          ? event.currentTarget.dataset.zone
          : null
        emitNormalizedInteraction(this, {
          interactionType: 'tap', hitZone: zone, itemId: null, direction: null
        })
      },
      onItemTap(event) {
        if (!this.properties.interactive) return
        if (this._suppressNextTap) {
          this._suppressNextTap = false
          return
        }
        const itemId = event && event.currentTarget && event.currentTarget.dataset
          ? event.currentTarget.dataset.itemId
          : null
        if (!this.data.normalizedUnlockedItems.includes(itemId)) return
        emitNormalizedInteraction(this, {
          interactionType: 'item', hitZone: null, itemId, direction: null
        })
      },
      onMotionEnd(event) {
        if (this.properties.reducedMotion) return
        const currentTarget = event && event.currentTarget ? event.currentTarget : {}
        const target = event && event.target ? event.target : {}
        const animationName = event && event.detail ? event.detail.animationName : null
        const rootId = 'pet-avatar-reaction'
        const expectedAnimationName = this.data.motionRunClass === 'b'
          ? 'pet-motion-clock-b'
          : 'pet-motion-clock-a'
        if (currentTarget.id !== rootId
          || target.id !== rootId
          || !currentTarget.dataset
          || currentTarget.dataset.animationRoot !== rootId
          || !target.dataset
          || target.dataset.animationRoot !== rootId
          || animationName !== expectedAnimationName) return
        const motion = normalizeMotion(this.data.normalizedMotion)
        if (motion !== 'breathe') {
          this.triggerEvent('motionend', {
            motion,
            motionRun: normalizeMotionRun(this.data.normalizedMotionRun)
          })
        }
      },
      onOpenHome() {
        if (!this.data.openHomeVisible
          || normalizeInteractionMode(this.properties.interactionMode) !== 'journey') return
        this.triggerEvent('openhome')
      }
    }
  }
}

if (typeof Component === 'function') Component(createPetAvatarDefinition())

module.exports = {
  PET_EXPRESSIONS,
  PET_INTERACTION_MODES,
  PET_ITEM_IDS,
  PET_MOTIONS,
  PET_SIZES,
  createPetAvatarDefinition,
  normalizeExpression,
  normalizeInteractionMode,
  normalizeMotion,
  normalizeMotionRun,
  normalizeSize,
  normalizeUnlockedItems
}
