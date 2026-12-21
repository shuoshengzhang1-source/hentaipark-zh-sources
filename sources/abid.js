(function () {
  'use strict';

  const HOME = 'https://abid.bid';
  const CATALOG_URL = HOME + '/data/search.json';
  const categoryFilter = {key: 'category', label: '分类', type: 'select', default: '', dynamic: true, values: []};
  let catalogCache = null;

  function text(node) {
    return node ? Park.html.text(node).replace(/\s+/g, ' ').trim() : '';
  }

  function slugValue(raw) {
    let value = String(raw == null ? '' : raw).trim();
    try {
      value = decodeURIComponent(value);
    } catch (_) {}
    if (!value || /[\/\\?#\x00-\x1f]/.test(value)) {
      throw Park.error('NOT_FOUND', '作品编号无效');
    }
    return value;
  }

  function bookUrl(slug) {
    return HOME + '/book/' + encodeURIComponent(slug) + '/';
  }

  function readerUrl(slug) {
    return HOME + '/read/' + encodeURIComponent(slug) + '/';
  }

  async function getDoc(source, url) {
    const res = source.http.ensureOk(await source.http.get(url, {timeout: 20000}));
    return Park.html.parse(res.body);
  }

  async function getCatalog(source) {
    if (catalogCache && Date.now() - catalogCache.time < 120000) return catalogCache.entries;
    const res = source.http.ensureOk(await source.http.get(CATALOG_URL, {timeout: 20000}));
    let data;
    try {
      data = JSON.parse(res.body);
    } catch (_) {
      throw Park.error('PARSE', '书库索引解析失败');
    }
    if (!Array.isArray(data)) throw Park.error('PARSE', '书库索引格式无效');
    const entries = data.filter(entry => entry && entry.slug && entry.title && Number(entry.chapters_count) > 0);
    if (!entries.length) throw Park.error('PARSE', '书库索引为空');
    catalogCache = {time: Date.now(), entries};
    return entries;
  }

  function toItem(entry) {
    const tags = Array.isArray(entry.tags) ? entry.tags.map(tag => String(tag).trim()).filter(Boolean) : [];
    return {
      id: String(entry.slug),
      title: String(entry.title).trim(),
      subtitle: String(entry.author || '').trim(),
      authors: entry.author ? [String(entry.author).trim()] : [],
      category: String(entry.category || '').trim(),
      tags,
      uploaded: '',
      cover: entry.cover_image ? new URL(entry.cover_image, HOME).href : '',
      language: 'zh',
      mediaKind: 'novel',
    };
  }

  function chaptersFromBook(doc) {
    const chapters = [];
    const seen = new Set();
    for (const anchor of doc.querySelectorAll('.chapter-toc-item, a[href*="#chapter-"]')) {
      const href = String(anchor.getAttribute('href') || '');
      const match = href.match(/#chapter-(\d+)$/);
      if (!match || seen.has(match[1])) continue;
      seen.add(match[1]);
      const title = text(anchor.querySelector('.chapter-toc-title')) || text(anchor);
      if (!title) continue;
      chapters.push({id: match[1], title});
    }
    return chapters;
  }

  function metaValue(doc, label) {
    for (const row of doc.querySelectorAll('.meta-row')) {
      if (text(row.querySelector('.meta-label')) === label) {
        const values = [...row.querySelectorAll('span')].filter(node => !node.classList.contains('meta-label'));
        return text(values[0]);
      }
    }
    return '';
  }

  Park.register({
    i18n: {
      'zh-Hant': {
        'ABid 官能文学': 'ABid 官能文學',
        '简体中文成人情爱与官能小说，支持分类筛选、站内搜索和正文阅读': '簡體中文成人情愛與官能小說，支援分類篩選、站內搜尋與正文閱讀',
      },
      en: {
        'ABid 官能文学': 'ABid Adult Fiction',
        '简体中文成人情爱与官能小说，支持分类筛选、站内搜索和正文阅读': 'Simplified Chinese adult romance and sensual fiction with categories, search and reading',
      },
    },
    key: 'abid',
    name: 'ABid 官能文学',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#7A1624',
    homepage: HOME,
    domains: ['abid.bid'],
    description: '简体中文成人情爱与官能小说，支持分类筛选、站内搜索和正文阅读',
    network: {mode: 'native', vpnHint: true},
    linkPatterns: ['abid\\.bid/book/([^/?#]+)/?', 'abid\\.bid/read/([^/?#]+)/?'],
    idPattern: '^[^/\\\\?#]+$',
    defaultFeed: 'all',
    feeds: [
      {key: 'all', label: '全部作品', options: [categoryFilter]},
    ],
    searchFilters: [categoryFilter],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      const entries = await getCatalog(this);
      const categories = [...new Set(entries.map(entry => String(entry.category || '').trim()).filter(Boolean))];
      return [{value: '', label: '全部'}, ...categories.map(value => ({value, label: value}))];
    },

    async feed(key, req) {
      if (key !== 'all') throw Park.error('CONFIG', '未知列表');
      const entries = await getCatalog(this);
      const category = String(req.options?.category || '').trim();
      if (category && !entries.some(entry => entry.category === category)) {
        throw Park.error('CONFIG', '筛选参数无效');
      }
      const items = entries.filter(entry => !category || entry.category === category).map(toItem);
      return {items, page: 1, hasNext: false};
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim().toLowerCase();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const entries = await getCatalog(this);
      const matched = entries.filter(entry => {
        const haystack = [entry.title, entry.author, entry.category, entry.excerpt, ...(entry.tags || [])]
          .map(value => String(value || '').toLowerCase())
          .join('\n');
        return haystack.includes(keyword);
      });
      return {items: matched.map(toItem), page: 1, hasNext: false};
    },

    async detail(value) {
      const slug = slugValue(value);
      const url = bookUrl(slug);
      const doc = await getDoc(this, url);
      const title = text(doc.querySelector('.book-hero-title')) || text(doc.querySelector('h1'));
      if (!title) throw Park.error('NOT_FOUND', '作品不存在');
      const author = metaValue(doc, '作者');
      const category = metaValue(doc, '分类');
      const tags = [...doc.querySelectorAll('.tag-item')]
        .map(node => text(node).replace(/^#\s*/, ''))
        .filter(Boolean);
      const chapters = chaptersFromBook(doc);
      return {
        id: slug,
        title,
        subtitle: author,
        cover: '',
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [author] : [],
        category,
        tags: tags.length ? [{namespace: 'tag', label: '标签', tags: tags.map(name => ({name, keyword: name}))}] : [],
        description: text(doc.querySelector('.book-intro-content')),
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const slug = slugValue(value);
      const cid = String(chapterId == null ? '' : chapterId).trim();
      if (!/^\d+$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      const doc = await getDoc(this, readerUrl(slug));
      const section = doc.querySelector('#chapter-' + cid);
      if (!section) throw Park.error('NOT_FOUND', '章节不存在');
      const title = text(section.querySelector('.chapter-title')) ||
        String(section.getAttribute('data-chapter-title') || '').trim();
      const paragraphs = [...section.querySelectorAll('.reader-content p')]
        .map(node => text(node).replace(/\u00a0/g, ' '))
        .filter(Boolean);
      if (!paragraphs.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs};
    },
  });
})();
