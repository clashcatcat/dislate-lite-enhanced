import { fetchJson } from "./providers"
import { settings } from "../config"

// Only this fixed sample is opened in the browser; never include a Discord message.
export const GOOGLE_CHECK_URL = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&dj=1&source=input&q=Hello"
let queue = Promise.resolve()
let nextRequest = 0
let blockedUntil = 0

const translate = (text: string, source_lang = "auto", target_lang: string, original = false) => {
    if (original) return Promise.resolve({ source_lang, text })
    const run = async () => {
        if (Date.now() < blockedUntil) throw Error("Google is cooling down for 60s after a failed request. Try later or select another service.")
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
            blockedUntil = Date.now() + 60000
            const blocked = /HTTP (403|429)|invalid JSON|No translation/.test(error instanceof Error ? error.message : "")
            if (blocked) settings.google_paused = true
            const reason = blocked
                ? "Google returned a blocked, limited or invalid response. Google auto translation is paused. Open Translator settings to verify in your browser, then test the plugin connection"
                : "Google translation request failed"
            throw Error(`${reason}. Paused for 60s. Try later or select another service.`)
        }
    }
    const result = queue.then(run)
    queue = result.then(() => undefined, () => undefined)
    return result
}
export default { translate }
