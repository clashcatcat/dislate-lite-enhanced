import { callNative } from "./Native"
import { translationError, isTranslationError, classifyFailure, FailureKind } from "./Errors"
import { settings } from "../config"

// External browser is retained only as a diagnostic comparison, never the session transport.
export const GOOGLE_CHECK_URL = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&dj=1&source=input&q=Hello"
interface GoogleReply {
    ok: boolean
    text?: string
    source_lang?: string
    transport?: string
    kind?: FailureKind
    message?: string
    retryAfterMs?: number
}
let queue = Promise.resolve()
let nextRequest = 0
let generation = 0
function request(text: string, source: string, target: string, probe: boolean) {
    const version = generation
    const run = async () => {
        if (version !== generation) throw translationError("Google 请求已取消。", "message")
        if (settings.google_paused && !probe) throw translationError("Google 已暂停。请在 App 内完成同会话校验，再点击测试连接。", "blocked")
        const delay = nextRequest - Date.now()
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
        if (version !== generation) throw translationError("Google 请求已取消。", "message")
        nextRequest = Date.now() + 1500
        try {
            const result = await callNative<GoogleReply>("google.translate", { text, source, target, probe }, 25000)
            if (!result || typeof result.ok !== "boolean") throw translationError("Google 原生会话接口不兼容，请更新 Distra dylib。", "bridge")
            if (!result.ok) throw translationError(result.message || "Google 同会话请求失败", result.kind || "network", result.retryAfterMs || 0)
            if (result.transport !== "shared-webview" || typeof result.text !== "string" || !result.text.trim()) {
                throw translationError("Google 返回结果不属于共享 WebView 接口，请更新 Distra dylib。", "bridge")
            }
            settings.google_paused = false
            return { source_lang: result.source_lang || source, text: result.text }
        } catch (error) {
            const failure = classifyFailure(error)
            if (failure.kind === "blocked") settings.google_paused = true
            if (isTranslationError(error)) throw error
            throw translationError(failure.kind === "bridge"
                ? `Google 同会话翻译需要新版 Distra dylib（0.1.4-viewport.3）。${failure.detail}`
                : failure.detail, failure.kind, failure.retryAfterMs)
        }
    }
    const result = queue.then(run)
    queue = result.then(() => undefined, () => undefined)
    return result
}
const translate = (text: string, source_lang = "auto", target_lang: string, original = false) =>
    original ? Promise.resolve({ source_lang, text }) : request(text, source_lang, target_lang, false)
const testConnection = () => request("Hello", "en", "zh-CN", true)
const stop = () => {
    generation++
    callNative("google.cancelRequests").catch(() => {})
}
export default { translate, testConnection, stop }
