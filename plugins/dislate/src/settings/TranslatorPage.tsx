import { React, ReactNative } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { providers } from "../api/providers"
const { FormRow, FormInput } = Forms
export default () => {
    useProxy(settings)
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
        <FormRow label="Service configuration" subLabel="New services require your own account or server. Keys are stored in local plugin settings. Messages are sent to the selected service; API usage may incur charges." />
    </ReactNative.ScrollView>
}
