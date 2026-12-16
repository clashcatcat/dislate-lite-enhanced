# Dislate Enhanced

已发布安装 URL：**https://clashcatcat.github.io/dislate-lite-enhanced/dislate/**

源码仓库：https://github.com/clashcatcat/dislate-lite-enhanced

在 Distra 中先停用旧版，再通过上述 URL 安装。

修复：外部插件已改名为 Dislate Enhanced，避免被 Distra 按内置插件同名规则拦截。已安装旧修改版的用户，请 Check for update，然后关闭并重新开启 Enabled；仍未刷新时重新启动 Distra。

在原版长按翻译与 `/translate` 的基础上，增加四种翻译后端，以及当前频道新消息自动翻译。保留 Google 和公共 DeepLX；默认沿用原翻译服务，自动翻译默认关闭。

## 服务选择

| 服务 | 配置 | 适用情况 |
| --- | --- | --- |
| Microsoft Translator / Azure | API key，部分资源还需要 region | 优先考虑正式翻译 API；有服务配额和限流 |
| LibreTranslate | HTTPS 服务地址，可选 API key | 自建服务，语言支持取决于服务器安装的模型 |
| OpenAI 兼容接口 | API base URL、API key、model ID | 已有兼容 Chat Completions 的模型服务；翻译质量、延迟与费用取决于模型 |
| MyMemory | 无需账户或 API key，源语言默认 en | 匿名免费额度每天 5,000 字符；需固定源语言 |
| Google / 公共 DeepLX | 沿用原版接口 | 兼容旧配置；公共接口仍可能验证、限流或失效 |

Azure 使用全球端点 `https://api.cognitive.microsofttranslator.com`；此版本没有实现 Azure 中国区端点选择。

OpenAI 兼容接口会在 base URL 后追加 `/chat/completions`，例如 `https://your-provider.example/v1`。也可以填写完整的 `/chat/completions` 地址。不同服务是否支持此协议，应以该服务文档为准。

LibreTranslate 地址会追加 `/translate`，支持填写完整翻译地址。无需密钥的自建实例可留空 API key。简体中文 `zh-CN` 映射为 LibreTranslate 的 `zh`，繁体 `zh-TW` 映射为 `zt`；Azure 分别映射为 `zh-Hans` / `zh-Hant`。语言选择页支持保存自定义代码，`/translate` 的 language 参数也直接填写服务支持的语言代码。

接口参考：[Azure Translator](https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate)、[LibreTranslate](https://docs.libretranslate.com/api/operations/translate/)、[Chat Completions](https://developers.openai.com/api/reference/resources/chat)。

## 1.3.0：Apple 本机翻译与按可见范围自动翻译

需要配套的 Distra Apple/Visible 原生 dylib（最低 iOS 26，支持用户的 iOS 27）。仅更新 JavaScript 插件不能新增原生能力。

- 新增 **Apple Translate (native, iOS 26+)**，不需要 API key。源语言可设 `auto`，由设备本机语言识别；目标语言沿用 Translate to。先在设置中准备语言包，按系统 UI 确认下载。下载时必须指定源语言，例如 `en`，多语种需分别准备。
- “自动翻译”开启后，默认选择“仅翻译屏幕可见消息”。进入频道时处理当前停留位置，滚动停止后再处理新出现的消息；不会扫描整个频道历史，也不会翻译系统菜单。
- 每 500ms 查询原生可见消息 ID，滚动或惯性滚动时暂停入队。请求前和译文写入前会再次检查可见范围；离屏的结果不会写入消息。切换频道会清理待处理列表。
- 没有新原生接口时明确提示，不会偷偷扫描历史。可关闭“仅翻译屏幕可见消息”，恢复旧的仅处理新收到消息模式。
- 现有 Google、MyMemory、Azure 等服务都可使用可见范围模式；Apple 翻译在设备上进行，其他服务会接收符合条件的可见消息文字。
- 请先停用内置 Dislate Lite，再运行 Dislate Enhanced，以避免重复翻译。

原生源码接口：`distra.native.call("chat.visibleMessages")`；Apple 使用 `translation.info`、`translation.prepare`、`translation.translate`。框架说明：[Apple TranslationSession](https://developer.apple.com/documentation/translation/translationsession/init(installedsource:target:))。

此版本已通过原生编译和模拟测试，但尚未在真实 iPhone 上验证语言包 UI、Apple 译文及 Discord 的原生可见单元格。

## 1.2.1：Google 验证与恢复

当匿名 Google 接口返回疑似验证页、403、429 或无效翻译响应时，插件会暂停 Google 自动翻译，直到一次真实的插件请求成功。暂停状态保存在设置中；其他服务可照常选择使用。

恢复操作：

1. 在 Translator 中选择 Google Translate，点击 **在浏览器打开 Google 验证页**。只打开固定示例 `Hello`，不会把聊天正文带入浏览器。
2. 保持与 Discord 相同的网络。若 Google 显示人机验证，在浏览器手动完成，然后返回插件。
3. 等待失败后的至少 60 秒冷却结束，点击 **测试插件连接并恢复**。此测试直接从插件调用接口，绕过译文缓存；成功后解除 Google 暂停。若自动翻译总开关已开启，将处理此后到达的新消息，不补译暂停期间的历史。
4. 若浏览器验证成功但插件仍失败，暂停状态会保留。可以改用其他翻译服务；长期使用 Google 可考虑正式 Cloud Translation API（当前插件未接入），该 API 需要项目、凭证和结算配置。

Distra 目前通过系统浏览器打开链接，没有向插件暴露浏览器验证会话的交接接口，因此不能保证浏览器验证会使插件请求恢复。这里不声称通过系统浏览器能完成插件端的会话认证；实际结果以插件测试为准。

参考：[Google 异常流量说明](https://support.google.com/websearch/answer/86640)、[Cloud Translation 配置要求](https://docs.cloud.google.com/translate/docs/setup)。

## 1.2.0 更新

- 新增 **MyMemory (free, no API key)**，直接选择即可使用，无需填写密钥。源语言默认 `en`（英语），日语改 `ja` 等。目标语言在 Translate to 设置，如 `zh-CN`。
- MyMemory 需要明确的源语言，不能使用 `auto`；多语种频道不会自动识别每条消息的语言。支持的语言对以 MyMemory 为准。
- 长消息按每次最多 500 UTF-8 字节分段，尽量保留空白和占位符，中文和 emoji 不会按单字节误算。每个分段都计入额度。
- MyMemory 串行请求间隔至少 1.2 秒，遇到 HTTP 429 或额度耗尽立即停止剩余分段，冷却 60 秒。匿名服务仍可能按出口 IP 限流；免费不代表无限或保证可用。
- 所有翻译服务增加会话内 15 分钟 / 最多 100 条译文缓存，同样的文本、语言和配置共用进行中的请求，减少重复调用；切换源语言或服务配置后不会错误复用缓存。停用插件清空缓存。
- Google 手动、命令和自动翻译共用串行请求队列，间隔至少 1.5 秒。失败时冷却 60 秒，正确报告 HTML 验证页/403/429 等异常；从 1.2.1 起，疑似验证/限流响应还会暂停 Google 自动翻译，直到实际请求成功。
- Google 的网络验证可能与 IP、IPv4/IPv6、代理、接口或浏览器会话不同有关；PC 能使用不能证明手机的同一接口一定能使用。此版本没有改变网络出口或处理人机验证。
- 网络请求的 20 秒超时涵盖响应正文读取。

MyMemory：[接口说明](https://mymemory.translated.net/doc/spec.php)、[匿名额度](https://mymemory.translated.net/doc/usagelimits.php)。Azure 的免费 F0 仍需 API key，每月 200 万字符：[官方说明](https://www.microsoft.com/en-us/translator/business/faq/)。

Apple Translation 是 iOS 原生框架（自定义翻译 API 从 iOS 18 起提供）。当前 Distra 没有向 Vendetta 插件暴露该原生桥接，因此本次纯 JavaScript 插件更新未加入 Apple 选项。接入需要在 Distra 原生侧增加桥接并重新构建，且受系统版本、语言包和语言支持限制：[Apple 文档](https://developer.apple.com/documentation/translation/translating-text-within-your-app)。

验证：新增 MyMemory 分段/额度错误测试、Google 缓存/排队/冷却测试，以及设置入口的构建产物启动测试。真实网络匿名 MyMemory 测试曾返回 HTTP 429，因此没有将免 Key 作为稳定性保证；实际可用性需要在手机网络上验证。

## 自动翻译的行为

在插件设置 → Translator 选择并配置服务，设置 Translate to，再打开“自动翻译”。默认使用原生可见范围模式。

- 默认处理屏幕可见的当前频道文字消息；关闭“仅翻译屏幕可见消息”后，沿用仅处理新收到消息的模式。两者均跳过自己的消息和系统消息。
- 默认显示原文和译文，可关闭 Immersive Translation 来只显示译文。
- 长按已翻译消息可 Revert Message 还原，不重新请求服务；关闭插件会还原缓存中的译文。
- 本地显示更新不会发送或修改 Discord 服务器上的消息；`/translate` 保留发送前预览确认。
- 保护代码、链接、Discord 提及与表情的占位符，但最终保留效果取决于翻译服务是否完整返回占位符。
- 单请求串行处理，请求间隔约 1.2 秒，队列最多 30 条；跳过超过 4000 字符和纯代码/链接消息。
- 请求超时 20 秒；自动翻译失败时清空队列并冷却 60 秒，不自动重试失败消息。切换频道或关闭自动翻译后，未完成结果不会应用。
- 缓存最多 500 条，淘汰时还原原文。服务器编辑或删除消息后，旧翻译结果不会覆盖新状态。

开启后，符合条件的消息正文会发送至选定服务。API key 保存在设备的插件设置中，输入框会隐藏显示，但不是系统钥匙串；服务可能按用量计费。

## 在 Distra 中使用

无需修改 Distra 宿主：其 Vendetta 兼容层已暴露插件使用的存储、FluxDispatcher、消息仓库和设置接口。Distra 当前内置的是此插件的源码快照，手机上的内置插件不会因为本地源码修改而更新。

两种安装方式：

1. 将本仓库修改版发布到你自己的 GitHub Pages / HTTPS 静态服务，使用 `dist/dislate/` 中的 `manifest.json` 和 `index.js`。在 Distra 的 Vendetta 插件入口安装该目录 URL，并停用旧版 Dislate，避免重复菜单和请求。不要继续使用 Rico040 的原版安装 URL 来安装这份本地修改。
2. 如果你自己编译 Distra，将本仓库 `plugins/dislate/` 合并到 Distra 的 `builtin-plugins/sources/Rico040__bunny-plugins/plugins/dislate/`，按 Distra 的构建流程生成内置插件后重新构建宿主。这种方式需要更新打包资源，但不需要修改宿主逻辑。

已发布到 GitHub Pages，并验证安装文件可以下载、脚本哈希与 manifest 一致。模拟测试及云端构建通过。尚未在真实 iPhone / Distra 上验证 UI 和消息事件兼容性，还需使用你自己的 API 凭证进行服务联调。

## 本地验证

使用项目的 pnpm 锁文件安装依赖，然后执行：

```sh
pnpm install --frozen-lockfile
node --test plugins/dislate/tests/dislate.test.mjs
npm run build
```

构建结果位于 `dist/dislate/`。测试使用模拟服务，不消耗 API 配额。
