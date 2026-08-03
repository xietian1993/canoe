const fs = require('node:fs')
const path = require('node:path')
const { minify } = require('terser')

const ROOT = path.resolve(__dirname, '..')
const SOURCE_PATH = path.join(ROOT, 'sources/miniprogram/pages/companion/companion.js')
const RUNTIME_PATH = path.join(ROOT, 'miniprogram/pages/companion/companion.js')
const TERSER_OPTIONS = Object.freeze({ compress: true, mangle: true })

async function buildCompanionPage(options = {}) {
  const source = fs.readFileSync(SOURCE_PATH, 'utf8')
  const result = await minify(source, TERSER_OPTIONS)
  if (!result || typeof result.code !== 'string' || !result.code) {
    throw new Error('Terser did not produce the companion runtime')
  }
  if (options.write !== false) fs.writeFileSync(RUNTIME_PATH, result.code)
  return result.code
}

if (require.main === module) {
  buildCompanionPage().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { SOURCE_PATH, RUNTIME_PATH, TERSER_OPTIONS, buildCompanionPage }
