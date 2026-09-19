export type OutputStream = 'out' | 'err';

export interface RunResult {
    ok: boolean;
    error?: string;
    ms?: number;
    stopped?: boolean;
    loadFailed?: boolean;
}

export interface MountedFile {
    name: string;
    bytes: ArrayBuffer;
}

export interface RunCallbacks {
    onOutput: (text: string, stream: OutputStream) => void;
    onInput: () => void;
    onDone: (result: RunResult) => void;
}

const INPUT_BYTES = 1 << 16;
const STOP_GRACE_MS = 1500;

class PythonRunner {
    readonly isolated: boolean;
    private worker: Worker | null = null;
    private ready: Promise<void> | null = null;
    private active: RunCallbacks | null = null;
    private stopping = false;
    private stopTimer: ReturnType<typeof setTimeout> | null = null;
    private interrupt: Int32Array | null = null;
    private control: Int32Array | null = null;
    private input: Uint8Array | null = null;

    constructor() {
        this.isolated = typeof SharedArrayBuffer !== 'undefined' && typeof self !== 'undefined' && self.crossOriginIsolated === true;
        if (this.isolated) {
            this.interrupt = new Int32Array(new SharedArrayBuffer(4));
            this.control = new Int32Array(new SharedArrayBuffer(8));
            this.input = new Uint8Array(new SharedArrayBuffer(INPUT_BYTES));
        }
    }

    get busy(): boolean {
        return this.active !== null;
    }

    ensure(): Promise<void> {
        if (!this.ready) {
            this.ready = new Promise<void>((resolve, reject) => {
                const worker = new Worker('/python-worker.mjs', { type: 'module' });
                this.worker = worker;
                worker.onmessage = (event) => {
                    const message = event.data;
                    if (message.type === 'ready') resolve();
                    else if (message.type === 'load_error') {
                        this.reset();
                        reject(new Error(message.error));
                    } else this.handle(message);
                };
                worker.onerror = () => {
                    this.reset();
                    reject(new Error('worker'));
                    if (this.active) this.finish({ ok: false, error: 'Интерпретатор аварийно завершился.' });
                };
                worker.postMessage({
                    type: 'init',
                    interrupt: this.interrupt?.buffer,
                    control: this.control?.buffer,
                    input: this.input?.buffer,
                });
            });
        }
        return this.ready;
    }

    async run(code: string, callbacks: RunCallbacks, files: MountedFile[] = []): Promise<boolean> {
        if (this.active) return false;
        this.active = callbacks;
        this.stopping = false;
        try {
            await this.ensure();
        } catch {
            if (this.active === callbacks) this.finish({ ok: false, error: 'Не удалось загрузить Python.', loadFailed: true });
            return true;
        }
        if (this.active !== callbacks || !this.worker) return true;
        if (this.interrupt) Atomics.store(this.interrupt, 0, 0);
        if (this.control) Atomics.store(this.control, 0, 0);
        this.worker.postMessage({ type: 'run', code, files });
        return true;
    }

    sendInput(text: string) {
        if (!this.control || !this.input) return;
        const bytes = new TextEncoder().encode(text).slice(0, INPUT_BYTES);
        this.input.set(bytes);
        Atomics.store(this.control, 1, bytes.length);
        Atomics.store(this.control, 0, 1);
        Atomics.notify(this.control, 0);
    }

    stop() {
        if (!this.active || this.stopping) return;
        this.stopping = true;
        if (this.interrupt && this.control && this.worker) {
            Atomics.store(this.interrupt, 0, 2);
            Atomics.store(this.control, 0, 2);
            Atomics.notify(this.control, 0);
        }
        this.stopTimer = setTimeout(() => {
            this.reset();
            this.finish({ ok: false, stopped: true });
        }, this.interrupt ? STOP_GRACE_MS : 0);
    }

    private handle(message: { type: string; [key: string]: unknown }) {
        if (message.type === 'output') {
            this.active?.onOutput(message.text as string, message.stream as OutputStream);
        } else if (message.type === 'input') {
            this.active?.onInput();
        } else if (message.type === 'done') {
            if (message.fatal) this.reset();
            const stopped = this.stopping || message.interrupted === true;
            this.finish({
                ok: message.ok === true,
                error: stopped ? undefined : (message.error as string | undefined),
                ms: message.ms as number,
                stopped,
            });
        }
    }

    private finish(result: RunResult) {
        if (this.stopTimer) clearTimeout(this.stopTimer);
        this.stopTimer = null;
        const callbacks = this.active;
        this.active = null;
        this.stopping = false;
        callbacks?.onDone(result);
    }

    private reset() {
        this.worker?.terminate();
        this.worker = null;
        this.ready = null;
    }
}

let runner: PythonRunner | null = null;

export function getPythonRunner(): PythonRunner {
    if (!runner) runner = new PythonRunner();
    return runner;
}
