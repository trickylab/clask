import { expect, test } from 'vitest';

import { MAX_BYTES, MAX_FILES, formatSize, refuse } from './files';

test('sizes read like a person would say them', () => {
    expect(formatSize(5)).toBe('5 B');
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatSize(5.5 * 1024 * 1024)).toBe('5.5 MB');
});

test('refuse names the problem and lets a normal file through', () => {
    expect(refuse({ name: 'a.txt', size: 10 }, 0)).toBeNull();
    expect(refuse({ name: 'a.txt', size: 0 }, 0)).toMatch(/empty/);
    expect(refuse({ name: 'big.zip', size: MAX_BYTES + 1 }, 0)).toMatch(/larger than 10.0 MB/);
    expect(refuse({ name: 'a.txt', size: MAX_BYTES }, 0)).toBeNull();
    expect(refuse({ name: 'a.txt', size: 1 }, MAX_FILES)).toMatch(/At most 10/);
});
