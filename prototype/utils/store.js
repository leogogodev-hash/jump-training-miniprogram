const KEY = 'jump_records_v2'
const OLD_KEY = 'jump_records_v1'

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function emptyRope(seconds = 60) { return { count: '', seconds: String(seconds) } }
function emptyJump() { return { cm: '' } }
function freshRecord(date = today()) {
  return { id: `record-${Date.now()}-${Math.random().toString(36).slice(2)}`, date,
    rope: [emptyRope(), emptyRope(), emptyRope()], jump: [emptyJump(), emptyJump(), emptyJump()], createdAt: Date.now() }
}

function migrateOld() {
  const old = wx.getStorageSync(OLD_KEY)
  if (!Array.isArray(old) || !old.length) return []
  const byDate = {}
  old.forEach(item => {
    if (!item || !item.date || !Array.isArray(item.groups) || !['rope', 'long'].includes(item.type)) return
    if (!byDate[item.date]) byDate[item.date] = { id: `migrated-${item.date}`, date: item.date, rope: [], jump: [], createdAt: item.createdAt || Date.now() }
    const target = byDate[item.date]
    item.groups.forEach(group => {
      if (!group || group.score == null || String(group.score).trim() === '') return
      const score = Number(group.score)
      if (!Number.isFinite(score) || score < 0) return
      if (item.type === 'rope') target.rope.push({ count: score, seconds: Number(group.duration) || null })
      if (item.type === 'long') target.jump.push({ cm: score })
    })
  })
  const result = Object.keys(byDate).map(date => byDate[date])
  wx.setStorageSync(KEY, result)
  return result
}

function listRecords() {
  try {
    const records = wx.getStorageSync(KEY)
    const all = Array.isArray(records) ? records : migrateOld()
    return all.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt)
  } catch (error) { return [] }
}

function saveRecord(record, previousId) {
  const all = listRecords().filter(item => item.id !== record.id && item.id !== previousId)
  all.push(record)
  wx.setStorageSync(KEY, all)
}

function saveAllRecords(records) { wx.setStorageSync(KEY, records) }

function filled(record, sport) {
  const rows = record && Array.isArray(record[sport]) ? record[sport] : []
  return rows.filter(row => {
    const raw = sport === 'rope' ? row.count : row.cm
    const value = Number(raw)
    return raw !== '' && raw != null && Number.isFinite(value) && value >= 0
  })
}

module.exports = { today, emptyRope, emptyJump, freshRecord, listRecords, saveRecord, saveAllRecords, filled }
