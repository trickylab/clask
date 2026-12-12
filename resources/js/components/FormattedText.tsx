import { type ReactNode, memo, useMemo } from 'react';

import { type Inline, parse } from '../lib/format';
import type { Member } from '../types';

function renderInline(nodes: Inline[], members: Member[], me: number): ReactNode {
    return nodes.map((node, index) => {
        switch (node.type) {
            case 'text':
                return node.text;
            case 'bold':
                return <strong key={index}>{renderInline(node.children, members, me)}</strong>;
            case 'italic':
                return <em key={index}>{renderInline(node.children, members, me)}</em>;
            case 'strike':
                return <s key={index}>{renderInline(node.children, members, me)}</s>;
            case 'code':
                return (
                    <code
                        key={index}
                        className="rounded border border-line bg-wash px-1 py-px font-mono text-[0.85em] text-danger"
                    >
                        {node.text}
                    </code>
                );
            case 'mention': {
                const name = members.find((member) => member.id === node.userId)?.name ?? 'unknown';
                return (
                    <span
                        key={index}
                        className={`rounded px-0.5 font-medium ${
                            node.userId === me ? 'bg-[#fdf2c4] text-[#5c4300]' : 'bg-[#e8f5fa] text-link'
                        }`}
                    >
                        @{name}
                    </span>
                );
            }
            case 'link':
                return (
                    <a
                        key={index}
                        href={node.href}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-link underline"
                    >
                        {node.href}
                    </a>
                );
        }
    });
}

export default memo(function FormattedText({ body, members, me }: { body: string; members: Member[]; me: number }) {
    const blocks = useMemo(() => parse(body), [body]);

    return (
        <div className="text-[15px] leading-[1.46] break-words whitespace-pre-wrap">
            {blocks.map((block, index) => {
                switch (block.type) {
                    case 'paragraph':
                        return <p key={index}>{renderInline(block.children, members, me)}</p>;
                    case 'quote':
                        return (
                            <blockquote key={index} className="my-1 border-l-4 border-line-strong/40 pl-3 text-ink">
                                {renderInline(block.children, members, me)}
                            </blockquote>
                        );
                    case 'codeblock':
                        return (
                            <pre
                                key={index}
                                className="my-1 overflow-x-auto rounded-md border border-line bg-wash p-3 font-mono text-[13px] leading-snug whitespace-pre"
                            >
                                {block.text}
                            </pre>
                        );
                }
            })}
        </div>
    );
});
