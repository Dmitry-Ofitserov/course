'use client'

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, Check, X, Download } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useContentKey } from '@/lib/stores/useStagingStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { TestPanel, MockResult, fetchTestBoard, fetchMockResults, createTestPanel } from '@/lib/utils/api';
import { CONVERSION_TABLE } from '@/lib/constants';
import PanelCard from '@/components/exams/PanelCard';
import KompegeImportModal from '@/components/exams/KompegeImportModal';

function toSecondary(primary: number): number {
    const entry = CONVERSION_TABLE.find(([p]) => p === primary);
    return entry ? entry[1] : 0;
}

function AddPanelButton({ zone, onReload }: { zone: 'yearly' | 'custom'; onReload: () => void }) {
    const [adding, setAdding] = useState(false);
    const [title, setTitle] = useState('');

    const add = async () => {
        const t = title.trim();
        if (!t) return;
        await createTestPanel(t, zone);
        setTitle('');
        setAdding(false);
        onReload();
    };

    if (adding) {
        return (
            <div className="flex items-center gap-1">
                <input
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') add();
                        if (e.key === 'Escape') { setTitle(''); setAdding(false); }
                    }}
                    placeholder="Название панели"
                    className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1.5 text-sm"
                />
                <button onClick={add} className="text-green-600 hover:text-green-700"><Check size={18} /></button>
                <button onClick={() => { setTitle(''); setAdding(false); }} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
        );
    }

    return (
        <button
            onClick={() => setAdding(true)}
            className="w-full flex items-center justify-center gap-1 px-3 py-2 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-green-400 hover:text-green-600 text-sm"
        >
            <Plus size={16} /> Панель
        </button>
    );
}

function SolvedTestsCard({ results }: { results: MockResult[] }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 className="font-semibold text-gray-800 text-center mb-3">Твои результаты</h2>
            {results.length === 0 ? (
                <div className="text-gray-400 text-sm italic text-center py-2">Пока нет решённых вариантов</div>
            ) : (
                <ul className="flex flex-col gap-2">
                    {results.map((r) => (
                        <li key={r.testId}>
                            <Link href={`/exams/${r.testId}/results`} className="flex items-center justify-between gap-2 text-sm hover:bg-gray-50 rounded-lg px-1 py-0.5">
                                <span className="min-w-0 flex flex-col">
                                    <span className="text-gray-700 truncate">{r.title}</span>
                                    <span className="text-gray-400 text-xs truncate">{r.panelTitle}</span>
                                </span>
                                <span className="inline-flex items-center justify-center min-w-[34px] px-2 py-0.5 rounded text-sm font-medium bg-green-400 text-white">
                                    {toSecondary(r.primaryScore)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export default function ExamsPageClient({
    initialPanels,
    initialResults,
    initialStudentId,
    initialIsTeacher,
}: {
    initialPanels: TestPanel[];
    initialResults: MockResult[];
    initialStudentId: number | null;
    initialIsTeacher: boolean;
}) {
    const storedRole = useAuthStore((s) => s.user?.role);
    const isTeacher = storedRole === undefined ? initialIsTeacher : storedRole === 'teacher';
    const studentId = useViewedUserId();
    const [panels, setPanels] = useState<TestPanel[]>(initialPanels);
    const [results, setResults] = useState<MockResult[]>(initialResults);
    const [importOpen, setImportOpen] = useState(false);
    const loadedFor = useRef<number | null>(initialStudentId);
    const contentKey = useContentKey();
    const loadedKey = useRef(contentKey);

    const reload = useCallback(async () => {
        const [board, mr] = await Promise.all([fetchTestBoard(studentId), fetchMockResults(studentId)]);
        setPanels(board.panels);
        setResults(mr);
    }, [studentId]);

    useEffect(() => {
        if (studentId == null || loadedFor.current === studentId) return;
        loadedFor.current = studentId;
        reload();
    }, [studentId, reload]);

    useEffect(() => {
        if (contentKey === loadedKey.current) return;
        loadedKey.current = contentKey;
        reload();
    }, [contentKey, reload]);

    const yearlyPanels = panels.filter((p) => p.zone === 'yearly');
    const customPanels = panels.filter((p) => p.zone === 'custom');

    return (
        <div className="p-6">
            <div className="flex items-center justify-between gap-4 mb-6">
                <h1 className="text-2xl font-bold">Экзамены</h1>
                {isTeacher && (
                    <button
                        onClick={() => setImportOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:border-green-400 hover:text-green-700"
                    >
                        <Download size={16} /> Добавить с kompege.ru
                    </button>
                )}
            </div>
            {importOpen && (
                <KompegeImportModal
                    panels={panels}
                    onClose={() => setImportOpen(false)}
                    onImported={() => { setImportOpen(false); reload(); }}
                />
            )}

            <div className="flex gap-6 items-start">
                {/* Zone 1 — solved tests (1 column) */}
                <div className="w-[280px] shrink-0">
                    <SolvedTestsCard results={results} />
                </div>

                {/* Zone 2 — yearly official tests (2 columns) */}
                <div className="flex-1 min-w-0">
                    {isTeacher && (
                        <div className="mb-4">
                            <AddPanelButton zone="yearly" onReload={reload} />
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-4 items-start">
                        {yearlyPanels.map((panel) => (
                            <PanelCard key={panel.id} panel={panel} isTeacher={isTeacher} onReload={reload} />
                        ))}
                    </div>
                </div>

                {/* Zone 3 — custom teacher tests (1 column) */}
                <div className="w-[440px] shrink-0 flex flex-col gap-4">
                    {customPanels.map((panel) => (
                        <PanelCard key={panel.id} panel={panel} isTeacher={isTeacher} onReload={reload} />
                    ))}
                </div>
            </div>
        </div>
    );
}
