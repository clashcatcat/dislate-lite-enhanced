import patchActionSheet from "./patches/ActionSheet"
import patchCommands from "./patches/Commands"
import Settings from "./settings"

export { settings } from "./config"
import patchAutoTranslate from "./patches/AutoTranslate"
import patchMessageButton from "./patches/MessageButton"
import { stopGoogleWeb } from "./api/GoogleWeb"
import { stopBilibili } from "./api/Bilibili"
import { clearTranslationCache } from "./api"
import { clearTranslations } from "./translation"

let patches = []

export default {
    onLoad: () => patches = [
        patchActionSheet(),
        patchCommands(),
        patchAutoTranslate(),
        patchMessageButton()
    ],
    onUnload: () => { const stopped = patches.map(unpatch => unpatch()); stopGoogleWeb(); stopBilibili(); clearTranslations(); clearTranslationCache(); return Promise.all(stopped) },
    settings: Settings
}
