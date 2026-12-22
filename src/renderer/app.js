const state = {
  config: null,
  categories: [],
  activeView: 'spark',
  friends: [],
  filter: 'pending',
  sparkOnly: true,
  hideSystem: true,
  selectedIds: new Set(),
  pendingConfirmFriends: [],
  confirmContentType: 'video', // 'video' | 'text'
  currentRecVideo: null,
  excludedVideoIds: [],
  isBatchRunning: false,
  stopRequested: false
};

const el = {
  urlForm: document.getElementById('url-form'),
  urlInput: document.getElementById('url-input'),
  btnBack: document.getElementById('btn-back'),
  btnForward: document.getElementById('btn-forward'),
  btnReload: document.getElementById('btn-reload'),
  btnChat: document.getElementById('btn-chat'),
  btnLikes: document.getElementById('btn-likes'),
  btnSettings: document.getElementById('btn-settings'),

  viewSpark: document.getElementById('view-spark'),
  viewInterest: document.getElementById('view-interest'),

  btnGotoLikes: document.getElementById('btn-goto-likes'),
  btnScanLikes: document.getElementById('btn-scan-likes'),
  interestStatus: document.getElementById('interest-status'),
  videoPoolCount: document.getElementById('video-pool-count'),
  interestBars: document.getElementById('interest-bars'),
  interestChips: document.getElementById('interest-chips'),
  videoFilterCategory: document.getElementById('video-filter-category'),
  videoPoolList: document.getElementById('video-pool-list'),

  statPending: document.getElementById('stat-pending'),
  statDone: document.getElementById('stat-done'),
  statTotal: document.getElementById('stat-total'),

  btnScan: document.getElementById('btn-scan'),
  btnRemindNotify: document.getElementById('btn-remind-notify'),
  btnCopyList: document.getElementById('btn-copy-list'),
  scanStatus: document.getElementById('scan-status'),

  messageSelect: document.getElementById('message-select'),
  customMessageInput: document.getElementById('custom-message-input'),
  toggleSparkOnly: document.getElementById('toggle-spark-only'),
  friendList: document.getElementById('friend-list'),
  selectAllPending: document.getElementById('select-all-pending'),
  selectedCount: document.getElementById('selected-count'),
  btnBatchConfirm: document.getElementById('btn-batch-confirm'),

  confirmOverlay: document.getElementById('confirm-overlay'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmVideoPanel: document.getElementById('confirm-video-panel'),
  confirmTextPanel: document.getElementById('confirm-text-panel'),
  confirmVideoCategory: document.getElementById('confirm-video-category'),
  btnShuffleVideo: document.getElementById('btn-shuffle-video'),
  confirmVideoPreview: document.getElementById('confirm-video-preview'),
  sameVideoRow: document.getElementById('same-video-row'),
  toggleSameVideo: document.getElementById('toggle-same-video'),
  confirmVideoCaption: document.getElementById('confirm-video-caption'),
  confirmMessagePreview: document.getElementById('confirm-message-preview'),
  confirmFriendCount: document.getElementById('confirm-friend-count'),
  confirmFriendList: document.getElementById('confirm-friend-list'),
  delayRangeText: document.getElementById('delay-range-text'),
  batchProgress: document.getElementById('batch-progress'),
  progressText: document.getElementById('progress-text'),
  progressBar: document.getElementById('progress-bar'),
  btnCloseConfirm: document.getElementById('btn-close-confirm'),
  btnCancelConfirm: document.getElementById('btn-cancel-confirm'),
  btnStopBatch: document.getElementById('btn-stop-batch'),
  btnExecuteSend: document.getElementById('btn-execute-send'),

  settingsOverlay: document.getElementById('settings-overlay'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  cfgMessages: document.getElementById('cfg-messages'),
  cfgMinDelay: document.getElementById('cfg-min-delay'),
  cfgMaxDelay: document.getElementById('cfg-max-delay'),
  cfgAutoCheck: document.getElementById('cfg-auto-check'),
  cfgAutoInterval: document.getElementById('cfg-auto-interval'),
  btnDevtools: document.getElementById('btn-devtools'),
  btnDiagnose: document.getElementById('btn-diagnose'),
  btnResetSelectors: document.getElementById('btn-reset-selectors'),
  diagnoseOutput: document.getElementById('diagnose-output'),
  btnSaveSettings: document.getElementById('btn-save-settings')
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setStatus(text) {
  el.scanStatus.textContent = text;
}

function getActiveMessage() {
  const custom = el.customMessageInput.value.trim();
  if (custom) return custom;
  return el.messageSelect.value || '续火花🔥';
}

function getBaseFriends() {
  return state.friends.filter((f) => {
    if (state.hideSystem && f.isSystem) return false;
    if (state.sparkOnly && !f.hasSpark) return false;
    return true;
  });
}

function getVisibleFriends() {
  const rank = { expiring: 0, pending: 1, done: 2 };
  return getBaseFriends()
    .filter((f) => {
      if (state.filter === 'pending') return f.status === 'pending' || f.status === 'expiring';
      if (state.filter === 'done') return f.status === 'done';
      return true;
    })
    .sort((a, b) => {
      const ra = rank[a.status] ?? 1;
      const rb = rank[b.status] ?? 1;
      if (ra !== rb) return ra - rb;
      // 同状态按火花天数从高到低排，优先保护高天数大火花
      return (b.sparkDays || 0) - (a.sparkDays || 0);
    });
}

function renderMessageOptions() {
  const msgs = state.config?.messages || ['续火花🔥'];
  el.messageSelect.innerHTML = '';
  msgs.forEach((m, idx) => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    if (idx === (state.config?.selectedMessageIndex || 0)) opt.selected = true;
    el.messageSelect.appendChild(opt);
  });
}

function updateStats() {
  const base = getBaseFriends();
  const pending = base.filter((f) => f.status === 'pending' || f.status === 'expiring').length;
  const done = base.filter((f) => f.status === 'done').length;
  el.statPending.textContent = String(pending);
  el.statDone.textContent = String(done);
  el.statTotal.textContent = String(base.length);
}

function updateSelectionFooter() {
  const count = state.selectedIds.size;
  el.selectedCount.textContent = String(count);
  el.btnBatchConfirm.disabled = count === 0;
}

function renderFriendList() {
  updateStats();
  const list = getVisibleFriends();

  if (list.length === 0) {
    el.friendList.innerHTML = `
      <div class="empty-state">
        ${state.friends.length === 0 ? '暂无扫描数据' : '当前筛选下没有好友'}<br />
        <span>${state.friends.length === 0 ? '登录左侧抖音私信页后，点击上方「扫描当前私信火花」' : '可以切换上方标签或重新扫描'}</span>
      </div>`;
    updateSelectionFooter();
    return;
  }

  el.friendList.innerHTML = '';
  for (const friend of list) {
    const card = document.createElement('div');
    card.className = `friend-card ${friend.status === 'done' ? 'done' : ''}`;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'friend-check';
    checkbox.checked = state.selectedIds.has(friend.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedIds.add(friend.id);
      else state.selectedIds.delete(friend.id);
      updateSelectionFooter();
    });

    let avatarEl;
    if (friend.avatar) {
      avatarEl = document.createElement('img');
      avatarEl.className = 'avatar';
      avatarEl.src = friend.avatar;
      avatarEl.alt = friend.name;
    } else {
      avatarEl = document.createElement('div');
      avatarEl.className = 'avatar';
      avatarEl.textContent = (friend.name || '?').slice(0, 1);
    }

    const info = document.createElement('div');
    info.className = 'friend-info';

    const statusBadgeClass =
      friend.status === 'done' ? 'done' : friend.status === 'expiring' ? 'expiring' : 'pending';
    const statusBadgeText =
      friend.status === 'done' ? '今日已续' : friend.status === 'expiring' ? '即将熄灭' : '未续';

    const sparkIcon = friend.sparkLitState === 'dim' ? '🩶' : '🔥';
    const sparkBadgeHtml = friend.hasSpark
      ? `<span class="badge spark">${sparkIcon}${friend.sparkDays ? ' ' + friend.sparkDays + '天' : ''}</span>`
      : '';

    info.innerHTML = `
      <div class="friend-top">
        <span class="friend-name"></span>
        <span class="badge ${statusBadgeClass}">${statusBadgeText}</span>
        ${sparkBadgeHtml}
      </div>
      <div class="friend-meta">
        <span class="friend-last-msg"></span>
        <span class="friend-time"></span>
      </div>
    `;
    info.querySelector('.friend-name').textContent = friend.name;
    info.querySelector('.friend-last-msg').textContent = friend.lastMsg || '无最近消息预览';
    info.querySelector('.friend-time').textContent = friend.timeStr || '';

    const actions = document.createElement('div');
    actions.className = 'friend-actions';

    const fillBtn = document.createElement('button');
    fillBtn.className = 'btn tiny accent';
    fillBtn.textContent = '去续火花';
    fillBtn.title = '打开确认弹窗并预填或发送消息';
    fillBtn.addEventListener('click', () => {
      openConfirmModal([friend]);
    });

    actions.appendChild(fillBtn);

    card.appendChild(checkbox);
    card.appendChild(avatarEl);
    card.appendChild(info);
    card.appendChild(actions);
    el.friendList.appendChild(card);
  }

  updateSelectionFooter();
}

async function runScan(isScheduled = false) {
  el.btnScan.disabled = true;
  el.btnScan.textContent = '⏳ 正在识别私信与火花...';
  try {
    const res = await window.sparkAPI.scanSparks();
    if (!res || !res.ok) {
      setStatus(`扫描失败：${res?.error || '未知错误'}`);
      return;
    }

    if (!res.isLoggedIn) {
      setStatus('检测到左侧抖音尚未登录，请先扫码登录并打开私信列表。');
      return;
    }

    state.friends = res.friends || [];
    // 清理已不存在的勾选项
    const validIds = new Set(state.friends.map((f) => f.id));
    for (const id of Array.from(state.selectedIds)) {
      if (!validIds.has(id)) state.selectedIds.delete(id);
    }

    renderFriendList();

    const baseFriends = getBaseFriends();
    const pendingList = baseFriends.filter((f) => f.status === 'pending' || f.status === 'expiring');
    const nowTime = new Date().toLocaleTimeString('zh-CN', { hour12: false });

    if (state.friends.length === 0) {
      setStatus(`扫描完成 (${nowTime})：未识别到私信会话，请确认左侧已打开「私信」列表，或点击右上角⚙️进行页面诊断。`);
    } else {
      const sparkTotal = state.friends.filter((f) => f.hasSpark).length;
      setStatus(
        `全量扫描完成 (${nowTime})：共翻页扫描 ${state.friends.length} 个会话，找到 ${sparkTotal} 位有火花好友，其中 ${pendingList.length} 人今日未续。`
      );
      if (isScheduled && pendingList.length > 0) {
        await triggerDesktopNotification(pendingList);
      }
    }
  } catch (err) {
    setStatus(`扫描出错：${err.message || err}`);
  } finally {
    el.btnScan.disabled = false;
    el.btnScan.textContent = '🔍 扫描当前私信火花';
  }
}

async function triggerDesktopNotification(customPendingList = null) {
  const pending =
    customPendingList ||
    getBaseFriends().filter((f) => f.status === 'pending' || f.status === 'expiring');

  if (pending.length === 0) {
    await window.sparkAPI.sendNotification({
      title: '抖音火花助手',
      body: '太棒了！当前扫描到的好友今天都已续过火花 🔥'
    });
    setStatus('已发送桌面提醒：今日火花均已续上。');
    return;
  }

  const names = pending.slice(0, 6).map((f) => f.name).join('、');
  const suffix = pending.length > 6 ? ` 等 ${pending.length} 人` : `（共 ${pending.length} 人）`;
  await window.sparkAPI.sendNotification({
    title: `有 ${pending.length} 位好友今日未续火花 🔥`,
    body: `待续名单：${names}${suffix}`
  });
  setStatus(`已发送桌面提醒：${pending.length} 位好友待续火花。`);
}

function switchSidebarView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.view === viewName);
  });
  el.viewSpark.classList.toggle('hidden', viewName !== 'spark');
  el.viewInterest.classList.toggle('hidden', viewName !== 'interest');
}

function getCategoryById(id) {
  return state.categories.find((c) => c.id === id) || { id: 'life', name: '生活精选', icon: '🌟' };
}

function renderInterestPanel() {
  const videos = state.config?.likedVideos || [];
  const dist = state.config?.interestDistribution || [];
  const enabled = new Set(state.config?.enabledInterests || []);

  el.videoPoolCount.textContent = `视频库：${videos.length} 条`;

  // 1. 渲染兴趣占比条
  if (dist.length === 0) {
    el.interestBars.innerHTML = '<div class="empty-mini">暂未分析，扫描你的「喜欢」列表后会在这里生成兴趣占比。</div>';
  } else {
    el.interestBars.innerHTML = '';
    for (const item of dist) {
      const row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML = `
        <div class="bar-label">
          <span>${item.icon} ${item.name}</span>
          <span style="color:#98a0b3">${item.count} 条 (${item.percent}%)</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, item.percent)}%"></div></div>
      `;
      el.interestBars.appendChild(row);
    }
  }

  // 2. 渲染可手动微调的兴趣标签 Chips
  el.interestChips.innerHTML = '';
  for (const cat of state.categories) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `chip ${enabled.has(cat.id) ? 'active' : ''}`;
    chip.textContent = `${cat.icon} ${cat.name}`;
    chip.addEventListener('click', async () => {
      const next = new Set(state.config?.enabledInterests || []);
      if (next.has(cat.id)) next.delete(cat.id);
      else next.add(cat.id);
      state.config = await window.sparkAPI.saveConfig({ enabledInterests: Array.from(next) });
      renderInterestPanel();
    });
    el.interestChips.appendChild(chip);
  }

  // 3. 填充分类筛选下拉框
  const prevFilter = el.videoFilterCategory.value || 'all';
  el.videoFilterCategory.innerHTML = '<option value="all">全部分类</option>';
  el.confirmVideoCategory.innerHTML = '<option value="">按个人喜好智能匹配</option>';
  for (const cat of state.categories) {
    const count = videos.filter((v) => v.categoryId === cat.id).length;
    const opt1 = document.createElement('option');
    opt1.value = cat.id;
    opt1.textContent = `${cat.icon} ${cat.name} (${count})`;
    if (cat.id === prevFilter) opt1.selected = true;
    el.videoFilterCategory.appendChild(opt1);

    if (count > 0) {
      const opt2 = document.createElement('option');
      opt2.value = cat.id;
      opt2.textContent = `${cat.icon} ${cat.name} (${count}条)`;
      el.confirmVideoCategory.appendChild(opt2);
    }
  }

  // 4. 渲染视频库列表
  const filterCat = el.videoFilterCategory.value || 'all';
  const filteredVideos = filterCat === 'all' ? videos : videos.filter((v) => v.categoryId === filterCat);

  if (filteredVideos.length === 0) {
    el.videoPoolList.innerHTML = '<div class="empty-mini">当前分类暂无视频</div>';
  } else {
    el.videoPoolList.innerHTML = '';
    for (const v of filteredVideos.slice(0, 30)) {
      const cat = getCategoryById(v.categoryId);
      const card = document.createElement('div');
      card.className = 'video-item-card';
      card.innerHTML = `
        ${v.cover ? `<img class="video-thumb" src="${v.cover}" alt="" />` : '<div class="video-thumb"></div>'}
        <div class="video-item-info">
          <div class="video-item-title"></div>
          <div><span class="badge spark">${cat.icon} ${cat.name}</span></div>
        </div>
      `;
      card.querySelector('.video-item-title').textContent = v.title;
      el.videoPoolList.appendChild(card);
    }
  }
}

async function loadRecommendedVideoForConfirm() {
  const firstFriend = state.pendingConfirmFriends[0];
  if (!firstFriend) return;
  const preferredCategory = el.confirmVideoCategory.value || null;
  const res = await window.sparkAPI.recommendVideo({
    friendName: firstFriend.name,
    preferredCategory,
    excludeIds: state.excludedVideoIds
  });

  if (!res || !res.ok) {
    state.currentRecVideo = null;
    el.confirmVideoPreview.innerHTML = `
      <div class="empty-mini">
        ${res?.error || '暂无可推荐的视频'}<br />
        <button type="button" id="btn-jump-interest" class="btn tiny primary" style="margin-top:6px">去扫描「我的喜欢」</button>
      </div>`;
    el.confirmVideoCaption.value = '';
    const jumpBtn = document.getElementById('btn-jump-interest');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        el.confirmOverlay.classList.add('hidden');
        switchSidebarView('interest');
        window.sparkAPI.openLikes();
      });
    }
    return;
  }

  state.currentRecVideo = res;
  const { video, category, caption } = res;
  el.confirmVideoPreview.innerHTML = `
    <div class="video-item-card" style="background:transparent;border:none;padding:0">
      ${video.cover ? `<img class="video-thumb" src="${video.cover}" alt="" />` : '<div class="video-thumb"></div>'}
      <div class="video-item-info">
        <div class="video-item-title"></div>
        <div style="display:flex;gap:6px;align-items:center;margin-top:2px">
          <span class="badge spark">${category.icon} ${category.name}</span>
          ${state.pendingConfirmFriends.length > 1 ? '<span class="sub-hint">已默认共享给全部勾选好友</span>' : ''}
        </div>
      </div>
    </div>
  `;
  el.confirmVideoPreview.querySelector('.video-item-title').textContent = video.title;
  el.confirmVideoCaption.value = caption;
}

function setConfirmContentType(ctype) {
  state.confirmContentType = ctype;
  document.querySelectorAll('.ctype-btn').forEach((b) => b.classList.toggle('active', b.dataset.ctype === ctype));
  el.confirmVideoPanel.classList.toggle('hidden', ctype !== 'video');
  el.confirmTextPanel.classList.toggle('hidden', ctype !== 'text');
}

function openConfirmModal(friends) {
  if (!friends || friends.length === 0) return;
  state.pendingConfirmFriends = friends;
  state.excludedVideoIds = [];
  const msg = getActiveMessage();

  el.confirmTitle.textContent = friends.length === 1 ? `确认续火花 · ${friends[0].name}` : '批量确认续火花';
  el.confirmMessagePreview.textContent = msg;
  el.confirmFriendCount.textContent = String(friends.length);
  el.delayRangeText.textContent = `${state.config.minDelaySec}~${state.config.maxDelaySec}`;

  el.confirmFriendList.innerHTML = '';
  for (const f of friends) {
    const li = document.createElement('li');
    li.innerHTML = `<span></span><span style="color:#98a0b3">${f.timeStr || '未续'}</span>`;
    li.firstElementChild.textContent = f.name + (f.sparkDays ? ` (🔥${f.sparkDays}天)` : '');
    el.confirmFriendList.appendChild(li);
  }

  // 如果已有喜好视频库，默认推荐「分享喜好视频」，否则默认文字但可随时切视频
  const hasPool = (state.config?.likedVideos || []).length > 0;
  setConfirmContentType(hasPool ? 'video' : 'text');
  if (hasPool) {
    loadRecommendedVideoForConfirm();
  }

  el.batchProgress.classList.add('hidden');
  el.btnStopBatch.classList.add('hidden');
  el.btnStopBatch.disabled = false;
  el.btnExecuteSend.classList.remove('hidden');
  el.btnExecuteSend.disabled = false;
  el.btnCancelConfirm.disabled = false;
  el.btnCancelConfirm.textContent = '取消';
  el.confirmOverlay.classList.remove('hidden');
}

function closeConfirmModal() {
  if (state.isBatchRunning) return;
  el.confirmOverlay.classList.add('hidden');
}

async function buildPayloadForFriend(friend, index) {
  if (state.confirmContentType === 'text') {
    return { type: 'text', message: getActiveMessage(), videoId: null };
  }

  // 分享喜好视频模式：勾选「共享同一条视频」时所有人都发当前选中的这条
  const shareSameVideo = !el.toggleSameVideo || el.toggleSameVideo.checked;
  if ((index === 0 || shareSameVideo) && state.currentRecVideo && state.currentRecVideo.ok) {
    const caption = el.confirmVideoCaption.value.trim() || state.currentRecVideo.caption;
    return {
      type: 'video-card',
      videoUrl: state.currentRecVideo.video.url,
      videoId: state.currentRecVideo.video.id,
      caption
    };
  }

  const preferredCategory = el.confirmVideoCategory.value || null;
  const rec = await window.sparkAPI.recommendVideo({
    friendName: friend.name,
    preferredCategory,
    excludeIds: state.excludedVideoIds
  });
  if (rec && rec.ok) {
    state.excludedVideoIds.push(rec.video.id);
    return {
      type: 'video-card',
      videoUrl: rec.video.url,
      videoId: rec.video.id,
      caption: rec.caption
    };
  }
  return { type: 'text', message: getActiveMessage(), videoId: null };
}

async function executeConfirmedSend() {
  const friends = state.pendingConfirmFriends;
  if (!friends.length) return;

  const mode = document.querySelector('input[name="send-mode"]:checked')?.value || 'auto-send';
  const usedVideoCard = state.confirmContentType === 'video';

  // 模式一：仅预填/打开分享面板不自动发
  if (mode === 'fill-only') {
    const target = friends[0];
    el.btnExecuteSend.disabled = true;
    try {
      const payload = await buildPayloadForFriend(target, 0);
      let res;
      if (payload.type === 'video-card') {
        res = await window.sparkAPI.shareVideoCard({
          friendName: target.name,
          videoUrl: payload.videoUrl,
          caption: payload.caption,
          autoSubmit: false
        });
      } else {
        res = await window.sparkAPI.selectAndFill({
          friendName: target.name,
          message: payload.message,
          autoSubmit: false
        });
      }
      el.confirmOverlay.classList.add('hidden');

      if (res && res.ok) {
        setStatus(
          payload.type === 'video-card'
            ? `已打开视频分享面板并定位到「${target.name}」，请在左侧点击分享确认。`
            : `已为「${target.name}」预填内容，请在左侧聊天窗口确认后按回车发送。`
        );
      } else {
        setStatus(`操作提示：${res?.error || '未找到目标元素'}`);
      }
    } catch (err) {
      el.confirmOverlay.classList.add('hidden');
      setStatus(`预填出错：${err.message || err}`);
    } finally {
      el.btnExecuteSend.disabled = false;
    }
    return;
  }

  // 模式二：确认后逐个随机间隔安全发送
  state.isBatchRunning = true;
  state.stopRequested = false;
  el.batchProgress.classList.remove('hidden');
  el.btnExecuteSend.classList.add('hidden');
  el.btnCancelConfirm.disabled = true;
  el.btnStopBatch.classList.remove('hidden');
  el.btnStopBatch.disabled = false;

  const minMs = Math.max(2, Number(state.config.minDelaySec) || 3) * 1000;
  const maxMs = Math.max(minMs + 1000, (Number(state.config.maxDelaySec) || 6) * 1000);

  let successCount = 0;
  let lastError = '';
  for (let i = 0; i < friends.length; i++) {
    if (state.stopRequested) {
      el.progressText.textContent = `已手动中止（成功发送 ${successCount}/${friends.length}）`;
      break;
    }

    const f = friends[i];
    el.progressText.textContent = usedVideoCard
      ? `正在分享原生视频卡片 (${i + 1}/${friends.length})：${f.name}...`
      : `正在处理 (${i + 1}/${friends.length})：${f.name}...`;
    el.progressBar.style.width = `${Math.round((i / friends.length) * 100)}%`;

    let res;
    let payload;
    try {
      payload = await buildPayloadForFriend(f, i);
      if (payload.type === 'video-card') {
        res = await window.sparkAPI.shareVideoCard({
          friendName: f.name,
          videoUrl: payload.videoUrl,
          caption: payload.caption,
          autoSubmit: true
        });
      } else {
        res = await window.sparkAPI.selectAndFill({
          friendName: f.name,
          message: payload.message,
          autoSubmit: true
        });
      }
    } catch (err) {
      res = { ok: false, error: err.message || String(err) };
    }

    if (res && res.ok) {
      successCount++;
      f.status = 'done';
      f.todayActive = true;
      state.selectedIds.delete(f.id);
      if (payload && payload.videoId) {
        await window.sparkAPI.markVideoShared({ friendName: f.name, videoId: payload.videoId });
      }
    } else {
      lastError = res?.error || '发送失败';
      el.progressText.textContent = `在「${f.name}」处失败：${lastError}`;
      if (res?.code === 'CAPTCHA_DETECTED') {
        await window.sparkAPI.sendNotification({
          title: '抖音火花助手：需要手动验证',
          body: '检测到页面弹出验证窗口，请在左侧手动完成后继续。'
        });
        break;
      }
    }

    el.progressBar.style.width = `${Math.round(((i + 1) / friends.length) * 100)}%`;

    if (i < friends.length - 1 && !state.stopRequested) {
      const waitMs = Math.floor(minMs + Math.random() * (maxMs - minMs));
      el.progressText.textContent = `已处理 ${f.name}，安全等待 ${(waitMs / 1000).toFixed(1)} 秒...`;
      await sleep(waitMs);
    }
  }

  // 如果是通过视频播放页分享的卡片，发送完毕后自动返回私信页方便查看效果
  if (usedVideoCard && successCount > 0) {
    el.progressText.textContent = `分享完成（${successCount}/${friends.length}），正在返回私信页...`;
    await window.sparkAPI.openChat();
  }

  state.isBatchRunning = false;
  el.btnStopBatch.classList.add('hidden');
  el.btnCancelConfirm.disabled = false;
  el.btnCancelConfirm.textContent = '完成关闭';
  renderFriendList();
  if (successCount > 0 && !lastError) {
    el.progressText.textContent = `全部发送完成！（${successCount}/${friends.length}）`;
  }
  setStatus(
    lastError
      ? `发送完成（成功 ${successCount}/${friends.length}），提示：${lastError}`
      : `续火花完成：成功发送 ${successCount} / ${friends.length} 人。`
  );
}

function openSettingsModal() {
  el.cfgMessages.value = (state.config.messages || []).join('\n');
  el.cfgMinDelay.value = state.config.minDelaySec ?? 3;
  el.cfgMaxDelay.value = state.config.maxDelaySec ?? 6;
  el.cfgAutoCheck.checked = Boolean(state.config.autoCheckEnabled);
  el.cfgAutoInterval.value = state.config.autoCheckIntervalMin ?? 30;
  el.settingsOverlay.classList.remove('hidden');
}

function bindEvents() {
  // 浏览器导航栏
  el.btnBack.addEventListener('click', () => window.sparkAPI.goBack());
  el.btnForward.addEventListener('click', () => window.sparkAPI.goForward());
  el.btnReload.addEventListener('click', () => window.sparkAPI.reload());
  el.btnChat.addEventListener('click', () => {
    window.sparkAPI.openChat();
    switchSidebarView('spark');
  });
  el.btnLikes.addEventListener('click', () => {
    window.sparkAPI.openLikes();
    switchSidebarView('interest');
  });
  el.urlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    window.sparkAPI.navigate(el.urlInput.value);
  });

  // 右侧主视图切换
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchSidebarView(tab.dataset.view));
  });

  // 个人喜好分析事件
  el.btnGotoLikes.addEventListener('click', async () => {
    await window.sparkAPI.openLikes();
    el.interestStatus.textContent = '正在打开抖音「我的喜欢」页面，等待视频列表加载出来后点右侧「2. 扫描并分析喜好」。';
  });

  el.btnScanLikes.addEventListener('click', async () => {
    el.btnScanLikes.disabled = true;
    el.btnScanLikes.textContent = '⏳ 正在滚动扫描...';
    el.interestStatus.textContent = '正在自动滚动分析你点赞过的视频，请稍候约 5 秒...';
    try {
      const res = await window.sparkAPI.scanLikes();
      if (!res || !res.ok) {
        el.interestStatus.textContent = `分析失败：${res?.error || '未找到视频'}`;
      } else {
        state.config = res.config;
        renderInterestPanel();
        const topNames = (res.distribution || []).slice(0, 3).map((d) => `${d.icon}${d.name}`).join('、');
        el.interestStatus.textContent = `分析完成！共入库 ${res.count} 条视频，你的核心喜好：${topNames || '生活精选'}。切回「🔥 火花列表」即可分享视频续火花！`;
      }
    } catch (err) {
      el.interestStatus.textContent = `分析出错：${err.message || err}`;
    } finally {
      el.btnScanLikes.disabled = false;
      el.btnScanLikes.textContent = '2. 扫描并分析喜好';
    }
  });

  el.videoFilterCategory.addEventListener('change', renderInterestPanel);

  // 确认弹窗内容类型与换一条视频
  document.querySelectorAll('.ctype-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setConfirmContentType(btn.dataset.ctype);
      if (btn.dataset.ctype === 'video') {
        loadRecommendedVideoForConfirm();
      }
    });
  });

  el.confirmVideoCategory.addEventListener('change', () => {
    state.excludedVideoIds = [];
    loadRecommendedVideoForConfirm();
  });

  el.btnShuffleVideo.addEventListener('click', () => {
    if (state.currentRecVideo?.video?.id) {
      state.excludedVideoIds.push(state.currentRecVideo.video.id);
    }
    loadRecommendedVideoForConfirm();
  });

  // 扫描与提醒
  el.btnScan.addEventListener('click', () => runScan(false));
  el.btnRemindNotify.addEventListener('click', () => triggerDesktopNotification());
  el.btnCopyList.addEventListener('click', async () => {
    const pending = getBaseFriends().filter((f) => f.status === 'pending' || f.status === 'expiring');
    if (pending.length === 0) {
      setStatus('当前没有待续火花的好友可复制。');
      return;
    }
    const text = `今日待续火花名单 (${pending.length}人)：\n` + pending.map((f, i) => `${i + 1}. ${f.name}`).join('\n');
    await window.sparkAPI.copyText(text);
    setStatus(`已复制 ${pending.length} 位未续火花好友名单到剪贴板。`);
  });

  // 统计卡片快捷筛选
  document.querySelectorAll('.stat-card').forEach((card) => {
    card.addEventListener('click', () => {
      const f = card.dataset.filter;
      state.filter = f;
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.filter === f));
      renderFriendList();
    });
  });

  // 过滤标签
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.filter = tab.dataset.filter;
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      renderFriendList();
    });
  });

  el.toggleSparkOnly.addEventListener('change', () => {
    state.sparkOnly = el.toggleSparkOnly.checked;
    renderFriendList();
  });

  el.messageSelect.addEventListener('change', async () => {
    state.config = await window.sparkAPI.saveConfig({
      selectedMessageIndex: el.messageSelect.selectedIndex
    });
  });

  // 全选与批量确认
  el.selectAllPending.addEventListener('change', () => {
    const visiblePending = getVisibleFriends().filter((f) => f.status !== 'done');
    if (el.selectAllPending.checked) {
      visiblePending.forEach((f) => state.selectedIds.add(f.id));
    } else {
      visiblePending.forEach((f) => state.selectedIds.delete(f.id));
    }
    renderFriendList();
  });

  el.btnBatchConfirm.addEventListener('click', () => {
    const targets = state.friends.filter((f) => state.selectedIds.has(f.id));
    openConfirmModal(targets);
  });

  // 确认弹窗按钮
  el.btnCloseConfirm.addEventListener('click', closeConfirmModal);
  el.btnCancelConfirm.addEventListener('click', () => {
    el.btnCancelConfirm.textContent = '取消';
    closeConfirmModal();
  });
  el.btnExecuteSend.addEventListener('click', executeConfirmedSend);
  el.btnStopBatch.addEventListener('click', () => {
    state.stopRequested = true;
    el.btnStopBatch.disabled = true;
  });

  // 设置抽屉
  el.btnSettings.addEventListener('click', openSettingsModal);
  el.btnCloseSettings.addEventListener('click', () => el.settingsOverlay.classList.add('hidden'));
  el.btnDevtools.addEventListener('click', () => window.sparkAPI.toggleDevTools());

  el.btnDiagnose.addEventListener('click', async () => {
    el.diagnoseOutput.textContent = '正在诊断左侧页面 DOM...';
    const res = await window.sparkAPI.diagnosePage();
    el.diagnoseOutput.textContent = JSON.stringify(res, null, 2);
  });

  el.btnResetSelectors.addEventListener('click', async () => {
    state.config = await window.sparkAPI.resetSelectors();
    setStatus('已重置为默认 DOM 识别规则。');
  });

  el.btnSaveSettings.addEventListener('click', async () => {
    const messages = el.cfgMessages.value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const minDelaySec = Math.max(2, Number(el.cfgMinDelay.value) || 3);
    const maxDelaySec = Math.max(minDelaySec + 1, Number(el.cfgMaxDelay.value) || 6);
    const autoCheckEnabled = el.cfgAutoCheck.checked;
    const autoCheckIntervalMin = Math.max(5, Number(el.cfgAutoInterval.value) || 30);

    state.config = await window.sparkAPI.saveConfig({
      messages: messages.length ? messages : ['续火花🔥'],
      minDelaySec,
      maxDelaySec,
      autoCheckEnabled,
      autoCheckIntervalMin
    });
    renderMessageOptions();
    el.settingsOverlay.classList.add('hidden');
    setStatus('设置已保存。');
  });

  // 主进程事件
  window.sparkAPI.onUrlChanged(({ url }) => {
    if (document.activeElement !== el.urlInput) {
      el.urlInput.value = url || '';
    }
  });

  window.sparkAPI.onScheduledScan(() => {
    runScan(true);
  });
}

async function init() {
  state.config = await window.sparkAPI.getConfig();
  state.categories = await window.sparkAPI.getInterestCategories();
  renderMessageOptions();
  renderInterestPanel();
  bindEvents();
}

init();
