const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sparkAPI', {
  // 浏览器导航控制
  navigate: (url) => ipcRenderer.invoke('browser:navigate', url),
  goBack: () => ipcRenderer.invoke('browser:back'),
  goForward: () => ipcRenderer.invoke('browser:forward'),
  reload: () => ipcRenderer.invoke('browser:reload'),
  openChat: () => ipcRenderer.invoke('browser:open-chat'),
  openLikes: () => ipcRenderer.invoke('browser:open-likes'),
  toggleDevTools: () => ipcRenderer.invoke('browser:toggle-devtools'),

  // 个人喜好与视频推荐
  getInterestCategories: () => ipcRenderer.invoke('interest:get-categories'),
  scanLikes: () => ipcRenderer.invoke('interest:scan-likes'),
  recommendVideo: (payload) => ipcRenderer.invoke('interest:recommend-video', payload),
  markVideoShared: (payload) => ipcRenderer.invoke('interest:mark-shared', payload),

  // 火花扫描与发送
  scanSparks: () => ipcRenderer.invoke('spark:scan'),
  selectAndFill: (payload) => ipcRenderer.invoke('spark:select-and-fill', payload),
  shareVideoCard: (payload) => ipcRenderer.invoke('spark:share-video-card', payload),
  diagnosePage: () => ipcRenderer.invoke('spark:diagnose'),

  // 提醒与剪贴板
  sendNotification: (payload) => ipcRenderer.invoke('app:notify', payload),
  copyText: (text) => ipcRenderer.invoke('app:copy', text),

  // 配置读写
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (partial) => ipcRenderer.invoke('config:save', partial),
  resetSelectors: () => ipcRenderer.invoke('config:reset-selectors'),

  // 监听主进程推送事件
  onUrlChanged: (cb) => ipcRenderer.on('browser:url-changed', (_e, data) => cb(data)),
  onScheduledScan: (cb) => ipcRenderer.on('spark:scheduled-scan-trigger', () => cb())
});
