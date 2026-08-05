const test = require('node:test')
const assert = require('node:assert/strict')

const {
  SCIENCE_SOURCES,
  EXTENDED_READING,
  SHORT_DISCLAIMER,
  FULL_DISCLAIMER,
  getScienceSource
} = require('../../miniprogram/content/science/science-sources')

test('source registry is complete, HTTPS-only, traceable and immutable', () => {
  assert.equal(Object.keys(SCIENCE_SOURCES).length, 30)
  for (const [sourceId, source] of Object.entries(SCIENCE_SOURCES)) {
    assert.equal(source.sourceId, sourceId)
    assert.match(source.sourceId, /^[a-z0-9][a-z0-9-]{2,79}$/)
    assert.ok(source.institution && source.title && Number.isInteger(source.year))
    assert.match(source.url, /^https:\/\//)
    assert.match(source.accessedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(Object.isFrozen(source), true)
  }
  assert.equal(Object.isFrozen(SCIENCE_SOURCES), true)
  assert.deepEqual(EXTENDED_READING, [{
    title: '她说：菠萝解密乳腺癌',
    author: '李治中（菠萝）',
    publisher: '清华大学出版社',
    year: 2019,
    usage: '延伸阅读与选题参考；如使用必要短引，会紧邻标注书名与页码'
  }])
  assert.match(SHORT_DISCLAIMER, /不能替代医生/)
  assert.match(FULL_DISCLAIMER, /请不要据此自行开始、停止或调整/)
  assert.equal(getScienceSource('missing'), null)
  assert.notEqual(getScienceSource('nci-dense-breasts'), SCIENCE_SOURCES['nci-dense-breasts'])
})
