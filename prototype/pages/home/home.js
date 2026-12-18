const { today, listRecords, filled } = require('../../utils/store')
Page({
  data: { date: '', weekDays: 0, weekMarks: [], pending: 0, ropeToday: 0, jumpToday: 0 },
  onShow() {
    const date = today(), all = listRecords()
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 6)
    const from = todayFrom(start)
    const days = new Set(all.filter(row => row.date && row.date >= from && row.date <= date &&
      (filled(row, 'rope').length || filled(row, 'jump').length)).map(row => row.date))
    const weekMarks = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start)
      day.setDate(start.getDate() + index)
      return { date: todayFrom(day), done: days.has(todayFrom(day)) }
    })
    const record = all.find(row => row.date === date)
    this.setData({ date, weekDays: days.size, weekMarks, pending: all.filter(row => !row.date).length,
      ropeToday: filled(record, 'rope').length, jumpToday: filled(record, 'jump').length })
  },
  goRope() { wx.navigateTo({ url: '/pages/record/record?type=rope' }) },
  goJump() { wx.navigateTo({ url: '/pages/record/record?type=jump' }) },
  goTrend() { wx.switchTab({ url: '/pages/trend/trend' }) },
  goHistory() { wx.switchTab({ url: '/pages/history/history' }) }
})
function todayFrom(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
