const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { verifyJourneyPages } = require('../../scripts/verify-miniprogram')

const rootDir = path.resolve(__dirname, '../..')
const journeyPage = path.join(rootDir, 'miniprogram/pages/journey/journey.wxml')
const detailPage = path.join(rootDir, 'miniprogram/pages/stage-detail/stage-detail.wxml')

test('journey verifier confirms all five registered pages have complete native bundles', () => {
  const result = verifyJourneyPages(rootDir)

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.deepEqual(result.pages, [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/progress/progress',
    'pages/companion/companion'
  ])
})

test('journey home offers the supported path, private reflection and future navigation', () => {
  const source = fs.readFileSync(journeyPage, 'utf8')

  for (const copy of [
    '慢慢走，也是在向前',
    '查看这个阶段',
    '记录今天的一小步',
    '我想被陪一会儿',
    '最新一条仅自己可见的记录',
    '下一阶段开放'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, /<stage-path[^>]*bind:select="onStageSelect"/)
  assert.match(source, /<state-panel[^>]*bind:retry="onRetry"/)
})

test('stage detail keeps prototype cards transparent and excludes treatment or group-availability claims', () => {
  const source = fs.readFileSync(detailPage, 'utf8')

  for (const copy of [
    '平台阶段说明',
    '原型演示内容',
    '个人经历，不构成医疗建议',
    '安心小组将在下一阶段开放'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.doesNotMatch(source, /加入小组|立即进群|医生排名|用药剂量|治疗方案推荐/)
})
