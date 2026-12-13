import { expect, test } from 'vitest';

import { type Block, type Inline, parse } from './format';

const t = (text: string): Inline => ({ type: 'text', text });
const para = (...children: Inline[]): Block => ({ type: 'paragraph', children });
const inline = (body: string) => (parse(body)[0] as Extract<Block, { type: 'paragraph' }>).children;

test('an empty body parses to nothing', () => {
    expect(parse('')).toEqual([]);
});

test('plain text stays one paragraph', () => {
    expect(parse('hello world')).toEqual([para(t('hello world'))]);
});

test('bold, italic and strike use slack markers', () => {
    expect(inline('a *b* _c_ ~d~ e')).toEqual([
        t('a '),
        { type: 'bold', children: [t('b')] },
        t(' '),
        { type: 'italic', children: [t('c')] },
        t(' '),
        { type: 'strike', children: [t('d')] },
        t(' e'),
    ]);
});

test('markers nest', () => {
    expect(inline('*a _b_ c*')).toEqual([
        {
            type: 'bold',
            children: [t('a '), { type: 'italic', children: [t('b')] }, t(' c')],
        },
    ]);
});

test('an asterisk followed by a space is not an opener', () => {
    expect(inline('2 * 3 * 4')).toEqual([t('2 * 3 * 4')]);
});

test('intra-word underscores stay literal', () => {
    expect(inline('use snake_case_name here')).toEqual([t('use snake_case_name here')]);
});

test('unclosed markers stay literal', () => {
    expect(inline('*bold and more')).toEqual([t('*bold and more')]);
});

test('inline code is not parsed inside', () => {
    expect(inline('run `*not bold*` now')).toEqual([t('run '), { type: 'code', text: '*not bold*' }, t(' now')]);
});

test('a fenced block keeps its newlines and is not parsed', () => {
    expect(parse('before\n```\nlet a = *1*;\nlet b;\n```\nafter')).toEqual([
        para(t('before')),
        { type: 'codeblock', text: 'let a = *1*;\nlet b;' },
        para(t('after')),
    ]);
});

test('an unclosed fence stays plain text', () => {
    expect(parse('```\nno end')).toEqual([para(t('```\nno end'))]);
});

test('consecutive quote lines form one quote', () => {
    expect(parse('> one\n> two\nplain')).toEqual([{ type: 'quote', children: [t('one\ntwo')] }, para(t('plain'))]);
});

test('bare http and https urls become links, trailing punctuation is trimmed', () => {
    expect(inline('see https://example.com/a?b=1, ok (http://x.test).')).toEqual([
        t('see '),
        { type: 'link', href: 'https://example.com/a?b=1' },
        t(', ok ('),
        { type: 'link', href: 'http://x.test' },
        t(').'),
    ]);
});

test('javascript and other schemes never become links', () => {
    expect(inline('javascript:alert(1) data:text/html,x ftp://x.test')).toEqual([
        t('javascript:alert(1) data:text/html,x ftp://x.test'),
    ]);
});

test('markers never span a newline', () => {
    expect(inline('*a\nb*')).toEqual([t('*a\nb*')]);
});

test('an uppercase scheme still links', () => {
    expect(inline('see HTTP://example.com now')[1]).toEqual({ type: 'link', href: 'HTTP://example.com' });
});

test('a url with credentials stays text, so a spoofed host is never a link', () => {
    expect(inline('go https://google.com@evil.com now').some((node) => node.type === 'link')).toBe(false);
});

test('hostile unclosed markers parse in linear time', () => {
    const started = performance.now();
    for (const body of [' *a'.repeat(3300), '*a '.repeat(3300), '(*a '.repeat(2500), ' _a'.repeat(3300)]) parse(body);
    expect(performance.now() - started).toBeLessThan(60);
});

test('a mention token becomes a mention node', () => {
    expect(inline('hi <@7>!')).toEqual([t('hi '), { type: 'mention', userId: 7 }, t('!')]);
});

test('a mention inside code stays literal', () => {
    expect(inline('`<@7>`')).toEqual([{ type: 'code', text: '<@7>' }]);
});

test('a malformed token stays text', () => {
    expect(inline('<@abc> <@> <@1')).toEqual([t('<@abc> <@> <@1')]);
});
