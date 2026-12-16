import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"
import vm from "node:vm"
import path from "node:path"

async function runtime() {
    const messages = new Map()
    const listeners = new Map()
    const settings = { translator: 2, azure_key: "test-key", target_lang: "zh-CN", auto_enabled: false }
    const calls = [], updates = [], toasts = []
    let selected = "channel"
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
        contents: 'export * from "./src/api/providers"; export * from "./src/api"; export * from "./src/translation"; export { default as auto } from "./src/patches/AutoTranslate";',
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
    const context = { module: { exports: {} }, mocks: { settings, stores, dispatcher, toasts },
        fetch: async (url, options) => { calls.push({ url, options, body: options?.body && JSON.parse(options.body) }); return fetchImpl(url, options) },
        setTimeout, clearTimeout, AbortController, URLSearchParams }
    vm.runInNewContext(bundle.outputFiles[0].text, context)
    const add = (id, extra = {}) => {
        const message = { id, channel_id: "channel", content: "Hello", author: { id: "other" }, type: 0, ...extra }
        messages.set(`${message.channel_id}:${id}`, message)
        return message
    }
    return { api: context.module.exports, calls, updates, settings, messages, toasts, listeners, add,
        fetch: fn => { fetchImpl = fn }, select: channel => { selected = channel } }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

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
        assert.equal(r.messages.get("channel:manual").content, "Hello\n你好 `[zh-cn]`")
        const before = r.calls.length
        r.api.revertMessage(r.messages.get("channel:manual"))
        assert.equal(r.messages.get("channel:manual").content, "Hello")
        assert.equal(r.calls.length, before)
    })
    await t.test("pending requests deduplicate and cannot overwrite a server edit", async () => {
        let finish
        r.fetch(() => new Promise(resolve => { finish = resolve }))
        const message = r.add("edited")
        const pending = r.api.translateMessage(message)
        const before = r.calls.length
        await r.api.translateMessage(message)
        assert.equal(r.calls.length, before)
        r.messages.set("channel:edited", { ...message, content: "Server edit" })
        finish({ ok: true, json: async () => [{ translations: [{ text: "stale" }] }] })
        await pending
        assert.equal(r.messages.get("channel:edited").content, "Server edit")
    })
    await t.test("unload restores translations and discards in-flight results", async () => {
        let finish
        r.fetch(() => new Promise(resolve => { finish = resolve }))
        const pending = r.api.translateMessage(r.add("unload"))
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
    assert.equal(r.messages.get("channel:valid").content, "Hello\n你好 `[zh-cn]`")
    r.fetch(async () => ({ ok: false, status: 429 }))
    emit(r.add("failure"))
    await wait(180)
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
