const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { FONT_SIZE_LEVELS, fontSizeClassFor } = require('../../miniprogram/services/font-size-preference')

const ROOT = path.resolve(__dirname, '../..')
const MINI = path.join(ROOT, 'miniprogram')
const APP_STYLES = fs.readFileSync(path.join(MINI, 'app.wxss'), 'utf8')
const SEARCH_ROOT = path.join(MINI, 'subpackages/science-library/pages/search/search')
const ARTICLE_ROOT = path.join(MINI, 'subpackages/science-library/pages/article/article')

function read(root, extension) {
  return fs.readFileSync(`${root}.${extension}`, 'utf8')
}

function directRequires(source) {
  return Array.from(source.matchAll(/require\(['"]([^'"]+)['"]\)/g), (match) => match[1])
}

test('runtime imports stay inside the library package plus approved shared wrappers', () => {
  assert.deepEqual(directRequires(read(SEARCH_ROOT, 'js')), [
    '../../../../services/with-font-size-preference',
    '../../generated/search-index',
    '../../domain/science-search'
  ])
  assert.deepEqual(directRequires(read(ARTICLE_ROOT, 'js')), [
    '../../../../services/with-font-size-preference',
    '../../content',
    '../../content/sources'
  ])
})

test('science library pages register their actual shared component dependencies', () => {
  assert.deepEqual(JSON.parse(read(SEARCH_ROOT, 'json')).usingComponents, {
    'font-size-control': '/components/font-size-control/font-size-control'
  })
  assert.deepEqual(JSON.parse(read(ARTICLE_ROOT, 'json')).usingComponents, {
    'science-article-view': '/components/science-article-view/science-article-view',
    'font-size-control': '/components/font-size-control/font-size-control'
  })
})

test('search markup exposes the complete accessible search and recovery inventory', () => {
  const wxml = read(SEARCH_ROOT, 'wxml')
  assert.match(wxml, /<input[^>]+aria-label="搜索科学资料库"/s)
  assert.match(wxml, /<button[^>]+bindtap="onSearch"[^>]+aria-label="提交科学资料搜索"/s)
  assert.match(wxml, /示例问题/)
  assert.match(wxml, /wx:for="\{\{examples\}\}"/)
  assert.match(wxml, /wx:for="\{\{topics\}\}"/)
  assert.match(wxml, /aria-label="浏览主题：\{\{item\.label\}\}"/)
  assert.match(wxml, /science-library-search__result/)
  assert.match(wxml, /data-document-id="\{\{item\.documentId\}\}"/)
  assert.match(wxml, /data-section-id="\{\{item\.sectionId\}\}"/)
  assert.match(wxml, /匹配章节/)
  assert.match(wxml, /资料来源/)
  assert.match(wxml, /viewState === 'no-results'/)
  assert.match(wxml, /viewState === 'error'/)
  assert.match(wxml, /bindtap="onRetry"/)
  assert.match(wxml, /一般健康科普|不能替代医疗团队/)
  assert.match(wxml, /<font-size-control/)
})

test('article markup delegates reading to the stable shared article view', () => {
  const wxml = read(ARTICLE_ROOT, 'wxml')
  assert.match(wxml, /viewState === 'loading'/)
  assert.match(wxml, /viewState === 'ready'/)
  assert.match(wxml, /<science-article-view[^>]+class="science-article-view"/s)
  assert.match(wxml, /article="\{\{article\}\}"/)
  assert.match(wxml, /reduced-motion="\{\{reducedMotion\}\}"/)
  assert.match(wxml, /<font-size-control/)
  assert.doesNotMatch(wxml, /wx:for="\{\{article\.sections\}\}"/)
})

function assertResponsiveContract(root, rootClass, fontLevel, viewport) {
  const js = read(root, 'js')
  const wxml = read(root, 'wxml')
  const wxss = read(root, 'wxss')
  assert.match(js, /withFontSizePreference/)
  assert.match(wxml, new RegExp(`<view\\s+class="${rootClass} \\{\\{fontSizeClass\\}\\}"`))
  if (fontLevel !== 'standard') {
    assert.match(APP_STYLES, new RegExp(`\\.${fontSizeClassFor(fontLevel)}\\s*\\{`))
  }
  assert.doesNotMatch(wxml, /\bscroll-x=/)
  assert.doesNotMatch(wxss, /overflow-x\s*:\s*(?:auto|scroll)/)
  assert.doesNotMatch(wxss, /white-space\s*:\s*nowrap/)
  assert.match(wxss, new RegExp(`\\.${rootClass}\\s*\\{[^}]*box-sizing\\s*:\\s*border-box[^}]*overflow-x\\s*:\\s*hidden`, 's'))
  assert.match(wxss, /min-height\s*:\s*(?:88rpx|var\(--touch-target\))/)
  if (viewport === 'narrow') assert.match(wxss, /@media\s*\(max-width\s*:\s*500px\)/)
}

for (const fontLevel of FONT_SIZE_LEVELS) {
  for (const viewport of ['regular', 'narrow']) {
    test(`science library search supports ${fontLevel} text on a ${viewport} viewport`, () => {
      assertResponsiveContract(SEARCH_ROOT, 'science-library-search', fontLevel, viewport)
      const wxss = read(SEARCH_ROOT, 'wxss')
      assert.match(wxss, /\.science-library-search__topics\s*\{[^}]*flex-wrap\s*:\s*wrap/s)
      assert.match(wxss, /\.science-library-search__result\s*\{[^}]*min-height\s*:\s*(?:88rpx|var\(--touch-target\))[^}]*white-space\s*:\s*normal[^}]*overflow-wrap\s*:\s*anywhere/s)
      const resultRule = wxss.match(/\.science-library-search__result\s*\{([^}]*)\}/s)?.[1] || ''
      assert.doesNotMatch(resultRule, /(?:^|;)\s*height\s*:/)
    })

    test(`science library article supports ${fontLevel} text on a ${viewport} viewport`, () => {
      assertResponsiveContract(ARTICLE_ROOT, 'science-library-article', fontLevel, viewport)
    })
  }
}
