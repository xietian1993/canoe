const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')
const RELATIVE_REQUIRE = /require\s*\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g

function listJavaScriptFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) return listJavaScriptFiles(filename)
    return entry.isFile() && filename.endsWith('.js') ? [filename] : []
  })
}

test('uploaded JavaScript only uses relative requires that resolve under WeChat file semantics', () => {
  const unresolvedImports = []

  for (const filename of listJavaScriptFiles(MINIPROGRAM_ROOT)) {
    const source = fs.readFileSync(filename, 'utf8')
    for (const match of source.matchAll(RELATIVE_REQUIRE)) {
      const target = path.resolve(path.dirname(filename), match[2])
      const resolvesToFile = [target, `${target}.js`]
        .some((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())

      if (!resolvesToFile) {
        unresolvedImports.push(`${path.relative(MINIPROGRAM_ROOT, filename)}: ${match[2]}`)
      }
    }
  }

  assert.deepEqual(unresolvedImports, [])
})
