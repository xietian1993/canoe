const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')
const SUBPACKAGES_ROOT = path.join(MINIPROGRAM_ROOT, 'subpackages')

function javascriptFiles(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(root, entry.name)
    if (entry.isDirectory()) return javascriptFiles(filename)
    return entry.isFile() && entry.name.endsWith('.js') ? [filename] : []
  })
}

function packageFor(filename) {
  const relative = path.relative(SUBPACKAGES_ROOT, filename)
  if (relative.startsWith('..') || path.isAbsolute(relative)) return 'main'
  return relative.split(path.sep)[0]
}

function localRequires(filename) {
  const source = fs.readFileSync(filename, 'utf8')
  return Array.from(source.matchAll(/require\((['"])(\.{1,2}\/[^'"]+)\1\)/g), (match) => ({
    request: match[2],
    target: path.resolve(path.dirname(filename), match[2])
  }))
}

test('runtime JavaScript respects native Mini Program package dependency direction', () => {
  const app = JSON.parse(fs.readFileSync(path.join(MINIPROGRAM_ROOT, 'app.json'), 'utf8'))
  assert.deepEqual(app.subPackages.map((subpackage) => subpackage.root), [
    'subpackages/science-check-waiting',
    'subpackages/science-diagnosis-understanding',
    'subpackages/science-treatment-planning',
    'subpackages/science-preoperative-treatment',
    'subpackages/science-surgery-recovery',
    'subpackages/science-radio-chemo-adjuvant',
    'subpackages/science-long-term-recovery',
    'subpackages/science-follow-up-life',
    'subpackages/breast-awareness',
    'subpackages/science-library',
    'subpackages/wellness'
  ])
  const violations = []

  for (const filename of javascriptFiles(MINIPROGRAM_ROOT)) {
    const sourcePackage = packageFor(filename)
    for (const dependency of localRequires(filename)) {
      const targetPackage = packageFor(dependency.target)
      const mainToSubpackage = sourcePackage === 'main' && targetPackage !== 'main'
      const crossSubpackage = sourcePackage !== 'main'
        && targetPackage !== 'main'
        && sourcePackage !== targetPackage

      if (mainToSubpackage || crossSubpackage) {
        violations.push(
          `${path.relative(MINIPROGRAM_ROOT, filename)} -> ${dependency.request}`
        )
      }
    }
  }

  assert.deepEqual(violations, [])
})
