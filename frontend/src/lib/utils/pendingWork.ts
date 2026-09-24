type Entry = {
    flush?: () => Promise<unknown> | unknown;
    busy?: () => boolean;
};

const entries = new Set<Entry>();

const BUSY_TIMEOUT_MS = 8_000;
const BUSY_POLL_MS = 150;

export function registerPendingWork(entry: Entry): () => void {
    entries.add(entry);
    return () => {
        entries.delete(entry);
    };
}

export async function flushPendingWork(): Promise<void> {
    const current = [...entries];
    await Promise.all(
        current.map(async (entry) => {
            try {
                await entry.flush?.();
            } catch {
                /* не блокируем переход из-за неудачного сохранения */
            }
        }),
    );

    const deadline = Date.now() + BUSY_TIMEOUT_MS;
    while (current.some((entry) => entry.busy?.()) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, BUSY_POLL_MS));
    }
}
