# Dislate Enhanced 1.4.0

安装 URL：**https://clashcatcat.github.io/dislate-lite-enhanced/dislate/**

基于 [Rico040/bunny-plugins](https://github.com/Rico040/bunny-plugins)，保留原作者署名与 CC0-1.0 许可。先停用内置 Dislate Lite，再安装/更新此修改版，关闭并重新开启插件。正确名称为 **Dislate Enhanced**；旧的同名 Lite 会被 Distra 拦截。

## 本次修复

- 移除 Apple 本机翻译与语言包准备界面；原 Apple 配置迁移为免 Key 的 MyMemory。不会替用户删除系统已下载语言包。
- 增加“自动翻译状态与完整错误”，可完整阅读并复制诊断，不再依赖容易被截断的短提示。
- 配置/宿主问题明确暂停，暂时网络故障有限重试，单条输入错误跳过，其他可见消息继续处理。
- 修复旧服务错误误暂停新服务、没有新消息事件时队列无法恢复、并发手动翻译导致自动消息被误标记为已处理的问题。
- 原文与译文相同时不再重复追加一份原文。
- 新宿主提供 App 内 Google 手动网页，但没有将网页验证会话交给 fetch 的桥接，也不会把关闭网页当作验证成功。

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

需要新版宿主 `0.1.4-viewport.2`，仅更新 URL 插件不能增加原生 WebView。

在 Translator → Google Translate 点击“在 App 内打开 Google 手动验证”。页面仅打开固定 `Hello` 示例，不包含聊天正文；由你手动完成页面交互，点“返回测试”后再点击“测试插件连接并恢复”。保留外部浏览器入口供对照。

**WKWebView 与现有 fetch 会话仍可能不同。** 当前没有 Cookie 导出或验证码凭据桥接，因此页面校验成功不保证匿名接口恢复；只有实际插件请求成功才解除 Google 暂停。不能保证此方案绕过或解除 Google 的 IP 限制。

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
