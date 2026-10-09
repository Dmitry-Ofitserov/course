const LEAVE_MESSAGE = 'Есть несохранённые изменения. Уйти и потерять их?';

const guards = new Set<() => boolean>();
let installed = false;

export function hasUnsavedWork(): boolean {
    return [...guards].some((unsaved) => unsaved());
}

export function confirmLeave(): boolean {
    return !hasUnsavedWork() || window.confirm(LEAVE_MESSAGE);
}

function leavesPage(anchor: HTMLAnchorElement): boolean {
    if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return false;
    return new URL(anchor.href, window.location.href).href !== window.location.href;
}

function onClick(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor || !leavesPage(anchor) || confirmLeave()) return;
    event.preventDefault();
    event.stopPropagation();
}

function onBeforeUnload(event: BeforeUnloadEvent) {
    if (!hasUnsavedWork()) return;
    event.preventDefault();
    event.returnValue = '';
}

export function registerLeaveGuard(unsaved: () => boolean): () => void {
    if (!installed && typeof window !== 'undefined') {
        installed = true;
        document.addEventListener('click', onClick, true);
        window.addEventListener('beforeunload', onBeforeUnload);
    }
    guards.add(unsaved);
    return () => {
        guards.delete(unsaved);
    };
}
