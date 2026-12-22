# Dislate Enhanced 1.5.5

安装 URL：https://clashcatcat.github.io/dislate-lite-enhanced/dislate/

基于 Rico040/bunny-plugins，保留原作者署名与 CC0-1.0 许可。用于 Distra，不是 Unbound 插件。停用内置 Dislate Lite 后，更新 Dislate Enhanced 并重新开关插件。

## 本次更新

- 1.5.5：修复回复消息正文被误当成系统消息而跳过的问题。可见范围与新消息模式都接受普通消息（0）和回复（19）；仍跳过自己的消息与系统消息。不主动获取被引用的历史消息，也不修改回复顶部的原文预览。

- 1.5.4：可见消息按 Discord 消息 ID 精确排序，由旧到新（普通聊天从上往下）处理；不依赖宿主返回的单元格遍历顺序。每次取队列时重新排序，新滚入的更早消息也会优先处理。
- Google / MyMemory 移除自动队列额外的 1.2 秒完成后等待，仍由各自服务层控制最小请求间隔（Google 1.5 秒、MyMemory 1.2 秒）。未增加并发；限流退避、离屏和停用检查不变。实际提速取决于网络延迟，不保证固定倍数。

- Google 只保留目前用户实测可用的 clients5.google.com/translate_a/t 方式，无需 Key。旧 Google 选择自动迁移；旧暂停状态自动清除。
- 删除旧 WebView 翻译实现、验证/连接测试/外部浏览器入口和所有诊断页面、诊断复制、可见范围测试入口。宿主无需替换；旧 dylib 中的 Google 方法不再被插件调用。
- 自动翻译保留简短状态和错误说明；点击状态可请求恢复，不影响服务端额度或限制。
- 沉浸模式参考 Unbound：原文下方用 Discord 的 `-#` 副文本与斜体显示译文，并附源语言 → 目标语言国旗。具体字体、灰色与大小由 Discord 主题决定。缺少源语言时显示 🌐，没有对应国旗时使用语言代码。
- MyMemory 参考 Unbound，使用 langpair、q 查询参数，允许源语言填写 auto（发送 autodetect，实验性）。默认保留 en；不支持自动识别时改填实际源语言，如 ja。保留每段最多 500 UTF-8 字节、串行间隔、缓存和额度保护；HTTP 200 中的额度警告不会作为译文显示。

## 自动翻译

已有 Distra viewport 宿主提供 chat.visibleMessages 时，只更新插件即可，不需重做 IPA。之前验证环境为 Discord 354.0（123054），其他版本尚未验证。

开启“自动翻译”和“仅翻译屏幕可见消息”，选择目标语言，返回频道并停止滚动。只处理当前可见消息，滚动后处理新出现的消息；不扫描整段频道历史。请求前与显示前检查可见范围，切换频道或停用插件后不应用旧结果。长按保留手动翻译与还原。翻译只改本地显示。

关闭沉浸模式后仅显示译文，不加副文本或语言标记。自动翻译默认跳过自己的消息、系统消息和纯代码/链接消息。

## 服务

Google 与 MyMemory 无需 Key，但可能限流，不能保证不出现 429。MyMemory 匿名额度每天约 5,000 字符；同一公共接口不能仅通过换参数保证消除限流。auto 参数在本次实网测试遇到 429，尚未实网验证成功。

Microsoft/Azure、LibreTranslate、OpenAI-compatible 和 DeepLX 保留原配置。密钥保存在本机插件设置中；消息会发送给选择的服务。Unbound 的 Discord 登录翻译服务尚未迁移。

## 错误处理

限流遵守 Retry-After；没有指定时有限退避。临时网络错误有限重试，连续三次失败暂停。单条输入错误跳过；配置错误和额度耗尽暂停。可在设置查看简短错误并点击状态恢复，或修改服务配置。

## 构建

```sh
npm run build
node --test plugins/dislate/tests/*.test.mjs
```

测试为模拟服务，不消耗翻译额度；Discord 真机的显示细节和服务连通性仍需用户测试。源码调查见 UNBOUND_MIGRATION.md。
