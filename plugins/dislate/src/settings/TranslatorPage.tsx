import { React, ReactNative, url } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { providers } from "../api/providers"
import Google, { GOOGLE_CHECK_URL } from "../api/GTranslate"
import { callNative } from "../api/Native"
import { showToast } from "@vendetta/ui/toasts"
const { FormRow, FormInput } = Forms
export default () => {
    useProxy(settings)
    const [testingGoogle, setTestingGoogle] = React.useState(false)
    const testGoogle = async () => {
        if (testingGoogle) return
        setTestingGoogle(true)
        try {
            await Google.translate("Hello", "en", "zh-CN")
            showToast("Google 插件连接正常；若自动翻译总开关已开启，将恢复处理新消息。")
        } catch (error) {
            showToast(error instanceof Error ? error.message : "Google 插件连接测试失败")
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
                subLabel="遇到验证页、403 或 429 时暂停 Google 自动翻译，直到实际请求成功。冷却至少 60 秒；不会自动重复尝试。" />
            <FormRow label="在浏览器打开 Google 验证页"
                subLabel="使用固定示例 Hello，不发送聊天内容。请保持与 Discord 相同的网络；若出现人机验证，请手动完成后返回。浏览器会话能否用于插件，需下面的测试确认。"
                onPress={() => {
                    try {
                        Promise.resolve(url.openURL(GOOGLE_CHECK_URL)).catch(() => showToast("无法打开浏览器，请检查系统链接设置。"))
                    } catch { showToast("无法打开浏览器，请检查系统链接设置。") }
                }} />
            <FormRow label={testingGoogle ? "正在测试 Google…" : "测试插件连接并恢复"}
                subLabel="直接从插件发送 Hello 测试，跳过译文缓存；成功后解除 Google 暂停状态。若仍处于 60 秒冷却，请稍后再试。"
                disabled={testingGoogle} onPress={testGoogle} />
            <FormRow label="请求保护"
                subLabel="请求至少间隔 1.5 秒，相同文本缓存 15 分钟。浏览器验证后仍失败时，请选其他服务，或使用正式翻译 API。" />
        </>}
        {settings.translator === 2 && <FormRow label="Azure has a free F0 tier"
            subLabel="The official free tier still requires an Azure account and API key. Select F0 when creating your Translator resource." />}
        {settings.translator === 6 && <>
            {input("apple_source", "Apple 源语言（auto 自动识别）", false, "auto")}
            {input("apple_prepare_source", "准备语言包的源语言", false, "en")}
            <FormRow label="准备 Apple 翻译语言包" subLabel="按系统提示确认下载。默认准备英语到当前目标语言；多语言频道需要分别准备相应语言对。"
                onPress={async () => {
                    try {
                        await callNative("translation.prepare", { source: settings.apple_prepare_source?.trim() || "en", target: settings.target_lang }, 180000)
                        showToast("Apple 翻译语言包已准备")
                    } catch (error) { showToast(error instanceof Error ? error.message : "语言包准备失败") }
                }} />
            <FormRow label="检查 Apple 原生支持" subLabel="需要带 Apple 翻译桥接的 Distra dylib 和 iOS 26+；翻译消息时不会自动弹出语言包下载窗口。"
                onPress={async () => {
                    try {
                        const info = await callNative<{ supported: boolean }>("translation.info")
                        showToast(info.supported ? "Apple 原生翻译可用" : "系统版本不支持，需要 iOS 26+")
                    } catch (error) { showToast(error instanceof Error ? error.message : "原生桥接不可用") }
                }} />
        </>}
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
