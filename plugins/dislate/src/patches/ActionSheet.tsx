import { findByProps, findByStoreName } from "@vendetta/metro"
import { React, ReactNative, stylesheet } from "@vendetta/metro/common"
import { before, after } from "@vendetta/patcher"
import { semanticColors } from "@vendetta/ui"
import { getAssetIDByName } from "@vendetta/ui/assets"
import { Forms } from "@vendetta/ui/components"
import { findInReactTree } from "@vendetta/utils"
import { isTranslated, translateMessage, revertMessage } from "../translation"


import { showToast } from "@vendetta/ui/toasts"
import { logger } from "@vendetta"

const LazyActionSheet = findByProps("openLazy", "hideActionSheet")
const ActionSheetRow = findByProps("ActionSheetRow")?.ActionSheetRow ?? Forms.FormRow
const MessageStore = findByStoreName("MessageStore")

const styles = stylesheet.createThemedStyleSheet({
    iconComponent: {
        width: 24,
        height: 24,
        tintColor: semanticColors.INTERACTIVE_NORMAL
    }
})



export default () => before("openLazy", LazyActionSheet, ([component, key, msg]) => {
    const message = msg?.message
    if (key !== "MessageLongPressActionSheet" || !message) return

    component.then((instance: any) => {
        const unpatch = after("default", instance, (_: any, component: any) => {
            React.useEffect(() => () => { unpatch() }, [])

            // Safely locate action sheet row groups to prevent Metro index crashes
            const groups: any[] = findInReactTree(
                component,
                (c: any) => Array.isArray(c) && c[0]?.type?.name === "ActionSheetRowGroup"
            )

            const originalMessage = MessageStore.getMessage(
                message.channel_id,
                message.id
            )
            if (!originalMessage?.content && !message.content) return

            const current = originalMessage ?? message
            const translateType = isTranslated(current) ? "Revert" : "Translate"
            const icon = getAssetIDByName("LanguageIcon")
            const translate = async () => {
                LazyActionSheet.hideActionSheet()
                try {
                    if (isTranslated(current)) revertMessage(current)
                    else await translateMessage(current)
                } catch (e) {
                    showToast(e instanceof Error ? e.message : "Failed to translate message", getAssetIDByName("Small"))
                }
            }

            const translateRow = React.createElement(ActionSheetRow, {
                label: `${translateType} Message`,
                icon: React.createElement(ActionSheetRow.Icon, {
                    source: icon,
                    IconComponent: () => (
                        <ReactNative.Image
                            resizeMode="cover"
                            style={styles.iconComponent}
                            source={icon}
                        />
                    )
                }),
                onPress: translate
            })

            // Inject into the first valid ActionSheetRow array inside groups
            if (groups?.length) {
                for (let gi = 0; gi < groups.length; gi++) {
                    const groupChildren: any[] = findInReactTree(
                        groups[gi],
                        (c: any) => Array.isArray(c) && c.some((child: any) => child?.type?.name === "ActionSheetRow")
                    )
                    if (groupChildren) {
                        groupChildren.unshift(translateRow)
                        return
                    }
                }
            }

            // Fallback injection if tree searching fails
            const buttons = findInReactTree(component, (x: any) => Array.isArray(x) && x[0]?.type?.name === "ActionSheetRow")
            if (buttons) {
                buttons.unshift(translateRow)
            }
        })
    }).catch((err: any) => {
        logger.error("[Translate] Failed to open LazyActionSheet:", err)
    })
})
