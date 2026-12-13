import { describe, expect, it } from 'vitest';

import { clearTyping, prune, TYPING_MS, touch, typingLabel } from './typing';

describe('typing', () => {
    it('expires each person after the window and keeps the same object when nothing expires', () => {
        const map = touch(touch({}, { id: 1, name: 'Ada' }, 1000), { id: 2, name: 'Bob' }, 2500);

        expect(prune(map, 1000 + TYPING_MS - 1)).toBe(map);
        expect(Object.keys(prune(map, 1000 + TYPING_MS))).toEqual(['2']);
        expect(prune(map, 9999)).toEqual({});
    });

    it('a second whisper pushes the expiry back', () => {
        const map = touch(touch({}, { id: 1, name: 'Ada' }, 1000), { id: 1, name: 'Ada' }, 3000);

        expect(prune(map, 4000)[1]).toBeDefined();
    });

    it('clears one person, and leaves the map alone if they were not typing', () => {
        const map = touch({}, { id: 1, name: 'Ada' }, 0);

        expect(clearTyping(map, 1)).toEqual({});
        expect(clearTyping(map, 9)).toBe(map);
    });

    it('words the label for one, two, and many', () => {
        const at = (...names: string[]) =>
            names.reduce((map, name, i) => touch(map, { id: i + 1, name }, 0), {} as ReturnType<typeof touch>);

        expect(typingLabel({})).toBeNull();
        expect(typingLabel(at('Ada'))).toBe('Ada is typing…');
        expect(typingLabel(at('Bob', 'Ada'))).toBe('Ada and Bob are typing…');
        expect(typingLabel(at('Ada', 'Bob', 'Cy'))).toBe('Several people are typing…');
    });
});
