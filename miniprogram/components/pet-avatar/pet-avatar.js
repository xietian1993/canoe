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
  'welcome'
])

const PET_EXPRESSIONS = Object.freeze(['neutral', 'soft', 'quiet', 'happy', 'concerned'])

function normalizeMotion(value) {
  return PET_MOTIONS.includes(value) ? value : 'breathe'
}

function normalizeExpression(value) {
  return PET_EXPRESSIONS.includes(value) ? value : 'neutral'
}

function createPetAvatarDefinition() {
  return {
    properties: {
      nickname: { type: String, value: '小舟' },
      expression: { type: String, value: 'neutral' },
      motion: { type: String, value: 'breathe' },
      reducedMotion: { type: Boolean, value: false },
      showPlant: { type: Boolean, value: false },
      showLamp: { type: Boolean, value: false },
      showCushion: { type: Boolean, value: false },
      showPin: { type: Boolean, value: false }
    },
    data: {
      normalizedMotion: 'breathe',
      normalizedExpression: 'neutral'
    },
    observers: {
      motion(value) {
        this.setData({ normalizedMotion: normalizeMotion(value) })
      },
      expression(value) {
        this.setData({ normalizedExpression: normalizeExpression(value) })
      }
    }
  }
}

if (typeof Component === 'function') Component(createPetAvatarDefinition())

module.exports = {
  PET_EXPRESSIONS,
  PET_MOTIONS,
  createPetAvatarDefinition,
  normalizeExpression,
  normalizeMotion
}
