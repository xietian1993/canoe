const test = require('node:test')
const assert = require('node:assert/strict')
const { getAllScienceArticles } = require('../../miniprogram/content/science')
const { EXTENDED_READING } = require('../../miniprogram/content/science/science-sources')

test('published science articles use distinct editorial introductions instead of the shared generator copy', () => {
  const articles = getAllScienceArticles()
  const descriptions = articles.map((article) => article.description)

  assert.equal(articles.length, 61)
  assert.equal(new Set(descriptions).size, 61)
  for (const article of articles) {
    assert.equal(article.description.includes('用几分钟了解'), false)
    assert.equal(article.oneMinuteSummary.includes('科普资料介绍一般规律，不能替代个人检查解读。'), false)
    assert.equal(article.oneMinuteSummary.includes('把不确定的地方记下来，与负责你的医护团队逐项确认。'), false)
    assert.equal(article.contentVersion, '1.1.0')
    assert.equal(article.reviewedAt, '2026-08-05')
  }
})

test('published science paragraphs carry their public-source attribution inline', () => {
  const paragraphs = getAllScienceArticles().flatMap((article) => article.sections.flatMap((section) => section.paragraphs))

  assert.ok(paragraphs.length >= 180)
  for (const paragraph of paragraphs) {
    assert.match(paragraph, /（来源：.+《.+》）$/)
  }
})

test('the book remains extended reading rather than an unlabelled source of copied text', () => {
  assert.deepEqual(EXTENDED_READING, [{
    title: '她说：菠萝解密乳腺癌',
    author: '李治中（菠萝）',
    publisher: '清华大学出版社',
    year: 2019,
    usage: '延伸阅读与选题参考；如使用必要短引，会紧邻标注书名与页码'
  }])
})
