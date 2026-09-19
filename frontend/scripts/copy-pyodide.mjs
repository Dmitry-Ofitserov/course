import { cpSync, mkdirSync } from 'node:fs';

const FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

mkdirSync('public/pyodide', { recursive: true });
for (const file of FILES) cpSync(`node_modules/pyodide/${file}`, `public/pyodide/${file}`);
