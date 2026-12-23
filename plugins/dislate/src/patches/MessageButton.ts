import { findByName, findByProps, findByStoreName } from "@vendetta/metro"
import { FluxDispatcher, ReactNative } from "@vendetta/metro/common"
import { after, instead } from "@vendetta/patcher"
import { showToast } from "@vendetta/ui/toasts"
import { settings } from "../config"
import { visibleMessages } from "../api/Native"
import { isTranslated, revertMessage, translateMessage } from "../translation"

const ACTION = "dislate.message.translate"
let refresh = () => {}
export function refreshMessageButtons() { refresh() }

export default function patchMessageButton() {
    const RowManager = findByName("RowManager")
    const ChatManager = findByName("ChatManager")
    const handlers = findByProps("MessagesHandlers")
    const MessageStore = findByStoreName("MessageStore")
    const SelectedChannelStore = findByStoreName("SelectedChannelStore")
    if (typeof RowManager?.prototype?.generate !== "function" || typeof ChatManager?.prototype?.determineChangeType !== "function"
        || typeof handlers?.MessagesHandlers !== "function") return () => {}

    let running = true
    const busy = new Set<string>()
    const redraws = new Set<string>()
    const instances = new Map<any, { original: Function, wrapped: Function }>()
    const channel = () => SelectedChannelStore?.getChannelId?.()
    const keyOf = (message: any) => `${message.channel_id}:${message.id}`
    const canTranslate = (message: any) => message && [0, 19].includes(message.type)
        && typeof message.content === "string" && /\p{L}/u.test(message.content)

    function redraw(channelId: string, id: string) {
        const message = MessageStore.getMessage(channelId, id)
        if (!message) return
        redraws.add(id)
        // Same local content, only to rebuild the native row; no server edit or message send.
        FluxDispatcher.dispatch({ type: "MESSAGE_UPDATE", message: { id, channel_id: channelId, content: message.content, author: message.author },
            log_edit: false, otherPluginBypass: true })
    }
    async function refreshVisible() {
        const channelId = channel()
        try {
            const snapshot = await visibleMessages()
            if (!running || channel() !== channelId || !snapshot.supported) return
            for (const id of snapshot.ids) redraw(channelId, id)
        } catch { /* An older host still adds buttons as message rows are next generated. */ }
    }
    refresh = () => { void refreshVisible() }

    async function activate(channelId: string, id: string) {
        const message = MessageStore.getMessage(channelId, id)
        if (!running || !settings.message_buttons || channel() !== channelId || !canTranslate(message) || busy.has(keyOf(message))) return
        if (isTranslated(message)) { revertMessage(message); return }
        const key = keyOf(message)
        busy.add(key); redraw(channelId, id)
        try {
            const outcome = await translateMessage(message, () => running && channel() === channelId)
            if (running && outcome === "unchanged") showToast("译文与原文相同")
        } catch (error) {
            if (running) showToast(error instanceof Error ? error.message : "翻译失败，请稍后再试")
        } finally {
            busy.delete(key)
            if (running) redraw(channelId, id)
        }
    }
    function tapData(event: any) {
        for (const candidate of [event?.data, event?.target, event?.tapLinkData?.data, event?.tapLinkData, event]) {
            if (candidate?.action === ACTION) return candidate
        }
    }
    const unpatchHandlers = after("MessagesHandlers", handlers, (_args, instance) => {
        if (!running || typeof instance?.handleTapLink !== "function" || instances.has(instance)) return
        const original = instance.handleTapLink
        const wrapped = function (this: unknown, ...args: any[]) {
            const data = tapData(args[0]?.nativeEvent ?? args[0])
            if (!data) return original.apply(this, args)
            // Consume only our own button; never navigate to an external URL.
            if (typeof data.messageChannelId === "string" && typeof data.messageId === "string") void activate(data.messageChannelId, data.messageId)
        }
        instance.handleTapLink = wrapped
        instances.set(instance, { original, wrapped })
    })
    const tapModule = findByProps("handleMessagesTapLink")
    const unpatchTap = typeof tapModule?.handleMessagesTapLink === "function" ? instead("handleMessagesTapLink", tapModule, (args, original) => {
        const data = tapData(args[0]?.tapLinkData ?? args[0]?.nativeEvent ?? args[0])
        if (!data) return original(...args)
        if (typeof data.messageChannelId === "string" && typeof data.messageId === "string") void activate(data.messageChannelId, data.messageId)
    }) : () => {}
    const unpatchChanges = after("determineChangeType", ChatManager.prototype, ([input], result) => {
        if (result === 0 && redraws.has(input?.message?.id)) return 2
    })
    const unpatchRows = after("generate", RowManager.prototype, ([input], row) => {
        if (!running || !settings.message_buttons || input?.rowType !== 1 || !row?.message || !Array.isArray(row.message.content)) return
        const id = input.message?.id ?? row.message.id
        const channelId = input.message?.channel_id ?? row.message.channelId
        const message = typeof id === "string" && typeof channelId === "string" ? MessageStore.getMessage(channelId, id) : undefined
        if (!canTranslate(message) || row.message.content.some((node: any) => node?.target?.action === ACTION)) return
        const label = busy.has(keyOf(message)) ? "⋯" : isTranslated(message) ? "文ᴬ ↶" : "文ᴬ"
        row.message = { ...row.message, content: [...row.message.content, { type: "text", content: "\n" }, {
            type: "link", content: [{ type: "text", content: label }],
            target: { action: ACTION, messageId: id, messageChannelId: channelId,
                linkColor: ReactNative.processColor?.("#8E9297") ?? -7433577, medium: false }
        }] }
    })
    // Existing rows update now; existing handler objects are picked up after reopening the channel.
    void refreshVisible()
    const expiry = setInterval(() => redraws.clear(), 1500)
    return () => {
        running = false; refresh = () => {}
        clearInterval(expiry)
        unpatchRows(); unpatchHandlers(); unpatchTap()
        for (const [instance, { original, wrapped }] of instances) if (instance.handleTapLink === wrapped) instance.handleTapLink = original
        instances.clear(); busy.clear()
        const channelId = channel()
        return visibleMessages().then(snapshot => {
            if (snapshot.supported && channel() === channelId) for (const id of snapshot.ids) redraw(channelId, id)
        }).catch(() => {}).finally(() => new Promise<void>(resolve => setTimeout(() => {
            unpatchChanges(); redraws.clear(); resolve()
        }, 250)))
    }
}
