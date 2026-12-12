import { type ReactNode, memo, useMemo } from 'react';

import { type Inline, parse } from '../lib/format';

function renderInline(nodes: Inline[]): ReactNode {
    return nodes.map((node, index) => {
        switch (node.type) {
            case 'text':
                return node.text;
            case 'bold':
                return <strong key={index}>{renderInline(node.children)}</strong>;
            case 'italic':
                return <em key={index}>{renderInline(node.children)}</em>;
            case 'strike':
                return <s key={index}>{renderInline(node.children)}</s>;
            case 'code':
                return (
                    <code
                        key={index}
                        className="rounded border border-line bg-wash px-1 py-px font-mono text-[0.85em] text-danger"
                    >
                        {node.text}
                    </code>
                );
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

export default memo(function FormattedText({ body }: { body: string }) {
    const blocks = useMemo(() => parse(body), [body]);

    return (
        <div className="text-[15px] leading-[1.46] break-words whitespace-pre-wrap">
            {blocks.map((block, index) => {
                switch (block.type) {
                    case 'paragraph':
                        return <p key={index}>{renderInline(block.children)}</p>;
                    case 'quote':
                        return (
                            <blockquote key={index} className="my-1 border-l-4 border-line-strong/40 pl-3 text-ink">
                                {renderInline(block.children)}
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
