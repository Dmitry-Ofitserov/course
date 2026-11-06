// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
    escapeHtml, isBlockBodyEmpty, isRichEmpty, markdownTextToHtml, sanitizeRichHtml, splitRichHtml,
} from '@/lib/utils/richText';
import { renderMath } from '@/lib/utils/richMath';

describe('sanitizeRichHtml', () => {
    it('keeps a colour and a pixel size on a span, nothing else in its style', () => {
        expect(sanitizeRichHtml('<span style="color: red; font-size: 24px; position: fixed" onclick="x">a</span>'))
            .toBe('<span style="color:red;font-size:24px">a</span>');
        expect(sanitizeRichHtml('<span style="font-size: calc(100vw); background: red">a</span>')).toBe('<span>a</span>');
    });

    it('keeps allowed formatting and strips every attribute', () => {
        expect(sanitizeRichHtml('<p class="x" onclick="alert(1)">a <b style="color:red">b</b></p>'))
            .toBe('<p>a <b>b</b></p>');
    });

    it.each([
        '<script>alert(1)</script>',
        '<style>body{}</style>',
        '<iframe src="https://evil"></iframe>',
        '<svg onload="alert(1)"><circle/></svg>',
        '<form><input value="x"><button>go</button></form>',
        '<object data="x"></object>',
        '<!-- comment -->',
    ])('drops %s entirely', (dangerous) => {
        expect(sanitizeRichHtml(`<p>до</p>${dangerous}<p>после</p>`)).toBe('<p>до</p><p>после</p>');
    });

    it('unwraps unknown tags but keeps their text', () => {
        expect(sanitizeRichHtml('<article><h1>Заголовок</h1><p>x</p></article>')).toBe('Заголовок<p>x</p>');
    });

    it('drops images that are not http(s)', () => {
        expect(sanitizeRichHtml('<img src="javascript:alert(1)"><img src="data:image/png;base64,AA">')).toBe('');
        expect(sanitizeRichHtml('<img src="x" onerror="alert(1)">')).toBe('');
    });

    it('keeps http images with a capped pixel width', () => {
        expect(sanitizeRichHtml('<img src="https://a/b.png" style="width: 5000px; position: fixed">'))
            .toBe('<img src="https://a/b.png" style="width:2000px">');
        expect(sanitizeRichHtml('<img src="http://a/b.png">')).toBe('<img src="http://a/b.png">');
    });

    it('keeps only safe links', () => {
        expect(sanitizeRichHtml('<a href="https://x.y">a</a>'))
            .toBe('<a href="https://x.y" target="_blank" rel="noreferrer">a</a>');
        expect(sanitizeRichHtml('<a href="javascript:alert(1)">b</a>')).toBe('<a>b</a>');
        expect(sanitizeRichHtml('<a href="mailto:a@b.c">c</a>'))
            .toBe('<a href="mailto:a@b.c" target="_blank" rel="noreferrer">c</a>');
    });

    it('keeps sup and sub so 3125<sup>8</sup> survives', () => {
        expect(sanitizeRichHtml('3125<sup>8</sup> x<sub>2</sub>')).toBe('3125<sup>8</sup> x<sub>2</sub>');
    });

    it('keeps tables with only colspan and rowspan', () => {
        expect(sanitizeRichHtml('<table><tbody><tr><td colspan="2" rowspan="3" width="9">1</td></tr></tbody></table>'))
            .toBe('<table><tbody><tr><td colspan="2" rowspan="3">1</td></tr></tbody></table>');
    });

    it('sanitizes nested content inside allowed tags', () => {
        expect(sanitizeRichHtml('<div><span><script>x</script>ok</span></div>')).toBe('<div><span>ok</span></div>');
    });
});

describe('splitRichHtml', () => {
    it('separates <pre> code blocks from surrounding html', () => {
        const segments = splitRichHtml('<p>до</p><pre>a = 1<br>print(a)</pre>после');
        expect(segments).toEqual([
            { kind: 'html', html: '<p>до</p>' },
            { kind: 'code', code: 'a = 1\nprint(a)' },
            { kind: 'html', html: 'после' },
        ]);
    });

    it('finds <pre> nested inside a div and escapes bare text', () => {
        expect(splitRichHtml('<div>a &lt;b&gt;<pre>x</pre></div>')).toEqual([
            { kind: 'html', html: 'a &lt;b&gt;' },
            { kind: 'code', code: 'x' },
        ]);
    });
});

describe('small helpers', () => {
    it('escapeHtml escapes all five characters', () => {
        expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    });

    it('markdownTextToHtml builds paragraphs and line breaks', () => {
        expect(markdownTextToHtml('a\nb\n\n<c>')).toBe('<p>a<br>b</p><p>&lt;c&gt;</p>');
        expect(markdownTextToHtml('   ')).toBe('');
    });

    it('isRichEmpty treats images as content and nbsp as empty', () => {
        expect(isRichEmpty('<p>&nbsp;</p><br>')).toBe(true);
        expect(isRichEmpty('<img src="x">')).toBe(false);
        expect(isRichEmpty('<p>x</p>')).toBe(false);
    });

    it('isBlockBodyEmpty respects the block format', () => {
        expect(isBlockBodyEmpty({ title: '', body: '<p></p>', format: 'html' })).toBe(true);
        expect(isBlockBodyEmpty({ title: '', body: '<p></p>' })).toBe(false);
        expect(isBlockBodyEmpty({ title: '', body: '  ' })).toBe(true);
    });
});

describe('renderMath', () => {
    const render = async (html: string) => {
        const container = document.createElement('div');
        container.innerHTML = html;
        await renderMath(container);
        return container;
    };

    it('renders inline and display formulas', async () => {
        const container = await render('<p>a $x^2$ b $$y$$</p>');
        const holders = container.querySelectorAll('.kege-math');
        expect(holders).toHaveLength(2);
        expect(holders[1].querySelector('.katex-display')).not.toBeNull();
        expect(container.textContent).toContain('a ');
        expect(container.textContent).toContain(' b ');
    });

    it('leaves $ inside code and pre untouched', async () => {
        const container = await render('<pre>echo $HOME$</pre><code>$a$</code>');
        expect(container.querySelector('.kege-math')).toBeNull();
        expect(container.innerHTML).toBe('<pre>echo $HOME$</pre><code>$a$</code>');
    });

    it('does not render twice', async () => {
        const container = await render('<p>$x$</p>');
        const once = container.innerHTML;
        await renderMath(container);
        expect(container.innerHTML).toBe(once);
    });

    it('keeps a lone dollar sign as text', async () => {
        const container = await render('<p>стоит 5$</p>');
        expect(container.innerHTML).toBe('<p>стоит 5$</p>');
    });
});
