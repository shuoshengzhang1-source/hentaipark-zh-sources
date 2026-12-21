(function () {
  'use strict';
  const HOME = 'https://www.1314match.net';

  // 正文由 CryptoJS AES-CBC（ZeroPadding）在浏览器内解密，密钥固定、IV 随章节变化；
  // 运行时没有 CBC 接口，这里内联一份最小 AES 实现。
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

  function unescapeJs(text) {
    return String(text).replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (all, seq) => {
      const c = seq[0];
      if (c === 'u' || c === 'x') return String.fromCharCode(parseInt(seq.slice(1), 16));
      if (c === 'n') return '\n';
      if (c === 'r') return '\r';
      if (c === 't') return '\t';
      if (c === 'b') return '\b';
      if (c === 'f') return '\f';
      if (c === '0') return '\0';
      return seq;
    });
  }

  const CATEGORY = {key: 'category', label: '分类', type: 'select', default: '', dynamic: true, values: []};
  let directory;

  function throttleError(body) {
    const m = String(body || '').match(/搜索间隔[^0-9]{0,10}(\d+)[^0-9]{0,3}秒/);
    if (m) throw Park.error('BLOCKED', '搜索过于频繁，请等待 {seconds} 秒后再试', {params: {seconds: Number(m[1])}});
  }

  function idValue(value) {
    const id = String(value == null ? '' : value).trim();
    if (!/^[1-9]\d{0,9}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    return id;
  }

  async function getPage(source, url, opts) {
    return Park.html.parse(await source.http.text(url, opts));
  }

  async function categories(source) {
    if (directory && Date.now() - directory.time < 120000) return directory.values;
    const doc = await getPage(source, HOME + '/lei/all/1/');
    const map = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      const m = String(a.getAttribute('href') || '').match(/^(?:https?:\/\/(?:www\.)?1314match\.net)?\/lei\/([a-z0-9]+)\/1\/$/);
      if (!m || m[1] === 'all') continue;
      const label = Park.html.text(a);
      if (!label || label.length > 32 || map.has(m[1])) continue;
      map.set(m[1], label);
    }
    if (!map.size) throw Park.error('PARSE', '分类目录解析失败');
    directory = {time: Date.now(), values: [...map].map(([value, label]) => ({value, label}))};
    return directory.values;
  }

  function idOf(href) {
    const m = String(href || '').match(/^https?:\/\/(?:www\.)?1314match\.net\/\d+\/(\d+)\/$/);
    return m ? m[1] : '';
  }

  function cardItem(card) {
    const link = card.querySelector('h4 a[href], a.cover[href]');
    if (!link) return null;
    const id = idOf(link.getAttribute('href'));
    if (!id) return null;
    const labels = [...card.querySelectorAll('.status span')].map(n => Park.html.text(n)).filter(Boolean);
    const img = card.querySelector('img');
    return {
      id,
      title: Park.html.text(card.querySelector('h4 a')) || (img ? img.getAttribute('alt') || '' : ''),
      subtitle: Park.html.text(card.querySelector('.intro')),
      authors: Park.html.text(card.querySelector('.author')) ? [Park.html.text(card.querySelector('.author'))] : [],
      category: labels[0] || '',
      tags: [],
      uploaded: '',
      cover: img ? String(img.getAttribute('src') || img.getAttribute('data-src') || '') : '',
      language: 'zh',
      mediaKind: 'novel',
    };
  }

  function listOf(doc) {
    const items = [], seen = new Set();
    for (const card of doc.querySelectorAll('.book-coverlist')) {
      const item = cardItem(card);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
    return items;
  }

  async function listFeed(source, url) {
    const doc = await getPage(source, url);
    return {items: listOf(doc), page: 1, hasNext: false};
  }

  function rankItems(panel) {
    const items = listOf(panel);
    const seen = new Set(items.map(i => i.id));
    for (const li of panel.querySelectorAll('ul.list-group li')) {
      const a = li.querySelector('.name a[href], a[href]');
      if (!a) continue;
      const id = idOf(a.getAttribute('href'));
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const label = Park.html.text(li.querySelector('.name')) || '';
      const m = label.match(/^\[([^\]]+)\]/);
      items.push({
        id,
        title: Park.html.text(a) || String(a.getAttribute('title') || ''),
        subtitle: '',
        authors: Park.html.text(li.querySelector('.author')) ? [Park.html.text(li.querySelector('.author'))] : [],
        category: m ? m[1] : '',
        tags: [],
        uploaded: '',
        cover: '',
        language: 'zh',
        mediaKind: 'novel',
      });
    }
    return items;
  }

  async function rankFeed(source) {
    const doc = await getPage(source, HOME + '/top/');
    const sections = [];
    for (const panel of doc.querySelectorAll('.panel')) {
      const head = panel.querySelector('.panel-heading');
      if (!head) continue;
      const clone = head.cloneNode(true);
      for (const a of clone.querySelectorAll('a')) a.remove();
      const title = Park.html.text(clone);
      const items = rankItems(panel);
      if (title && items.length) sections.push({title, items});
    }
    if (!sections.length) throw Park.error('PARSE', '排行榜解析失败');
    return {sections, hasNext: false};
  }

  function findCatalogUrl(doc, id) {
    for (const a of doc.querySelectorAll('a[href]')) {
      const m = String(a.getAttribute('href') || '').match(new RegExp('^(?:https?://(?:www\\.)?1314match\\.net)?/du_' + id + '/(\\d+)/$'));
      if (m) return HOME + '/du_' + id + '/' + m[1] + '/';
    }
    return '';
  }

  function catalogChapters(doc, id) {
    const seen = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      const m = String(a.getAttribute('href') || '').match(new RegExp('^(?:https?://(?:www\\.)?1314match\\.net)?/txt/' + id + '/(\\d+)\\.html$'));
      if (!m || seen.has(m[1])) continue;
      seen.set(m[1], {id: m[1], title: Park.html.text(a)});
    }
    return [...seen.values()];
  }

  function metaContent(doc, selector) {
    const node = doc.querySelector(selector);
    return node ? String(node.getAttribute('content') || '') : '';
  }

  async function allChapters(source, id) {
    let url = HOME + '/du_' + id + '/1/';
    const chapters = [];
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      if (seen.has(url)) break;
      seen.add(url);
      const doc = await getPage(source, url);
      const part = catalogChapters(doc, id);
      for (const c of part) if (!chapters.some(x => x.id === c.id)) chapters.push(c);
      let next = '';
      for (const a of doc.querySelectorAll('a[href]')) {
        if (Park.html.text(a).indexOf('下一页') < 0) continue;
        const h = String(a.getAttribute('href') || '');
        const m = h.match(new RegExp('^(?:https?://(?:www\\.)?1314match\\.net)?/du_' + id + '/(\\d+)/$'));
        if (m && !seen.has(HOME + '/du_' + id + '/' + m[1] + '/')) next = HOME + '/du_' + id + '/' + m[1] + '/';
      }
      if (!next) break;
      url = next;
    }
    return chapters;
  }

  function chapterBody(doc) {
    const scripts = [...doc.querySelectorAll('script')].map(n => n.textContent || '');
    for (const script of scripts) {
      const m = script.match(/\$\(['"]#booktxthtml['"]\)\.html\(x\((['"])([\s\S]*?)\1\s*,\s*(['"])([^'"]*)\3\s*,\s*(['"])([^'"]*)\5\s*\)\)/);
      if (!m) continue;
      const key = Uint8Array.from(m[4].split('').map(c => c.charCodeAt(0)));
      const iv = b64bytes(unescapeJs(m[6]));
      const plain = AES.utf8(AES.cbc(b64bytes(unescapeJs(m[2])), key, iv, 'zero'));
      return plain;
    }
    const node = doc.querySelector('#booktxthtml');
    if (!node) return '';
    const text = Park.html.text(node);
    if (/更多内容加载中|章节内容加载失败/.test(text)) throw Park.error('PARSE', '章节正文加载失败');
    return node.innerHTML;
  }

  function paragraphsOf(html) {
    const holder = Park.html.parse('<div id="dd-holder">' + html + '</div>');
    const root = holder.querySelector('#dd-holder');
    for (const bad of root.querySelectorAll('script,style,iframe')) bad.remove();
    const out = [];
    const raw = String(html || '').split(/\n+/);
    if (!/[<>]/.test(String(html || '').trim())) {
      for (const line of raw) {
        const t = line.replace(/\u00a0/g, ' ').trim();
        if (t) out.push(t);
      }
      return out;
    }
    for (const p of Park.html.paragraphs(root)) {
      const t = p.replace(/\u00a0/g, ' ').trim();
      if (t) out.push(t);
    }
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
      'zh-Hant': {'豆豆小说网': '豆豆小說網', '中文成人网络小说，支持分类、榜单、站内搜索与正文阅读': '中文成人網路小說，支援分類、榜單、站內搜尋與正文閱讀'},
      en: {'豆豆小说网': 'Doudou Novels', '中文成人网络小说，支持分类、榜单、站内搜索与正文阅读': 'Chinese adult web novels with categories, rankings, search and text reading'},
    },
    key: 'doudou',
    name: '豆豆小说网',
    version: '1.0.0',
    minAppVersion: '0.9.2',
    type: 'novel',
    category: 'novel',
    language: 'zh',
    color: '#2E7D6B',
    homepage: HOME,
    domains: ['1314match.net'],
    description: '中文成人网络小说，支持分类、榜单、站内搜索与正文阅读',
    network: {mode: 'auto', vpnHint: true},
    linkPatterns: ['1314match\\.net/(?:\\d+)/(\\d+)/?$', '1314match\\.net/txt/(\\d+)/\\d+\\.html'],
    idPattern: '^[1-9]\\d{0,9}$',
    defaultFeed: 'top',
    feeds: [
      {key: 'top', label: '排行榜'},
      {key: 'latest', label: '最新上架'},
      {key: 'full', label: '全本推荐'},
      {key: 'category', label: '分类', options: [CATEGORY]},
    ],

    async filterOptions(request) {
      if (request.filter !== 'category') throw Park.error('CONFIG', '筛选参数无效');
      return [{value: '', label: '全部'}, ...await categories(this)];
    },

    async feed(key, req) {
      if (key === 'top') return rankFeed(this);
      if (key === 'latest') return listFeed(this, HOME + '/lei/all/1/');
      if (key === 'full') return listFeed(this, HOME + '/full/all/1/');
      if (key === 'category') {
        const slug = String(req.options?.category || '');
        if (!slug) return listFeed(this, HOME + '/lei/all/1/');
        const values = await categories(this);
        if (!values.some(v => v.value === slug)) throw Park.error('CONFIG', '筛选参数无效');
        return listFeed(this, HOME + '/lei/' + slug + '/1/');
      }
      throw Park.error('CONFIG', '未知列表');
    },

    async search(req) {
      const keyword = String(req.keyword || '').trim();
      if (!keyword) return {items: [], page: 1, hasNext: false};
      if (keyword.length < 2) throw Park.error('CONFIG', '搜索词至少需要 2 个字');
      const res = await this.http.post(HOME + '/search', {form: {searchkey: keyword}, timeout: 20000});
      throttleError(res.body);
      const doc = Park.html.parse(res.body);
      return {items: listOf(doc), page: 1, hasNext: false};
    },

    async detail(value) {
      const id = idValue(value);
      const url = HOME + '/1/' + id + '/';
      const doc = await getPage(this, url);
      const title = metaContent(doc, 'meta[property="og:novel:book_name"]') || Park.html.text(doc.querySelector('h1'));
      if (!title) throw Park.error('NOT_FOUND', '小说不存在');
      const author = metaContent(doc, 'meta[property="og:novel:author"]');
      const category = metaContent(doc, 'meta[property="og:novel:category"]');
      const description = metaContent(doc, 'meta[property="og:description"]') || metaContent(doc, 'meta[name="description"]');
      const cover = metaContent(doc, 'meta[property="og:image"]');
      const chapters = await allChapters(this, id);
      const updated = metaContent(doc, 'meta[property="og:novel:update_time"]');
      return {
        id,
        title,
        subtitle: '',
        cover,
        url,
        language: 'zh',
        mediaKind: 'novel',
        authors: author ? [author] : [],
        category,
        tags: [],
        uploaded: updated,
        description,
        chapters: chapters.length ? chapters : null,
      };
    },

    async textChapter(value, chapterId) {
      const id = idValue(value);
      const cid = String(chapterId == null ? '' : chapterId).trim();
      if (!/^\d+$/.test(cid)) throw Park.error('NOT_FOUND', '章节编号无效');
      let html = '';
      const paragraphs = [];
      let title = '';
      let total = 1;
      for (let page = 1; page <= total && page <= 30; page++) {
        const suffix = page === 1 ? '' : '_' + page;
        const url = HOME + '/txt/' + id + '/' + cid + suffix + '.html';
        const doc = await getPage(this, url);
        const head = doc.querySelector('h1');
        if (page === 1) {
          if (head) {
            const clone = head.cloneNode(true);
            for (const small of clone.querySelectorAll('small,span')) small.remove();
            title = Park.html.text(clone);
            const m = Park.html.text(head).match(/第\s*(\d+)\s*\/\s*(\d+)\s*页/);
            if (m) total = Math.min(50, Math.max(1, Number(m[2])));
          }
        }
        html += chapterBody(doc) + '\n';
        if (total > 1) continue;
      }
      paragraphs.push(...paragraphsOf(html));
      const clean = dedupe(paragraphs.filter(p => p && p.length > 0));
      if (!clean.length) throw Park.error('PARSE', '章节正文为空');
      return {title, paragraphs: clean};
    },
  });
})();
