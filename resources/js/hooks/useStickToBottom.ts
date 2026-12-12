import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { Message } from '../types';

const NEAR_BOTTOM_PX = 80;

// Scroll anchoring for a chat list. Mount: jump to the bottom. A new last message follows the user only when they are
// already near the bottom or sent it; otherwise it counts as unseen. An older page prepended at the top keeps the
// visible message where it was.
export function useStickToBottom(
    messages: Message[],
    currentUserId: number,
): { ref: RefObject<HTMLOListElement | null>; unseen: number; scrollToBottom: () => void; onScroll: () => void } {
    const ref = useRef<HTMLOListElement | null>(null);
    const [unseen, setUnseen] = useState(0);
    const first = useRef<{ id: number; offset: number } | null>(null);
    const last = useRef<number | null>(null);
    const mounted = useRef(false);

    const distanceFromBottom = () => {
        const el = ref.current;
        return el ? el.scrollHeight - el.scrollTop - el.clientHeight : 0;
    };

    const scrollToBottom = useCallback(() => {
        const el = ref.current;
        if (el) el.scrollTop = el.scrollHeight;
        setUnseen(0);
    }, []);

    const onScroll = useCallback(() => {
        if (distanceFromBottom() <= NEAR_BOTTOM_PX) setUnseen(0);
    }, []);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;

        const newestId = messages.at(-1)?.id ?? null;
        const oldestId = messages[0]?.id ?? null;

        if (!mounted.current) {
            mounted.current = true;
            el.scrollTop = el.scrollHeight;
        } else if (first.current && oldestId !== null && oldestId < first.current.id) {
            // Older page prepended: keep the previously first message at the same distance from the top.
            const anchor = el.querySelector<HTMLElement>(`[data-message-id="${first.current.id}"]`);
            if (anchor) el.scrollTop += anchor.offsetTop - first.current.offset;
        } else if (newestId !== null && (last.current === null || newestId > last.current)) {
            const mine = messages.at(-1)?.userId === currentUserId;
            if (mine || distanceFromBottom() <= NEAR_BOTTOM_PX + (el.lastElementChild?.clientHeight ?? 0)) {
                el.scrollTop = el.scrollHeight;
            } else {
                setUnseen((count) => count + 1);
            }
        }

        last.current = newestId;
        const anchorEl = oldestId === null ? null : el.querySelector<HTMLElement>(`[data-message-id="${oldestId}"]`);
        first.current = oldestId === null ? null : { id: oldestId, offset: anchorEl?.offsetTop ?? 0 };
    }, [messages, currentUserId]);

    return { ref, unseen, scrollToBottom, onScroll };
}
