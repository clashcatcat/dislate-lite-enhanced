// Snowflakes exceed Number.MAX_SAFE_INTEGER. Compare their decimal strings exactly.
export function compareMessageIds(left: string, right: string) {
    if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
        if (left.length !== right.length) return left.length - right.length
        return left < right ? -1 : left > right ? 1 : 0
    }
    return 0
}
