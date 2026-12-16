export function callNative<T = any>(method: string, options?: unknown, timeout = 20000): Promise<T> {
    const call = (globalThis as any).distra?.native?.call
    if (typeof call !== "function") return Promise.reject(Error("此功能需要安装新版 Distra 原生 dylib；仅更新翻译插件还不够。"))
    let timer: ReturnType<typeof setTimeout>
    return Promise.race([
        Promise.resolve().then(() => options === undefined ? call(method) : call(method, options)),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("Distra 原生调用超时")), timeout) })
    ]).finally(() => clearTimeout(timer)) as Promise<T>
}
export const visibleMessages = () => callNative<{ supported: boolean, ids: string[], scrolling: boolean }>("chat.visibleMessages")
