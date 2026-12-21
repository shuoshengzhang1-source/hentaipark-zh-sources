(function () {
  'use strict';

  const HOME = 'https://m.lulushu18.com';
  const categoryFilter = {key: 'category', label: '分类', type: 'select', default: '', dynamic: true, values: []};
  let categoryCache = null;

  function text(node) {
    return node ? Park.html.text(node).replace(/\s+/g, ' ').trim() : '';
  }

  function clean(value) {
    return String(value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^\d+_\d+$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  function chapterValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^\d+$/.test(id)) throw Park.error('NOT_FOUND', '章节编号无效');
    return id;
  }

  async function getDoc(source, url) {
    const res = source.http.ensureOk(await source.http.get(url, {timeout: 20000}));
    return Park.html.parse(res.body);
  }

  async function categories(source) {
    if (categoryCache && Date.now() - categoryCache.time < 600000) return categoryCache.values;
    const doc = await getDoc(source, HOME + '/shuku/');
    const values = [{value: '', label: '全部'}];
    const seen = new Set();
    for (const anchor of doc.querySelectorAll('.typelist a[href^="/"]')) {
      const href = String(anchor.getAttribute('href') || '');
      const label = text(anchor);
      if (!/^\/[a-z]+\/$/.test(href) || !label || seen.has(href)) continue;
      if (['/paihangbang/', '/shuku/'].includes(href)) continue;
      seen.add(href);
      values.push({value: href.replace(/^\/|\/$/g, ''), label});
    }
    if (values.length < 2) throw Park.error('PARSE', '分类列表解析失败');
    categoryCache = {time: Date.now(), values};
    return values;
  }

  function bookItems(doc) {
    const items = [];
    const seen = new Set();
    for (const row of doc.querySelectorAll('.book-li')) {
      const anchor = row.querySelector('.pt-name a[href]');
      if (!anchor) continue;
      const match = String(anchor.getAttribute('href') || '').match(/^\/(\d+_\d+)\/$/);
      if (!match || seen.has(match[1])) continue;
      const title = clean(anchor.getAttribute('title')) || text(anchor);
      if (!title) continue;
      seen.add(match[1]);
      const author = text(row.querySelector('.s712 a[href^="/writter/"]'));
      const categoryNode = [...row.querySelectorAll('.s712')].find(node => /^分类[:：]/.test(text(node)));
      const category = text(categoryNode).replace(/^分类[:：]\s*/, '');
      const coverNode = row.querySelector('.pt-cover img');
      const cover = coverNode ? String(coverNode.getAttribute('src') || '') : '';
      items.push({
        id: match[1],
        title,
        subtitle: author,
        authors: author ? [author] : [],
        category,
        tags: [],
        uploaded: '',
        cover: cover ? new URL(cover, HOME).href : '',
        language: 'zh',
        mediaKind: 'novel',
      });
    }
    return items;
  }

  Park.register({
    i18n: {
      'zh-Hant': {
        '露露书': '露露書',
        '中文成人网络小说书库，支持分类、搜索与长篇章节目录': '中文成人網路小說書庫，支援分類、搜尋與長篇章節目錄',
      },
      en: {
        '露露书': 'Lulushu',
        '中文成人网络小说书库，支持分类、搜索与长篇章节目录': 'Chinese adult web novels with categories, search and long chapter lists',
      },
    },
    key: 'lulushu18',
    name: '露露书',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#ED424B',
    homepage: HOME,
    domains: ['lulushu18.com'],
    description: '中文成人网络小说书库，支持分类、搜索与长篇章节目录',
    network: {mode: 'native', vpnHint: true},
    linkPatterns: ['lulushu18\\.com/(\\d+_\\d+)/', 'lulushu18\\.com/\\d+_\\d+/(\\d+)\\.html'],
    idPattern: '^\\d+_\\d+$',
    defaultFeed: 'shuku',
    feeds: [
      {key: 'shuku', label: '书库', options: [categoryFilter]},
    ],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      return await categories(this);
    },

    async feed(key, req) {
      if (key !== 'shuku') throw Park.error('CONFIG', '未知列表');
      const options = await categories(this);
      const category = String(req.options?.category || '').trim();
      if (category && !options.some(option => option.value === category)) throw Park.error('CONFIG', '筛选参数无效');
      const page = Math.max(1, Math.floor(Number(req.page) || 1));
      const base = category ? '/' + category + '/' : '/shuku/';
      const url = HOME + base + (page > 1 ? 'page_' + page + '.html' : '');
      const doc = await getDoc(this, url);
      const items = bookItems(doc);
      const nextMarker = 'page_' + (page + 1) + '.html';
      const hasNext = [...doc.querySelectorAll('a[href]')].some(a => String(a.getAttribute('href') || '').includes(nextMarker));
      return {items, page, hasNext};
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const res = await this.http.post(HOME + '/home/search', {
        form: {action: 'search', q: keyword},
        timeout: 20000,
      });
      const doc = Park.html.parse(this.http.ensureOk(res).body);
      const items = [];
      const seen = new Set();
      for (const anchor of doc.querySelectorAll('a[href][title]')) {
        const match = String(anchor.getAttribute('href') || '').match(/^\/(\d+_\d+)\/$/);
        if (!match || seen.has(match[1])) continue;
        const title = clean(anchor.getAttribute('title'));
        if (!title) continue;
        seen.add(match[1]);
        items.push({
          id: match[1], title, subtitle: '', authors: [], category: '', tags: [], uploaded: '',
          cover: '', language: 'zh', mediaKind: 'novel',
        });
      }
      return {items, page: 1, hasNext: false};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/' + id + '/';
      const doc = await getDoc(this, url);
      const title = clean(text(doc.querySelector('.pt-name a, .pt-name, h1')));
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const author = text(doc.querySelector('a[itemprop="author"] span, a[itemprop="author"]'));
      let category = '';
      let uploaded = '';
      for (const row of doc.querySelectorAll('.pt-info')) {
        const label = text(row);
        if (label.startsWith('分类：')) category = clean(text(row.querySelector('a')) || label.replace(/^分类：\s*/, ''));
        if (label.startsWith('更新：')) uploaded = label.replace(/^更新：\s*/, '');
      }
      const coverNode = doc.querySelector('img[itemprop="image"]');
      const coverSrc = coverNode ? String(coverNode.getAttribute('src') || '') : '';
      const chapterMap = new Map();
      const seen = new Set();
      for (const anchor of doc.querySelectorAll('#chapterlist a[href], .pt-dir a[href]')) {
        const match = String(anchor.getAttribute('href') || '').match(new RegExp('^/' + id + '/(\\d+)\\.html$'));
        if (!match || seen.has(match[1])) continue;
        seen.add(match[1]);
        const chapterTitle = clean(text(anchor));
        if (chapterTitle) chapterMap.set(Number(match[1]), {id: match[1], title: chapterTitle});
      }
      const chapters = [...chapterMap.entries()].sort((a, b) => a[0] - b[0]).map(entry => entry[1]);
      return {
        id,
        title,
        subtitle: author,
        cover: coverSrc ? new URL(coverSrc, HOME).href : '',
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [author] : [],
        category,
        tags: [],
        description: text(doc.querySelector('.intro, .book-excerpt')),
        uploaded,
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = chapterValue(chapterId);
      const doc = await getDoc(this, HOME + '/' + id + '/' + cid + '.html');
      const rawTitle = text(doc.querySelector('title'));
      const root = doc.querySelector('#BookText');
      if (!root) throw Park.error('NOT_FOUND', '章节不存在');
      for (const bad of root.querySelectorAll('script,style,iframe,ins')) bad.remove();
      let title = clean(rawTitle.split('_')[0]);
      const paragraphs = Park.html.paragraphs(root)
        .map(paragraph => paragraph.replace(/\u00a0/g, ' ').trim())
        .filter(Boolean);
      if (paragraphs.length && (/^第[一二三四五六七八九十百千万零〇\d]+章/.test(paragraphs[0]) || /^【/.test(paragraphs[0])) &&
          paragraphs[0].length <= 80) {
        title ||= paragraphs[0];
        paragraphs.shift();
      }
      if (!paragraphs.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs};
    },
  });
})();
