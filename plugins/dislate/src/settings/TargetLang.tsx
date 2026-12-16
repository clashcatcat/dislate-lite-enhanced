import { getAssetIDByName } from "@vendetta/ui/assets"
import { React, ReactNative } from "@vendetta/metro/common"
import { Forms, Search } from "@vendetta/ui/components"
import { showToast } from "@vendetta/ui/toasts"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { DeepLLangs, GTranslateLangs } from "../lang"

const { FormRow, FormInput } = Forms
const { ScrollView } = ReactNative

export default () => {
    useProxy(settings)
    const [query, setQuery] = React.useState("")
    const [custom, setCustom] = React.useState(settings.target_lang)
    if (settings.translator == 0) {
        return (<ScrollView style={{ flex: 1 }}>
            <FormInput title="Custom target language code" placeholder="zh-CN, zh-TW, ja, en…"
                value={custom} autoCapitalize="none" autoCorrect={false} onChange={setCustom} />
            <FormRow label="Save custom language code" onPress={() => {
                if (!/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,8})?$/.test(custom.trim())) return showToast("Enter a language code such as zh-CN")
                settings.target_lang = custom.trim()
                showToast("Target language saved")
            }} />
            <Search
                style={{ padding: 15 }}
                placeholder="Search Language"
                onChangeText={(text: string) => {
                    setQuery(text)
                }}
            />
            {
                Object.entries(DeepLLangs).filter(([key, value]) => key.toLowerCase().includes(query.toLowerCase())).map(([key, value]) => <FormRow
                    label={key}
                    trailing={() => <FormRow.Arrow />}
                    onPress={() => {
                        if (settings.target_lang == value) return
                        settings.target_lang = value
                        showToast(`Saved ToLang to ${key}`, getAssetIDByName("check"))
                    }}
                />)
            }
        </ScrollView>)
    } else {
        return (<ScrollView style={{ flex: 1 }}>
            <FormInput title="Custom target language code" placeholder="zh-CN, zh-TW, ja, en…"
                value={custom} autoCapitalize="none" autoCorrect={false} onChange={setCustom} />
            <FormRow label="Save custom language code" onPress={() => {
                if (!/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,8})?$/.test(custom.trim())) return showToast("Enter a language code such as zh-CN")
                settings.target_lang = custom.trim()
                showToast("Target language saved")
            }} />
            <Search
                style={{ padding: 15 }}
                placeholder="Search Language"
                onChangeText={(text: string) => {
                    setQuery(text)
                }}
            />
            {
                Object.entries(GTranslateLangs).filter(([key, value]) => key.toLowerCase().includes(query.toLowerCase())).map(([key, value]) => <FormRow
                    label={key}
                    trailing={() => <FormRow.Arrow />}
                    onPress={() => {
                        if (settings.target_lang == value) return
                        settings.target_lang = value
                        showToast(`Saved ToLang to ${key}`, getAssetIDByName("check"))
                    }}
                />)
            }
        </ScrollView>)
    }
}