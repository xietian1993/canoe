const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')
const ESCAPE_FIXTURE_ROOT = path.resolve(__dirname, '../fixtures/wechat-module-resolution/upload')
const RELATIVE_REQUIRE = /require\s*\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g

function listJavaScriptFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) return listJavaScriptFiles(filename)
    return entry.isFile() && filename.endsWith('.js') ? [filename] : []
  })
}

function isInsideRoot(root, candidate) {
  const relative = path.relative(path.resolve(root), path.resolve(candidate))
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`)
}

function findUnresolvedImports(root) {
  const unresolvedImports = []

  for (const filename of listJavaScriptFiles(root)) {
    const source = fs.readFileSync(filename, 'utf8')
    for (const match of source.matchAll(RELATIVE_REQUIRE)) {
      const target = path.resolve(path.dirname(filename), match[2])
      const resolvesToFile = [target, `${target}.js`]
        .some((candidate) => isInsideRoot(root, candidate) && fs.existsSync(candidate) && fs.statSync(candidate).isFile())

      if (!resolvesToFile) {
        unresolvedImports.push(`${path.relative(root, filename)}: ${match[2]}`)
      }
    }
  }

  return unresolvedImports
}

test('uploaded JavaScript only uses relative requires that resolve under WeChat file semantics', () => {
  const unresolvedImports = findUnresolvedImports(MINIPROGRAM_ROOT)

  assert.deepEqual(unresolvedImports, [])
})

test('rejects a relative require that resolves to an existing file outside the upload root', () => {
  assert.deepEqual(findUnresolvedImports(ESCAPE_FIXTURE_ROOT), [
    'pages/page.js: ../../upload-evil'
  ])
})
