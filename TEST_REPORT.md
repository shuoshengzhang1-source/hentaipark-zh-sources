# 真实端到端测试报告

- 测试时间：2026-12-21（UTC+8）
- 测试工具：`/workspace/hp_official/tools/source-runner/host.mjs`（官方仓库自带的 Node 宿主），Node v22.22.3
- 调用方式：`loadSource('<file>')` → `call('feed' | 'search' | 'detail' | 'textChapter' | 'filterOptions', ...)`
- 网络：沙箱直连目标站点，无代理、无缓存、无预置 HTML；表格里的数字全部是当次真实响应
- 说明：`host.mjs` 的 `call()` 会保留 `Park.error` 的 `code` 与 `message`；下面“错误路径”列出的错误码即应用会收到的错误码

## 1. 冲锋小说网（cfzt）

| 项目 | 操作 | 结果 |
| --- | --- | --- |
| manifest | `loadSource('cfzt.js')` | `cfzt` / `冲锋小说网` / `1.0.0`，`type: novel`，`defaultFeed: up` |
| 榜单 up | `feed('up')` | 10 条，`hasNext: false` |
| 榜单 new | `feed('new')` | 10 条，`hasNext: false` |
| 榜单 full | `feed('full')` | 10 条，`hasNext: false` |
| 分类筛选 | `filterOptions(category)` | 8 个分类：玄幻奇幻 / 武侠修真 / 都市言情 / 历史军事 / 游戏竞技 / 科幻灵异 / 其他类型 / 原创文学 |
| 分类第 1 页 | `feed('category',{page:1,options:{category:'3'}})` | 20 条，`hasNext: true` |
| 分类第 2 页 | `feed('category',{page:2,options:{category:'3'}})` | 20 条，内容与第 1 页不同（首条 id 115074） |
| 搜索 | `search({keyword:'为所欲为'})` | 27 条，首条 `115267`，作者 `无罪国度`，简介、分类均正确 |
| 搜索（宽词） | `search({keyword:'欲'})` | 100 条（站点单页上限） |
| 详情 | `detail('115267')` | 标题 `为所欲为（H）`，作者 `无罪国度`，15 章，简介 278 字，封面 URL |
| 目录顺序 | `detail.chapters` | `805566…805580` 升序，标题为“第1章…第15章” |
| 封面 | `probeImage` | `200 / image/jpeg / 22,403 bytes / ffd8ffe0` |
| 正文（单页章） | `textChapter('115267','805566')` | 45 段 / 1,843 字，首句“叶桑第一次遇见霍瑾廷的时候，她正在看人生中第一本小黄漫。” |
| 正文（多页章） | `textChapter('115267','805580')` | 2 页合并，31 段 / 1,254 字 |
| 正文（连续 6 章抽查） | 第 1–6 章 | 1,843 / 1,455 / 1,175 / 1,404 / 2,889 / 1,026 字，无空章、无跨章串页 |
| 非法 id | `detail('0')` / `detail('abc')` | `NOT_FOUND`（作品编号无效） |
| 不存在的 id | `detail('999999999')` | `NOT_FOUND`（内容不存在或已被删除） |
| 非法章节号 | `textChapter('115267','abc')` | `NOT_FOUND`（章节编号无效） |
| 非法分类 | `feed('category',{options:{category:'99'}})` | `CONFIG`（筛选参数无效） |
| 未知标签 | `feed('nope')` | `CONFIG`（未知列表） |
| 空关键词 | `search({keyword:'  '})` | 空列表，不发起请求 |
| 搜索冷却 | 连续两次 `search` | 第 2 次 `BLOCKED`（搜索过于频繁，请等待 30 秒后再试） |

正文解密方式：章节页 `#booktxthtml` 的 `data-enc`（Base64 密文）、`data-key`（16 字节 UTF-8 密钥）、`data-iv`（Base64 IV），AES-128-CBC / PKCS#7。第 3 章等分页中若某页没有 `data-enc`，按该页 DOM 文本处理。

## 2. 豆豆小说网（doudou）

| 项目 | 操作 | 结果 |
| --- | --- | --- |
| manifest | `loadSource('doudou.js')` | `doudou` / `豆豆小说网` / `1.0.0`，`defaultFeed: top` |
| 排行榜 | `feed('top')` | 9 个分区，每区 20 条（都市/言情/玄幻/仙侠/历史/网游/科幻灵异/女生/其它） |
| 最新上架 | `feed('latest')` | 18 条，`hasNext: false` |
| 全本推荐 | `feed('full')` | 18 条，`hasNext: false` |
| 分类筛选 | `filterOptions(category)` | 全部 + 9 个分类（dushi / yanqing / xuanhuan / xianxia / lishi / wangyou / kehuan / nvsheng / qita） |
| 分类列表 | `feed('category',{options:{category:'dushi'}})` | 18 条 |
| 搜索 | `search({keyword:'浮秽'})` | 2 条：`4489` 简体版、`1907` 繁体版（站点确实存在同名两版，ID 各自独立） |
| 搜索宽词 | `search({keyword:'总裁'})` | 100 条（站点单页上限） |
| 搜索 1 个字 | `search({keyword:'欲'})` | `CONFIG`（搜索词至少需要 2 个字） |
| 详情 | `detail('1907')` | 标题 `浮秽异闻（肉，繁体）`，作者 `九玖`，分类 `言情小说`，52 章，简介 211 字，更新时间 `2024-06-13 21:43:36` |
| 封面 | `probeImage` | `200 / image/jpeg / 6,334 bytes / ffd8ffe0` |
| 目录（跨页） | `detail.chapters` | 52 章，跨 `/du_1907/1/`（50 章）与 `/du_1907/2/`（2 章）合并，首章 `183217`，末章 `183463` |
| 正文（单页章） | `textChapter('1907','183217')` | 9 段 / 1,103 字 |
| 正文（2 页章） | `textChapter('1907','183463')` | 53 段 / 2,227 字，两页合并，末句完整收尾 |
| 正文（另一本书） | `textChapter('258301','1017208')` | 114 段 / 6,737 字 |
| 未知 id | `detail('999999999')` | `NOT_FOUND`（内容不存在或已被删除） |
| 非法章节号 | `textChapter('1907','abc')` | `NOT_FOUND` |
| 不存在章节 | `textChapter('1907','999999999')` | `NOT_FOUND` |
| 搜索冷却 | 连续两次 `search` | 第 2 次 `BLOCKED`（搜索过于频繁） |

正文解密方式：章节页 `<script>` 里的 `$('#booktxthtml').html(x(密文, "encryptedDatastr", IV))`，密文/IV 为 JS 字符串字面量（含 `\u002b`、`\/` 转义，先反转义再 Base64 解码），AES-128-CBC / ZeroPadding。同页还有一段 `#htmlContenthtml` 的同样结构，内容为 CSS 干扰，插件只取 `#booktxthtml`。

## 3. 得间小说网（dejian）

| 项目 | 操作 | 结果 |
| --- | --- | --- |
| manifest | `loadSource('dejian.js')` | `dejian` / `得间小说网` / `1.0.0`，`defaultFeed: top` |
| 排行榜 | `feed('top')` | 9 个分区，每区 9 条（总排行/月排行/总推荐/月推荐/收藏/本站推荐/字数/最近更新/最新小说） |
| 最近更新 | `feed('latest')` | 18 条 |
| 分类筛选 | `filterOptions(category)` | 全部 + 7 类（玄幻/修真/都市/历史/网游/科幻/其他） |
| 分类第 1 页 | `feed('category',{options:{category:'3'}})` | 30 条，`hasNext: true` |
| 分类分页 | 同上（站点 `/fenlei/3/2.html` 存在） | 分页标记由“下一页”链接判定 |
| 搜索 | `search({keyword:'渴他'})` | 2 条：`69443`（剧情向 1v1）、`69293`（原版），作者均为 `许酥酥` |
| 详情 | `detail('69293')` | 标题 `渴他`，作者 `许酥酥`，分类 `都市小说`，更新 `2026-09-20 12:14:37`，122 章 |
| 目录（跨 2 段） | `detail.chapters` | 详情页 100 章 + `index_1.html` 剩余 22 章，共 122 章，首章 `23219927`，末章 `25422237` |
| 正文（3 页章） | `textChapter('69293','23219927')` | 168 段 / 4,144 字，`_1`、`_2` 两页已合并 |
| 正文（尾章） | `textChapter('69293','25422237')` | 97 段 / 2,045 字 |
| 简介 | `detail.description` | 空字符串（站点没有简介，只有“xxx是由作者…所著”的推广文案，不作为简介返回） |
| 未知 id | `detail('999999999')` | `NOT_FOUND`（小说不存在） |
| 不存在章节 | `textChapter('69293','999999999')` | `NOT_FOUND`（章节不存在） |
| 搜索冷却 | 连续两次 `search` | 第 2 次 `BLOCKED`（搜索过于频繁，请等待 20 秒后再试） |

正文解码方式：页面内多个 `document.writeln(qsbs.bb('base64'))`，按 DOM 顺序取全部 `qsbs.bb()` 分块，逐块 Base64 → UTF-8 拼接成 HTML，再按 `<br>` 切段。

## 4. 未被采用的候选站点

同一天用同一台机器复测的结果，原因都写在表里；没有为了凑数量把不可用的站点硬写进仓库。

| 站点 | 实测 | 结论 |
| --- | --- | --- |
| `ibbs.pro` | `502` | 网关 502，无法访问 |
| `crxs.me` | `502` | 同上 |
| `alicesw.org` | `502` | 同上 |
| `www.uaa.com/novel` | `502` | 同上 |
| `xsbook.top` | `502` | 同上 |
| `833330.xyz` | DNS 解析失败（curl 000） | 域名无法解析 |
| `aahhss.com` | DNS 解析失败（curl 000） | 域名无法解析 |
| `sseegg.com` | 15 秒超时（curl 000） | 无法连接 |
| `aabook.cyou`（疯情书库） | 首页/搜索正常，正文由 `/_getcontent.php?id=…&v=<每次刷新变化的 token>` 加载，直接请求 302 回 `/m/`，无头浏览器也拿不到稳定 token | 正文拿不到，不能交付 |
| `9book.net`（第九中文网） | 首页/目录/正文可读（`ruw.wlqm('base64')`），但搜索 302 跳 `/login.html` | 需要登录才能搜索，按规则不做 |
| `6mxs.cc`（流氓小说网） | 首页 301 跳转，正文依赖站点 JS 处理，返回文本里混着大量推荐内容 | 无法可靠剥离正文 |
| `www.newsadfun.com`（废文镜像） | 会 301 到 `www.sosadshuwu.com`；搜索为 `/search/<关键词>`，详情/章节可读，但目录页 `/book/<id>/catalog/1.html` 的章节链接全部指向封面页、标题为“章节 01”，目录不可解析 | 章节列表拿不到，放弃 |
| `190g.com`（顶点小说网） | 公开免费小说站，正文明文，搜索要 CSRF `_token` | 非成人向站点，与项目目标不符，未纳入 |
| `51du` / `wfxs` | Cloudflare 403 | 被拦截 |
| `00ks` | 章节返回 `novel.ptv Permission denied` | 无权限 |

## 5. 复核方式

想自己复核，可在仓库根目录执行（需要先 `npm ci --prefix tools/source-runner`）：

```js
// check.mjs
import { loadSource } from './tools/source-runner/host.mjs';
const { manifest, call } = await loadSource('cfzt.js');
console.log(manifest.key, manifest.version);
console.log((await call('feed', 'up', { page: 1 })).items.length);
console.log((await call('detail', '115267')).chapters.length);
const ch = await call('textChapter', '115267', '805566');
console.log(ch.paragraphs.length, ch.paragraphs[0]);
```

搜索类接口有冷却（20～30 秒），连续调用第二遍会收到 `BLOCKED`，属于站点限制，不是脚本异常。
