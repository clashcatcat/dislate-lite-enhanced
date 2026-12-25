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
    bili_parallel?: boolean
    bili_model?: string
    message_buttons?: boolean
    auto_mode?: "visible" | "new"
    auto_status?: string
    auto_retry_at?: number
    auto_pause_reason?: string
    auto_last_error?: string
    auto_error_kind?: string
    auto_error_at?: number
    auto_resume_nonce?: number
}
export const settings: Settings = storage
settings.target_lang ??= "en"
settings.translator ??= 7
settings.immersive_enabled ??= true
settings.auto_enabled ??= false
settings.mymemory_source ??= "en"
settings.bili_parallel ??= false
settings.message_buttons ??= true
// Both existing Google selections now use the working fetch provider.
if (settings.translator === 1) settings.translator = 7
delete (storage as any).google_paused
settings.auto_mode ??= "visible"
// Migrate the removed Apple provider without leaving an invalid provider selected.
if (settings.translator === 6) {
    settings.translator = 5
    settings.auto_last_error = "Apple 本机翻译已移除，已切换到免 Key 的 MyMemory。请确认源语言（默认 en）与目标语言。"
}
delete (storage as any).apple_source
delete (storage as any).apple_prepare_source
