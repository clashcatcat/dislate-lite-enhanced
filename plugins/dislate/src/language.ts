import { detectAll } from "tinyld/light"

// Regional variants share a language here: this plugin translates, rather than
// converting Chinese scripts or rewriting one English regional spelling as another.
export function languageCode(value?: string): string {
    const base = value?.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? ""
    return ({ cmn: "zh", zho: "zh", chi: "zh", eng: "en", jpn: "ja", kor: "ko", iw: "he", nb: "no" })[base] ?? base
}
export const sameLanguage = (source: string, target: string) => Boolean(source && target && languageCode(source) !== "auto"
    && languageCode(source) === languageCode(target))

function languageText(text: string): string {
    return text.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>]+|<(?:a?:\w+:\d+|@!?\d+|@&\d+|#\d+)>/g, " ")
}
function mixedScripts(letters: string): boolean {
    const groups = [/\p{Script=Latin}/u, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
        /\p{Script=Hangul}/u, /\p{Script=Cyrillic}/u, /\p{Script=Arabic}/u, /\p{Script=Devanagari}/u, /\p{Script=Thai}/u]
    return groups.filter(script => script.test(letters)).length > 1
}
export function detectLocalLanguage(text: string): string | undefined {
    const clean = languageText(text)
    const letters = (clean.match(/\p{L}/gu) ?? []).join("")
    if (!letters) return
    if (/^\p{Script=Han}+$/u.test(letters)) return "zh"
    if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+$/u.test(letters)
        && /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(letters)) return "ja"
    if (/^\p{Script=Hangul}+$/u.test(letters)) return "ko"
    // A CJK keyword can dominate a detector's score even inside English prose.
    if (mixedScripts(letters) || letters.length < 20 || (clean.match(/\p{L}+/gu) ?? []).length < 4) return
    const candidates = detectAll(clean)
    const first = candidates[0]
    if (first && first.accuracy >= 0.8 && first.accuracy - (candidates[1]?.accuracy ?? 0) >= 0.3) return first.lang
}
export function alreadyTargetLanguage(text: string, target: string, detected?: string): boolean {
    const source = detected ?? detectLocalLanguage(text)
    if (!source || !sameLanguage(source, target)) return false
    // A provider's dominant-language label must not suppress mixed foreign text.
    const letters = (languageText(text).match(/\p{L}/gu) ?? []).join("")
    return !mixedScripts(letters)
}
