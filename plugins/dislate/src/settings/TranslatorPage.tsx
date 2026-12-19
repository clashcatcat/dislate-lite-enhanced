import { React, ReactNative, url } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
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
        {providers.map((name, index) => <FormRow key={name} label={name}
            subLabel={settings.translator === index ? "Selected" : undefined}
            onPress={() => { settings.translator = index }} />)}
        {settings.translator === 2 && <>
            {input("azure_key", "Azure API key", true)}
            {input("azure_region", "Azure region (if required)", false, "eastasia")}
        </>}
        {settings.translator === 1 && <>
            <FormRow label={settings.google_paused ? "Google 自动翻译已暂停" : "Google 连接与验证"}
                subLabel="翻译、App 内验证和连接测试经过同一个持久化 WKWebView。遇到校验时暂停，由你手动处理；限流时遵守服务端等待时间。" />
            <FormRow label="在 App 内打开 Google 手动验证"
                subLabel="需要 0.1.4-viewport.3 宿主。保留当前校验页；若没有校验则打开 Hello 示例。此窗口与所有 Google 翻译请求共用同一个 WebView，关闭后请测试连接。"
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
