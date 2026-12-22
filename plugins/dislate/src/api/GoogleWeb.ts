import { translationError } from "./Errors"

// Compatible with the response shapes accepted by Unbound Translate 1.4.2.
// Independent implementation; no browser credentials or native WebView needed.
export function readGoogleWeb(payload: unknown): string | undefined {
    if (!Array.isArray(payload)) return
    const first = payload[0]
    if (typeof first === "string") return first.trim() ? first : undefined
    if (!Array.isArray(first)) return
    if (typeof first[0] === "string") return first[0].trim() ? first[0] : undefined
    const text = first.map(pair => Array.isArray(pair) && typeof pair[0] === "string" ? pair[0] : "").join("")
    return text.trim() ? text : undefined
}

let queue = Promise.resolve()
let nextRequest = 0
let generation = 0
export function stopGoogleWeb() { generation++ }
export function translateGoogleWeb(text: string, target: string, fetchJson: (url: string) => Promise<any>, onSource?: (source: string) => void) {
    const version = generation
    const run = async () => {
        if (version !== generation) throw translationError("翻译已取消。", "message")
        if (!/^[a-z]{2,3}(-[a-z]{2,8})?$/i.test(target)) throw translationError("请选择有效的目标语言。", "config")
        const delay = nextRequest - Date.now()
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
        if (version !== generation) throw translationError("翻译已取消。", "message")
        nextRequest = Date.now() + 1500
        const url = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto"
            + `&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(text)}`
        const payload = await fetchJson(url)
        const result = readGoogleWeb(payload)
        if (!result) throw translationError("Google 网页接口未返回有效译文。", "network")
        const detected = Array.isArray(payload?.[0]) && typeof payload[0][0] === "string" ? payload[0][1] : payload?.[2]
        if (typeof detected === "string") onSource?.(detected)
        return result
    }
    const result = queue.then(run)
    queue = result.then(() => undefined, () => undefined)
    return result
}
