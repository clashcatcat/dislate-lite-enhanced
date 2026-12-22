import { React, ReactNative, url, clipboard } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { semanticColors } from "@vendetta/ui"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { providers } from "../api/providers"
import Google, { GOOGLE_CHECK_URL } from "../api/GTranslate"
import { callNative } from "../api/Native"
import { saveAutoFailure } from "../autoStatus"
import { showToast } from "@vendetta/ui/toasts"
const { FormRow, FormInput } = Forms
export default () => {
    useProxy(settings)
    const [testingGoogle, setTestingGoogle] = React.useState(false)
    const [googleDiagnostics, setGoogleDiagnostics] = React.useState("")
    const copyGoogleDiagnostics = async () => {
        try {
            const result = await callNative("google.diagnostics")
            const text = JSON.stringify(result, null, 2)
            setGoogleDiagnostics(text)
            clipboard.setString(text)
            showToast("已复制 Google 网页诊断")
        } catch (error) {
            setGoogleDiagnostics(`读取网页诊断失败，需要 0.1.4-viewport.4 宿主。${String(error)}`)
            showToast("网页诊断不可用，请查看下方完整提示")
        }
    }
    const testGoogle = async () => {
        if (testingGoogle) return
        setTestingGoogle(true)
        try {
            await Google.testConnection()
            showToast("Google 插件连接正常；若自动翻译总开关已开启，将恢复处理新消息。")
        } catch (error) {
            saveAutoFailure(error)
            showToast("Google 连接未恢复，请在插件设置查看完整原因")
        } finally { setTestingGoogle(false) }
    }
    const input = (field: string, title: string, secret = false, placeholder = "") => <FormInput
        key={field} title={title} placeholder={placeholder} value={settings[field] ?? ""}
        secureTextEntry={secret} autoCapitalize="none" autoCorrect={false}
        onChange={(value: string) => settings[field] = value}
    />
    return <ReactNative.ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {providers.map((name, index) => index === 6 ? null : <FormRow key={name} label={name}
            subLabel={settings.translator === index ? "Selected" : undefined}
            onPress={() => { settings.translator = index }} />)}
        {settings.translator === 7 && <FormRow label="Google：参考 Unbound 的请求方式"
            subLabel="免 Key，自动识别源语言。直接请求 clients5.google.com 的 translate_a/t；不需要 Google WebView 或新 dylib。支持现有可见消息自动翻译，仍可能遇到服务限流。" />}
        {settings.translator === 2 && <>
            {input("azure_key", "Azure API key", true)}
            {input("azure_region", "Azure region (if required)", false, "eastasia")}
        </>}
        {settings.translator === 1 && <>
            <FormRow label={settings.google_paused ? "Google 自动翻译已暂停" : "Google 连接与验证"}
                subLabel="翻译、App 内验证和连接测试经过同一个持久化 WKWebView。遇到校验时暂停，由你手动处理；限流时遵守服务端等待时间。" />
            <FormRow label="在 App 内打开 Google 手动验证"
                subLabel="保留当前页面；没有页面时打开 Hello 示例。关闭后请测试连接。0.1.4-viewport.4 宿主在窗口顶部增加“诊断”，可查看拒绝页面与导航错误。"
                onPress={async () => {
                    try {
                        await callNative("browser.openGoogle", undefined, 180000)
                        showToast("请点击测试插件连接，确认翻译是否恢复")
                    } catch (error) {
                        saveAutoFailure(error, true)
                        showToast("应用内验证入口不可用，请在插件设置查看完整原因")
                    }
                }} />
            <FormRow label="在外部浏览器查看（仅用于对照）"
                subLabel="外部浏览器不会共享 App 内 WebView 会话。真正用于插件的校验请使用上方 App 内入口。"
                onPress={() => {
                    try {
                        Promise.resolve(url.openURL(GOOGLE_CHECK_URL)).catch(() => showToast("无法打开浏览器，请检查系统链接设置。"))
                    } catch { showToast("无法打开浏览器，请检查系统链接设置。") }
                }} />
            <FormRow label={testingGoogle ? "正在测试 Google…" : "测试插件连接并恢复"}
                subLabel="通过同一个 WebView 发送 Hello 测试，跳过译文缓存；只有真实译文返回才解除 Google 暂停。若服务端仍要求等待，会显示剩余时间。"
                disabled={testingGoogle} onPress={testGoogle} />
            <FormRow label="复制 Google 网页诊断"
                subLabel="需要 0.1.4-viewport.4 宿主。记录 HTTP 状态、页面类型和导航错误；不记录 Cookie、验证码或聊天内容。不发送额外网络请求。"
                onPress={copyGoogleDiagnostics} />
            {googleDiagnostics ? <ReactNative.Text selectable style={{ padding: 16, color: semanticColors.TEXT_NORMAL }}>{googleDiagnostics}</ReactNative.Text> : null}
            <FormRow label="网页诊断怎么看"
                subLabel="refusal_without_verification_markup：网页含拒绝提示且未发现验证码标记；verification_markup_only：仅发现验证码标记；verification_frame_present：发现验证码框架，不代表它加载成功。navigation-denied：宿主取消过导航。以上都不能单独证明 IP 被封禁。" />
            <FormRow label="Safari 对照说明"
                subLabel="请用上方外部浏览器入口比较同一个 Hello 请求。同一 VPN 不保证 Safari 与 App 的实际出口相同，Safari 的私密中继或代理分流也可能影响结果。网页诊断不检测公网 IP。" />
            <FormRow label="请求保护"
                subLabel="请求至少间隔 1.5 秒，复用同一个 WebView；相同文本缓存 15 分钟。旧宿主会明确提示更新，不会退回 fetch。" />
        </>}
        {settings.translator === 2 && <FormRow label="Azure has a free F0 tier"
            subLabel="The official free tier still requires an Azure account and API key. Select F0 when creating your Translator resource." />}
        {settings.translator === 5 && <>
            {input("mymemory_source", "MyMemory source language (default: en)", false, "en")}
            <FormRow label="Free, no API key required" subLabel="Default: English (en). Change to ja for Japanese, etc. MyMemory requires a fixed source language, not auto detection. Anonymous quota: 5,000 characters/day. Long messages are split into requests of up to 500 UTF-8 bytes." />
        </>}
        {settings.translator === 3 && <>
            {input("libre_url", "LibreTranslate URL", false, "https://your-server.example")}
            {input("libre_key", "API key (optional for self-hosting)", true)}
            <FormRow label="Language support depends on the server" subLabel="Chinese codes: zh (simplified), zt (traditional). Keys are stored in plugin settings on this device." />
        </>}
        {settings.translator === 4 && <>
            {input("ai_url", "API base URL (include /v1 if required)", false, "https://api.example.com/v1")}
            {input("ai_key", "API key", true)}
            {input("ai_model", "Model ID", false, "Enter the model ID from your provider")}
        </>}
        <FormRow label="Service configuration" subLabel="MyMemory works without an account or key. Other services may require your own account or server. Keys are stored in local plugin settings. Messages are sent to the selected service; API usage may incur charges." />
    </ReactNative.ScrollView>
}
