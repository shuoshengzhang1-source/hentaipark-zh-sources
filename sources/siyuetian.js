(function () {
  'use strict';

  const HOME = 'https://www.4yt.net';

  function text(node) {
    return node ? Park.html.text(node).replace(/\s+/g, ' ').trim() : '';
  }

  function clean(value) {
    return String(value || '').replace(/&#10;|&#xA;/gi, '\n').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,9}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  function chapterValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,11}$/.test(id)) throw Park.error('NOT_FOUND', '章节编号无效');
    return id;
  }

  async function getDoc(source, url) {
    const res = source.http.ensureOk(await source.http.get(url, {timeout: 20000}));
    const doc = Park.html.parse(res.body);
    doc.__raw = res.body;
    return doc;
  }

  function htmlToParagraphs(value) {
    if (!value) return '';
    const doc = Park.html.parse('<div id="siyuetian-summary">' + value + '</div>');
    const root = doc.querySelector('#siyuetian-summary');
    return Park.html.paragraphs(root).map(paragraph => paragraph.replace(/\u00a0/g, ' ').trim()).filter(Boolean).join('\n');
  }

  function itemsFromDoc(doc) {
    const items = [];
    const seen = new Set();
    for (const anchor of doc.querySelectorAll('a[href*="/book/"]')) {
      const match = String(anchor.getAttribute('href') || '').match(/(?:www\.)?4yt\.net\/book\/(\d+)\.html|^\/book\/(\d+)\.html/);
      const id = match ? (match[1] || match[2]) : '';
      const title = text(anchor);
      if (!id || !title || /查看详情|去阅读/.test(title) || seen.has(id)) continue;
      seen.add(id);
      items.push({
        id, title, subtitle: '', authors: [], category: '', tags: [], uploaded: '',
        cover: '', language: 'zh', mediaKind: 'novel',
      });
    }
    return items;
  }

  Park.register({
    i18n: {
      'zh-Hant': {
        '四月天小说网': '四月天小說網',
        '综合中文原创小说平台，支持站内搜索与公开章节阅读': '綜合中文原創小說平台，支援站內搜尋與公開章節閱讀',
      },
      en: {
        '四月天小说网': 'Siyuetian Novels',
        '综合中文原创小说平台，支持站内搜索与公开章节阅读': 'Chinese original fiction platform with site search and public chapter reading',
      },
    },
    key: 'siyuetian',
    name: '四月天小说网',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#F07C4A',
    homepage: HOME,
    domains: ['4yt.net'],
    description: '综合中文原创小说平台，支持站内搜索与公开章节阅读',
    network: {mode: 'native', vpnHint: true},
    linkPatterns: ['4yt\\.net/book/(\\d+)\\.html', '4yt\\.net/chapter/\\d+/(\\d+)\\.html'],
    idPattern: '^[1-9]\\d{0,9}$',
    defaultFeed: 'recommend',
    feeds: [{key: 'recommend', label: '首页推荐'}],

    async feed(key, req) {
      if (key !== 'recommend') throw Park.error('CONFIG', '未知列表');
      const doc = await getDoc(this, HOME + '/');
      return {items: itemsFromDoc(doc), page: 1, hasNext: false};
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const doc = await getDoc(this, HOME + '/all?keyword=' + encodeURIComponent(keyword));
      return {items: itemsFromDoc(doc), page: 1, hasNext: false};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/book/' + id + '.html';
      const doc = await getDoc(this, url);
      const ogTitle = String(doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '');
      const titleMatch = ogTitle.match(/《(.+?)》\s*(.+?)著/);
      const title = clean(titleMatch?.[1] || text(doc.querySelector('h1')) || text(doc.querySelector('title')).split('_')[0]);
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const author = clean(titleMatch?.[2] || '');
      const cover = String(doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '');
      const summary = htmlToParagraphs(String(doc.querySelector('meta[property="og:description"]')?.getAttribute('content') || ''));
      const categoryAnchors = [...doc.querySelectorAll('a[href*="/all/book/"]')].map(text).filter(Boolean);
      const chapters = [];
      const seen = new Set();
      for (const anchor of doc.querySelectorAll('a[href^="/chapter/' + id + '/"]')) {
        const match = String(anchor.getAttribute('href') || '').match(new RegExp('^/chapter/' + id + '/(\\d+)\\.html'));
        if (!match || seen.has(match[1])) continue;
        seen.add(match[1]);
        const attr = clean(anchor.getAttribute('title')).split('\n')[0].trim();
        const chapterTitle = attr || clean(text(anchor));
        if (chapterTitle) chapters.push({id: match[1], title: chapterTitle});
      }
      return {
        id,
        title,
        subtitle: author,
        cover,
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [author] : [],
        category: categoryAnchors[0] || '',
        tags: [],
        description: summary,
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = chapterValue(chapterId);
      const doc = await getDoc(this, HOME + '/chapter/' + id + '/' + cid + '.html');
      const title = clean(text(doc.querySelector('h1.title')) || text(doc.querySelector('title')).split('_').slice(-2, -1)[0]);
      const root = doc.querySelector('.content');
      if (!root) {
        if (/不存在|未找到|404|错误/.test(String(doc.__raw || ''))) throw Park.error('NOT_FOUND', '章节不存在');
        throw Park.error('PARSE', '章节正文缺失');
      }
      for (const bad of root.querySelectorAll('script,style,iframe,ins')) bad.remove();
      const paragraphs = Park.html.paragraphs(root)
        .map(paragraph => paragraph.replace(/\u00a0/g, ' ').trim())
        .filter(Boolean);
      if (!paragraphs.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs};
    },
  });
})();
