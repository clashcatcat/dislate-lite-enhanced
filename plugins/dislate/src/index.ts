import patchActionSheet from "./patches/ActionSheet"
import patchCommands from "./patches/Commands"
import Settings from "./settings"

export { settings } from "./config"
import patchAutoTranslate from "./patches/AutoTranslate"
import { stopGoogleWeb } from "./api/GoogleWeb"
import { stopBilibili } from "./api/Bilibili"
import { clearTranslationCache } from "./api"
import { clearTranslations } from "./translation"

let patches = []

export default {
    onLoad: () => patches = [
        patchActionSheet(),
        patchCommands(),
        patchAutoTranslate()
    ],
    onUnload: () => { for (const unpatch of patches) unpatch(); stopGoogleWeb(); stopBilibili(); clearTranslations(); clearTranslationCache() },
    settings: Settings
}
