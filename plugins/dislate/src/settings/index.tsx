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
import { visibleMessages } from "../api/Native"
import AutoStatus from "./AutoStatus"
import { autoStatusLabel } from "../autoStatus"
import { showToast } from "@vendetta/ui/toasts"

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
            <Text style={styles.subheaderText}>Dislate Enhanced · 1.5.2</Text>
            <FormRow label="自动翻译状态与完整错误" subLabel={autoStatusLabel()}
                onPress={() => navigation.push("VendettaCustomPage", { title: "自动翻译诊断", render: AutoStatus })} />
            <FormSwitchRow
                label="自动翻译"
                subLabel="默认只翻译当前屏幕可见的聊天消息，滚动停止后处理新出现的消息。需要新版 Distra dylib；消息会发送给选定服务。"
                value={settings.auto_enabled}
                onValueChange={(value) => { settings.auto_enabled = value }}
            />
            <FormSwitchRow label="仅翻译屏幕可见消息" value={settings.auto_mode === "visible"}
                subLabel="开启：按当前停留位置翻译，滚动后只处理新可见消息。关闭：沿用仅翻译当前频道新收到消息的模式。"
                onValueChange={(value) => { settings.auto_mode = value ? "visible" : "new" }} />
            <FormRow label="检查可见范围接口" subLabel="若宿主不支持，将明确提示，不会退回扫描整个频道。"
                onPress={async () => {
                    try {
                        const result = await visibleMessages()
                        showToast(result.supported ? `可见范围接口可用，当前 ${result.ids.length} 条消息` : "当前 Discord 原生消息接口不兼容")
                    } catch (error) {
                        showToast(error instanceof Error ? error.message : "可见范围接口不可用")
                    }
                }} />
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
                subLabel="打开 Translator，在 App 内完成同会话验证并测试连接；测试成功后解除暂停。"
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
