# Unbound Translate 迁移调查

更新：1.5.3 已移除旧 WebView Google 与诊断页面；Google 只保留 fetch 方式。MyMemory 增加可选 auto→autodetect 参数，保留固定源语言默认值和额度保护；当前出口的实网测试返回 429，尚未证明自动识别可用。沉浸显示改为副文本、斜体和语言国旗。下文为最初迁移调查记录，历史发布状态不代表当前版本。

参考提交：`7ffd3ce7c822d355c949a707b4bf49d778df6879`，`packages/plugins/translate`，版本 1.4.2。

## 安装边界

现有 Dislate Enhanced 在 Distra 中运行。已有 viewport dylib 提供 `chat.visibleMessages` 时，添加翻译后端只需更新 JS 插件；不需重新制作 IPA。这个接口不属于 Unbound，不能将旧插件直接安装到 Unbound 后假定可用。

## Google

Unbound 的 `lib/providers.ts` 用普通 fetch GET 请求 `https://clients5.google.com/translate_a/t`，参数 `client=dict-chrome-ex`、`sl`、`tl`、`q`。支持字符串数组、译文/检测语言二元数组，以及 single 接口的分句数组。没有 WebView 或验证码处理逻辑。

已独立实现兼容请求和解析，新增 Dislate 服务 ID 7。保留 ID 6 的旧 Apple 迁移规则、ID 1 的原 WebView 实现。新服务保留原有缓存、占位符保护、可见消息过滤与错误退避。HTTP 429 遵守 Retry-After。未做 iPhone 实网验证，不承诺该接口永远不验证。

## MyMemory

Unbound 调用相同的 `api.mymemory.translated.net/get`，在 source=auto 时传 `autodetect`，解析 responseStatus、translatedText 和 detectedLanguage。它没有现有 Dislate 的 500 UTF-8 字节分段和串行保护。本次保留原实现；不将源码中的 autodetect 用法当成官方保证的能力。

## Discord 登录与 Unbound 服务

这不是 Discord 翻译 API，而是第三方 `https://translate.unbound.rip` 的账户服务。流程全部由 JS 完成：

1. GET `/auth/login`，从 Location 读取 OAuth client_id、state。
2. 打开 Discord 自带 `openOAuth2Modal`；scope 为 identify、email、guilds；redirectUri 为服务的 `/auth/callback`。
3. 用户授权后取得回调 location；以 Accept: application/json 请求回调，取得 accessToken、refreshToken、expiresIn。
4. POST `/translate`，Authorization: Bearer 服务访问令牌，JSON `{q, source, target}`。
5. 过期前 15 秒刷新；POST `/auth/refresh`，JSON `{refreshToken}`。翻译遇到 401 刷新并重试一次；刷新被 401 拒绝时清除会话。

在 Distra 中若能找到 Discord 的 openOAuth2Modal，就可在插件层适配，无需新增原生接口。必须由用户重新授权，不导入 Discord 账户 token 或复制其他客户端会话。正式实现还需严格验证回调 origin/path/state、响应结构，合并并发刷新，隐藏诊断中的两类令牌，并检查服务是否允许其他客户端、其额度与可用性。当前没有实现或访问这个认证流程，也没有验证该服务对 Distra 的支持。

## 当前产物

本地 `dist/dislate-unbound-google.zip` 包含构建后的 index.js、manifest.json 和使用说明。尚未更新 GitHub Pages；Discord 登录服务尚未迁移。
