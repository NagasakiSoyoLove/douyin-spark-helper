const { app, BrowserWindow, WebContentsView, ipcMain, Notification, clipboard, session } = require('electron');
const path = require('path');
const fs = require('fs');
const {
  DEFAULT_SELECTORS,
  buildScanScript,
  buildFindFriendScript,
  buildFindInputScript,
  buildDiagnosticScript,
  buildScanLikesScript,
  buildFindShareTriggerScript,
  buildInspectSharePopupScript,
  buildVerifyAndFallbackClickShareScript,
  buildScrollShareListScript,
  buildStepScrollShareListScript,
  buildSetShareSearchInputScript
} = require('./scanner');
const {
  INTEREST_CATEGORIES,
  analyzeVideos,
  getCategoryMeta,
  pickCaption
} = require('./interests');

const DOUYIN_CHAT_URL = 'https://www.douyin.com/chat';
const DOUYIN_LIKES_URL = 'https://www.douyin.com/user/self?showTab=like';
const TOP_BAR_HEIGHT = 52;
const SIDEBAR_WIDTH = 420;

let mainWindow = null;
let douyinView = null;
let reminderTimer = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'spark-config.json');
}

function getDefaultConfig() {
  return {
    messages: [
      '续火花🔥',
      '滴，今日火花打卡✨',
      '在吗，来续个火花啦🔥'
    ],
    selectedMessageIndex: 0,
    watchedFriends: [], // 特别关注名单（为空时显示全部非系统好友）
    ignoredFriends: [], // 忽略的好友名单
    minDelaySec: 3,
    maxDelaySec: 6,
    autoCheckEnabled: true,
    autoCheckIntervalMin: 30,
    remindTimes: ['20:00', '22:30'],
    // 个人喜好与视频库
    enabledInterests: [], // 用户手动微调开启的兴趣分类 ID 列表（空数组表示使用全部）
    friendInterests: {}, // { friendName: categoryId } 好友专属偏好分类
    likedVideos: [], // 扫描到的喜欢/收藏视频池
    interestDistribution: [], // 兴趣分布统计
    interestAnalyzedAt: null,
    sharedHistory: {}, // { friendName: [videoId, ...] } 防止重复发同一个视频
    selectors: { ...DEFAULT_SELECTORS }
  };
}

function loadConfig() {
  try {
    const filePath = getConfigPath();
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const defaults = getDefaultConfig();
      return {
        ...defaults,
        ...raw,
        // 始终优先使用最新的内置精准选择器规则
        selectors: { ...defaults.selectors }
      };
    }
  } catch (err) {
    console.error('Failed to load config:', err);
  }
  return getDefaultConfig();
}

function saveConfig(partial) {
  const current = loadConfig();
  const next = {
    ...current,
    ...partial,
    selectors: {
      ...current.selectors,
      ...(partial.selectors || {})
    }
  };
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf-8');
  setupReminderTimer(next);
  return next;
}

function layoutDouyinView() {
  if (!mainWindow || !douyinView) return;
  const [contentWidth, contentHeight] = mainWindow.getContentSize();
  const browserWidth = Math.max(360, contentWidth - SIDEBAR_WIDTH);
  const browserHeight = Math.max(300, contentHeight - TOP_BAR_HEIGHT);
  douyinView.setBounds({
    x: 0,
    y: TOP_BAR_HEIGHT,
    width: browserWidth,
    height: browserHeight
  });
}

function setupReminderTimer(config) {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
  if (!config.autoCheckEnabled) return;

  const intervalMs = Math.max(5, Number(config.autoCheckIntervalMin) || 30) * 60 * 1000;
  reminderTimer = setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('spark:scheduled-scan-trigger');
    }
  }, intervalMs);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    title: '抖音火花助手',
    backgroundColor: '#121318',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // 使用独立持久化分区保存抖音登录态
  const douyinSession = session.fromPartition('persist:douyin');
  const chromeUA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
  douyinSession.setUserAgent(chromeUA);

  douyinView = new WebContentsView({
    webPreferences: {
      session: douyinSession,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.contentView.addChildView(douyinView);
  layoutDouyinView();

  // 允许抖音内部链接在当前内置浏览器打开
  douyinView.webContents.setWindowOpenHandler(({ url }) => {
    douyinView.webContents.loadURL(url);
    return { action: 'deny' };
  });

  const notifyUrlChange = () => {
    if (!mainWindow || mainWindow.isDestroyed() || !douyinView) return;
    mainWindow.webContents.send('browser:url-changed', {
      url: douyinView.webContents.getURL(),
      title: douyinView.webContents.getTitle(),
      canGoBack: douyinView.webContents.navigationHistory.canGoBack(),
      canGoForward: douyinView.webContents.navigationHistory.canGoForward()
    });
  };

  douyinView.webContents.on('did-navigate', notifyUrlChange);
  douyinView.webContents.on('did-navigate-in-page', notifyUrlChange);
  douyinView.webContents.on('did-finish-load', notifyUrlChange);

  douyinView.webContents.loadURL(DOUYIN_CHAT_URL);

  mainWindow.on('resize', layoutDouyinView);
  mainWindow.on('closed', () => {
    mainWindow = null;
    douyinView = null;
  });

  setupReminderTimer(loadConfig());
}

// 注册 IPC 处理器
function registerIpcHandlers() {
  ipcMain.handle('browser:navigate', async (_e, url) => {
    if (!douyinView) return false;
    let target = (url || '').trim();
    if (!target) return false;
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    try {
      await douyinView.webContents.loadURL(target);
    } catch (err) {
      if (err && err.code !== 'ERR_ABORTED') throw err;
    }
    return true;
  });

  ipcMain.handle('browser:back', () => {
    if (douyinView && douyinView.webContents.navigationHistory.canGoBack()) {
      douyinView.webContents.navigationHistory.goBack();
    }
  });

  ipcMain.handle('browser:forward', () => {
    if (douyinView && douyinView.webContents.navigationHistory.canGoForward()) {
      douyinView.webContents.navigationHistory.goForward();
    }
  });

  ipcMain.handle('browser:reload', () => {
    if (douyinView) douyinView.webContents.reload();
  });

  ipcMain.handle('browser:open-chat', async () => {
    if (!douyinView) return;
    try {
      await douyinView.webContents.loadURL(DOUYIN_CHAT_URL);
    } catch (err) {
      if (err && err.code !== 'ERR_ABORTED') console.error(err);
    }
  });

  ipcMain.handle('browser:open-likes', async () => {
    if (!douyinView) return;
    try {
      await douyinView.webContents.loadURL(DOUYIN_LIKES_URL);
    } catch (err) {
      if (err && err.code !== 'ERR_ABORTED') console.error(err);
    }
  });

  ipcMain.handle('interest:get-categories', () => INTEREST_CATEGORIES);

  ipcMain.handle('interest:scan-likes', async () => {
    if (!douyinView) return { ok: false, error: '内置浏览器未就绪' };
    try {
      const scanRes = await douyinView.webContents.executeJavaScript(buildScanLikesScript(8), true);
      if (!scanRes || !scanRes.ok) {
        return scanRes || { ok: false, error: '扫描喜欢列表失败' };
      }
      if (!scanRes.videos || scanRes.videos.length === 0) {
        return {
          ok: false,
          error: '未扫描到视频卡片，请先确认左侧已登录并处于「我的 → 喜欢/收藏」页面。'
        };
      }

      const analysis = analyzeVideos(scanRes.videos);
      const topIds = analysis.distribution.slice(0, 4).map((d) => d.id);
      const cfg = loadConfig();
      const nextEnabled = cfg.enabledInterests && cfg.enabledInterests.length > 0 ? cfg.enabledInterests : topIds;

      const updated = saveConfig({
        likedVideos: analysis.videos,
        interestDistribution: analysis.distribution,
        interestAnalyzedAt: analysis.analyzedAt,
        enabledInterests: nextEnabled
      });

      return {
        ok: true,
        count: analysis.videos.length,
        distribution: analysis.distribution,
        config: updated
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('interest:recommend-video', (_e, { friendName, preferredCategory, excludeIds = [] }) => {
    const cfg = loadConfig();
    const videos = cfg.likedVideos || [];
    if (videos.length === 0) {
      return { ok: false, code: 'EMPTY_POOL', error: '还没有扫描个人喜好视频库，请先去「🎯 喜好分析」扫描一次。' };
    }

    const sentSet = new Set([...(cfg.sharedHistory?.[friendName] || []), ...excludeIds]);
    const targetCategory = preferredCategory || cfg.friendInterests?.[friendName] || null;
    const enabledSet = new Set(cfg.enabledInterests || []);

    const filterPool = (list) => list.filter((v) => !sentSet.has(v.id));

    // 优先级：1) 指定/好友专属分类未发过 -> 2) 用户勾选偏好分类未发过 -> 3) 全库未发过 -> 4) 允许复用未在本次排除的
    let candidates = [];
    if (targetCategory) {
      candidates = filterPool(videos.filter((v) => v.categoryId === targetCategory));
    }
    if (candidates.length === 0 && enabledSet.size > 0) {
      candidates = filterPool(videos.filter((v) => enabledSet.has(v.categoryId)));
    }
    if (candidates.length === 0) {
      candidates = filterPool(videos);
    }
    if (candidates.length === 0) {
      candidates = videos.filter((v) => !excludeIds.includes(v.id));
    }
    if (candidates.length === 0) {
      candidates = videos;
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const catMeta = getCategoryMeta(picked.categoryId);
    const caption = pickCaption(picked.categoryId);

    return {
      ok: true,
      video: picked,
      category: catMeta,
      caption,
      fullMessage: `${caption}\n${picked.url}`
    };
  });

  ipcMain.handle('interest:mark-shared', (_e, { friendName, videoId }) => {
    if (!friendName || !videoId) return false;
    const cfg = loadConfig();
    const history = { ...(cfg.sharedHistory || {}) };
    const list = Array.isArray(history[friendName]) ? history[friendName] : [];
    if (!list.includes(videoId)) {
      list.push(videoId);
      history[friendName] = list.slice(-100);
      saveConfig({ sharedHistory: history });
    }
    return true;
  });

  ipcMain.handle('browser:toggle-devtools', () => {
    if (!douyinView) return;
    if (douyinView.webContents.isDevToolsOpened()) {
      douyinView.webContents.closeDevTools();
    } else {
      douyinView.webContents.openDevTools({ mode: 'detach' });
    }
  });

  ipcMain.handle('spark:scan', async () => {
    if (!douyinView) return { ok: false, error: '内置浏览器未就绪', friends: [] };
    const cfg = loadConfig();
    const script = buildScanScript(cfg.selectors);
    return douyinView.webContents.executeJavaScript(script, true);
  });

  ipcMain.handle('spark:select-and-fill', async (_e, { friendName, message, autoSubmit }) => {
    if (!douyinView) return { ok: false, error: '内置浏览器未就绪' };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const wc = douyinView.webContents;

    const nativeClick = async (x, y) => {
      wc.sendInputEvent({ type: 'mouseMove', x, y });
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      await wait(40);
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    };

    try {
      const cfg = loadConfig();

      // 1. 查找好友会话行坐标
      const findFriend = await wc.executeJavaScript(buildFindFriendScript(friendName, cfg.selectors), true);
      if (!findFriend || !findFriend.ok) {
        return findFriend || { ok: false, error: '未找到好友会话：' + friendName };
      }

      // 2. 用原生鼠标点击打开该好友聊天窗口
      wc.focus();
      await wait(120);
      await nativeClick(findFriend.targetPoint.x, findFriend.targetPoint.y);
      await wait(650);

      // 3. 轮询等待聊天输入框出现（最多约 2.5 秒）
      let inputInfo = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        inputInfo = await wc.executeJavaScript(buildFindInputScript(cfg.selectors), true);
        if (inputInfo && inputInfo.ok) break;
        await wait(300);
      }

      if (!inputInfo || !inputInfo.ok) {
        return {
          ok: false,
          code: 'INPUT_NOT_FOUND',
          error: `已点击「${friendName}」会话，但未找到聊天输入框（请确认该好友可发送私信）。`
        };
      }

      // 4. 原生点击输入框并写入文案
      wc.focus();
      await nativeClick(inputInfo.inputPoint.x, inputInfo.inputPoint.y);
      await wait(180);
      await wc.insertText(String(message || ''));
      await wait(260);

      if (!autoSubmit) {
        return { ok: true, mode: 'filled', friendName, message };
      }

      // 5. 确认后发送：发送真实回车键（Return）
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
      wc.sendInputEvent({ type: 'char', keyCode: 'Return' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      await wait(300);

      // 若页面上有显式发送按钮，补一次点击以防回车只换行
      if (inputInfo.sendBtnPoint) {
        await nativeClick(inputInfo.sendBtnPoint.x, inputInfo.sendBtnPoint.y);
        await wait(250);
      }

      return { ok: true, mode: 'sent', friendName, message };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('spark:share-video-card', async (_e, { friendName, videoUrl, caption, autoSubmit }) => {
    if (!douyinView) return { ok: false, error: '内置浏览器未就绪' };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const wc = douyinView.webContents;

    const nativeClick = async (x, y) => {
      wc.sendInputEvent({ type: 'mouseMove', x, y });
      await wait(40);
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      await wait(45);
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    };

    try {
      // 1. 打开目标视频播放页（如果当前已经在该视频页，则直接复用，不再重复刷新页面）
      const currentUrl = (wc.getURL() || '').split('?')[0];
      const targetUrl = String(videoUrl || '').split('?')[0];
      if (!currentUrl || currentUrl !== targetUrl) {
        try {
          await wc.loadURL(videoUrl);
        } catch (err) {
          if (err && err.code !== 'ERR_ABORTED') throw err;
        }
        await wait(1600);
      } else {
        await wait(300);
      }

      // 2. 查找视频页上的原生「分享」按钮
      let trigger = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        trigger = await wc.executeJavaScript(buildFindShareTriggerScript(), true);
        if (trigger && trigger.ok) break;
        await wait(350);
      }

      if (!trigger || !trigger.ok) {
        return { ok: false, error: trigger?.error || '未找到视频页的「分享」按钮' };
      }

      // 封装打开「分享给朋友」面板的方法
      const openSharePopup = async () => {
        wc.focus();
        wc.sendInputEvent({ type: 'mouseMove', x: trigger.point.x, y: trigger.point.y });
        await wait(450);

        let res = null;
        for (let attempt = 0; attempt < 8; attempt++) {
          res = await wc.executeJavaScript(buildInspectSharePopupScript(friendName), true);
          if (res && res.popupDetected && (res.hasFriendsLoaded || res.searchPoint)) break;
          if (attempt === 1) {
            await nativeClick(trigger.point.x, trigger.point.y);
          }
          await wait(350);
        }
        return res;
      };

      // 3. 首次打开分享面板
      let popup = await openSharePopup();
      if (!popup || !popup.popupDetected) {
        return { ok: false, error: '已点击分享按钮，但未检测到「分享给朋友」弹窗。' };
      }

      // 4. 如果当前可见好友里没直接看到目标好友：优先在分享列表里逐屏向下翻找（比搜索框更稳！）
      if (!popup.friendSharePoint && !popup.avatarSelectPoint && !popup.hasFriendsLoaded && popup.moreBtnPoint) {
        await nativeClick(popup.moreBtnPoint.x, popup.moreBtnPoint.y);
        await wait(600);
        popup = await wc.executeJavaScript(buildInspectSharePopupScript(friendName), true);
      }

      if (!popup.friendSharePoint && !popup.avatarSelectPoint) {
        const wheelPt = popup.panelCenterPoint || { x: 280, y: 420 };
        // 先把鼠标悬停到分享面板列表区域内，避免移出导致浮层关闭
        wc.sendInputEvent({ type: 'mouseMove', x: wheelPt.x, y: wheelPt.y });
        await wait(120);

        let stagnant = 0;
        for (let step = 0; step < 35; step++) {
          // 优先滚动 DOM 容器，若无独立容器则用原生鼠标滚轮
          const stepRes = await wc.executeJavaScript(buildStepScrollShareListScript(190), true);
          if (!stepRes || !stepRes.moved) {
            wc.sendInputEvent({
              type: 'mouseWheel',
              x: wheelPt.x,
              y: wheelPt.y,
              deltaX: 0,
              deltaY: -220,
              canScroll: true
            });
          }
          await wait(240);

          popup = await wc.executeJavaScript(buildInspectSharePopupScript(friendName), true);
          if (!popup || !popup.popupDetected) {
            // 如果浮层意外关闭，重新打开一次继续找
            popup = await openSharePopup();
            if (!popup || !popup.popupDetected) break;
          }
          if (popup.friendSharePoint || popup.avatarSelectPoint) {
            break;
          }
          if (stepRes && stepRes.hasBox && !stepRes.moved && stepRes.atBottom) {
            stagnant++;
            if (stagnant >= 2) break;
          } else {
            stagnant = 0;
          }
        }
      }

      if (!popup || (!popup.friendSharePoint && !popup.avatarSelectPoint)) {
        const debugHint = `当前可见好友=[${(popup?.visibleRowNames || []).join(' | ')}]`;
        return {
          ok: false,
          error: `已翻找分享列表但未找到好友「${friendName}」（${debugHint}），你可以在左侧直接点分享。`
        };
      }

      // 5. 若有附言/留言框且设置了配文，填入配文
      if (popup.notePoint && caption) {
        await nativeClick(popup.notePoint.x, popup.notePoint.y);
        await wait(140);
        await wc.insertText(String(caption));
        await wait(180);
      }

      if (!autoSubmit) {
        return { ok: true, mode: 'ready', friendName, videoUrl };
      }

      // 6. 点击分享给该好友（发送抖音原生视频封面卡片，只点一次避免重复发送）
      if (popup.friendSharePoint) {
        await nativeClick(popup.friendSharePoint.x, popup.friendSharePoint.y);
      } else if (popup.avatarSelectPoint) {
        await nativeClick(popup.avatarSelectPoint.x, popup.avatarSelectPoint.y);
        await wait(300);
        if (popup.confirmShareBtnPoint) {
          await nativeClick(popup.confirmShareBtnPoint.x, popup.confirmShareBtnPoint.y);
        }
      }

      // 7. 留足时间让抖音完成分享请求再切回私信页
      await wait(1400);

      return { ok: true, mode: 'sent-card', confirmed: true, friendName, videoUrl };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('spark:diagnose', async () => {
    if (!douyinView) return { error: '内置浏览器未就绪' };
    return douyinView.webContents.executeJavaScript(buildDiagnosticScript(), true);
  });

  ipcMain.handle('app:notify', (_e, { title, body }) => {
    if (Notification.isSupported()) {
      const n = new Notification({
        title: title || '抖音火花提醒',
        body: body || ''
      });
      n.show();
      return true;
    }
    return false;
  });

  ipcMain.handle('app:copy', (_e, text) => {
    clipboard.writeText(text || '');
    return true;
  });

  ipcMain.handle('config:get', () => loadConfig());
  ipcMain.handle('config:save', (_e, partial) => saveConfig(partial));
  ipcMain.handle('config:reset-selectors', () => saveConfig({ selectors: { ...DEFAULT_SELECTORS } }));
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
