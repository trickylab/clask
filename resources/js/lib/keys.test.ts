import { expect, test } from 'vitest';

import { isSubmitKey } from './keys';

const key = (over: Partial<Parameters<typeof isSubmitKey>[0]> = {}) => ({
    key: 'Enter',
    shiftKey: false,
    keyCode: 13,
    nativeEvent: { isComposing: false },
    ...over,
});

test('plain Enter submits', () => {
    expect(isSubmitKey(key(), false)).toBe(true);
});

test('Shift+Enter is a newline', () => {
    expect(isSubmitKey(key({ shiftKey: true }), false)).toBe(false);
});

test('Enter that confirms an IME composition does not submit', () => {
    expect(isSubmitKey(key({ nativeEvent: { isComposing: true } }), false)).toBe(false);
    expect(isSubmitKey(key({ keyCode: 229 }), false)).toBe(false);
});

test('on a touch keyboard Enter is a newline; the Send button submits', () => {
    expect(isSubmitKey(key(), true)).toBe(false);
});

test('other keys never submit', () => {
    expect(isSubmitKey(key({ key: 'a' }), false)).toBe(false);
});
