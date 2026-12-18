const FORMAT = 'tiaotiao-records'
const VERSION = 1
const MAX_FILE_BYTES = 5 * 1024 * 1024

function validDate(value) {
  if (value === null) return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime()) && date.getFullYear() === Number(value.slice(0, 4)) &&
    date.getMonth() + 1 === Number(value.slice(5, 7)) && date.getDate() === Number(value.slice(8, 10))
}

function normalizeRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
    typeof record.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(record.id) ||
    !validDate(record.date) || !Array.isArray(record.rope) || !Array.isArray(record.jump) ||
    record.rope.length + record.jump.length < 1 || record.rope.length + record.jump.length > 1000 ||
    !Number.isSafeInteger(record.createdAt) || record.createdAt < 0) {
    throw new Error('备份中的记录格式不正确')
  }
  const rope = record.rope.map(row => {
    if (!row || !Number.isInteger(row.count) || row.count < 0 || row.count > 10000 ||
      (row.seconds !== null && (!Number.isInteger(row.seconds) || row.seconds < 1 || row.seconds > 3600))) {
      throw new Error('备份中的跳绳成绩不正确')
    }
    return { count: row.count, seconds: row.seconds }
  })
  const jump = record.jump.map(row => {
    if (!row || typeof row.cm !== 'number' || !Number.isFinite(row.cm) || row.cm <= 0 || row.cm > 1000) {
      throw new Error('备份中的跳远成绩不正确')
    }
    return { cm: row.cm }
  })
  return { id: record.id, date: record.date, rope, jump, createdAt: record.createdAt }
}

function serializeBackup(records) {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(),
    records: records.map(normalizeRecord) })
}

function parseBackup(text) {
  let data
  try { data = JSON.parse(text) } catch (error) { throw new Error('文件不是有效的备份文件') }
  if (!data || data.format !== FORMAT || data.version !== VERSION || !Array.isArray(data.records)) {
    throw new Error('不是跳跳打卡的备份文件，或备份版本不支持')
  }
  const seen = new Set()
  const records = data.records.map(record => {
    const normalized = normalizeRecord(record)
    if (seen.has(normalized.id)) throw new Error('备份文件中有重复记录')
    seen.add(normalized.id)
    return normalized
  })
  return records
}

function sameContent(left, right) {
  return JSON.stringify([left.date, left.rope, left.jump, left.createdAt]) ===
    JSON.stringify([right.date, right.rope, right.jump, right.createdAt])
}

function planImport(current, imported) {
  const records = current.slice()
  const byId = new Map(records.map(record => [record.id, record]))
  let added = 0
  let skipped = 0
  let conflicts = 0
  imported.forEach(record => {
    const existing = byId.get(record.id)
    if (existing && sameContent(existing, record)) { skipped += 1; return }
    if (existing) {
      conflicts += 1
      return
    }
    records.push(record)
    byId.set(record.id, record)
    added += 1
  })
  return { records, added, skipped, conflicts }
}

module.exports = { MAX_FILE_BYTES, serializeBackup, parseBackup, planImport }
