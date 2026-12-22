# Dislate Enhanced 1.5.2

新增 **Google (Unbound-compatible, no API key)**：参考 Unbound 提交 `7ffd3ce7c822d355c949a707b4bf49d778df6879` 的 Translate 请求方式，独立实现 `clients5.google.com/translate_a/t` GET 和响应解析。无需 API Key 或新的 Google 原生接口；已有“可见消息”模式仍要求配套的 Distra 宿主。Unbound 客户端不能直接使用 Distra 的可见消息接口。

在 Translator 中手动选择新选项；旧 Google WebView 设置仍保留。新选项共用原有译文缓存、消息保护、可见范围和有限重试，不受旧 `google_paused` 状态影响。默认不在不同服务间自动发送消息。本地模拟测试不代表 iPhone 实网连通性已验证。

Unbound 的 Discord 登录方式是登录 `translate.unbound.rip` 第三方翻译服务，涉及 OAuth 授权及服务访问/刷新令牌，并非 Discord 提供翻译。该认证方式尚未迁移；不复制 Discord 登录令牌或 Unbound 已有会话。MyMemory 保留已实现的固定源语言、分段和额度保护。

安装 URL：**https://clashcatcat.github.io/dislate-lite-enhanced/dislate/**

基于 [Rico040/bunny-plugins](https://github.com/Rico040/bunny-plugins)，保留原作者署名与 CC0-1.0 许可。先停用内置 Dislate Lite，再安装/更新此修改版，关闭并重新开启插件。正确名称为 **Dislate Enhanced**；旧的同名 Lite 会被 Distra 拦截。

## 1.5.1：Google 校验和翻译共用 WebView

Google 不再调用 React Native fetch。手动翻译、自动翻译和连接测试都通过 `google.translate` 原生接口，在一个常驻 WKWebView 中导航到 Google 翻译接口；App 内校验窗口展示的就是这个实例。关闭窗口不会销毁实例、网站数据或导航代理。

需要配套 **Distra 0.1.4-viewport.4** dylib。旧宿主会明确提示更新，不会静默退回 fetch。其他翻译服务沿用原有接口。

流程：Translator → Google →“在 App 内打开 Google 手动验证”→ 手动完成校验 →“完成后返回”→“测试插件连接并恢复”。有校验页时保留原页面；没有校验页时打开 Hello 示例。只有同会话真实返回有效译文才解除暂停，关闭窗口本身不会被当成验证成功。外部浏览器入口仅用于对照，不参与该会话。

验证码始终由用户手动完成，不自动填写或破解，不导出 Cookie，不复制验证码令牌到 fetch，不修改 User-Agent 或轮换网络出口。仍需尊重 Google 的再次校验、服务限制及 Retry-After。Apple 本机翻译保持移除，Safari 云端接口仍未接通。

原生请求串行、至少间隔 1.5 秒；超时 20 秒，队列有上限；遇到校验时停止自动请求。停用插件会取消排队和未完成请求，但不会清除验证网页的会话。Google 译文仍按原缓存策略去重。

## 保留的自动翻译修复

- 移除 Apple 本机翻译与语言包准备界面；原 Apple 配置迁移为免 Key 的 MyMemory。不会替用户删除系统已下载语言包。
- 增加“自动翻译状态与完整错误”，可完整阅读并复制诊断，不再依赖容易被截断的短提示。
- 配置/宿主问题明确暂停，暂时网络故障有限重试，单条输入错误跳过，其他可见消息继续处理。
- 修复旧服务错误误暂停新服务、没有新消息事件时队列无法恢复、并发手动翻译导致自动消息被误标记为已处理的问题。
- 原文与译文相同时不再重复追加一份原文。
- Google 的网页校验与翻译请求已合并到同一 WebView，不再需要向 fetch 复制会话。

## 自动翻译怎么用

1. Translator：选择并配置服务。
2. Translate to：设置目标语言，如 `zh-CN`。
3. 开启“自动翻译”。默认的“仅翻译屏幕可见消息”需要配套 Distra 原生 dylib。
4. 返回聊天频道并停止滚动，处理当前停留位置；滚动后处理新出现的消息，不扫描整个频道历史，也不翻译系统菜单。
5. 没有新宿主时，可关闭“仅翻译屏幕可见消息”，使用仅处理当前频道新收到消息的模式。

两种模式都跳过自己的消息、系统消息、超过 4000 字符及纯代码/链接消息。长按可手动翻译/还原，`/translate` 保留发送前确认；自动翻译只改本地显示，不编辑服务器消息。

可见范围模式每 500ms 查询宿主返回的可见消息 ID。滚动/惯性滚动时暂停入队，请求前和写入前重新检查，离屏结果不会写回。队列最多 30 条，切换频道清理待处理队列。缓存最多 500 条已显示消息；译文请求缓存 15 分钟、最多 100 条，相同文本/配置共用请求。

## 错误与恢复

点击插件设置的 **自动翻译状态与完整错误**，查看服务、模式、目标语言、暂停原因和完整错误，可复制诊断。密钥会隐藏处理。

| 原因 | 处理方式 |
| --- | --- |
| 密钥/地址/模型/语言配置有误 | 暂停；修改配置后重新检查，或点击“重新检查并恢复” |
| 宿主缺失或可见范围接口不兼容 | 暂停并完整提示；更新 dylib / 重启，或改用新消息模式 |
| 暂时网络故障 | 5 秒、10 秒后重试；连续第 3 次失败暂停 |
| 服务限流 | 遵守 Retry-After；没有指定时等待 60 秒、120 秒；连续第 3 次失败暂停 |
| 服务每日额度耗尽 | 暂停，等待额度恢复或换服务；不循环自动请求 |
| Google 验证/403/429/无效返回 | 暂停 Google 自动翻译，等待手动处理和实际连接测试 |
| 单条 400/413/422 等输入错误 | 跳过此条，继续处理其他可见消息 |

同一错误不重复通知。“重新检查并恢复”不能增加服务额度或解除服务端验证限制。切换服务、语言、密钥或模式会清理旧错误状态；旧请求的结果和错误不会应用到新配置。

## 服务配置

| 服务 | 配置 |
| --- | --- |
| Google Translate | 沿用匿名接口，无 Key；公共接口可能验证/限流 |
| DeepL (public DeepLX) | 沿用原公共站点；可用性取决于站点 |
| Microsoft Translator (Azure) | Azure key 与实际 region；Global 资源的 region 留空。F0 有免费额度但仍需 Key |
| LibreTranslate | HTTPS 服务地址，可选 Key；免 Key 取决于服务器配置 |
| OpenAI-compatible | base URL、API key、model ID；地址追加 `/chat/completions` |
| MyMemory | 无需 Key；源语言默认 `en`，日语用 `ja`，需要固定源语言，不能 `auto` |

MyMemory 匿名额度每天 5,000 字符。长文本按每次最多 500 UTF-8 字节分段，分段也计入额度，串行间隔至少 1.2 秒。中文和 emoji 按 UTF-8 字节计算。遇到额度问题立即停止剩余分段。

Google 手动、命令和自动请求共用至少 1.5 秒间隔；重复文本缓存。网络超时为 20 秒，包含读取响应正文。配置密钥保存在设备插件设置中，并非系统钥匙串；消息会发送到所选服务，API 可能计费。

参考：[MyMemory 额度](https://mymemory.translated.net/doc/usagelimits.php)、[Azure 免费档](https://www.microsoft.com/en-us/translator/business/faq/)、[LibreTranslate](https://docs.libretranslate.com/guides/api_usage/)。

## App 内 Google 手动验证

需要新版宿主 `0.1.4-viewport.4`。仅更新 URL 插件不能新增该接口。

App 内的校验页、Google 翻译和连接测试共用同一 WKWebView 及网站数据。验证码由你手动完成，原生层不读取验证码令牌；它读取 Google 翻译接口返回的 JSON 文档，并仅提取诊断所需的页面标记布尔值，不返回页面正文。请求文本会提交给 Google；已有校验页会保留，不会被示例页覆盖。

返回后点击同会话连接测试。真实译文返回后恢复；如果 Google 仍要求验证或等待，会保留实际错误，不会假报成功。外部 Safari 的会话与本实例无关。

## Safari 在线翻译调查

Apple 文档确认 Safari 可在线向 Apple 服务器翻译，而公开 TranslationSession 在本机处理。检查 iPhoneOS 27.2 SDK 的 WebKit、SafariServices 和 Translation 公开接口后，尚未找到经验证能从 Discord 稳定调用的 Safari 免 Key 云端接口。因此本次没有添加不可用的“Safari 在线翻译”选项，Apple 本机接入按要求移除。

参考：[Safari 隐私说明](https://www.apple.com/legal/privacy/data/en/safari/)、[TranslationSession](https://developer.apple.com/documentation/translation/translationsession)。这不等于断言所有私有接口都绝对不可能；未验证的私有能力不会作为已接通的功能发布。

## 安装与构建

URL 安装只更新插件，无法替换 Distra dylib。使用本会话提供的新版宿主可获得可见范围和 App 内网页接口；原有内置插件不会因本地源码修改而自动更新。

```sh
pnpm install --frozen-lockfile
npm run build
node --test plugins/dislate/tests/*.test.mjs
```

构建结果为 `dist/dislate/manifest.json` 和 `index.js`。测试使用模拟服务，不消耗 API 配额。已完成模拟测试、构建与原生产物检查；真实 iPhone 上的消息可见范围、内嵌网页和服务连通性仍需验证。

### 1.5.1：Google 网页诊断

需更新宿主至 `0.1.4-viewport.4`。App 内窗口顶部增加“诊断”，插件增加“复制 Google 网页诊断”；只记录 HTTP 状态、页面标记、有限导航与错误码，不记录 Cookie、验证码、聊天文本或 URL 查询参数。复制诊断不会发送额外网络请求。

已补上用户新窗口链接的同 WebView 处理及安全区域布局。所有 HTML 不再一律称为验证码页面。诊断中的验证码标记/iframe 存在不代表加载成功；没有导航错误不代表所有子资源都成功。Safari 与 App 表现不同尚不足以确定 IP 或会话原因，真机拒绝问题仍需用诊断定位。
