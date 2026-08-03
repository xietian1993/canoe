const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const progress = require('../../miniprogram/pages/progress/progress')

test('legacy progress route redirects directly to the new emotion record form', () => {
  const routes = []
  const definition = progress.createProgressCompatibilityPageDefinition({
    redirectTo: ({ url }) => routes.push(url)
  })
  definition.onLoad.call({})
  assert.deepEqual(routes, ['/pages/treatment-record/treatment-record?eventType=emotion'])
})

test('compatibility page exports no legacy save controller or writable form', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/progress/progress.wxml'),
    'utf8'
  )
  assert.equal(progress.createProgressController, undefined)
  assert.equal(progress.validateProgressInput, undefined)
  assert.doesNotMatch(source, /bindtap="onSave"|<input|<textarea|<form|addJourneyRecord|saveStage/)
  assert.match(source, /正在打开新的记录页/)
})
