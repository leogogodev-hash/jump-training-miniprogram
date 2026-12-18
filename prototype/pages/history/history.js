const { today, listRecords, saveAllRecords, filled } = require('../../utils/store')
const { MAX_FILE_BYTES, serializeBackup, parseBackup, planImport } = require('../../utils/backup')

function showError(title, content) { wx.showModal({ title, content, showCancel: false }) }
function wasCancelled(error) { return /cancel|取消/i.test((error && (error.errMsg || error.message)) || '') }

Page({
  data: { items: [], backupBusy: false, backupOpen: false },
  onShow() {
    const records = listRecords()
    this.prepareBackup(records)
    const items = records.map(record => {
      const rope = filled(record, 'rope'), jump = filled(record, 'jump')
      return {
        id: record.id, dateLabel: record.date || '日期待补',
        ropeText: rope.length ? rope.map(row => row.count + (row.seconds ? ' / ' + row.seconds + '秒' : ' / 时长待补')).join('、') : '—',
        jumpText: jump.length ? jump.map(row => row.cm).join(' / ') + ' 厘米' : '—',
        pending: !record.date || rope.some(row => !row.seconds),
        count: rope.length + jump.length
      }
    })
    this.setData({ items })
  },
  edit(event) { wx.navigateTo({ url: '/pages/record/record?id=' + event.currentTarget.dataset.id }) },
  goHome() { wx.switchTab({ url: '/pages/home/home' }) },
  toggleBackup() { this.setData({ backupOpen: !this.data.backupOpen }) },
  prepareBackup(records) {
    this.backupFilePath = ''
    if (!records.length || !wx.getFileSystemManager || !wx.env || !wx.env.USER_DATA_PATH) return
    try {
      const filePath = `${wx.env.USER_DATA_PATH}/tiaotiao-backup.json`
      wx.getFileSystemManager().writeFileSync(filePath, serializeBackup(records), 'utf8')
      this.backupFilePath = filePath
    } catch (error) {}
  },
  exportBackup() {
    if (this.data.backupBusy || this.exporting) return
    if (!this.data.items.length) { wx.showToast({ title: '还没有成绩可备份', icon: 'none' }); return }
    if (!wx.shareFileMessage || !this.backupFilePath) {
      showError('暂时无法导出', '请检查手机可用空间，或更新微信后重试。')
      return
    }
    this.exporting = true
    try {
      wx.shareFileMessage({
        filePath: this.backupFilePath,
        fileName: `跳跳打卡备份-${today()}.json`,
        success: () => wx.showToast({ title: '请确认家人已收到备份', icon: 'none', duration: 3000 }),
        fail: error => { if (!wasCancelled(error)) showError('分享失败', '请重试，确认备份文件已发送到聊天后再清理数据。') },
        complete: () => { this.exporting = false }
      })
    } catch (error) {
      this.exporting = false
      showError('导出失败', '成绩仍保存在本机，请重试或检查手机可用空间。')
    }
  },
  importBackup() {
    if (this.data.backupBusy) return
    if (!wx.chooseMessageFile || !wx.getFileSystemManager) {
      showError('暂时无法导入', '当前微信版本不支持选择聊天文件，请更新微信后重试。')
      return
    }
    this.setData({ backupBusy: true })
    try {
      wx.chooseMessageFile({
        count: 1,
        type: 'file',
        extension: ['json'],
        success: result => {
          this.setData({ backupBusy: false })
          const file = result.tempFiles && result.tempFiles[0]
          if (!file || !file.path) { showError('导入失败', '没有读到文件，请重新选择备份。'); return }
          if (file.size > MAX_FILE_BYTES) { showError('文件太大', '请选择跳跳打卡导出的备份文件。'); return }
          try {
            const content = wx.getFileSystemManager().readFileSync(file.path, 'utf8')
            if (content.length > MAX_FILE_BYTES) throw new Error('文件太大')
            const imported = parseBackup(content)
            if (!imported.length) { showError('备份为空', '这个备份文件没有成绩可导入。'); return }
            const preview = planImport(listRecords(), imported)
            if (!preview.added) {
              if (preview.conflicts) showError('发现不同版本', `${preview.conflicts} 条记录与本机内容不同。为避免重复统计，未导入这些记录，本机成绩未更改。`)
              else wx.showToast({ title: '这些成绩已经在本机', icon: 'none' })
              return
            }
            const conflictNote = preview.conflicts ? `；${preview.conflicts} 条同记录不同版本将保留本机，暂不导入` : ''
            wx.showModal({
              title: '确认导入成绩',
              content: `备份有 ${imported.length} 条记录，将新增 ${preview.added} 条、跳过 ${preview.skipped} 条重复记录${conflictNote}。本机记录不会删除。`,
              confirmText: '导入',
              success: choice => {
                if (!choice.confirm) return
                try {
                  const plan = planImport(listRecords(), imported)
                  saveAllRecords(plan.records)
                  this.onShow()
                  wx.showToast({ title: `已导入 ${plan.added} 条`, icon: 'success' })
                } catch (error) { showError('导入失败', '本机记录未更改，请检查手机可用空间后重试。') }
              }
            })
          } catch (error) { showError('无法导入', error.message || '请确认选择了跳跳打卡的备份文件。') }
        },
        fail: error => {
          this.setData({ backupBusy: false })
          if (!wasCancelled(error)) showError('选择文件失败', '请从微信聊天中选择备份文件后重试。')
        }
      })
    } catch (error) {
      this.setData({ backupBusy: false })
      showError('选择文件失败', '请从微信聊天中选择备份文件后重试。')
    }
  }
})
