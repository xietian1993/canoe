const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { verifyProject } = require('../../scripts/verify-miniprogram')

test('native shell declares onboarding and valid miniprogramRoot', () => {
  const result = verifyProject(path.resolve(__dirname, '../..'))
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.pages.includes('pages/onboarding/onboarding'), true)
})
