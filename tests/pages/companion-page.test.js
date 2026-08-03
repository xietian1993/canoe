const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createCompanionPageDefinition } = require('../../miniprogram/pages/companion/companion')

test('companion selection updates every guidance block and saves the feeling for the journey', async () => {
  const saves = []
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      saveCompanionFeeling: async (feelingId) => {
        saves.push(feelingId)
        return { ok: true, data: { feelingId, updatedAt: 1 } }
      }
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onFeelingSelect.call(page, {
    currentTarget: { dataset: { feelingId: 'okay' } }
  })

  assert.equal(page.data.selectedFeelingId, 'okay')
  assert.equal(page.data.care.guidanceTitle, '允许今天就是还不错')
  assert.equal(page.data.care.supportTitle, '想把这份轻松保存下来')
  assert.equal(page.data.care.journeyCopy, '把今天的好收下')
  assert.deepEqual(saves, ['okay'])
})

test('companion restores the latest locally saved feeling when reopened', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      getCompanionFeeling: async () => ({ ok: true, data: { feelingId: 'reassured', updatedAt: 1 } })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.loadSavedFeeling.call(page)

  assert.equal(page.data.selectedFeelingId, 'reassured')
  assert.equal(page.data.care.pose, 'reassured')
})

test('companion navigation supports journey, record and profile only', () => {
  const calls = []
  const previousWx = global.wx
  global.wx = { reLaunch: ({ url }) => calls.push(url) }
  const definition = createCompanionPageDefinition()
  try {
    definition.onNavSelect({ detail: { id: 'journey' } })
    definition.onNavSelect({ detail: { id: 'record' } })
    definition.onNavSelect({ detail: { id: 'profile' } })
    definition.onNavSelect({ detail: { id: 'square' } })
  } finally {
    global.wx = previousWx
  }
  assert.deepEqual(calls, [
    '/pages/journey/journey',
    '/pages/treatment-calendar/treatment-calendar',
    '/pages/profile/profile'
  ])
})

test('companion markup keeps calm care, platform identity and support boundaries observable', () => {
  const root = path.resolve(__dirname, '../..')
  const source = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const domain = fs.readFileSync(path.join(root, 'miniprogram/domain/companion-state.js'), 'utf8')
  const companion = createCompanionPageDefinition()

  assert.deepEqual(companion.data.feelings.map((item) => item.label), [
    '害怕', '难过', '疲惫', '只想安静一下', '平静', '安心', '有一点力量', '今天还不错'
  ])
  for (const copy of ['我在这里陪你', '先陪自己慢慢呼吸', 'guidanceTitle', 'guidanceCopy', 'supportTitle', 'supportCopy']) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(domain, /12356/)
  assert.match(source, /任何时候想多一双耳朵/)
  assert.doesNotMatch(`${source}\n${domain}`, /危险|伤害/)
  assert.match(source, /companion__urgent-card/)
  assert.match(source, /<bottom-nav[^>]*bind:select="onNavSelect"/)
  assert.doesNotMatch(source, /<input|<textarea|<form|治疗方案|诊断|保证|医生排名/)
})

test('companion page keeps save failures gentle and does not roll back the visible selection', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      saveCompanionFeeling: async () => ({ ok: false, error: { message: 'write failed' } })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
  await definition.onFeelingSelect.call(page, { currentTarget: { dataset: { feelingId: 'sad' } } })
  assert.equal(page.data.selectedFeelingId, 'sad')
  assert.match(page.data.saveNotice, /仍然陪着你/)
})
