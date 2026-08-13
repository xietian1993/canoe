const {
  buildSleepBarGeometry,
  buildWeightLineGeometry
} = require('../domain/wellness-trend')

const GUIDE_COLOR = '#e7e0eb'
const AREA_COLOR = 'rgba(182,166,205,.16)'
const LINE_COLOR = '#8879a4'
const LEAF_COLOR = '#8fa184'
const HIGHLIGHT_COLOR = '#e1bd70'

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

function drawGuides(context, geometry) {
  context.strokeStyle = GUIDE_COLOR
  context.lineWidth = 1
  for (const y of [geometry.top, geometry.height - geometry.bottom]) {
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

function drawWeightTrendCanvas(result, series, { highlightedDate } = {}) {
  const { context, width, height } = prepareCanvasSurface(result)
  const rawGeometry = buildWeightLineGeometry(series, width, height)
  const geometry = {
    ...rawGeometry,
    points: rawGeometry.points.map((point) => ({ ...point, highlighted: point.localDate === highlightedDate }))
  }

  context.clearRect(0, 0, geometry.width, geometry.height)
  drawGuides(context, geometry)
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

  for (const point of geometry.points) {
    if (point.highlighted) {
      context.beginPath()
      context.arc(point.x, point.y, 7, 0, Math.PI * 2)
      context.fillStyle = HIGHLIGHT_COLOR
      context.fill()
    }
    context.beginPath()
    context.arc(point.x, point.y, 3, 0, Math.PI * 2)
    context.fillStyle = LEAF_COLOR
    context.fill()
  }
  return geometry
}

module.exports = {
  drawSleepTrendCanvas,
  drawWeightTrendCanvas,
  groupContiguousWeightPoints,
  selectWellnessCanvas
}
