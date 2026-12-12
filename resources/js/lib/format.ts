export type Inline =
    | { type: 'text'; text: string }
    | { type: 'bold' | 'italic' | 'strike'; children: Inline[] }
    | { type: 'code'; text: string }
    | { type: 'link'; href: string }
    | { type: 'mention'; userId: number };

export type Block =
    | { type: 'paragraph'; children: Inline[] }
    | { type: 'quote'; children: Inline[] }
    | { type: 'codeblock'; text: string };

const MARKERS: Record<string, 'bold' | 'italic' | 'strike'> = { '*': 'bold', _: 'italic', '~': 'strike' };
const TRAILING_URL_PUNCTUATION = '.,;:!?)]}\'"';

const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);
const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

// Slack-style markers need a boundary: an opener follows a space, `(` or another marker and precedes a non-space; a
// closer follows a non-space and precedes a non-word character. That keeps `2 * 3` and `snake_case` literal.
// Returns the closer index, or -(stop + 1) when the line ends at `stop` with none: no later opener on that line can
// find one either, which keeps hostile bodies of unclosed markers linear.
function findCloser(text: string, marker: string, from: number): number {
    let j = from;
    for (; j < text.length && text[j] !== '\n'; j++) {
        if (text[j] === marker && j > from && !isSpace(text[j - 1]) && !isWordChar(text[j + 1])) return j;
    }
    return -(j + 1);
}

function linkEnd(text: string, start: number): number {
    if (!/^https?:\/\//i.test(text.slice(start, start + 8))) return -1;

    let end = start;
    while (end < text.length && !isSpace(text[end])) end++;
    while (end > start && TRAILING_URL_PUNCTUATION.includes(text[end - 1])) end--;
    const href = text.slice(start, end);

    try {
        const url = new URL(href);
        const web = url.protocol === 'http:' || url.protocol === 'https:';
        // `https://google.com@evil.com` would display one host and open another.
        return web && url.hostname && !url.username && !url.password ? end : -1;
    } catch {
        return -1;
    }
}

function parseInline(text: string): Inline[] {
    const out: Inline[] = [];
    let buffer = '';
    const flush = () => {
        if (buffer) out.push({ type: 'text', text: buffer });
        buffer = '';
    };

    const noCloserUntil: Record<string, number> = {};

    let i = 0;
    while (i < text.length) {
        const char = text[i];
        const before = text[i - 1];

        if (char === '`') {
            let run = 1;
            while (text[i + run] === '`') run++;
            const fence = '`'.repeat(run);
            const close = text.indexOf(fence, i + run);
            const content = close === -1 ? '' : text.slice(i + run, close);
            if (close !== -1 && content && !content.includes('\n')) {
                flush();
                out.push({ type: 'code', text: content });
                i = close + run;
                continue;
            }
            buffer += fence;
            i += run;
            continue;
        }

        if (char === '<' && text[i + 1] === '@') {
            const token = /^<@(\d{1,18})>/.exec(text.slice(i, i + 24));
            if (token) {
                flush();
                out.push({ type: 'mention', userId: Number(token[1]) });
                i += token[0].length;
                continue;
            }
        }

        if ((char === 'h' || char === 'H') && (isSpace(before) || before === '(')) {
            const end = linkEnd(text, i);
            if (end !== -1) {
                flush();
                out.push({ type: 'link', href: text.slice(i, end) });
                i = end;
                continue;
            }
        }

        const kind = MARKERS[char];
        if (
            kind &&
            (isSpace(before) || before === '(' || before in MARKERS) &&
            !isSpace(text[i + 1]) &&
            i + 1 > (noCloserUntil[char] ?? -1)
        ) {
            const close = findCloser(text, char, i + 1);
            if (close >= 0) {
                flush();
                out.push({ type: kind, children: parseInline(text.slice(i + 1, close)) });
                i = close + 1;
                continue;
            }
            noCloserUntil[char] = -close - 1;
        }

        buffer += char;
        i++;
    }

    flush();
    return out;
}

export function parse(body: string): Block[] {
    const lines = body.split('\n');
    const blocks: Block[] = [];
    let paragraph: string[] = [];

    const flushParagraph = () => {
        const text = paragraph.join('\n');
        if (text.trim()) blocks.push({ type: 'paragraph', children: parseInline(text) });
        paragraph = [];
    };

    let i = 0;
    while (i < lines.length) {
        const line = lines[i];

        if (line.trimStart().startsWith('```')) {
            const close = lines.findIndex((candidate, index) => index > i && candidate.trim() === '```');
            if (close !== -1) {
                flushParagraph();
                blocks.push({ type: 'codeblock', text: lines.slice(i + 1, close).join('\n') });
                i = close + 1;
                continue;
            }
        }

        if (line.startsWith('> ')) {
            flushParagraph();
            const quoted: string[] = [];
            while (i < lines.length && lines[i].startsWith('> ')) quoted.push(lines[i++].slice(2));
            blocks.push({ type: 'quote', children: parseInline(quoted.join('\n')) });
            continue;
        }

        paragraph.push(line);
        i++;
    }

    flushParagraph();
    return blocks;
}
