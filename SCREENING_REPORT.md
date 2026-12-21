# 第三阶段：中文小说网站筛选报告（扩充版）

- 筛选日期：2026-12-21（Asia/Shanghai）
- 网络环境：中国大陆网络，无代理，`curl 8.19.0`，移动端 Chrome UA
- 判定原则：不以“首页能打开”作为可用标准；必须同时核实搜索、详情、目录和公开正文，且不绕过登录/验证码/付费墙
- 结论：**新增 6 个可部署插件，仓库现有 9 个站点插件**（原有 3 个 + 新增 6 个）

## 1. 结论摘要

本次新增并完成端到端测试的 6 个站点：

| 级别 | key | 站点 | 性质 | 筛选结论 |
| --- | --- | --- | --- | --- |
| S | `abid` | ABid 官能文学 `abid.bid` | 官方站 | 公开静态索引 + 详情 + 全文读页，完整可解析 |
| S | `haitangwx` | 海棠搜书 `m.haitangwx.com` | **第三方索引站，非海棠官方** | 榜单、16 类、搜索、跨页目录、正文均可读 |
| S | `yzw` | 御宅屋 `m.123yuzhaiwu.com` | 第三方免费站 | 热榜、8 类、搜索、目录、正文均可读 |
| S | `lulushu18` | 露露书 `m.lulushu18.com` | 第三方免费站 | 书库、分类、搜索、长目录、正文均可读 |
| B | `siyuetian` | 四月天小说网 `4yt.net` | 官方综合原创站 | 公开章节可读；不是成人专门站 |
| B | `jjwxc` | 晋江文学城 `jjwxc.net` | 官方综合原创站 | GBK 页面；公开章节可读；付费章节不绕过 |

加上原有 `cfzt`、`doudou`、`dejian`，仓库当前共 **9 个**站点插件。

**没有凑到 10 个。** 按“搜索、详情、目录、正文、当前域名可核实、不绕过访问控制”同时满足的标准，剩余候选要么域名不可达，要么搜索不可用，要么是身份未核实的镜像/转载站，要么需要登录/付费，要么是官方已内置插件。

## 2. 原有 A/B 组 22 个候选的当前实测

状态列为 `curl` 的最终结果；“TLS reset”表示建立连接时被对端重置，`timeout` 表示连接/读取超时，`DNS 失败` 表示当前网络无法解析。

| # | 候选 | 当前实测 | 处理 |
| --- | --- | --- | --- |
| 1 | `www.ibbs.pro` | TLS reset，HTTP 000 | C，未纳入 |
| 2 | `833330.xyz` | DNS 失败 | C，未纳入 |
| 3 | `crxs.me` | TLS reset，HTTP 000 | C，未纳入 |
| 4 | `www.aahhss.com` | DNS 失败 | C，未纳入 |
| 5 | `alicesw.org` | TLS reset，HTTP 000 | C，未纳入 |
| 6 | `www.uaa.com/novel` | TLS reset；官方已有 `canovel` 插件（CA 情色小说，`canovel.com`） | 不重复开发 |
| 7 | `www.sseegg.com` | 20 秒超时 | C，未纳入 |
| 8 | `www.xsbook.top` | TLS reset，HTTP 000 | C，未纳入 |
| 9 | `www.aabook.cyou` | TLS reset；此前调查还遇到正文 token 不稳定 | C，未纳入 |
| 10 | `abid.bid` | HTTP 200，约 226 KB | **S，已开发 `abid`** |
| 11 | `aabook.xyz`（疯情书库） | 20 秒超时 | C，未纳入 |
| 12 | `www.xbookcn.net` | 20 秒超时 | C，未纳入 |
| 13 | `www.eyny.com` | 443 端口连接失败 | C，未纳入 |
| 14 | `01bz.com` / 第一版主 | `01bz.com` 超时；`i.12bz.net`、`www.diyibanzhu.me` 可访问但未能证明是官方 | C，暂不纳入 |
| 15 | `archiveofourown.org` | 20 秒超时 | C，未纳入 |
| 16 | `www.pixiv.net/novel/` | 20 秒超时；官方已有 `pixiv` 插件 | 不重复开发 |
| 17 | `www.jjwxc.net` | HTTP 200，约 72 KB，GBK | **B，已开发 `jjwxc`** |
| 18 | `www.qidian.com` | HTTP 202，仅 209 字节，反爬/挑战页 | C，未纳入 |
| 19 | `www.hongxiu.com` | 首页 200，但 `/so?kw=重生` 返回“出错啦！” | C，未纳入 |
| 20 | `www.4yt.net` | HTTP 200，约 50 KB | **B，已开发 `siyuetian`** |
| 21 | `haili.chineseall.net` | HTTP 200，仅 3.4 KB SPA 壳 | C，未纳入 |
| 22 | `www.motie.com` | HTTP 200，跳转 `/wenxue`，仅 796 字节壳 | C，未纳入 |

### 2.1 第一版主与 01bz.com 的核实记录

- 搜索引擎与导航站普遍把 `01bz.com` 记为第一版主入口；域名信息页显示其注册时间约 2014-12-01、到期时间约 2027-12-01。
- 当前网络访问 `www.01bz.com` / `https://01bz.com/` 均为超时，无法读取页面本身来验证备案、页脚或官方公告。
- 书源库中同时存在 `i.12bz.net`、`m.111bz.cc`、`www.diyibanzhu.me`、`www.diyibanzhu444444.com` 等多个“第一版主”域名；其中 `i.12bz.net` 与 `www.diyibanzhu.me` 当前可打开，但页面没有提供可核验的官方归属声明。
- 因此本次**不把 `i.12bz.net` 或 `diyibanzhu.me` 当作 `01bz.com` 官方站写入仓库**。是否仿冒、是否为同一运营方，当前证据不足，留待官方发布页、ICP/备案信息或站方公告核实。

### 2.2 PO18 的核实记录

- POPO 官方声明中明确：POPO 唯一官网为 `www.popo.tw`，PO18 唯一官网为 `www.po18.tw`。
- `www.po18.tw` 当前超时；`po18.xyz`、`po18vip.xyz`、`po18wx.com` 等均为第三方域名，不是官方站。
- 这些第三方 PO18 域名本次未纳入仓库，避免用“PO18”名义误导用户。

### 2.3 海棠系站点的核实记录

- 可下载的“海棠书城”官方应用页为 `haitangmeng.com`，该页面只是 App 下载介绍，没有可解析的 Web 阅读器。
- 官方成人向站点入口 `haitbook.com` 当前超时；公开资料显示其需要注册账号。
- `m.haitangwx.com` 页面自称“海棠搜书/海棠文学手机阅读”；公开资料和页面本身都不能证明它是 `haitbook.com` 官方。
- 因此 `haitangwx` 以**“第三方海棠作品索引站（非官方）”**命名和描述，仅作为第三方书库收录。
- `haitangshufang.com`、`haitangshuwu.info` 首页可读，但搜索接口提交后返回首页或无结果，无法满足搜索要求，未纳入。

## 3. 主动挖掘到的其他候选

| 站点 | 当前实测 | 结论 |
| --- | --- | --- |
| `m.haitangwx.com` | 200，GBK，搜索/分类/目录/正文可解析 | **S，已开发 `haitangwx`** |
| `m.123yuzhaiwu.com` | 200，UTF-8，热榜/分类/搜索/目录/正文可解析 | **S，已开发 `yzw`** |
| `m.lulushu18.com` | 200，UTF-8，书库 286 页、分类、搜索、正文可解析 | **S，已开发 `lulushu18`** |
| `www.po18.tw` | 超时 | C，官方站暂不可达 |
| `po18.xyz` / `po18vip.xyz` / `po18wx.com` | 部分可访问，但非 PO18 官方 | 排除，避免冒充官方 |
| `www.haitbook.com` | 超时 | C，官方站暂不可达 |
| `www.haitangmeng.com` | 200，仅 App 介绍页 | C，无可解析 Web 阅读器 |
| `www.haitangshufang.com` | 200，搜索返回首页/无结果 | C，搜索不可用 |
| `www.haitangshuwu.info` | 200，搜索无结果 | C，搜索不可用 |
| `www.haitang123.com` | 301 到 `www.dushu2024.com`，内容不明确 | C，未核实 |
| `m.gongzicp.com`（长佩） | 200，SPA 壳，需要进一步分析 API；部分作品有阅读限制 | C，待研究 |
| `www.myrics.com`（米国度） | 200；`/search/rules` 可用，但 `/search/search` 在已验证载荷下返回 500 | C，待研究 |
| `m.818812c.com`（818 小说） | 200；搜索接口触发 Cloudflare “Just a moment” | C，按要求不绕过 |
| `www.rourouwu18.com`（看的书） | 200，但搜索接口未返回结果 | C，搜索不可用 |
| `www.bengben.com` | 200，搜索能返回结果但大量指向外部 `i7uu.net` | C，来源混合 |
| `m.po18wx.com` | 200；搜索请求约 30.8 秒才返回完整结果，且非 PO18 官方 | C，延迟和非官方身份均不适合收录 |
| `www.diyibanzhu.me` | 200，UTF-8，搜索可用 | C，第一版主身份未核实 |
| `i.12bz.net` | 200，GBK，第一版主系域名 | C，第一版主身份未核实 |
| `22yydstxt178.com` | 301 到 `ww38.22yydstxt178.com`，疑似停放/跳转页 | C，不纳入 |
| `www.6yydstxt226.com` | 301 到 `ww38.6yydstxt226.com`，疑似停放/跳转页 | C，不纳入 |
| `www.69story.com` | 官方已有 `story69` 插件（69成人小说网） | 不重复开发 |
| `www.book18.org` / `www.cool18.com` | 官方已有 `book18`、`cool18` 插件 | 不重复开发 |

## 4. 官方已有插件（本次不重复开发）

本次核对官方 `assets/sources/` 共 102 个插件，以下站点已经有官方插件，或与本仓库已有插件重叠：

| 站点/类型 | 官方 key | 说明 |
| --- | --- | --- |
| CA 情色小说 `canovel.com` | `canovel` | 对应候选 `uaa.com/novel` 的 CA 插件，已有官方实现 |
| 色文网 `book18.org` | `book18` | 已有官方实现 |
| 禁忌书屋 `cool18.com` | `cool18` | 已有官方实现 |
| 69 成人小说网 | `story69` | 已有官方实现 |
| Pixiv | `pixiv` | 已有官方实现（`type: comic`，非本仓库小说实现） |
| Literotica、LushStories、StoriesOnline 等 | 多 key | 已有官方实现，不在中文小说范围重复建设 |

## 5. 开发优先级建议

1. **保持现有 9 个可用插件稳定**：域名失效、页面改版、搜索限流优先修。
2. **继续研究 C 级队列**：长佩、米国度、AO3、海棠官方 `haitbook.com`、第一版主官方、疯情书库、XbookCN、伊莉。
3. **不降低标准补数**：只有搜索、详情、目录和正文都能公开读取，并完成真实宿主复测后才加入 `index.json`。
4. **域名和来源复核常态化**：第三方站点的域名变化频繁；每次更新必须重新核实，不能凭历史域名自动替换。

## 6. 测试记录

第三阶段 6 个新增插件的实际运行输出见 [TEST_REPORT_STAGE3.md](TEST_REPORT_STAGE3.md)，原始日志见 [tests/stage3-test-log-2026-12-21.txt](tests/stage3-test-log-2026-12-21.txt)。

测试工具为官方仓库 `tools/source-runner/host.mjs`，Node v24.14.1；测试中所有条数、章节数、段落数均来自当次真实响应。
