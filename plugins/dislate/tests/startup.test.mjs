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
    const requests = []
    const hooks = []
    let hookIndex = 0, finishProbe
    let patches = 0, commands = 0
    const Row = () => {}; Row.Icon = () => {}; Row.Arrow = () => {}
    const React = {
        Fragment: "Fragment",
        createElement(type, props, ...children) { assert.ok(type, 'Rendered component must exist'); return { type, props, children } },
        useEffect() {},
        useState(value) { const index = hookIndex++; if (!(index in hooks)) hooks[index] = value; return [hooks[index], next => { hooks[index] = typeof next === 'function' ? next(hooks[index]) : next }] },
        useRef(value) { const index = hookIndex++; return hooks[index] ??= { current: value } }
    }
    const vendetta = {
        metro: {
            findByName: () => undefined,
            findByProps: (...props) => props.includes('openLazy') ? { openLazy() {}, hideActionSheet() {} }
                : props.includes('ActionSheetRow') ? { ActionSheetRow: Row } : { sendBotMessage() {} },
            findByStoreName: () => ({ getMessage() {}, getChannel() {}, getCurrentUser() { return { id: 'me' } }, getChannelId() { return 'channel' } }),
            common: { React, ReactNative: { ScrollView: 'ScrollView', Text: 'Text', Image: 'Image', TouchableOpacity: 'TouchableOpacity' },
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
    const context = vm.createContext({ vendetta, setTimeout, clearTimeout, URLSearchParams, AbortController,
        fetch: async (url, options) => { requests.push({ url, body: JSON.parse(options.body) }); return new Promise(resolve => { finishProbe = resolve }) } })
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
    const modelNode = biliPage.children.find(node => typeof node?.type === 'function' && node.type !== Row)
    assert.ok(modelNode, 'Bilibili model picker is mounted in the settings page')
    const renderModels = () => { hookIndex = 0; return modelNode.type() }
    let models = renderModels()
    assert.ok(findLabel(models, '✓ 35B-A3B · 旗舰'), 'An update preserves the current 35B default')
    findLabel(models, '9B · 均衡').props.onPress()
    assert.equal(vendetta.plugin.storage.bili_model, 'Index-Translate-9B')
    models = renderModels()
    assert.ok(findLabel(models, '✓ 9B · 均衡'))
    const testButton = findLabel(models, '2B · 快速').props.trailing()
    let stopped = false
    testButton.props.onPress({ stopPropagation() { stopped = true } })
    testButton.props.onPress({ stopPropagation() {} })
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(stopped, true, 'The test tap must not also select the model row')
    assert.equal(requests.length, 1, 'Repeated taps cannot launch duplicate probes')
    assert.equal(requests[0].body.model, 'Index-Translate-2B')
    assert.equal(vendetta.plugin.storage.bili_model, 'Index-Translate-9B')
    assert.match(findLabel(renderModels(), '2B · 快速').props.subLabel, /测试中/)
    finishProbe({ ok: true, json: async () => ({ choices: [{ message: { content: '你好，这是测试。' }, finish_reason: 'stop' }] }) })
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.match(findLabel(renderModels(), '2B · 快速').props.subLabel, /✓ 可用.*秒/)
    plugin.onUnload()
    assert.equal(patches, 0)
    assert.equal(commands, 0)
    assert.equal(listeners.size, 0)
})
