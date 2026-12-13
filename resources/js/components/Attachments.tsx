import { formatSize } from '../lib/files';
import type { Attachment } from '../types';
import Icon from './Icon';

// Served by `/files/{id}` behind the session. Pictures show inline (the server only says `isImage` for real PNG, JPEG,
// GIF or WebP bytes); anything else is a download chip.
export default function Attachments({ items, onLoad }: { items: Attachment[]; onLoad?: () => void }) {
    if (items.length === 0) return null;

    return (
        <ul aria-label="Attachments" className="mt-1 flex flex-wrap items-start gap-2">
            {items.map((item) =>
                item.isImage ? (
                    <li key={item.id}>
                        <a href={`/files/${item.id}`} target="_blank" rel="noopener noreferrer">
                            <img
                                src={`/files/${item.id}`}
                                alt={item.name}
                                loading="lazy"
                                onLoad={onLoad}
                                className="max-h-72 max-w-full rounded-lg border border-line bg-wash"
                            />
                        </a>
                    </li>
                ) : (
                    <li key={item.id}>
                        <a
                            href={`/files/${item.id}`}
                            download={item.name}
                            className="flex max-w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:bg-white"
                        >
                            <Icon name="paperclip" size={16} />
                            <span className="min-w-0 truncate font-semibold text-link">{item.name}</span>
                            <span className="shrink-0 text-xs text-ink-muted">{formatSize(item.size)}</span>
                        </a>
                    </li>
                ),
            )}
        </ul>
    );
}
