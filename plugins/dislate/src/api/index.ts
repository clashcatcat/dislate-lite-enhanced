import DeepL from "./DeepL"
import GTranslate from "./GTranslate"
import { settings } from "../config"
import { translateWithProvider } from "./providers"
export { DeepL, GTranslate }
export async function translateText(text: string, target = settings.target_lang) {
    const placeholders: string[] = []
    const protectedText = text.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>]+|<(?:a?:\w+:\d+|@!?\d+|@&\d+|#\d+)>/g, match => {
        placeholders.push(match)
        return `[[${placeholders.length - 1}]]`
    })
    let result: string
    if (settings.translator === 0 || settings.translator === 1) {
        const provider = settings.translator === 0 ? DeepL : GTranslate
        result = (await provider.translate(protectedText, undefined, target)).text
    } else result = await translateWithProvider(protectedText, target, { ...settings })
    if (typeof result !== "string" || !result.trim()) throw Error("Translation service returned no text")
    return result.replace(/\[\[\s*(\d+)\s*\]\]/g, (token, index) => placeholders[Number(index)] ?? token).trim()
}
