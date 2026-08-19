const fs = require('node:fs')
const path = require('node:path')
const { getAllScienceArticles } = require('../miniprogram/content/science')
const { getAwarenessArticles } = require('../miniprogram/subpackages/breast-awareness/content')
const { getScienceLibraryArticles } = require('../miniprogram/subpackages/science-library/content')
const { SEARCH_CONCEPTS } = require('../miniprogram/subpackages/science-library/content/search-concepts')
const { buildScienceSearchIndex } = require('../miniprogram/subpackages/science-library/domain/science-search')

const OUTPUT_PATH = path.resolve(__dirname, '../miniprogram/subpackages/science-library/generated/search-index.js')

function indent(level) {
  return '  '.repeat(level)
}

function serializeFrozen(value, level = 0) {
  if (Array.isArray(value)) {
    if (value.length === 0) return 'Object.freeze([])'
    const items = value.map((item) => `${indent(level + 1)}${serializeFrozen(item, level + 1)}`)
    return `Object.freeze([\n${items.join(',\n')}\n${indent(level)}])`
  }
  if (value && typeof value === 'object') {
    const entries = Object.keys(value).map((key) => (
      `${indent(level + 1)}${JSON.stringify(key)}: ${serializeFrozen(value[key], level + 1)}`
    ))
    return `Object.freeze({\n${entries.join(',\n')}\n${indent(level)}})`
  }
  return JSON.stringify(value)
}

function buildScienceSearchIndexSource() {
  const index = buildScienceSearchIndex(
    getAllScienceArticles(),
    getAwarenessArticles(),
    getScienceLibraryArticles(),
    SEARCH_CONCEPTS
  )
  return `module.exports = { SEARCH_INDEX: ${serializeFrozen(index)} }\n`
}

function writeScienceSearchIndex() {
  const source = buildScienceSearchIndexSource()
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true })
  fs.writeFileSync(OUTPUT_PATH, source)
  return source
}

if (require.main === module) writeScienceSearchIndex()

module.exports = { OUTPUT_PATH, buildScienceSearchIndexSource, writeScienceSearchIndex }
