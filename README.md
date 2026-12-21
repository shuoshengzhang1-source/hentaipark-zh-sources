# HentaiPark 中文小说站点扩展（第三方仓库）

为 HentaiPark 应用（`apiVersion: 2`）编写的三个中文小说站点插件，均为独立脚本、可搜索、可看目录、可读正文。所有接口均按站点真实页面与脚本行为实现，没有猜测接口、没有绕过登录/付费墙/验证码。

| key | 站点 | 语言 | 亮点 | 正文来源 |
| --- | --- | --- | --- | --- |
| `cfzt` | 冲锋小说网 `cfzt.net` | zh | 榜单＋分类＋搜索 | AES-128-CBC 密文，密钥/IV 在章节页 `data-*` 属性 |
| `doudou` | 豆豆小说网 `1314match.net` | zh | 9 类榜单＋分类＋搜索 | AES-128-CBC 密文（ZeroPadding），`x(密文, 密钥, IV)` |
| `dejian` | 得间小说网 `dexiaoshuo.com` | zh | 9 类榜单＋最近更新＋分类＋搜索 | `qsbs.bb('base64')` 分块解码后按 `<br>` 切段 |

三个站点的章节正文都不是直接明文：其中两个是浏览器端 AES-CBC 解密，运行时的 `Park.crypto` 没有 CBC 接口，因此脚本内联了一份最小 AES 实现（含 S-box 生成、密钥扩展、CBC 与填充处理），不依赖任何外部库。

## 目录结构

```
hentaipark-zh-novel-sources/
├── index.json              # 仓库索引（apiVersion 2，含 sha256）
├── sources/
│   ├── cfzt.js             # 冲锋小说网
│   ├── doudou.js           # 豆豆小说网
│   └── dejian.js           # 得间小说网
├── README.md               # 本文件
├── TEST_REPORT.md          # 真实测试报告
└── tests/
    └── test-log-2026-12-21.txt   # 测试原始输出
```

## 安装

### 方式一：应用内添加仓库（推荐）

1. 把整个目录上传到任意静态托管（GitHub Pages / jsDelivr / 你自己服务器均可），保证 `index.json` 与 `sources/*.js` 的相对路径不变。
2. HentaiPark 应用里打开 **我的 → 站点 → 添加站点 → 仓库**，填入 `index.json` 的地址，例如  
   `https://<你的域名>/hentaipark-zh-novel-sources/index.json`
3. 仓库列表会显示 3 个插件，确认后安装。`index.json` 使用相对 `file` 字段，所以换域名不用改索引。

### 方式二：单脚本 URL 安装

不想建仓库时，直接把脚本直链粘到 **手动 URL 安装**：

```
https://<你的域名>/sources/cfzt.js
https://<你的域名>/sources/doudou.js
https://<你的域名>/sources/dejian.js
```

这种方式不会自动提示更新；改脚本后需要重新粘贴安装。

### 方式三：离线文件

`hentaipark-zh-novel-sources.zip` 解压后即是上面的目录，按方式一部署即可。

### 用 GitHub Pages 托管（示例命令）

```bash
cd hentaipark-zh-novel-sources
git init
git add .
git commit -m "add HentaiPark Chinese novel sources"
git branch -M main
git remote add origin https://github.com/<你的账号>/<仓库名>.git
git push -u origin main
# 仓库 Settings → Pages → Branch: main / root
# 之后仓库地址为 https://<你的账号>.github.io/<仓库名>/index.json
```

> 仓库如果没有启用 Pages，也可以直接用 GitHub 的 raw 地址；但 raw 对 `index.json` 的 `Content-Type` 与缓存策略不如 Pages 稳定，建议 Pages。

## 各插件能力

### cfzt（冲锋小说网）

- `feeds`：`up` 飙升榜（默认）、`new` 新书榜、`full` 完本精选、`category` 分类
- `category` 选项：8 个分类（动态从 `/sort/` 读取），默认 `1` 玄幻奇幻，分页 20 条/页
- 榜单取自首页三个 `data-panel` 面板，每榜 10 条，无翻页
- 搜索：`POST /search/`（`searchkey` + `searchtype=all`），单页返回，最多约 100～200 条
- 详情：`h1` 标题、`a[href^="/author/"]` 作者、`#appIntro` 简介、`.app-kw a` 标签、`img.pic` 封面
- 章节：`ul#ul_all_chapters li a`，按“第N章”序号排序；章节内 `下一页` 逐页合并
- 正文：`#booktxthtml` 的 `data-enc/data-key/data-iv`，AES-CBC + PKCS#7；无 `data-enc` 的分页按明文解析

### doudou（豆豆小说网）

- `feeds`：`top` 排行榜（默认）、`latest` 最新上架、`full` 全本推荐、`category` 分类
- `top` 返回 9 个分区（都市/言情/玄幻/仙侠/历史/网游/科幻灵异/女生/其它），每区 20 条
- 列表页 `/lei/<分类>/1/`、`/full/all/1/` 每页固定 18 条，站点本身没有第 2 页（实测 `/lei/all/2/` 为 404），因此 `hasNext` 恒为 false
- 搜索：`POST /search`（`searchkey`）；搜索词少于 2 个字时站点只弹 `搜索词小于2个字`，插件改为抛出中文提示
- 详情：`og:novel:book_name` / `author` / `category` / `og:image` / `og:novel:update_time`；目录 `/du_<id>/<n>/` 翻页抓全（每页 50 章），`下一页` 消失即停
- 章节：`/txt/<id>/<cid>.html`，多页时为 `_2`、`_3`；页数从标题里的 `(第1/2页)` 解析
- 正文：脚本里的 `$('#booktxthtml').html(x("密文","encryptedDatastr","IV"))`，密钥固定为 `encryptedDatastr`，IV 每次不同，ZeroPadding

### dejian（得间小说网）

- `feeds`：`top` 排行榜（默认）、`latest` 最近更新、`category` 分类（7 类，分页 30 条/页）
- `top` 返回 9 个分区（总排行/月排行/总推荐/月推荐/收藏/本站推荐/字数/最近更新/最新小说），每区 9 条
- 搜索：`POST /search.html`（`s`）
- 详情：`og:novel:*`；站点自身没有书籍简介（页面只有“xxx是由作者：…所著”这类推广话术），`description` 返回空字符串而不是把广告当简介
- 目录：详情页 `dl.panel-chapterlist dd a` 给前 100 章，`查看更多章节…` → `index_1.html` 给剩余章节；`index_2.html` 起站点会重复返回前 100 章，插件在“某页没有新章节”时停止，避免死循环（实测 69293 共 122 章）
- 章节：`/book/<id>/<cid>.html`，后续页 `_1`、`_2`…，逐页 `下一页` 合并
- 正文：页面内多个 `document.writeln(qsbs.bb('base64'))` 分块，按文档顺序解码后拼接，再按 `<br>` 切段

## 已知限制（都是站点自身的行为，不是插件偷懒）

- **搜索有冷却**：三个站点在 20～30 秒内重复搜索会拒绝（冲锋返回 `alert("搜索间隔: 30 秒")`，豆豆/得间返回提示页或 403）。插件会抛出 `BLOCKED`，提示“搜索过于频繁，请等待 N 秒后再试”，不会静默返回空列表。
- **豆豆搜索至少 2 个字**，1 个字站点直接拒绝。
- **豆豆列表无翻页**：站点每类只给 18 本，点击“更多”仍是同一页，所以只能靠榜单和搜索发现作品。
- **封面**：冲锋封面正常（实测 `200 / image/jpeg / 22,403 bytes`）；豆豆封面正常（`6,334` 与 `1,437 bytes` 两张均能解码）；得间部分书封面是 0 字节的空文件（`/img/69293.jpg` 返回 200 但长度 0），应用会显示文字封面，插件不会因此丢弃作品。
- **搜索无分类筛选**：三个站点的搜索都不接受分类条件，所以 `manifest` 里没有声明 `searchFilters`，避免出现点了筛选项却没效果的假功能。
- **`daily` 榜单无翻页**：冲锋/豆豆/得间的榜单都是固定条目，`hasNext` 为 false 是站点真实行为。

## 版本与更新

- `version` 与 `index.json` 中的 `version` 必须一致，升级脚本时要同时提升两者。
- 修改脚本后重新计算 sha256 并写入 `index.json`：

```bash
python3 - <<'PY'
import hashlib, json
from pathlib import Path
root = Path('.')
index = json.loads((root / 'index.json').read_text(encoding='utf-8'))
for s in index['sources']:
    s['sha256'] = hashlib.sha256((root / s['file']).read_bytes()).hexdigest()
(root / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
PY
```

- 仓库列表与详情页的名称支持 `i18n`；脚本已带 `zh-Hant` 与 `en` 的站点名/描述翻译，索引层也会自动提取（应用按当前界面语言回退）。

## 测试

完整记录见 [TEST_REPORT.md](TEST_REPORT.md)。测试使用仓库自带的 Node 运行器 `tools/source-runner/host.mjs`，通过 `loadSource()` 真实发起网络请求，不是模拟数据。
