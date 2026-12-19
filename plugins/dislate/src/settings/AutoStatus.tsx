import { React, ReactNative, clipboard } from "@vendetta/metro/common"
import { Forms } from "@vendetta/ui/components"
import { semanticColors } from "@vendetta/ui"
import { useProxy } from "@vendetta/storage"
import { showToast } from "@vendetta/ui/toasts"
import { settings } from "../config"
import { providers } from "../api/providers"
import { autoStatusLabel } from "../autoStatus"
const { FormRow } = Forms
const advice = {
    bridge: "请确认已替换新版 Distra dylib 并完全重启 Discord。仅更新翻译插件不够。若不使用新宿主，可关闭“仅翻译屏幕可见消息”，改用新消息模式。",
    config: "检查 Translator 中的地址、密钥、模型和语言代码。修改配置后自动重新检查。",
    quota: "匿名服务额度耗尽时，点击恢复不能增加额度。请等待服务额度恢复，或选择其他服务。",
    blocked: "到 Translator → Google → App 内页面查看。若没有验证码，点窗口顶部“诊断”或“复制 Google 网页诊断”；拒绝页面不等于存在可完成的校验。只有真实译文返回才恢复。",
    rate: "已尊重服务的等待时间。持续限流时请等待，或选择其他服务；不要连续点击恢复。",
    network: "检查网络连接或服务是否可达。暂时故障会自动重试，连续失败 3 次后暂停。",
    message: "这一条消息已跳过，其他可见消息会继续翻译。"
}
export default () => {
    useProxy(settings)
    const [now, setNow] = React.useState(Date.now())
    React.useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
    }, [])
    const details = [
        `状态：${autoStatusLabel(now)}`,
        `服务：${providers[settings.translator] ?? "未知"}`,
        `模式：${settings.auto_mode === "visible" ? "仅屏幕可见消息" : "当前频道新收到消息"}`,
        `目标语言：${settings.target_lang}`,
        `说明：${settings.auto_pause_reason || "无"}`,
        `最后错误：${settings.auto_last_error || "暂无"}`
    ].join("\n\n")
    return <ReactNative.ScrollView style={{ flex: 1 }}>
        <ReactNative.Text selectable style={{ padding: 16, color: semanticColors.TEXT_NORMAL, fontSize: 15 }}>{details}</ReactNative.Text>
        <ReactNative.Text selectable style={{ padding: 16, color: semanticColors.TEXT_NORMAL, fontSize: 15 }}>
            {advice[settings.auto_error_kind] ?? "开启自动翻译后，停留在聊天频道；仅可见消息模式会在滚动停止后处理当前可见消息。"}
        </ReactNative.Text>
        <FormRow label="重新检查并恢复" subLabel="重新检查宿主和当前服务。不会解除服务端额度或验证限制；配置有误时需先修改配置。"
            onPress={() => { settings.auto_resume_nonce = (settings.auto_resume_nonce ?? 0) + 1; showToast("已请求重新检查，请返回聊天频道") }} />
        <FormRow label="复制完整诊断" onPress={() => { clipboard.setString(details); showToast("已复制完整诊断") }} />
    </ReactNative.ScrollView>
}
