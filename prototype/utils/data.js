const KEY = 'jump_records_v1'

function localDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function periodStart(period, now) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === '周') d.setDate(d.getDate() - 6)
  else if (period === '月') d.setDate(1)
  else if (period === '季度') d.setMonth(Math.floor(d.getMonth() / 3) * 3, 1)
  else if (period === '半年') d.setMonth(Math.floor(d.getMonth() / 6) * 6, 1)
  else d.setMonth(0, 1)
  return d
}

function bucketFor(date, period) {
  if (period === '半年' || period === '年') return { key: date.slice(0, 7), label: date.slice(0, 7) }
  if (period === '季度') {
    const d = new Date(`${date}T00:00:00`)
    const weekday = (d.getDay() + 6) % 7
    d.setDate(d.getDate() - weekday)
    const key = localDate(d)
    return { key, label: `${key.slice(5)} 周` }
  }
  return { key: date, label: date.slice(5) }
}

function trendFor(records, period, now, type) {
  const from = localDate(periodStart(period, now))
  const to = localDate(now)
  const bins = new Map()
  for (const record of records) {
    if (record.type !== type || record.date < from || record.date > to || !Array.isArray(record.groups)) continue
    const { key, label } = bucketFor(record.date, period)
    let bin = bins.get(key)
    if (!bin) { bin = { key, label, sum: 0, count: 0 }; bins.set(key, bin) }
    for (const group of record.groups) {
      const score = Number(group.score)
      const duration = Number(group.duration)
      const value = type === 'rope' ? score * 60 / duration : score
      if (Number.isFinite(value) && value >= 0 && (type !== 'rope' || duration > 0)) {
        bin.sum += value
        bin.count += 1
      }
    }
  }
  const rows = Array.from(bins.values()).filter(x => x.count).sort((a, b) => a.key.localeCompare(b.key))
  const max = Math.max(1, ...rows.map(x => x.sum / x.count))
  return rows.map(x => ({ key: x.key, label: x.label, avg: (x.sum / x.count).toFixed(1), width: Math.max(5, Math.round(x.sum / x.count / max * 100)) }))
}

module.exports = { KEY, localDate, periodStart, trendFor }
