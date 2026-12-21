# 第三阶段新增插件：真实端到端测试报告

- 测试时间：2026-12-21（Asia/Shanghai）
- 官方宿主：`https://github.com/twobirdsfly/Hentai-Park`，测试时提交 `25b6ab2`
- 运行环境：Windows，Node.js v24.14.1
- 调用方式：`loadSource('<source>.js')` → `call('feed' | 'filterOptions' | 'search' | 'detail' | 'textChapter', ...)`
- 网络：直连目标站点，无缓存、无预置 HTML、无模拟响应
- 原始输出：[tests/stage3-test-log-2026-12-21.txt](tests/stage3-test-log-2026-12-21.txt)

所有数字、章节 ID、段落数和错误码均来自当次真实响应。测试未使用登录态，未绕过验证码或付费墙。

## 1. 汇总

| key | feed / 分类 | 搜索 | 详情 | 正文 |
| --- | --- | --- | --- | --- |
| `abid` | `all` 91 条；22 个分类 | “公开课” 1 条，首条 ID `公开课` | 10 章；描述 183 字符 | 第 1 章 55 段 / 3254 字符 |
| `yzw` | 热榜 10 条；8 个分类；分类页 20 条且有下一页 | “总裁”当前页 100 条，`hasNext=true` | `114974` 74 章 | 第 1 章 36 段 / 2030 字符 |
| `lulushu18` | 书库第 1、2 页各 60 条；8 个分类 + 全部；都市页 31 条 | “总裁” 52 条，`hasNext=false` | `52_52550` 8 章；`52_52771` 187 章 | `52_52550/0` 11 段 / 2031 字符 |
| `haitangwx` | 排行榜 20 条；完本 20 条且 `hasNext=true`；16 类；分类页 20 条且 `hasNext=true` | “总裁”当前页 100 条，`hasNext=true` | `83217` 31 章；`106998` 97 章 | `83217/21209020` 72 段 / 2644 字符 |
| `siyuetian` | 首页推荐 47 条 | “重生” 10 条，`hasNext=false` | `3668890` 323 章 | 第 1 章 64 段 / 2912 字符 |
| `jjwxc` | 排行榜 9 条 | “重生” 29 条，`hasNext=true` | `2921413` 18 章 | 第 1 章 57 段 / 3316 字符 |

## 2. 分站点结果

### 2.1 `abid`（ABid 官能文学）

- `manifest`：`key=abid`、`name=ABid 官能文学`、`version=1.0.0`、`type=novel`、`defaultFeed=all`
- `feed('all')`：91 条，`hasNext=false`；首条为 `公开课`
- `filterOptions`：返回“全部” + 22 个分类，共 23 项
- `search({keyword:'公开课'})`：1 条，ID `公开课`
- `detail('公开课')`：标题、作者“佚名”、分类“官能情爱”、标签 2 个、描述 183 字符、10 章；首章 ID `1`，末章 ID `10`
- `textChapter('公开课','1')`：标题“第1章 第三排”，55 段，3254 字符
- 错误路径：`detail('not-a-real-book-xyz')` → `NOT_FOUND`

说明：公开索引共 92 条，其中 0 章的 `test_copy` 占位记录被脚本过滤，因此榜单为 91 条。

### 2.2 `yzw`（御宅屋）

- `manifest`：`key=yzw`、`version=1.0.0`、`defaultFeed=top`
- `feed('top')`：10 条，`hasNext=false`
- 分类：8 个（耽美、言情、腹黑、高辣、百合、高干、种田、其他）
- `feed('category', {page:1, options:{category:'11'}})`：20 条，`hasNext=true`；分类“高辣”
- `search({keyword:'总裁'})`：当前页 100 条，`hasNext=true`。站点原响应约 2246 条；脚本每页 100 条。
- `detail('114974')`：74 章；首章 `33524614`，末章 `64591712`
- `textChapter('114974','33524614')`：36 段，2030 字符
- 错误路径：非法作品 ID → `NOT_FOUND`；不存在章节 → `NOT_FOUND`（章节不存在）

### 2.3 `lulushu18`（露露书）

- `manifest`：`key=lulushu18`、`version=1.0.0`、`defaultFeed=shuku`
- `feed('shuku')`：第 1 页 60 条、`hasNext=true`；第 2 页 60 条、`hasNext=true`
- 分类：8 个分类 + “全部”
- `feed('shuku', {page:1, options:{category:'dushi'}})`：31 条，`hasNext=true`
- `search({keyword:'总裁'})`：52 条，`hasNext=false`
- `detail('52_52550')`：8 章，章节按 `0…7` 升序；首章 `0`，末章 `7`
- `detail('52_52771')`：187 章，按 `0…186` 升序
- `textChapter('52_52550','0')`：11 段，2031 字符
- 错误路径：非法作品 ID → `NOT_FOUND`；不存在章节 → `NOT_FOUND`

说明：站点页面同时有“最新章节”和“章节列表”两个区块，且顺序与正文顺序相反。脚本按章节数字 ID 升序排序，避免乱序。

### 2.4 `haitangwx`（海棠搜书，第三方索引站）

- `manifest`：`key=haitangwx`、`version=1.0.0`、`defaultFeed=top`
- `feed('top')`：20 条，`hasNext=false`
- `feed('full', {page:1})`：20 条，`hasNext=true`
- 分类：16 个（校园言情、都市言情、古代言情、罗曼史、耽美、百合、同人、奇幻玄幻、网游竞技、科幻异能、恐怖灵异、惊悚推理、武侠仙侠、历史军事、穿越重生、综合其它）
- `feed('category', {page:1, options:{category:'6'}})`：20 条，`hasNext=true`，分类“百合”
- `search({keyword:'总裁'})`：当前页 100 条，`hasNext=true`
- `detail('83217')`：31 章，首章 `21209020`，末章 `21522102`
- `detail('106998')`：97 章（跨 3 个目录页），首章 `27147359`，末章 `27147455`
- `textChapter('83217','21209020')`：72 段，2644 字符
- 错误路径：非法作品 ID → `NOT_FOUND`；不存在章节 → `NOT_FOUND`

说明：页面为 GBK。宿主网络层返回原始字节（base64），插件用内联 GBK 查找表解码后再用 `Park.html` 解析。搜索词同样先编码为 GBK 再提交。

### 2.5 `siyuetian`（四月天小说网）

- `manifest`：`key=siyuetian`、`version=1.0.0`、`defaultFeed=recommend`
- `feed('recommend')`：47 条，`hasNext=false`
- `search({keyword:'重生'})`：10 条，`hasNext=false`
- `detail('3668890')`：标题、作者“糖果果啊”、分类“都市言情”、描述 353 字符、323 章；首章 `50250885`，末章 `50766848`
- `textChapter('3668890','50250885')`：64 段，2912 字符
- 错误路径：非法作品 ID → `NOT_FOUND`；不存在章节 → `NOT_FOUND`

说明：这是综合原创平台，按 B 级收录；测试只验证了无需登录即可读取的公开章节。站点的付费章节不在本次测试范围，插件不绕过站点限制。

### 2.6 `jjwxc`（晋江文学城）

- `manifest`：`key=jjwxc`、`version=1.0.0`、`defaultFeed=recommend`
- `feed('recommend')`：9 条，`hasNext=false`（来自可静态解析的排行榜页）
- `search({keyword:'重生'})`：29 条，`hasNext=true`
- `detail('2921413')`：标题“余情可待[重生]”、作者“闵然”、描述 369 字符、18 章；首章 `1`，末章 `18`
- `textChapter('2921413','1')`：57 段，3316 字符
- 错误路径：非法作品 ID → `NOT_FOUND`；不存在章节 → `NOT_FOUND`

说明：首页推荐区由脚本动态生成，不能静态解析，因此 `recommend` 使用排行榜页。页面编码为 GBK/GB18030，与 `haitangwx` 一样使用内联查找表。遇到 VIP/购买/登录提示时脚本返回 `UNSUPPORTED`，不尝试绕过。

## 3. 复现方式

在官方仓库临时克隆中执行：

```bash
cd tools/source-runner
npm ci
node check-abid.mjs
node check-yzw.mjs
node check-lulushu18.mjs
node check-haitangwx.mjs
node check-siyuetian.mjs
node check-jjwxc.mjs
```

测试脚本会从 `<官方仓库>/assets/sources/` 加载同名插件，因此需先把本仓库的 6 个新脚本复制到该目录。当前测试使用的检查脚本与原始输出保存在本仓库 `tests/` 目录的日志中；日志为最终一次完整运行的原始输出。
