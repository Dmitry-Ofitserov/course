import { toBlob } from 'html-to-image';
import { SLIDE_WIDTH } from '@/components/theory/ScaledSlide';

async function renderSlideImage(html: string): Promise<Blob | null> {
    const host = document.createElement('div');
    host.className = 'p-[24px] prose max-w-none bg-white';
    host.style.cssText = `position:fixed;left:-20000px;top:0;width:${SLIDE_WIDTH}px;background:#fff;`;
    host.innerHTML = html;
    document.body.appendChild(host);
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
