# HentaiPark 中文小说站点扩展（第三方仓库）

为 HentaiPark（`apiVersion: 2`）维护的中文小说站点仓库。当前包含 9 个插件：3 个已发布插件 + 6 个第三阶段新增插件。所有插件都按站点当前真实页面实现，不绕过登录、验证码或付费墙。

> **内容与来源说明**
>
> - 仓库面向成年用户，包含成人向小说站点。
> - 部分域名是第三方免费站、转载站或索引站，**不代表官方站**；名称和索引描述中已明确标注。域名可能变化，发现失效请提 Issue。
> - 本站仓库只保存解析脚本，不保存、不托管任何小说正文。
> - 对需要登录、付费或验证码的章节，插件会报错，不会绕过访问控制。

## 当前站点

| key | 名称 | 级别 | 站点性质 | 域名 | 能力 |
| --- | --- | --- | --- | --- | --- |
| `cfzt` | 冲锋小说网 | S | 第三方免费站 | `cfzt.net` | 榜单、分类、搜索、详情、目录、正文（AES-CBC） |
| `doudou` | 豆豆小说网 | S | 第三方免费站 | `1314match.net` | 榜单、分类、搜索、详情、跨页目录、正文（AES-CBC） |
| `dejian` | 得间小说网 | A | 第三方免费站（含成人向作品） | `dexiaoshuo.com` | 榜单、分类、搜索、详情、跨段目录、正文 |
| `abid` | ABid 官能文学 | S | 官方站 | `abid.bid` | 分类、搜索、详情、目录、正文 |
| `haitangwx` | 海棠搜书 | S | **第三方索引站（非海棠文学城官方）** | `m.haitangwx.com` | 榜单、完本、16 类、搜索、详情、跨页目录、正文 |
| `yzw` | 御宅屋 | S | 第三方免费站 | `m.123yuzhaiwu.com` | 热榜、8 类、搜索、详情、目录、正文 |
| `lulushu18` | 露露书 | S | 第三方免费站 | `m.lulushu18.com` | 书库、分类、搜索、详情、长目录、正文 |
| `siyuetian` | 四月天小说网 | B | 官方站（综合原创） | `4yt.net` | 首页推荐、搜索、详情、目录、公开章节 |
| `jjwxc` | 晋江文学城 | B | 官方站（综合原创） | `jjwxc.net` | 排行榜、搜索、详情、目录、公开章节 |

关于 `abid.bid`、`4yt.net`、`jjwxc.net` 之外的站点：它们属于第三方免费/转载/索引站，本仓库只记录当前可访问的域名，不声称其为版权方的官方站。`haitangwx` 的页面标题和搜索功能都显示“海棠搜书”，它**不是** `haitbook.com` 的海棠文学城官网。

## 安装

仓库公网索引：

```
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/index.json
```

应用内步骤：

1. 打开 HentaiPark：**我的 → 站点 → 添加站点 → 仓库**。
2. 填入上面的 `index.json` 地址。
3. 仓库列表应显示 9 个插件：冲锋小说网、豆豆小说网、得间小说网、ABid 官能文学、海棠搜书、御宅屋、露露书、四月天小说网、晋江文学城。
4. 选择需要安装的插件。

单脚本 URL 备用（手动 URL 安装，不自动更新）：

```
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/cfzt.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/doudou.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/dejian.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/abid.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/haitangwx.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/yzw.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/lulushu18.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/siyuetian.js
https://shuoshengzhang1-source.github.io/hentaipark-zh-sources/sources/jjwxc.js
```

GitHub 仓库：

```
https://github.com/shuoshengzhang1-source/hentaipark-zh-sources
```

## 编码与运行约束

- 所有脚本都是独立单文件，运行环境只使用 `Park.*`、`Park.http`、`Park.html` 等官方宿主能力，不依赖 `require`、npm 包或额外文件。
- `cfzt.js`、`doudou.js` 内联最小 AES-CBC 实现，因为运行时没有 CBC 接口。
- `haitangwx.js`、`jjwxc.js` 的页面是 GBK/GB18030。HentaiPark 的文本响应默认按 UTF-8 处理，因此这两个脚本内联了一份 GBK 查找表，以 `responseType: 'base64'` 取原始字节后自行解码；不依赖外部文件。
- 搜索、详情、目录、正文均走站点公开页面或公开接口；没有引入登录令牌、验证码绕过或付费墙绕过。
- 晋江、四月天等 B 级综合平台只保证“公开允许访问”的章节可读。遇到付费/登录章节时脚本会返回错误，不会尝试绕过。

## 各插件说明

### `abid`（ABid 官能文学）

- 站内搜索实际使用的是公开静态索引：`/data/search.json`。插件下载后按书名、作者、分类、标签和摘要做本地筛选。
- 目录来自详情页的 `chapter-toc`，正文来自读页中的 `section#chapter-N`；整本书的章节都在同一个读页，脚本按章节 ID 提取。
- 当前索引 92 条，其中 1 条 0 章占位记录被自动过滤，所以 `feed('all')` 为 91 条。
- 不需要登录；不请求站外广告域名。

### `haitangwx`（海棠搜书，第三方）

- 页面标题为“海棠文学手机阅读/海棠搜书”，**不是海棠文学城官网**。
- 支持排行榜、完本、16 个分类、站内搜索、详情、跨页目录和正文。
- 目录每 40 章一页，脚本会读取 `_2`、`_3` 等后续目录页，直到目录中不再有下一页。
- 搜索使用 GBK 编码的 POST 表单；结果很多时按 100 条/页返回，`hasNext` 指示是否还有下一页。
- 搜索结果页可能返回上千条；插件只把当前页交给应用，避免一次向应用传入过万条记录。

### `yzw`（御宅屋）

- 支持今日热榜、8 个分类、搜索、详情、目录和正文。
- 搜索服务端一次返回全部匹配项（例如“总裁”约 2246 条），脚本按 100 条/页切分并设置 `hasNext`。
- 目录 `/novel/list/<id>/1.html` 一次返回全部章节。

### `lulushu18`（露露书）

- 支持书库、分类、搜索、详情、长目录和正文。
- 书库每页 60 本，分类包括玄幻、修真、历史、游戏、都市、科幻、女频等。
- 长书目录例如 187 章会按章节号升序排列，避免站点“最新章节”区块造成的倒序。
- 书库/分类分页使用 `/shuku/page_N.html`、`/<分类>/page_N.html`。

### `siyuetian`（四月天小说网）

- 综合原创平台，不是成人专门站；按 B 级纳入。
- 支持首页推荐、搜索、详情和公开章节。
- 详情页已有完整章节列表（示例书 323 章），脚本按页面顺序读取。
- 只读取无需登录/付费的公开章节；付费章节会由站点返回错误。

### `jjwxc`（晋江文学城）

- 综合原创平台，不是成人专门站；按 B 级纳入。
- 页面为 GBK/GB18030，脚本内联 GBK 查找表。
- 支持排行榜（`topten.php`）、搜索（分页）、详情、目录和公开章节。
- 只读取公开章节。遇到 VIP/购买/登录提示时返回 `UNSUPPORTED`，不绕过。
- 首页的推荐区块由页面脚本动态生成，没有稳定的静态列表，因此默认推荐取自可解析的排行榜页。

### 原有三个插件

`cfzt`、`doudou`、`dejian` 的详情、目录、分页和正文逻辑未在第三阶段修改，版本保持 `1.0.0`。它们的能力和限制见 [TEST_REPORT.md](TEST_REPORT.md)。

## 目录结构

```
hentaipark-zh-sources/
├── index.json                  # 仓库索引（apiVersion 2，含 sha256）
├── sources/
│   ├── cfzt.js
│   ├── doudou.js
│   ├── dejian.js
│   ├── abid.js
│   ├── haitangwx.js
│   ├── yzw.js
│   ├── lulushu18.js
│   ├── siyuetian.js
│   └── jjwxc.js
├── README.md
├── TEST_REPORT.md              # 原有三个插件的端到端测试报告
├── TEST_REPORT_STAGE3.md       # 第三阶段 6 个新插件的端到端测试报告
├── SCREENING_REPORT.md         # 第三阶段候选站点筛选、域名核实与排除记录
└── tests/
    ├── test-log-2026-12-21.txt
    ├── stage3-test-log-2026-12-21.txt
    └── all-sources-load-2026-12-21.txt
```

## 版本、哈希与换行符

- 修改脚本时，必须同时更新脚本内 `version` 和 `index.json` 对应条目的 `version`。
- `index.json` 的 `sha256` 按**发布到仓库的 LF 换行字节**计算。仓库已通过 `.gitattributes` 统一为 LF；在 Windows 上工作区若被 Git 转成 CRLF，直接对工作区文件算哈希会得到错误值。应以 `git show HEAD:sources/<key>.js` 的字节或权威 LF 文件为准。
- 推荐用仓库根目录的 Python 片段重算；在启用 `.gitattributes` 的干净克隆中，工作区文件即为 LF：

```python
import hashlib, json
from pathlib import Path
root = Path('.')
index = json.loads((root / 'index.json').read_text(encoding='utf-8'))
for s in index['sources']:
    s['sha256'] = hashlib.sha256((root / s['file']).read_bytes()).hexdigest()
(root / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
```

- 发布后可用下面的方式复核（PowerShell 7）：

```powershell
$idx = Get-Content index.json -Raw -Encoding UTF8 | ConvertFrom-Json
$idx.sources | ForEach-Object {
  $h = (Get-FileHash -LiteralPath $_.file -Algorithm SHA256).Hash.ToLowerInvariant()
  [pscustomobject]@{ key = $_.key; match = ($h -eq $_.sha256) }
}
```

## 测试

- 原有三个插件：[TEST_REPORT.md](TEST_REPORT.md)
- 第三阶段六个新插件：[TEST_REPORT_STAGE3.md](TEST_REPORT_STAGE3.md)
- 筛选与域名核实：[SCREENING_REPORT.md](SCREENING_REPORT.md)
- 9 个插件的 manifest 加载检查：[tests/all-sources-load-2026-12-21.txt](tests/all-sources-load-2026-12-21.txt)

第三阶段新增插件均在官方 `tools/source-runner/host.mjs` 上真实发起网络请求复测，不使用模拟数据。测试覆盖 manifest、榜单/分类、搜索、详情、目录、正文和错误路径。
