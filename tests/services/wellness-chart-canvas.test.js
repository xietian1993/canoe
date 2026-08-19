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
  let fillStyle = ''
  let strokeStyle = ''
  let textAlign = 'start'
  const context = {
    operations,
    get fillStyle() { return fillStyle },
    set fillStyle(value) { fillStyle = value },
    get strokeStyle() { return strokeStyle },
    set strokeStyle(value) { strokeStyle = value },
    get textAlign() { return textAlign },
    set textAlign(value) { textAlign = value },
    clearRect(...args) { operations.push(['clearRect', ...args]) },
    fillRect(...args) { operations.push(['fillRect', ...args]) },
    beginPath() { operations.push(['beginPath']) },
    moveTo(...args) { operations.push(['moveTo', ...args]) },
    lineTo(...args) { operations.push(['lineTo', ...args]) },
    arc(...args) { operations.push(['arc', ...args]) },
    closePath() { operations.push(['closePath']) },
    stroke() { operations.push(['stroke', strokeStyle]) },
    fill() { operations.push(['fill', fillStyle]) },
    fillText(...args) { operations.push(['fillText', ...args, fillStyle, textAlign]) },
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

test('keeps single, equal and missing-separated weights factual without direction colors', () => {
  const single = recordingCanvas()
  const singleGeometry = drawWeightTrendCanvas(single.result, [
    { localDate: '2026-08-13', state: 'recorded', value: 60, label: '60.0 kg' }
  ])
  const equal = recordingCanvas()
  const equalGeometry = drawWeightTrendCanvas(equal.result, [
    { localDate: '2026-08-12', state: 'recorded', value: 60, label: '60.0 kg' },
    { localDate: '2026-08-13', state: 'recorded', value: 60, label: '60.0 kg' }
  ])
  const gapped = recordingCanvas()
  const gappedGeometry = drawWeightTrendCanvas(gapped.result, [
    { localDate: '2026-08-11', state: 'recorded', value: 60, label: '60.0 kg' },
    { localDate: '2026-08-12', state: 'missing', value: null, label: '未记录' },
    { localDate: '2026-08-13', state: 'recorded', value: 60.5, label: '60.5 kg' }
  ])

  assert.equal(singleGeometry.lineSegments.length, 0)
  assert.ok(Number.isFinite(equalGeometry.scaleMin))
  assert.ok(Number.isFinite(equalGeometry.scaleMax))
  assert.ok(equalGeometry.scaleMax > equalGeometry.scaleMin)
  assert.equal(gappedGeometry.lineSegments.length, 0)
  assert.equal(gapped.context.operations.filter((call) => call[0] === 'fill' && call[1] === 'rgba(182,166,205,.16)').length, 0)
  assert.doesNotMatch(JSON.stringify(equal.context.operations), /#(?:ff0000|00ff00)|red|green/i)
})

test('draws three guides, watercolor layers, leaf buds, a static selected value and sparse dates in order', () => {
  const canvas = recordingCanvas()
  const series = Array.from({ length: 7 }, (_, index) => ({
    localDate: `2026-08-${String(index + 7).padStart(2, '0')}`,
    state: 'recorded',
    value: 60 + index / 10,
    label: `${(60 + index / 10).toFixed(1)} kg`
  }))

  drawWeightTrendCanvas(canvas.result, series, { highlightedDate: '2026-08-10' })

  const calls = canvas.context.operations
  const clearIndex = calls.findIndex((call) => call[0] === 'clearRect')
  const guideIndexes = calls.flatMap((call, index) => call[0] === 'stroke' && call[1] === '#e7e0eb' ? [index] : [])
  const areaIndexes = calls.flatMap((call, index) => call[0] === 'fill' && call[1] === 'rgba(182,166,205,.16)' ? [index] : [])
  const lineIndexes = calls.flatMap((call, index) => call[0] === 'stroke' && call[1] === '#8879a4' ? [index] : [])
  const leafIndexes = calls.flatMap((call, index) => call[0] === 'fill' && call[1] === '#8fa184' ? [index] : [])
  const haloIndex = calls.findIndex((call) => call[0] === 'stroke' && call[1] === '#e1bd70')
  const valueLabelIndex = calls.findIndex((call) => call[0] === 'fillText' && call[1] === '60.3 kg')
  const dateLabels = calls.filter((call) => call[0] === 'fillText' && /^08-/.test(call[1])).map((call) => call[1])
  const firstDateLabelIndex = calls.findIndex((call) => call[0] === 'fillText' && /^08-/.test(call[1]))

  assert.equal(guideIndexes.length, 3)
  assert.equal(areaIndexes.length, 1)
  assert.equal(lineIndexes.length, 6)
  assert.equal(leafIndexes.length, 7)
  assert.ok(clearIndex < guideIndexes[0])
  assert.ok(guideIndexes.at(-1) < areaIndexes[0])
  assert.ok(areaIndexes[0] < lineIndexes[0])
  assert.ok(lineIndexes.at(-1) < leafIndexes[0])
  assert.ok(leafIndexes.at(-1) < haloIndex)
  assert.ok(haloIndex < valueLabelIndex)
  assert.ok(valueLabelIndex < firstDateLabelIndex)
  assert.deepEqual(dateLabels, ['08-07', '08-10', '08-13'])
})

test('keeps first-date and last-date selected value labels inside the Canvas edges', () => {
  const series = Array.from({ length: 7 }, (_, index) => ({
    localDate: `2026-08-${String(index + 7).padStart(2, '0')}`,
    state: 'recorded',
    value: 60 + index / 10,
    label: index === 0 ? '60.0 kg' : index === 6 ? '120.0 斤' : `${(60 + index / 10).toFixed(1)} kg`
  }))
  const cases = [
    { highlightedDate: '2026-08-07', label: '60.0 kg', x: 16, alignment: 'left' },
    { highlightedDate: '2026-08-13', label: '120.0 斤', x: 284, alignment: 'right' }
  ]

  for (const expected of cases) {
    const canvas = recordingCanvas()
    drawWeightTrendCanvas(canvas.result, series, { highlightedDate: expected.highlightedDate })
    const labelCall = canvas.context.operations.find((call) => call[0] === 'fillText' && call[1] === expected.label)

    assert.equal(labelCall[2], expected.x)
    assert.equal(labelCall.at(-1), expected.alignment)
  }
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
