export const BUTTON_ACTION = "dislate.message.translate"

function clean(nodes: any[]): any[] {
    return nodes.flatMap((node, index) => {
        if (node?.target?.action === BUTTON_ACTION) return []
        // Remove the explicit line break from the old footer when reusing a cached row.
        if (node?.type === "text" && ["\n", "\u00a0", " "].includes(node.content) && nodes[index + 1]?.target?.action === BUTTON_ACTION) return []
        if (!Array.isArray(node?.content)) return [node]
        const content = clean(node.content)
        return content.length || !node.content.length ? [{ ...node, content }] : []
    })
}

/** Appends a small inline action, preserving the message's existing line breaks. */
export function withMessageButton(nodes: any[], target: Record<string, unknown>, label: string) {
    const link = { type: "link", content: [{ type: "text", content: label }], target }
    const suffix = [{ type: "text", content: "\u00a0" }, link]
    function trimLineEnd(nodes: any[]) {
        const content = [...nodes]
        while (content.length) {
            const last = content[content.length - 1]
            if (last?.type !== "text" || typeof last.content !== "string" || !/\n$/.test(last.content)) break
            const text = last.content.replace(/\n+$/, "")
            if (text) { content[content.length - 1] = { ...last, content: text }; break }
            content.pop()
        }
        return content
    }
    function append(content: any[]): any[] {
        content = trimLineEnd(content)
        const last = content[content.length - 1]
        if (last?.type === "subtext" && Array.isArray(last.content)) {
            // Already translated: share the existing caption line after the language flags.
            return [...content.slice(0, -1), { ...last, content: [...trimLineEnd(last.content), ...suffix] }]
        }
        if (last?.type === "paragraph" && Array.isArray(last.content)) {
            return [...content.slice(0, -1), { ...last, content: append(last.content) }]
        }
        return [...content, { type: "subtext", content: suffix }]
    }
    return append(clean(nodes))
}
