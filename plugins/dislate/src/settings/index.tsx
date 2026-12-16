import { getAssetIDByName } from "@vendetta/ui/assets"
import { React, ReactNative, stylesheet, constants, NavigationNative, url } from "@vendetta/metro/common"
import { semanticColors } from "@vendetta/ui"
import { Forms } from "@vendetta/ui/components"
import { manifest } from "@vendetta/plugin"
import { useProxy } from "@vendetta/storage"

import { settings } from "../config"
import TargetLang from "./TargetLang"
import TranslatorPage from "./TranslatorPage"
import { providers } from "../api/providers"

const { ScrollView, Text } = ReactNative
const { FormRow, FormSwitchRow } = Forms

const styles = stylesheet.createThemedStyleSheet({
    subheaderText: {
        color: semanticColors.HEADER_SECONDARY,
        textAlign: 'center',
        margin: 10,
        marginBottom: 50,
        letterSpacing: 0.25,
        fontFamily: constants.Fonts.PRIMARY_BOLD,
        fontSize: 14
    }
})

export default () => {
    const navigation = NavigationNative.useNavigation()
    useProxy(settings)

    return (
        <ScrollView>
            <Text style={styles.subheaderText}>Dislate Enhanced · 1.2.1</Text>
            <FormSwitchRow
                label="Auto translate new messages"
                subLabel="Sends new messages in the current channel to your selected service. Skips your own messages. May incur API charges. Does not translate history."
                value={settings.auto_enabled}
                onValueChange={(value) => { settings.auto_enabled = value }}
            />
            <FormSwitchRow
                label={"Immersive Translation"}
                subLabel={"Display both original and translation"}
                leading={<FormRow.Icon source={getAssetIDByName("ic_chat_bubble_filled_24px")} />}
                value={settings.immersive_enabled ?? true} // Default enabled
                onValueChange={(v) => {
                    settings.immersive_enabled = v
                }}
            />

            {settings.translator === 1 && settings.google_paused && <FormRow
                label="Google 自动翻译已暂停"
                subLabel="打开 Translator，完成浏览器验证后测试插件连接；测试成功会解除暂停。"
            />}
            <FormRow
                label={"Translate to"}
                subLabel={settings.target_lang?.toLowerCase()}
                leading={<FormRow.Icon source={getAssetIDByName("ic_activity_24px")} />}
                trailing={() => <FormRow.Arrow />}
                onPress={() => navigation.push("VendettaCustomPage", {
                    title: "Translate to",
                    render: TargetLang,
                })}
            />
            <FormRow
                label={"Translator"}
                subLabel={providers[settings.translator] ?? "Unknown"}
                leading={<FormRow.Icon source={getAssetIDByName("ic_locale_24px")} />}
                trailing={() => <FormRow.Arrow />}
                onPress={() => navigation.push("VendettaCustomPage", {
                    title: "Translator",
                    render: TranslatorPage,
                })}
            />

            <Text style={styles.subheaderText} onPress={() => url.openURL("https://github.com/clashcatcat/dislate-lite-enhanced")}>
                {`Build: (${manifest.hash?.substring(0, 7) ?? "local"})`}
            </Text>
        </ScrollView>
    )
}