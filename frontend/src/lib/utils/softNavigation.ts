// Смена только ?problem= / ?attempt= не должна идти на сервер: уровень уже загружен целиком.
// Next синхронизирует history.pushState/replaceState с useSearchParams, поэтому страница перерисуется сама.
export function samePath(href: string): boolean {
    return new URL(href, window.location.href).pathname === window.location.pathname;
}

export function navigateInPage(href: string, replace = false): void {
    if (replace) window.history.replaceState(null, '', href);
    else window.history.pushState(null, '', href);
}

export function navigate(
    router: { push: (href: string, options?: { scroll?: boolean }) => void; replace: (href: string, options?: { scroll?: boolean }) => void },
    href: string,
    replace = false,
): void {
    if (samePath(href)) {
        navigateInPage(href, replace);
        return;
    }
    if (replace) router.replace(href, { scroll: false });
    else router.push(href);
}
