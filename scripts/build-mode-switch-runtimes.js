const fs = require('node:fs')
const path = require('node:path')
const { minify } = require('terser')

const ROOT = path.resolve(__dirname, '..')
const TERSER_OPTIONS = Object.freeze({ compress: true, mangle: true })
const ENTRIES = Object.freeze([
  Object.freeze({
    source: 'sources/miniprogram/pages/onboarding/onboarding.js',
    runtime: 'miniprogram/pages/onboarding/onboarding.js'
  }),
  Object.freeze({
    source: 'sources/miniprogram/repositories/experience-mode-transaction.js',
    runtime: 'miniprogram/repositories/experience-mode-transaction.js'
  }),
  Object.freeze({
    source: 'sources/miniprogram/repositories/local-journey-repository.js',
    runtime: 'miniprogram/repositories/local-journey-repository.js'
  }),
  Object.freeze({
    source: 'sources/miniprogram/repositories/journey-repository.js',
    runtime: 'miniprogram/repositories/journey-repository.js'
  })
])

async function buildModeSwitchRuntimes(options = {}) {
  const output = {}
  for (const entry of ENTRIES) {
    const sourcePath = path.join(ROOT, entry.source)
    const runtimePath = path.join(ROOT, entry.runtime)
    const result = await minify(fs.readFileSync(sourcePath, 'utf8'), TERSER_OPTIONS)
    if (!result || typeof result.code !== 'string' || !result.code) {
      throw new Error(`Terser did not produce ${entry.runtime}`)
    }
    output[entry.runtime] = result.code
    if (options.write !== false) fs.writeFileSync(runtimePath, result.code)
  }
  return output
}

if (require.main === module) {
  buildModeSwitchRuntimes().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { ENTRIES, TERSER_OPTIONS, buildModeSwitchRuntimes }
