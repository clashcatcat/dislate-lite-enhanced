const countries: Record<string, string> = {
    en: "GB", zh: "CN", ja: "JP", ko: "KR", fr: "FR", de: "DE", es: "ES", it: "IT",
    ru: "RU", uk: "UA", pt: "PT", ar: "SA", hi: "IN", tr: "TR", vi: "VN", th: "TH",
    id: "ID", nl: "NL", pl: "PL", sv: "SE", fi: "FI", da: "DK", no: "NO", nb: "NO",
    cs: "CZ", el: "GR", he: "IL", fa: "IR", ro: "RO", hu: "HU"
}
export function languageFlag(code: string) {
    if (code === "auto") return "🌐"
    const [language, region] = code.split(/[-_]/)
    const country = region && /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : countries[language.toLowerCase()]
    return country ? String.fromCodePoint(...[...country].map(char => 0x1f1e6 + char.charCodeAt(0) - 65)) : code
}
export function formatTranslation(original: string, text: string, source: string, target: string, immersive: boolean) {
    if (!immersive) return text
    const lines = text.split("\n").map(line => line.trim()).filter(Boolean).map(line => `-# *${line}*`)
    if (!lines.length) return original
    lines[lines.length - 1] += ` (${languageFlag(source)} → ${languageFlag(target)})`
    return `${original}\n${lines.join("\n")}`
}
