'use client';

import { ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import HoverCard from '@/components/HoverCard';
import { useConversion } from '@/lib/stores/useConversion';

function Half({ rows, current }: { rows: [number, number][]; current: number }) {
    return (
        <table className="text-[12px] tabular-nums">
            <thead>
                <tr className="text-gray-400">
                    <th className="px-2 pb-0.5 text-right font-normal">перв.</th>
                    <th className="px-2 pb-0.5 text-right font-normal">тест.</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(([primary, secondary]) => (
                    <tr key={primary} className={primary === current ? 'bg-white/15 text-white font-semibold' : 'text-gray-200'}>
                        <td className="px-2 text-right rounded-l">{primary}</td>
                        <td className="px-2 text-right rounded-r">{secondary}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export default function ConversionHover({ primary, children }: { primary: number; children: ReactNode }) {
    const table = useConversion();
    const [hover, setHover] = useState<{ rect: DOMRect; barBottom: number } | null>(null);
    const middle = Math.ceil(table.length / 2);
    const current = Math.floor(primary + 1e-9);

    return (
        <span
            onMouseEnter={(event) => setHover({
                rect: event.currentTarget.getBoundingClientRect(),
                barBottom: event.currentTarget.closest('header')?.getBoundingClientRect().bottom ?? 0,
            })}
            onMouseLeave={() => setHover(null)}
            className="cursor-default"
        >
            {children}
            {hover && typeof document !== 'undefined' && createPortal(
                <HoverCard anchorRect={hover.rect} placement="below" minTop={hover.barBottom + 8}>
                    <div className="mb-1 text-center text-[12px] font-semibold text-gray-100">Перевод первичных баллов в тестовые</div>
                    <div className="flex gap-3">
                        <Half rows={table.slice(0, middle)} current={current} />
                        <div className="w-px bg-white/15" />
                        <Half rows={table.slice(middle)} current={current} />
                    </div>
                </HoverCard>,
                document.body,
            )}
        </span>
    );
}
