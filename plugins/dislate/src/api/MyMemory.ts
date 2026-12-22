import { translationError, isTranslationError } from "./Errors"
// MyMemory's anonymous GET API requires an explicit language pair and <=500 UTF-8 bytes per query.
// Keep this independent of TextEncoder, which is unavailable on some React Native runtimes.
export function utf8Bytes(text: string) {
    let size = 0
    for (const char of text) {
        const point = char.codePointAt(0)
        size += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4
    }
    return size
}
export function splitMyMemoryText(text: string) {
    const chunks: string[] = []
    let chunk = ""
    // A protected token must stay intact even when it falls on a chunk boundary.
    for (const atom of text.match(/\[\[\d{1,6}\]\]|[\s\S]/gu) ?? []) {
        if (utf8Bytes(chunk + atom) > 500) {
            const boundary = Math.max(chunk.lastIndexOf(" "), chunk.lastIndexOf("\n")) + 1
            const cut = boundary > chunk.length / 2 ? boundary : chunk.length
            chunks.push(chunk.slice(0, cut))
            chunk = chunk.slice(cut)
        }
        chunk += atom
    }
    if (chunk) chunks.push(chunk)
    return chunks
}
function decodeEntities(text: string) {
    const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
    return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code: string) => {
        if (code[0] !== "#") return entities[code.toLowerCase()] ?? entity
        const number = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1))
        return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) ? String.fromCodePoint(number) : entity
    })
}
let requests = Promise.resolve()
let nextRequest = 0
let blockedUntil = 0
function requestMyMemory(url: string, fetchJson: (url: string) => Promise<any>) {
    const run = async () => {
        if (Date.now() < blockedUntil) throw translationError("MyMemory 暂时限流，请等待后重试。", "rate", blockedUntil - Date.now())
        const delay = nextRequest - Date.now()
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
        nextRequest = Date.now() + 1200
        try {
            const data = await fetchJson(url)
            if (data?.quotaFinished || /MYMEMORY WARNING|USED ALL AVAILABLE FREE TRANSLATIONS/i.test(String(data?.responseData?.translatedText ?? ""))) throw translationError("MyMemory 匿名每日额度已用完，请稍后再用或选择其他服务。", "quota")
            if (Number(data?.responseStatus) === 429) throw translationError("MyMemory 暂时限流，请等待后重试。", "rate", 60000)
            return data
        } catch (error) {
            if (isTranslationError(error) && error.kind === "rate") {
                blockedUntil = Date.now() + Math.max(60000, error.retryAfterMs)
            }
            throw error
        }
    }
    const result = requests.then(run)
    requests = result.then(() => undefined, () => undefined)
    return result
}
export async function translateMyMemory(text: string, target: string, source: string,
    fetchJson: (url: string) => Promise<any>, onSource?: (source: string) => void) {
    if (source.toLowerCase() !== "auto" && !/^[a-z]{2,3}(-[a-z]{2,8})?$/i.test(source)) {
        throw Error("MyMemory needs a source language code, e.g. en, ja or auto. Set it in Translator settings.")
    }
    if (!/^[a-z]{2,3}(-[a-z]{2,8})?$/i.test(target)) throw Error("Set a valid target language code")
    if (source.toLowerCase() === target.toLowerCase()) return text
    let result = ""
    for (const chunk of splitMyMemoryText(text)) {
        const [, leading, content, trailing] = /^(\s*)([\s\S]*?)(\s*)$/.exec(chunk)
        if (!content) { result += chunk; continue }
        // Match Unbound's auto-detection parameter without depending on Hermes URLSearchParams.
        const pair = `${source.toLowerCase() === "auto" ? "autodetect" : source}|${target}`
        const query = `langpair=${encodeURIComponent(pair)}&q=${encodeURIComponent(content)}`
        const data = await requestMyMemory(`https://api.mymemory.translated.net/get?${query}`, fetchJson)
        if (Number(data?.responseStatus) !== 200 || typeof data?.responseData?.translatedText !== "string" || !data.responseData.translatedText.trim()) {
            throw Error("MyMemory returned no translation. Check the source/target language pair and try again later.")
        }
        const detected = data.responseData.detectedLanguage
        if (typeof detected === "string") onSource?.(detected)
        result += leading + decodeEntities(data.responseData.translatedText) + trailing
    }
    return result
}
