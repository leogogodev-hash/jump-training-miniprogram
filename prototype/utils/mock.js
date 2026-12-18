const { localDate } = require('./data')

function buildMockRecords(now, days = 180) {
  const records = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    d.setDate(d.getDate() - offset)
    const date = localDate(d)
    const ropeGroups = []
    const longGroups = []
    const n = 3 + (offset % 4)
    for (let group = 0; group < n; group += 1) {
      const duration = [30, 60, 90, 120][(offset + group) % 4]
      const perMinute = 102 + Math.floor((days - offset) / 12) + ((offset * 7 + group * 5) % 19)
      ropeGroups.push({ score: String(Math.round(perMinute * duration / 60)), duration })
      longGroups.push({ score: String(138 + Math.floor((days - offset) / 18) + ((offset * 3 + group * 7) % 16)) })
    }
    records.push({ date, type: 'rope', groups: ropeGroups })
    records.push({ date, type: 'long', groups: longGroups })
  }
  return records
}

module.exports = { buildMockRecords }
