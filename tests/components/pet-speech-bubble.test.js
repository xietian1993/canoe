const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createPetSpeechBubbleDefinition,
  normalizeBubbleSide
} = require('../../miniprogram/components/pet-speech-bubble/pet-speech-bubble')

const root = path.resolve(__dirname, '../../miniprogram/components/pet-speech-bubble/pet-speech-bubble')
const wxml = fs.readFileSync(`${root}.wxml`, 'utf8')
const wxss = fs.readFileSync(`${root}.wxss`, 'utf8')

test('speech bubble has a mouth pointer, dismiss event and reduced-motion class', () => {
  assert.match(wxml, /bindtap="onDismiss"/)
  assert.match(wxml, /pet-speech-bubble__pointer/)
  assert.match(wxml, /role="status"/)
  assert.match(wxss, /pet-speech-bubble--reduced/)
  assert.match(wxss, /pet-speech-bubble--left/)
  assert.match(wxss, /pet-speech-bubble--right/)
})

test('bubble exposes only its public display properties and dismisses when allowed', () => {
  const definition = createPetSpeechBubbleDefinition()
  assert.deepEqual(Object.keys(definition.properties), [
    'text', 'visible', 'side', 'reducedMotion', 'closable'
  ])
  assert.equal(normalizeBubbleSide('left'), 'left')
  assert.equal(normalizeBubbleSide('private-plan-title'), 'right')

  const events = []
  const component = {
    properties: { visible: true, closable: true },
    triggerEvent(name) { events.push(name) }
  }
  definition.methods.onDismiss.call(component)
  component.properties.closable = false
  definition.methods.onDismiss.call(component)
  component.properties.closable = true
  component.properties.visible = false
  definition.methods.onDismiss.call(component)
  assert.deepEqual(events, ['dismiss'])
})

test('bubble supports readable overflow without looping motion', () => {
  assert.match(wxml, /scroll-y="\{\{true\}\}"/)
  assert.match(wxss, /max-height:/)
  assert.doesNotMatch(wxss, /animation-iteration-count:\s*infinite/)
  assert.doesNotMatch(wxss, /pet-speech-bubble--reduced[^}]*bounce/s)
})
