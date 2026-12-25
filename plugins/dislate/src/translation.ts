import { findByStoreName } from "@vendetta/metro"
import { FluxDispatcher } from "@vendetta/metro/common"
import { settings } from "./config"
import { translateTextResult } from "./api"
import { formatTranslation } from "./formatTranslation"
const MessageStore = findByStoreName("MessageStore")
const ChannelStore = findByStoreName("ChannelStore")
const cache = new Map<string, { original: string, rendered: string }>()
const pending = new Set<string>()
const manuallyRestored = new Map<string, string>()
let generation = 0
const keyOf = (message: any) => `${message.channel_id}:${message.id}`
export const isTranslated = (message: any) => cache.get(keyOf(message))?.rendered === message.content
export const isManuallyRestored = (message: any) => manuallyRestored.get(keyOf(message)) === message.content
function update(message: any, content: string) {
    FluxDispatcher.dispatch({ type: "MESSAGE_UPDATE", message: { id: message.id, channel_id: message.channel_id,
        guild_id: ChannelStore.getChannel(message.channel_id)?.guild_id, content }, log_edit: false, otherPluginBypass: true })
}
export async function translateMessage(message: any, allowed: () => boolean | Promise<boolean> = () => true,
    beforeDisplay: () => Promise<void> = () => Promise.resolve()) {
    const key = keyOf(message)
    if (pending.has(key)) return "pending"
    const current = MessageStore.getMessage(message.channel_id, message.id)
    if (!current?.content || isTranslated(current)) return "skipped"
    const original = current.content
    manuallyRestored.delete(key)
    const version = generation
    const target = settings.target_lang
    const provider = settings.translator
    const model = settings.bili_model
    pending.add(key)
    try {
        if (!await allowed() || version !== generation) return "skipped"
        const { text, source } = await translateTextResult(original, target)
        await beforeDisplay()
        if (!await allowed() || version !== generation || settings.translator !== provider || settings.target_lang !== target
            || (provider === 8 && settings.bili_model !== model)
            || MessageStore.getMessage(message.channel_id, message.id)?.content !== original) return "skipped"
        if (text.trim() === original.trim()) return "unchanged"
        const rendered = formatTranslation(original, text, source, target, settings.immersive_enabled)
        cache.set(key, { original, rendered })
        if (cache.size > 500) {
            const oldest = cache.keys().next().value
            const entry = cache.get(oldest)
            const [channel_id, id] = oldest.split(":")
            if (MessageStore.getMessage(channel_id, id)?.content === entry.rendered) update({ channel_id, id }, entry.original)
            cache.delete(oldest)
        }
        update(current, rendered)
        return "translated"
    } finally { pending.delete(key) }
}
export function revertMessage(message: any) {
    const key = keyOf(message)
    const entry = cache.get(key)
    if (entry && MessageStore.getMessage(message.channel_id, message.id)?.content === entry.rendered) {
        manuallyRestored.set(key, entry.original)
        if (manuallyRestored.size > 500) manuallyRestored.delete(manuallyRestored.keys().next().value)
        update(message, entry.original)
    }
    cache.delete(key)
}
export function clearTranslations() {
    generation++
    for (const [key, entry] of cache) {
        const [channel_id, id] = key.split(":")
        if (MessageStore.getMessage(channel_id, id)?.content === entry.rendered) update({ channel_id, id }, entry.original)
    }
    cache.clear()
    pending.clear()
    manuallyRestored.clear()
}
