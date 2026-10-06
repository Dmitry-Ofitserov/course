// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pageHtml, pairImages, soleImageSrc } from '@/lib/utils/richPage';

function laidOut(html: string): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML = html;
    pairImages(root);
    return root;
}

const rows = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('.rich-images')).map((row) => Array.from(row.querySelectorAll('img')).map((img) => img.getAttribute('alt')));

describe('pairImages', () => {
    it('puts two neighbouring images into one row', () => {
        const root = laidOut('<p>Текст</p><img alt="a"><img alt="b"><p>после</p>');
        expect(rows(root)).toEqual([['a', 'b']]);
        expect(root.innerHTML).toBe('<p>Текст</p><div class="rich-images"><img alt="a"><img alt="b"></div><p>после</p>');
    });

    it('treats images on their own lines as neighbours', () => {
        const root = laidOut('<div><img alt="a"></div><div><img alt="b"><br></div><div>текст</div>');
        expect(rows(root)).toEqual([['a', 'b']]);
        expect(root.querySelectorAll('div').length).toBe(2);
        expect(root.lastElementChild?.textContent).toBe('текст');
    });

    it('never puts more than two images in a row', () => {
        const root = laidOut('<img alt="a"> <img alt="b"> <img alt="c">');
        expect(rows(root)).toEqual([['a', 'b'], ['c']]);
    });

    it('does not pair images separated by text', () => {
        const root = laidOut('<img alt="a"><p>между</p><img alt="b">');
        expect(rows(root)).toEqual([['a'], ['b']]);
    });

    it('lifts images out of a line of text so the text goes below them', () => {
        const root = laidOut('<p>до <img alt="a"><img alt="b"> после</p>');
        const row = root.querySelector('.rich-images')!;
        expect(rows(root)).toEqual([['a', 'b']]);
        expect(row.parentElement?.tagName).toBe('P');
        expect(row.nextSibling?.textContent).toBe(' после');
    });

    it('is idempotent', () => {
        const root = laidOut('<img alt="a"><img alt="b">');
        const once = root.innerHTML;
        pairImages(root);
        expect(root.innerHTML).toBe(once);
    });
});

describe('soleImageSrc', () => {
    it('finds the only image of a page without text', () => {
        expect(soleImageSrc('<p><img src="/u/a.png" style="width:300px"></p><p><br></p>')).toBe('/u/a.png');
        expect(soleImageSrc('<img src="/u/a&amp;b.png">')).toBe('/u/a&b.png');
    });

    it('is null with text or several images', () => {
        expect(soleImageSrc('<img src="/a.png"><p>подпись</p>')).toBeNull();
        expect(soleImageSrc('<img src="/a.png"><img src="/b.png">')).toBeNull();
        expect(soleImageSrc('<p>текст</p>')).toBeNull();
    });
});

describe('pageHtml', () => {
    it('turns a legacy filename into an image page and keeps html pages', () => {
        expect(pageHtml('a b.png', '/up')).toBe('<img src="/up/a b.png" />');
        expect(pageHtml({ html: '<p>x</p>' }, '/up')).toBe('<p>x</p>');
        expect(soleImageSrc(pageHtml('a.png', '/up'))).toBe('/up/a.png');
    });
});
