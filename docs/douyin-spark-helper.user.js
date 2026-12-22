// ==UserScript==
// @name         抖音火花助手（全量检测 · 喜好选视频 · 原生卡片 & 文字续火）
// @namespace    https://github.com/douyin-spark-helper
// @version      1.2.3
// @description  在抖音网页版侧边栏自动全量扫描私信火花（精准区分灰火花/亮火花/即将熄灭），支持分析「我的喜欢」个人喜好，支持确认后分享原生视频封面卡片或发送文字续火花！
// @author       Douyin Spark Helper
// @match        https://www.douyin.com/*
// @match        https://douyin.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_notification
// @grant        GM_setClipboard
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  if (window.top !== window.self) return;

  const STORAGE_KEY = 'dy_spark_helper_v1_store';
  const TASK_KEY = 'dy_spark_helper_v1_share_task';

  const INTEREST_CATEGORIES = [
    {
      id: 'funny', name: '搞笑日常', icon: '😂',
      keywords: ['搞笑', '沙雕', '整活', '段子', '反转', '笑死', '抽象', '离谱', '鬼畜', '名场面', '幽默', '社死', '哈哈哈', '破防', '整蛊'],
      captions: ['刷到这个笑死我了，发你看看🔥', '今日份快乐源泉送达😂🔥']
    },
    {
      id: 'game', name: '游戏电竞', icon: '🎮',
      keywords: ['游戏', '王者', '和平精英', '英雄联盟', 'lol', '原神', '崩铁', '星穹铁道', '明日方舟', '终末地', '鸣潮', '绝区零', '蔚蓝档案', '碧蓝航线', '二游', 'csgo', 'cs2', '瓦罗兰特', '无畏契约', 'mc', '我的世界', 'steam', '电竞', '操作', '三角洲', '黑神话', 'roblox'],
      captions: ['这波太秀了哈哈哈🔥', '游戏佬必看，顺手续个火花🎮🔥']
    },
    {
      id: 'acg', name: '二次元动漫', icon: '✨',
      keywords: ['动漫', '二次元', '番剧', 'cos', 'cosplay', '漫剪', '国漫', '日漫', '手办', '声优', '鬼灭', '咒术', '海贼', '火影', '柯南', '崩坏', '初音'],
      captions: ['这个画面好绝，分享给你✨🔥', '刷到好看的二次元视频，来续火花啦🔥']
    },
    {
      id: 'pet', name: '萌宠动物', icon: '🐱',
      keywords: ['猫', '狗', '猫咪', '小猫', '小狗', '萌宠', '汪星人', '喵星人', '哈士奇', '金毛', '橘猫', '柴犬', '哈基米', '宠物', '熊猫'],
      captions: ['今天份的可爱小动物送达🐱🔥', '被这个毛孩子萌化了，发你续火花🔥']
    },
    {
      id: 'food', name: '美食探店', icon: '🍜',
      keywords: ['美食', '探店', '做饭', '食谱', '吃播', '火锅', '烧烤', '奶茶', '甜品', '小吃', '宵夜', '下饭', '好吃'],
      captions: ['半夜放毒！看起来也太好吃了🍜🔥', '这个美食看着好香，发你续火花🔥']
    },
    {
      id: 'music', name: '音乐舞蹈', icon: '🎵',
      keywords: ['音乐', '翻唱', '唱歌', '歌单', 'bgm', '吉他', '钢琴', '说唱', 'rap', '舞蹈', '跳舞', '街舞', 'live', '演唱会'],
      captions: ['这首好好听！分享给你顺便续火花🎵🔥', '今日份宝藏音乐送达🎵🔥']
    },
    {
      id: 'movie', name: '影视解说', icon: '🎬',
      keywords: ['电影', '电视剧', '影视', '解说', '片段', '影评', '好剧', '悬疑', '科幻', '高能', '台词', '综艺'],
      captions: ['这个片段挺有意思的，发你看看🎬🔥', '分享个好玩的影视片段🎬🔥']
    },
    {
      id: 'tech', name: '科技数码', icon: '💻',
      keywords: ['科技', '数码', 'ai', '人工智能', '手机', '电脑', '软件', '编程', '效率', '黑科技', '科普', '知识', '冷知识'],
      captions: ['这个挺涨知识的，分享给你💻🔥', '感觉你会喜欢这个内容，发你看看🔥']
    },
    {
      id: 'travel', name: '风景旅行', icon: '🌄',
      keywords: ['旅行', '旅游', '风景', '摄影', '日落', '晚霞', '海边', '自驾', '露营', '治愈', 'vlog', '雪山'],
      captions: ['这风景也太治愈了吧，发你看看🌄🔥', '今日份治愈画面送达🌅🔥']
    },
    {
      id: 'life', name: '生活精选', icon: '🌟',
      keywords: ['日常', '生活', '穿搭', '运动', '健身', '情感', '文案', '分享'],
      captions: ['刷到个不错的视频分享给你🌟🔥', '今日份续火花视频送达🔥']
    }
  ];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const normalize = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function loadStore() {
    const defaults = {
      likedVideos: [],
      interestDistribution: [],
      enabledInterests: [],
      sharedHistory: {},
      messages: ['续火花🔥', '滴，今日火花打卡✨', '在吗，来续个火花啦🔥'],
      panelOpen: false
    };
    try {
      const raw = typeof GM_getValue === 'function'
        ? GM_getValue(STORAGE_KEY, null)
        : localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return { ...defaults, ...parsed };
    } catch {
      return defaults;
    }
  }

  function saveStore(partial) {
    const next = { ...loadStore(), ...partial };
    const str = JSON.stringify(next);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(STORAGE_KEY, str);
      else localStorage.setItem(STORAGE_KEY, str);
    } catch {}
    return next;
  }

  function loadShareTask() {
    try {
      const raw = typeof GM_getValue === 'function'
        ? GM_getValue(TASK_KEY, null)
        : localStorage.getItem(TASK_KEY);
      return raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
    } catch {
      return null;
    }
  }

  function saveShareTask(task) {
    const val = task ? JSON.stringify(task) : '';
    try {
      if (typeof GM_setValue === 'function') GM_setValue(TASK_KEY, val);
      else if (val) localStorage.setItem(TASK_KEY, val);
      else localStorage.removeItem(TASK_KEY);
    } catch {}
  }

  function classifyVideo(video) {
    const text = `${video.title || ''} ${(video.tags || []).join(' ')}`.toLowerCase();
    let bestId = 'life';
    let bestScore = 0;
    for (const cat of INTEREST_CATEGORIES) {
      if (cat.id === 'life') continue;
      let score = 0;
      for (const kw of cat.keywords) {
        if (text.includes(kw.toLowerCase())) score += kw.length >= 2 ? 2 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = cat.id;
      }
    }
    return bestId;
  }

  function getCategoryMeta(id) {
    return INTEREST_CATEGORIES.find((c) => c.id === id) || INTEREST_CATEGORIES[INTEREST_CATEGORIES.length - 1];
  }

  function notifyUser(title, text) {
    if (typeof GM_notification === 'function') {
      GM_notification({ title, text, timeout: 4500 });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body: text });
    }
  }

  function copyToClipboard(text) {
    if (typeof GM_setClipboard === 'function') GM_setClipboard(text, 'text');
    else if (navigator.clipboard) navigator.clipboard.writeText(text);
  }

  function showToast(msg) {
    let el = document.getElementById('dy-spark-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dy-spark-toast';
      el.style.cssText = [
        'position:fixed', 'top:20px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:2147483647', 'background:rgba(20,22,32,0.95)', 'color:#25f4ee',
        'border:1px solid rgba(37,244,238,0.5)', 'border-radius:10px', 'padding:10px 18px',
        'font-size:13px', 'font-weight:700', 'box-shadow:0 10px 30px rgba(0,0,0,0.5)',
        'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif'
      ].join(';');
      document.body.appendChild(el);
    }
    el.textContent = `🔥 ${msg}`;
    el.style.display = 'block';
  }

  function hideToast() {
    const el = document.getElementById('dy-spark-toast');
    if (el) el.style.display = 'none';
  }

  function realClick(el) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const opts = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0 };
    el.dispatchEvent(new PointerEvent('pointerover', opts));
    el.dispatchEvent(new MouseEvent('mouseover', opts));
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
  }

  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    const s = window.getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
  }

  // ==================== 1. 全量扫描私信火花 ====================
  const timePattern = /(刚刚|\d+\s*分钟前|\d+\s*小时前|今天\s*\d{1,2}:\d{2}|昨天(?:\s*\d{1,2}:\d{2})?|前天|星期[一二三四五六日天]|周[一二三四五六日天]|\d{1,2}[-/]\d{1,2}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\b\d{1,2}:\d{2}\b)/;

  function isTodayTime(t) {
    if (!t) return false;
    const s = t.trim();
    if (s.includes('昨天') || s.includes('前天') || s.includes('星期') || s.includes('周')) return false;
    if (/\d{1,2}[-/]\d{1,2}/.test(s)) return false;
    if (s.includes('刚刚') || s.includes('分钟前') || s.includes('小时前') || s.includes('今天')) return true;
    return /^\d{1,2}:\d{2}$/.test(s);
  }

  function parseColor(str) {
    if (!str) return null;
    const s = String(str).trim().toLowerCase();
    if (s === 'none' || s === 'transparent' || s === 'currentcolor') return null;
    const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgbMatch) return [parseInt(rgbMatch[1], 10), parseInt(rgbMatch[2], 10), parseInt(rgbMatch[3], 10)];
    const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (hexMatch) {
      let h = hexMatch[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    return null;
  }

  function isColorfulRgb(rgb) {
    if (!rgb) return false;
    const max = Math.max(rgb[0], rgb[1], rgb[2]);
    const min = Math.min(rgb[0], rgb[1], rgb[2]);
    return (max - min) >= 36 && max >= 90;
  }

  function detectSparkLitState(container) {
    if (!container) return 'unknown';
    const cls = (container.className || '').toString().toLowerCase();
    if (cls.includes('gray') || cls.includes('grey') || cls.includes('unlight') || cls.includes('expire') || cls.includes('dim') || cls.includes('off')) {
      return 'dim';
    }
    const imgs = Array.from(container.querySelectorAll('img'));
    for (const img of imgs) {
      const src = (img.getAttribute('src') || '').toLowerCase();
      const style = window.getComputedStyle(img);
      if (style.filter && style.filter.includes('grayscale')) return 'dim';
      if (parseFloat(style.opacity || '1') < 0.65) return 'dim';
      if (src.includes('gray') || src.includes('grey') || src.includes('unlight') || src.includes('off') || src.includes('expire')) return 'dim';
      try {
        if (img.complete && img.naturalWidth > 0) {
          const c = document.createElement('canvas');
          c.width = 16; c.height = 16;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 16, 16);
          const data = ctx.getImageData(0, 0, 16, 16).data;
          let colored = 0, visible = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 80) continue;
            visible++;
            if (isColorfulRgb([data[i], data[i + 1], data[i + 2]])) colored++;
          }
          if (visible >= 10) return colored / visible >= 0.12 ? 'lit' : 'dim';
        }
      } catch {}
    }

    const svgs = Array.from(container.querySelectorAll('svg'));
    let sawColor = false;
    for (const svg of svgs) {
      const st = window.getComputedStyle(svg);
      if (st.filter && st.filter.includes('grayscale')) return 'dim';
      if (parseFloat(st.opacity || '1') < 0.65) return 'dim';
      const nodes = [svg, ...Array.from(svg.querySelectorAll('path, stop, circle, rect, polygon, use'))];
      for (const n of nodes) {
        const attrs = [n.getAttribute('stop-color'), n.getAttribute('fill'), n.getAttribute('stroke')];
        for (const v of attrs) {
          const rgb = parseColor(v);
          if (rgb) {
            sawColor = true;
            if (isColorfulRgb(rgb)) return 'lit';
          }
        }
        if (n.tagName.toLowerCase() === 'path') {
          const comp = parseColor(window.getComputedStyle(n).fill);
          if (comp) {
            sawColor = true;
            if (isColorfulRgb(comp)) return 'lit';
          }
        }
      }
    }
    if (sawColor) return 'dim';

    const textColor = parseColor(window.getComputedStyle(container).color);
    if (textColor && isColorfulRgb(textColor)) return 'lit';
    return 'unknown';
  }

  function findChatScrollContainer() {
    const isScrollable = (node) => {
      if (!node) return false;
      const ov = window.getComputedStyle(node).overflowY;
      return (ov === 'auto' || ov === 'scroll' || ov === 'overlay') && node.scrollHeight > node.clientHeight + 20;
    };
    const listWrapper = document.querySelector('.conversationConversationListwrapper, [class*="ConversationListwrapper"]');
    if (listWrapper) {
      if (isScrollable(listWrapper)) return listWrapper;
      const inner = Array.from(listWrapper.querySelectorAll('div')).find(isScrollable);
      if (inner) return inner;
    }
    const firstItem = document.querySelector('.conversationConversationItemwrapper, [class*="ConversationItemwrapper"]');
    let p = firstItem && firstItem.parentElement;
    while (p && p !== document.body) {
      if (isScrollable(p)) return p;
      p = p.parentElement;
    }
    return null;
  }

  async function scanAllChatSparks() {
    const scrollEl = findChatScrollContainer();
    const friendMap = new Map();
    const collect = () => {
      const items = Array.from(document.querySelectorAll('.conversationConversationItemwrapper, [class*="ConversationItemwrapper"]')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 120 && r.height >= 36 && r.height <= 140;
      });
      let added = 0;
      for (const el of items) {
        const nameEl = el.querySelector('.conversationConversationItemtitle');
        const name = normalize(nameEl ? (nameEl.getAttribute('title') || nameEl.innerText) : '');
        if (!name || friendMap.has(name)) continue;

        const rawText = (el.innerText || '').trim();
        const timeEl = el.querySelector('.ConversationItemTagNextToTitletimeStr, [class*="timeStr"]');
        let timeStr = timeEl ? (timeEl.innerText || '').trim() : '';
        if (!timeStr) {
          const m = rawText.match(timePattern);
          if (m) timeStr = m[0];
        }

        const msgEl = el.querySelector('.ConversationItemDescwrapper, [class*="ConversationItemDesc"]');
        const lastMsg = msgEl ? (msgEl.innerText || '').trim().slice(0, 50) : '';

        let hasSpark = false;
        let sparkDays = null;
        let sparkLitState = 'unknown';
        let hasHourglass = false;

        const titleWrapper = el.querySelector('.conversationConversationItemtitleWrapper, [class*="titleWrapper"]');
        if (titleWrapper) {
          const nodes = Array.from(titleWrapper.querySelectorAll('span, div'));
          for (const node of nodes) {
            const cls = (node.className || '').toString();
            if (cls.includes('Itemtitle') && !cls.includes('Wrapper')) continue;
            if (cls.includes('timeStr') || cls.includes('TimeStr')) continue;
            if (node.querySelector('.conversationConversationItemtitle')) continue;

            const txt = (node.innerText || '').trim();
            const lowerCls = cls.toLowerCase();
            if (lowerCls.includes('hourglass') || lowerCls.includes('expire') || txt.includes('⏳')) hasHourglass = true;

            const pureNum = txt.match(/^(\d{1,5})$/);
            if (pureNum) {
              const days = parseInt(pureNum[1], 10);
              const box = node.querySelector('svg, img') ? node : node.parentElement;
              if (days >= 1 && box && box.querySelector('svg, img')) {
                hasSpark = true;
                sparkDays = days;
                sparkLitState = detectSparkLitState(box);
                break;
              }
            }
          }
        }

        // 精准检测真正的未读消息红点（避免把 Semi Design 普通 badge 容器误判成未读）
        const unreadEl = Array.from(el.querySelectorAll('.semi-badge-count, .semi-badge-dot, [class*="unreadCount"], [class*="UnreadCount"], [class*="redDot"], [class*="RedDot"]')).find((n) => {
          if (!isVisible(n)) return false;
          const r = n.getBoundingClientRect();
          return r.width >= 6 && r.width <= 44 && r.height >= 6 && r.height <= 28;
        });
        const hasUnread = Boolean(unreadEl);
        const unreadCount = unreadEl ? (unreadEl.innerText || '').trim() : '';

        const todayActive = isTodayTime(timeStr);
        const isSystem = /^(系统通知|互动消息|服务通知|抖音小助手|陌生人消息|粉丝|赞|@我的|评论)$/.test(name);

        // 火花续签状态严格与「未读消息」解耦：
        // - 明确灰火花(dim)或沙漏 -> 未续 / 即将熄灭
        // - 明确亮火花(lit) -> 今日已续（若非今日消息则待续）
        // - 图标颜色未知(unknown) -> 今日有互动即视为今日已续，非今日则为未续/即将熄灭
        let status = 'pending';
        if (sparkLitState === 'dim' || hasHourglass) {
          status = (!todayActive || hasHourglass || timeStr.includes('昨天')) ? 'expiring' : 'pending';
        } else if (sparkLitState === 'lit') {
          status = todayActive ? 'done' : 'pending';
        } else {
          if (!todayActive) status = timeStr.includes('昨天') ? 'expiring' : 'pending';
          else status = 'done';
        }

        added++;
        friendMap.set(name, {
          id: name, name, timeStr, lastMsg, hasSpark, sparkDays, sparkLitState, hasUnread, unreadCount, todayActive, status, isSystem
        });
      }
      return added;
    };

    if (scrollEl) {
      const orig = scrollEl.scrollTop;
      scrollEl.scrollTop = 0;
      await sleep(180);
      collect();
      let stagnant = 0;
      for (let i = 0; i < 60; i++) {
        const before = scrollEl.scrollTop;
        scrollEl.scrollTop = before + Math.max(240, Math.floor(scrollEl.clientHeight * 0.78));
        await sleep(220);
        const newly = collect();
        const atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 4;
        if (Math.abs(scrollEl.scrollTop - before) < 2 && newly === 0) {
          stagnant++;
          if (stagnant >= 2 || atBottom) break;
        } else {
          stagnant = 0;
        }
      }
      scrollEl.scrollTop = orig > 0 ? orig : 0;
    } else {
      collect();
    }

    return Array.from(friendMap.values());
  }

  // ==================== 2. 私信页文字续火花（自动翻找好友 + 模拟粘贴 + 发送） ====================
  async function sendTextToFriendInChat(friendName, message, autoSubmit = true, onStep = null) {
    const step = (msg) => { if (typeof onStep === 'function') onStep(msg); };
    if (!location.href.includes('/chat')) {
      return { ok: false, error: '当前不在抖音私信页，请先进入 douyin.com/chat 再发送文字' };
    }

    step(`正在私信列表定位「${friendName}」...`);
    const targetKey = normalize(friendName);
    const findRow = () => {
      const items = Array.from(document.querySelectorAll('.conversationConversationItemwrapper, [class*="ConversationItemwrapper"]')).filter(isVisible);
      return items.find((el) => {
        const n = el.querySelector('.conversationConversationItemtitle');
        const txt = normalize(n ? (n.getAttribute('title') || n.innerText) : el.innerText);
        return txt === targetKey || txt.includes(targetKey);
      }) || null;
    };

    let row = findRow();
    if (!row) {
      const scrollEl = findChatScrollContainer();
      if (scrollEl) {
        scrollEl.scrollTop = 0;
        await sleep(160);
        row = findRow();
        for (let i = 0; !row && i < 35; i++) {
          const before = scrollEl.scrollTop;
          scrollEl.scrollTop = before + Math.max(260, Math.floor(scrollEl.clientHeight * 0.8));
          await sleep(160);
          row = findRow();
          if (Math.abs(scrollEl.scrollTop - before) < 2) break;
        }
      }
    }

    if (!row) return { ok: false, error: `未在当前私信列表找到好友「${friendName}」` };

    step(`已找到「${friendName}」，正在打开聊天窗口...`);
    row.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(140);
    realClick(row);
    await sleep(700);

    // 找底部聊天输入框（排除顶部搜索框与插件自身元素）
    const findInput = () => {
      const list = Array.from(document.querySelectorAll('[contenteditable]:not([contenteditable="false"]), textarea')).filter((el) => {
        if (!isVisible(el)) return false;
        if (el.closest('#dy-spark-root')) return false;
        if (el.closest('[class*="search"], [class*="Search"]')) return false;
        const r = el.getBoundingClientRect();
        return r.width > 90 && r.height >= 16 && r.top > 80;
      });
      list.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
      return list[0] || null;
    };

    let inputEl = findInput();
    for (let i = 0; !inputEl && i < 6; i++) {
      await sleep(280);
      inputEl = findInput();
    }
    if (!inputEl) return { ok: false, error: `已点击「${friendName}」，但未找到聊天输入框` };

    step(`正在为「${friendName}」填入文字...`);
    realClick(inputEl);
    inputEl.focus();
    await sleep(160);

    // 兼容 Draft.js / Slate / Lexical / Textarea 的写入方式
    if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(inputEl, message);
      else inputEl.value = message;
      inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: message }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      // 优先使用标准 execCommand('insertText')，能触发 Draft.js/Slate 的 beforeinput + input
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(inputEl);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('insertText', false, message);
      } catch {}

      await sleep(140);
      // 如果没写进去，再用 ClipboardEvent('paste') 兜底
      if (!(inputEl.innerText || '').includes(message.slice(0, 2))) {
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', message);
          inputEl.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
        } catch {}
      }
    }

    await sleep(220);
    const currentText = (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT')
      ? (inputEl.value || '').trim()
      : (inputEl.innerText || '').trim();

    if (!currentText) {
      return { ok: false, error: '已定位输入框但未能写入文字，请手动粘贴发送' };
    }

    if (!autoSubmit) return { ok: true, mode: 'filled' };

    // 精准查找发送按钮：1) 显式发送按钮/文字 2) 输入框右侧或右下方紧邻的发送图标按钮
    const iRect = inputEl.getBoundingClientRect();
    let sendBtn = Array.from(document.querySelectorAll('[data-e2e="im-send-btn"], [class*="sendBtn"], [class*="SendBtn"], [class*="send-btn"], button, span, div')).find((el) => {
      if (!isVisible(el) || el.disabled) return false;
      const r = el.getBoundingClientRect();
      if (r.top < iRect.top - 40 || r.width > 120 || r.height > 54) return false;
      const txt = (el.innerText || '').trim();
      const cls = (el.className || '').toString().toLowerCase();
      return txt === '发送' || cls.includes('sendbtn') || cls.includes('send-btn') || cls.includes('submit');
    });

    // 兜底：找输入框同一区域最右侧的 SVG 图标按钮（抖音网页版发送键常为纸飞机 SVG 图标）
    if (!sendBtn) {
      const iconBtns = Array.from(document.querySelectorAll('button, [role="button"], span, div')).filter((el) => {
        if (!isVisible(el) || el.contains(inputEl)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 18 || r.width > 56 || r.height < 18 || r.height > 56) return false;
        if (r.left < iRect.left + iRect.width * 0.6) return false;
        if (r.top < iRect.top - 20 || r.bottom > iRect.bottom + 70) return false;
        return Boolean(el.querySelector('svg'));
      });
      // 最靠右、最靠下的通常是发送纸飞机图标
      iconBtns.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (rb.left + rb.top) - (ra.left + ra.top);
      });
      sendBtn = iconBtns[0] || null;
    }

    if (sendBtn) {
      realClick(sendBtn);
    }

    // 同时补发 Enter 事件以兼容快捷键发送
    inputEl.focus();
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));

    await sleep(550);
    return { ok: true, mode: 'sent', usedSendBtn: Boolean(sendBtn) };
  }

  // ==================== 3. 扫描「我的喜欢」建立个人喜好画像 ====================
  async function scanLikedVideos() {
    const videoMap = new Map();
    const extract = () => {
      const links = Array.from(document.querySelectorAll('a[href*="/video/"], a[href*="/note/"]'));
      let added = 0;
      for (const a of links) {
        const href = a.getAttribute('href') || '';
        const m = href.match(/\/(?:video|note)\/(\d+)/);
        if (!m || videoMap.has(m[1])) continue;
        const id = m[1];
        const url = href.startsWith('http') ? href.split('?')[0] : (`https://www.douyin.com/video/${id}`);
        const card = a.closest('li, [class*="card"], [class*="item"]') || a;
        const img = card.querySelector('img');
        const cover = img ? (img.getAttribute('src') || '') : '';
        const alt = img ? (img.getAttribute('alt') || '').trim() : '';
        const lines = (card.innerText || '').split(/\n+/).map((s) => s.trim()).filter((s) => s && !/^\d+(?:\.\d+)?[万wW]?$/.test(s));
        const title = (alt || lines.join(' ') || '抖音精选视频').slice(0, 100);
        const tags = Array.from(title.matchAll(/#([^\s#@]+)/g)).map((x) => x[1]);
        const categoryId = classifyVideo({ title, tags });
        videoMap.set(id, { id, url, title, tags, cover, categoryId });
        added++;
      }
      return added;
    };

    extract();
    let stagnant = 0;
    for (let i = 0; i < 8; i++) {
      const before = window.scrollY;
      window.scrollBy(0, Math.max(500, Math.floor(window.innerHeight * 0.85)));
      await sleep(550);
      const newly = extract();
      if (Math.abs(window.scrollY - before) < 10 && newly === 0) {
        stagnant++;
        if (stagnant >= 2) break;
      } else stagnant = 0;
    }
    window.scrollTo(0, 0);

    const videos = Array.from(videoMap.values());
    const counts = {};
    videos.forEach((v) => { counts[v.categoryId] = (counts[v.categoryId] || 0) + 1; });
    const total = Math.max(1, videos.length);
    const distribution = INTEREST_CATEGORIES
      .map((c) => ({ id: c.id, name: c.name, icon: c.icon, count: counts[c.id] || 0, percent: Math.round(((counts[c.id] || 0) / total) * 100) }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count);

    const store = loadStore();
    const enabledInterests = store.enabledInterests.length ? store.enabledInterests : distribution.slice(0, 4).map((d) => d.id);
    saveStore({ likedVideos: videos, interestDistribution: distribution, enabledInterests });
    return { videos, distribution };
  }

  // ==================== 4. 视频页自动翻找分享原生卡片（健壮轮询版） ====================
  function findShareTrigger() {
    const selectors = [
      '[data-e2e="video-player-share"]',
      '[data-e2e="feed-share-btn"]',
      '[data-e2e*="share-icon"]',
      '[data-e2e*="video-share"]',
      '[class*="share-icon"]',
      '[class*="ShareIcon"]',
      '[class*="shareBtn"]',
      '[class*="share-btn"]'
    ];
    for (const sel of selectors) {
      const found = Array.from(document.querySelectorAll(sel)).find(isVisible);
      if (found) return found;
    }
    return Array.from(document.querySelectorAll('div, button, span')).find((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width > 120 || r.height > 120 || r.top < 120) return false;
      const label = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
      const txt = (el.innerText || '').trim();
      return label.includes('分享') || txt === '分享';
    }) || null;
  }

  function findSharePanel() {
    const anchors = Array.from(document.querySelectorAll('div, span, p')).filter((el) => {
      if (!isVisible(el)) return false;
      const txt = (el.innerText || '').trim();
      return txt === '分享给朋友' || txt === '分享给好友' || txt === '复制链接';
    });
    for (const anchor of anchors) {
      let p = anchor.parentElement;
      for (let d = 0; p && d < 8; d++) {
        const r = p.getBoundingClientRect();
        if (r.width >= 200 && r.width <= 620 && r.height >= 160 && r.height <= 760) {
          if (p.querySelector('input') || (p.innerText || '').includes('复制链接')) return p;
        }
        p = p.parentElement;
      }
    }
    return null;
  }

  function findFriendButtonInPanel(panel, friendName) {
    const targetKey = normalize(friendName);
    const panelRect = panel.getBoundingClientRect();
    const buttons = Array.from(panel.querySelectorAll('button, div, span')).filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.width > 120 || r.height < 16 || r.height > 48) return false;
      if (r.top < panelRect.top + 36 || r.bottom > panelRect.bottom - 36) return false;
      const txt = (el.innerText || '').trim();
      if (txt !== '分享' && txt !== '发送') return false;
      if (el.tagName !== 'BUTTON' && el.querySelector('button')) return false;
      return true;
    });
    buttons.sort((a, b) => (a.tagName === 'BUTTON' ? 0 : 1) - (b.tagName === 'BUTTON' ? 0 : 1));

    for (const btn of buttons) {
      let row = btn.parentElement;
      for (let d = 0; row && row !== panel && d < 6; d++) {
        const r = row.getBoundingClientRect();
        if (r.height >= 32 && r.height <= 110 && r.width >= 150) {
          if (normalize(row.innerText).includes(targetKey)) {
            return btn.closest('button') || btn;
          }
        }
        row = row.parentElement;
      }
    }
    return null;
  }

  async function processPendingShareTaskIfAny() {
    const task = loadShareTask();
    if (!task || !task.friends || task.friends.length === 0) return;
    if (!location.href.includes('/video/') && !location.href.includes('/note/')) return;

    showToast(`准备分享原生视频卡片给 ${task.friends.length} 位好友...`);

    // 轮询等待视频页的「分享」图标渲染出来（最多等 5 秒）
    let shareTrigger = null;
    for (let i = 0; i < 12; i++) {
      shareTrigger = findShareTrigger();
      if (shareTrigger) break;
      await sleep(400);
    }

    if (!shareTrigger) {
      saveShareTask(null);
      showToast('未检测到视频「分享」图标，请手动点右下角分享。');
      setTimeout(hideToast, 4000);
      return;
    }

    // 先尝试自动悬停/点击弹出；由于浏览器限制 JS 无法触发 CSS :hover，若未自动弹出则高亮分享按钮等待你鼠标一晃，立即自动接管！
    let panel = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = shareTrigger.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      shareTrigger.dispatchEvent(new PointerEvent('pointerover', opts));
      shareTrigger.dispatchEvent(new PointerEvent('pointerenter', opts));
      shareTrigger.dispatchEvent(new MouseEvent('mouseover', opts));
      shareTrigger.dispatchEvent(new MouseEvent('mouseenter', opts));
      if (attempt === 2) realClick(shareTrigger);
      await sleep(380);
      panel = findSharePanel();
      if (panel) break;
    }

    if (!panel) {
      shareTrigger.style.outline = '3px solid #25f4ee';
      shareTrigger.style.borderRadius = '12px';
      showToast('请把鼠标轻移到右下角青色高亮的「分享」图标上，浮层一出现脚本将立刻自动分享！');
      for (let waitStep = 0; waitStep < 40; waitStep++) {
        await sleep(350);
        panel = findSharePanel();
        if (panel) break;
      }
      shareTrigger.style.outline = '';
    }

    if (!panel) {
      saveShareTask(null);
      showToast('等待超时，本次分享任务已取消。');
      setTimeout(hideToast, 3500);
      return;
    }

    const scrollBox = Array.from(panel.querySelectorAll('div, ul')).filter((el) => {
      if (!isVisible(el)) return false;
      const ov = window.getComputedStyle(el).overflowY;
      return (ov === 'auto' || ov === 'scroll' || ov === 'overlay') && el.scrollHeight > el.clientHeight + 10;
    }).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];

    let sentCount = 0;
    for (let idx = 0; idx < task.friends.length; idx++) {
      const friendName = task.friends[idx];
      showToast(`正在翻找好友 (${idx + 1}/${task.friends.length})：${friendName}...`);

      if (scrollBox) {
        scrollBox.scrollTop = 0;
        await sleep(220);
      }

      let btn = findFriendButtonInPanel(panel, friendName);
      if (!btn && scrollBox) {
        for (let step = 0; step < 35; step++) {
          const before = scrollBox.scrollTop;
          scrollBox.scrollTop = before + 185;
          await sleep(220);
          btn = findFriendButtonInPanel(panel, friendName);
          if (btn || Math.abs(scrollBox.scrollTop - before) < 2) break;
        }
      }

      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        await sleep(150);
        if (task.autoSubmit) {
          realClick(btn);
          sentCount++;
          showToast(`已分享给「${friendName}」(${sentCount}/${task.friends.length}) 🔥`);
          const store = loadStore();
          const hist = { ...(store.sharedHistory || {}) };
          hist[friendName] = [...(hist[friendName] || []), task.videoId].slice(-100);
          saveStore({ sharedHistory: hist });
          if (idx < task.friends.length - 1) {
            await sleep(2600 + Math.floor(Math.random() * 1800));
          }
        } else {
          btn.style.outline = '3px solid #25f4ee';
          showToast(`已定位到「${friendName}」，请点击高亮的分享按钮！`);
          saveShareTask(null);
          return;
        }
      } else {
        showToast(`分享列表中未找到「${friendName}」，已跳过`);
        await sleep(800);
      }
    }

    saveShareTask(null);
    await sleep(1400);
    showToast(`分享完成（${sentCount}/${task.friends.length} 人），正在返回私信页...`);
    notifyUser('抖音火花助手', `原生视频封面卡片分享完成（${sentCount}/${task.friends.length} 人）`);
    location.href = 'https://www.douyin.com/chat';
  }

  // ==================== 5. 注入精美侧边栏 + 内置确认弹窗（视频 & 文字双模式） ====================
  function injectUI() {
    if (document.getElementById('dy-spark-root')) return;

    const style = document.createElement('style');
    style.textContent = `
      #dy-spark-fab {
        position: fixed; right: 20px; bottom: 86px; z-index: 999998;
        background: linear-gradient(135deg, #fe2c55, #ff6b35); color: #fff;
        border: none; border-radius: 99px; padding: 10px 16px;
        font-size: 13px; font-weight: 700; cursor: pointer;
        box-shadow: 0 8px 24px rgba(254,44,85,0.45);
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
      }
      #dy-spark-drawer {
        position: fixed; top: 64px; right: 16px; bottom: 20px; width: 380px; z-index: 999999;
        background: #161822; color: #f2f4f8; border: 1px solid #2f3446; border-radius: 14px;
        box-shadow: 0 18px 50px rgba(0,0,0,0.65); display: flex; flex-direction: column; overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; font-size: 12.5px;
      }
      #dy-spark-drawer.hidden, .dys-hidden { display: none !important; }
      .dys-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; background: #1d202d; border-bottom: 1px solid #2e3240; }
      .dys-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 8px 12px; background: #14161f; border-bottom: 1px solid #2e3240; }
      .dys-tab { background: transparent; color: #98a0b3; border: 1px solid transparent; border-radius: 8px; padding: 6px; font-weight: 600; cursor: pointer; }
      .dys-tab.active { background: #232738; color: #fff; border-color: #363c52; }
      .dys-body { flex: 1; overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 9px; }
      .dys-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .dys-stat { background: #222532; border: 1px solid #2e3240; border-radius: 9px; padding: 8px 4px; text-align: center; }
      .dys-stat b { font-size: 18px; display: block; }
      .dys-btn { border: none; border-radius: 8px; padding: 8px 10px; font-weight: 600; cursor: pointer; font-size: 12px; }
      .dys-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .dys-btn.primary { background: #25f4ee; color: #0a1416; }
      .dys-btn.accent { background: #fe2c55; color: #fff; }
      .dys-btn.sec { background: #232738; color: #f2f4f8; border: 1px solid #353b50; }
      .dys-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .dys-hint { font-size: 11.5px; color: #98a0b3; background: rgba(255,255,255,0.04); padding: 6px 8px; border-radius: 6px; line-height: 1.45; }
      .dys-card { background: #222532; border: 1px solid #2e3240; border-radius: 9px; padding: 8px 10px; display: flex; align-items: center; gap: 8px; }
      .dys-card.done { opacity: 0.65; }
      .dys-badge { font-size: 10.5px; padding: 1px 6px; border-radius: 99px; font-weight: 600; }
      .dys-badge.expiring { background: rgba(245,158,11,0.22); color: #fbbf24; }
      .dys-badge.pending { background: rgba(239,68,68,0.2); color: #ff7a8a; }
      .dys-badge.done { background: rgba(34,197,94,0.18); color: #4ade80; }
      .dys-badge.spark { background: rgba(254,44,85,0.18); color: #ff8aa0; }
      .dys-badge.unread { background: rgba(59,130,246,0.22); color: #60a5fa; }
      .dys-subtabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
      .dys-subtab { background: #1c202e; color: #98a0b3; border: 1px solid transparent; border-radius: 7px; padding: 5px 2px; font-size: 11px; font-weight: 600; cursor: pointer; }
      .dys-subtab.active { background: rgba(254,44,85,0.18); color: #ff7a93; border-color: rgba(254,44,85,0.45); }
      .dys-foot { padding: 10px 12px; background: #1a1d29; border-top: 1px solid #2e3240; display: flex; align-items: center; justify-content: space-between; }
      .dys-chip { padding: 4px 9px; border-radius: 99px; border: 1px solid #34394c; background: #222532; color: #98a0b3; font-size: 11.5px; cursor: pointer; }
      .dys-chip.active { background: rgba(254,44,85,0.2); border-color: #fe2c55; color: #ff8aa0; font-weight: 600; }
      .dys-input { width: 100%; background: #10121a; border: 1px solid #32374a; border-radius: 7px; color: #fff; padding: 7px 9px; font-size: 12px; outline: none; }
      .dys-modal {
        position: absolute; inset: 0; background: rgba(10,12,18,0.92); backdrop-filter: blur(4px);
        display: flex; flex-direction: column; padding: 12px; z-index: 20;
      }
      .dys-modal-card {
        background: #181b26; border: 1px solid #34394c; border-radius: 12px;
        display: flex; flex-direction: column; flex: 1; overflow: hidden;
      }
      .dys-ctype { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .dys-ctype button { padding: 7px; border-radius: 8px; border: 1px solid #34394c; background: #222532; color: #98a0b3; font-weight: 600; cursor: pointer; font-size: 12px; }
      .dys-ctype button.active { background: rgba(37,244,238,0.16); border-color: #25f4ee; color: #25f4ee; }
    `;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'dy-spark-root';
    root.innerHTML = `
      <button id="dy-spark-fab">🔥 火花助手</button>
      <div id="dy-spark-drawer" class="hidden">
        <div class="dys-head">
          <strong>🔥 抖音火花助手 v1.2.3</strong>
          <button id="dys-close" class="dys-btn sec" style="padding:3px 8px">✕</button>
        </div>
        <div class="dys-tabs">
          <button class="dys-tab active" data-v="spark">🔥 火花列表</button>
          <button class="dys-tab" data-v="interest">🎯 喜好视频库</button>
        </div>

        <div id="dys-v-spark" class="dys-body">
          <div class="dys-stats">
            <div class="dys-stat"><b id="dys-s-pending" style="color:#ff5c7c">0</b><span>今日未续</span></div>
            <div class="dys-stat"><b id="dys-s-done" style="color:#4ade80">0</b><span>今日已续</span></div>
            <div class="dys-stat"><b id="dys-s-total" style="color:#25f4ee">0</b><span>全部火花</span></div>
          </div>
          <button id="dys-scan-btn" class="dys-btn primary">🔍 一键全量扫描私信火花</button>
          <div class="dys-row">
            <button id="dys-notify-btn" class="dys-btn sec">🔔 桌面提醒</button>
            <button id="dys-copy-btn" class="dys-btn sec">📋 复制未续名单</button>
          </div>
          <div id="dys-status" class="dys-hint">打开抖音「私信」页后点上方扫描，默认仅展示有火花的好友。</div>
          <div class="dys-subtabs">
            <button class="dys-subtab active" data-f="pending">未续火花</button>
            <button class="dys-subtab" data-f="unread">📩 未读 (<span id="dys-unread-cnt">0</span>)</button>
            <button class="dys-subtab" data-f="done">已续火花</button>
            <button class="dys-subtab" data-f="all">全部</button>
          </div>
          <div style="display:flex;justify-content:flex-end;align-items:center">
            <label style="color:#98a0b3;font-size:11.5px"><input type="checkbox" id="dys-spark-only" checked /> 仅看有火花好友</label>
          </div>
          <div id="dys-list" style="display:flex;flex-direction:column;gap:7px"></div>
        </div>

        <div id="dys-v-interest" class="dys-body" style="display:none">
          <div class="dys-row">
            <button id="dys-go-likes" class="dys-btn sec">1. 打开我的喜欢</button>
            <button id="dys-scan-likes" class="dys-btn primary">2. 扫描分析喜好</button>
          </div>
          <div id="dys-int-status" class="dys-hint">先进入「我的喜欢」页面，再点扫描建立你的专属视频库。</div>
          <div id="dys-bars" style="display:flex;flex-direction:column;gap:6px"></div>
          <div id="dys-chips" style="display:flex;flex-wrap:wrap;gap:5px"></div>
        </div>

        <div class="dys-foot" id="dys-foot">
          <label style="color:#98a0b3;font-size:11.5px"><input type="checkbox" id="dys-select-all" /> 全选未续 (<span id="dys-sel-cnt">0</span>)</label>
          <button id="dys-batch-share" class="dys-btn accent" disabled>🔥 确认续火花</button>
        </div>

        <!-- 内置确认弹窗：支持 视频卡片 & 文字 双模式 -->
        <div id="dys-modal" class="dys-modal dys-hidden">
          <div class="dys-modal-card">
            <div class="dys-head">
              <strong id="dys-m-title">确认续火花</strong>
              <button id="dys-m-close" class="dys-btn sec" style="padding:3px 8px">✕</button>
            </div>
            <div class="dys-body">
              <div class="dys-ctype">
                <button id="dys-ct-video" class="active">🎬 分享喜好视频</button>
                <button id="dys-ct-text">💬 发送文字续火花</button>
              </div>

              <div id="dys-m-video-box" style="display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span style="color:#98a0b3;font-size:11.5px">将分享给所有勾选好友：</span>
                  <button id="dys-m-shuffle" class="dys-btn sec" style="padding:4px 8px;font-size:11px">🔀 换一条</button>
                </div>
                <div id="dys-m-video-preview" class="dys-hint">正在推荐视频...</div>
              </div>

              <div id="dys-m-text-box" class="dys-hidden" style="display:flex;flex-direction:column;gap:8px">
                <select id="dys-m-msg-sel" class="dys-input">
                  <option value="续火花🔥">续火花🔥</option>
                  <option value="滴，今日火花打卡✨">滴，今日火花打卡✨</option>
                  <option value="在吗，来续个火花啦🔥">在吗，来续个火花啦🔥</option>
                </select>
                <input id="dys-m-msg-custom" class="dys-input" type="text" placeholder="或输入自定义续火花文字..." />
              </div>

              <div>
                <div style="color:#98a0b3;font-size:11.5px;margin-bottom:4px">目标好友 (<span id="dys-m-cnt">0</span> 人)：</div>
                <div id="dys-m-friends" class="dys-hint" style="max-height:95px;overflow-y:auto"></div>
              </div>

              <div id="dys-m-progress" class="dys-hint dys-hidden" style="color:#25f4ee"></div>
            </div>
            <div class="dys-foot">
              <button id="dys-m-cancel" class="dys-btn sec">取消</button>
              <button id="dys-m-exec" class="dys-btn accent">确认发送 🔥</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    let friends = [];
    let activeFilter = 'pending'; // 'pending' | 'unread' | 'done' | 'all'
    const selected = new Set();
    let modalTargets = [];
    let modalMode = 'video'; // 'video' | 'text'
    let modalVideo = null;

    const drawer = root.querySelector('#dy-spark-drawer');
    const fab = root.querySelector('#dy-spark-fab');
    const statusEl = root.querySelector('#dys-status');
    const listEl = root.querySelector('#dys-list');
    const sparkOnlyEl = root.querySelector('#dys-spark-only');
    const unreadCntEl = root.querySelector('#dys-unread-cnt');
    const selectAllEl = root.querySelector('#dys-select-all');
    const selCntEl = root.querySelector('#dys-sel-cnt');
    const batchBtn = root.querySelector('#dys-batch-share');

    const modal = root.querySelector('#dys-modal');
    const mTitle = root.querySelector('#dys-m-title');
    const mVideoBox = root.querySelector('#dys-m-video-box');
    const mTextBox = root.querySelector('#dys-m-text-box');
    const mVideoPreview = root.querySelector('#dys-m-video-preview');
    const mMsgSel = root.querySelector('#dys-m-msg-sel');
    const mMsgCustom = root.querySelector('#dys-m-msg-custom');
    const mFriends = root.querySelector('#dys-m-friends');
    const mCnt = root.querySelector('#dys-m-cnt');
    const mProgress = root.querySelector('#dys-m-progress');
    const mExec = root.querySelector('#dys-m-exec');

    const toggleDrawer = (open) => {
      drawer.classList.toggle('hidden', !open);
      saveStore({ panelOpen: open });
    };

    fab.addEventListener('click', () => toggleDrawer(drawer.classList.contains('hidden')));
    root.querySelector('#dys-close').addEventListener('click', () => toggleDrawer(false));

    root.querySelectorAll('.dys-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        root.querySelectorAll('.dys-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const v = tab.dataset.v;
        root.querySelector('#dys-v-spark').style.display = v === 'spark' ? 'flex' : 'none';
        root.querySelector('#dys-v-interest').style.display = v === 'interest' ? 'flex' : 'none';
        root.querySelector('#dys-foot').style.display = v === 'spark' ? 'flex' : 'none';
      });
    });

    function getFiltered() {
      const rank = { expiring: 0, pending: 1, done: 2 };
      return friends
        .filter((f) => !f.isSystem)
        .filter((f) => (!sparkOnlyEl.checked || f.hasSpark))
        .filter((f) => {
          if (activeFilter === 'pending') return f.status !== 'done';
          if (activeFilter === 'unread') return f.hasUnread;
          if (activeFilter === 'done') return f.status === 'done';
          return true;
        })
        .sort((a, b) => (rank[a.status] - rank[b.status]) || ((b.sparkDays || 0) - (a.sparkDays || 0)));
    }

    function pickVideo(excludeId = null) {
      const store = loadStore();
      const videos = store.likedVideos || [];
      if (videos.length === 0) return null;
      const enabled = new Set(store.enabledInterests || []);
      let pool = enabled.size > 0 ? videos.filter((v) => enabled.has(v.categoryId)) : videos;
      if (!pool.length) pool = videos;
      const filtered = excludeId && pool.length > 1 ? pool.filter((v) => v.id !== excludeId) : pool;
      return filtered[Math.floor(Math.random() * filtered.length)];
    }

    function renderModalVideo() {
      if (!modalVideo) {
        mVideoPreview.innerHTML = '暂未扫描喜好视频库。<br /><span style="color:#25f4ee">请先切到「🎯 喜好视频库」扫描一次「我的喜欢」，或切到右侧「💬 发送文字续火花」。</span>';
        return;
      }
      const cat = getCategoryMeta(modalVideo.categoryId);
      mVideoPreview.innerHTML = `
        <div style="display:flex;gap:8px;align-items:center">
          ${modalVideo.cover ? `<img src="${modalVideo.cover}" style="width:44px;height:58px;object-fit:cover;border-radius:6px;flex-shrink:0" />` : ''}
          <div style="min-width:0">
            <span class="dys-badge spark">${cat.icon} ${cat.name}</span>
            <div style="color:#fff;margin-top:4px;line-height:1.35">${modalVideo.title}</div>
          </div>
        </div>
      `;
    }

    function setModalMode(mode) {
      modalMode = mode;
      root.querySelector('#dys-ct-video').classList.toggle('active', mode === 'video');
      root.querySelector('#dys-ct-text').classList.toggle('active', mode === 'text');
      mVideoBox.classList.toggle('dys-hidden', mode !== 'video');
      mTextBox.classList.toggle('dys-hidden', mode !== 'text');
    }

    function openConfirmModal(targetNames) {
      if (!targetNames.length) return;
      modalTargets = targetNames;
      mTitle.textContent = targetNames.length === 1 ? `确认续火花 · ${targetNames[0]}` : `批量确认续火花 (${targetNames.length}人)`;
      mCnt.textContent = targetNames.length;
      mFriends.textContent = targetNames.join('、');
      mProgress.classList.add('dys-hidden');
      mExec.disabled = false;

      modalVideo = pickVideo();
      renderModalVideo();
      setModalMode(modalVideo ? 'video' : 'text');
      modal.classList.remove('dys-hidden');
    }

    root.querySelector('#dys-ct-video').addEventListener('click', () => {
      if (!modalVideo) modalVideo = pickVideo();
      renderModalVideo();
      setModalMode('video');
    });
    root.querySelector('#dys-ct-text').addEventListener('click', () => setModalMode('text'));
    root.querySelector('#dys-m-shuffle').addEventListener('click', () => {
      modalVideo = pickVideo(modalVideo?.id);
      renderModalVideo();
    });
    root.querySelector('#dys-m-close').addEventListener('click', () => modal.classList.add('dys-hidden'));
    root.querySelector('#dys-m-cancel').addEventListener('click', () => modal.classList.add('dys-hidden'));

    mExec.addEventListener('click', async () => {
      if (!modalTargets.length) return;

      if (modalMode === 'video') {
        if (!modalVideo) {
          alert('请先去「🎯 喜好视频库」扫描一次「我的喜欢」，或者切换到「💬 发送文字续火花」！');
          return;
        }
        saveShareTask({
          friends: modalTargets,
          videoId: modalVideo.id,
          videoUrl: modalVideo.url,
          autoSubmit: true
        });
        modal.classList.add('dys-hidden');
        location.href = modalVideo.url;
        return;
      }

      // 文字续火花模式
      const msg = mMsgCustom.value.trim() || mMsgSel.value || '续火花🔥';
      mExec.disabled = true;
      mProgress.classList.remove('dys-hidden');
      let okCnt = 0;
      let lastErr = '';
      try {
        for (let i = 0; i < modalTargets.length; i++) {
          const name = modalTargets[i];
          mProgress.textContent = `(${i + 1}/${modalTargets.length}) 准备发送给 ${name}...`;
          let res;
          try {
            res = await sendTextToFriendInChat(name, msg, true, (s) => {
              mProgress.textContent = `(${i + 1}/${modalTargets.length}) ${s}`;
            });
          } catch (err) {
            res = { ok: false, error: err && err.message ? err.message : String(err) };
          }
          if (res && res.ok) {
            okCnt++;
            const targetObj = friends.find((f) => f.name === name);
            if (targetObj) targetObj.status = 'done';
            selected.delete(name);
          } else {
            lastErr = res?.error || '发送失败';
            mProgress.textContent = `「${name}」失败：${lastErr}`;
            await sleep(900);
          }
          if (i < modalTargets.length - 1) {
            await sleep(2400 + Math.floor(Math.random() * 1800));
          }
        }
      } finally {
        mExec.disabled = false;
        mProgress.textContent = lastErr
          ? `结束（成功 ${okCnt}/${modalTargets.length}），提示：${lastErr}`
          : `文字续火花完成：成功 ${okCnt}/${modalTargets.length} 人！`;
        statusEl.textContent = mProgress.textContent;
        renderList();
      }
    });

    function renderList() {
      const base = friends.filter((f) => !f.isSystem && (!sparkOnlyEl.checked || f.hasSpark));
      const pending = base.filter((f) => f.status !== 'done');
      const done = base.filter((f) => f.status === 'done');
      const unread = base.filter((f) => f.hasUnread);
      root.querySelector('#dys-s-pending').textContent = pending.length;
      root.querySelector('#dys-s-done').textContent = done.length;
      root.querySelector('#dys-s-total').textContent = base.length;
      if (unreadCntEl) unreadCntEl.textContent = unread.length;

      const visible = getFiltered();
      listEl.innerHTML = '';
      if (visible.length === 0) {
        listEl.innerHTML = '<div class="dys-hint" style="text-align:center;padding:24px">暂无匹配好友</div>';
      } else {
        for (const f of visible) {
          const card = document.createElement('div');
          card.className = `dys-card ${f.status === 'done' ? 'done' : ''}`;
          const icon = f.sparkLitState === 'dim' ? '🩶' : '🔥';
          const statusText = f.status === 'expiring' ? '即将熄灭' : f.status === 'done' ? '已续' : '未续';
          const unreadBadge = f.hasUnread ? `<span class="dys-badge unread">📩 未读${f.unreadCount ? ' ' + f.unreadCount : ''}</span>` : '';
          card.innerHTML = `
            <input type="checkbox" ${selected.has(f.name) ? 'checked' : ''} />
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:125px"></strong>
                <span class="dys-badge ${f.status}">${statusText}</span>
                ${f.hasSpark ? `<span class="dys-badge spark">${icon}${f.sparkDays || ''}天</span>` : ''}
                ${unreadBadge}
              </div>
              <div style="color:#98a0b3;font-size:11px;margin-top:2px">${f.timeStr || ''}</div>
            </div>
            <button class="dys-btn accent" style="padding:5px 8px;font-size:11px">续火花</button>
          `;
          card.querySelector('strong').textContent = f.name;
          card.querySelector('input').addEventListener('change', (e) => {
            if (e.target.checked) selected.add(f.name);
            else selected.delete(f.name);
            selCntEl.textContent = selected.size;
            batchBtn.disabled = selected.size === 0;
          });
          card.querySelector('button').addEventListener('click', () => openConfirmModal([f.name]));
          listEl.appendChild(card);
        }
      }
      selCntEl.textContent = selected.size;
      batchBtn.disabled = selected.size === 0;
    }

    function renderInterest() {
      const store = loadStore();
      const barsEl = root.querySelector('#dys-bars');
      const chipsEl = root.querySelector('#dys-chips');
      const enabled = new Set(store.enabledInterests || []);
      barsEl.innerHTML = '';
      if (!store.interestDistribution || store.interestDistribution.length === 0) {
        barsEl.innerHTML = '<div class="dys-hint">暂未分析，点击上方「2. 扫描分析喜好」。</div>';
      } else {
        for (const d of store.interestDistribution) {
          const row = document.createElement('div');
          row.innerHTML = `
            <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:2px">
              <span>${d.icon} ${d.name}</span><span style="color:#98a0b3">${d.count}条 (${d.percent}%)</span>
            </div>
            <div style="height:6px;background:#11131b;border-radius:99px;overflow:hidden">
              <div style="height:100%;width:${Math.max(5, d.percent)}%;background:linear-gradient(90deg,#25f4ee,#fe2c55)"></div>
            </div>`;
          barsEl.appendChild(row);
        }
      }
      chipsEl.innerHTML = '';
      for (const cat of INTEREST_CATEGORIES) {
        const chip = document.createElement('button');
        chip.className = `dys-chip ${enabled.has(cat.id) ? 'active' : ''}`;
        chip.textContent = `${cat.icon} ${cat.name}`;
        chip.addEventListener('click', () => {
          const next = new Set(loadStore().enabledInterests || []);
          if (next.has(cat.id)) next.delete(cat.id); else next.add(cat.id);
          saveStore({ enabledInterests: Array.from(next) });
          renderInterest();
        });
        chipsEl.appendChild(chip);
      }
    }

    root.querySelector('#dys-scan-btn').addEventListener('click', async () => {
      if (!location.href.includes('/chat')) {
        location.href = 'https://www.douyin.com/chat';
        return;
      }
      statusEl.textContent = '正在自动滚动全量扫描私信火花，请稍候...';
      friends = await scanAllChatSparks();
      const sparkCnt = friends.filter((f) => f.hasSpark).length;
      const pendCnt = friends.filter((f) => f.hasSpark && f.status !== 'done').length;
      statusEl.textContent = `扫描完成：共 ${friends.length} 个会话，${sparkCnt} 位火花好友，${pendCnt} 人今日未续。`;
      renderList();
    });

    root.querySelector('#dys-notify-btn').addEventListener('click', () => {
      const pend = friends.filter((f) => !f.isSystem && (!sparkOnlyEl.checked || f.hasSpark) && f.status !== 'done');
      notifyUser('抖音火花提醒', pend.length ? `还有 ${pend.length} 位好友未续火花：${pend.slice(0, 5).map((f) => f.name).join('、')}` : '太棒了，今天火花都已续上🔥');
    });

    root.querySelector('#dys-copy-btn').addEventListener('click', () => {
      const pend = friends.filter((f) => !f.isSystem && (!sparkOnlyEl.checked || f.hasSpark) && f.status !== 'done');
      copyToClipboard(pend.map((f, i) => `${i + 1}. ${f.name} (${f.sparkDays || 0}天)`).join('\n') || '今日火花均已续上');
      statusEl.textContent = `已复制 ${pend.length} 位未续好友名单。`;
    });

    sparkOnlyEl.addEventListener('change', renderList);
    root.querySelectorAll('.dys-subtab').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.dys-subtab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.f;
        renderList();
      });
    });
    selectAllEl.addEventListener('change', () => {
      selected.clear();
      if (selectAllEl.checked) getFiltered().filter((f) => f.status !== 'done').forEach((f) => selected.add(f.name));
      renderList();
    });
    batchBtn.addEventListener('click', () => openConfirmModal(Array.from(selected)));

    root.querySelector('#dys-go-likes').addEventListener('click', () => {
      location.href = 'https://www.douyin.com/user/self?showTab=like';
    });

    root.querySelector('#dys-scan-likes').addEventListener('click', async () => {
      const st = root.querySelector('#dys-int-status');
      st.textContent = '正在滚动分析你的「喜欢」视频...';
      const res = await scanLikedVideos();
      st.textContent = `分析完成！已入库 ${res.videos.length} 条喜好视频，可切回私信页一键分享。`;
      renderInterest();
    });

    renderInterest();
    if (loadStore().panelOpen) drawer.classList.remove('hidden');
  }

  injectUI();
  processPendingShareTaskIfAny();
})();
