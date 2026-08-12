const test = require('node:test')
const assert = require('node:assert/strict')

const {
  CATALOG_ITEMS,
  CATALOG_SOURCES,
  CATALOG_VERSION
} = require('../../miniprogram/data/treatment-record-catalog')
const {
  buildCatalogSections,
  findCatalogItem
} = require('../../miniprogram/domain/treatment-catalog')

test('catalog entries are versioned, immutable and traceable to official sources', () => {
  assert.equal(CATALOG_VERSION, 'breast-cancer-cn-v2')
  assert.ok(CATALOG_ITEMS.length >= 30)
  assert.ok(Object.isFrozen(CATALOG_ITEMS))
  assert.ok(CATALOG_SOURCES.some((source) => source.sourceId === 'nhc-breast-cancer-2022'))
  assert.ok(CATALOG_SOURCES.some((source) => source.sourceId === 'nhc-oncology-quality-2023'))

  for (const item of CATALOG_ITEMS) {
    assert.equal(item.catalogVersion, CATALOG_VERSION)
    assert.match(item.itemId, /^[a-z0-9][a-z0-9-]{2,79}$/)
    assert.ok(item.sourceIds.includes('nhc-breast-cancer-2022'))
    assert.ok(item.label)
    assert.ok(['medication', 'examination', 'treatment', 'surgery'].includes(item.type))
    assert.ok(Array.isArray(item.aliases))
    assert.ok(Array.isArray(item.stageIds))
  }
})

test('catalog includes common injection shortcuts, named therapies and supportive injections', () => {
  const expected = new Map([
    ['med-endocrine-ovarian-suppression-injection', '卵巢功能抑制针'],
    ['med-endocrine-leuprorelin', '亮丙瑞林'],
    ['med-endocrine-triptorelin', '曲普瑞林'],
    ['med-targeted-her2-injection-infusion', 'HER2 靶向注射或输注'],
    ['med-support-pegfilgrastim', '长效升白针（聚乙二醇化 G-CSF 类）'],
    ['med-support-filgrastim', '短效升白针（G-CSF 类）']
  ])

  for (const [itemId, label] of expected) {
    const entry = findCatalogItem(itemId)
    assert.equal(entry && entry.label, label, itemId)
    assert.equal(entry && entry.type, 'medication')
  }
  assert.ok(findCatalogItem('med-endocrine-goserelin').aliases.includes('肚皮针'))
  assert.ok(findCatalogItem('med-endocrine-fulvestrant').aliases.includes('氟维司群注射'))
})

test('catalog includes infusion port and central line maintenance under treatment', () => {
  const port = findCatalogItem('treatment-port-maintenance')
  const central = findCatalogItem('treatment-central-line-maintenance')

  assert.equal(port.label, '输液港维护')
  assert.ok(port.aliases.includes('PORT维护'))
  assert.equal(central.label, 'PICC/CVC 维护')
  assert.ok(central.aliases.includes('中心静脉导管维护'))
  assert.equal(port.type, 'treatment')
  assert.equal(central.type, 'treatment')
})

test('expanded injection and access items remain traceable to public authoritative sources', () => {
  const sourceIds = CATALOG_SOURCES.map((source) => source.sourceId)
  assert.ok(sourceIds.includes('nci-breast-cancer-drugs'))
  assert.ok(sourceIds.includes('nci-breast-hormone-therapy'))
  assert.ok(sourceIds.includes('nci-cancer-drug-index'))
  assert.ok(sourceIds.includes('nhc-vascular-access-care-2023'))

  const leuprorelin = findCatalogItem('med-endocrine-leuprorelin')
  assert.ok(leuprorelin.sourceIds.includes('nci-breast-hormone-therapy'))
  assert.ok(!leuprorelin.sourceIds.includes('nci-breast-cancer-drugs'))

  const triptorelin = findCatalogItem('med-endocrine-triptorelin')
  assert.ok(!triptorelin.sourceIds.includes('nci-breast-cancer-drugs'))

  for (const itemId of ['med-support-pegfilgrastim', 'med-support-filgrastim']) {
    const entry = findCatalogItem(itemId)
    assert.ok(entry.sourceIds.includes('nci-cancer-drug-index'), itemId)
    assert.ok(!entry.sourceIds.includes('nci-breast-cancer-drugs'), itemId)
  }

  const port = findCatalogItem('treatment-port-maintenance')
  assert.ok(port.sourceIds.includes('nhc-vascular-access-care-2023'))
})

test('recent and stage groups precede all items and manual entry is always last', () => {
  const sections = buildCatalogSections({
    type: 'examination',
    stageId: 'diagnosis-understanding',
    recentItemIds: ['exam-blood-routine'],
    query: ''
  })

  assert.equal(sections[0].id, 'recent')
  assert.equal(sections[0].items[0].itemId, 'exam-blood-routine')
  assert.equal(sections.at(-1).id, 'manual')
  assert.equal(sections.at(-1).items[0].itemId, null)

  const ids = sections.slice(0, -1).flatMap((section) => section.items.map((item) => item.itemId))
  assert.equal(new Set(ids).size, ids.length)
})

test('stage affects ordering without removing choices', () => {
  const staged = buildCatalogSections({
    type: 'surgery',
    stageId: 'surgery-recovery',
    recentItemIds: [],
    query: ''
  })
  const unstaged = buildCatalogSections({
    type: 'surgery',
    stageId: null,
    recentItemIds: [],
    query: ''
  })

  const stagedIds = staged.slice(0, -1).flatMap((section) => section.items.map((item) => item.itemId)).sort()
  const unstagedIds = unstaged.slice(0, -1).flatMap((section) => section.items.map((item) => item.itemId)).sort()
  assert.deepEqual(stagedIds, unstagedIds)
})

test('HER2 search matches aliases and keeps the manual fallback', () => {
  const sections = buildCatalogSections({
    type: 'examination',
    stageId: null,
    recentItemIds: [],
    query: 'HER2'
  })

  assert.ok(sections.flatMap((section) => section.items).some((item) => item.label.includes('HER2')))
  assert.equal(sections.at(-1).items[0].label, '没有找到，手动填写')
})

test('lookup returns the stable item while invalid inputs return no recommendation', () => {
  const item = findCatalogItem('med-endocrine-letrozole')
  assert.equal(item.label, '来曲唑')
  assert.equal(findCatalogItem('unknown'), null)
  assert.deepEqual(buildCatalogSections({
    type: 'emotion', stageId: null, recentItemIds: [], query: ''
  }), [{
    id: 'manual',
    title: '手动填写',
    items: [{ itemId: null, label: '手动填写其他内容', manual: true }]
  }])
})

test('catalog stores no dose, regimen, suitability, ranking or recommendation fields', () => {
  const forbidden = ['dose', 'dosage', 'regimen', 'schedule', 'suitability', 'rank', 'recommendation']
  for (const item of CATALOG_ITEMS) {
    for (const field of forbidden) assert.equal(Object.hasOwn(item, field), false, `${item.itemId}:${field}`)
  }
})
