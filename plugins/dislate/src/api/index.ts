import DeepL from "./DeepL"
import { settings } from "../config"
import { translateWithProvider } from "./providers"
import { alreadyTargetLanguage, languageCode } from "../language"
export { DeepL }
export interface TranslationResult { text: string; source: string; target: string }
const cache = new Map<string, { expires: number, promise: Promise<TranslationResult> }>()
export function clearTranslationCache() { cache.clear() }
export function translateText(text: string, target = settings.target_lang): Promise<string> {
    return translateTextResult(text, target).then(result => result.text)
}
export function translateTextResult(text: string, target = settings.target_lang): Promise<TranslationResult> {
    if (alreadyTargetLanguage(text, target)) return Promise.resolve({ text, source: languageCode(target), target })
    const config = { ...settings }
    const key = JSON.stringify([config.translator, target, config.mymemory_source, config.azure_key, config.azure_region,
        config.libre_url, config.libre_key, config.ai_url, config.ai_key, config.ai_model, config.bili_model, text])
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
    let detectedSource: string | undefined
    let source = config.translator === 5 ? config.mymemory_source || "en" : "auto"
    if (config.translator === 0) {
        result = (await DeepL.translate(protectedText, undefined, target)).text
    } else result = await translateWithProvider(protectedText, target, config, detected => {
        if (/^[a-z]{2,3}(-[a-z]{2,8})?$/i.test(detected)) source = detectedSource = detected
    })
    if (detectedSource && alreadyTargetLanguage(text, target, detectedSource)) return { text, source, target }
    if (typeof result !== "string" || !result.trim()) throw Error("Translation service returned no text")
    return { text: result.replace(/\[\[\s*(\d+)\s*\]\]/g, (token, index) => placeholders[Number(index)] ?? token).trim(), source, target }
}
