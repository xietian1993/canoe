const fs = require('node:fs')
const path = require('node:path')
const { minify } = require('terser')

const ROOT = path.resolve(__dirname, '..')
const SOURCE_PATH = path.join(ROOT, 'sources/miniprogram/pages/treatment-record/treatment-record.js')
const RUNTIME_PATH = path.join(ROOT, 'miniprogram/pages/treatment-record/treatment-record.js')
const TERSER_OPTIONS = Object.freeze({ compress: true, mangle: true })

async function buildTreatmentRecordPage(options = {}) {
  const result = await minify(fs.readFileSync(SOURCE_PATH, 'utf8'), TERSER_OPTIONS)
  if (!result || !result.code) throw new Error('Terser did not produce the treatment record runtime')
  if (options.write !== false) fs.writeFileSync(RUNTIME_PATH, result.code)
  return result.code
}

if (require.main === module) {
  buildTreatmentRecordPage().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { SOURCE_PATH, RUNTIME_PATH, TERSER_OPTIONS, buildTreatmentRecordPage }
