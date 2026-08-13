const {
  buildSleepBarGeometry,
  buildWeightLineGeometry
} = require('../domain/wellness-trend')

const GUIDE_COLOR = '#e7e0eb'
const AREA_COLOR = 'rgba(182,166,205,.16)'
const LINE_COLOR = '#8879a4'
const LEAF_COLOR = '#8fa184'
const HIGHLIGHT_COLOR = '#e1bd70'
const LABEL_COLOR = '#756b7d'

function selectWellnessCanvas(canvasId) {
  return new Promise((resolve, reject) => {
    try {
      if (typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') throw new Error('Canvas unavailable')
      const query = wx.createSelectorQuery()
      query.select(`#${canvasId}`).fields({ node: true, size: true }, (result) => {
        result?.node ? resolve(result) : reject(new Error('Canvas unavailable'))
      }).exec()
    } catch (error) { reject(error) }
  })
}

function prepareCanvasSurface(result) {
  const node = result?.node
  const context = node?.getContext?.('2d')
  if (!context) throw new Error('Canvas unavailable')

  const width = Number(result.width) || 300
  const height = Number(result.height) || 160
  const pixelRatio = Number(result.pixelRatio) || 1
  node.width = Math.round(width * pixelRatio)
  node.height = Math.round(height * pixelRatio)
  if (typeof context.scale === 'function') context.scale(pixelRatio, pixelRatio)
  return { context, width, height }
}

function drawGuides(context, geometry, { includeMiddle = false } = {}) {
  context.strokeStyle = GUIDE_COLOR
  context.lineWidth = 1
  const baseline = geometry.height - geometry.bottom
  const guides = includeMiddle
    ? [geometry.top, geometry.top + (baseline - geometry.top) / 2, baseline]
    : [geometry.top, baseline]
  for (const y of guides) {
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(geometry.width, y)
    context.stroke()
  }
}

function groupContiguousWeightPoints(points) {
  const groups = []
  for (const point of (Array.isArray(points) ? points : [])) {
    const group = groups.at(-1)
    if (group && point.index === group.at(-1).index + 1) group.push(point)
    else groups.push([point])
  }
  return groups
}

function drawSleepTrendCanvas(result, series) {
  const { context, width, height } = prepareCanvasSurface(result)
  const geometry = buildSleepBarGeometry(series, width, height)
  context.clearRect(0, 0, geometry.width, geometry.height)
  drawGuides(context, geometry)
  context.fillStyle = LEAF_COLOR
  for (const bar of geometry.bars) context.fillRect(bar.x, bar.y, bar.width, bar.height)
  return geometry
}

function drawWeightArea(context, group, baseline) {
  if (group.length < 2) return
  context.beginPath()
  context.moveTo(group[0].x, baseline)
  for (const point of group) context.lineTo(point.x, point.y)
  context.lineTo(group.at(-1).x, baseline)
  context.closePath()
  context.fillStyle = AREA_COLOR
  context.fill()
}

function drawWeightPoints(context, points) {
  context.fillStyle = LEAF_COLOR
  for (const point of points) {
    context.beginPath()
    context.arc(point.x, point.y, 3, 0, Math.PI * 2)
    context.fill()
  }
}

function drawWeightHighlight(context, points, width) {
  const point = points.find((entry) => entry.highlighted)
  if (!point) return
  context.beginPath()
  context.arc(point.x, point.y, 7, 0, Math.PI * 2)
  context.strokeStyle = HIGHLIGHT_COLOR
  context.lineWidth = 3
  context.stroke()
  context.fillStyle = LABEL_COLOR
  context.font = '12px sans-serif'
  context.textAlign = point.x <= 16 ? 'left' : point.x >= width - 16 ? 'right' : 'center'
  context.textBaseline = 'bottom'
  context.fillText(point.label || String(point.value), point.x, Math.max(14, point.y - 11))
}

function drawSparseDateLabels(context, series, geometry) {
  const entries = Array.isArray(series) ? series : []
  if (!entries.length) return
  const indexes = [...new Set([0, Math.floor((entries.length - 1) / 2), entries.length - 1])]
  context.fillStyle = LABEL_COLOR
  context.font = '10px sans-serif'
  context.textBaseline = 'bottom'
  for (const index of indexes) {
    const localDate = entries[index]?.localDate
    if (typeof localDate !== 'string') continue
    const x = entries.length === 1
      ? geometry.width / 2
      : 16 + index * ((geometry.width - 32) / (entries.length - 1))
    context.textAlign = index === 0 ? 'left' : index === entries.length - 1 ? 'right' : 'center'
    context.fillText(localDate.slice(5), x, geometry.height - 3)
  }
}

function drawWeightTrendCanvas(result, series, { highlightedDate } = {}) {
  const { context, width, height } = prepareCanvasSurface(result)
  const rawGeometry = buildWeightLineGeometry(series, width, height)
  const geometry = {
    ...rawGeometry,
    points: rawGeometry.points.map((point) => ({
      ...point,
      label: series?.[point.index]?.label,
      highlighted: point.localDate === highlightedDate
    }))
  }

  context.clearRect(0, 0, geometry.width, geometry.height)
  drawGuides(context, geometry, { includeMiddle: true })
  const groups = groupContiguousWeightPoints(geometry.points)
  const baseline = geometry.height - geometry.bottom
  for (const group of groups) drawWeightArea(context, group, baseline)

  context.strokeStyle = LINE_COLOR
  context.lineWidth = 2
  for (const segment of geometry.lineSegments) {
    context.beginPath()
    context.moveTo(segment.from.x, segment.from.y)
    context.lineTo(segment.to.x, segment.to.y)
    context.stroke()
  }

  drawWeightPoints(context, geometry.points)
  drawWeightHighlight(context, geometry.points, geometry.width)
  drawSparseDateLabels(context, series, geometry)
  return geometry
}

module.exports = {
  drawSleepTrendCanvas,
  drawWeightTrendCanvas,
  groupContiguousWeightPoints,
  selectWellnessCanvas
}
