const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')

function filesUnder(directory, extension) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return filesUnder(fullPath, extension)
    return entry.name.endsWith(extension) ? [fullPath] : []
  })
}

test('every registered page receives the global font-size preference and root class', () => {
  const pageScripts = filesUnder(MINIPROGRAM_ROOT, '.js')
    .filter((filePath) => fs.readFileSync(filePath, 'utf8').includes("typeof Page === 'function'"))

  assert.ok(pageScripts.length > 0)
  pageScripts.forEach((scriptPath) => {
    const script = fs.readFileSync(scriptPath, 'utf8')
    const templatePath = scriptPath.replace(/\.js$/, '.wxml')
    const template = fs.readFileSync(templatePath, 'utf8')
    assert.match(script, /withFontSizePreference/, `${scriptPath} must wrap its page definition`)
    assert.match(template, /<view[^>]*class="[^"]*\{\{fontSizeClass\}\}/, `${templatePath} must apply the root font-size class`)
  })
})
