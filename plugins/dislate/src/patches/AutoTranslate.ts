import { findByStoreName } from "@vendetta/metro"
import { FluxDispatcher } from "@vendetta/metro/common"
import { showToast } from "@vendetta/ui/toasts"
import { settings } from "../config"
import { translateMessage } from "../translation"

export default function patchAutoTranslate() {
    const SelectedChannelStore = findByStoreName("SelectedChannelStore")
    const UserStore = findByStoreName("UserStore")
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let busy = false
    let cooldown = 0
    const queue = new Map<string, any>()
    const eligible = (message: any) => !stopped && settings.auto_enabled
        && !(settings.translator === 1 && settings.google_paused)
        && message.channel_id === SelectedChannelStore?.getChannelId?.()
        && message.author?.id !== UserStore?.getCurrentUser?.()?.id
        && message.type === 0 && typeof message.content === "string" && message.content.length <= 4000
        && /\p{L}/u.test(message.content.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|<[^>]+>/g, ""))
    async function drain() {
        if (busy || stopped) return
        const next = queue.entries().next().value
        if (!next) return
        queue.delete(next[0])
        if (!eligible(next[1])) { timer = setTimeout(drain, 0); return }
        busy = true
        try { await translateMessage(next[1], () => eligible(next[1])) }
        catch (error) {
            if (!stopped) {
                cooldown = Date.now() + 60000
                queue.clear()
                showToast(`Auto translation paused for 60s: ${error instanceof Error ? error.message : "Service unavailable"}`)
            }
        } finally {
            busy = false
            if (!stopped) timer = setTimeout(drain, 1200)
        }
    }
    const onMessage = ({ message }: any) => {
        if (!message || !eligible(message) || Date.now() < cooldown || queue.size >= 30) return
        queue.set(`${message.channel_id}:${message.id}`, message)
        // Dispatch completes before reading the MessageStore or updating it.
        if (!busy) { clearTimeout(timer); timer = setTimeout(drain, 100) }
    }
    FluxDispatcher.subscribe("MESSAGE_CREATE", onMessage)
    return () => { stopped = true; clearTimeout(timer); queue.clear(); FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessage) }
}
