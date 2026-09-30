/** Coerce an arbitrary tool result to display text; objects become pretty JSON. */
export function toolResultToString(result: unknown): string {
    if (result === null || result === undefined) {
        return '';
    }
    if (typeof result === 'string') {
        return result;
    }
    if (typeof result === 'object') {
        try {
            return JSON.stringify(result, null, 2);
        } catch {
            return String(result);
        }
    }
    return String(result);
}
