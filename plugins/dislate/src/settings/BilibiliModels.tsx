import { React, ReactNative, stylesheet } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { semanticColors } from "@vendetta/ui"
import { useProxy } from "@vendetta/storage"
import { settings } from "../config"
import { fetchJson } from "../api/providers"
import { BILIBILI_MODELS, resolveBilibiliModel, probeBilibili } from "../api/Bilibili"
import type { BilibiliProbeResult } from "../api/Bilibili"

const { FormRow } = Forms
const styles = stylesheet.createThemedStyleSheet({ testLabel: { color: semanticColors.TEXT_LINK, fontSize: 14 } })
export default function BilibiliModels() {
    useProxy(settings)
    const [results, setResults] = React.useState({} as Record<string, BilibiliProbeResult>)
    const [testing, setTesting] = React.useState("")
    const busy = React.useRef(false)
    const mounted = React.useRef(true)
    React.useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
    const run = async (ids: string[]) => {
        if (busy.current) return
        busy.current = true
        try {
            for (const id of ids) {
                if (!mounted.current) break
                setTesting(id)
                const result = await probeBilibili(id, fetchJson)
                if (mounted.current) setResults(previous => ({ ...previous, [id]: result }))
            }
        } finally {
            busy.current = false
            if (mounted.current) setTesting("")
        }
    }
    const status = (id: string) => {
        if (testing === id) return "等待／测试中…"
        const result = results[id]
        if (!result) return "未测试"
        const time = new Date(result.checkedAt).toLocaleTimeString()
        return `${result.ok ? "✓ 可用" : "✕ " + result.detail}${result.elapsedMs === undefined ? "" : ` · ${(result.elapsedMs / 1000).toFixed(2)} 秒`} · ${time}`
    }
    return <>
        <FormRow label="B 站翻译模型" subLabel="点模型切换；点右侧测试检查当前网络。只发送固定短句，不读取聊天、不切换模型。结果为本次完整响应耗时，不含本地排队；短句可用不保证长文或后续请求同样快。" />
        {BILIBILI_MODELS.map(model => <FormRow key={model.id}
            label={`${resolveBilibiliModel(settings.bili_model) === model.id ? "✓ " : ""}${model.name}`}
            subLabel={`${model.description}\n${status(model.id)}`}
            onPress={() => { settings.bili_model = model.id }}
            trailing={() => <ReactNative.TouchableOpacity accessibilityRole="button" accessibilityLabel={`测试 ${model.name}`}
                disabled={Boolean(testing)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={(event) => { event?.stopPropagation?.(); void run([model.id]) }}
                style={{ padding: 8, opacity: testing ? 0.4 : 1 }}>
                <ReactNative.Text style={styles.testLabel}>测试</ReactNative.Text>
            </ReactNative.TouchableOpacity>} />)}
        <FormRow label={testing ? "正在测试，请稍候…" : "依次测试三个模型"}
            subLabel="串行测试，每个请求最多等待 30 秒；429 时遵守公共服务的冷却时间。结果仅在本页保留。"
            onPress={() => { void run(BILIBILI_MODELS.map(model => model.id)) }} />
    </>
}
