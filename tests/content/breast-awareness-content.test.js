const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  AWARENESS_ARTICLES,
  getAwarenessArticles,
  getAwarenessArticleById
} = require('../../miniprogram/subpackages/breast-awareness/content')
const { getAwarenessSource } = require('../../miniprogram/subpackages/breast-awareness/sources')

const projectRoot = path.resolve(__dirname, '../..')
const illustrationRoot = path.join(
  projectRoot,
  'miniprogram/subpackages/breast-awareness/assets/illustrations'
)
const attributionPath = path.join(illustrationRoot, 'ATTRIBUTION.md')

const ARTICLE_IDS = [
  'daily-changes',
  'self-awareness-boundaries',
  'screening-and-symptoms',
  'lumps-and-fibroadenoma',
  'dense-breasts-and-imaging',
  'when-to-make-an-appointment',
  'prepare-for-consultation',
  'modifiable-risk',
  'risk-and-genetics',
  'breast-pain-cycles',
  'nipple-changes',
  'skin-appearance-changes',
  'cysts-and-common-wording',
  'birads-boundaries',
  'life-stage-changes',
  'follow-up-wording'
]

const REQUIRED_ARTICLE_FIELDS = [
  'id', 'title', 'category', 'summary', 'readMinutes',
  'oneMinute', 'sections', 'observeAndRecord', 'careGuidance',
  'doctorQuestions', 'discoverKeywords', 'illustration', 'sources', 'disclaimer'
]
const ILLUSTRATION_CAPTION = '医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。'

function nonEmptyText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function assertNonEmptyTextArray(value, label) {
  assert.ok(Array.isArray(value), `${label} must be an array`)
  assert.ok(value.length > 0, `${label} must not be empty`)
  assert.ok(value.every(nonEmptyText), `${label} must only contain non-empty text`)
}

function readJpegDimensions(filePath) {
  const bytes = fs.readFileSync(filePath)
  assert.ok(bytes.length >= 4, `${filePath} must contain a complete JPEG`)
  assert.equal(bytes[0], 0xff, `${filePath} must start with a JPEG marker`)
  assert.equal(bytes[1], 0xd8, `${filePath} must start with a JPEG marker`)

  const startOfFrameMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
    0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf
  ])
  let offset = 2
  while (offset + 3 < bytes.length) {
    assert.equal(bytes[offset], 0xff, `${filePath} has an invalid JPEG segment`)
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    const marker = bytes[offset]
    offset += 1
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue

    assert.ok(offset + 2 <= bytes.length, `${filePath} has a truncated JPEG segment`)
    const segmentLength = bytes.readUInt16BE(offset)
    assert.ok(segmentLength >= 2 && offset + segmentLength <= bytes.length, `${filePath} has an invalid JPEG segment length`)
    if (startOfFrameMarkers.has(marker)) {
      assert.ok(segmentLength >= 7, `${filePath} has a truncated JPEG frame`)
      return {
        width: bytes.readUInt16BE(offset + 5),
        height: bytes.readUInt16BE(offset + 3)
      }
    }
    offset += segmentLength
  }

  assert.fail(`${filePath} has no supported JPEG frame marker`)
}

test('awareness library publishes the sixteen stable, uniquely titled topics', () => {
  assert.equal(AWARENESS_ARTICLES.length, 16)
  assert.deepEqual(AWARENESS_ARTICLES.map(({ id }) => id), ARTICLE_IDS)
  assert.equal(new Set(AWARENESS_ARTICLES.map(({ title }) => title)).size, 16)
})

test('every awareness article provides the complete layered reading contract', () => {
  const articles = getAwarenessArticles()
  assert.equal(articles.length, 16)

  for (const article of articles) {
    for (const field of REQUIRED_ARTICLE_FIELDS) {
      assert.notEqual(article[field], undefined, `${article.id}.${field}`)
    }
    assert.ok(nonEmptyText(article.title), `${article.id}.title`)
    assert.ok(nonEmptyText(article.category), `${article.id}.category`)
    assert.ok(nonEmptyText(article.summary), `${article.id}.summary`)
    assert.ok(Number.isInteger(article.readMinutes), `${article.id}.readMinutes`)
    assert.ok(article.readMinutes >= 2 && article.readMinutes <= 15, `${article.id}.readMinutes`)
    assertNonEmptyTextArray(article.oneMinute, `${article.id}.oneMinute`)
    assertNonEmptyTextArray(article.observeAndRecord, `${article.id}.observeAndRecord`)
    assert.ok(Array.isArray(article.sections) && article.sections.length > 0, `${article.id}.sections`)
    for (const [index, section] of article.sections.entries()) {
      assert.match(section.sectionId, /^[a-z][a-z0-9-]{2,63}$/, `${article.id}.sections[${index}].sectionId`)
      assert.ok(nonEmptyText(section.title), `${article.id}.sections[${index}].title`)
      assertNonEmptyTextArray(section.paragraphs, `${article.id}.sections[${index}].paragraphs`)
      assertNonEmptyTextArray(section.bullets, `${article.id}.sections[${index}].bullets`)
    }
    assert.ok(article.careGuidance && typeof article.careGuidance === 'object', `${article.id}.careGuidance`)
    assertNonEmptyTextArray(article.careGuidance.appointment, `${article.id}.careGuidance.appointment`)
    assertNonEmptyTextArray(article.careGuidance.urgent, `${article.id}.careGuidance.urgent`)
    assert.ok(Array.isArray(article.doctorQuestions) && article.doctorQuestions.length >= 2, `${article.id}.doctorQuestions`)
    assert.ok(article.doctorQuestions.every(nonEmptyText), `${article.id}.doctorQuestions`)
    assert.ok(Array.isArray(article.discoverKeywords) && article.discoverKeywords.length > 0, `${article.id}.discoverKeywords`)
    assert.ok(nonEmptyText(article.disclaimer) && article.disclaimer.includes('不能替代'), `${article.id}.disclaimer`)
  }
})

test('every article resolves complete traceable authoritative sources', () => {
  const officialHosts = new Set([
    'www.nhc.gov.cn', 'www.who.int', 'cdn.who.int', 'www.cancer.gov',
    'www.cdc.gov', 'www.acr.org', 'cs.acr.org', 'www.cancer.org', 'www.nhs.uk'
  ])

  for (const article of getAwarenessArticles()) {
    assert.ok(Array.isArray(article.sources) && article.sources.length > 0, `${article.id}.sources`)
    for (const source of article.sources) {
      assert.ok(nonEmptyText(source.institution), `${article.id}.source.institution`)
      assert.ok(nonEmptyText(source.title), `${article.id}.source.title`)
      assert.ok(Number.isInteger(source.year), `${article.id}.source.year`)
      assert.match(source.url, /^https:\/\//, `${article.id}.source.url`)
      assert.match(source.accessedAt, /^\d{4}-\d{2}-\d{2}$/, `${article.id}.source.accessedAt`)
      assert.ok(nonEmptyText(source.sourceType), `${article.id}.source.sourceType`)
      assert.ok(officialHosts.has(new URL(source.url).hostname), `${article.id}: ${source.url}`)
    }
  }
})

test('NCI diagnosis source keeps the exact official page title', () => {
  assert.equal(getAwarenessSource('nci-breast-diagnosis').title, 'How Is Breast Cancer Diagnosed?')
})

test('every article ships a bounded local jpg with a traceable authorization record', () => {
  assert.ok(fs.existsSync(attributionPath), attributionPath)
  const attributionLines = fs.readFileSync(attributionPath, 'utf8').split(/\r?\n/)

  for (const article of getAwarenessArticles()) {
    assert.match(
      article.illustration.src,
      /^\/subpackages\/breast-awareness\/assets\/illustrations\/[a-z-]+\.jpg$/
    )
    assert.equal(article.illustration.caption, ILLUSTRATION_CAPTION)
    assert.ok(article.illustration.alt.length > 12, `${article.id}.illustration.alt`)
    assert.equal(/确诊|癌症|恶性|高风险|低风险|每年|每\d+个月/.test(article.illustration.alt), false)

    const filename = path.basename(article.illustration.src)
    const assetPath = path.join(illustrationRoot, filename)
    assert.ok(fs.existsSync(assetPath), assetPath)
    const bytes = fs.statSync(assetPath).size
    assert.ok(bytes >= 10 * 1024, `${filename} is too small to be a readable illustration`)
    assert.ok(bytes < 300 * 1024, `${filename} exceeds the per-image package budget`)
    assert.deepEqual(readJpegDimensions(assetPath), { width: 640, height: 480 }, filename)

    const attributionLine = attributionLines.find((line) => line.includes(`\`${filename}\``))
    assert.ok(attributionLine, `${filename} missing from ATTRIBUTION.md`)
    assert.match(attributionLine, /https:\/\//, `${filename} needs an original source URL`)
    assert.match(attributionLine, /世界卫生组织|国家卫生健康委员会|美国国家癌症研究所|美国疾病控制与预防中心|美国放射学会|美国癌症协会|英国国家医疗服务体系/)
    assert.match(attributionLine, /公有领域|允许再分发|依据来源概念重绘/)
  }
})

test('article reads and lookup results are defensive copies', () => {
  assert.equal(typeof getAwarenessArticleById, 'function')
  const articles = getAwarenessArticles()
  articles[0].title = 'changed'
  articles[0].oneMinute[0] = 'changed'
  articles[0].careGuidance.appointment[0] = 'changed'
  articles[0].illustration.alt = 'changed'
  articles[0].sources[0].title = 'changed'

  const fresh = getAwarenessArticleById('daily-changes')
  assert.ok(fresh)
  assert.notEqual(fresh.title, 'changed')
  assert.notEqual(fresh.oneMinute[0], 'changed')
  assert.notEqual(fresh.careGuidance.appointment[0], 'changed')
  assert.notEqual(fresh.illustration.alt, 'changed')
  assert.notEqual(fresh.sources[0].title, 'changed')

  fresh.sections[0].paragraphs[0] = 'changed again'
  assert.notEqual(getAwarenessArticleById('daily-changes').sections[0].paragraphs[0], 'changed again')
  assert.equal(getAwarenessArticleById('unknown-topic'), null)
  assert.equal(getAwarenessArticleById(null), null)
  assert.equal(getAwarenessArticleById('__proto__'), null)
})

test('awareness discovery keywords stay unique and point to real article sections', () => {
  const keywords = getAwarenessArticles().flatMap((article) => (
    article.discoverKeywords.map((keyword) => ({ article, keyword }))
  ))
  assert.equal(new Set(keywords.map(({ keyword }) => keyword.id)).size, keywords.length)

  for (const { article, keyword } of keywords) {
    assert.match(keyword.id, /^[a-z0-9-]+$/)
    assert.ok(nonEmptyText(keyword.label))
    assert.ok(article.sections.some((section) => section.sectionId === keyword.sectionId))
  }
})

test('BI-RADS follow-up copy limits biopsy to clinically indicated cancer confirmation', () => {
  const article = getAwarenessArticleById('birads-boundaries')
  const copy = article.sections.flatMap((section) => section.paragraphs).join('')

  assert.doesNotMatch(copy, /(?:只有|仅有)病理检查.{0,20}(?:确认|判断)组织性质/)
  assert.doesNotMatch(copy, /所有.{0,12}组织性质.{0,12}(?:必须|只能|只有).{0,12}病理/)
  assert.match(
    copy,
    /当影像仍需确认或排除乳腺癌时，医生可能建议活检；是否需要取样应结合完整影像和临床评估决定。/
  )
})

test('medical safety scan rejects diagnosis, risk grading, fixed schedules, automatic BI-RADS readings, and food cures', () => {
  const copy = JSON.stringify(getAwarenessArticles())
  const prohibited = [
    /你(?:是|属于|已被判定为).{0,8}(?:癌症|乳腺癌|高风险|低风险)/,
    /(?:一定|肯定|就是).{0,4}(?:乳腺癌|良性|恶性)/,
    /(?:建议|必须|应该).{0,8}每(?:年|两年|\d+个月).{0,8}(?:筛查|乳腺X线|乳腺 X 线|超声|复查)/,
    /BI-RADS\s*[0-6].{0,12}(?:就是癌|一定是|自动说明|直接说明)/i,
    /豆浆.{0,8}(?:致癌|导致乳腺癌)/,
    /(?:食物|菌菇).{0,10}抑制.{0,6}雌激素/,
    /(?:补品|保健品).{0,8}(?:可以|能够).{0,8}(?:预防|治疗|治愈).{0,8}(?:癌症|乳腺癌)/
  ]

  for (const expression of prohibited) {
    assert.equal(expression.test(copy), false, expression.toString())
  }
  assert.match(copy, /自我观察不是筛查/)
  assert.match(copy, /BI-RADS/)
  assert.match(copy, /不能替代医生/)
})
