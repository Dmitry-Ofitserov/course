'use client'

import type { ClipboardEvent, KeyboardEvent } from 'react';

function normalizeValue(val: any) {
    if (typeof val === 'string') {
        const num = Number(val);
        return isNaN(num) ? val : num;
    }
    return val;
}

function trimmed(values: unknown[]) {
    let end = values.length;
    while (end > 0 && (values[end - 1] == null || String(values[end - 1]).trim() === '')) end--;
    return values.slice(0, end);
}

export function sameAnswerValues(a: unknown[], b: unknown[]): boolean {
    return JSON.stringify(trimmed(a).map(normalizeValue)) === JSON.stringify(trimmed(b).map(normalizeValue));
}

export function sameCell(value: unknown, correct: unknown): boolean {
    return normalizeValue(value == null ? '' : String(value)) === normalizeValue(correct == null ? '' : String(correct));
}

const HEAD = 'bg-[#e7edf9] text-center text-[14px] font-medium';
const LINE = 'border-gray-800';

// Таблица ответа как на экзамене: две колонки, строки по порядку.
export default function AnswerTable({
    count,
    values,
    correct,
    solved,
    readOnly = false,
    correctTable = false,
    editable = true,
    columnWidth = 140,
    onChange,
}: {
    count: number;
    values: unknown[];
    correct: unknown[];
    solved: boolean;
    readOnly?: boolean;
    correctTable?: boolean;
    editable?: boolean;
    columnWidth?: number;
    onChange?: (values: string[]) => void;
}) {
    const cells = correctTable ? Math.max(correct.length, count) : count;
    const rows = Math.ceil(cells / 2);
    const text = (index: number) => {
        const value = values[index];
        return value == null ? '' : String(value);
    };

    const tint = (index: number) => {
        if (correctTable) return text(index) !== '' ? 'var(--success-light)' : '';
        if (!solved) return '';
        const filled = text(index) !== '';
        if (!filled && index >= correct.length) return '';
        if (!filled && String(correct[index] ?? '') === '') return '';
        return sameCell(text(index), correct[index]) ? 'var(--success-light)' : 'var(--warning-light)';
    };

    const write = (start: number, parts: string[]) => {
        if (!editable) return;
        const length = Math.max(values.length, Math.min(count, start + parts.length));
        const next = Array.from({ length }, (_, i) => text(i));
        parts.forEach((part, i) => {
            if (start + i < count) next[start + i] = part;
        });
        onChange?.(next);
    };

    const focusCell = (from: HTMLElement, index: number) => {
        const table = from.closest('table');
        table?.querySelector<HTMLInputElement>(`input[data-cell="${index}"]`)?.focus();
    };

    // Вставка из таблицы или столбца раскладывает значения по ячейкам начиная с текущей.
    const paste = (index: number) => (e: ClipboardEvent<HTMLInputElement>) => {
        const raw = e.clipboardData.getData('text');
        const parts = raw.replace(/\r/g, '').trim().split(/[\s;]+/).filter(Boolean);
        if (parts.length < 2) return;
        e.preventDefault();
        write(index, parts);
    };

    const key = (index: number) => (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        focusCell(e.currentTarget, Math.min(count - 1, index + 1));
    };

    const cell = (index: number) => {
        if (index >= cells) return <td key={index} className={`p-0 border-r border-b ${LINE} bg-gray-50`} />;
        return (
            <td key={index} className={`p-0 border-r border-b ${LINE}`} style={{ width: columnWidth }}>
                {readOnly ? (
                    <div className="w-full h-6 text-center text-[14px] flex items-center justify-center text-gray-700" style={{ backgroundColor: tint(index) }}>
                        {text(index)}
                    </div>
                ) : (
                    <input
                        type="text"
                        data-cell={index}
                        value={text(index)}
                        onChange={(e) => write(index, [e.target.value])}
                        onPaste={paste(index)}
                        onKeyDown={key(index)}
                        disabled={!editable}
                        aria-label={`Строка ${Math.floor(index / 2) + 1}, столбец ${(index % 2) + 1}`}
                        className="w-full h-6 text-center text-[14px] border-none bg-transparent outline-none focus:outline-2 focus:outline-[var(--teal)] focus:-outline-offset-2"
                        style={{ backgroundColor: tint(index) }}
                    />
                )}
            </td>
        );
    };

    return (
        <table className="border-separate border-spacing-0 table-fixed my-2">
            <tbody>
                <tr className="sticky top-0 z-[1]">
                    <td className={`w-8 h-6 ${HEAD} border ${LINE}`} />
                    <td className={`${HEAD} border-t border-r border-b ${LINE}`} style={{ width: columnWidth }}>1</td>
                    <td className={`${HEAD} border-t border-r border-b ${LINE}`} style={{ width: columnWidth }}>2</td>
                </tr>
                {Array.from({ length: rows }).map((_, row) => (
                    <tr key={row}>
                        <td className={`w-8 h-6 ${HEAD} border-l border-r border-b ${LINE}`}>{row + 1}</td>
                        {cell(row * 2)}
                        {cell(row * 2 + 1)}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
