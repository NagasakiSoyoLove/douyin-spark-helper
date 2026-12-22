/**
 * 抖音网页版私信与火花识别 / 交互脚本生成器
 * 这些函数返回可在抖音 WebContentsView 中执行的 JS 字符串。
 */

const DEFAULT_SELECTORS = {
  // 私信列表项（优先精准匹配抖音网页版真实类名）
  conversationItem: [
    '.conversationConversationItemwrapper',
    '[class*="ConversationItemwrapper"]',
    '[data-e2e="im-conversation-item"]',
    '[class*="conversation-item"]',
    '[class*="session-item"]'
  ].join(', '),
  // 好友昵称（注意：绝不能用 [class*="ConversationItemtitle"] 否则会先命中外层的 titleWrapper）
  friendName: [
    '.conversationConversationItemtitle',
    '[data-e2e="im-conversation-name"]',
    '[class*="conversation-name"]',
    '[class*="nickname"]'
  ].join(', '),
  // 最后一条消息预览
  lastMessage: [
    '.ConversationItemDescwrapper',
    '[class*="ConversationItemDesc"]',
    '[data-e2e="im-conversation-desc"]',
    '[class*="last-message"]',
    '[class*="msg-preview"]'
  ].join(', '),
  // 时间文本
  timeText: [
    '.ConversationItemTagNextToTitletimeStr',
    '[class*="timeStr"]',
    '[class*="TimeStr"]',
    '[class*="time"]'
  ].join(', '),
  // 火花图标/天数元素
  sparkBadge: [
    '[class*="spark"]',
    '[class*="Spark"]',
    '[class*="fire"]',
    '[class*="Fire"]',
    '[class*="flame"]',
    '[class*="streak"]',
    '[class*="consecutive"]',
    'img[alt*="火花"]',
    'img[src*="spark"]',
    'img[src*="fire"]'
  ].join(', '),
  // 聊天输入框（兼容 contenteditable="true" 和 "plaintext-only" 以及 textarea）
  chatInput: [
    '.DraftEditor-root [contenteditable]:not([contenteditable="false"])',
    '[class*="im-"] [contenteditable]:not([contenteditable="false"])',
    '[class*="chat"] [contenteditable]:not([contenteditable="false"])',
    '[class*="editor"] [contenteditable]:not([contenteditable="false"])',
    '[contenteditable]:not([contenteditable="false"])',
    'textarea'
  ].join(', '),
  // 发送按钮
  sendButton: [
    '[data-e2e="im-send-btn"]',
    '[class*="sendBtn"]',
    '[class*="SendBtn"]',
    '[class*="send-btn"]',
    'button[class*="send"]'
  ].join(', ')
};

function buildScanScript(customSelectors = {}) {
  const selectors = { ...DEFAULT_SELECTORS, ...customSelectors };
  const payload = JSON.stringify(selectors);

  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const selectors = ${payload};
      const url = window.location.href;
      const bodyText = (document.body && document.body.innerText) ? document.body.innerText : '';

      // 粗略判断登录状态
      const hasLoginPrompt =
        Boolean(document.querySelector('[class*="login-guide"], [id*="login-pannel"], [class*="login-modal"]')) ||
        (bodyText.includes('扫码登录') && bodyText.includes('验证码登录'));

      const isChatPage =
        url.includes('/chat') ||
        url.includes('im') ||
        Boolean(document.querySelector('[class*="im-"], [class*="conversation"], [class*="chat-list"]'));

      const timePattern = /(刚刚|\\d+\\s*分钟前|\\d+\\s*小时前|今天\\s*\\d{1,2}:\\d{2}|昨天(?:\\s*\\d{1,2}:\\d{2})?|前天|星期[一二三四五六日天]|周[一二三四五六日天]|\\d{1,2}[-/]\\d{1,2}|\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\b\\d{1,2}:\\d{2}\\b)/;

      const isTodayTime = (t) => {
        if (!t) return false;
        const s = t.trim();
        if (s.includes('昨天') || s.includes('前天') || s.includes('星期') || s.includes('周')) return false;
        if (/\\d{1,2}[-/]\\d{1,2}/.test(s)) return false;
        if (s.includes('刚刚') || s.includes('分钟前') || s.includes('小时前') || s.includes('今天')) return true;
        if (/^\\d{1,2}:\\d{2}$/.test(s)) return true;
        return false;
      };

      // 查找会话列表的真实可滚动容器
      const findScrollContainer = () => {
        const listWrapper = document.querySelector('.conversationConversationListwrapper, [class*="ConversationListwrapper"]');
        const isScrollable = (node) => {
          if (!node) return false;
          const style = window.getComputedStyle(node);
          const overflowY = style.overflowY;
          return (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
            node.scrollHeight > node.clientHeight + 20;
        };

        if (listWrapper) {
          if (isScrollable(listWrapper)) return listWrapper;
          // 向下找内部滚动容器（虚拟列表常见在子 div）
          const descendants = Array.from(listWrapper.querySelectorAll('div'));
          const inner = descendants.find(isScrollable);
          if (inner) return inner;
          // 向上找父级滚动容器
          let p = listWrapper.parentElement;
          while (p && p !== document.body) {
            if (isScrollable(p)) return p;
            p = p.parentElement;
          }
        }

        // 从任意会话项向上找最近的可滚动祖先
        const firstItem = document.querySelector(selectors.conversationItem);
        if (firstItem) {
          let p = firstItem.parentElement;
          while (p && p !== document.body) {
            if (isScrollable(p)) return p;
            p = p.parentElement;
          }
        }
        return null;
      };

      const friendMap = new Map();
      let usedHeuristic = false;

      const collectVisibleItems = () => {
        let items = Array.from(document.querySelectorAll(selectors.conversationItem)).filter((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width < 120 || rect.height < 36 || rect.height > 140) return false;
          const text = (el.innerText || '').trim();
          return text.length > 0;
        });

        if (items.length === 0) {
          const candidates = Array.from(document.querySelectorAll('div, li')).filter((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.width < 150 || rect.width > 480) return false;
            if (rect.height < 44 || rect.height > 110) return false;
            const hasAvatar = Boolean(el.querySelector('img'));
            const text = (el.innerText || '').trim();
            return hasAvatar && text.length >= 1 && text.length <= 160;
          });
          const byParent = new Map();
          for (const el of candidates) {
            const p = el.parentElement;
            if (!p) continue;
            if (!byParent.has(p)) byParent.set(p, []);
            byParent.get(p).push(el);
          }
          let bestGroup = [];
          for (const group of byParent.values()) {
            if (group.length > bestGroup.length) bestGroup = group;
          }
          if (bestGroup.length >= 1) {
            items = bestGroup;
            usedHeuristic = true;
          }
        }

        let added = 0;
        items.forEach((el) => {
          const rawText = (el.innerText || '').trim();
          const lines = rawText.split(/\\n+/).map((l) => l.trim()).filter(Boolean);
          if (lines.length === 0) return;

          // 提取昵称
          let name = '';
          const nameEl = el.querySelector(selectors.friendName);
          if (nameEl) {
            name = (nameEl.getAttribute('title') || nameEl.innerText || '').trim();
          }
          if (!name) name = lines[0];
          name = name.replace(/\\s+/g, ' ').trim();
          if (!name) return;

          // 提取时间
          let timeStr = '';
          const timeEl = el.querySelector(selectors.timeText);
          if (timeEl && timePattern.test(timeEl.innerText || '')) {
            timeStr = (timeEl.innerText || '').trim();
          } else {
            const matched = rawText.match(timePattern);
            if (matched) timeStr = matched[0];
          }

          // 提取最后消息
          let lastMsg = '';
          const msgEl = el.querySelector(selectors.lastMessage);
          if (msgEl) {
            lastMsg = (msgEl.innerText || '').trim();
          } else if (lines.length > 1) {
            lastMsg = lines.slice(1).filter((l) => l !== timeStr).join(' ');
          }

          // 颜色工具：解析 rgb/rgba/#hex，判断是否高饱和彩色（亮火花）还是灰白色（未续/熄灭火花）
          const parseColor = (str) => {
            if (!str) return null;
            const s = String(str).trim().toLowerCase();
            if (s === 'none' || s === 'transparent' || s === 'currentcolor') return null;
            const rgbMatch = s.match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)/);
            if (rgbMatch) {
              return [parseInt(rgbMatch[1], 10), parseInt(rgbMatch[2], 10), parseInt(rgbMatch[3], 10)];
            }
            const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
            if (hexMatch) {
              let h = hexMatch[1];
              if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
              return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
            }
            return null;
          };

          const isColorfulRgb = (rgb) => {
            if (!rgb) return false;
            const [r, g, b] = rgb;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const diff = max - min;
            // 橙色/红色/紫色/金色火花色差通常很大（diff >= 36）；灰白火焰色差接近 0
            return diff >= 36 && max >= 90;
          };

          const detectSparkLitState = (container) => {
            if (!container) return 'unknown'; // 'lit' | 'dim' | 'unknown'
            const cls = (container.className || '').toString().toLowerCase();
            if (cls.includes('gray') || cls.includes('grey') || cls.includes('unlight') || cls.includes('expire') || cls.includes('dim') || cls.includes('off') || cls.includes('inactive')) {
              return 'dim';
            }

            // 1) 检查图片 src/alt 及 canvas 像素饱和度
            const imgs = Array.from(container.querySelectorAll('img'));
            for (const img of imgs) {
              const src = (img.getAttribute('src') || '').toLowerCase();
              const alt = (img.getAttribute('alt') || '').toLowerCase();
              const style = window.getComputedStyle(img);
              if (style.filter && style.filter.includes('grayscale')) return 'dim';
              if (parseFloat(style.opacity || '1') < 0.65) return 'dim';
              if (src.includes('gray') || src.includes('grey') || src.includes('unlight') || src.includes('off') || src.includes('expire') || alt.includes('灰') || alt.includes('熄灭')) {
                return 'dim';
              }
              // 尝试用离屏 canvas 采样图像色彩饱和度（同源或带 CORS 时有效）
              try {
                if (img.complete && img.naturalWidth > 0) {
                  const c = document.createElement('canvas');
                  c.width = 16;
                  c.height = 16;
                  const ctx = c.getContext('2d');
                  ctx.drawImage(img, 0, 0, 16, 16);
                  const data = ctx.getImageData(0, 0, 16, 16).data;
                  let coloredPixels = 0;
                  let visiblePixels = 0;
                  for (let i = 0; i < data.length; i += 4) {
                    if (data[i + 3] < 80) continue;
                    visiblePixels++;
                    if (isColorfulRgb([data[i], data[i + 1], data[i + 2]])) coloredPixels++;
                  }
                  if (visiblePixels >= 10) {
                    return coloredPixels / visiblePixels >= 0.12 ? 'lit' : 'dim';
                  }
                }
              } catch {
                // 跨域图片无法读取像素，走下面的 SVG / 文字颜色判断
              }
            }

            // 2) 检查 SVG 内部所有 path / stop / circle / rect 的颜色
            const svgs = Array.from(container.querySelectorAll('svg'));
            let sawAnySvgColor = false;
            for (const svg of svgs) {
              const svgStyle = window.getComputedStyle(svg);
              if (svgStyle.filter && svgStyle.filter.includes('grayscale')) return 'dim';
              if (parseFloat(svgStyle.opacity || '1') < 0.65) return 'dim';

              const colorNodes = [svg, ...Array.from(svg.querySelectorAll('path, stop, circle, rect, polygon, use'))];
              for (const n of colorNodes) {
                const attrs = [
                  n.getAttribute('stop-color'),
                  n.getAttribute('fill'),
                  n.getAttribute('stroke'),
                  n.style && n.style.stopColor,
                  n.style && n.style.fill
                ];
                for (const val of attrs) {
                  const rgb = parseColor(val);
                  if (rgb) {
                    sawAnySvgColor = true;
                    if (isColorfulRgb(rgb)) return 'lit';
                  }
                }
                if (n.tagName.toLowerCase() === 'path') {
                  const compFill = parseColor(window.getComputedStyle(n).fill);
                  if (compFill) {
                    sawAnySvgColor = true;
                    if (isColorfulRgb(compFill)) return 'lit';
                  }
                }
              }
            }
            if (sawAnySvgColor) {
              // 读到了 SVG 颜色但全是低饱和灰白色 -> 明确为未点亮的灰火花
              return 'dim';
            }

            // 3) 检查火花天数数字本身的文字颜色（有时亮火花数字呈橙/红色，灰火花呈灰色）
            const textColor = parseColor(window.getComputedStyle(container).color);
            if (textColor && isColorfulRgb(textColor)) return 'lit';

            return 'unknown';
          };

          // 精准检测火花与天数（避免把静音铃铛或普通消息误判为火花）
          let hasSpark = false;
          let sparkDays = null;
          let sparkLitState = 'unknown'; // 'lit' | 'dim' | 'unknown'
          let hasHourglass = false;

          const titleWrapper = el.querySelector('.conversationConversationItemtitleWrapper, [class*="titleWrapper"]');
          if (titleWrapper) {
            // 在标题行中查找所有子元素，排除昵称本体与时间文本
            const candidates = Array.from(titleWrapper.querySelectorAll('span, div'));
            for (const node of candidates) {
              const cls = (node.className || '').toString();
              if (cls.includes('Itemtitle') && !cls.includes('Wrapper')) continue;
              if (cls.includes('timeStr') || cls.includes('TimeStr')) continue;
              if (node.querySelector('.conversationConversationItemtitle')) continue;

              const txt = (node.innerText || '').trim();
              const lowerCls = cls.toLowerCase();
              const isExplicitSparkCls =
                lowerCls.includes('spark') || lowerCls.includes('fire') || lowerCls.includes('flame') || lowerCls.includes('streak');

              if (lowerCls.includes('hourglass') || lowerCls.includes('expire') || txt.includes('⏳')) {
                hasHourglass = true;
              }

              // 情况1：带数字天数且伴随图标或紧邻标题（例如 🔥61 / 290）
              const pureNum = txt.match(/^(\\d{1,5})$/);
              if (pureNum) {
                const days = parseInt(pureNum[1], 10);
                const badgeBox = node.querySelector('svg, img') ? node : node.parentElement;
                const parentHasIcon = Boolean(badgeBox && badgeBox.querySelector('svg, img'));
                if (days >= 1 && (parentHasIcon || isExplicitSparkCls)) {
                  hasSpark = true;
                  sparkDays = days;
                  sparkLitState = detectSparkLitState(badgeBox || node);
                  break;
                }
              }

              if (isExplicitSparkCls) {
                hasSpark = true;
                const m = txt.match(/(\\d{1,5})/);
                if (m) sparkDays = parseInt(m[1], 10);
                sparkLitState = detectSparkLitState(node);
                break;
              }
            }

            // 兜底：titleWrapper 里有带火焰图片的 img
            if (!hasSpark) {
              const imgs = Array.from(titleWrapper.querySelectorAll('img'));
              for (const img of imgs) {
                const src = (img.getAttribute('src') || '').toLowerCase();
                const alt = (img.getAttribute('alt') || '').toLowerCase();
                if (src.includes('spark') || src.includes('fire') || src.includes('flame') || alt.includes('火花') || alt.includes('火')) {
                  hasSpark = true;
                  sparkLitState = detectSparkLitState(img.parentElement || titleWrapper);
                  break;
                }
              }
            }
          }

          if (!hasSpark) {
            const sparkEl = el.querySelector(selectors.sparkBadge);
            if (sparkEl) {
              hasSpark = true;
              const txt = (sparkEl.innerText || '').trim();
              const m = txt.match(/(\\d{1,5})/);
              if (m) sparkDays = parseInt(m[1], 10);
              sparkLitState = detectSparkLitState(sparkEl);
            }
          }

          // 精准检测真正的未读红点（避免把普通 Semi badge 容器误判为未读）
          const unreadEl = Array.from(el.querySelectorAll('.semi-badge-count, .semi-badge-dot, [class*="unreadCount"], [class*="UnreadCount"], [class*="redDot"], [class*="RedDot"]')).find((n) => {
            const r = n.getBoundingClientRect();
            const s = window.getComputedStyle(n);
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width >= 6 && r.width <= 44 && r.height >= 6 && r.height <= 28;
          });
          const hasUnread = Boolean(unreadEl);

          const avatarImg = el.querySelector('img');
          const avatar = avatarImg ? (avatarImg.getAttribute('src') || '') : '';
          const isSystem = /^(系统通知|互动消息|服务通知|抖音小助手|陌生人消息|粉丝|赞|@我的|评论)$/.test(name);
          const todayActive = isTodayTime(timeStr);

          // 续火花状态与「未读消息」解耦：
          let status = 'pending';
          let sparkExpiring = false;
          if (sparkLitState === 'dim' || hasHourglass) {
            if (!todayActive || hasHourglass || timeStr.includes('昨天')) {
              status = 'expiring';
              sparkExpiring = true;
            } else {
              status = 'pending';
            }
          } else if (sparkLitState === 'lit') {
            status = todayActive ? 'done' : 'pending';
          } else {
            if (!todayActive) {
              status = timeStr.includes('昨天') ? 'expiring' : 'pending';
              sparkExpiring = status === 'expiring';
            } else {
              status = 'done';
            }
          }

          if (!friendMap.has(name)) {
            added++;
            friendMap.set(name, {
              id: name,
              index: friendMap.size,
              name,
              avatar,
              lastMsg: lastMsg.slice(0, 60),
              timeStr,
              hasSpark,
              sparkDays,
              sparkLitState,
              sparkExpiring,
              hasUnread,
              todayActive,
              status,
              isSystem
            });
          }
        });
        return added;
      };

      // 先采集首屏，再自动滚动虚拟列表扫完所有会话
      const scrollEl = findScrollContainer();
      let scrolledScreens = 0;

      if (scrollEl) {
        const originalTop = scrollEl.scrollTop;
        scrollEl.scrollTop = 0;
        await sleep(180);
        collectVisibleItems();

        let stagnantRounds = 0;
        const maxScreens = 60;
        for (let step = 0; step < maxScreens; step++) {
          const beforeTop = scrollEl.scrollTop;
          const jump = Math.max(240, Math.floor(scrollEl.clientHeight * 0.78));
          scrollEl.scrollTop = beforeTop + jump;
          await sleep(220);

          const newlyAdded = collectVisibleItems();
          scrolledScreens++;

          const reachedBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 4;
          if (Math.abs(scrollEl.scrollTop - beforeTop) < 2 && newlyAdded === 0) {
            stagnantRounds++;
            if (stagnantRounds >= 2 || reachedBottom) break;
          } else {
            stagnantRounds = 0;
          }
        }

        // 扫描完毕滚回顶部方便查看
        scrollEl.scrollTop = originalTop > 0 ? originalTop : 0;
      } else {
        collectVisibleItems();
      }

      const friends = Array.from(friendMap.values());
      return {
        ok: true,
        url,
        isLoggedIn: !hasLoginPrompt,
        isChatPage,
        usedHeuristic,
        scrolledScreens,
        totalCount: friends.length,
        sparkCount: friends.filter((f) => f.hasSpark).length,
        friends
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : String(err),
        friends: []
      };
    }
  })();`;
}

function buildFindFriendScript(friendName, customSelectors = {}) {
  const selectors = { ...DEFAULT_SELECTORS, ...customSelectors };
  const payload = JSON.stringify({ friendName, selectors });

  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const { friendName, selectors } = ${payload};

      // 检查是否有验证码弹窗
      const captchaEl = document.querySelector('[class*="captcha"], [id*="captcha"], iframe[src*="captcha"], [class*="verify-bar"]');
      if (captchaEl && captchaEl.getBoundingClientRect().width > 50) {
        return { ok: false, code: 'CAPTCHA_DETECTED', error: '检测到页面验证弹窗，请先在左侧浏览器手动完成验证。' };
      }

      const isVisible = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) return false;
        const style = window.getComputedStyle(el);
        return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
      };

      // 1. 精准查找会话行容器（若当前屏没找到，自动滚动虚拟列表查找）
      const normalize = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const targetKey = normalize(friendName);

      const findInDom = () => {
        const items = Array.from(document.querySelectorAll(selectors.conversationItem)).filter(isVisible);
        let found = items.find((el) => {
          const nameEl = el.querySelector(selectors.friendName);
          const name = normalize(nameEl ? (nameEl.getAttribute('title') || nameEl.innerText) : el.innerText);
          return name === targetKey;
        });
        if (!found) {
          found = items.find((el) => {
            const nameEl = el.querySelector(selectors.friendName);
            const name = normalize(nameEl ? (nameEl.getAttribute('title') || nameEl.innerText) : el.innerText);
            return name.startsWith(targetKey) || name.includes(targetKey);
          });
        }
        return found || null;
      };

      let target = findInDom();
      if (!target) {
        const listWrapper = document.querySelector('.conversationConversationListwrapper, [class*="ConversationListwrapper"]');
        const isScrollable = (node) => {
          if (!node) return false;
          const ov = window.getComputedStyle(node).overflowY;
          return (ov === 'auto' || ov === 'scroll' || ov === 'overlay') && node.scrollHeight > node.clientHeight + 20;
        };
        let scrollEl = null;
        if (listWrapper) {
          scrollEl = isScrollable(listWrapper)
            ? listWrapper
            : Array.from(listWrapper.querySelectorAll('div')).find(isScrollable) || null;
        }
        if (!scrollEl) {
          const firstItem = document.querySelector(selectors.conversationItem);
          let p = firstItem && firstItem.parentElement;
          while (p && p !== document.body) {
            if (isScrollable(p)) { scrollEl = p; break; }
            p = p.parentElement;
          }
        }

        if (scrollEl) {
          scrollEl.scrollTop = 0;
          await sleep(160);
          target = findInDom();
          for (let step = 0; !target && step < 60; step++) {
            const beforeTop = scrollEl.scrollTop;
            scrollEl.scrollTop = beforeTop + Math.max(240, Math.floor(scrollEl.clientHeight * 0.78));
            await sleep(200);
            target = findInDom();
            if (Math.abs(scrollEl.scrollTop - beforeTop) < 2) break;
          }
        }
      }

      if (!target) {
        return { ok: false, code: 'FRIEND_NOT_FOUND', error: '未在当前私信列表中找到好友：' + friendName };
      }

      target.scrollIntoView({ behavior: 'instant', block: 'center' });
      await sleep(150);
      const tRect = target.getBoundingClientRect();
      return {
        ok: true,
        friendName,
        targetPoint: {
          x: Math.round(tRect.left + Math.min(tRect.width / 2, 120)),
          y: Math.round(tRect.top + tRect.height / 2)
        }
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildFindInputScript(customSelectors = {}) {
  const selectors = { ...DEFAULT_SELECTORS, ...customSelectors };
  const payload = JSON.stringify({ selectors });

  return `(() => {
    try {
      const { selectors } = ${payload};

      const isVisible = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) return false;
        const style = window.getComputedStyle(el);
        return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
      };

      const list = Array.from(document.querySelectorAll(selectors.chatInput)).filter((el) => {
        if (!isVisible(el)) return false;
        // 排除搜索框
        if (el.closest('[class*="search"], [class*="Search"]')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 90 && rect.height >= 16 && rect.top > 80;
      });

      // 优先选择靠近页面底部的聊天输入框
      list.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
      const inputEl = list[0] || null;

      if (!inputEl) {
        return { ok: false, code: 'INPUT_NOT_FOUND' };
      }

      inputEl.scrollIntoView({ behavior: 'instant', block: 'center' });
      inputEl.focus();
      const iRect = inputEl.getBoundingClientRect();

      // 查找可见发送按钮
      const sendBtn = Array.from(document.querySelectorAll(selectors.sendButton)).find((btn) => {
        if (!isVisible(btn) || btn.disabled) return false;
        const r = btn.getBoundingClientRect();
        return r.top > 80 && r.width >= 16 && r.height >= 16;
      });
      let sendBtnPoint = null;
      if (sendBtn) {
        const sRect = sendBtn.getBoundingClientRect();
        sendBtnPoint = {
          x: Math.round(sRect.left + sRect.width / 2),
          y: Math.round(sRect.top + sRect.height / 2)
        };
      }

      return {
        ok: true,
        inputPoint: {
          x: Math.round(iRect.left + Math.min(iRect.width / 2, 80)),
          y: Math.round(iRect.top + iRect.height / 2)
        },
        sendBtnPoint,
        inputTag: inputEl.tagName,
        inputClass: (inputEl.className || '').toString().slice(0, 80)
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

// 兼容旧导出名
const buildPrepareChatScript = buildFindFriendScript;
const buildSelectAndFillScript = buildFindFriendScript;

function buildDiagnosticScript() {
  return `(() => {
    const sample = (sel) => {
      try {
        const nodes = document.querySelectorAll(sel);
        return { selector: sel, count: nodes.length };
      } catch {
        return { selector: sel, count: -1 };
      }
    };
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"], textarea')).map((el) => ({
      tag: el.tagName,
      className: (el.className || '').toString().slice(0, 80),
      role: el.getAttribute('role') || '',
      placeholder: el.getAttribute('placeholder') || ''
    }));
    const leftListHints = Array.from(document.querySelectorAll('[class*="chat"], [class*="im"], [class*="conversation"], [class*="session"]'))
      .slice(0, 25)
      .map((el) => ({
        tag: el.tagName,
        className: (el.className || '').toString().slice(0, 80),
        children: el.children.length
      }));
    return {
      url: window.location.href,
      title: document.title,
      editables: editables.slice(0, 8),
      leftListHints,
      quickChecks: [
        sample('[data-e2e="im-conversation-item"]'),
        sample('[class*="conversation"]'),
        sample('[class*="spark"], [class*="fire"]'),
        sample('[contenteditable="true"]')
      ]
    };
  })();`;
}

function buildScanLikesScript(maxScrolls = 8) {
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const url = window.location.href;
      const videoMap = new Map();

      const extractVisibleVideos = () => {
        // 抖音个人主页「喜欢/收藏」列表中的视频卡片链接通常包含 /video/ 或 /note/
        const links = Array.from(document.querySelectorAll('a[href*="/video/"], a[href*="/note/"]'));
        let added = 0;

        for (const a of links) {
          const href = a.getAttribute('href') || '';
          const idMatch = href.match(/\\/(?:video|note)\\/(\\d+)/);
          if (!idMatch) continue;
          const videoId = idMatch[1];
          if (videoMap.has(videoId)) continue;

          const fullUrl = href.startsWith('http') ? href.split('?')[0] : ('https://www.douyin.com/video/' + videoId);
          const card = a.closest('li, [class*="card"], [class*="item"]') || a;

          // 提取标题与封面
          const img = card.querySelector('img');
          const cover = img ? (img.getAttribute('src') || '') : '';
          const altTitle = img ? (img.getAttribute('alt') || '').trim() : '';
          const textLines = (card.innerText || '')
            .split(/\\n+/)
            .map((s) => s.trim())
            .filter((s) => s && !/^\\d+(?:\\.\\d+)?[万wW]?$/.test(s) && !/^置顶$/.test(s));

          const title = (altTitle || textLines.join(' ') || '抖音精选视频').slice(0, 120);
          const tags = Array.from(title.matchAll(/#([^\\s#@]+)/g)).map((m) => m[1]);

          videoMap.set(videoId, {
            id: videoId,
            url: fullUrl,
            title,
            tags,
            cover
          });
          added++;
        }
        return added;
      };

      // 稍微滚动收集更多点赞视频（默认滚 8 次，约 40~80 条视频，足够精准分析喜好）
      extractVisibleVideos();
      let stagnant = 0;
      for (let i = 0; i < ${Number(maxScrolls) || 8}; i++) {
        const beforeY = window.scrollY;
        window.scrollBy(0, Math.max(500, Math.floor(window.innerHeight * 0.85)));
        await sleep(550);
        const newlyAdded = extractVisibleVideos();
        if (Math.abs(window.scrollY - beforeY) < 10 && newlyAdded === 0) {
          stagnant++;
          if (stagnant >= 2) break;
        } else {
          stagnant = 0;
        }
      }
      window.scrollTo(0, 0);

      const videos = Array.from(videoMap.values());
      return {
        ok: true,
        url,
        count: videos.length,
        videos
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : String(err),
        videos: []
      };
    }
  })();`;
}

function buildFindShareTriggerScript() {
  return `(() => {
    try {
      const isVisible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 12 || r.height < 12) return false;
        const s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
      };

      // 优先匹配抖音视频页原生分享按钮 data-e2e 属性
      const prioritySelectors = [
        '[data-e2e="video-player-share"]',
        '[data-e2e="feed-share-btn"]',
        '[data-e2e*="share-icon"]',
        '[data-e2e*="video-share"]',
        '[class*="share-icon"]',
        '[class*="ShareIcon"]',
        '[class*="shareBtn"]',
        '[class*="share-btn"]'
      ];

      let target = null;
      for (const sel of prioritySelectors) {
        const found = Array.from(document.querySelectorAll(sel)).find(isVisible);
        if (found) {
          target = found;
          break;
        }
      }

      // 兜底：找右侧互动栏或底部栏里文本/aria-label 含“分享”的按钮
      if (!target) {
        const candidates = Array.from(document.querySelectorAll('div, button, span')).filter((el) => {
          if (!isVisible(el)) return false;
          const r = el.getBoundingClientRect();
          if (r.width > 120 || r.height > 120) return false;
          const label = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
          const txt = (el.innerText || '').trim();
          return label.includes('分享') || txt === '分享';
        });
        target = candidates[0] || null;
      }

      if (!target) {
        return { ok: false, error: '未在视频页找到抖音原生「分享」按钮' };
      }

      const r = target.getBoundingClientRect();
      return {
        ok: true,
        point: {
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2)
        }
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildInspectSharePopupScript(friendName) {
  const payload = JSON.stringify({ friendName });
  return `(() => {
    try {
      const { friendName } = ${payload};
      const normalize = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const targetKey = normalize(friendName);

      const isVisible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        const s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
      };

      // 1. 精准定位「分享给朋友」弹窗容器（绝不把右下角单个“分享”图标误判成弹窗）
      let sharePanel = null;
      const anchorNodes = Array.from(document.querySelectorAll('div, span, p')).filter((el) => {
        if (!isVisible(el)) return false;
        const txt = (el.innerText || '').trim();
        return txt === '分享给朋友' || txt === '分享给好友' || txt === '复制链接';
      });

      for (const anchor of anchorNodes) {
        let p = anchor.parentElement;
        for (let d = 0; p && d < 8; d++) {
          const r = p.getBoundingClientRect();
          if (r.width >= 200 && r.width <= 620 && r.height >= 160 && r.height <= 760) {
            const pText = p.innerText || '';
            if (pText.includes('分享给朋友') || pText.includes('分享给好友') || pText.includes('复制链接')) {
              sharePanel = p;
              // 继续向上找一层如果它同时包含了搜索框和复制链接
              if (p.querySelector('input')) break;
            }
          }
          p = p.parentElement;
        }
        if (sharePanel) break;
      }

      if (!sharePanel) {
        return { ok: true, popupDetected: false };
      }

      // 2. 在分享面板内部查找搜索框（不依赖具体 placeholder，只要在面板内且不是留言框）
      const panelInputs = Array.from(sharePanel.querySelectorAll('input')).filter((inp) => {
        if (!isVisible(inp)) return false;
        const type = (inp.getAttribute('type') || 'text').toLowerCase();
        return type !== 'checkbox' && type !== 'radio' && type !== 'hidden' && type !== 'file';
      });

      let searchPoint = null;
      let notePoint = null;
      let searchInputValue = '';
      for (const inp of panelInputs) {
        const ph = (inp.getAttribute('placeholder') || '').toLowerCase();
        const r = inp.getBoundingClientRect();
        const pt = { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
        if (ph.includes('说点什么') || ph.includes('留言') || ph.includes('附言')) {
          if (!notePoint) notePoint = pt;
        } else {
          if (!searchPoint) {
            document.querySelectorAll('[data-spark-share-search]').forEach((n) => n.removeAttribute('data-spark-share-search'));
            inp.setAttribute('data-spark-share-search', '1');
            searchPoint = pt;
            searchInputValue = inp.value || '';
          }
        }
      }

      // 3. 在分享面板内部查找所有好友行的「分享 / 发送」按钮
      document.querySelectorAll('[data-spark-share-target]').forEach((n) => n.removeAttribute('data-spark-share-target'));

      const buttons = Array.from(sharePanel.querySelectorAll('button, div, span')).filter((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 24 || r.width > 120 || r.height < 16 || r.height > 48) return false;
        const txt = (el.innerText || '').trim();
        if (txt !== '分享' && txt !== '发送' && txt !== '发给TA') return false;
        if (el.tagName !== 'BUTTON' && el.querySelector('button')) return false;
        return true;
      });
      buttons.sort((a, b) => (a.tagName === 'BUTTON' ? 0 : 1) - (b.tagName === 'BUTTON' ? 0 : 1));

      // 计算分享面板的可视边界（确保找到的按钮真的在可视区内可点击）
      const panelRect = sharePanel.getBoundingClientRect();
      const panelCenterPoint = {
        x: Math.round(panelRect.left + panelRect.width / 2),
        y: Math.round(panelRect.top + panelRect.height * 0.55)
      };

      let friendSharePoint = null;
      const visibleRowNames = [];
      for (const btn of buttons) {
        const brCheck = btn.getBoundingClientRect();
        // 排除被滚动裁剪到面板外侧（顶部搜索框后面或底部复制链接后面）的按钮
        if (brCheck.top < panelRect.top + 36 || brCheck.bottom > panelRect.bottom - 36) continue;

        let row = btn.parentElement;
        for (let depth = 0; row && row !== sharePanel && depth < 6; depth++) {
          const r = row.getBoundingClientRect();
          if (r.height >= 32 && r.height <= 110 && r.width >= 150) {
            const rowText = normalize(row.innerText);
            if (visibleRowNames.length < 6 && rowText) visibleRowNames.push(rowText.slice(0, 24));
            if (rowText.includes(targetKey)) {
              const clickEl = btn.closest('button') || btn;
              clickEl.setAttribute('data-spark-share-target', '1');
              const br = clickEl.getBoundingClientRect();
              friendSharePoint = {
                x: Math.round(br.left + br.width / 2),
                y: Math.round(br.top + br.height / 2),
                btnText: (clickEl.innerText || '').trim()
              };
              break;
            }
          }
          row = row.parentElement;
        }
        if (friendSharePoint) break;
      }

      // 查找「更多」按钮
      let moreBtnPoint = null;
      const moreBtn = Array.from(sharePanel.querySelectorAll('button, div, span')).find((el) => {
        if (!isVisible(el)) return false;
        const txt = (el.innerText || '').trim();
        return txt === '更多' || txt === '更多好友' || txt === '全部好友' || txt === '查看全部';
      });
      if (moreBtn) {
        const mr = moreBtn.getBoundingClientRect();
        moreBtnPoint = { x: Math.round(mr.left + mr.width / 2), y: Math.round(mr.top + mr.height / 2) };
      }

      return {
        ok: true,
        popupDetected: true,
        hasFriendsLoaded: buttons.length > 0,
        panelCenterPoint,
        searchInputValue,
        visibleRowNames,
        searchPoint,
        moreBtnPoint,
        notePoint,
        friendSharePoint,
        avatarSelectPoint: null,
        confirmShareBtnPoint: null
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildVerifyAndFallbackClickShareScript() {
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const target = document.querySelector('[data-spark-share-target="1"]');
      const checkDone = () => {
        const bodyTxt = (document.body && document.body.innerText) || '';
        const btnTxt = target ? (target.innerText || '').trim() : '';
        if (btnTxt.includes('已分享') || btnTxt.includes('已发送') || btnTxt.includes('去聊天') || btnTxt.includes('已选')) {
          return true;
        }
        if (bodyTxt.includes('已分享给') || bodyTxt.includes('分享成功')) {
          return true;
        }
        return false;
      };

      if (checkDone()) {
        return { ok: true, confirmed: true, method: 'native-click' };
      }

      // 如果原生坐标点击没触发状态变化，补一次 React DOM click + MouseEvent
      if (target) {
        target.scrollIntoView({ behavior: 'instant', block: 'center' });
        target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        target.click();
        await sleep(800);
        if (checkDone()) {
          return { ok: true, confirmed: true, method: 'dom-fallback-click' };
        }
      }

      return {
        ok: true,
        confirmed: false,
        btnTextAfter: target ? (target.innerText || '').trim() : 'gone'
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildScrollShareListScript(friendName) {
  const payload = JSON.stringify({ friendName });
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      const { friendName } = ${payload};
      const normalize = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const targetKey = normalize(friendName);

      const isVisible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        const s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
      };

      // 从可见的「分享」按钮向上寻找可滚动的好友列表容器
      const shareBtns = Array.from(document.querySelectorAll('button, div, span')).filter((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.top < 75 || r.width > 120 || r.height > 48) return false;
        const txt = (el.innerText || '').trim();
        return txt === '分享' || txt === '发送';
      });

      let scrollBox = null;
      if (shareBtns.length > 0) {
        let p = shareBtns[0].parentElement;
        while (p && p !== document.body) {
          const ov = window.getComputedStyle(p).overflowY;
          if ((ov === 'auto' || ov === 'scroll' || ov === 'overlay') && p.scrollHeight > p.clientHeight + 20) {
            scrollBox = p;
            break;
          }
          p = p.parentElement;
        }
      }

      if (!scrollBox) {
        return { ok: false, scrolled: false };
      }

      scrollBox.scrollTop = 0;
      await sleep(150);

      for (let i = 0; i < 30; i++) {
        if (normalize(scrollBox.innerText).includes(targetKey)) {
          return { ok: true, found: true };
        }
        const before = scrollBox.scrollTop;
        scrollBox.scrollTop = before + Math.max(160, Math.floor(scrollBox.clientHeight * 0.75));
        await sleep(220);
        if (Math.abs(scrollBox.scrollTop - before) < 2) break;
      }

      return { ok: true, found: normalize(scrollBox.innerText).includes(targetKey) };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildSetShareSearchInputScript(keyword) {
  const payload = JSON.stringify({ keyword: String(keyword || '') });
  return `(() => {
    try {
      const { keyword } = ${payload};
      const inp = document.querySelector('[data-spark-share-search="1"]');
      if (!inp) return { ok: false, error: '未找到分享搜索框元素' };

      inp.focus();

      // 重置 React 内部的 _valueTracker，确保原生 setter 必然触发 React onChange
      const lastValue = inp.value;
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(inp, keyword);
      } else {
        inp.value = keyword;
      }

      const tracker = inp._valueTracker;
      if (tracker) {
        tracker.setValue(lastValue === keyword ? '' : lastValue);
      }

      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: keyword }));
      inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: keyword }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: inp.value };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

function buildStepScrollShareListScript(stepPx = 180) {
  return `(() => {
    try {
      const isVisible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        const s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
      };

      // 找到「分享给朋友」面板
      let sharePanel = null;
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
            sharePanel = p;
            if (p.querySelector('input')) break;
          }
          p = p.parentElement;
        }
        if (sharePanel) break;
      }

      if (!sharePanel) return { ok: false, moved: false };

      // 寻找面板内部真正的可滚动好友列表容器
      const scrollables = Array.from(sharePanel.querySelectorAll('div, ul')).filter((el) => {
        if (!isVisible(el)) return false;
        const ov = window.getComputedStyle(el).overflowY;
        return (ov === 'auto' || ov === 'scroll' || ov === 'overlay') && el.scrollHeight > el.clientHeight + 10;
      });
      scrollables.sort((a, b) => b.scrollHeight - a.scrollHeight);

      const box = scrollables[0];
      if (!box) return { ok: true, moved: false, hasBox: false };

      const before = box.scrollTop;
      box.scrollTop = before + ${Number(stepPx) || 180};
      const after = box.scrollTop;
      const atBottom = after + box.clientHeight >= box.scrollHeight - 4;
      return {
        ok: true,
        hasBox: true,
        moved: Math.abs(after - before) >= 2,
        atBottom,
        scrollTop: after,
        scrollHeight: box.scrollHeight
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })();`;
}

module.exports = {
  DEFAULT_SELECTORS,
  buildScanScript,
  buildFindFriendScript,
  buildFindInputScript,
  buildSelectAndFillScript,
  buildDiagnosticScript,
  buildScanLikesScript,
  buildFindShareTriggerScript,
  buildInspectSharePopupScript,
  buildVerifyAndFallbackClickShareScript,
  buildScrollShareListScript,
  buildStepScrollShareListScript,
  buildSetShareSearchInputScript
};
