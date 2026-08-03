const { CATALOG_ITEMS } = require('../data/treatment-record-catalog')

const SECTION_TITLES = Object.freeze({
  recent: '最近使用',
  stage: '当前阶段常见记录项',
  all: '全部常见项',
  manual: '手动填写'
})

function normalizeSearchText(value) {
  return typeof value === 'string'
    ? value.trim().toLocaleLowerCase().replace(/[\s_-]+/g, '')
    : ''
}

function findCatalogItem(itemId) {
  if (typeof itemId !== 'string') return null
  return CATALOG_ITEMS.find((item) => item.itemId === itemId) || null
}

function matchesQuery(item, normalizedQuery) {
  if (!normalizedQuery) return true
  return [item.label, ...item.aliases]
    .map(normalizeSearchText)
    .some((candidate) => candidate.includes(normalizedQuery))
}

function publicItem(item) {
  return {
    itemId: item.itemId,
    label: item.label,
    group: item.group,
    aliases: [...item.aliases]
  }
}

function makeSection(id, items) {
  return { id, title: SECTION_TITLES[id], items: items.map(publicItem) }
}

function buildCatalogSections({ type, stageId = null, recentItemIds = [], query = '' } = {}) {
  const normalizedQuery = normalizeSearchText(query)
  const eligible = CATALOG_ITEMS.filter((item) => item.type === type && matchesQuery(item, normalizedQuery))
  const eligibleById = new Map(eligible.map((item) => [item.itemId, item]))
  const used = new Set()
  const sections = []

  const recent = []
  for (const itemId of Array.isArray(recentItemIds) ? recentItemIds : []) {
    const found = eligibleById.get(itemId)
    if (!found || used.has(found.itemId)) continue
    used.add(found.itemId)
    recent.push(found)
  }
  if (recent.length) sections.push(makeSection('recent', recent))

  const stage = eligible.filter((item) => (
    !used.has(item.itemId) && typeof stageId === 'string' && item.stageIds.includes(stageId)
  ))
  for (const entry of stage) used.add(entry.itemId)
  if (stage.length) sections.push(makeSection('stage', stage))

  const all = eligible.filter((item) => !used.has(item.itemId))
  if (all.length) sections.push(makeSection('all', all))

  sections.push({
    id: 'manual',
    title: SECTION_TITLES.manual,
    items: [{
      itemId: null,
      label: normalizedQuery ? '没有找到，手动填写' : '手动填写实际发生的内容',
      manual: true
    }]
  })
  return sections
}

module.exports = {
  buildCatalogSections,
  findCatalogItem,
  normalizeSearchText
}
