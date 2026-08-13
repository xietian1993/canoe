const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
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
    '../../../../services/science-section-navigation',
    '../../../../repositories/pet-repository',
    '../../content/index',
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
  assert.match(wxml, /wx:for="\{\{item\.matchTextSegments\}\}"/)
  assert.match(wxml, /science-library-search__match-fragment--matched/)
  assert.match(wxml, /viewState === 'no-results'/)
  assert.match(wxml, /viewState === 'error'/)
  assert.match(wxml, /bindtap="onRetry"/)
  assert.match(wxml, /一般健康科普|不能替代医疗团队/)
  assert.match(wxml, /<font-size-control/)
  const matched = ruleBody(read(SEARCH_ROOT, 'wxss'), '.science-library-search__match-fragment--matched')
  assert.match(matched, /font-weight\s*:\s*(?:600|700|bold)/)
  assert.match(matched, /background\s*:/)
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

function escaped(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function ruleBody(styles, selector) {
  return styles.match(new RegExp(`${escaped(selector)}\\s*\\{([^}]*)\\}`, 's'))?.[1] || ''
}

function mediaBody(styles) {
  const start = styles.search(/@media\s*\(max-width\s*:\s*500px\)\s*\{/)
  return start < 0 ? '' : styles.slice(start)
}

function assertDeclarations(body, declarations, label) {
  for (const [property, value] of declarations) {
    assert.match(body, new RegExp(`${escaped(property)}\\s*:\\s*${escaped(value)}`), `${label}: ${property}`)
  }
}

function assertFontTokens(selector, declarations, label) {
  assertDeclarations(ruleBody(APP_STYLES, selector), declarations, label)
}

function assertSearchFlowContract() {
  const wxml = read(SEARCH_ROOT, 'wxml')
  const wxss = read(SEARCH_ROOT, 'wxss')
  const result = ruleBody(wxss, '.science-library-search__result')
  const buttonGroup = wxss.match(/\.science-library-search__submit[^\{]*\{([^}]*)\}/s)?.[1] || ''
  const tagGroup = wxss.match(/\.science-library-search__tag[^\{]*\{([^}]*)\}/s)?.[1] || ''

  assert.match(read(SEARCH_ROOT, 'js'), /withFontSizePreference/)
  assert.match(wxml, /<view\s+class="science-library-search \{\{fontSizeClass\}\}"/)
  assert.doesNotMatch(wxml, /\bscroll-x=/)
  assert.doesNotMatch(wxss, /overflow-x\s*:\s*(?:auto|scroll)/)
  assert.doesNotMatch(wxss, /white-space\s*:\s*nowrap/)
  assertDeclarations(ruleBody(wxss, '.science-library-search'), [
    ['box-sizing', 'border-box'], ['overflow-x', 'hidden']
  ], 'root flow')
  assert.match(wxss, /\.science-library-search__[^\{]*\.science-library-search__result[^\{]*\{[^}]*min-width\s*:\s*0/s)
  assertDeclarations(result, [
    ['display', 'block'],
    ['box-sizing', 'border-box'],
    ['width', '100%'],
    ['height', 'auto'],
    ['min-height', '88rpx'],
    ['white-space', 'normal'],
    ['overflow-wrap', 'anywhere']
  ], 'result card flow')
  assertDeclarations(ruleBody(wxss, '.science-library-search__search-row'), [
    ['display', 'flex'], ['flex-wrap', 'wrap']
  ], 'search action row')
  assert.match(wxss, /\.science-library-search__examples,\s*\.science-library-search__topics\s*\{[^}]*display\s*:\s*flex[^}]*flex-wrap\s*:\s*wrap/s)
  assert.match(wxss, /\.science-library-search__result-meta\s*\{[^}]*display\s*:\s*flex[^}]*flex-wrap\s*:\s*wrap/s)
  assertDeclarations(buttonGroup, [
    ['min-height', '88rpx'], ['white-space', 'normal'], ['overflow-wrap', 'anywhere']
  ], 'search buttons wrap')
  assertDeclarations(tagGroup, [
    ['max-width', '100%'], ['white-space', 'normal'], ['overflow-wrap', 'anywhere']
  ], 'result tags wrap')
}

function assertNarrowSearchContract() {
  const narrow = mediaBody(read(SEARCH_ROOT, 'wxss'))
  assert.notEqual(narrow, '', 'narrow media block exists')
  assert.match(narrow, /\.science-library-search__search-row\s*\{[^}]*flex-direction\s*:\s*column/s)
  assert.match(narrow, /\.science-library-search__results,\s*\.science-library-search__result\s*\{[^}]*width\s*:\s*100%/s)
  assert.match(narrow, /\.science-library-search__examples,\s*\.science-library-search__topics\s*\{[^}]*flex-direction\s*:\s*column/s)
  assert.match(narrow, /\.science-library-search__submit,\s*\.science-library-search__example,\s*\.science-library-search__topic\s*\{[^}]*width\s*:\s*100%[^}]*flex-basis\s*:\s*100%/s)
  assert.match(narrow, /\.science-library-search__result-meta\s*\{[^}]*align-items\s*:\s*flex-start/s)
}

function assertArticleStaticContract() {
  const js = read(ARTICLE_ROOT, 'js')
  const wxml = read(ARTICLE_ROOT, 'wxml')
  const wxss = read(ARTICLE_ROOT, 'wxss')
  assert.match(js, /withFontSizePreference/)
  assert.match(wxml, /<view\s+class="science-library-article \{\{fontSizeClass\}\}"/)
  assert.doesNotMatch(wxml, /\bscroll-x=/)
  assert.doesNotMatch(wxss, /overflow-x\s*:\s*(?:auto|scroll)/)
  assert.doesNotMatch(wxss, /white-space\s*:\s*nowrap/)
  assertDeclarations(ruleBody(wxss, '.science-library-article'), [
    ['box-sizing', 'border-box'], ['overflow-x', 'hidden']
  ], 'article root flow')
  assert.match(wxss, /\.science-library-article__[^\{]*\.science-article-view\s*\{[^}]*min-width\s*:\s*0/s)
  assert.match(mediaBody(wxss), /\.science-library-article\s*\{[^}]*padding-right\s*:\s*24rpx[^}]*padding-left\s*:\s*24rpx/s)
}

test('science library search supports standard text on a regular viewport', () => {
  assertSearchFlowContract()
  assertFontTokens('page', [
    ['--font-24', '24rpx'], ['--font-31', '31rpx'], ['--font-50', '50rpx']
  ], 'standard regular tokens')
})

test('science library search supports large text on a regular viewport', () => {
  assertSearchFlowContract()
  assertFontTokens('.font-size--large', [
    ['--font-24', '28rpx'], ['--font-31', '36rpx'], ['--font-50', '58rpx']
  ], 'large regular tokens')
})

test('science library search supports extra-large text on a regular viewport', () => {
  assertSearchFlowContract()
  assertFontTokens('.font-size--extra-large', [
    ['--font-24', '31rpx'], ['--font-31', '40rpx'], ['--font-50', '65rpx']
  ], 'extra-large regular tokens')
})

test('science library search supports standard text on a narrow viewport', () => {
  assertSearchFlowContract()
  assertNarrowSearchContract()
  assertFontTokens('page', [
    ['--font-24', '24rpx'], ['--font-31', '31rpx'], ['--font-50', '50rpx']
  ], 'standard narrow tokens')
})

test('science library search supports large text on a narrow viewport', () => {
  assertSearchFlowContract()
  assertNarrowSearchContract()
  assertFontTokens('.font-size--large', [
    ['--font-24', '28rpx'], ['--font-31', '36rpx'], ['--font-50', '58rpx']
  ], 'large narrow tokens')
})

test('science library search supports extra-large text on a narrow viewport', () => {
  assertSearchFlowContract()
  assertNarrowSearchContract()
  assertFontTokens('.font-size--extra-large', [
    ['--font-24', '31rpx'], ['--font-31', '40rpx'], ['--font-50', '65rpx']
  ], 'extra-large narrow tokens')
})

test('science library article keeps the shared flow contract at every supported size and width', () => {
  assertArticleStaticContract()
  assertFontTokens('page', [['--font-24', '24rpx']], 'article standard token')
  assertFontTokens('.font-size--large', [['--font-24', '28rpx']], 'article large token')
  assertFontTokens('.font-size--extra-large', [['--font-24', '31rpx']], 'article extra-large token')
})
