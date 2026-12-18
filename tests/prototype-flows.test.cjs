const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')

const root = path.resolve(__dirname, '../prototype')
const memory = {}
const files = {}
let fileWrites = 0
let sharedFile
let selectedFile
let modalConfirm = true
let timerTick
let drawn = 0
const played = []
let vibrated = 0
const canvas = new Proxy({}, {
  get(_, name) {
    if (name === 'draw') return () => { drawn += 1 }
    return () => {}
  }
})
const wx = {
  env: { USER_DATA_PATH: '/mock-user-data' },
  getStorageSync: key => memory[key],
  setStorageSync: (key, value) => { memory[key] = value },
  getFileSystemManager: () => ({
    writeFileSync(path, content) { files[path] = content; fileWrites += 1 },
    readFileSync(path) { if (!(path in files)) throw new Error('文件不存在'); return files[path] }
  }),
  shareFileMessage: ({ filePath, fileName, success, complete }) => {
    sharedFile = { filePath, fileName }
    if (success) success()
    if (complete) complete()
  },
  chooseMessageFile: ({ success }) => success({ tempFiles: [selectedFile] }),
  createInnerAudioContext: () => ({ src: '', stop() {}, play() { played.push(this.src) }, destroy() {} }),
  vibrateShort() { vibrated += 1 },
  showModal: ({ success }) => { if (success) success({ confirm: modalConfirm }) },
  navigateBack() {},
  switchTab() {},
  createSelectorQuery: () => ({
    in() { return this },
    select() { return this },
    boundingClientRect(callback) { callback({ width: 320, height: 200 }); return this },
    exec() {}
  }),
  createCanvasContext: () => canvas
}
global.wx = wx
const store = require(path.join(root, 'utils/store'))
const trends = require(path.join(root, 'utils/trends'))

function reset() { Object.keys(memory).forEach(key => delete memory[key]) }
function page(name) {
  const filename = path.join(root, 'pages', name, name + '.js')
  let instance
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    Page: value => { instance = value },
    require: createRequire(filename),
    wx,
    Date,
    setInterval: callback => { timerTick = callback; return 1 },
    clearInterval() {}
  }, { filename })
  instance.setData = function (values, callback) {
    Object.assign(this.data, values)
    if (callback) callback()
  }
  return instance
}
function event(index, value) {
  return { currentTarget: { dataset: { index } }, detail: { value } }
}
function dateOffset(offset) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-')
}

reset()
memory.jump_records_v1 = [
  { date: '2026-11-10', type: 'rope', groups: [
    { score: '', duration: 60 }, { score: '80', duration: '' }, { score: '-1', duration: 30 }
  ] },
  { date: '2026-11-10', type: 'long', groups: [{ score: '130' }] }
]
const migrated = store.listRecords()
assert.equal(migrated.length, 1)
assert.equal(migrated[0].rope.length, 1)
assert.equal(migrated[0].rope[0].seconds, null)
assert.equal(migrated[0].jump[0].cm, 130)

reset()
const record = page('record')
record.onLoad({ type: 'rope' })
assert.equal(record.data.rope.length, 3)
assert.equal(record.data.jump.length, 3)
record.editValue(event(0, '100'))
record.editSeconds(event(1, '45'))
record.setDefaultDuration(90)
assert.equal(record.data.rope[0].seconds, '60')
assert.equal(record.data.rope[1].seconds, '45')
assert.equal(record.data.rope[2].seconds, '90')
record.switchSport({ currentTarget: { dataset: { sport: 'jump' } } })
record.editValue(event(0, '125'))
record.addGroup()
record.editValue(event(3, '140'))
record.save()
assert.equal(store.listRecords().length, 1)
assert.equal(store.listRecords()[0].rope[0].count, 100)
assert.equal(store.listRecords()[0].jump.length, 2)
assert.equal(record.data.jumpCount, 2)
record.onUnload()

const originalId = store.listRecords()[0].id
const editing = page('record')
editing.onLoad({ id: originalId })
editing.editValue(event(0, '111'))
editing.save()
assert.equal(store.listRecords().length, 1)
assert.equal(store.listRecords()[0].rope[0].count, 111)

const targetDate = dateOffset(-2)
store.saveRecord({ id: 'target', date: targetDate, rope: [{ count: 50, seconds: 30 }],
  jump: [{ cm: 100 }], createdAt: Date.now() })
editing.onDateChange({ detail: { value: targetDate } })
modalConfirm = false
editing.save()
assert.equal(store.listRecords().length, 2)
modalConfirm = true
editing.save()
const merged = store.listRecords()
assert.equal(merged.length, 1)
assert.equal(merged[0].id, 'target')
assert.equal(merged[0].rope.length, 2)
assert.equal(merged[0].jump.length, 3)
assert.equal(editing.data.ropeCount, 2)
assert.equal(editing.data.jumpCount, 3)
editing.onUnload()

store.saveRecord({ id: 'pending', date: null, rope: [{ count: 90, seconds: null }],
  jump: [], createdAt: Date.now() })
const history = page('history')
history.onShow()
assert.equal(history.data.items.length, 2)
assert.equal(history.data.items.find(item => item.id === 'pending').pending, true)
assert.match(history.data.items.find(item => item.id === 'pending').ropeText, /时长待补/)

store.saveRecord({ id: 'today', date: dateOffset(0), rope: [{ count: 120, seconds: 60 }],
  jump: [{ cm: 150 }], createdAt: Date.now() })
const home = page('home')
home.onShow()
assert.equal(home.data.weekMarks.length, 7)
assert.equal(home.data.weekMarks[4].done, true)
assert.equal(home.data.weekMarks[6].done, true)
assert.equal(home.data.weekDays, 2)
assert.equal(home.data.pending, 1)
assert.equal(home.data.ropeToday, 1)
assert.equal(home.data.jumpToday, 1)

const trendRecords = [
  { id: 'jan', date: '2026-01-01', rope: [{ count: 60, seconds: 60 }], jump: [{ cm: 100 }] },
  { id: 'oct', date: '2026-10-31', rope: [{ count: 90, seconds: 30 }], jump: [] },
  { id: 'nov', date: '2026-11-01', rope: [
    { count: 100, seconds: 60 }, { count: 110, seconds: 60 }, { count: 50, seconds: 30 },
    { count: 70, seconds: null }
  ], jump: [{ cm: 120 }, { cm: 140 }] }
]
assert.deepEqual(trends.groupValues(trendRecords[2], 'rope', '60'), [100, 110])
assert.deepEqual(trends.groupValues(trendRecords[2], 'rope', 'unknown'), [70])
assert.equal(trends.buildTrend(trendRecords, 'rope', '60', 'month', new Date(2026, 10, 16)).total.avg, 105)
assert.equal(trends.buildTrend(trendRecords, 'rope', '60', 'quarter', new Date(2026, 10, 16)).total.count, 2)
assert.equal(trends.buildTrend(trendRecords, 'rope', '60', 'half', new Date(2026, 10, 16)).total.count, 2)
assert.equal(trends.buildTrend(trendRecords, 'rope', '60', 'year', new Date(2026, 10, 16)).total.count, 3)
assert.equal(trends.buildTrend(trendRecords, 'jump', '', 'month', new Date(2026, 10, 16)).total.avg, 130)
assert.equal(trends.buildTrend(trendRecords, 'rope', '30', 'recent', new Date(2026, 10, 16)).points.length, 2)

reset()
const trend = page('trend')
trend.data.period = 'month'
trend.refresh()
assert.equal(trend.data.demo, true)
assert.equal(trend.data.points.length, 6)
store.saveRecord({ id: 'only30', date: dateOffset(0), rope: [{ count: 50, seconds: 30 }],
  jump: [], createdAt: Date.now() })
trend.userChoseDuration = true
trend.data.duration = '60'
trend.refresh()
assert.equal(trend.data.demo, false)
assert.equal(trend.data.hasData, false)
trend.data.duration = '30'
trend.ready = true
trend.refresh()
assert.equal(trend.data.demo, false)
assert.equal(trend.data.hasData, true)
assert.ok(drawn > 0)

reset()
const firstEntry = page('record')
firstEntry.onLoad({ type: 'rope' })
firstEntry.editValue(event(0, '100'))
firstEntry.save()
const savedId = store.listRecords()[0].id
firstEntry.onUnload()

const historyEdit = page('record')
historyEdit.onLoad({ id: savedId })
historyEdit.editValue(event(0, '105'))
historyEdit.save()
assert.equal(store.listRecords()[0].rope[0].count, 105)
historyEdit.onUnload()

const fromHome = page('record')
fromHome.onLoad({ type: 'rope' })
assert.equal(fromHome.data.rope[0].count, '')
assert.equal(fromHome.data.jump[0].cm, '')
assert.notEqual(fromHome.data.id, savedId)
fromHome.editValue(event(0, '130'))
fromHome.save()
assert.equal(store.listRecords().length, 1)
assert.deepEqual(Array.from(store.listRecords()[0].rope, row => row.count), [105, 130])
fromHome.onUnload()

const backupPage = page('history')
backupPage.onShow()
assert.equal(backupPage.data.backupOpen, false)
backupPage.toggleBackup()
assert.equal(backupPage.data.backupOpen, true)
const preparedWrites = fileWrites
backupPage.exportBackup()
assert.equal(fileWrites, preparedWrites)
assert.match(sharedFile.fileName, /^跳跳打卡备份-\d{4}-\d{2}-\d{2}\.json$/)
assert.equal(JSON.parse(files[sharedFile.filePath]).records[0].rope.length, 2)
selectedFile = { path: sharedFile.filePath, name: sharedFile.fileName,
  size: files[sharedFile.filePath].length }
reset()
modalConfirm = false
backupPage.importBackup()
assert.equal(store.listRecords().length, 0)
modalConfirm = true
backupPage.importBackup()
assert.equal(store.listRecords().length, 1)
assert.equal(backupPage.data.items.length, 1)
backupPage.importBackup()
assert.equal(store.listRecords().length, 1)
files['/mock-user-data/invalid.json'] = '{broken'
selectedFile = { path: '/mock-user-data/invalid.json', name: 'invalid.json', size: 7 }
backupPage.importBackup()
assert.equal(store.listRecords().length, 1)
assert.equal(backupPage.data.backupBusy, false)

reset()
const invalid = page('record')
invalid.onLoad({})
invalid.save()
assert.match(invalid.data.error, /至少一组/)
invalid.onCustomInput({ detail: { value: '0' } })
invalid.applyCustom()
assert.match(invalid.data.error, /1–3600/)
invalid.onCustomInput({ detail: { value: '75' } })
invalid.applyCustom()
assert.equal(invalid.data.defaultDuration, 75)
invalid.editValue(event(0, '10001'))
invalid.save()
assert.match(invalid.data.error, /跳绳次数/)
invalid.editValue(event(0, '90'))
invalid.editSeconds(event(0, '3601'))
invalid.save()
assert.match(invalid.data.error, /每组时长/)
invalid.editSeconds(event(0, ''))
invalid.save()
assert.equal(store.listRecords()[0].rope[0].seconds, null)
invalid.switchSport({ currentTarget: { dataset: { sport: 'jump' } } })
invalid.editValue(event(0, '1001'))
invalid.save()
assert.match(invalid.data.error, /跳远距离/)
invalid.editValue(event(0, '140.5'))
invalid.save()
assert.equal(store.listRecords()[0].jump[0].cm, 140.5)
invalid.switchSport({ currentTarget: { dataset: { sport: 'rope' } } })
invalid.selectFinishSound({ currentTarget: { dataset: { id: 'spring' } } })
assert.equal(memory.jump_finish_sound_v1, 'spring')
assert.equal(played.at(-1), '/assets/timer-spring.wav')
invalid.toggleTimer()
invalid.deadline = Date.now() - 1
timerTick()
assert.equal(played.at(-1), '/assets/timer-spring.wav')
assert.equal(vibrated, 1)
const priorPlayCount = played.length
invalid.toggleTimer()
invalid.toggleTimer()
assert.equal(played.length, priorPlayCount)
invalid.onUnload()

const bulk = Array.from({ length: 5000 }, (_, index) => ({
  id: String(index), date: `2026-${String(index % 12 + 1).padStart(2, '0')}-${String(index % 28 + 1).padStart(2, '0')}`,
  rope: [{ count: index % 200, seconds: index % 2 ? 30 : 60 }],
  jump: [{ cm: 100 + index % 50 }]
}))
const began = Date.now()
for (const period of ['recent', 'month', 'quarter', 'half', 'year']) {
  trends.buildTrend(bulk, 'rope', '60', period, new Date(2026, 10, 16))
  trends.buildTrend(bulk, 'jump', '', period, new Date(2026, 10, 16))
}
const elapsed = Date.now() - began
assert.ok(elapsed < 3000, `bulk trends took ${elapsed}ms`)
const report = { result: 'passed', flows: ['migration', 'record', 'edit', 'merge', 'history',
  'home', 'duration', 'periods', 'empty state', 'canvas', 'invalid input', 'timer', 'bulk'], bulkRecords: bulk.length,
  bulkCalculations: 10, elapsedMs: elapsed }
console.log(JSON.stringify(report))
module.exports = report
