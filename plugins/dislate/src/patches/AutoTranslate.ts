import { findByStoreName } from "@vendetta/metro"
import { FluxDispatcher } from "@vendetta/metro/common"
import { showToast } from "@vendetta/ui/toasts"
import { settings } from "../config"
import { translateMessage, isTranslated, isManuallyRestored } from "../translation"
import { visibleMessages } from "../api/Native"
import { translationError, isTranslationError } from "../api/Errors"
import { saveAutoFailure, setAutoStatus } from "../autoStatus"
import { compareMessageIds } from "../messageOrder"

export default function patchAutoTranslate() {
    const SelectedChannelStore = findByStoreName("SelectedChannelStore")
    const UserStore = findByStoreName("UserStore")
    const MessageStore = findByStoreName("MessageStore")
    let stopped = false, paused = false, pauseKind = ""
    let epoch = 0, signature = "", failures = 0, retryAt = 0, nextDrainAt = 0, notified = ""
    let job: { epoch: number } | undefined
    let drainTimer: ReturnType<typeof setTimeout>, pollTimer: ReturnType<typeof setTimeout>
    let selected = "", scrolling = false
    let visible = new Set<string>()
    const queue = new Map<string, any>()
    const processed = new Map<string, string>()
    const skipped = new Map<string, string>()
    const channel = () => SelectedChannelStore?.getChannelId?.()
    const keyOf = (message: any) => `${message.channel_id}:${message.id}`
    const stamp = (message: any) => JSON.stringify([message.content, settings.translator, settings.target_lang, settings.mymemory_source, settings.bili_model])
    const configSignature = () => JSON.stringify([settings.auto_enabled, settings.auto_mode, settings.translator,
        settings.target_lang, settings.mymemory_source, settings.bili_parallel, settings.bili_model, settings.azure_key, settings.azure_region,
        settings.libre_url, settings.libre_key, settings.ai_url, settings.ai_key, settings.ai_model, settings.auto_resume_nonce])
    function syncConfig() {
        const current = configSignature()
        if (signature !== current) {
            signature = current; epoch++; job = undefined
            paused = false; pauseKind = ""; failures = 0; retryAt = 0; nextDrainAt = 0; notified = ""
            queue.clear(); visible.clear(); processed.clear(); skipped.clear()
            clearTimeout(drainTimer)
            setAutoStatus(settings.auto_enabled ? "idle" : "off")
        }
    }
    const eligible = (message: any) => Boolean(message) && !stopped && !paused && settings.auto_enabled
        && message.channel_id === channel()
        && (settings.auto_mode !== "visible" || (!scrolling && visible.has(message.id)))
        && message.author?.id !== UserStore?.getCurrentUser?.()?.id
        && !isManuallyRestored(message)
        // Replies have their own message type, despite containing ordinary user text.
        && (message.type === 0 || message.type === 19) && typeof message.content === "string" && message.content.length <= 4000
        && /\p{L}/u.test(message.content.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|<[^>]+>/g, ""))
    async function allowedNow(message: any, version: number) {
        syncConfig()
        if (version !== epoch || !eligible(message)) return false
        if (settings.auto_mode === "visible") {
            const snapshot = await visibleMessages()
            syncConfig()
            if (version !== epoch || stopped) return false
            if (!snapshot.supported) throw translationError("当前 Discord 的可见消息接口不兼容；不会扫描整个频道。", "bridge")
            visible = new Set(snapshot.ids); scrolling = snapshot.scrolling
        }
        return version === epoch && eligible(message)
    }
    function scheduleDrain() {
        clearTimeout(drainTimer)
        if (!stopped && !paused && !job && queue.size) {
            drainTimer = setTimeout(drain, Math.max(100, nextDrainAt - Date.now(), retryAt - Date.now()))
        }
    }
    function fail(error: unknown, viewport: boolean, message?: any) {
        const failure = saveAutoFailure(error, viewport)
        const fingerprint = `${failure.kind}:${failure.detail}`
        if (notified !== fingerprint) {
            notified = fingerprint
            showToast("自动翻译遇到问题，请在插件设置查看自动翻译状态")
        }
        if (failure.kind === "message" && message) {
            skipped.set(keyOf(message), stamp(message))
            if (skipped.size > 500) skipped.delete(skipped.keys().next().value)
            setAutoStatus("idle", 0, "已跳过一条无法翻译的消息，其他可见消息继续处理。")
            return
        }
        if (["config", "bridge", "quota", "blocked"].includes(failure.kind)) {
            paused = true; pauseKind = failure.kind; queue.clear(); retryAt = 0
            setAutoStatus("paused", 0, failure.kind === "bridge" ? "宿主接口不可用。请查看完整错误并检查或更新 Distra dylib，然后点击重新检查并恢复。"
                : failure.kind === "quota" ? "翻译服务额度已用完。请等待额度恢复或选择其他服务。"
                : failure.kind === "blocked" ? "当前服务拒绝请求，请稍后重试或选择其他服务。"
                : "翻译服务配置有误。修改配置后会自动重新检查，也可以点击重新检查并恢复。")
            return
        }
        failures++
        if (failures >= 3) {
            paused = true; pauseKind = "retries"; queue.clear(); retryAt = 0
            setAutoStatus("paused", 0, "连续失败 3 次，已停止自动重试。请查看完整错误，修复后点击重新检查并恢复。")
            return
        }
        const delay = Math.max(failure.retryAfterMs, failure.kind === "rate" ? 60000 * 2 ** (failures - 1) : 5000 * 2 ** (failures - 1))
        retryAt = Date.now() + delay
        if (message && eligible(message)) queue.set(keyOf(message), message)
        setAutoStatus("backoff", retryAt, `暂时${failure.kind === "rate" ? "限流" : "连接失败"}，等待后自动重试；连续失败最多 3 次。`)
    }
    async function drain() {
        syncConfig()
        if (stopped || paused || job || Date.now() < retryAt) { scheduleDrain(); return }
        const selected = [...queue.entries()].sort((left, right) => compareMessageIds(left[1].id, right[1].id)).slice(0, settings.translator === 8 && settings.bili_parallel ? 2 : 1)
        const batch = selected.flatMap(([key, queued]) => {
            queue.delete(key)
            const message = MessageStore.getMessage(queued.channel_id, queued.id) ?? queued
            return eligible(message) && !isTranslated(message) && processed.get(key) !== stamp(message) && skipped.get(key) !== stamp(message)
                ? [{ key, message, stamp: stamp(message) }] : []
        })
        if (!batch.length) { if (queue.size) scheduleDrain(); return }
        const active = { epoch }; job = active
        setAutoStatus("running")
        try {
            let previous = Promise.resolve()
            const requests = batch.map(({ message }) => {
                const waitForPrevious = previous
                const request = translateMessage(message, () => allowedNow(message, active.epoch), () => waitForPrevious)
                previous = request.then(() => undefined, () => undefined)
                return request
            })
            const outcomes = await Promise.allSettled(requests)
            syncConfig()
            if (stopped || active.epoch !== epoch) return
            let failed = false, succeeded = false
            for (let index = 0; index < batch.length; index++) {
                const { key, message, stamp: originalStamp } = batch[index]
                const result = outcomes[index]
                if (result.status === "rejected") { failed = true; fail(result.reason, false, message); continue }
                const outcome = result.value
                if (outcome === "pending" && eligible(message)) queue.set(key, message)
                if ((outcome === "translated" || outcome === "unchanged") && eligible(message)) {
                    succeeded = true; processed.set(key, originalStamp)
                    if (processed.size > 500) processed.delete(processed.keys().next().value)
                }
            }
            // A sibling success must never clear the other's 429/config pause.
            if (!failed) {
                if (succeeded) { failures = 0; retryAt = 0 }
                setAutoStatus("idle")
            }
        } catch (error) {
            syncConfig()
            if (!stopped && active.epoch === epoch) fail(error, false, batch[0].message)
        } finally {
            if (job === active) {
                job = undefined
                // These providers already serialize and pace requests themselves.
                // Do not add another post-response delay to their own rate limiter.
                nextDrainAt = Date.now() + ([5, 7, 8].includes(settings.translator) ? 0 : 1200)
                scheduleDrain()
            }
        }
    }
    const enqueue = (message: any) => {
        if (!eligible(message) || isTranslated(message) || processed.get(keyOf(message)) === stamp(message)
            || skipped.get(keyOf(message)) === stamp(message) || queue.size >= 30) return
        queue.set(keyOf(message), message)
        scheduleDrain()
    }
    const onMessage = ({ message }: any) => { syncConfig(); if (settings.auto_mode !== "visible") enqueue(message) }
    const onChannelSelect = () => { epoch++; job = undefined; visible.clear(); queue.clear(); selected = ""; clearTimeout(drainTimer) }
    async function poll() {
        syncConfig()
        const version = epoch
        try {
            if (stopped || paused || !settings.auto_enabled || settings.auto_mode !== "visible" || Date.now() < retryAt) return
            const current = channel()
            if (current !== selected) { selected = current; visible.clear(); queue.clear() }
            const snapshot = await visibleMessages()
            syncConfig()
            if (stopped || paused || version !== epoch || !settings.auto_enabled || settings.auto_mode !== "visible" || current !== channel()) return
            if (!snapshot.supported || !Array.isArray(snapshot.ids)) throw translationError("当前 Discord 的可见消息接口不兼容；不会扫描整个频道。", "bridge")
            scrolling = Boolean(snapshot.scrolling); visible = new Set(snapshot.ids)
            for (const [key, message] of queue) if (!eligible(message)) queue.delete(key)
            if (!scrolling) for (const id of [...visible].sort(compareMessageIds)) enqueue(MessageStore.getMessage(current, id))
        } catch (error) {
            syncConfig()
            if (!stopped && version === epoch) { visible.clear(); queue.clear(); fail(error, true) }
        } finally { if (!stopped) pollTimer = setTimeout(poll, 500) }
    }
    syncConfig()
    FluxDispatcher.subscribe("MESSAGE_CREATE", onMessage)
    FluxDispatcher.subscribe("CHANNEL_SELECT", onChannelSelect)
    pollTimer = setTimeout(poll, 0)
    return () => {
        stopped = true; epoch++; clearTimeout(drainTimer); clearTimeout(pollTimer); queue.clear(); visible.clear()
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessage)
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onChannelSelect)
    }
}
