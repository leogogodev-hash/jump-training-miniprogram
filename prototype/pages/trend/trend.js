const { listRecords, filled } = require('../../utils/store')
const { durationOptions, buildTrend } = require('../../utils/trends')

const PERIODS = [{ key: 'recent', label: '最近' }, { key: 'month', label: '月' },
  { key: 'quarter', label: '季度' }, { key: 'half', label: '半年' }, { key: 'year', label: '全年' }]
function formatNumber(n) { return n == null ? '—' : String(Math.round(n * 10) / 10) }
function example(period, sport, slots) {
  const values = period === 'month' ? [91, 98, 94, 107, 112, 116] :
    period === 'quarter' ? [97, 106, 114] :
      period === 'half' ? [79, 86, 91, 97, 106, 114] :
        [67, 70, 76, 74, 79, 84, 88, 94, 99, 104, 109, 114]
  const offset = sport === 'jump' ? 30 : 0
  return values.map((n, i) => ({
    key: String(i), label: slots[Math.round(i * (slots.length - 1) / (values.length - 1))].label,
    avg: n + offset, best: n + offset + 12, count: 3
  }))
}

Page({
  data: {
    periods: PERIODS, period: 'recent', sport: 'rope',
    durations: [], durationIndex: 0, duration: '60',
    points: [], demo: false, hasData: false, avg: '—', best: '—', unit: '次'
  },
  onReady() { this.ready = true; this.refresh() },
  onShow() { this.refresh() },
  switchSport(event) { this.setData({ sport: event.currentTarget.dataset.sport }); this.refresh() },
  switchPeriod(event) { this.setData({ period: event.currentTarget.dataset.period }); this.refresh() },
  changeDuration(event) {
    const index = Number(event.detail.value)
    this.userChoseDuration = true
    this.setData({ durationIndex: index, duration: this.data.durations[index].value })
    this.refresh()
  },
  refresh() {
    const records = listRecords()
    const durations = durationOptions(records).concat({ value: 'unknown', label: '时长待补' })
    let duration = this.data.duration
    if (!this.userChoseDuration) {
      const latest = records.find(record => filled(record, 'rope').some(row => Number(row.seconds) > 0))
      const row = latest && filled(latest, 'rope').find(item => Number(item.seconds) > 0)
      if (row) duration = String(row.seconds)
    }
    let durationIndex = durations.findIndex(item => item.value === duration)
    if (durationIndex < 0) { durationIndex = 0; duration = durations[0].value }
    const result = buildTrend(records, this.data.sport, duration, this.data.period)
    const demo = records.length === 0 && this.data.period !== 'recent'
    const points = demo ? example(this.data.period, this.data.sport, result.points) : result.points
    const values = points.filter(point => point.count)
    const allAvg = values.length ? values.reduce((sum, point) => sum + point.avg * point.count, 0) /
      values.reduce((sum, point) => sum + point.count, 0) : null
    const allBest = values.length ? Math.max(...values.map(point => point.best)) : null
    this.setData({
      durations, durationIndex, duration, points, demo, hasData: !!values.length,
      avg: formatNumber(allAvg), best: formatNumber(allBest),
      unit: this.data.sport === 'rope' ? '次' : '厘米'
    }, () => { if (this.ready && values.length) this.drawChart() })
  },
  drawChart() {
    wx.createSelectorQuery().in(this).select('#trend-chart').boundingClientRect(rect => {
      if (!rect || !rect.width) return
      const width = rect.width, height = rect.height
      const left = 38, right = 13, top = 18, bottom = 34
      const points = this.data.points
      const values = points.flatMap(point => point.count ? [point.avg, point.best] : [])
      if (!values.length) return
      let low = Math.max(0, Math.floor((Math.min(...values) - 8) / 10) * 10)
      let high = Math.ceil((Math.max(...values) + 8) / 10) * 10
      if (low === high) high = low + 10
      const x = i => left + (width - left - right) * (points.length === 1 ? 0.5 : i / (points.length - 1))
      const y = v => top + (height - top - bottom) * (high - v) / (high - low)
      const ctx = wx.createCanvasContext('trendChart', this)
      ctx.setLineWidth(1); ctx.setStrokeStyle('#e8e0e9'); ctx.setFillStyle('#796c7e'); ctx.setFontSize(10)
      for (let k = 0; k < 4; k += 1) {
        const value = low + (high - low) * k / 3, py = y(value)
        ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(width - right, py); ctx.stroke()
        ctx.fillText(String(Math.round(value)), 3, py + 3)
      }
      const series = [{ key: 'avg', color: '#786090' }, { key: 'best', color: '#c18359' }]
      series.forEach(line => {
        ctx.setStrokeStyle(line.color); ctx.setFillStyle(line.color); ctx.setLineWidth(2.5)
        let started = false
        points.forEach((point, i) => {
          if (!point.count) { if (started) ctx.stroke(); started = false; return }
          if (!started) { ctx.beginPath(); ctx.moveTo(x(i), y(point[line.key])); started = true }
          else ctx.lineTo(x(i), y(point[line.key]))
        })
        if (started) ctx.stroke()
        points.forEach((point, i) => {
          if (!point.count) return
          ctx.beginPath(); ctx.arc(x(i), y(point[line.key]), 3, 0, Math.PI * 2); ctx.fill()
        })
      })
      ctx.setFillStyle('#796c7e'); ctx.setFontSize(10)
      const indexes = [...new Set([0, Math.round((points.length - 1) / 2), points.length - 1])]
      indexes.forEach(i => ctx.fillText(points[i].label, Math.max(2, Math.min(width - 40, x(i) - 12)), height - 8))
      ctx.draw()
    }).exec()
  }
})
