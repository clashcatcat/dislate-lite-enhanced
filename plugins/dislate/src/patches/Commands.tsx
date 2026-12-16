import { registerCommand } from "@vendetta/commands"
import { ApplicationCommandInputType, ApplicationCommandType, ApplicationCommandOptionType } from "../../../../ApplicationCommandTypes"
import { Codeblock } from "@vendetta/ui/components"
import { showConfirmationAlert } from "@vendetta/ui/alerts"
import { findByProps } from "@vendetta/metro"


import { translateText } from "../api"

const ClydeUtils = findByProps("sendBotMessage")

export default () => registerCommand({
    name: "translate",
    displayName: "translate",
    description: "Send a message using Dislate in any language chosen.",
    displayDescription: "Send a message using Dislate in any language chosen.",
    applicationId: "-1",
    type: ApplicationCommandType.CHAT as number,
    inputType: ApplicationCommandInputType.BUILT_IN_TEXT as number,
    options: [
        {
            name: "text",
            displayName: "text",
            description: "The text/message for Dislate to translate. Please note some formatting of mentions and emojis may break due to the API.",
            displayDescription: "The text/message for Dislate to translate. Please note some formatting of mentions and emojis may break due to the API.",
            type: ApplicationCommandOptionType.STRING as number,
            required: true
        },
        {
            name: "language",
            displayName: "language",
            description: "Target language code, e.g. en, ja, zh-CN or zh-TW. Must be supported by your service.",
            displayDescription: "Target language code, e.g. en, ja, zh-CN or zh-TW. Must be supported by your service.",
            type: ApplicationCommandOptionType.STRING as number,
            required: true
        }
    ],
    async execute(args, ctx) {
        const [text, lang] = args
        try {
            const content = { text: await translateText(text.value, lang.value) }
            return await new Promise((resolve): void => showConfirmationAlert({
                title: "Are you sure you want to send it?",
                content: (
                    <Codeblock>
                        {content.text}
                    </Codeblock>
                    ),
                confirmText: "Yep, send it!",
                onConfirm: () => resolve({ content: content.text }),
                cancelText: "Nope, don't send it",
                onCancel: () => resolve(undefined)
            }))
        } catch (e) {
            // Service errors exclude credentials and message content.
            return ClydeUtils.sendBotMessage(ctx.channel.id, e instanceof Error ? e.message : "Failed to translate message")
        }
    }
})