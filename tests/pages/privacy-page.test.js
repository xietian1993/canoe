const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { createPrivacyPageDefinition } = require('../../miniprogram/pages/privacy/privacy')

function sourceAt(relativePath) {
  return fs.readFileSync(path.resolve(__dirname, '../..', relativePath), 'utf8')
}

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
    '乳腺健康记录',
    '仅保存在当前设备',
    '你的权利',
    '内容治理与纠错',
    '不开放跨用户交流',
    '不申请定位',
    '本机缓存不是医疗档案备份',
    '不请求相机、相册或 OCR',
    '当前记录不会上传',
    '未来安排',
    '主动点击',
    '手机系统日历',
    '一条组合记录',
    '不会自动删除',
    '朗读公开科普文章',
    '不会提交你的治疗记录',
    '宠物名字',
    '成长进度',
    '陪伴回应历史',
    '治疗方案和周期日历',
    '只用于录入医院已经确定的安排',
    '不推荐治疗类型、周期、药物或剂量',
    '历史日期必须由你逐项或批量确认',
    '宠物回应不会接收方案标题、医院、药物、剂量、结果或备注',
    '预设互动电子宠物',
    '不读取备注正文',
    '不是 AI 对话',
    '不是真人或医生'
  ]) assert.match(source, new RegExp(copy))
  assert.doesNotMatch(source, /旅程/)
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

test('privacy and release copy direct all-local clear only to the two real UI entries', () => {
  const privacySource = sourceAt('miniprogram/pages/privacy/privacy.wxml')
  const profileSource = sourceAt('miniprogram/pages/profile/profile.wxml')
  const onboardingSource = sourceAt('miniprogram/pages/onboarding/onboarding.wxml')
  const filingSource = sourceAt('docs/release/wechat-backend-filing-copy.md')
  const screenshotSource = sourceAt('docs/release/screenshots-1.2.0/README.md')

  assert.match(profileSource, /<button[^>]*bindtap="onClearLocalData"[^>]*>清除本机数据<\/button>/)
  assert.match(onboardingSource, /本机数据与隐私/)
  assert.match(onboardingSource, /<button[^>]*bindtap="onClearLocalData"[^>]*>清除本机数据<\/button>/)

  for (const source of [privacySource, filingSource]) {
    assert.doesNotMatch(source, /“我的”或记录页/)
    assert.match(source, /底部导航的“我的”页/)
    assert.match(source, /首次使用页面底部的“本机数据与隐私”区域/)
    assert.match(source, /“清除本机数据”/)
  }

  assert.match(screenshotSource, /“我的”页/)
  assert.match(screenshotSource, /“隐私与数据说明”入口/)
  assert.match(screenshotSource, /“清除本机数据”按钮/)
  assert.doesNotMatch(screenshotSource, /记录页[^\n]*清除/)
})
