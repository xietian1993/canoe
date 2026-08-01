const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createPrivacyPageDefinition } = require('../../miniprogram/pages/privacy/privacy')

function pageFor(definition) {
  return {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('privacy page clearly documents local storage, user rights and content governance', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/privacy/privacy.wxml'),
    'utf8'
  )

  for (const copy of [
    '仅保存在当前设备',
    '你的权利',
    '内容治理与纠错',
    '不开放跨用户交流',
    '不申请定位'
  ]) assert.match(source, new RegExp(copy))
})

test('privacy contract denial or unavailable API produces an explicit recoverable notice', () => {
  const unavailable = createPrivacyPageDefinition({ getWxApi: () => ({}) })
  const unavailablePage = pageFor(unavailable)
  unavailable.onOpenOfficialContract.call(unavailablePage)
  assert.match(unavailablePage.data.contractNotice, /更新微信后重试/)

  const denied = createPrivacyPageDefinition({
    getWxApi: () => ({ openPrivacyContract({ fail }) { fail() } })
  })
  const deniedPage = pageFor(denied)
  denied.onOpenOfficialContract.call(deniedPage)
  assert.match(deniedPage.data.contractNotice, /请检查网络后重试/)
})
