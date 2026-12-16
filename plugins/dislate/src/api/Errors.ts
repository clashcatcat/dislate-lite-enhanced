export type FailureKind = "rate" | "quota" | "config" | "network" | "message" | "blocked" | "bridge"
export interface TranslationError extends Error { kind: FailureKind, retryAfterMs: number }
export function translationError(message: string, kind: FailureKind, retryAfterMs = 0): TranslationError {
    // Avoid subclassing built-ins: older Vendetta build helpers cannot emit Error subclasses reliably.
    const error = new Error(message) as TranslationError
    error.name = "TranslationError"
    error.kind = kind
    error.retryAfterMs = retryAfterMs
    return error
}
export function isTranslationError(error: unknown): error is TranslationError {
    return Boolean(error && typeof error === "object" && (error as any).name === "TranslationError" && typeof (error as any).kind === "string")
}
export function classifyFailure(error: unknown, viewport = false): { kind: FailureKind, detail: string, retryAfterMs: number } {
    const detail = typeof (error as any)?.message === "string" ? (error as any).message : String(error)
    if (isTranslationError(error)) return { kind: error.kind, detail, retryAfterMs: error.retryAfterMs }
    if (/Unknown method|native bridge unavailable|需要安装新版|接口不兼容|原生.*不可用|未编入|only.*native/i.test(detail)) return { kind: "bridge", detail, retryAfterMs: 0 }
    if (/Google.*(blocked|auto translation is paused|cooling down|验证)/i.test(detail)) return { kind: "blocked", detail, retryAfterMs: 0 }
    if (/daily quota|quota reached|quotaFinished/i.test(detail)) return { kind: "quota", detail, retryAfterMs: 0 }
    if (/rate limit|HTTP 429|cooling down/i.test(detail)) return { kind: "rate", detail, retryAfterMs: 60000 }
    if (/API key|API base|model|HTTPS service|source language|language pair|target language|准备.*语言包|请先在插件|Unknown translation provider|HTTP (401|403|404)/i.test(detail)) return { kind: "config", detail, retryAfterMs: 0 }
    if (/HTTP (400|413|422)|returned no text|no translation/i.test(detail)) return { kind: "message", detail, retryAfterMs: 0 }
    return { kind: "network", detail, retryAfterMs: 0 }
}
