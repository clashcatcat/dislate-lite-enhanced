import patchActionSheet from "./patches/ActionSheet"
import patchCommands from "./patches/Commands"
import Settings from "./settings"

export { settings } from "./config"
import patchAutoTranslate from "./patches/AutoTranslate"
import { GTranslate } from "./api"
import { clearTranslationCache } from "./api"
import { clearTranslations } from "./translation"

let patches = []

export default {
    onLoad: () => patches = [
        patchActionSheet(),
        patchCommands(),
        patchAutoTranslate()
    ],
    onUnload: () => { for (const unpatch of patches) unpatch(); GTranslate.stop(); clearTranslations(); clearTranslationCache() },
    settings: Settings
}
