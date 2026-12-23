import { test } from "node:test"
import assert from "node:assert/strict"
import { build } from "esbuild"
import vm from "node:vm"
import path from "node:path"

const wait = () => new Promise(resolve => setTimeout(resolve, 0))
async function runtime(available = true) {
    const settings = {}, messages = new Map(), translated = new Set(), calls = [], events = [], toasts = []
    let originalTaps = 0, finish
    const key = message => `${message.channel_id}:${message.id}`
    class RowManager { generate(input) { return { message: { id: input.message.id, channelId: input.message.channel_id, content: [{ type: "text", content: input.message.content }] } } } }
    class ChatManager { determineChangeType() { return 0 } }
    const originalTap = () => originalTaps++
    const handlers = { MessagesHandlers: () => ({ handleTapLink: originalTap }) }
    const directTap = { handleMessagesTapLink: () => originalTaps++ }
    const after = (name, parent, callback) => {
        const original = parent[name]
        const wrapped = function (...args) { const value = original.apply(this, args); return callback(args, value) ?? value }
        parent[name] = wrapped
        return () => { if (parent[name] === wrapped) parent[name] = original }
    }
    const instead = (name, parent, callback) => {
        const original = parent[name]
        const wrapped = function (...args) { return callback(args, original.bind(this)) }
        parent[name] = wrapped
        return () => { if (parent[name] === wrapped) parent[name] = original }
    }
    const mocks = { settings, after, instead,
        findByName: name => available ? ({ RowManager, ChatManager })[name] : undefined,
        findByProps: name => name === "MessagesHandlers" ? handlers : name === "handleMessagesTapLink" ? directTap : undefined,
        findByStoreName: name => name === "MessageStore" ? { getMessage: (channel, id) => messages.get(`${channel}:${id}`) } : { getChannelId: () => "channel" },
        FluxDispatcher: { dispatch: event => events.push(event) }, ReactNative: { processColor: () => -7433577 },
        showToast: text => toasts.push(text),
        isTranslated: message => translated.has(key(message)),
        revertMessage: message => { translated.delete(key(message)); messages.set(key(message), { ...message, content: "Hello" }) },
        translateMessage: async (message, allowed) => {
            calls.push(message.id)
            await new Promise(resolve => { finish = resolve })
            if (!await allowed()) return "skipped"
            translated.add(key(message)); messages.set(key(message), { ...message, content: "Hello\n你好" })
            return "translated"
        }
    }
    const bundle = await build({ entryPoints: [path.resolve("plugins/dislate/src/patches/MessageButton.ts")], bundle: true, write: false, platform: "node", format: "cjs",
        plugins: [{ name: "mocks", setup(builder) {
            builder.onResolve({ filter: /^@vendetta|^\.\.\/translation$/ }, args => ({ path: args.path, namespace: "mock" }))
            builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({ contents: `
                const m=globalThis.mocks;
                export const storage=m.settings,findByName=m.findByName,findByProps=m.findByProps,findByStoreName=m.findByStoreName;
                export const after=m.after,instead=m.instead,FluxDispatcher=m.FluxDispatcher,ReactNative=m.ReactNative,showToast=m.showToast;
                export const isTranslated=m.isTranslated,revertMessage=m.revertMessage,translateMessage=m.translateMessage;
            ` }))
        } }] })
    const context = { module: { exports: {} }, mocks, setTimeout, clearTimeout, setInterval, clearInterval,
        distra: { native: { call: async () => ({ supported: true, ids: [...messages.values()].map(message => message.id), scrolling: false }) } } }
    vm.runInNewContext(bundle.outputFiles[0].text, context)
    const add = (id, type = 0) => { const message = { id, channel_id: "channel", type, content: "Hello", author: { id: "other" } }; messages.set(key(message), message); return message }
    const row = message => new RowManager().generate({ rowType: 1, message: messages.get(key(message)) })
    return { api: context.module.exports, settings, messages, calls, events, toasts, handlers, directTap, originalTap, row, add,
        finish: () => finish(), originalTaps: () => originalTaps, chat: () => new ChatManager() }
}

test("manual button decorates ordinary and reply rows without modifying stored text", async () => {
    const r = await runtime(), ordinary = r.add("normal"), reply = r.add("reply", 19), system = r.add("system", 7)
    const stop = r.api.default()
    try {
        await wait()
        for (const message of [ordinary, reply]) {
            const content = r.row(message).message.content
            assert.equal(content.at(-1).content[0].content, "文ᴬ")
            assert.equal(content.at(-1).target.messageId, message.id)
            assert.equal(content.at(-1).target.url, undefined)
            assert.equal(r.messages.get(`channel:${message.id}`).content, "Hello")
        }
        assert.equal(r.row(system).message.content.length, 1)
        assert.equal(r.calls.length, 0, "Rendering a button never starts translation")
        r.settings.message_buttons = false
        assert.equal(r.row(reply).message.content.length, 1)
    } finally { await stop() }
    assert.equal(r.row(ordinary).message.content.length, 1)
})

test("one tap translates, repeated busy taps deduplicate, and the next tap restores", async () => {
    const r = await runtime(), message = r.add("m"), stop = r.api.default()
    const instance = r.handlers.MessagesHandlers()
    try {
        const data = r.row(message).message.content.at(-1).target
        instance.handleTapLink({ nativeEvent: { data } })
        instance.handleTapLink({ nativeEvent: { data } })
        assert.deepEqual(r.calls, ["m"])
        assert.equal(r.row(message).message.content.at(-1).content[0].content, "⋯")
        r.finish(); await wait()
        assert.match(r.messages.get("channel:m").content, /你好/)
        assert.equal(r.row(message).message.content.at(-1).content[0].content, "文ᴬ ↶")
        r.directTap.handleMessagesTapLink({ tapLinkData: { data } })
        assert.equal(r.messages.get("channel:m").content, "Hello")
        assert.deepEqual(r.calls, ["m"])
        instance.handleTapLink({ nativeEvent: { data: { url: "https://example.com" } } })
        assert.equal(r.originalTaps(), 1, "Ordinary links keep their original handler")
        r.settings.message_buttons = false
        instance.handleTapLink({ nativeEvent: { data } })
        assert.deepEqual(r.calls, ["m"])
    } finally { await stop() }
    assert.equal(instance.handleTapLink, r.originalTap)
})

test("stopping buttons prevents an in-flight manual translation from showing", async () => {
    const r = await runtime(), message = r.add("m"), stop = r.api.default()
    const instance = r.handlers.MessagesHandlers()
    instance.handleTapLink({ nativeEvent: { target: r.row(message).message.content.at(-1).target } })
    await stop()
    r.finish(); await wait()
    assert.equal(r.messages.get("channel:m").content, "Hello")
    assert.equal(r.row(message).message.content.length, 1)
})

test("missing native chat-row modules disable only the button feature", async () => {
    const r = await runtime(false), message = r.add("m")
    const stop = r.api.default()
    assert.equal(r.row(message).message.content.length, 1)
    await stop()
})
