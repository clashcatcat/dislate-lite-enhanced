import { fetchJson } from "./providers"
const translate = async (text: string, source_lang = "auto", target_lang: string, original = false) => {
    if (original) return { source_lang, text }
    const query = new URLSearchParams({ client: "gtx", sl: source_lang, tl: target_lang, dt: "t", dj: "1", source: "input", q: text })
    const data = await fetchJson(`https://translate.googleapis.com/translate_a/single?${query}`)
    if (!Array.isArray(data?.sentences)) throw Error("Google returned no translation (possibly rate limited)")
    return { source_lang, text: data.sentences.map(s => s.trans ?? "").join("") }
}
export default { translate }
