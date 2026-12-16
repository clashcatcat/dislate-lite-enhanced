import { findByStoreName } from "@vendetta/metro"
import { FluxDispatcher } from "@vendetta/metro/common"
import { showToast } from "@vendetta/ui/toasts"
import { settings } from "../config"
import { translateMessage, isTranslated } from "../translation"
import { visibleMessages } from "../api/Native"

export default function patchAutoTranslate() {
    const SelectedChannelStore = findByStoreName("SelectedChannelStore")
    const UserStore = findByStoreName("UserStore")
    const MessageStore = findByStoreName("MessageStore")
    let stopped = false, busy = false
    let drainTimer: ReturnType<typeof setTimeout>, pollTimer: ReturnType<typeof setTimeout>
    let cooldown = 0, lastWarning = 0, nextDrainAt = 0
    let selected = "", scrolling = false
    let visible = new Set<string>()
    const queue = new Map<string, any>()
    const processed = new Map<string, string>()
    const channel = () => SelectedChannelStore?.getChannelId?.()
    const keyOf = (message: any) => `${message.channel_id}:${message.id}`
    const stamp = (message: any) => JSON.stringify([message.content, settings.translator, settings.target_lang, settings.mymemory_source, settings.apple_source])
    const eligible = (message: any) => !stopped && settings.auto_enabled
        && !(settings.translator === 1 && settings.google_paused)
        && message.channel_id === channel()
        && (settings.auto_mode !== "visible" || (!scrolling && visible.has(message.id)))
        && message.author?.id !== UserStore?.getCurrentUser?.()?.id
        && message.type === 0 && typeof message.content === "string" && message.content.length <= 4000
        && /\p{L}/u.test(message.content.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|<[^>]+>/g, ""))
    async function allowedNow(message: any) {
        if (!eligible(message)) return false
        if (settings.auto_mode === "visible") {
            const snapshot = await visibleMessages()
            if (!snapshot.supported) return false
            visible = new Set(snapshot.ids)
            scrolling = snapshot.scrolling
        }
        return eligible(message)
    }
    async function drain() {
        if (busy || stopped || Date.now() < cooldown) return
        const next = queue.entries().next().value
        if (!next) return
        queue.delete(next[0])
        const message = MessageStore.getMessage(next[1].channel_id, next[1].id) ?? next[1]
        if (!eligible(message) || isTranslated(message) || processed.get(next[0]) === stamp(message)) {
            drainTimer = setTimeout(drain, 0); return
        }
        busy = true
        const originalStamp = stamp(message)
        try {
            await translateMessage(message, () => allowedNow(message))
            if (eligible(message)) {
                processed.set(next[0], originalStamp)
                if (processed.size > 500) processed.delete(processed.keys().next().value)
            }
        } catch (error) {
            if (!stopped) {
                cooldown = Date.now() + 60000
                queue.clear()
                showToast(`Auto translation paused for 60s: ${error instanceof Error ? error.message : "Service unavailable"}`)
            }
        } finally {
            busy = false
            nextDrainAt = Date.now() + (settings.translator === 6 ? 0 : 1200)
            if (!stopped) drainTimer = setTimeout(drain, Math.max(0, nextDrainAt - Date.now()))
        }
    }
    const enqueue = (message: any) => {
        if (!message || !eligible(message) || isTranslated(message) || processed.get(keyOf(message)) === stamp(message)
            || Date.now() < cooldown || queue.size >= 30) return
        queue.set(keyOf(message), message)
        if (!busy) { clearTimeout(drainTimer); drainTimer = setTimeout(drain, Math.max(100, nextDrainAt - Date.now())) }
    }
    const onMessage = ({ message }: any) => { if (settings.auto_mode !== "visible") enqueue(message) }
    const onChannelSelect = () => { visible.clear(); queue.clear(); selected = "" }
    async function poll() {
        try {
            if (stopped) return
            if (!settings.auto_enabled || settings.auto_mode !== "visible") {
                visible.clear()
                return
            }
            const current = channel()
            if (current !== selected) { selected = current; visible.clear(); queue.clear() }
            const snapshot = await visibleMessages()
            if (stopped || !settings.auto_enabled || settings.auto_mode !== "visible" || current !== channel()) return
            if (!snapshot.supported) throw Error("当前 Discord 的可见消息接口不兼容；不会扫描整个频道。")
            scrolling = Boolean(snapshot.scrolling)
            visible = new Set(snapshot.ids)
            for (const [key, message] of queue) if (!eligible(message)) queue.delete(key)
            if (!scrolling) for (const id of visible) enqueue(MessageStore.getMessage(current, id))
        } catch (error) {
            visible.clear(); queue.clear()
            if (!stopped && Date.now() - lastWarning > 60000) {
                lastWarning = Date.now()
                showToast(error instanceof Error ? error.message : "可见范围接口不可用，需要新版 Distra dylib")
            }
        } finally { if (!stopped) pollTimer = setTimeout(poll, 500) }
    }
    FluxDispatcher.subscribe("MESSAGE_CREATE", onMessage)
    FluxDispatcher.subscribe("CHANNEL_SELECT", onChannelSelect)
    pollTimer = setTimeout(poll, 0)
    return () => {
        stopped = true; clearTimeout(drainTimer); clearTimeout(pollTimer); queue.clear(); visible.clear()
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessage)
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onChannelSelect)
    }
}
