import { loadPyodide } from '/pyodide/pyodide.mjs';

const PRELUDE = `
import faulthandler
import functools
import sys

faulthandler.disable()

_set_recursion_limit = sys.setrecursionlimit
_get_recursion_limit = sys.getrecursionlimit
sys.setrecursionlimit = lambda limit: _set_recursion_limit(limit * 2)
sys.getrecursionlimit = lambda: _get_recursion_limit() // 2
sys.setrecursionlimit(1000)


def _memoize(func):
    cache = {}

    def wrapper(*args, **kwargs):
        key = (args, frozenset(kwargs.items())) if kwargs else args
        if key in cache:
            return cache[key]
        result = func(*args, **kwargs)
        cache[key] = result
        return result

    wrapper.cache_clear = cache.clear
    wrapper.cache_info = lambda: functools._CacheInfo(0, 0, None, len(cache))
    return functools.update_wrapper(wrapper, func)


def _lru_cache(maxsize=128, typed=False):
    if callable(maxsize):
        return _memoize(maxsize)
    return _memoize


functools.lru_cache = _lru_cache
functools.cache = _memoize
`;

const RECURSION_MESSAGE = 'Слишком глубокая рекурсия: в браузере стек меньше, чем в обычном Python.';

const MOUNT_DIR = '/mnt/files';

const NETWORK_APIS = [
    'fetch', 'fetchLater', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource',
    'Worker', 'SharedWorker', 'BroadcastChannel', 'caches', 'importScripts',
];

function sealNetwork() {
    for (const name of NETWORK_APIS) {
        for (let target = self; target; target = Object.getPrototypeOf(target)) {
            if (!Object.prototype.hasOwnProperty.call(target, name)) continue;
            Object.defineProperty(target, name, { value: undefined, writable: false, configurable: false });
        }
    }
}

let pyodide = null;
let mounted = [];
let interrupt = null;
let control = null;
let input = null;
let decoders = { out: new TextDecoder(), err: new TextDecoder() };
let pending = '';
let pendingStream = 'out';
let lastFlush = 0;

function flush() {
    if (pending) postMessage({ type: 'output', stream: pendingStream, text: pending });
    pending = '';
    lastFlush = Date.now();
}

function write(stream, bytes) {
    const text = decoders[stream].decode(bytes, { stream: true });
    if (stream !== pendingStream) flush();
    pendingStream = stream;
    pending += text;
    if (pending.length > 8192 || Date.now() - lastFlush > 50) flush();
    return bytes.length;
}

function readLine() {
    flush();
    if (!control) return null;
    Atomics.store(control, 0, 0);
    if (Atomics.load(interrupt, 0) !== 0) return null;
    postMessage({ type: 'input' });
    Atomics.wait(control, 0, 0);
    if (Atomics.load(control, 0) !== 1) return null;
    const text = new TextDecoder().decode(input.slice(0, Atomics.load(control, 1)));
    Atomics.store(control, 0, 0);
    return text + '\n';
}

function cleanTraceback(message) {
    const kept = [];
    let skipping = false;
    for (const line of message.split('\n')) {
        if (line.startsWith('  File "')) skipping = !/^ {2}File "(main\.py|<exec>)"/.test(line);
        else if (!line.startsWith('    ')) skipping = false;
        if (!skipping) kept.push(line);
    }
    return kept.join('\n').trim();
}

async function init(message) {
    if (message.interrupt) {
        interrupt = new Int32Array(message.interrupt);
        control = new Int32Array(message.control);
        input = new Uint8Array(message.input);
    }
    try {
        pyodide = await loadPyodide({ indexURL: '/pyodide/' });
        pyodide.setStdout({ write: (bytes) => write('out', bytes), isatty: true });
        pyodide.setStderr({ write: (bytes) => write('err', bytes), isatty: true });
        pyodide.setStdin({ stdin: readLine });
        pyodide.runPython(PRELUDE);
        if (interrupt) pyodide.setInterruptBuffer(interrupt);
        sealNetwork();
        postMessage({ type: 'ready' });
    } catch (err) {
        postMessage({ type: 'load_error', error: String((err && err.message) || err) });
    }
}

function mount(files) {
    for (const name of mounted) {
        try {
            pyodide.FS.unlink(`${MOUNT_DIR}/${name}`);
        } catch (err) {
            /* файл уже удалён самой программой */
        }
    }
    mounted = [];
    try {
        pyodide.FS.mkdirTree(MOUNT_DIR);
        pyodide.FS.chdir(MOUNT_DIR);
    } catch (err) {
        return;
    }
    for (const file of files || []) {
        try {
            pyodide.FS.writeFile(`${MOUNT_DIR}/${file.name}`, new Uint8Array(file.bytes));
            mounted.push(file.name);
        } catch (err) {
            postMessage({ type: 'output', stream: 'err', text: `Не удалось подключить файл ${file.name}\n` });
        }
    }
}

function run(code, files) {
    const started = performance.now();
    mount(files);
    decoders = { out: new TextDecoder(), err: new TextDecoder() };
    let namespace = null;
    let result;
    try {
        namespace = pyodide.globals.get('dict')();
        namespace.set('__name__', '__main__');
        pyodide.runPython(code, { globals: namespace, filename: 'main.py' });
        result = { ok: true };
    } catch (err) {
        const message = String((err && err.message) || err);
        if (err && err.type === 'KeyboardInterrupt') {
            result = { ok: false, interrupted: true };
        } else if (err && err.type) {
            result = { ok: false, error: cleanTraceback(message) };
        } else if (err instanceof RangeError || /too much recursion/i.test(message)) {
            result = { ok: false, fatal: true, error: RECURSION_MESSAGE };
        } else {
            result = { ok: false, fatal: true, error: 'Интерпретатор аварийно завершился: ' + message };
        }
    }
    try {
        pyodide.runPython('import sys\nsys.stdout.flush()\nsys.stderr.flush()');
        if (namespace) namespace.destroy();
    } catch (err) {
        result.fatal = true;
    }
    flush();
    postMessage({ type: 'done', ms: performance.now() - started, ...result });
}

self.onmessage = (event) => {
    const message = event.data;
    if (message.type === 'init') init(message);
    else if (message.type === 'run') run(message.code, message.files);
};
