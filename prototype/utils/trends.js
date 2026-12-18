const { filled, today } = require('./store')

function durationOptions(records) {
  const set = new Set([30, 60, 90, 120])
  records.forEach(record => filled(record, 'rope').forEach(row => {
    const n = Number(row.seconds)
    if (Number.isInteger(n) && n > 0 && n <= 3600) set.add(n)
  }))
  return [...set].sort((a, b) => a - b).map(value => ({ value: String(value), label: value % 60 === 0 ? `${value / 60}分钟` : `${value}秒` }))
}

function groupValues(record, sport, seconds) {
  return filled(record, sport).filter(row => {
    if (sport !== 'rope') return true
    const n = Number(row.seconds)
    return seconds === 'unknown' ? !Number.isInteger(n) || n <= 0 : n === Number(seconds)
  }).map(row => Number(sport === 'rope' ? row.count : row.cm))
}

function slots(period, now) {
  const year = now.getFullYear(), month = now.getMonth() + 1
  const pad = n => String(n).padStart(2, '0')
  if (period === 'recent') return null
  if (period === 'month') return Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => ({ key: `${year}-${pad(month)}-${pad(i + 1)}`, label: `${i + 1}日` }))
  const start = period === 'quarter' ? Math.floor((month - 1) / 3) * 3 + 1 : period === 'half' ? (month <= 6 ? 1 : 7) : 1
  const length = period === 'quarter' ? 3 : period === 'half' ? 6 : 12
  return Array.from({ length }, (_, i) => ({ key: `${year}-${pad(start + i)}`, label: `${start + i}月` }))
}

function summarize(values) {
  return { count: values.length, sum: values.reduce((a, b) => a + b, 0),
    avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    best: values.length ? Math.max(...values) : null }
}

function buildTrend(records, sport, seconds, period, now = new Date()) {
  const periodSlots = slots(period, now)
  let points
  if (periodSlots) {
    points = periodSlots.map(slot => {
      const values = []
      records.forEach(record => {
        if (record.date && (period === 'month' ? record.date === slot.key : record.date.startsWith(slot.key))) {
          values.push(...groupValues(record, sport, seconds))
        }
      })
      return { ...slot, ...summarize(values) }
    })
  } else {
    points = records.filter(record => groupValues(record, sport, seconds).length)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0)).slice(-5)
      .map((record, index) => ({ key: record.id, label: record.date ? record.date.slice(5) : `第${index + 1}次`, ...summarize(groupValues(record, sport, seconds)) }))
  }
  const all = points.flatMap(point => point.count ? [point.avg, point.best] : [])
  const totalCount = points.reduce((sum, point) => sum + point.count, 0)
  const totalSum = points.reduce((sum, point) => sum + point.sum, 0)
  return { points, total: { count: totalCount, sum: totalSum, avg: totalCount ? totalSum / totalCount : null },
    best: all.length ? Math.max(...points.filter(p => p.count).map(p => p.best)) : null,
    hasData: points.some(point => point.count), date: today() }
}

module.exports = { durationOptions, groupValues, buildTrend }
