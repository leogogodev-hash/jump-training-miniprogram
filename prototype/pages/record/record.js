const { today, freshRecord, emptyRope, emptyJump, listRecords, saveRecord, filled } = require('../../utils/store')
const SOUND_KEY = 'jump_finish_sound_v1'
const SOUNDS = [
  { id: 'dingdong', name: '弹跳叮咚', emoji: '✨', src: '/assets/timer-finish.wav' },
  { id: 'duck', name: '小鸭嘎嘎', emoji: '🦆', src: '/assets/timer-duck.wav' },
  { id: 'spring', name: '弹簧啵啵', emoji: '🪀', src: '/assets/timer-spring.wav' },
  { id: 'fanfare', name: '胜利小号', emoji: '🎺', src: '/assets/timer-fanfare.wav' }
]

function padRows(rows, kind) {
  const result = (rows || []).map(row => kind === 'rope'
    ? { count: row.count == null ? '' : String(row.count), seconds: row.seconds == null ? '' : String(row.seconds) }
    : { cm: row.cm == null ? '' : String(row.cm) })
  while (result.length < 3) result.push(kind === 'rope' ? emptyRope() : emptyJump())
  return result
}
function timerText(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
}
function filledCount(rows, key) { return rows.filter(row => row[key] !== '' && row[key] != null).length }

Page({
  data: {
    id: '', date: '', today: '', sport: 'rope', rope: [], jump: [], activeRows: [],
    ropeCount: 0, jumpCount: 0, defaultDuration: 60, presets: [30, 60, 90, 120],
    customOpen: false, customInput: '', timer: 60, timerText: '01:00', running: false,
    sounds: SOUNDS.map(({ id, name, emoji }) => ({ id, name, emoji })), soundId: 'dingdong',
    saved: false, error: ''
  },
  onLoad(query) {
    let savedSound = 'dingdong'
    try { savedSound = wx.getStorageSync(SOUND_KEY) || 'dingdong' } catch (error) {}
    if (!SOUNDS.some(sound => sound.id === savedSound)) savedSound = 'dingdong'
    this.finishAudio = wx.createInnerAudioContext()
    this.finishAudio.src = SOUNDS.find(sound => sound.id === savedSound).src
    this.finishAudio.volume = 0.8
    const existing = query.id ? listRecords().find(row => row.id === query.id) : null
    const record = existing || freshRecord(today())
    this.setData({
      id: record.id, date: record.date || '', today: today(), soundId: savedSound,
      sport: query.type === 'jump' || query.type === 'long' ? 'jump' : 'rope',
      rope: padRows(record.rope, 'rope'), jump: padRows(record.jump, 'jump')
    })
    this.refresh()
  },
  refresh() {
    const sport = this.data.sport
    this.setData({
      activeRows: this.data[sport],
      ropeCount: filledCount(this.data.rope, 'count'),
      jumpCount: filledCount(this.data.jump, 'cm'),
      error: ''
    })
  },
  switchSport(event) { this.stopTimer(); this.setData({ sport: event.currentTarget.dataset.sport }); this.refresh() },
  onDateChange(event) { this.setData({ date: event.detail.value }) },
  chooseDuration(event) {
    const seconds = Number(event.currentTarget.dataset.seconds)
    this.setDefaultDuration(seconds)
  },
  toggleCustom() { this.setData({ customOpen: !this.data.customOpen }) },
  onCustomInput(event) { this.setData({ customInput: event.detail.value }) },
  applyCustom() {
    const seconds = Number(this.data.customInput)
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
      this.setData({ error: '时长请填写 1–3600 秒的整数。' }); return
    }
    this.setDefaultDuration(seconds)
    this.setData({ customOpen: false, error: '' })
  },
  setDefaultDuration(seconds) {
    this.stopTimer()
    const rope = this.data.rope.map(row => row.count === '' && !row.durationEdited ? { ...row, seconds: String(seconds) } : row)
    this.setData({ defaultDuration: seconds, timer: seconds, timerText: timerText(seconds), rope })
    this.refresh()
  },
  editValue(event) {
    const index = Number(event.currentTarget.dataset.index)
    const sport = this.data.sport
    const key = sport === 'rope' ? 'count' : 'cm'
    const rows = this.data[sport].slice()
    rows[index] = { ...rows[index], [key]: event.detail.value }
    this.setData({ [sport]: rows })
    this.refresh()
  },
  editSeconds(event) {
    const index = Number(event.currentTarget.dataset.index)
    const rope = this.data.rope.slice()
    rope[index] = { ...rope[index], seconds: event.detail.value, durationEdited: true }
    this.setData({ rope })
    this.refresh()
  },
  addGroup() {
    const sport = this.data.sport
    const rows = this.data[sport].concat(sport === 'rope' ? emptyRope(this.data.defaultDuration) : emptyJump())
    this.setData({ [sport]: rows })
    this.refresh()
  },
  removeGroup(event) {
    const sport = this.data.sport
    const rows = this.data[sport].slice()
    if (rows.length <= 1) return
    rows.splice(Number(event.currentTarget.dataset.index), 1)
    this.setData({ [sport]: rows })
    this.refresh()
  },
  toggleTimer() {
    if (this.data.running) { this.stopTimer(); return }
    const seconds = this.data.timer <= 0 ? this.data.defaultDuration : this.data.timer
    this.deadline = Date.now() + seconds * 1000
    this.setData({ running: true, timer: seconds, timerText: timerText(seconds) })
    this.timerId = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000))
      if (remaining !== this.data.timer) this.setData({ timer: remaining, timerText: timerText(remaining) })
      if (!remaining) { this.stopTimer(); this.playFinishSound(); wx.vibrateShort({}) }
    }, 250)
  },
  playFinishSound() {
    if (!this.finishAudio) return
    this.finishAudio.stop()
    this.finishAudio.src = SOUNDS.find(sound => sound.id === this.data.soundId).src
    this.finishAudio.play()
  },
  selectFinishSound(event) {
    const soundId = event.currentTarget.dataset.id
    if (!SOUNDS.some(sound => sound.id === soundId)) return
    this.setData({ soundId }, () => this.playFinishSound())
    try { wx.setStorageSync(SOUND_KEY, soundId) } catch (error) {}
  },
  stopTimer() {
    if (this.timerId) clearInterval(this.timerId)
    this.timerId = null
    if (this.data.running) this.setData({ running: false })
  },
  resetTimer() { this.stopTimer(); this.setData({ timer: this.data.defaultDuration, timerText: timerText(this.data.defaultDuration) }) },
  save() {
    const rope = [], jump = []
    for (const row of this.data.rope) {
      if (row.count === '') continue
      const count = Number(row.count)
      const seconds = row.seconds === '' ? null : Number(row.seconds)
      if (!Number.isInteger(count) || count < 0 || count > 10000 ||
        (seconds !== null && (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600))) {
        this.setData({ error: '请检查跳绳次数和每组时长。' }); return
      }
      rope.push({ count, seconds })
    }
    for (const row of this.data.jump) {
      if (row.cm === '') continue
      const cm = Number(row.cm)
      if (!Number.isFinite(cm) || cm < 0 || cm > 1000) {
        this.setData({ error: '请检查跳远距离。' }); return
      }
      jump.push({ cm })
    }
    if (!rope.length && !jump.length) { this.setData({ error: '先填写至少一组成绩吧。' }); return }
    const record = { id: this.data.id, date: this.data.date || null, rope, jump, createdAt: Date.now() }
    const existing = this.data.date && listRecords().find(row => row.id !== record.id && row.date === record.date)
    if (existing) {
      wx.showModal({
        title: '这一天已有记录',
        content: '将本次成绩接着填入，保留原有成绩？',
        success: result => {
          if (result.confirm) this.commit({ ...existing, rope: existing.rope.concat(rope), jump: existing.jump.concat(jump) })
        }
      })
      return
    }
    this.commit(record)
  },
  commit(record) {
    try {
      saveRecord(record, this.data.id)
      this.stopTimer()
      const rope = padRows(record.rope, 'rope')
      const jump = padRows(record.jump, 'jump')
      this.setData({
        id: record.id, date: record.date || '', rope, jump,
        activeRows: this.data.sport === 'rope' ? rope : jump,
        ropeCount: filledCount(rope, 'count'), jumpCount: filledCount(jump, 'cm'),
        saved: true, error: ''
      })
    } catch (error) { this.setData({ error: '保存失败，请检查手机存储空间。' }) }
  },
  closeSaved() { this.setData({ saved: false }); wx.navigateBack() },
  viewTrend() { this.setData({ saved: false }); wx.switchTab({ url: '/pages/trend/trend' }) },
  otherSport() { this.setData({ saved: false, sport: this.data.sport === 'rope' ? 'jump' : 'rope' }); this.refresh() },
  onHide() { this.stopTimer(); if (this.finishAudio) this.finishAudio.stop() },
  onUnload() {
    this.stopTimer()
    if (this.finishAudio) this.finishAudio.destroy()
    this.finishAudio = null
  }
})
