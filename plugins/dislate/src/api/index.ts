import DeepL from "./DeepL"
import GTranslate from "./GTranslate"
import { settings } from "../config"
import { translateWithProvider } from "./providers"
export { DeepL, GTranslate }
const cache = new Map<string, { expires: number, promise: Promise<string> }>()
export function clearTranslationCache() { cache.clear() }
export function translateText(text: string, target = settings.target_lang): Promise<string> {
    const config = { ...settings }
    const key = JSON.stringify([config.translator, target, config.mymemory_source, config.apple_source, config.azure_key, config.azure_region,
        config.libre_url, config.libre_key, config.ai_url, config.ai_key, config.ai_model, text])
    const existing = cache.get(key)
    if (existing && existing.expires > Date.now()) return existing.promise
    const promise = translateUncached(text, target, config)
    const entry = { expires: Date.now() + 15 * 60000, promise }
    cache.delete(key)
    cache.set(key, entry)
    if (cache.size > 100) cache.delete(cache.keys().next().value)
    promise.catch(() => { if (cache.get(key) === entry) cache.delete(key) })
    return promise
}
async function translateUncached(text: string, target: string, config: typeof settings) {
    const placeholders: string[] = []
    const protectedText = text.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>]+|<(?:a?:\w+:\d+|@!?\d+|@&\d+|#\d+)>/g, match => {
        placeholders.push(match)
        return `[[${placeholders.length - 1}]]`
    })
    let result: string
    if (config.translator === 0 || config.translator === 1) {
        const provider = config.translator === 0 ? DeepL : GTranslate
        result = (await provider.translate(protectedText, undefined, target)).text
    } else result = await translateWithProvider(protectedText, target, config)
    if (typeof result !== "string" || !result.trim()) throw Error("Translation service returned no text")
    return result.replace(/\[\[\s*(\d+)\s*\]\]/g, (token, index) => placeholders[Number(index)] ?? token).trim()
}
