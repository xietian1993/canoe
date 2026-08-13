const test = require('node:test')
const assert = require('node:assert/strict')

const {
  drawSleepTrendCanvas,
  drawWeightTrendCanvas,
  groupContiguousWeightPoints,
  selectWellnessCanvas
} = require('../../miniprogram/subpackages/wellness/services/wellness-chart-canvas')

function recordingCanvas({ width = 300, height = 160, pixelRatio = 2 } = {}) {
  const operations = []
  const context = {
    operations,
    clearRect(...args) { operations.push(['clearRect', ...args]) },
    fillRect(...args) { operations.push(['fillRect', ...args]) },
    beginPath() { operations.push(['beginPath']) },
    moveTo(...args) { operations.push(['moveTo', ...args]) },
    lineTo(...args) { operations.push(['lineTo', ...args]) },
    arc(...args) { operations.push(['arc', ...args]) },
    closePath() { operations.push(['closePath']) },
    stroke() { operations.push(['stroke']) },
    fill() { operations.push(['fill']) },
    scale(...args) { operations.push(['scale', ...args]) }
  }
  const node = { getContext: () => context }
  return { result: { node, width, height, pixelRatio }, node, context }
}

test('groups only adjacent recorded weight points for line and watercolor continuity', () => {
  assert.deepEqual(
    groupContiguousWeightPoints([{ index: 0 }, { index: 2 }, { index: 3 }]).map((group) => group.map((point) => point.index)),
    [[0], [2, 3]]
  )
})

test('draws missing-separated weight points without crossing line or watercolor fill and highlights one date', () => {
  const canvas = recordingCanvas()
  const geometry = drawWeightTrendCanvas(canvas.result, [
    { localDate: '2026-08-11', state: 'recorded', value: 60 },
    { localDate: '2026-08-12', state: 'missing', value: null },
    { localDate: '2026-08-13', state: 'recorded', value: 60.5 }
  ], { highlightedDate: '2026-08-13' })

  assert.equal(canvas.node.width, 600)
  assert.equal(canvas.node.height, 320)
  assert.deepEqual(canvas.context.operations.find(([operation]) => operation === 'scale'), ['scale', 2, 2])
  assert.equal(geometry.lineSegments.length, 0)
  assert.equal(geometry.points.filter((point) => point.highlighted).length, 1)
})

test('draws sleep bars with logical geometry on a pixel-ratio Canvas surface', () => {
  const canvas = recordingCanvas({ width: 240, height: 120, pixelRatio: 3 })
  const geometry = drawSleepTrendCanvas(canvas.result, [
    { localDate: '2026-08-13', state: 'recorded', totalMinutes: 480 }
  ])

  assert.equal(canvas.node.width, 720)
  assert.equal(canvas.node.height, 360)
  assert.equal(geometry.width, 240)
  assert.equal(geometry.height, 120)
  assert.equal(geometry.bars.length, 1)
  assert.deepEqual(canvas.context.operations.at(-1), ['fillRect', 104, 16, 32, 84])
})

test('reports controlled Canvas failures and selects a node-backed Canvas surface', async () => {
  const noContextCanvas = { node: {}, width: 300, height: 160, pixelRatio: 2 }
  assert.throws(() => drawWeightTrendCanvas(noContextCanvas, []), /Canvas unavailable/)

  const previousWx = global.wx
  const canvas = recordingCanvas()
  global.wx = {
    createSelectorQuery() {
      return {
        select(selector) {
          assert.equal(selector, '#weightTrendCanvas')
          return this
        },
        fields(fields, callback) {
          assert.deepEqual(fields, { node: true, size: true })
          this.callback = callback
          return this
        },
        exec() { this.callback(canvas.result) }
      }
    }
  }
  try {
    assert.equal(await selectWellnessCanvas('weightTrendCanvas'), canvas.result)
  } finally {
    if (previousWx === undefined) delete global.wx
    else global.wx = previousWx
  }
})
