(function () {
  'use strict';

  const HOME = 'https://m.123yuzhaiwu.com';
  const categoryFilter = {key: 'category', label: '分类', type: 'select', default: '11', dynamic: true, values: []};
  let categoryCache = null;

  function text(node) {
    return node ? Park.html.text(node).replace(/\s+/g, ' ').trim() : '';
  }

  function cleanTitle(value) {
    return String(value || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[\u0370-\u03ff\u0400-\u04ff\u1e00-\u1eff].*$/, '')
      .replace(/[\u2000-\u206f\u2460-\u24ff].*$/, '')
      .trim();
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,11}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  async function getDoc(source, url, options = {}) {
    const res = source.http.ensureOk(await source.http.get(url, {timeout: 20000, ...options}));
    const doc = Park.html.parse(res.body);
    doc.__raw = res.body;
    return doc;
  }

  async function categories(source) {
    if (categoryCache && Date.now() - categoryCache.time < 600000) return categoryCache.values;
    const doc = await getDoc(source, HOME + '/');
    const values = [];
    const seen = new Set();
    for (const anchor of doc.querySelectorAll('a[href^="/wapsort/"]')) {
      const match = String(anchor.getAttribute('href') || '').match(/^\/wapsort\/(\d+)_1\.html/);
      const label = text(anchor);
      if (!match || !label || seen.has(match[1])) continue;
      seen.add(match[1]);
      values.push({value: match[1], label});
    }
    if (!values.length) throw Park.error('PARSE', '分类列表解析失败');
    categoryCache = {time: Date.now(), values};
    return values;
  }

  function toItem(id, title, author, category) {
    return {
      id,
      title,
      subtitle: author,
      authors: author ? [author] : [],
      category,
      tags: [],
      uploaded: '',
      cover: '',
      language: 'zh',
      mediaKind: 'novel',
    };
  }

  function resultItems(doc) {
    const items = [];
    const seen = new Set();
    for (const row of doc.querySelectorAll('.common-bookele')) {
      const anchor = row.querySelector('a.articlename[href^="/novel/"]') ||
        row.querySelector('h3 a[href^="/novel/"]') || row.querySelector('a[href^="/novel/"]');
      if (!anchor) continue;
      const match = String(anchor.getAttribute('href') || '').match(/^\/novel\/(\d+)\.html/);
      if (!match || seen.has(match[1])) continue;
      seen.add(match[1]);
      const title = cleanTitle(text(anchor));
      if (!title) continue;
      const author = text(row.querySelector('p strong'));
      const category = text(row.querySelector('p.lastupdate')).replace(/^栏目[:：]\s*/, '');
      items.push(toItem(match[1], title, author, category));
    }
    return items;
  }

  async function topFeed(source) {
    const doc = await getDoc(source, HOME + '/');
    const block = doc.querySelector('.visit-top .ct') || doc.querySelector('.visit-top');
    const items = [];
    const seen = new Set();
    if (block) {
      for (const anchor of block.querySelectorAll('a[href^="/novel/"]')) {
        const match = String(anchor.getAttribute('href') || '').match(/^\/novel\/(\d+)\.html/);
        if (!match || seen.has(match[1])) continue;
        seen.add(match[1]);
        const title = cleanTitle(text(anchor));
        if (title) items.push(toItem(match[1], title, '', ''));
      }
    }
    if (!items.length) throw Park.error('PARSE', '榜单解析失败');
    return {items, page: 1, hasNext: false};
  }

  async function categoryFeed(source, req, category) {
    const allowed = await categories(source);
    if (!allowed.some(option => option.value === category)) throw Park.error('CONFIG', '筛选参数无效');
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const doc = await getDoc(source, HOME + '/wapsort/' + category + '_' + page + '.html');
    const items = resultItems(doc).map(item => ({...item, category: allowed.find(option => option.value === category)?.label || ''}));
    return {items, page, hasNext: [...doc.querySelectorAll('a[href]')].some(a => text(a) === '下一页')};
  }

  Park.register({
    i18n: {
      'zh-Hant': {
        '御宅屋': '御宅屋',
        '中文成人网络小说，支持排行榜、分类、搜索与正文阅读': '中文成人網路小說，支援排行榜、分類、搜尋與正文閱讀',
      },
      en: {
        '御宅屋': 'Yuzhaiwu',
        '中文成人网络小说，支持排行榜、分类、搜索与正文阅读': 'Chinese adult web novels with rankings, categories, search and reading',
      },
    },
    key: 'yzw',
    name: '御宅屋',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#8B3A4A',
    homepage: HOME,
    domains: ['123yuzhaiwu.com'],
    description: '中文成人网络小说，支持排行榜、分类、搜索与正文阅读',
    network: {mode: 'native', vpnHint: true},
    linkPatterns: ['123yuzhaiwu\\.com/novel/(\\d+)\\.html', '123yuzhaiwu\\.com/novel/\\d+/(\\d+)\\.html'],
    idPattern: '^[1-9]\\d{0,11}$',
    defaultFeed: 'top',
    feeds: [
      {key: 'top', label: '今日热榜'},
      {key: 'category', label: '分类', options: [categoryFilter]},
    ],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      return await categories(this);
    },

    async feed(key, req) {
      if (key === 'top') return topFeed(this);
      if (key === 'category') return categoryFeed(this, req, String(req.options?.category || '11'));
      throw Park.error('CONFIG', '未知列表');
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const res = await this.http.post(HOME + '/s.php', {
        form: {type: 'articlename', s: keyword},
        timeout: 20000,
      });
      const doc = Park.html.parse(this.http.ensureOk(res).body);
      const page = Math.max(1, Math.floor(Number(req.page) || 1));
      const all = resultItems(doc);
      const start = (page - 1) * 100;
      const items = all.slice(start, start + 100);
      return {items, page, hasNext: start + items.length < all.length};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/novel/' + id + '.html';
      const doc = await getDoc(this, url);
      const title = cleanTitle(text(doc.querySelector('title')).split('_')[0]) || cleanTitle(text(doc.querySelector('h1')));
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const author = text(doc.querySelector('.article_info_td h2'));
      const category = text(doc.querySelector('.article_info_td a[href^="/wapsort/"]'));
      const description = String(doc.querySelector('meta[name="description"]')?.getAttribute('content') || '').replace(/\s+/g, ' ').trim();
      const uploaded = text(doc.querySelector('time'));
      const catalog = await getDoc(this, HOME + '/novel/list/' + id + '/1.html');
      const chapters = [];
      const seen = new Set();
      for (const anchor of catalog.querySelectorAll('a[href^="/novel/' + id + '/"]')) {
        const match = String(anchor.getAttribute('href') || '').match(new RegExp('^/novel/' + id + '/(\\d+)\\.html$'));
        if (!match || seen.has(match[1])) continue;
        seen.add(match[1]);
        const chapterTitle = cleanTitle(anchor.getAttribute('title')) || cleanTitle(text(anchor));
        if (chapterTitle) chapters.push({id: match[1], title: chapterTitle});
      }
      return {
        id,
        title,
        subtitle: author,
        cover: '',
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [author] : [],
        category,
        tags: [],
        description,
        uploaded,
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = String(chapterId == null ? '' : chapterId).trim();
      if (!/^[1-9]\d{0,11}$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      const doc = await getDoc(this, HOME + '/novel/' + id + '/' + cid + '.html');
      const rawTitle = text(doc.querySelector('title'));
      const title = cleanTitle(rawTitle.split('_')[0]);
      const root = doc.querySelector('#nr1');
      if (!root) {
        if (/不存在|未找到|错误/.test(rawTitle + String(doc.__raw || ''))) throw Park.error('NOT_FOUND', '章节不存在');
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
