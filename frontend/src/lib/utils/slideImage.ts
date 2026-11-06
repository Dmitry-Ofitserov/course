import { toBlob } from 'html-to-image';
import { PAGE_CLASS, SLIDE_WIDTH } from '@/components/theory/ScaledSlide';
import { pairImages, soleImageSrc } from '@/lib/utils/richPage';
import { renderMath } from '@/lib/utils/richMath';
import { isBoardHtml } from '@/lib/utils/slideBoard';

async function renderSlideImage(html: string): Promise<Blob | null> {
    const host = document.createElement('div');
    const sole = soleImageSrc(html) != null;
    const board = isBoardHtml(html);
    host.className = sole ? 'kege-content rich-page bg-white' : board ? 'kege-content' : `kege-content ${PAGE_CLASS}`;
    host.style.cssText = sole
        ? 'position:fixed;left:-20000px;top:0;width:max-content;line-height:0;background:#fff;'
        : `position:fixed;left:-20000px;top:0;width:${SLIDE_WIDTH}px;background:#fff;`;
    host.innerHTML = html;
    document.body.appendChild(host);
    pairImages(host);
    await renderMath(host);
    if (host.querySelector('pre')) (await import('@/lib/utils/codeHighlight')).highlightBlocks(host);
    try {
        await Promise.all(
            Array.from(host.querySelectorAll('img')).map((img) =>
                img.complete
                    ? Promise.resolve()
                    : new Promise<void>((resolve) => {
                          img.addEventListener('load', () => resolve(), { once: true });
                          img.addEventListener('error', () => resolve(), { once: true });
                          setTimeout(resolve, 5000);
                      }),
            ),
        );
        return await toBlob(host, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            fetchRequestInit: { cache: 'no-cache' },
            style: { position: 'static', left: '0', top: '0' },
        });
    } finally {
        host.remove();
    }
}

export async function openSlideImage(html: string): Promise<boolean> {
    const blob = await renderSlideImage(html).catch(() => null);
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
}

export async function copySlideImage(html: string): Promise<boolean> {
    try {
        const item = new ClipboardItem({
            'image/png': renderSlideImage(html).then((blob) => {
                if (!blob) throw new Error('empty');
                return blob;
            }),
        });
        await navigator.clipboard.write([item]);
        return true;
    } catch {
        return false;
    }
}
