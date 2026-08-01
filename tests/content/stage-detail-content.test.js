const test = require('node:test')
const assert = require('node:assert/strict')

const { STAGES } = require('../../miniprogram/domain/stages')
const {
  CONTENT_REFERENCE,
  getStageDetailContent
} = require('../../miniprogram/content/stage-detail-content')

test('every treatment stage includes independently written educational cards', () => {
  for (const stage of STAGES) {
    const content = getStageDetailContent(stage.id)

    assert.ok(content, `missing content for ${stage.id}`)
    assert.ok(Array.isArray(content.science), `missing science cards for ${stage.id}`)
    assert.ok(content.science.length >= 2, `not enough science cards for ${stage.id}`)
    for (const card of content.science) {
      assert.equal(typeof card.title, 'string')
      assert.ok(card.title.length > 0)
      assert.equal(typeof card.body, 'string')
      assert.ok(card.body.length >= 30)
      assert.doesNotMatch(card.body, /原型|保证|一定会|自行停药|用药剂量/)
    }
  }
})

test('educational content carries complete book attribution and authoritative verification metadata', () => {
  assert.deepEqual(CONTENT_REFERENCE, {
    bookTitle: '《她说：菠萝解密乳腺癌》',
    author: '李治中（菠萝）',
    publisher: '清华大学出版社',
    publicationDate: '2019年3月',
    isbn: '9787302512752',
    medicalReference: '《乳腺癌诊疗指南（2022年版）》',
    medicalPublisher: '中华人民共和国国家卫生健康委员会'
  })
  assert.equal(Object.isFrozen(CONTENT_REFERENCE), true)
})

test('unknown stages never receive generic medical content', () => {
  assert.equal(getStageDetailContent('unknown-stage'), null)
  assert.equal(getStageDetailContent(''), null)
})
