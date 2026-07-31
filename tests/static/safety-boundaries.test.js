const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '../..')
const verifierPath = path.join(projectRoot, 'scripts/verify-miniprogram.js')
const { scanMiniProgram } = require('../../scripts/verify-miniprogram')

function makeFixture() {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-safety-'))
  fs.cpSync(path.join(projectRoot, 'project.config.json'), path.join(fixtureRoot, 'project.config.json'))
  fs.cpSync(path.join(projectRoot, 'miniprogram'), path.join(fixtureRoot, 'miniprogram'), { recursive: true })
  return fixtureRoot
}

function removeFixture(fixtureRoot) {
  fs.rmSync(fixtureRoot, { recursive: true, force: true })
}

test('registered mini-program UI exposes required boundaries without out-of-scope controls', () => {
  const result = scanMiniProgram(projectRoot)

  assert.deepEqual(result.missingRequiredCopy, [])
  assert.deepEqual(result.forbiddenCopy, [])
  assert.deepEqual(result.registeredPages, [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/progress/progress',
    'pages/companion/companion'
  ])
  assert.equal(result.registeredComponents.length, 5)
  assert.equal(result.assets.length, 3)
})

test('scanner reports an available forbidden control in a registered page fixture', () => {
  const fixtureRoot = makeFixture()
  try {
    const fixturePage = path.join(fixtureRoot, 'miniprogram/pages/journey/journey.wxml')
    fs.appendFileSync(fixturePage, '\n<button bindtap="openChat">私聊</button>\n')

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.deepEqual(result.forbiddenCopy, ['私聊'])
    assert.match(result.errors.join('\n'), /Forbidden available UI control: 私聊/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner rejects a component inventory that is not registered by the five pages', () => {
  const fixtureRoot = makeFixture()
  try {
    const pageConfig = path.join(fixtureRoot, 'miniprogram/pages/onboarding/onboarding.json')
    const config = JSON.parse(fs.readFileSync(pageConfig, 'utf8'))
    delete config.usingComponents['privacy-card']
    fs.writeFileSync(pageConfig, JSON.stringify(config))

    const result = scanMiniProgram(fixtureRoot, { prototypeManifest: {} })

    assert.match(result.errors.join('\n'), /Registered components must be exactly the five MVP components/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('scanner detects prototype PNG tampering against an injected immutable manifest', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-prototype-'))
  try {
    const relativeFile = 'prototypes/mvp/mobile/reference.png'
    const target = path.join(fixtureRoot, relativeFile)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, 'changed-by-fixture')
    const expectedHash = crypto.createHash('sha256').update('accepted-at-779aad8').digest('hex')

    const result = scanMiniProgram(fixtureRoot, {
      inspectMiniProgram: false,
      prototypeManifest: { [relativeFile]: expectedHash }
    })

    assert.match(result.errors.join('\n'), /Prototype SHA-256 mismatch: prototypes\/mvp\/mobile\/reference\.png/)
  } finally {
    removeFixture(fixtureRoot)
  }
})

test('verifier CLI prints deterministic handoff counts and pass result', () => {
  const run = spawnSync(process.execPath, [verifierPath], {
    cwd: projectRoot,
    encoding: 'utf8'
  })

  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /^pages=5$/m)
  assert.match(run.stdout, /^components=5$/m)
  assert.match(run.stdout, /^assets=3$/m)
  assert.match(run.stdout, /^package_bytes=\d+$/m)
  assert.match(run.stdout, /^prototype_assets=17$/m)
  assert.match(run.stdout, /^RESULT=PASS$/m)
})
