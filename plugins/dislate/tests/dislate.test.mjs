import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"
import vm from "node:vm"
import path from "node:path"

async function runtime({ requestTimeout = 20000, initialSettings = {} } = {}) {
    const messages = new Map()
    const listeners = new Map()
    const settings = { translator: 2, azure_key: "test-key", target_lang: "zh-CN", auto_enabled: false, auto_mode: "new" }
    Object.assign(settings, initialSettings)
    const calls = [], updates = [], toasts = [], nativeCalls = []
    let nativeImpl = async () => { throw Error("native bridge unavailable") }
    let selected = "channel"
    let clockOffset = 0
    class Clock extends Date { static now() { return Date.now() + clockOffset } }
    let fetchImpl = async () => ({ ok: true, json: async () => [{ translations: [{ text: "你好" }] }] })
    const stores = {
        MessageStore: { getMessage: (channel, id) => messages.get(`${channel}:${id}`) },
        ChannelStore: { getChannel: () => ({ guild_id: "guild" }) },
        SelectedChannelStore: { getChannelId: () => selected },
        UserStore: { getCurrentUser: () => ({ id: "me" }) }
    }
    const dispatcher = {
        dispatch: event => { updates.push(event); const key = `${event.message.channel_id}:${event.message.id}`; messages.set(key, { ...messages.get(key), ...event.message }) },
        subscribe: (name, fn) => listeners.set(name, fn),
        unsubscribe: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name) }
    }
    const bundle = await build({ stdin: {
        contents: 'export * from "./src/api/providers"; export * from "./src/api"; export * from "./src/api/Bilibili"; export * from "./src/language"; export * from "./src/translation"; export { default as auto } from "./src/patches/AutoTranslate";',
        resolveDir: path.resolve("plugins/dislate")
    }, bundle: true, write: false, platform: "node", format: "cjs", plugins: [{ name: "vendetta-mocks", setup(builder) {
        builder.onResolve({ filter: /^@vendetta/ }, args => ({ path: args.path, namespace: "mock" }))
        builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({ contents: `
            export const storage = globalThis.mocks.settings;
            export const findByStoreName = name => globalThis.mocks.stores[name];
            export const FluxDispatcher = globalThis.mocks.dispatcher;
            export const showToast = text => globalThis.mocks.toasts.push(text);
        ` }))
    } }] })
    const timers = new Map()
    const setTimer = (fn, ms, ...args) => {
        const delay = ms === 20000 || ms === 30000 ? requestTimeout : ms
        const handle = setTimeout(() => { timers.delete(handle); fn(...args) }, delay)
        timers.set(handle, { due: Clock.now() + delay, fn: () => fn(...args) })
        return handle
    }
    const clearTimer = handle => { timers.delete(handle); clearTimeout(handle) }
    const tick = async ms => {
        clockOffset += ms
        const due = [...timers.entries()].filter(([, timer]) => timer.due <= Clock.now())
        for (const [handle, timer] of due) { clearTimer(handle); timer.fn() }
        await new Promise(resolve => setTimeout(resolve, 0))
    }
    const context = { distra: { native: { call: (...args) => { nativeCalls.push({ method: args[0], options: args[1], at: Date.now() }); return nativeImpl(...args) } } }, Date: Clock, module: { exports: {} }, mocks: { settings, stores, dispatcher, toasts },
        fetch: async (url, options) => { calls.push({ at: Date.now(), url, options, body: options?.body && JSON.parse(options.body) }); return fetchImpl(url, options) },
        setTimeout: setTimer, clearTimeout: clearTimer, AbortController, URLSearchParams }
    vm.runInNewContext(bundle.outputFiles[0].text, context)
    const add = (id, extra = {}) => {
        const message = { id, channel_id: "channel", content: "Hello", author: { id: "other" }, type: 0, ...extra }
        messages.set(`${message.channel_id}:${id}`, message)
        return message
    }
    return { api: context.module.exports, calls, nativeCalls, updates, settings, messages, toasts, listeners, add,
        fetch: fn => { fetchImpl = fn }, select: channel => { selected = channel }, advance: ms => { clockOffset += ms }, native: fn => { nativeImpl = fn }, tick }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

test("same-language text is preserved without requesting any translation provider", async () => {
    const r = await runtime()
    const samples = [
        ["这是中文，不需要重复翻译。", "zh-CN"],
        ["這是中文，不需要重複翻譯。", "zh-TW"],
        ["你好 <@123> <:hello:123> `English code` https://example.com/english", "zh-Hans"],
        ["こんにちは、今日はいい天気ですね。", "ja"],
        ["안녕하세요 오늘 날씨가 정말 좋네요", "ko"],
        ["This is already English and does not need to be translated.", "en-GB"],
        ["Bonjour, comment allez-vous aujourd’hui ?", "fr"]
    ]
    r.fetch(() => { throw Error("Same-language content must not reach the network") })
    for (const provider of [0, 2, 3, 4, 5, 7, 8]) {
        r.settings.translator = provider
        for (const [text, target] of samples) assert.equal(await r.api.translateText(text, target), text)
    }
    assert.equal(r.calls.length, 0)
    assert.equal(r.api.sameLanguage("zh-Hant", "zh-CN"), true)
    assert.equal(r.api.sameLanguage("auto", "auto"), false)
})

test("foreign, uncertain and mixed-script text still reaches the selected provider", async () => {
    const r = await runtime({ initialSettings: { translator: 8, target_lang: "zh-CN" } })
    r.fetch(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "实际译文" } }] }) }))
    const samples = [
        ["Hello", "zh-CN"], ["这是一条中文消息 hello world", "zh-CN"],
        ["你好 Hello, how are you doing today?", "zh-CN"],
        ["我用 Discord，API 返回 429。", "zh-CN"],
        ["今日は日本語の文章を読みます。", "zh-CN"],
        ["Привет, как у тебя дела?", "zh-CN"],
        ["这是需要翻译成英文的中文消息。", "en"], ["ciao", "en"]
    ]
    for (const [text, target] of samples) {
        r.advance(2000)
        assert.equal(await r.api.translateText(text, target), "实际译文")
    }
    assert.equal(r.calls.length, samples.length)
})

test("service-detected matching languages preserve short originals without suppressing mixed text", async () => {
    const r = await runtime({ initialSettings: { translator: 7, target_lang: "en" } })
    r.fetch(async () => ({ ok: true, json: async () => [["Hi!", "en"]] }))
    assert.equal(await r.api.translateText("Hello"), "Hello", "Do not replace same-language text with a paraphrase")
    assert.equal(r.calls.length, 1, "An uncertain short word can require service detection")
    r.settings.translator = 2
    r.fetch(async () => ({ ok: true, json: async () => [{ detectedLanguage: { language: "zh-Hans" }, translations: [{ text: "你好，今天过得如何？" }] }] }))
    assert.equal(await r.api.translateText("你好 Hello, how are you doing today?", "zh-CN"), "你好，今天过得如何？")
})

test("manual and viewport translation skip Chinese originals while foreign messages continue", async () => {
    const r = await runtime({ initialSettings: { translator: 8, auto_enabled: true, auto_mode: "visible", immersive_enabled: true } })
    r.fetch(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "这是外语的译文" } }] }) }))
    const chinese = r.add("100", { content: "这是中文，不用再翻译一遍。" })
    r.add("101", { content: "This message should be translated into Chinese." })
    assert.equal(await r.api.translateMessage(chinese), "unchanged")
    assert.equal(r.calls.length, 0)
    assert.equal(r.updates.length, 0)
    r.native(async () => ({ supported: true, ids: ["100", "101"], scrolling: false }))
    const stop = r.api.auto()
    try {
        await wait(350)
        assert.equal(r.calls.length, 1)
        assert.equal(r.messages.get("channel:100").content, chinese.content)
        assert.match(r.messages.get("channel:101").content, /这是外语的译文/)
        assert.equal(r.updates.length, 1)
        await r.tick(1600)
        assert.equal(r.calls.length, 1, "Skipped same-language messages do not repeat requests on viewport polling")
    } finally { stop(); r.api.stopBilibili(); r.api.clearTranslations() }
})

test("Bilibili model selection reaches the API and separates translation caches", async () => {
    const r = await runtime({ initialSettings: { translator: 8 } })
    r.fetch(async (_, options) => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.parse(options.body).model } }] }) }))
    assert.equal(r.api.resolveBilibiliModel(r.settings.bili_model), "Index-Translate-35B-A3B")
    for (const model of r.api.BILIBILI_MODELS) {
        r.settings.bili_model = model.id
        r.advance(2000)
        assert.equal(await r.api.translateText("Hello"), model.id)
        assert.equal(r.calls.at(-1).body.model, model.id)
    }
    assert.equal(r.calls.length, 3)
    r.settings.bili_model = "Index-Translate-2B"
    assert.equal(await r.api.translateText("Hello"), "Index-Translate-2B")
    assert.equal(r.calls.length, 3, "Reuse the selected model's cache, not another model's translation")
    r.settings.bili_model = "invalid-model"
    r.advance(2000)
    assert.equal(await r.api.translateText("Another text"), "Index-Translate-35B-A3B")
})

test("Bilibili probes use real uncached translation requests without changing selection", async () => {
    const r = await runtime({ initialSettings: { translator: 8, bili_model: "Index-Translate-9B" } })
    r.fetch(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "你好，测试成功。" }, finish_reason: "stop" }] }) }))
    for (let i = 0; i < 2; i++) {
        r.advance(2000)
        const result = await r.api.probeBilibili("Index-Translate-2B", r.api.fetchJson)
        assert.equal(result.ok, true)
        assert.ok(result.elapsedMs >= 0)
        assert.ok(result.checkedAt > 0)
    }
    assert.equal(r.calls.length, 2, "Tests must not return cached success")
    assert.equal(r.settings.bili_model, "Index-Translate-9B")
    assert.equal(r.calls[0].body.model, "Index-Translate-2B")
    assert.match(r.calls[0].body.messages[0].content, /translation availability test/)
    r.advance(2000)
    r.fetch(async () => ({ ok: false, status: 504 }))
    const failed = await r.api.probeBilibili("Index-Translate-35B-A3B", r.api.fetchJson)
    assert.equal(failed.ok, false)
    assert.match(failed.detail, /HTTP 504/)
    const timed = await runtime({ requestTimeout: 25 })
    timed.fetch(() => new Promise(() => {}))
    const timeout = await timed.api.probeBilibili("Index-Translate-9B", timed.api.fetchJson)
    assert.equal(timeout.ok, false)
    assert.match(timeout.detail, /超时/)
    assert.equal(timed.calls[0].options.signal.aborted, true)
})

test("switching Bilibili models discards an old model's in-flight message result", async () => {
    const r = await runtime({ initialSettings: { translator: 8, bili_model: "Index-Translate-35B-A3B" } })
    let finish
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const message = r.add("switch-model")
    const pending = r.api.translateMessage(message)
    await wait(0)
    r.settings.bili_model = "Index-Translate-2B"
    finish({ ok: true, json: async () => ({ choices: [{ message: { content: "旧模型结果" } }] }) })
    assert.equal(await pending, "skipped")
    assert.equal(r.messages.get("channel:switch-model").content, "Hello")
    assert.equal(r.updates.length, 0)
})

test("manual restore is not immediately undone by automatic translation", async () => {
    const r = await runtime({ initialSettings: { auto_enabled: true, auto_mode: "visible", immersive_enabled: true } })
    const message = r.add("m")
    r.native(async () => ({ supported: true, ids: [message.id], scrolling: false }))
    await r.api.translateMessage(message)
    r.api.revertMessage(r.messages.get("channel:m"))
    assert.equal(r.api.isManuallyRestored(r.messages.get("channel:m")), true)
    const stop = r.api.auto()
    try {
        await wait(180)
        assert.equal(r.calls.length, 1)
        assert.equal(r.messages.get("channel:m").content, "Hello")
        await r.api.translateMessage(r.messages.get("channel:m"))
        assert.match(r.messages.get("channel:m").content, /你好/)
        assert.equal(r.api.isManuallyRestored(r.messages.get("channel:m")), false)
    } finally { stop(); r.api.clearTranslations() }
})

test("Bilibili keeps serial mode by default and times out stalled response bodies", async () => {
    const r = await runtime()
    assert.equal(r.settings.bili_parallel, false)
    let finish
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const first = r.api.translateWithProvider("First", "zh-CN", { translator: 8 })
    const second = r.api.translateWithProvider("Second", "zh-CN", { translator: 8 })
    const checks = [assert.rejects(first, /已取消/), assert.rejects(second, /已取消/)]
    await wait(0)
    await r.tick(2000)
    assert.equal(r.calls.length, 1)
    r.api.stopBilibili()
    finish({ ok: true, json: async () => ({ choices: [{ message: { content: "stale" } }] }) })
    await Promise.all(checks)
    const timed = await runtime({ requestTimeout: 25, initialSettings: { translator: 8 } })
    timed.fetch(async () => ({ ok: true, json: () => new Promise(() => {}) }))
    await assert.rejects(timed.api.translateText("Hello"), /timed out/)
    assert.equal(timed.calls[0].options.signal.aborted, true)
})

test("Bilibili translates two visible messages concurrently but renders them top to bottom", async () => {
    const r = await runtime({ initialSettings: { translator: 8, bili_parallel: true, auto_enabled: true, auto_mode: "visible", immersive_enabled: true } })
    const ids = ["1234567890123456800", "1234567890123456801"]
    ids.forEach((id, index) => r.add(id, { content: `Message ${index}` }))
    r.native(async () => ({ supported: true, ids: [...ids].reverse(), scrolling: false }))
    const finish = []
    r.fetch(() => new Promise(resolve => finish.push(resolve)))
    const stop = r.api.auto()
    try {
        await wait(180)
        assert.equal(r.calls.length, 1)
        await r.tick(1600)
        assert.equal(r.calls.length, 2, "Start the second request while the first is waiting")
        finish[1]({ ok: true, json: async () => ({ choices: [{ message: { content: "第二条" } }] }) })
        await wait(0)
        assert.equal(r.updates.length, 0, "The lower message waits for the upper message before display")
        finish[0]({ ok: true, json: async () => ({ choices: [{ message: { content: "第一条" } }] }) })
        await wait(0)
        assert.deepEqual(r.updates.map(event => event.message.id), ids)
    } finally { stop(); r.api.stopBilibili(); r.api.clearTranslations() }
})

test("Bilibili limits all callers to two active requests and cancels queued work on stop", async () => {
    const r = await runtime()
    const finish = []
    r.fetch(() => new Promise(resolve => finish.push(resolve)))
    const requests = ["First", "Second", "Third"].map(text => r.api.translateWithProvider(text, "zh-CN", { translator: 8, bili_parallel: true }))
    const checks = requests.map(request => assert.rejects(request, /已取消/))
    await wait(0)
    await r.tick(1600)
    assert.equal(r.calls.length, 2)
    await r.tick(5000)
    assert.equal(r.calls.length, 2, "The third request cannot bypass the concurrency cap")
    r.api.stopBilibili()
    for (const done of finish) done({ ok: true, json: async () => ({ choices: [{ message: { content: "stale" } }] }) })
    await Promise.all(checks)
    assert.equal(r.calls.length, 2)
})

test("a parallel Bilibili success never clears a sibling rate-limit backoff", async () => {
    const r = await runtime({ initialSettings: { translator: 8, bili_parallel: true, auto_enabled: true, auto_mode: "visible" } })
    const ids = ["1234567890123456800", "1234567890123456801", "1234567890123456802"]
    ids.forEach((id, index) => r.add(id, { content: `Message ${index}` }))
    r.native(async () => ({ supported: true, ids, scrolling: false }))
    const finish = []
    r.fetch(() => new Promise(resolve => finish.push(resolve)))
    const stop = r.api.auto()
    try {
        await wait(180)
        await r.tick(1600)
        finish[0]({ ok: false, status: 429, headers: { get: () => "90" } })
        finish[1]({ ok: true, json: async () => ({ choices: [{ message: { content: "成功" } }] }) })
        await wait(0)
        assert.equal(r.settings.auto_status, "backoff")
        assert.ok(r.settings.auto_retry_at - Date.now() >= 90000)
        await r.tick(2000)
        assert.equal(r.calls.length, 2)
    } finally { stop(); r.api.stopBilibili(); r.api.clearTranslations() }
})

test("Bilibili needs no credentials, preserves tokens, distinguishes Chinese variants and caches translations", async () => {
    const r = await runtime({ initialSettings: { translator: 8, ai_key: "unrelated-secret" } })
    r.fetch(async () => ({ ok: true, json: async () => ({ choices: [{ finish_reason: "stop", message: { content: "<think>internal</think>\n你好 [[0]] [[1]]" } }] }) }))
    const text = "Hello <@123> https://example.com"
    assert.equal(await r.api.translateText(text), "你好 <@123> https://example.com")
    const call = r.calls[0]
    assert.equal(call.url, "https://index-translate.bilibili.com/v1/chat/completions")
    assert.equal(call.options.method, "POST")
    assert.equal(call.options.headers.Authorization, undefined)
    assert.equal(call.options.headers.Cookie, undefined)
    assert.ok(!JSON.stringify(call).includes("unrelated-secret"))
    assert.equal(call.body.model, "Index-Translate-35B-A3B")
    assert.equal(call.body.stream, false)
    assert.equal(call.body.temperature, 0)
    assert.equal(call.body.chat_template_kwargs.enable_thinking, false)
    assert.equal(call.body.messages[0].role, "user")
    assert.match(call.body.messages[0].content, /简体中文/)
    await r.api.translateText(text)
    assert.equal(r.calls.length, 1)
    assert.equal((await r.api.translateTextResult(text)).source, "auto", "Do not fabricate detected source language")
    r.advance(2000)
    await r.api.translateText(text, "zh-TW")
    assert.match(r.calls.at(-1).body.messages[0].content, /繁體中文/)
})

test("Bilibili rejects truncated, refused, empty and unfinished reasoning outputs and keeps Retry-After", async () => {
    const r = await runtime()
    for (const [choice, kind] of [
        [{ finish_reason: "length", message: { content: "partial" } }, "message"],
        [{ finish_reason: "stop", message: { refusal: "refused" } }, "message"],
        [{ finish_reason: "stop", message: { content: "<think>unfinished" } }, "network"],
        [{ finish_reason: "stop", message: { content: " " } }, "network"]
    ]) {
        r.advance(2000)
        r.fetch(async () => ({ ok: true, json: async () => ({ choices: [choice] }) }))
        await assert.rejects(r.api.translateWithProvider("Hello", "zh-CN", { translator: 8 }), error => error.kind === kind)
    }
    r.advance(2000)
    r.fetch(async () => ({ ok: false, status: 429, headers: { get: () => "90" } }))
    await assert.rejects(r.api.translateWithProvider("Hello", "zh-CN", { translator: 8 }), error => error.kind === "rate" && error.retryAfterMs === 90000)
})

test("Bilibili visible reply results cannot overwrite offscreen messages", async () => {
    const r = await runtime({ initialSettings: { translator: 8, auto_enabled: true, auto_mode: "visible" } })
    const reply = r.add("reply", { type: 19 })
    let ids = [reply.id], finish
    r.native(async () => ({ supported: true, ids, scrolling: false }))
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const stop = r.api.auto()
    try {
        await wait(180)
        assert.equal(r.calls.length, 1)
        ids = []
        finish({ ok: true, json: async () => ({ choices: [{ finish_reason: "stop", message: { content: "你好" } }] }) })
        await wait(0)
        assert.equal(r.messages.get("channel:reply").content, "Hello")
    } finally { stop(); r.api.stopBilibili(); r.api.clearTranslations() }
})

test("stopping Bilibili cancels jobs queued before unload", async () => {
    const r = await runtime()
    let finish
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const first = r.api.translateWithProvider("First", "zh-CN", { translator: 8 })
    const second = r.api.translateWithProvider("Second", "zh-CN", { translator: 8 })
    const firstCheck = assert.rejects(first, /已取消/)
    const secondCheck = assert.rejects(second, /已取消/)
    await wait(0)
    r.api.stopBilibili()
    finish({ ok: true, json: async () => ({ choices: [{ message: { content: "stale" } }] }) })
    await Promise.all([firstCheck, secondCheck])
    assert.equal(r.calls.length, 1)
})

test("reply bodies translate in visible and new-message modes without fetching quoted history", async t => {
    for (const mode of ["visible", "new"]) await t.test(mode, async () => {
        const r = await runtime({ initialSettings: { auto_enabled: true, auto_mode: mode, immersive_enabled: true } })
        const reference = { message_id: "quoted-offscreen", channel_id: "channel" }
        const reply = r.add("reply", { type: 19, content: "Reply body", message_reference: reference })
        r.add("quoted-offscreen", { content: "Quoted history stays original" })
        const own = r.add("own-reply", { type: 19, author: { id: "me" } })
        const system = r.add("system", { type: 7 })
        r.native(async method => {
            assert.equal(method, "chat.visibleMessages")
            return { supported: true, ids: [reply.id, own.id, system.id], scrolling: false }
        })
        const stop = r.api.auto()
        try {
            if (mode === "new") for (const message of [own, system, reply]) r.listeners.get("MESSAGE_CREATE")({ message })
            await wait(180)
            assert.equal(r.calls.length, 1)
            assert.equal(r.calls[0].body[0].Text, "Reply body")
            assert.match(r.messages.get("channel:reply").content, /-# \*你好\*/)
            assert.equal(r.messages.get("channel:reply").message_reference, reference)
            assert.equal(r.messages.get("channel:quoted-offscreen").content, "Quoted history stays original")
            assert.equal(r.messages.get("channel:own-reply").content, "Hello")
            assert.equal(r.messages.get("channel:system").content, "Hello")
            r.api.revertMessage(r.messages.get("channel:reply"))
            assert.equal(r.messages.get("channel:reply").content, "Reply body")
        } finally { stop(); r.api.clearTranslations() }
    })
})

test("visible Google queue reads top to bottom precisely and does not double-throttle slow replies", async () => {
    const r = await runtime({ initialSettings: { translator: 7, auto_enabled: true, auto_mode: "visible" } })
    const ids = ["1234567890123456802", "1234567890123456801", "1234567890123456800"]
    for (const id of ids) r.add(id, { content: `Message ${id}` })
    r.native(async () => ({ supported: true, ids, scrolling: false }))
    let finish
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const stop = r.api.auto()
    try {
        await wait(180)
        assert.equal(r.calls.length, 1)
        assert.equal(new URL(r.calls[0].url).searchParams.get("q"), `Message ${ids[2]}`)
        r.advance(2000)
        finish({ ok: true, json: async () => [["第一条译文", "en"]] })
        await wait(0)
        r.fetch(async () => ({ ok: true, json: async () => [["第二条译文", "en"]] }))
        await r.tick(110)
        assert.equal(r.calls.length, 2, "No extra 1.2-second delay after a slow Google response")
        assert.equal(new URL(r.calls[1].url).searchParams.get("q"), `Message ${ids[1]}`)
        await r.tick(110)
        assert.equal(r.calls.length, 2, "Google still enforces its own minimum request interval")
    } finally { stop(); r.api.clearTranslations() }
})

test("old Google settings migrate and cached source language renders Unbound-style flags", async () => {
    const r = await runtime({ initialSettings: { translator: 1, google_paused: true, immersive_enabled: true } })
    assert.equal(r.settings.translator, 7)
    assert.equal(r.settings.google_paused, undefined)
    r.fetch(async () => ({ ok: true, json: async () => [["你好\n世界", "en"]] }))
    assert.equal(await r.api.translateText("Hello"), "你好\n世界")
    await r.api.translateMessage(r.add("flags"))
    assert.equal(r.messages.get("channel:flags").content, "Hello\n-# *你好*\n-# *世界* (🇬🇧 → 🇨🇳)")
    assert.equal(r.calls.length, 1, "Cached translation retains its detected language")
    assert.equal(r.nativeCalls.length, 0)
    r.api.revertMessage(r.messages.get("channel:flags"))
    assert.equal(r.messages.get("channel:flags").content, "Hello")
})

test("MyMemory quota warning in a successful HTTP response is never shown as translation", async () => {
    const r = await runtime({ initialSettings: { translator: 5 } })
    r.fetch(async () => ({ ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS" } }) }))
    await assert.rejects(r.api.translateText("Hello"), error => error.kind === "quota")
})

test("Unbound-compatible Google uses fetch, encodes text and restores Discord tokens", async () => {
    const r = await runtime({ initialSettings: { translator: 7, google_paused: true } })
    r.fetch(async () => ({ ok: true, json: async () => [["你好 [[0]] &?😀", "en"]] }))
    assert.equal(await r.api.translateText("Hello <@123> &?😀"), "你好 <@123> &?😀")
    const call = r.calls[0]
    assert.match(call.url, /^https:\/\/clients5\.google\.com\/translate_a\/t\?client=dict-chrome-ex&sl=auto&tl=zh-CN&q=/)
    assert.equal(decodeURIComponent(call.url.split("&q=")[1]), "Hello [[0]] &?😀")
    assert.equal(call.options.method, undefined)
    assert.equal(call.options.body, undefined)
    assert.equal(r.nativeCalls.length, 0, "Google WebView pause must not block the independent provider")
    await r.api.translateText("Hello <@123> &?😀")
    assert.equal(r.calls.length, 1, "Identical requests reuse the existing translation cache")
})

test("Unbound-compatible Google rejects non-translation JSON and propagates rate limits", async () => {
    const r = await runtime({ initialSettings: { translator: 7 } })
    r.fetch(async () => ({ ok: true, json: async () => ({ error: "refused" }) }))
    await assert.rejects(r.api.translateText("Hello"), /有效译文/)
    r.advance(2000)
    r.fetch(async () => ({ ok: false, status: 429, headers: { get: () => "120" } }))
    await assert.rejects(r.api.translateText("Hello again"), error => error.kind === "rate" && error.retryAfterMs === 120000)
})

test("translation providers and message lifecycle", async t => {
    const r = await runtime()
    await t.test("Azure request authenticates and maps simplified Chinese", async () => {
        assert.equal(await r.api.translateText("Hello"), "你好")
        assert.match(r.calls[0].url, /to=zh-Hans/)
        assert.equal(r.calls[0].options.headers["Ocp-Apim-Subscription-Key"], "test-key")
        assert.equal(r.calls[0].body[0].Text, "Hello")
    })
    await t.test("LibreTranslate uses configured server, optional key and traditional Chinese code", async () => {
        r.fetch(async () => ({ ok: true, json: async () => ({ translatedText: "您好" }) }))
        assert.equal(await r.api.translateWithProvider("hello", "zh-TW", { translator: 3, libre_url: "https://libre.example/", libre_key: "key" }), "您好")
        const call = r.calls.at(-1)
        assert.equal(call.url, "https://libre.example/translate")
        assert.equal(call.body.target, "zt")
        assert.equal(call.body.api_key, "key")
    })
    await t.test("AI request uses model and Bearer key and preserves protected tokens", async () => {
        Object.assign(r.settings, { translator: 4, ai_url: "https://ai.example/v1", ai_key: "secret", ai_model: "model" })
        r.fetch(async (_, options) => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.parse(options.body).messages[1].content.replace("Hello", "你好") } }] }) }))
        const text = "Hello <@123> <:wave:456> `code` https://example.com"
        assert.equal(await r.api.translateText(text), text.replace("Hello", "你好"))
        assert.equal(r.calls.at(-1).url, "https://ai.example/v1/chat/completions")
        assert.equal(r.calls.at(-1).options.headers.Authorization, "Bearer secret")
        assert.equal(r.calls.at(-1).body.model, "model")
    })
    await t.test("missing credentials and service failures surface controlled errors", async () => {
        await assert.rejects(r.api.translateWithProvider("hello", "en", { translator: 2 }), /API key/)
        await assert.rejects(r.api.translateWithProvider("hello", "en", { translator: 3, libre_url: "http://bad" }), /HTTPS/)
        r.fetch(async () => ({ ok: false, status: 429 }))
        await assert.rejects(r.api.translateText("hello"), /HTTP 429/)
        r.fetch(async () => ({ ok: true, json: async () => ({ choices: [] }) }))
        await assert.rejects(r.api.translateText("hello"), /no text/)
    })
    await t.test("manual translation shares cache with revert, which makes no API call", async () => {
        Object.assign(r.settings, { translator: 2 })
        r.fetch(async () => ({ ok: true, json: async () => [{ translations: [{ text: "你好" }] }] }))
        const message = r.add("manual")
        await r.api.translateMessage(message)
        assert.equal(r.messages.get("channel:manual").content, "Hello\n-# *你好* (🌐 → 🇨🇳)")
        const before = r.calls.length
        r.api.revertMessage(r.messages.get("channel:manual"))
        assert.equal(r.messages.get("channel:manual").content, "Hello")
        assert.equal(r.calls.length, before)
    })
    await t.test("pending requests deduplicate and cannot overwrite a server edit", async () => {
        r.api.clearTranslationCache()
        let finish
        r.fetch(() => new Promise(resolve => { finish = resolve }))
        const message = r.add("edited")
        const pending = r.api.translateMessage(message)
        await wait(0)
        const before = r.calls.length
        await r.api.translateMessage(message)
        assert.equal(r.calls.length, before)
        r.messages.set("channel:edited", { ...message, content: "Server edit" })
        finish({ ok: true, json: async () => [{ translations: [{ text: "stale" }] }] })
        await pending
        assert.equal(r.messages.get("channel:edited").content, "Server edit")
    })
    await t.test("unload restores translations and discards in-flight results", async () => {
        r.api.clearTranslationCache()
        let finish
        r.fetch(() => new Promise(resolve => { finish = resolve }))
        const pending = r.api.translateMessage(r.add("unload"))
        await wait(0)
        r.api.clearTranslations()
        finish({ ok: true, json: async () => [{ translations: [{ text: "stale" }] }] })
        await pending
        assert.equal(r.messages.get("channel:unload").content, "Hello")
    })
})

test("automatic translation filters, queue, cooldown and teardown", async () => {
    const r = await runtime()
    const stop = r.api.auto()
    const emit = message => r.listeners.get("MESSAGE_CREATE")?.({ message })
    emit(r.add("disabled"))
    assert.equal(r.calls.length, 0)
    r.settings.auto_enabled = true
    emit(r.add("own", { author: { id: "me" } }))
    emit(r.add("background", { channel_id: "other" }))
    emit(r.add("code", { content: "`code` https://example.com <:a:123>" }))
    emit(r.add("system", { type: 7 }))
    const valid = r.add("valid")
    emit(valid); emit(valid)
    await wait(180)
    assert.equal(r.calls.length, 1)
    assert.equal(r.messages.get("channel:valid").content, "Hello\n-# *你好* (🌐 → 🇨🇳)")
    r.fetch(async () => ({ ok: false, status: 429 }))
    emit(r.add("failure", { content: "Distinct failure text" }))
    await wait(1400)
    assert.equal(r.toasts.length, 1)
    const before = r.calls.length
    emit(r.add("cooldown"))
    await wait(180)
    assert.equal(r.calls.length, before)
    stop()
    assert.equal(r.listeners.size, 0)
    r.api.clearTranslations()
    assert.equal(r.messages.get("channel:valid").content, "Hello")
})

test("MyMemory is keyless, preserves formatting, and stops on quota or service errors", async () => {
    const r = await runtime()
    Object.assign(r.settings, { translator: 5, mymemory_source: "en" })
    r.fetch(async url => {
        const query = new URL(url).searchParams
        assert.equal(query.has("key"), false)
        assert.equal(query.has("de"), false)
        assert.equal(query.get("langpair"), "en|zh-CN")
        return { ok: true, json: async () => ({ responseStatus: 200, quotaFinished: false,
            responseData: { translatedText: query.get("q").replace("Hello", "你好") } }) }
    })
    assert.equal(await r.api.translateText("Hello <@123> `code` https://example.com"), "你好 <@123> `code` https://example.com")
    const before = r.calls.length
    assert.equal(await r.api.translateText("Hello <@123> `code` https://example.com"), "你好 <@123> `code` https://example.com")
    assert.equal(r.calls.length, before, "Repeated text should use cache")
    r.fetch(async url => {
        assert.equal(new URL(url).searchParams.get("langpair"), "autodetect|zh-CN")
        return { ok: true, json: async () => ({ responseStatus: "200", responseData: { translatedText: "你好" } }) }
    })
    assert.equal(await r.api.translateWithProvider("Hello", "zh-CN", { translator: 5, mymemory_source: "auto" }), "你好")
    r.fetch(async () => ({ ok: true, json: async () => ({ responseStatus: 403, responseData: { translatedText: "ERROR" } }) }))
    await assert.rejects(r.api.translateWithProvider("Hello", "zh-CN", { translator: 5 }), /language pair/)
    r.fetch(async () => ({ ok: true, json: async () => ({ responseStatus: 403, quotaFinished: true }) }))
    await assert.rejects(r.api.translateWithProvider("Hello", "zh-CN", { translator: 5 }), /每日额度/)
})

test("MyMemory splits Unicode messages without truncating text or protected tokens", async () => {
    const r = await runtime()
    const queries = []
    r.fetch(async url => {
        const query = new URL(url).searchParams
        const text = query.get("q")
        assert.ok(Buffer.byteLength(text, 'utf8') <= 500)
        queries.push(text)
        return { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: text } }) }
    })
    // Chinese, supplementary-plane characters, boundary whitespace and code placeholders.
    const original = "Start " + "你好😀".repeat(130) + " [[123]]\n" + "message ".repeat(100)
    assert.equal(await r.api.translateWithProvider(original, "ja", { translator: 5, mymemory_source: "en" }), original)
    assert.ok(queries.length > 2)
    assert.ok(queries.some(text => text.includes('[[123]]')))
    r.fetch(async () => ({ ok: true, json: async () => ({ responseStatus: '200', responseData: { translatedText: 'A &amp; B &#x1f600; &quot;OK&quot;' } }) }))
    assert.equal(await r.api.translateWithProvider("Test", "ja", { translator: 5 }), 'A & B 😀 "OK"')
    let calls = 0
    r.fetch(async () => { calls++; return { ok: true, json: async () => ({ responseStatus: 429, quotaFinished: true }) } })
    await assert.rejects(r.api.translateWithProvider(original, "ja", { translator: 5 }), /每日额度/)
    assert.equal(calls, 1, "Quota errors should stop remaining chunks")
})

test("cache keys respect source language, target and provider configuration", async () => {
    const r = await runtime()
    Object.assign(r.settings, { translator: 5, mymemory_source: "en" })
    r.fetch(async url => ({ ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: new URL(url).searchParams.get("langpair") } }) }))
    assert.equal(await r.api.translateText("sample"), "en|zh-CN")
    r.settings.mymemory_source = "ja"
    assert.equal(await r.api.translateText("sample"), "ja|zh-CN")
    assert.equal(await r.api.translateText("sample", "de"), "ja|de")
    assert.equal(r.calls.length, 3)
})






test("request timeout also covers a stalled response body", async () => {
    const r = await runtime({ requestTimeout: 25 })
    r.fetch(async () => ({ ok: true, json: () => new Promise(() => {}) }))
    await assert.rejects(r.api.fetchJson("https://example.com/stalled"), /timed out/)
})



test("visible mode translates only viewport messages and follows scrolling, not channel history", async () => {
    const r = await runtime()
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible", translator: 2 })
    r.add("visible-a")
    r.add("history-b", { content: "Old history" })
    r.add("incoming-c", { content: "New but off-screen" })
    let ids = ["visible-a"], scrolling = false
    const translated = []
    r.fetch(async (_, options) => { translated.push(JSON.parse(options.body)[0].Text); return { ok: true, json: async () => [{ translations: [{ text: "译文" }] }] } })
    r.native(async method => {
        if (method === "chat.visibleMessages") return { supported: true, ids, scrolling }
        throw Error("Unexpected native method")
    })
    const stop = r.api.auto()
    r.listeners.get("MESSAGE_CREATE")({ message: r.messages.get("channel:incoming-c") })
    await wait(250)
    assert.deepEqual(translated, ["Hello"])
    assert.equal(r.messages.get("channel:history-b").content, "Old history")
    assert.equal(r.messages.get("channel:incoming-c").content, "New but off-screen")
    scrolling = true; ids = ["history-b"]
    await wait(550)
    assert.equal(translated.length, 1, "Do not translate fast-scrolling cells")
    scrolling = false
    await wait(1000)
    assert.deepEqual(translated, ["Hello", "Old history"])
    assert.match(r.messages.get("channel:history-b").content, /译文/)
    stop(); r.api.clearTranslations()
})

test("visible mode rechecks viewport before applying a slow translation", async () => {
    const r = await runtime()
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible", translator: 2 })
    r.add("slow")
    let ids = ["slow"], finish
    r.native(async method => {
        if (method === "chat.visibleMessages") return { supported: true, ids, scrolling: false }
        throw Error("Unexpected method")
    })
    r.fetch(() => new Promise(resolve => { finish = resolve }))
    const stop = r.api.auto()
    await wait(200)
    assert.equal(typeof finish, "function")
    ids = [] // Scroll away before the polling timer runs again.
    finish({ ok: true, json: async () => [{ translations: [{ text: "Should not apply" }] }] })
    await wait(50)
    assert.equal(r.messages.get("channel:slow").content, "Hello")
    stop(); r.api.clearTranslations()
})

test("removed Apple selection migrates to keyless MyMemory and an old host pauses visible mode", async () => {
    const r = await runtime({ initialSettings: { translator: 6, apple_source: "en" } })
    assert.equal(r.settings.translator, 5)
    assert.equal(r.settings.apple_source, undefined)
    assert.equal(r.api.providers.length, 9)
    assert.match(r.api.providers[7], /Google Translate/)
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible" })
    r.native(async () => { throw Error("Unknown method chat.visibleMessages") })
    r.add("offscreen")
    const stop = r.api.auto()
    await wait(150)
    assert.equal(r.calls.length, 0)
    assert.equal(r.toasts.length, 1)
    assert.equal(r.settings.auto_status, "paused")
    assert.match(r.settings.auto_last_error, /Unknown method/)
    await r.tick(61000)
    assert.equal(r.toasts.length, 1)
    stop()
})

test("unload during the visibility precheck cannot start a translation request", async () => {
    const r = await runtime()
    let permit
    const pending = r.api.translateMessage(r.add("precheck"), () => new Promise(resolve => { permit = resolve }))
    r.api.clearTranslations()
    permit(true)
    await pending
    assert.equal(r.calls.length, 0)
})

test("temporary network failure retries the queued message without a new incoming event", async () => {
    const r = await runtime()
    r.settings.auto_enabled = true
    let requests = 0
    r.fetch(async () => ++requests === 1 ? { ok: false, status: 503 }
        : { ok: true, json: async () => [{ translations: [{ text: "恢复成功" }] }] })
    const stop = r.api.auto()
    r.listeners.get("MESSAGE_CREATE")({ message: r.add("retry") })
    await wait(160)
    assert.equal(r.settings.auto_status, "backoff")
    assert.match(r.settings.auto_last_error, /HTTP 503/)
    await r.tick(5100)
    assert.equal(requests, 2)
    assert.match(r.messages.get("channel:retry").content, /恢复成功/)
    assert.notEqual(r.settings.auto_status, "paused")
    assert.equal(r.toasts.length, 1)
    stop(); r.api.clearTranslations()
})

test("rate limiting stops after three failures without repeating 60-second notifications", async () => {
    const r = await runtime()
    r.settings.auto_enabled = true
    r.fetch(async () => ({ ok: false, status: 429, headers: { get: () => "90" } }))
    const stop = r.api.auto()
    r.listeners.get("MESSAGE_CREATE")({ message: r.add("limited") })
    await wait(160)
    assert.equal(r.settings.auto_status, "backoff")
    assert.ok(r.settings.auto_retry_at - Date.now() > 85000, "Honor Retry-After")
    await r.tick(91000)
    assert.equal(r.calls.length, 2)
    await r.tick(121000)
    assert.equal(r.calls.length, 3)
    assert.equal(r.settings.auto_status, "paused")
    await r.tick(1000000)
    assert.equal(r.calls.length, 3)
    assert.equal(r.toasts.length, 1)
    stop()
})

test("missing credentials pause once and correcting the configuration resumes the visible message", async () => {
    const r = await runtime()
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible", azure_key: "" })
    r.add("config")
    r.native(async () => ({ supported: true, ids: ["config"], scrolling: false }))
    const stop = r.api.auto()
    await wait(160)
    assert.equal(r.settings.auto_status, "paused")
    assert.equal(r.settings.auto_error_kind, "config")
    await r.tick(3600000)
    assert.equal(r.toasts.length, 1)
    assert.equal(r.calls.length, 0)
    r.settings.azure_key = "corrected-key"
    await r.tick(600)
    await wait(150)
    assert.equal(r.calls.length, 1)
    assert.match(r.messages.get("channel:config").content, /你好/)
    stop(); r.api.clearTranslations()
})

test("one HTTP 400 message is skipped while other visible messages continue", async () => {
    const r = await runtime()
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible" })
    r.add("bad", { content: "Bad input" }); r.add("good", { content: "Good input" })
    r.native(async () => ({ supported: true, ids: ["bad", "good"], scrolling: false }))
    r.fetch(async (_, options) => JSON.parse(options.body)[0].Text.startsWith("Bad") ? { ok: false, status: 400 }
        : { ok: true, json: async () => [{ translations: [{ text: "好消息" }] }] })
    const stop = r.api.auto()
    await wait(1550)
    assert.equal(r.messages.get("channel:bad").content, "Bad input")
    assert.match(r.messages.get("channel:good").content, /好消息/)
    assert.notEqual(r.settings.auto_status, "paused")
    await r.tick(61000)
    await wait(150)
    assert.equal(r.calls.length, 2)
    stop(); r.api.clearTranslations()
})

test("an error from the previous service cannot pause the newly selected service or lose a pending message", async () => {
    const r = await runtime()
    Object.assign(r.settings, { auto_enabled: true, auto_mode: "visible" })
    r.add("switch")
    let finishOld
    r.native(async () => ({ supported: true, ids: ["switch"], scrolling: false }))
    r.fetch(async url => url.includes('microsofttranslator') ? new Promise(resolve => { finishOld = resolve })
        : { ok: true, json: async () => ({ translatedText: "新服务成功" }) })
    const stop = r.api.auto()
    await wait(160)
    assert.equal(typeof finishOld, "function")
    Object.assign(r.settings, { translator: 3, libre_url: "https://libre.example" })
    await r.tick(600)
    await wait(150)
    finishOld({ ok: false, status: 503 })
    await wait(0)
    await r.tick(1400)
    await wait(150)
    assert.match(r.messages.get("channel:switch").content, /新服务成功/)
    assert.equal(r.toasts.length, 0)
    assert.notEqual(r.settings.auto_status, "paused")
    stop(); r.api.clearTranslations()
})

