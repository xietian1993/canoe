const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { verifyProject } = require('../../scripts/verify-miniprogram')

test('native shell declares onboarding and valid miniprogramRoot', () => {
  const result = verifyProject(path.resolve(__dirname, '../..'))
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.pages.includes('pages/onboarding/onboarding'), true)
  assert.equal(result.pages.length, 11)
  assert.equal(result.pages.at(-1), 'pages/science-article/science-article')
})

test('science library remains static, local and permission free', () => {
  const source = fs.readdirSync(path.join(__dirname, '../../miniprogram/content/science'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => fs.readFileSync(path.join(__dirname, '../../miniprogram/content/science', name), 'utf8'))
    .join('\n')
  assert.doesNotMatch(source, /wx\.request|wx\.cloud|web-view|requiredPrivateInfos|setStorage|setStorageSync/)
})
