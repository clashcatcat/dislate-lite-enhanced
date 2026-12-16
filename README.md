# Dislate Enhanced

安装 URL：**https://clashcatcat.github.io/dislate-lite-enhanced/dislate/**

在 Distra 插件页面通过 URL 安装，先停用原版 Dislate Lite。

修复内置插件同名拦截：修改版现名 Dislate Enhanced。此前安装后显示 Running: No 且没有设置的用户，点击 Check for update，再关闭/开启 Enabled；仍未刷新时重启 Distra。设置 → Translator 配置新服务，再开启 Auto translate new messages。

基于 [Rico040/bunny-plugins](https://github.com/Rico040/bunny-plugins)，保留原作者署名与 CC0-1.0 许可。

在原版长按翻译与 `/translate` 的基础上，增加三种翻译后端，以及当前频道新消息自动翻译。保留 Google 和公共 DeepLX；默认沿用原翻译服务，自动翻译默认关闭。

## 服务选择

| 服务 | 配置 | 适用情况 |
| --- | --- | --- |
| Microsoft Translator / Azure | API key，部分资源还需要 region | 优先考虑正式翻译 API；有服务配额和限流 |
| LibreTranslate | HTTPS 服务地址，可选 API key | 自建服务，语言支持取决于服务器安装的模型 |
| OpenAI 兼容接口 | API base URL、API key、model ID | 已有兼容 Chat Completions 的模型服务；翻译质量、延迟与费用取决于模型 |
| Google / 公共 DeepLX | 沿用原版接口 | 兼容旧配置；公共接口仍可能验证、限流或失效 |

Azure 使用全球端点 `https://api.cognitive.microsofttranslator.com`；此版本没有实现 Azure 中国区端点选择。

OpenAI 兼容接口会在 base URL 后追加 `/chat/completions`，例如 `https://your-provider.example/v1`。也可以填写完整的 `/chat/completions` 地址。不同服务是否支持此协议，应以该服务文档为准。

LibreTranslate 地址会追加 `/translate`，支持填写完整翻译地址。无需密钥的自建实例可留空 API key。简体中文 `zh-CN` 映射为 LibreTranslate 的 `zh`，繁体 `zh-TW` 映射为 `zt`；Azure 分别映射为 `zh-Hans` / `zh-Hant`。语言选择页支持保存自定义代码，`/translate` 的 language 参数也直接填写服务支持的语言代码。

接口参考：[Azure Translator](https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate)、[LibreTranslate](https://docs.libretranslate.com/api/operations/translate/)、[Chat Completions](https://developers.openai.com/api/reference/resources/chat)。

## 自动翻译的行为

在插件设置 → Translator 选择并配置服务，设置 Translate to，再打开 Auto translate new messages。

- 只处理开启后收到的当前频道新文字消息；不扫描历史，不处理自己的消息和系统消息。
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

已完成本地构建与模拟测试，并提供 GitHub Pages 安装地址；尚未在真实 iPhone / Distra 上验证 UI 和消息事件兼容性。还需使用你自己的 API 凭证进行服务联调。

## 本地验证

使用项目的 pnpm 锁文件安装依赖，然后执行：

```sh
pnpm install --frozen-lockfile
node --test plugins/dislate/tests/dislate.test.mjs
npm run build
```

构建结果位于 `dist/dislate/`。测试使用模拟服务，不消耗 API 配额。
