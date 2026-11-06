'use client'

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

export default function AnswerTable({
    count,
    values,
    correct,
    solved,
    readOnly = false,
    correctTable = false,
    editable = true,
    onChange,
}: {
    count: number;
    values: unknown[];
    correct: unknown[];
    solved: boolean;
    readOnly?: boolean;
    correctTable?: boolean;
    editable?: boolean;
    onChange?: (values: string[]) => void;
}) {
    const correctlySolved = solved && sameAnswerValues(values, correct);
    const hasExcessiveFields = count > correct.length;
    const actualAnswersCount = correctTable ? correct.length : count;
    const numberOfRows = Math.ceil(actualAnswersCount / 2);
    const text = (index: number) => {
        const value = values[index];
        return value == null ? '' : String(value);
    };

    const isExcessiveCell = (index: number) => !correctTable && hasExcessiveFields && index >= correct.length;

    const getUserCellColor = (value: string, index: number) => {
        if (!solved) return '';
        if (value === '' && isExcessiveCell(index)) return '';
        if (normalizeValue(value) === normalizeValue(correct[index])) return 'var(--success-light)';
        return 'var(--warning-light)';
    };

    const change = (index: number, value: string) => {
        if (!editable) return;
        const next = Array.from({ length: Math.max(values.length, index + 1) }, (_, i) => (i < values.length ? text(i) : ''));
        next[index] = value;
        onChange?.(next);
    };

    if (actualAnswersCount === 1) {
        if (readOnly) {
            return (
                <div
                    className="border border-gray-800 w-full h-6 text-center text-sm flex items-center justify-center"
                    style={{
                        backgroundColor: correctTable ? 'var(--success-light)'
                            : solved && text(0) !== '' && correctlySolved ? 'var(--success-light)'
                            : solved && text(0) !== '' ? 'var(--warning-light)' : '',
                    }}
                >
                    {text(0)}
                </div>
            );
        }
        return (
            <input
                type="text"
                value={text(0)}
                onChange={(e) => change(0, e.target.value)}
                className="border border-gray-800 w-full h-6 text-center text-sm focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent hover:bg-blue-50 transition-colors"
                placeholder="Введите ответ"
                disabled={!editable}
                style={{ backgroundColor: solved ? getUserCellColor(text(0), 0) : '' }}
            />
        );
    }

    const cell = (index: number) => (readOnly ? (
        <div
            className="w-full h-6 text-center text-sm flex items-center justify-center"
            style={{
                backgroundColor: correctTable ? 'var(--success-light)'
                    : solved && (index % 2 === 0 || text(index) !== '') && text(index) === String(correct[index] ?? '') ? 'var(--success-light)'
                    : solved && (index % 2 === 0 || text(index) !== '') ? 'var(--warning-light)' : '',
            }}
        >
            {text(index)}
        </div>
    ) : (
        <input
            type="text"
            value={text(index)}
            onChange={(e) => change(index, e.target.value)}
            className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
            placeholder=""
            disabled={!editable}
            style={{ backgroundColor: solved ? getUserCellColor(text(index), index) : '' }}
        />
    ));

    return (
        <div className="w-full px-[10px]">
            <table className="w-full border-collapse table-fixed">
                <tbody>
                    <tr>
                        <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" />
                        <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: 'calc((100% - 2rem) / 2)' }}>
                            <div className="h-6 flex items-center justify-center">1</div>
                        </td>
                        <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: 'calc((100% - 2rem) / 2)' }}>
                            <div className="h-6 flex items-center justify-center">2</div>
                        </td>
                    </tr>
                    {Array.from({ length: numberOfRows }).map((_, rowIndex) => (
                        <tr key={`row-${rowIndex}`}>
                            <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800">
                                <div className="h-6 flex items-center justify-center">{rowIndex + 1}</div>
                            </td>
                            <td className="p-0 border border-gray-800">{cell(rowIndex * 2)}</td>
                            {rowIndex * 2 + 1 < actualAnswersCount && <td className="p-0 border border-gray-800">{cell(rowIndex * 2 + 1)}</td>}
                            {rowIndex * 2 + 1 >= count && <td className="p-0 border border-gray-800 bg-gray-50"> </td>}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
