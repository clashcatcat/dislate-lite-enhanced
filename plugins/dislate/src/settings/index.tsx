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
import { autoStatusLabel } from "../autoStatus"
import { refreshMessageButtons } from "../patches/MessageButton"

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
            <Text style={styles.subheaderText}>Dislate Enhanced · 1.6.0</Text>
            <FormSwitchRow label="消息下方翻译按钮" subLabel="在末尾显示小号灰色 文ᴬ，点击翻译，再点还原。更新后请退出并重新进入频道。"
                value={settings.message_buttons} onValueChange={(value) => { settings.message_buttons = value; refreshMessageButtons() }} />
            <FormRow label="自动翻译状态（点击恢复）" subLabel={[autoStatusLabel(), settings.auto_pause_reason, settings.auto_last_error].filter(Boolean).join("\n")}
                onPress={() => { settings.auto_resume_nonce = (settings.auto_resume_nonce ?? 0) + 1 }} />
            <FormSwitchRow
                label="自动翻译"
                subLabel="只翻译当前屏幕可见消息，按消息时间从上往下处理；滚动停止后处理新出现的消息。消息会发送给选定服务。"
                value={settings.auto_enabled}
                onValueChange={(value) => { settings.auto_enabled = value }}
            />
            <FormSwitchRow label="仅翻译屏幕可见消息" value={settings.auto_mode === "visible"}
                subLabel="开启：按当前停留位置翻译，滚动后只处理新可见消息。关闭：沿用仅翻译当前频道新收到消息的模式。"
                onValueChange={(value) => { settings.auto_mode = value ? "visible" : "new" }} />
            <FormSwitchRow
                label={"Immersive Translation"}
                subLabel={"Display both original and translation"}
                leading={<FormRow.Icon source={getAssetIDByName("ic_chat_bubble_filled_24px")} />}
                value={settings.immersive_enabled ?? true} // Default enabled
                onValueChange={(v) => {
                    settings.immersive_enabled = v
                }}
            />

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

        </ScrollView>
    )
}
