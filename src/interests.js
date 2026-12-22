/**
 * 本地个人喜好分类与视频匹配引擎
 * 根据点赞/收藏视频的标题与 #话题 标签，分析兴趣分布并推荐对应类型的续火花视频与话术。
 */

const INTEREST_CATEGORIES = [
  {
    id: 'funny',
    name: '搞笑日常',
    icon: '😂',
    keywords: ['搞笑', '沙雕', '整活', '段子', '反转', '笑死', '抽象', '离谱', '鬼畜', '名场面', '幽默', '社死', '哈哈哈', '破防', '整蛊', '喜剧'],
    captions: [
      '刷到这个笑死我了，发你看看🔥',
      '今日份快乐源泉送达😂🔥',
      '这个太抽象了哈哈哈，顺便续个火花🔥'
    ]
  },
  {
    id: 'game',
    name: '游戏电竞',
    icon: '🎮',
    keywords: ['游戏', '王者', '和平精英', '英雄联盟', 'lol', '原神', '崩铁', '星穹铁道', '明日方舟', '终末地', '鸣潮', '绝区零', '蔚蓝档案', '碧蓝航线', '二游', 'csgo', 'cs2', '瓦罗兰特', '无畏契约', 'mc', '我的世界', 'steam', '电竞', '操作', '五杀', '吃鸡', '绝地求生', '蛋仔', '火影', '三角洲', '黑神话', 'roblox', '单机'],
    captions: [
      '这波操作太秀了哈哈哈🔥',
      '游戏佬必看，顺手续个火花🎮🔥',
      '刷到这个游戏视频第一反应就想发给你🔥'
    ]
  },
  {
    id: 'acg',
    name: '二次元动漫',
    icon: '✨',
    keywords: ['动漫', '二次元', '番剧', 'cos', 'cosplay', '漫剪', '国漫', '日漫', '手办', '声优', '鬼灭', '咒术', '海贼', '火影', '柯南', '原神', '崩坏', '初音', 'mad', 'amv'],
    captions: [
      '这个剪辑/画面好绝，分享给你✨🔥',
      '刷到好看的二次元视频，来续火花啦🔥',
      '今天份的快乐番剧切片送达✨🔥'
    ]
  },
  {
    id: 'pet',
    name: '萌宠动物',
    icon: '🐱',
    keywords: ['猫', '狗', '猫咪', '小猫', '小狗', '萌宠', '汪星人', '喵星人', '哈士奇', '金毛', '橘猫', '柴犬', '修勾', '哈基米', '宠物', '动物', '熊猫'],
    captions: [
      '今天份的可爱小动物送达🐱🔥',
      '被这个毛孩子萌化了，发你续火花🔥',
      '太可爱了吧！！给你看看🐾🔥'
    ]
  },
  {
    id: 'food',
    name: '美食探店',
    icon: '🍜',
    keywords: ['美食', '探店', '做饭', '食谱', '吃播', '火锅', '烧烤', '奶茶', '甜品', '小吃', '宵夜', '下饭', '好吃', '干饭', '料理', '餐厅'],
    captions: [
      '半夜放毒！看起来也太好吃了🍜🔥',
      '这个美食看着好香，发你续火花🔥',
      '下次有机会去吃这个！先续个火花🔥'
    ]
  },
  {
    id: 'music',
    name: '音乐舞蹈',
    icon: '🎵',
    keywords: ['音乐', '翻唱', '唱歌', '歌单', 'bgm', '吉他', '钢琴', '说唱', 'rap', '舞蹈', '跳舞', '街舞', '爵士', 'live', '演唱会', '神仙翻唱', '好听'],
    captions: [
      '这首好好听！分享给你顺便续火花🎵🔥',
      '循环了好几遍，发你听听🎧🔥',
      '今日份宝藏音乐送达🎵🔥'
    ]
  },
  {
    id: 'movie',
    name: '影视解说',
    icon: '🎬',
    keywords: ['电影', '电视剧', '影视', '解说', '片段', '影评', '好剧', '悬疑', '科幻', '高能', '台词', '综艺', '名台词', '票房'],
    captions: [
      '这个片段挺有意思的，发你看看🎬🔥',
      '刷到一部看着不错的片子，顺手续火花🔥',
      '分享个好玩的影视片段🎬🔥'
    ]
  },
  {
    id: 'tech',
    name: '科技数码',
    icon: '💻',
    keywords: ['科技', '数码', 'ai', '人工智能', '手机', '电脑', '软件', '编程', '效率', '神器', '黑科技', '科普', '知识', '涨知识', '冷知识', '硬件'],
    captions: [
      '这个挺涨知识的，分享给你💻🔥',
      '刷到一个有意思的黑科技/冷知识，续火花🔥',
      '感觉你会喜欢这个内容，发你看看🔥'
    ]
  },
  {
    id: 'travel',
    name: '风景旅行',
    icon: '🌄',
    keywords: ['旅行', '旅游', '风景', '摄影', '日落', '晚霞', '海边', '自驾', '露营', '治愈', 'vlog', '打卡', '雪山', '城市'],
    captions: [
      '这风景也太治愈了吧，发你看看🌄🔥',
      '想出去玩了！顺便续个火花✨🔥',
      '今日份治愈画面送达🌅🔥'
    ]
  },
  {
    id: 'life',
    name: '生活精选',
    icon: '🌟',
    keywords: ['日常', '生活', '穿搭', '运动', '健身', '情感', '文案', '语录', '自律', '分享', '记录'],
    captions: [
      '刷到个不错的视频分享给你🌟🔥',
      '今日份续火花视频送达🔥',
      '看看这个，顺便来续个火花啦🔥'
    ]
  }
];

function classifyVideo(video) {
  const text = `${video.title || ''} ${(video.tags || []).join(' ')}`.toLowerCase();
  let bestId = 'life';
  let bestScore = 0;

  for (const cat of INTEREST_CATEGORIES) {
    if (cat.id === 'life') continue;
    let score = 0;
    for (const kw of cat.keywords) {
      if (text.includes(kw.toLowerCase())) {
        score += kw.length >= 2 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = cat.id;
    }
  }

  return bestId;
}

function analyzeVideos(rawVideos = []) {
  const counts = {};
  for (const cat of INTEREST_CATEGORIES) counts[cat.id] = 0;

  const classified = rawVideos.map((v) => {
    const categoryId = v.categoryId || classifyVideo(v);
    counts[categoryId] = (counts[categoryId] || 0) + 1;
    return {
      ...v,
      categoryId
    };
  });

  const total = Math.max(1, classified.length);
  const distribution = INTEREST_CATEGORIES.map((cat) => ({
    id: cat.id,
    name: cat.name,
    icon: cat.icon,
    count: counts[cat.id] || 0,
    percent: Math.round(((counts[cat.id] || 0) / total) * 100)
  }))
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    videos: classified,
    distribution,
    analyzedAt: new Date().toISOString()
  };
}

function getCategoryMeta(categoryId) {
  return INTEREST_CATEGORIES.find((c) => c.id === categoryId) || INTEREST_CATEGORIES[INTEREST_CATEGORIES.length - 1];
}

function pickCaption(categoryId) {
  const cat = getCategoryMeta(categoryId);
  const list = cat.captions || ['刷到个不错的视频分享给你🔥'];
  return list[Math.floor(Math.random() * list.length)];
}

module.exports = {
  INTEREST_CATEGORIES,
  classifyVideo,
  analyzeVideos,
  getCategoryMeta,
  pickCaption
};
