import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import vm from "node:vm"

// Run after build. Evaluate the shipped IIFE exactly as Distra's Vendetta adapter does.
test("Distra name guard permits Enhanced alongside the disabled built-in Lite", async () => {
    const manifest = JSON.parse(await readFile('dist/dislate/manifest.json', 'utf8'))
    const builtins = [{ manifest: { name: 'Dislate Lite' }, enabled: false }]
    const twin = builtins.find(other => other.manifest.name.trim().toLowerCase() === manifest.name.trim().toLowerCase())
    assert.equal(twin, undefined)
    assert.equal(manifest.name, 'Dislate Enhanced')
})

test("built plugin starts, exposes and renders settings, and cleans up", async () => {
    const code = await readFile('dist/dislate/index.js', 'utf8')
    const manifest = JSON.parse(await readFile('dist/dislate/manifest.json', 'utf8'))
    const listeners = new Map()
    const navigation = []
    const openedURLs = []
    let patches = 0, commands = 0
    const Row = () => {}; Row.Icon = () => {}; Row.Arrow = () => {}
    const React = {
        Fragment: "Fragment",
        createElement(type, props, ...children) { assert.ok(type, 'Rendered component must exist'); return { type, props, children } },
        useEffect() {}, useState: value => [value, () => {}]
    }
    const vendetta = {
        metro: {
            findByName: () => undefined,
            findByProps: (...props) => props.includes('openLazy') ? { openLazy() {}, hideActionSheet() {} }
                : props.includes('ActionSheetRow') ? { ActionSheetRow: Row } : { sendBotMessage() {} },
            findByStoreName: () => ({ getMessage() {}, getChannel() {}, getCurrentUser() { return { id: 'me' } }, getChannelId() { return 'channel' } }),
            common: { React, ReactNative: { ScrollView: 'ScrollView', Text: 'Text', Image: 'Image' },
                stylesheet: { createThemedStyleSheet: styles => styles }, constants: { Fonts: { PRIMARY_BOLD: 'bold' } },
                NavigationNative: { useNavigation: () => ({ push: (route, page) => navigation.push(page) }) }, url: { openURL: target => openedURLs.push(target) }, clipboard: { setString() {} },
                FluxDispatcher: { dispatch() {}, subscribe: (type, fn) => listeners.set(type, fn), unsubscribe: type => listeners.delete(type) }
            }
        },
        patcher: { before() { patches++; return () => patches-- }, after() { patches++; return () => patches-- } },
        ui: { semanticColors: {}, assets: { getAssetIDByName: () => 1 },
            components: { Forms: { FormRow: Row, FormInput: Row, FormSwitchRow: Row }, Codeblock: Row },
            alerts: { showConfirmationAlert() {} }, toasts: { showToast() {} }
        },
        utils: { findInReactTree() {} }, plugin: { storage: {}, manifest },
        commands: { registerCommand() { commands++; return () => commands-- } },
        storage: { useProxy() {} }, logger: { error() {} }
    }
    const context = vm.createContext({ vendetta, setTimeout, clearTimeout, URLSearchParams, AbortController })
    const factory = vm.runInContext(`vendetta=>{return ${code}}`, context)
    const result = factory(vendetta)
    const plugin = result.default ?? result
    plugin.onLoad()
    assert.equal(patches, 1)
    assert.equal(commands, 1)
    assert.ok(listeners.has('MESSAGE_CREATE'))
    assert.ok(listeners.has('CHANNEL_SELECT'))
    assert.equal(typeof plugin.settings, 'function')
    const settingsTree = plugin.settings()
    assert.match(JSON.stringify(settingsTree), /Dislate Enhanced/)
    assert.match(JSON.stringify(settingsTree), /自动翻译/)
    assert.match(JSON.stringify(settingsTree), /消息下方翻译按钮/)
    function findLabel(node, label) {
        if (!node || typeof node !== 'object') return
        if (node.props?.label === label) return node
        for (const child of (Array.isArray(node) ? node : node.children ?? [])) {
            const match = findLabel(child, label)
            if (match) return match
        }
    }
    vendetta.plugin.storage.translator = 5
    findLabel(settingsTree, 'Translator').props.onPress()
    const providerPage = navigation.at(-1).render()
    assert.match(JSON.stringify(providerPage), /MyMemory source language/)
    assert.match(JSON.stringify(providerPage), /Free, no API key required/)
    vendetta.plugin.storage.translator = 7
    const googlePage = navigation.at(-1).render()
    assert.ok(findLabel(googlePage, "Google Translate"))
    assert.ok(!JSON.stringify(googlePage).includes("WebView"))
    assert.ok(!JSON.stringify(plugin.settings()).includes("诊断"))
    assert.ok(findLabel(plugin.settings(), "自动翻译状态（点击恢复）"))
    vendetta.plugin.storage.translator = 8
    const biliPage = navigation.at(-1).render()
    assert.ok(findLabel(biliPage, "B 站 Index-Translate"))
    assert.ok(!JSON.stringify(biliPage).includes("API key (optional"))
    plugin.onUnload()
    assert.equal(patches, 0)
    assert.equal(commands, 0)
    assert.equal(listeners.size, 0)
})
