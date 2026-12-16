import { settings } from "./config"
import { classifyFailure } from "./api/Errors"

export function setAutoStatus(status: string, retryAt = 0, reason = "") {
    if (settings.auto_status !== status) settings.auto_status = status
    if (settings.auto_retry_at !== retryAt) settings.auto_retry_at = retryAt
    if (settings.auto_pause_reason !== reason) settings.auto_pause_reason = reason
}
export function saveAutoFailure(error: unknown, viewport = false) {
    const failure = classifyFailure(error, viewport)
    let detail = failure.detail
    for (const secret of [settings.azure_key, settings.libre_key, settings.ai_key]) {
        const value = secret?.trim()
        if (value) detail = detail.split(value).join("[已隐藏密钥]")
    }
    settings.auto_last_error = detail.slice(0, 6000)
    settings.auto_error_kind = failure.kind
    settings.auto_error_at = Date.now()
    return failure
}
export function autoStatusLabel(now = Date.now()) {
    const status = settings.auto_status
    if (!settings.auto_enabled) return "自动翻译已关闭"
    if (status === "backoff") return `等待重试，约 ${Math.max(0, Math.ceil(((settings.auto_retry_at ?? 0) - now) / 1000))} 秒`
    if (status === "paused") return "自动翻译已暂停，点击查看完整原因"
    if (status === "running") return "自动翻译运行中"
    return "等待可见消息或新消息"
}
