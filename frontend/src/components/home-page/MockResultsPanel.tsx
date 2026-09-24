'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { CONVERSION_TABLE } from '@/lib/constants';
import type { MockResult } from '@/lib/utils/api';

function toSecondary(primary: number): number {
    const entry = CONVERSION_TABLE.find(([p]) => p === primary);
    return entry ? entry[1] : 0;
}

function Row({ href, children }: { href: string | null; children: ReactNode }) {
    const className = 'flex items-center justify-between gap-2 bg-white rounded-lg px-2 py-1';
    if (!href) return <div className={className}>{children}</div>;
    return <Link href={href} className={`interactable-element ${className}`}>{children}</Link>;
}

export default function MockResultsPanel({ results, linked = true }: { results: MockResult[]; linked?: boolean }) {
    return (
        <div className="w-[260px] max-h-full overflow-y-auto bg-white shadow-md rounded-xl p-4">
            <h2 className="text-lg font-semibold mb-3">Пробники</h2>
            {results.length === 0 ? (
                <div className="text-gray-400 text-sm italic text-center py-1">Пока нет результатов</div>
            ) : (
                <div className="space-y-2 text-sm">
                    {results.map((r) => (
                        <Row key={r.testId} href={linked ? `/exams/${r.testId}/results` : null}>
                            <span className="flex justify-center min-w-[30px] bg-green-400 text-white font-bold px-2 py-1 rounded-lg">
                                {toSecondary(r.primaryScore)}
                            </span>
                            <span className="min-w-0 flex flex-col text-right">
                                <span className="truncate">{r.title}</span>
                                <span className="text-gray-400 text-xs truncate">{r.panelTitle}</span>
                            </span>
                        </Row>
                    ))}
                </div>
            )}
        </div>
    );
}
