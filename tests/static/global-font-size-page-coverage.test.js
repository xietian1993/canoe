const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')

test('every registered page receives the global font-size preference and root class', () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'app.json'), 'utf8'))
  const registeredPages = appConfig.pages.concat(
    (appConfig.subPackages || []).flatMap((subpackage) => (
      subpackage.pages.map((page) => `${subpackage.root}/${page}`)
    ))
  )
  const pageScripts = registeredPages.map((page) => path.join(MINIPROGRAM_ROOT, `${page}.js`))

  assert.ok(pageScripts.length > 0)
  for (const treatmentPlanPage of [
    'pages/treatment-plan-editor/treatment-plan-editor',
    'pages/treatment-plan-list/treatment-plan-list',
    'pages/treatment-plan-history/treatment-plan-history'
  ]) assert.equal(registeredPages.includes(treatmentPlanPage), true, treatmentPlanPage)
  pageScripts.forEach((scriptPath) => {
    const script = fs.readFileSync(scriptPath, 'utf8')
    const templatePath = scriptPath.replace(/\.js$/, '.wxml')
    const template = fs.readFileSync(templatePath, 'utf8')
    assert.match(script, /withFontSizePreference/, `${scriptPath} must wrap its page definition`)
    assert.match(template, /<view[^>]*class="[^"]*\{\{fontSizeClass\}\}/, `${templatePath} must apply the root font-size class`)
  })
})
