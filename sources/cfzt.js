(function () {
  'use strict';
  const HOME = 'https://cfzt.net';

  // 站点正文用 AES-CBC 加密，密钥与 IV 写在章节页的 data 属性里；运行时没有 CBC 接口，内联一份最小实现。
  const AES = (() => {
    function gfMul(a, b) {
      let p = 0;
      for (let i = 0; i < 8; i++) {
        if (b & 1) p ^= a;
        const hi = a & 0x80;
        a = (a << 1) & 0xff;
        if (hi) a ^= 0x1b;
        b >>= 1;
      }
      return p & 0xff;
    }
    const inv = new Uint8Array(256);
    for (let x = 1; x < 256; x++)
      for (let y = 1; y < 256; y++)
        if (gfMul(x, y) === 1) { inv[x] = y; break; }
    const rotl8 = (x, n) => ((x << n) | (x >> (8 - n))) & 0xff;
    const sbox = new Uint8Array(256), invSbox = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      let v = inv[i];
      v ^= rotl8(v, 1) ^ rotl8(v, 2) ^ rotl8(v, 3) ^ rotl8(v, 4) ^ 0x63;
      sbox[i] = v; invSbox[v] = i;
    }
    function expand(key) {
      const w = new Uint8Array(176);
      w.set(key);
      let rcon = 1;
      for (let i = 16; i < 176; i += 4) {
        let t0 = w[i - 4], t1 = w[i - 3], t2 = w[i - 2], t3 = w[i - 1];
        if (i % 16 === 0) {
          const tmp = t0; t0 = t1; t1 = t2; t2 = t3; t3 = tmp;
          t0 = sbox[t0]; t1 = sbox[t1]; t2 = sbox[t2]; t3 = sbox[t3];
          t0 ^= rcon; rcon = gfMul(rcon, 2);
        }
        w[i] = w[i - 16] ^ t0; w[i + 1] = w[i - 15] ^ t1;
        w[i + 2] = w[i - 14] ^ t2; w[i + 3] = w[i - 13] ^ t3;
      }
      return w;
    }
    const SHIFT = [[0, 5, 10, 15, 4, 9, 14, 3, 8, 13, 2, 7, 12, 1, 6, 11],
      [0, 13, 10, 7, 4, 1, 14, 11, 8, 5, 2, 15, 12, 9, 6, 3]];
    function applyShift(s, order) {
      const t = Uint8Array.from(s);
      for (let i = 0; i < 16; i++) s[i] = t[order[i]];
    }
    function invMix(s) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4, a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        s[i] = gfMul(a0, 14) ^ gfMul(a1, 11) ^ gfMul(a2, 13) ^ gfMul(a3, 9);
        s[i + 1] = gfMul(a0, 9) ^ gfMul(a1, 14) ^ gfMul(a2, 11) ^ gfMul(a3, 13);
        s[i + 2] = gfMul(a0, 13) ^ gfMul(a1, 9) ^ gfMul(a2, 14) ^ gfMul(a3, 11);
        s[i + 3] = gfMul(a0, 11) ^ gfMul(a1, 13) ^ gfMul(a2, 9) ^ gfMul(a3, 14);
      }
    }
    function decryptBlock(block, w) {
      const s = Uint8Array.from(block);
      for (let i = 0; i < 16; i++) s[i] ^= w[160 + i];
      for (let r = 9; r >= 1; r--) {
        applyShift(s, SHIFT[1]);
        for (let i = 0; i < 16; i++) s[i] = invSbox[s[i]];
        for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i];
        invMix(s);
      }
      applyShift(s, SHIFT[1]);
      for (let i = 0; i < 16; i++) s[i] = invSbox[s[i]];
      for (let i = 0; i < 16; i++) s[i] ^= w[i];
      return s;
    }
    function cbc(bytes, key, iv, padding) {
      if (key.length !== 16 && key.length !== 24 && key.length !== 32) throw new Error('AES 密钥长度无效');
      if (iv.length !== 16) throw new Error('AES IV 长度无效');
      const w = expand(key), prev = Uint8Array.from(iv), out = [];
      for (let off = 0; off < bytes.length; off += 16) {
        if (off + 16 > bytes.length) throw new Error('AES 密文长度无效');
        const block = bytes.subarray(off, off + 16);
        const dec = decryptBlock(block, w);
        for (let i = 0; i < 16; i++) out.push(dec[i] ^ prev[i]);
        prev.set(block);
      }
      if (padding === 'pkcs7') {
        const p = out[out.length - 1];
        if (!(p >= 1 && p <= 16)) throw new Error('AES 填充无效');
        out.splice(out.length - p, p);
      } else if (padding === 'zero') {
        while (out.length && out[out.length - 1] === 0) out.pop();
      }
      return Uint8Array.from(out);
    }
    function utf8(bytes) {
      let out = '', i = 0;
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
          out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        } else out += String.fromCharCode(cp);
      }
      return out;
    }
    return {cbc, utf8};
  })();

  function b64bytes(text) {
    const raw = atob(String(text || '').replace(/\s+/g, ''));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  const CATEGORY = {key: 'category', label: '分类', type: 'select', default: '1', dynamic: true, values: []};
  let directory;
  let rankCache;

  function throttleError(body) {
    const m = String(body || '').match(/搜索间隔[^0-9]{0,10}(\d+)[^0-9]{0,3}秒/);
    if (m) throw Park.error('BLOCKED', '搜索过于频繁，请等待 {seconds} 秒后再试', {params: {seconds: Number(m[1])}});
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,9}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  async function categories(source) {
    if (directory && Date.now() - directory.time < 120000) return directory.values;
    const doc = await page(source, HOME + '/sort/');
    const map = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      const m = String(a.getAttribute('href') || '').match(/^\/sort\/(\d+)\/1\/$/);
      if (!m) continue;
      const label = Park.html.text(a);
      if (!label || label.length > 32 || map.has(m[1])) continue;
      map.set(m[1], label);
    }
    if (!map.size) throw Park.error('PARSE', '分类目录解析失败');
    directory = {time: Date.now(), values: [...map].map(([value, label]) => ({value, label}))};
    return directory.values;
  }

  async function page(source, url) {
    return Park.html.parse(await source.http.text(url));
  }

  function relativeDate(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function rowItem(row) {
    const link = row.querySelector('h3 a[href]') || row.querySelector('a[href^="/book/"]');
    if (!link) return null;
    const m = String(link.getAttribute('href') || '').match(/^\/book\/(\d+)\/$/);
    if (!m) return null;
    const authorNode = row.querySelector('.ft a[href^="/author/"]');
    const meta = [...row.querySelectorAll('.ft > span')].map(n => Park.html.text(n)).filter(Boolean);
    const category = Park.html.text(row.querySelector('.ft span.tag')) || meta[0] || '';
    const date = [...row.querySelectorAll('.ft span.fr')].map(n => Park.html.text(n))[0] || '';
    return {
      id: m[1],
      title: Park.html.text(link),
      subtitle: Park.html.text(row.querySelector('p.intro')),
      authors: authorNode ? [Park.html.text(authorNode)].filter(Boolean) : [],
      category,
      tags: [],
      uploaded: relativeDate(date),
      cover: '',
      language: 'zh',
      mediaKind: 'novel',
    };
  }

  async function categoryFeed(source, req, categoryId) {
    const values = await categories(source);
    const option = values.find(v => v.value === categoryId);
    if (!option) throw Park.error('CONFIG', '筛选参数无效');
    const pageNo = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = HOME + '/sort/' + categoryId + '/' + pageNo + '/';
    const doc = await page(source, url);
    const items = [...doc.querySelectorAll('.app-row')].map(rowItem).filter(Boolean);
    let hasNext = false;
    for (const a of doc.querySelectorAll('.app-pager a[href], .pagelink a[href]')) {
      if (String(a.getAttribute('href') || '') === '/sort/' + categoryId + '/' + (pageNo + 1) + '/') hasNext = true;
    }
    if (!items.length && !hasNext) {
      if (pageNo === 1) return {items: [], page: 1, hasNext: false};
      throw Park.error('NOT_FOUND', '列表页不存在');
    }
    return {items, page: pageNo, hasNext};
  }

  async function rank(source, key) {
    if (!rankCache || Date.now() - rankCache.time > 120000) {
      const doc = await page(source, HOME + '/');
      const panels = {};
      for (const panel of doc.querySelectorAll('.app-panel')) {
        const name = panel.getAttribute('data-panel');
        if (!name) continue;
        const items = [];
        for (const li of panel.querySelectorAll('li')) {
          const link = li.querySelector('.tx b a[href], h3 a[href], a[href^="/book/"]');
          if (!link) continue;
          const m = String(link.getAttribute('href') || '').match(/^\/book\/(\d+)\/$/);
          if (!m) continue;
          const meta = Park.html.text(li.querySelector('.tx span')).split('·').map(s => s.trim()).filter(Boolean);
          items.push({
            id: m[1],
            title: Park.html.text(link),
            subtitle: '',
            authors: meta[0] ? [meta[0]] : [],
            category: meta[1] || '',
            tags: [],
            uploaded: '',
            cover: '',
            language: 'zh',
            mediaKind: 'novel',
          });
        }
        if (items.length) panels[name] = items;
      }
      if (!Object.keys(panels).length) throw Park.error('PARSE', '排行榜解析失败');
      rankCache = {time: Date.now(), panels};
    }
    const items = rankCache.panels[key] || [];
    return {items, page: 1, hasNext: false};
  }

  function chapterNumber(title) {
    const m = String(title || '').match(/第\s*([0-9零一二三四五六七八九十百千万两]+)\s*[章回节]/);
    if (!m) return NaN;
    const cn = {零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9};
    const units = {十: 10, 百: 100, 千: 1000, 万: 10000};
    const text = m[1];
    if (/^\d+$/.test(text)) return Number(text);
    let total = 0, section = 0, digit = 0;
    for (const ch of text) {
      if (ch in cn) digit = cn[ch];
      else if (ch in units) {
        section += (digit || 1) * units[ch];
        if (units[ch] >= 10000) { total += section; section = 0; }
        digit = 0;
      }
    }
    return total + section + digit;
  }

  function chapterList(doc, id) {
    const seen = new Map();
    for (const li of doc.querySelectorAll('#ul_all_chapters li, ul.ul_all_chapters li')) {
      const a = li.querySelector('a[href]');
      if (!a) continue;
      const m = String(a.getAttribute('href') || '').match(new RegExp('^/read/' + id + '/(\\d+)\\.html$'));
      if (!m || seen.has(m[1])) continue;
      seen.set(m[1], {id: m[1], title: Park.html.text(a), number: chapterNumber(Park.html.text(a))});
    }
    if (!seen.size) return [];
    const chapters = [...seen.values()];
    const numbered = chapters.filter(c => Number.isFinite(c.number));
    if (numbered.length === chapters.length) chapters.sort((a, b) => a.number - b.number || Number(a.id) - Number(b.id));
    else chapters.sort((a, b) => Number(a.id) - Number(b.id));
    return chapters.map(c => ({id: c.id, title: c.title}));
  }

  function decryptContent(doc) {
    const node = doc.querySelector('#booktxthtml');
    if (!node) return null;
    const enc = node.getAttribute('data-enc');
    const key = node.getAttribute('data-key') || '';
    const iv = node.getAttribute('data-iv') || '';
    const keyBytes = Uint8Array.from(key.split('').map(c => c.charCodeAt(0)));
    if (enc) {
      const plain = AES.utf8(AES.cbc(b64bytes(enc), keyBytes, b64bytes(iv), 'pkcs7'));
      return plain;
    }
    return node.innerHTML;
  }

  function paragraphsOf(html) {
    const holder = Park.html.parse('<div id="cfzt-holder">' + html + '</div>');
    const root = holder.querySelector('#cfzt-holder');
    for (const bad of root.querySelectorAll('script,style,iframe')) bad.remove();
    const out = Park.html.paragraphs(root).map(p => p.replace(/\u00a0/g, ' ').trim()).filter(p => p.length > 0);
    return out;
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
      'zh-Hant': {'冲锋小说网': '衝鋒小說網', '中文成人网络小说，支持分类浏览、站内搜索与正文阅读': '中文成人網路小說，支援分類瀏覽、站內搜尋與正文閱讀'},
      en: {'冲锋小说网': 'Chongfeng Novels', '中文成人网络小说，支持分类浏览、站内搜索与正文阅读': 'Chinese adult web novels with category browsing, site search and text reading'},
    },
    key: 'cfzt',
    name: '冲锋小说网',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#B4232C',
    homepage: HOME,
    domains: ['cfzt.net'],
    description: '中文成人网络小说，支持分类浏览、站内搜索与正文阅读',
    network: {mode: 'auto', vpnHint: true},
    linkPatterns: ['cfzt\\.net/book/(\\d+)/?', 'cfzt\\.net/read/(\\d+)/\\d+\\.html'],
    idPattern: '^[1-9]\\d{0,9}$',
    defaultFeed: 'up',
    feeds: [
      {key: 'up', label: '飙升榜'},
      {key: 'new', label: '新书榜'},
      {key: 'full', label: '完本精选'},
      {key: 'category', label: '分类', options: [CATEGORY]},
    ],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      return await categories(this);
    },

    async feed(key, req) {
      if (key === 'category') return categoryFeed(this, req, String(req.options?.category || '1'));
      if (key === 'up' || key === 'new' || key === 'full') return rank(this, key);
      throw Park.error('CONFIG', '未知列表');
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      const res = await this.http.post(HOME + '/search/', {
        form: {searchkey: keyword, searchtype: 'all'},
        timeout: 20000,
      });
      throttleError(res.body);
      const doc = Park.html.parse(res.body);
      const items = [];
      const seen = new Set();
      for (const li of doc.querySelectorAll('li.searchresult, .searchresult')) {
        let link = null;
        for (const a of li.querySelectorAll('a[href^="/book/"]')) {
          if (a.querySelector('h3')) { link = a; break; }
        }
        if (!link) link = li.querySelector('a[href^="/book/"]');
        if (!link) continue;
        const m = String(link.getAttribute('href') || '').match(/^\/book\/(\d+)\/$/);
        if (!m || seen.has(m[1])) continue;
        seen.add(m[1]);
        const infoNode = li.querySelector('div > p:not(.searchresult_p)') || li.querySelectorAll('p')[0];
        let author = '';
        if (infoNode) {
          const clone = infoNode.cloneNode(true);
          for (const extra of clone.querySelectorAll('span.s_gray')) extra.remove();
          author = Park.html.text(clone);
        }
        items.push({
          id: m[1],
          title: Park.html.text(link),
          subtitle: Park.html.text(li.querySelector('.searchresult_p')),
          authors: author ? [author] : [],
          category: '',
          tags: [],
          uploaded: '',
          cover: '',
          language: 'zh',
          mediaKind: 'novel',
        });
      }
      return {items, page: 1, hasNext: false};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/book/' + id + '/';
      const doc = await page(this, url);
      const titleNode = doc.querySelector('h1');
      const title = Park.html.text(titleNode);
      if (!title) throw Park.error('NOT_FOUND', '小说不存在');
      const authorNode = doc.querySelector('a[href^="/author/"]');
      const introNode = doc.querySelector('#appIntro, .app-intro');
      const kw = [...doc.querySelectorAll('.app-kw a')].map(a => Park.html.text(a)).filter(Boolean);
      const coverNode = doc.querySelector('img.pic');
      const coverSrc = coverNode ? String(coverNode.getAttribute('src') || '') : '';
      const chapters = chapterList(doc, id);
      return {
        id,
        title,
        subtitle: '',
        cover: coverSrc ? new URL(coverSrc, HOME).href : '',
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: authorNode ? [Park.html.text(authorNode)].filter(Boolean) : [],
        category: kw[0] || '',
        tags: kw.length ? [{namespace: 'tag', label: '标签', tags: [...new Set(kw)].map(name => ({name, keyword: name}))}] : [],
        description: introNode ? Park.html.text(introNode) : '',
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = String(chapterId == null ? '' : chapterId).trim();
      if (!/^\d+$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      let url = HOME + '/read/' + id + '/' + cid + '.html';
      const paragraphs = [];
      let title = '';
      const seen = new Set();
      for (let i = 0; i < 30; i++) {
        if (seen.has(url)) break;
        seen.add(url);
        const doc = await page(this, url);
        title ||= Park.html.text(doc.querySelector('h1.rd-title, h1'));
        const html = decryptContent(doc);
        if (html == null) throw Park.error('PARSE', '章节正文缺失');
        const part = paragraphsOf(html);
        if (!part.length) throw Park.error('PARSE', '章节正文为空');
        paragraphs.push(...part);
        let next = '';
        for (const a of doc.querySelectorAll('a[href]')) {
          if (Park.html.text(a) !== '下一页') continue;
          const m = String(a.getAttribute('href') || '').match(new RegExp('^/read/' + id + '/' + cid + '(_\\d+)?\\.html$'));
          if (m) next = HOME + '/read/' + id + '/' + cid + m[1] + '.html';
        }
        if (!next) break;
        url = next;
      }
      if (!paragraphs.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs: dedupe(paragraphs)};
    },
  });
})();
