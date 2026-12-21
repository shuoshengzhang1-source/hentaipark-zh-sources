(function () {
  'use strict';
  const HOME = 'https://www.dexiaoshuo.com';

  const CATEGORY = {key: 'category', label: '分类', type: 'select', default: '', dynamic: true, values: []};
  const CATEGORIES = [
    {value: '1', label: '玄幻小说'}, {value: '2', label: '修真小说'}, {value: '3', label: '都市小说'},
    {value: '4', label: '历史小说'}, {value: '5', label: '网游小说'}, {value: '6', label: '科幻小说'},
    {value: '7', label: '其他小说'},
  ];

  function throttleError(body) {
    const m = String(body || '').match(/搜索间隔[^0-9]{0,10}(\d+)[^0-9]{0,3}秒/);
    if (m) throw Park.error('BLOCKED', '搜索过于频繁，请等待 {seconds} 秒后再试', {params: {seconds: Number(m[1])}});
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,9}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  function meta(doc, selector) {
    const node = doc.querySelector(selector);
    return node ? String(node.getAttribute('content') || '') : '';
  }

  function cleanTitle(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function rowItem(row) {
    const cells = [...row.children].filter(n => /^(TD|TH)$/i.test(n.nodeName));
    if (cells.length < 3) return null;
    let link = null;
    for (const cell of cells) {
      const a = cell.querySelector('a[href*="/book/"]');
      if (a) { link = a; break; }
    }
    if (!link) return null;
    const m = String(link.getAttribute('href') || '').match(/\/book\/(\d+)\//);
    if (!m) return null;
    const latest = [...row.querySelectorAll('a[href*="/book/"]')].find(a => a !== link);
    return {
      id: m[1],
      title: cleanTitle(Park.html.text(link)) || String(link.getAttribute('title') || ''),
      subtitle: '',
      authors: cells[3] && cells[3].textContent ? [cleanTitle(cells[3].textContent)].filter(Boolean) : [],
      category: cells[0] ? cleanTitle(cells[0].textContent) : '',
      tags: [],
      uploaded: cells[4] ? cleanTitle(cells[4].textContent) : '',
      cover: '',
      language: 'zh',
      mediaKind: 'novel',
      latestChapter: latest ? cleanTitle(Park.html.text(latest)) : '',
    };
  }

  function rowsOf(doc) {
    const items = [], seen = new Set();
    for (const row of doc.querySelectorAll('table tr')) {
      if (row.querySelector('th')) continue;
      const item = rowItem(row);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      delete item.latestChapter;
      items.push(item);
    }
    return items;
  }

  async function getPage(source, url) {
    return Park.html.parse(await source.http.text(url));
  }

  async function listFeed(source, category, page) {
    if (!CATEGORIES.some(c => c.value === category)) throw Park.error('CONFIG', '筛选参数无效');
    const doc = await getPage(source, HOME + '/fenlei/' + category + '/' + page + '.html');
    const items = rowsOf(doc);
    let hasNext = false;
    for (const a of doc.querySelectorAll('a[href]')) {
      if (Park.html.text(a).indexOf('下一页') >= 0 && String(a.getAttribute('href') || '').indexOf('/fenlei/' + category + '/' + (page + 1) + '.html') >= 0) hasNext = true;
    }
    if (!items.length && page > 1) throw Park.error('NOT_FOUND', '列表页不存在');
    return {items, page, hasNext};
  }

  async function latestFeed(source) {
    const doc = await getPage(source, HOME + '/');
    const items = [], seen = new Set();
    for (const panel of doc.querySelectorAll('.panel')) {
      const head = panel.querySelector('.panel-heading');
      if (!head || Park.html.text(head).indexOf('最近更新') < 0) continue;
      for (const item of rowsOf(panel)) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
      }
    }
    if (!items.length) throw Park.error('PARSE', '更新列表解析失败');
    return {items, page: 1, hasNext: false};
  }

  async function rankFeed(source) {
    const doc = await getPage(source, HOME + '/top/');
    const sections = [];
    for (const panel of doc.querySelectorAll('.panel')) {
      const head = panel.querySelector('.panel-heading');
      if (!head) continue;
      const title = cleanTitle(Park.html.text(head));
      const items = [];
      const seen = new Set();
      for (const a of panel.querySelectorAll('ul.list-top a.list-group-item[href], .list-group a[href]')) {
        const m = String(a.getAttribute('href') || '').match(/^\/book\/(\d+)\/$/);
        if (!m || seen.has(m[1])) continue;
        seen.add(m[1]);
        const author = Park.html.text(a.querySelector('small')).replace(/^\/\s*/, '');
        const clone = a.cloneNode(true);
        for (const extra of clone.querySelectorAll('small')) extra.remove();
        items.push({
          id: m[1],
          title: cleanTitle(Park.html.text(clone)) || String(a.getAttribute('title') || ''),
          subtitle: '',
          authors: author ? [author] : [],
          category: '',
          tags: [],
          uploaded: '',
          cover: '',
          language: 'zh',
          mediaKind: 'novel',
        });
      }
      if (title && items.length) sections.push({title, items});
    }
    if (!sections.length) throw Park.error('PARSE', '排行榜解析失败');
    return {sections, hasNext: false};
  }

  function chapterLinks(doc, id) {
    const out = [];
    const seen = new Set();
    for (const a of doc.querySelectorAll('dl.panel-chapterlist dd a[href], .panel-chapterlist a[href]')) {
      const m = String(a.getAttribute('href') || '').match(new RegExp('^(?:https?://(?:www\\.)?dexiaoshuo\\.com)?/book/' + id + '/(\\d+)\\.html$'));
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      out.push({id: m[1], title: cleanTitle(Park.html.text(a))});
    }
    return out;
  }

  function nextCatalog(doc, id) {
    for (const a of doc.querySelectorAll('a[href]')) {
      const text = Park.html.text(a);
      if (text.indexOf('查看更多章节') < 0 && text.indexOf('下一页') < 0) continue;
      const m = String(a.getAttribute('href') || '').match(new RegExp('^(?:https?://(?:www\\.)?dexiaoshuo\\.com)?/book/' + id + '/index_(\\d+)\\.html$'));
      if (m) return HOME + '/book/' + id + '/index_' + m[1] + '.html';
    }
    return '';
  }

  async function allChapters(source, id, firstDoc) {
    const chapters = [];
    const seen = new Set();
    const add = (list) => {
      let added = 0;
      for (const c of list) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        chapters.push(c);
        added++;
      }
      return added;
    };
    let doc = firstDoc;
    add(chapterLinks(doc, id));
    let url = nextCatalog(doc, id);
    const visited = new Set();
    for (let i = 0; i < 12 && url; i++) {
      if (visited.has(url)) break;
      visited.add(url);
      doc = await getPage(source, url);
      const added = add(chapterLinks(doc, id));
      if (!added) break;
      url = nextCatalog(doc, id);
    }
    return chapters;
  }

  function decodeBody(doc) {
    const scripts = [...doc.querySelectorAll('script')].map(n => n.textContent || '');
    const parts = [];
    for (const script of scripts) {
      const re = /qsbs\.bb\(\s*(['"])([A-Za-z0-9+/=\s]+)\1\s*\)/g;
      let m;
      while ((m = re.exec(script))) {
        let text = m[2].replace(/\s+/g, '');
        const raw = atob(text);
        const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
        let decoded = '';
        let i = 0;
        while (i < bytes.length) {
          const c = bytes[i++];
          let cp;
          if (c < 0x80) cp = c;
          else if (c >= 0xc0 && c < 0xe0) cp = ((c & 0x1f) << 6) | (bytes[i++] & 0x3f);
          else if (c >= 0xe0 && c < 0xf0) cp = ((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
          else if (c >= 0xf0 && c < 0xf8) cp = ((c & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
          else continue;
          if (cp > 0xffff) {
            cp -= 0x10000;
            decoded += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
          } else decoded += String.fromCharCode(cp);
        }
        parts.push(decoded);
      }
    }
    return parts.join('');
  }

  function paragraphsOf(html) {
    const holder = Park.html.parse('<div id="dj-holder">' + html + '</div>');
    const root = holder.querySelector('#dj-holder');
    if (!root) return [];
    for (const bad of root.querySelectorAll('script,style,iframe')) bad.remove();
    return Park.html.paragraphs(root)
      .map(p => p.replace(/[\u00a0\u3000]/g, ' ').trim())
      .filter(Boolean);
  }

  function dedupe(paragraphs) {
    const out = [];
    let prev = '';
    for (const p of paragraphs) {
      if (p === prev) continue;
      out.push(p);
      prev = p;
    }
    return out;
  }

  Park.register({
    i18n: {
      'zh-Hant': {'得间小说网': '得間小說網', '中文网络小说（含成人向作品），支持榜单、分类、站内搜索与正文阅读': '中文網路小說（含成人向作品），支援榜單、分類、站內搜尋與正文閱讀'},
      en: {'得间小说网': 'Dejian Novels', '中文网络小说（含成人向作品），支持榜单、分类、站内搜索与正文阅读': 'Chinese web novels (including adult works) with rankings, categories, search and text reading'},
    },
    key: 'dejian',
    name: '得间小说网',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#7A4B2A',
    homepage: HOME,
    domains: ['dexiaoshuo.com'],
    description: '中文网络小说（含成人向作品），支持榜单、分类、站内搜索与正文阅读',
    network: {mode: 'auto', vpnHint: true},
    linkPatterns: ['dexiaoshuo\\.com/book/(\\d+)/?$', 'dexiaoshuo\\.com/book/(\\d+)/\\d+\\.html'],
    idPattern: '^[1-9]\\d{0,9}$',
    defaultFeed: 'top',
    feeds: [
      {key: 'top', label: '排行榜'},
      {key: 'latest', label: '最近更新'},
      {key: 'category', label: '分类', options: [CATEGORY]},
    ],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      return [{value: '', label: '全部'}, ...CATEGORIES];
    },

    async feed(key, req) {
      if (key === 'top') return rankFeed(this);
      if (key === 'latest') return latestFeed(this);
      if (key === 'category') {
        const category = String(req.options?.category || '');
        if (!category) return latestFeed(this);
        return listFeed(this, category, Math.max(1, Math.floor(Number(req.page) || 1)));
      }
      throw Park.error('CONFIG', '未知列表');
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const res = await this.http.post(HOME + '/search.html', {form: {s: keyword}, timeout: 20000});
      throttleError(res.body);
      const doc = Park.html.parse(res.body);
      return {items: rowsOf(doc), page: 1, hasNext: false};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/book/' + id + '/';
      const doc = await getPage(this, url);
      const title = meta(doc, 'meta[property="og:novel:book_name"]') || meta(doc, 'meta[property="og:title"]') || cleanTitle(Park.html.text(doc.querySelector('h1')));
      if (!title) throw Park.error('NOT_FOUND', '小说不存在');
      const author = meta(doc, 'meta[property="og:novel:author"]');
      const category = meta(doc, 'meta[property="og:novel:category"]');
      const cover = meta(doc, 'meta[property="og:image"]');
      const chapters = await allChapters(this, id, doc);
      return {
        id,
        title: cleanTitle(title),
        subtitle: '',
        cover: cover ? new URL(cover, HOME).href : '',
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [cleanTitle(author)] : [],
        category: cleanTitle(category),
        tags: [],
        uploaded: meta(doc, 'meta[property="og:novel:update_time"]'),
        description: '',
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = String(chapterId == null ? '' : chapterId).trim();
      if (!/^\d+$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      const paragraphs = [];
      let title = '';
      let url = HOME + '/book/' + id + '/' + cid + '.html';
      const visited = new Set();
      for (let i = 0; i < 40; i++) {
        if (visited.has(url)) break;
        visited.add(url);
        const doc = await getPage(this, url);
        if (!title) {
          const head = doc.querySelector('h1.readTitle, h1');
          if (head) title = cleanTitle(Park.html.text(head));
        }
        const html = decodeBody(doc);
        if (!html) {
          if (!doc.querySelector('h1.readTitle')) throw Park.error('NOT_FOUND', '章节不存在');
          throw Park.error('PARSE', '章节正文为空');
        }
        paragraphs.push(...paragraphsOf(html));
        let next = '';
        for (const a of doc.querySelectorAll('a[href]')) {
          if (Park.html.text(a).indexOf('下一页') < 0) continue;
          const m = String(a.getAttribute('href') || '').match(new RegExp('^(?:https?://(?:www\\.)?dexiaoshuo\\.com)?/book/' + id + '/' + cid + '(_\\d+)?\\.html$'));
          if (m) next = HOME + '/book/' + id + '/' + cid + (m[1] || '') + '.html';
        }
        if (!next) break;
        url = next;
      }
      const clean = dedupe(paragraphs.filter(Boolean));
      if (!clean.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs: clean};
    },
  });
})();
