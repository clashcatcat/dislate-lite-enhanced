import { storage } from "@vendetta/plugin"
export interface Settings {
    target_lang?: string
    translator?: number
    immersive_enabled?: boolean
    auto_enabled?: boolean
    azure_key?: string
    azure_region?: string
    libre_url?: string
    libre_key?: string
    ai_url?: string
    ai_key?: string
    ai_model?: string
    mymemory_source?: string
    google_paused?: boolean
    apple_source?: string
    apple_prepare_source?: string
    auto_mode?: "visible" | "new"
}
export const settings: Settings = storage
settings.target_lang ??= "en"
settings.translator ??= 1
settings.immersive_enabled ??= true
settings.auto_enabled ??= false
settings.mymemory_source ??= "en"
settings.google_paused ??= false
settings.apple_source ??= "auto"
settings.apple_prepare_source ??= "en"
settings.auto_mode ??= "visible"
