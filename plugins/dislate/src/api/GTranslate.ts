import { fetchJson } from "./providers"
import { translationError, isTranslationError } from "./Errors"
import { settings } from "../config"

// Only this fixed sample is opened in the browser; never include a Discord message.
export const GOOGLE_CHECK_URL = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&dj=1&source=input&q=Hello"
let queue = Promise.resolve()
let nextRequest = 0
let blockedUntil = 0

const translate = (text: string, source_lang = "auto", target_lang: string, original = false) => {
    if (original) return Promise.resolve({ source_lang, text })
    const run = async () => {
        if (Date.now() < blockedUntil) throw translationError("Google 仍在验证/限制后的冷却期，请稍后测试连接。", "blocked", blockedUntil - Date.now())
        const delay = nextRequest - Date.now()
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
        nextRequest = Date.now() + 1500
        try {
            const query = new URLSearchParams({ client: "gtx", sl: source_lang, tl: target_lang, dt: "t", dj: "1", source: "input", q: text })
            const data = await fetchJson(`https://translate.googleapis.com/translate_a/single?${query}`)
            if (!Array.isArray(data?.sentences)) throw Error("No translation")
            const translated = data.sentences.map(s => typeof s?.trans === "string" ? s.trans : "").join("")
            if (!translated.trim()) throw Error("No translation")
            settings.google_paused = false
            return { source_lang: typeof data.src === "string" ? data.src : source_lang, text: translated }
        } catch (error) {
            const blocked = /HTTP (403|429)|invalid JSON|No translation/.test(error instanceof Error ? error.message : "")
            if (blocked) {
                blockedUntil = Date.now() + 60000
                settings.google_paused = true
                throw translationError("Google 返回验证页、403/429 或无效响应，已暂停 Google 自动翻译。请在 Translator 中手动验证，再测试插件连接；验证后的会话能否用于翻译，以实际测试为准。", "blocked", 60000)
            }
            throw translationError("Google 翻译连接失败，请检查网络或稍后重试。", "network")
        }
    }
    const result = queue.then(run)
    queue = result.then(() => undefined, () => undefined)
    return result
}
export default { translate }
