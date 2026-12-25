import { React, ReactNative } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { providers } from "../api/providers"
import BilibiliModels from "./BilibiliModels"
const { FormRow, FormInput, FormSwitchRow } = Forms
export default () => {
    useProxy(settings)
    const input = (field: string, title: string, secret = false, placeholder = "") => <FormInput
        key={field} title={title} placeholder={placeholder} value={settings[field] ?? ""}
        secureTextEntry={secret} autoCapitalize="none" autoCorrect={false}
        onChange={(value: string) => settings[field] = value}
    />
    return <ReactNative.ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {providers.map((name, index) => index === 1 || index === 6 ? null : <FormRow key={name} label={name}
            subLabel={settings.translator === index ? "Selected" : undefined}
            onPress={() => { settings.translator = index }} />)}
        {settings.translator === 7 && <FormRow label="Google Translate"
            subLabel="免 Key，自动识别源语言。支持手动和可见消息自动翻译。" />}
        {settings.translator === 8 && <FormRow label="B 站 Index-Translate"
            subLabel="免费公共 API，无需 Key、登录或自建服务器。消息会发送到 B 站翻译服务；繁简中文按目标语言区分。支持现有自动翻译；未返回源语言时显示 🌐。公共服务可能限流或超时。" />}
        {settings.translator === 8 && <BilibiliModels />}
        {settings.translator === 8 && <FormSwitchRow label="两条并行预取（实验）"
            subLabel="默认关闭。最多两条并行、仍按从上到下显示，启动间隔不少于 1.5 秒。可能减少多条消息排队，也可能增加服务端等待；如果变慢或限流请关闭。"
            value={settings.bili_parallel} onValueChange={(value: boolean) => { settings.bili_parallel = value }} />}
        {settings.translator === 2 && <>
            {input("azure_key", "Azure API key", true)}
            {input("azure_region", "Azure region (if required)", false, "eastasia")}
        </>}
        {settings.translator === 2 && <FormRow label="Azure has a free F0 tier"
            subLabel="The official free tier still requires an Azure account and API key. Select F0 when creating your Translator resource." />}
        {settings.translator === 5 && <>
            {input("mymemory_source", "MyMemory source language (default: en)", false, "en")}
            <FormRow label="Free, no API key required" subLabel="Default: English (en). Use ja for Japanese, or auto for detection. Use auto for Unbound-style detection (experimental); use en or ja if unsupported. Anonymous quota: 5,000 characters/day. Long messages are split into requests of up to 500 UTF-8 bytes." />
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
