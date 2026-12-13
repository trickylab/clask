interface KeyLike {
    key: string;
    shiftKey: boolean;
    keyCode: number;
    nativeEvent: { isComposing: boolean };
}

const touchKeyboard = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Enter submits on desktop. Shift+Enter, an IME confirm (`isComposing`, or `keyCode` 229 on Safari) and any Enter on a
// touch keyboard (where Shift+Enter is impractical) insert a newline instead.
export function isSubmitKey(event: KeyLike, coarsePointer: boolean = touchKeyboard()): boolean {
    return (
        event.key === 'Enter' &&
        !event.shiftKey &&
        !event.nativeEvent.isComposing &&
        event.keyCode !== 229 &&
        !coarsePointer
    );
}
