import { fetchJson } from "./providers"
const translate = async (text: string, source_lang = "auto", target_lang: string, original = false) => {
    if (original) return { source_lang, text }
    const data = await fetchJson("https://deeplx.1stg.me/translate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, source_lang, target_lang })
    })
    if (data?.code !== 200 || typeof data?.data !== "string") throw Error("DeepLX returned no translation")
    return { source_lang, text: data.data }
}
export default { translate }
