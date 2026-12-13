// Prefix beats word-start beats substring; ties keep the caller's order (channels, then DMs, then people).
export function rank<T extends { label: string }>(query: string, items: T[], limit = 8): T[] {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, limit);

    const score = (label: string) => {
        const text = label.toLowerCase();
        if (text.startsWith(q)) return 0;
        if (new RegExp(`[\\s_-]${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text)) return 1;
        return text.includes(q) ? 2 : null;
    };

    return items
        .map((item, index) => ({ item, index, score: score(item.label) }))
        .filter((row): row is typeof row & { score: number } => row.score !== null)
        .sort((a, b) => a.score - b.score || a.index - b.index)
        .slice(0, limit)
        .map((row) => row.item);
}
