const assert = require('node:assert/strict')
const { serializeBackup, parseBackup, planImport } = require('../prototype/utils/backup')

const record = { id: 'a', date: '2026-11-20', rope: [{ count: 105, seconds: 60 }],
  jump: [{ cm: 140.5 }], createdAt: 1795140000000 }
const encoded = serializeBackup([record])
assert.deepEqual(parseBackup(encoded), [record])
assert.throws(() => parseBackup('{}'), /备份文件/)
assert.throws(() => parseBackup('{'), /有效/)
assert.throws(() => parseBackup(JSON.stringify({ format: 'tiaotiao-records', version: 2,
  records: [record] })), /版本/)
assert.throws(() => parseBackup(JSON.stringify({ format: 'tiaotiao-records', version: 1,
  records: [record, record] })), /重复/)
assert.throws(() => parseBackup(JSON.stringify({ format: 'tiaotiao-records', version: 1,
  records: [{ ...record, date: '2026-02-30' }] })), /格式/)
assert.throws(() => parseBackup(JSON.stringify({ format: 'tiaotiao-records', version: 1,
  records: [{ ...record, rope: [{ count: -2, seconds: 60 }] }] })), /跳绳/)
assert.throws(() => parseBackup(JSON.stringify({ format: 'tiaotiao-records', version: 1,
  records: [{ ...record, id: 'a&date=2026-01-01' }] })), /格式/)

const unchanged = planImport([record], [record])
assert.equal(unchanged.added, 0)
assert.equal(unchanged.skipped, 1)

const changed = { ...record, rope: [{ count: 110, seconds: 60 }] }
const conflict = planImport([record], [changed])
assert.equal(conflict.added, 0)
assert.equal(conflict.conflicts, 1)
assert.equal(conflict.records[0].rope[0].count, 105)
assert.equal(conflict.records.length, 1)
assert.equal(planImport(conflict.records, [changed]).conflicts, 1)
assert.deepEqual(parseBackup(serializeBackup(conflict.records)), conflict.records)

const separate = { ...record, id: 'b' }
const sameScores = planImport([record], [separate])
assert.equal(sameScores.added, 1)
assert.equal(sameScores.records.length, 2)

console.log(JSON.stringify({ result: 'passed', scenarios: [
  'round trip', 'invalid file', 'version', 'duplicate', 'invalid score',
  'repeat import', 'skip conflicting record' ] }))
